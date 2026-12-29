import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildPoints, hashPoints } from "./points.ts";
import { getRoute, PROVIDER, ProviderError } from "./provider.ts";

// The driving route of one of the caller's trips (trip routes design, Part B). Called from the
// browser with { tripId }. Never log a coordinate or an error's own text, which can quote one:
// a route can begin near someone's home.

const MAX_POINTS = 50;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type NoRoute = "no_route" | "too_many_stops" | "in_progress" | "out_of_date" | "limit_reached" | "failed";
const plain = (status: number, text: string) => new Response(text, { status, headers: corsHeaders });
const without = (status: NoRoute) => Response.json({ status }, { headers: corsHeaders });

/** A failed database call. Its message is the step and Postgres's error code: safe to log. */
class DatabaseError extends Error {}

/** The data of a database answer, or a DatabaseError. */
function must<T>(step: string, answer: { data: T; error: { code?: string } | null }): T {
  if (answer.error) throw new DatabaseError(`${step}, code ${answer.error.code || "none"}`);
  return answer.data;
}

function log(err: unknown) {
  const safe = err instanceof ProviderError || err instanceof DatabaseError;
  console.error(`trip-route: ${safe ? `${err.constructor.name}: ${err.message}` : "unexpected error"}`);
}

interface SavedLeg {
  from_stop_id: string | null;
  to_stop_id: string;
  metres: number;
  seconds: number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // First, saved routes included: removing ORS_API_KEY is how routing is turned off.
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const key = Deno.env.get("ORS_API_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !key) {
    return plain(500, "Missing required environment variables");
  }

  // Reads go through the caller's own client, so row security decides what they can see.
  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user }, error: authError } = await caller.auth.getUser();
  if (authError || !user) return plain(401, "Unauthorized");

  const tripId = (await req.json().catch(() => null))?.tripId;
  if (typeof tripId !== "string" || !UUID.test(tripId)) return plain(400, "tripId must be a trip's id");

  const admin = createClient(supabaseUrl, serviceRoleKey);

  /** The saved route, if it was made from these points. */
  async function saved(inputHash: string): Promise<Response | null> {
    const route = must("reading the route", await caller.from("trip_routes")
      .select("line:route::geometry, legs, metres, seconds")
      .eq("trip_id", tripId).eq("input_hash", inputHash).maybeSingle());
    if (!route) return null;
    const legs = route.legs as SavedLeg[];
    return Response.json({
      status: "ok",
      inputHash,
      line: (route.line as unknown as { coordinates: [number, number][] }).coordinates,
      legs: legs.map((leg) => ({
        fromStopId: leg.from_stop_id,
        toStopId: leg.to_stop_id,
        metres: leg.metres,
        seconds: leg.seconds,
      })),
      metres: route.metres,
      seconds: route.seconds,
      fromStartArea: legs[0].from_stop_id === null,
    }, { headers: corsHeaders });
  }

  try {
    // route_rev before the stops: if they change after this, the claim or the save says so.
    const trip = must("reading the trip", await caller.from("trips")
      .select("route_rev, start_lat, start_lng").eq("id", tripId).maybeSingle());
    if (!trip) return plain(404, "Trip not found");

    const stops = must("reading the stops", await caller.from("trip_stops")
      .select("id, campground_id").eq("trip_id", tripId).order("position")) ?? [];
    const campgrounds = must("reading the campgrounds", await caller.rpc("get_campgrounds_by_ids", {
      campground_ids: stops.map((stop) => stop.campground_id),
    })) as { id: string; lat: number | null; lng: number | null }[];
    const places = new Map(campgrounds.map((c) => [c.id, c]));
    const points = buildPoints(
      trip.start_lat === null || trip.start_lng === null ? null : { lat: trip.start_lat, lng: trip.start_lng },
      stops.map(({ id, campground_id }) => {
        const place = places.get(campground_id);
        return { id, lat: place?.lat ?? null, lng: place?.lng ?? null };
      }),
    );

    const revision = { p_trip_id: tripId, p_route_rev: trip.route_rev };
    if (points.length < 2 || points.length > MAX_POINTS) {
      must("clearing the route", await admin.rpc("clear_trip_route", revision));
      return without(points.length < 2 ? "no_route" : "too_many_stops");
    }

    const inputHash = await hashPoints(points);
    const existing = await saved(inputHash);
    if (existing) return existing;

    const claim = must("claiming", await admin.rpc("claim_trip_route", { ...revision, p_input_hash: inputHash }).single()) as {
      outcome: "go" | "saved" | "in_progress" | "out_of_date" | "limit_reached" | "not_found";
      claim_id: string | null;
    };
    if (claim.outcome === "saved") return await saved(inputHash) ?? without("out_of_date");
    if (claim.outcome === "not_found") return plain(404, "Trip not found");
    if (claim.outcome !== "go") return without(claim.outcome);

    let outcome: "saved" | "out_of_date" | "no_route" | null = null;
    try {
      const legs = await getRoute(points, { key, url: Deno.env.get("ORS_URL") });
      outcome = must("saving", await admin.rpc("save_trip_route", {
        ...revision,
        p_claim_id: claim.claim_id,
        p_input_hash: inputHash,
        p_provider: PROVIDER,
        p_legs: legs,
      }));
    } finally {
      // A save that worked has released it already. If this fails, the claim expires by itself.
      if (outcome !== "saved" && outcome !== "no_route") {
        await admin.rpc("release_trip_route_claim", { p_trip_id: tripId, p_claim_id: claim.claim_id });
      }
    }
    if (outcome === "no_route") return without("no_route");
    return (outcome === "saved" ? await saved(inputHash) : null) ?? without("out_of_date");
  } catch (err) {
    log(err);
    return without("failed");
  }
});
