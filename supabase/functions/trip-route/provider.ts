import type { RoutePoint } from "./points.ts";

// The only file that knows openrouteservice (HeiGIT). Changing provider means changing this file.
export const PROVIDER = "openrouteservice";
const ORS_URL = "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson";
const SNAP_METRES = 5000;

/** One leg, as save_trip_route takes it. line is [longitude, latitude] pairs. */
export interface Leg {
  from_stop_id: string | null;
  to_stop_id: string;
  metres: number;
  seconds: number;
  line: [number, number][];
}

/** Safe to log: its message never holds the provider's own words, which can quote coordinates. */
export class ProviderError extends Error {}

export interface ProviderOptions {
  key: string;
  url?: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}

/** Asks once. A refusal (403, 429) isn't retried: the account's daily limit is shared. */
export async function getRoute(points: RoutePoint[], options: ProviderOptions): Promise<Leg[]> {
  const { key, url = ORS_URL, timeoutMs = 15_000, fetcher = fetch } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  let status: number;
  let text: string;
  try {
    const response = await fetcher(url, {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        coordinates: points.map((p) => [p.lng, p.lat]),
        radiuses: points.map(() => SNAP_METRES),
        // Not wanted, but with false openrouteservice also leaves out the miles and time per leg.
        instructions: true,
      }),
      signal,
    });
    status = response.status;
    text = await response.text();
  } catch {
    throw new ProviderError(signal.aborted ? "timed out" : "no connection");
  }
  const body = parse(text);
  if (status !== 200) {
    const code = body?.error?.code;
    throw new ProviderError(`status ${status}, code ${Number.isInteger(code) ? code : "none"}`);
  }
  return toLegs(points, body);
}

// deno-lint-ignore no-explicit-any
function parse(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// deno-lint-ignore no-explicit-any
function toLegs(points: RoutePoint[], body: any): Leg[] {
  const feature = body?.features?.[0];
  const line = feature?.geometry?.coordinates;
  const segments = feature?.properties?.segments;
  const ways = feature?.properties?.way_points;
  if (
    !Array.isArray(line) || !Array.isArray(segments) || !Array.isArray(ways) ||
    segments.length !== points.length - 1 || ways.length !== points.length ||
    !line.every((place) => Number.isFinite(place?.[0]) && Number.isFinite(place?.[1]))
  ) {
    throw new ProviderError("unexpected answer");
  }
  return segments.map((segment, i) => {
    const [from, to] = [ways[i], ways[i + 1]];
    const { distance: metres, duration: seconds } = segment;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from || to >= line.length ||
      !Number.isFinite(metres) || !Number.isFinite(seconds)) {
      throw new ProviderError("unexpected answer");
    }
    const part = line.slice(from, to + 1).map(([lng, lat]) => [lng, lat] as [number, number]);
    return {
      from_stop_id: points[i].stopId,
      to_stop_id: points[i + 1].stopId!,
      metres,
      seconds,
      line: part.length > 1 ? part : [part[0], part[0]],
    };
  });
}
