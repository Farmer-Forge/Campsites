// MDC's two public ArcGIS layers (spec Part A, "What MDC publishes"). All or nothing:
// every page must arrive and the camping points must add up to the layer's own count,
// or the whole fetch throws, so a partial fetch can never retire an area.
// Each request is retried once on a 429, a 5xx, a timeout or a dropped connection.
import type { ArcGisFeature } from "./transform.ts";

export const CAMPING_URL =
  "https://gisblue.mdc.mo.gov/arcgis/rest/services/Infrastructure/Camping/MapServer/0/query";
export const AREAS_URL =
  "https://gisblue.mdc.mo.gov/arcgis/rest/services/Discover_Nature/MDC_Administrative_Areas/FeatureServer/4/query";
export const USER_AGENT = "Campsites-mdc-sync/1.0";
export const PAGE_SIZE = 500;
export const AREA_BATCH = 100;
const BACKOFF_MS = [5_000];
const REQUEST_TIMEOUT_MS = 30_000;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
type Sleep = (ms: number) => Promise<void>;
const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One GET of an ArcGIS query. ArcGIS reports errors as HTTP 200 with an `error` body. */
export async function query(
  url: string,
  params: Record<string, string>,
  fetchFn: Fetch = fetch,
  sleep: Sleep = realSleep,
): Promise<Record<string, unknown>> {
  const full = `${url}?${new URLSearchParams({ ...params, f: "json" })}`;
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    let text: string;
    try {
      // The body is read inside the try, so a timeout or a dropped connection while it
      // arrives is retried like one before the headers.
      response = await fetchFn(full, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      text = await response.text();
    } catch (err) {
      if (attempt >= BACKOFF_MS.length) throw new Error(`MDC unreachable: ${(err as Error).message}`);
      await sleep(BACKOFF_MS[attempt]);
      continue;
    }
    if (response.ok) {
      let body: unknown = null;
      try {
        body = JSON.parse(text);
      } catch { /* reported below */ }
      if (!body || typeof body !== "object") throw new Error("MDC sent a reply that isn't JSON");
      const error = (body as { error?: { code?: unknown; message?: unknown } }).error;
      if (error) throw new Error(`MDC error ${error.code ?? "?"}: ${error.message ?? ""}`.trim());
      return body as Record<string, unknown>;
    }
    const detail = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
      .slice(0, 160);
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= BACKOFF_MS.length) {
      throw new Error(`MDC ${response.status}${detail ? `: ${detail}` : ""}`);
    }
    await sleep(BACKOFF_MS[attempt]);
  }
}

const features = (body: Record<string, unknown>): ArcGisFeature[] => {
  if (!Array.isArray(body.features)) throw new Error("MDC sent no features");
  return body.features as ArcGisFeature[];
};

/** Every camping-layer feature, in OBJECTID order, checked against the layer's count. */
export async function fetchCampingFeatures(fetchFn: Fetch = fetch, sleep: Sleep = realSleep): Promise<ArcGisFeature[]> {
  const countBody = await query(CAMPING_URL, { where: "1=1", returnCountOnly: "true" }, fetchFn, sleep);
  const count = countBody.count;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 0) throw new Error("MDC sent no count");
  const all: ArcGisFeature[] = [];
  // The offset moves by the rows actually sent, so a server page smaller than PAGE_SIZE
  // still reads every row.
  for (let offset = 0; offset < count;) {
    const page = features(
      await query(CAMPING_URL, {
        where: "1=1",
        outFields: "OBJECTID,Type,Area_ID,Area_Name",
        outSR: "4326",
        orderByFields: "OBJECTID",
        resultOffset: String(offset),
        resultRecordCount: String(PAGE_SIZE),
      }, fetchFn, sleep),
    );
    if (page.length === 0) break;
    all.push(...page);
    offset += page.length;
  }
  if (all.length !== count) throw new Error(`MDC sent ${all.length} camping points but counts ${count}`);
  return all;
}

/** The area-facts features for these Area_IDs, in batches, each batch in OBJECTID order. */
export async function fetchAreaFeatures(
  areaIds: number[],
  fetchFn: Fetch = fetch,
  sleep: Sleep = realSleep,
): Promise<ArcGisFeature[]> {
  const ids = [...new Set(areaIds)].filter((id) => Number.isInteger(id) && id > 0).sort((a, b) => a - b);
  const all: ArcGisFeature[] = [];
  for (let i = 0; i < ids.length; i += AREA_BATCH) {
    const batch = ids.slice(i, i + AREA_BATCH);
    all.push(...features(
      await query(AREAS_URL, {
        where: `Area_ID IN (${batch.join(",")})`,
        outFields: "OBJECTID,Area_ID,OFF_Name,County,Sum_Link,Map_Link,Reg_Link",
        orderByFields: "OBJECTID",
        returnGeometry: "false",
      }, fetchFn, sleep),
    ));
  }
  return all;
}
