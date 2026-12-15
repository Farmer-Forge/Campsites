// MDC camping points -> one row per Conservation area for apply_mdc_sync() (spec
// ~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md on Lisa, Part A).
// One Campground per Conservation area (Shawn, 2026-12-13), pinned at its
// representative Camping point: the one nearest the average of the area's points, so
// the pin is always a real place to camp. The detail panel renders `description` with
// innerHTML, so it's stored HTML-escaped; names go out through Angular interpolation and
// Leaflet's textContent, which escape them. Only http(s) links are kept.

export interface ArcGisFeature {
  attributes?: Record<string, unknown>;
  geometry?: { x?: unknown; y?: unknown } | null;
}

export interface CampingPoint {
  objectId: number;
  areaId: number;
  areaName: string;
  designated: boolean;
  lng: number;
  lat: number;
}

export interface AreaFacts {
  name: string;
  county: string;
  sumLink: string;
  mapLink: string;
  regLink: string;
}

export interface MdcRow {
  id: string;
  area_id: number;
  name: string;
  description: string;
  lng: number;
  lat: number;
  reservation_url: string;
  directions_url: string;
  camping_points: number;
  designated_points: number;
  county: string;
  map_link: string;
  reg_link: string;
  /** False when MDC's area-facts layer had no row: the database keeps the stored name and links. */
  has_facts: boolean;
}

export function mdcId(areaId: number): string {
  return `mdc:${areaId}`;
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** A camping-layer feature -> a Camping point, or null when it has no area or no usable point. */
export function toCampingPoint(feature: ArcGisFeature): CampingPoint | null {
  const a = feature.attributes ?? {};
  const objectId = num(a.OBJECTID);
  const areaId = num(a.Area_ID);
  const lng = num(feature.geometry?.x);
  const lat = num(feature.geometry?.y);
  if (objectId === null || areaId === null || !Number.isInteger(areaId) || areaId <= 0) return null;
  if (lng === null || lat === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lng === 0 && lat === 0) return null;
  return {
    objectId,
    areaId,
    areaName: text(a.Area_Name),
    designated: text(a.Type).toLowerCase().startsWith("designated"),
    lng,
    lat,
  };
}

/** An area-facts feature -> [Area_ID, facts], or null without an Area_ID. */
export function toAreaFacts(feature: ArcGisFeature): [number, AreaFacts] | null {
  const a = feature.attributes ?? {};
  const areaId = num(a.Area_ID);
  if (areaId === null || !Number.isInteger(areaId)) return null;
  return [areaId, {
    name: text(a.OFF_Name),
    county: text(a.County),
    sumLink: safeUrl(a.Sum_Link),
    mapLink: safeUrl(a.Map_Link),
    regLink: safeUrl(a.Reg_Link),
  }];
}

/** The point nearest the average of the points (ties: the lowest OBJECTID). */
export function representative(points: CampingPoint[]): CampingPoint {
  if (points.length === 0) throw new Error("representative() needs at least one point");
  const meanLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const meanLng = points.reduce((s, p) => s + p.lng, 0) / points.length;
  const k = Math.cos((meanLat * Math.PI) / 180);
  const d2 = (p: CampingPoint) => ((p.lng - meanLng) * k) ** 2 + (p.lat - meanLat) ** 2;
  return [...points].sort((p, q) => d2(p) - d2(q) || p.objectId - q.objectId)[0];
}

/** The plain-text description (escaped by toRows). */
export function describe(total: number, designated: number): string {
  const spots = total === 1 ? "1 marked spot" : `${total} marked spots`;
  const where = total === 1 ? "on this" : "across this";
  const kind = designated === 0
    ? "Primitive camping"
    : designated === total
    ? "Designated camping"
    : "Designated and primitive camping";
  return `${kind} at ${spots} ${where} Missouri Department of Conservation area, with no hookups and few amenities. ` +
    "Check the area's regulations before you go.";
}

/**
 * Group the points by area: one row per area, sorted by Area_ID. An area with no name in
 * either layer isn't a row: its id goes in `nameless`, and the database leaves it as it is.
 */
export function toRows(points: CampingPoint[], facts: Map<number, AreaFacts>): { rows: MdcRow[]; nameless: string[] } {
  const byArea = new Map<number, CampingPoint[]>();
  for (const p of points) {
    const list = byArea.get(p.areaId) ?? [];
    list.push(p);
    byArea.set(p.areaId, list);
  }
  const rows: MdcRow[] = [];
  const nameless: string[] = [];
  for (const [areaId, list] of [...byArea.entries()].sort((x, y) => x[0] - y[0])) {
    const f = facts.get(areaId);
    const fallbackName = [...list].sort((p, q) => p.objectId - q.objectId).map((p) => p.areaName).find((n) => n) ?? "";
    const name = f?.name || fallbackName;
    if (!name) {
      nameless.push(mdcId(areaId));
      continue;
    }
    const rep = representative(list);
    const designated = list.filter((p) => p.designated).length;
    rows.push({
      id: mdcId(areaId),
      area_id: areaId,
      name,
      description: escapeHtml(describe(list.length, designated)),
      lng: rep.lng,
      lat: rep.lat,
      reservation_url: f?.sumLink ?? "",
      directions_url: f?.mapLink ?? "",
      camping_points: list.length,
      designated_points: designated,
      county: f?.county ?? "",
      map_link: f?.mapLink ?? "",
      reg_link: f?.regLink ?? "",
      has_facts: f !== undefined,
    });
  }
  return { rows, nameless };
}
