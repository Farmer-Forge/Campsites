/** A place on the route. stopId is null for the start point. */
export interface RoutePoint {
  stopId: string | null;
  lat: number;
  lng: number;
}

/** 5 km, in degrees of latitude. */
const STEP = 5 / 111.195;

const nearest = (value: number, step: number) => Math.round(value / step) * step;
const within = (value: number, limit: number) => Number(Math.min(limit, Math.max(-limit, value)).toFixed(6));

/**
 * The start point is often someone's home, so the provider gets the nearest point of a 5 km grid
 * (Shawn, 2026-12-27). A fixed grid, not a random offset: the same start has to give the same
 * point, or the saved route never matches.
 */
export function roundStart(lat: number, lng: number): { lat: number; lng: number } {
  const row = within(nearest(lat, STEP), 90);
  // Degrees of longitude shrink towards the poles. From the row, so that a whole row shares its step.
  const lngStep = Math.min(360, STEP / Math.max(Math.cos(row * Math.PI / 180), 1e-9));
  return { lat: row, lng: within(nearest(lng, lngStep), 180) };
}

/** The start, rounded, then the stops that have a location. 0,0 means "no location" in this database. */
export function buildPoints(
  start: { lat: number; lng: number } | null,
  stops: { id: string; lat: number | null; lng: number | null }[],
): RoutePoint[] {
  const points: RoutePoint[] = start ? [{ stopId: null, ...roundStart(start.lat, start.lng) }] : [];
  for (const { id, lat, lng } of stops) {
    if (lat !== null && lng !== null && !(lat === 0 && lng === 0)) {
      points.push({ stopId: id, lat, lng });
    }
  }
  return points;
}

/** What a saved route was made from: change the provider or profile, and change this prefix. */
export async function hashPoints(points: RoutePoint[]): Promise<string> {
  const text = JSON.stringify(["openrouteservice/driving-car", ...points.map((p) => [p.stopId, p.lat, p.lng])]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
