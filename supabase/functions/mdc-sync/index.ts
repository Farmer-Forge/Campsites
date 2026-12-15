// mdc-sync: Missouri Department of Conservation camping areas, one Campground per
// Conservation area (spec ~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md
// on Lisa, Part A). Called daily by pg_cron (0029); the database decides whether a run
// is due (start_mdc_sync_run). `?force=1` runs now; `?accept=1` runs now and also accepts
// a drop the guard is holding (never an empty fetch). A forced call that finds a run
// already going gets 409, so it's never mistaken for a run. When the area-facts layer
// has two rows for one Area_ID, the first (lowest OBJECTID) wins. The database upserts,
// retires, unretires, retires OSM copies and logs (apply_mdc_sync). Only `mdc` rows and OSM
// copies of MDC areas are ever changed. Only callers with a secret key may run it.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { adminKeyFromEnv, isServiceRoleRequest, secretKeysFromEnv } from "../_shared/service-role.ts";
import { fetchAreaFeatures, fetchCampingFeatures } from "./arcgis.ts";
import { AreaFacts, CampingPoint, toAreaFacts, toCampingPoint, toRows } from "./transform.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = adminKeyFromEnv(Deno.env);

  if (!isServiceRoleRequest(req, secretKeysFromEnv(Deno.env))) {
    return new Response("Forbidden: run this sync with a secret key", { status: 403 });
  }
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response("Missing required environment variables", { status: 500 });
  }

  const params = new URL(req.url).searchParams;
  const accept = params.get("accept") === "1";
  const force = accept || params.get("force") === "1";

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data: started, error: startError } = await supabase.rpc("start_mdc_sync_run", { p_force: force });
  if (startError) return new Response(`Could not start a run: ${startError.message}`, { status: 500 });
  const runId = started as number | null;
  if (!runId) {
    return force
      ? new Response("Another mdc-sync run is in progress; nothing ran", { status: 409 })
      : json({ idle: true });
  }

  try {
    const campingFeatures = await fetchCampingFeatures();
    const points: CampingPoint[] = [];
    let unplaced = 0;
    for (const f of campingFeatures) {
      const p = toCampingPoint(f);
      if (p) points.push(p);
      else unplaced++;
    }

    const facts = new Map<number, AreaFacts>();
    for (const f of await fetchAreaFeatures(points.map((p) => p.areaId))) {
      const entry = toAreaFacts(f);
      if (entry && !facts.has(entry[0])) facts.set(entry[0], entry[1]);
    }

    const { rows, nameless } = toRows(points, facts);
    const { data: result, error } = await supabase.rpc("apply_mdc_sync", {
      p_run_id: runId,
      p_rows: rows,
      p_fetched_points: campingFeatures.length,
      p_unplaced_points: unplaced,
      p_nameless_ids: nameless,
      p_accept: accept,
    });
    if (error) throw new Error(error.message);
    console.log("mdc-sync", result);
    return json(result);
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    const { error: failError } = await supabase.rpc("fail_mdc_sync_run", { p_run_id: runId, p_error: message });
    if (failError) console.error("mdc-sync could not record the failure:", failError.message);
    console.error("mdc-sync failed, existing data retained:", message);
    return new Response(`Sync failed: ${message}`, { status: 502 });
  }
});
