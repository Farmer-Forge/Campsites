import { assertEquals, assertRejects, assertStringIncludes } from "jsr:@std/assert";
import { AREA_BATCH, fetchAreaFeatures, fetchCampingFeatures, PAGE_SIZE, query } from "./arcgis.ts";

const noSleep = () => Promise.resolve();
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const status = (code: number) => new Response("busy", { status: code });
const feature = (id: number) => ({ attributes: { OBJECTID: id, Area_ID: 1 }, geometry: { x: -92, y: 38 } });

/** A fake camping layer of `total` features; `serve` may return fewer on a page. */
function layer(total: number, serve: (offset: number, size: number) => number = (_o, s) => s) {
  const urls: string[] = [];
  const fetchFn = (url: string) => {
    urls.push(url);
    const q = new URL(url).searchParams;
    if (q.get("returnCountOnly") === "true") return Promise.resolve(ok({ count: total }));
    const offset = Number(q.get("resultOffset"));
    const size = Math.min(serve(offset, Number(q.get("resultRecordCount"))), Math.max(0, total - offset));
    return Promise.resolve(ok({ features: Array.from({ length: size }, (_, i) => feature(offset + i + 1)) }));
  };
  return { fetchFn, urls };
}

Deno.test("fetchCampingFeatures pages through the layer in OBJECTID order", async () => {
  const total = PAGE_SIZE * 2 + 19;
  const { fetchFn, urls } = layer(total);
  const all = await fetchCampingFeatures(fetchFn, noSleep);
  assertEquals(all.length, total);
  assertEquals(urls.length, 1 + 3);
  const page = new URL(urls[1]).searchParams;
  assertEquals(page.get("orderByFields"), "OBJECTID");
  assertEquals(page.get("outSR"), "4326");
  assertEquals(page.get("f"), "json");
});

Deno.test("fetchCampingFeatures fails when the rows don't add up to the count", async () => {
  // The layer says PAGE_SIZE + 10 but stops sending after PAGE_SIZE + 7.
  const { fetchFn: real } = layer(PAGE_SIZE + 7);
  const fetchFn = (url: string) =>
    new URL(url).searchParams.get("returnCountOnly") === "true"
      ? Promise.resolve(ok({ count: PAGE_SIZE + 10 }))
      : real(url);
  await assertRejects(() => fetchCampingFeatures(fetchFn, noSleep), Error, "counts");
});

Deno.test("fetchCampingFeatures fails when a page fails, even after a good one", async () => {
  let pages = 0;
  const fetchFn = (url: string) => {
    if (new URL(url).searchParams.get("returnCountOnly") === "true") return Promise.resolve(ok({ count: PAGE_SIZE + 5 }));
    return Promise.resolve(++pages === 1 ? ok({ features: Array.from({ length: PAGE_SIZE }, (_, i) => feature(i + 1)) }) : status(500));
  };
  await assertRejects(() => fetchCampingFeatures(fetchFn, noSleep), Error, "MDC 500");
});

Deno.test("an empty layer is returned as empty (the database guards it)", async () => {
  const { fetchFn } = layer(0);
  assertEquals((await fetchCampingFeatures(fetchFn, noSleep)).length, 0);
});

Deno.test("query treats ArcGIS's HTTP-200 error body as a failure", async () => {
  const fetchFn = () => Promise.resolve(ok({ error: { code: 400, message: "Unable to complete operation." } }));
  await assertRejects(() => query("https://x.test/q", {}, fetchFn, noSleep), Error, "MDC error 400");
});

Deno.test("query retries once on a 502 or 429, then gives up", async () => {
  let calls = 0;
  const flaky = () => Promise.resolve(++calls === 1 ? status(502) : ok({ features: [] }));
  await query("https://x.test/q", {}, flaky, noSleep);
  assertEquals(calls, 2);
  calls = 0;
  const busy = () => Promise.resolve((++calls, status(429)));
  await assertRejects(() => query("https://x.test/q", {}, busy, noSleep), Error, "MDC 429");
  assertEquals(calls, 2);
});

Deno.test("query retries a timeout once, then reports it", async () => {
  let calls = 0;
  const slow = () => (calls++, Promise.reject(new DOMException("Signal timed out.", "TimeoutError")));
  await assertRejects(() => query("https://x.test/q", {}, slow, noSleep), Error, "unreachable");
  assertEquals(calls, 2);
});

Deno.test("query doesn't retry a 400", async () => {
  let calls = 0;
  const bad = () => Promise.resolve((++calls, status(400)));
  await assertRejects(() => query("https://x.test/q", {}, bad, noSleep), Error, "MDC 400");
  assertEquals(calls, 1);
});

Deno.test("fetchAreaFeatures asks in batches of Area_ID IN (...), each id once", async () => {
  const wheres: string[] = [];
  const fetchFn = (url: string) => {
    wheres.push(new URL(url).searchParams.get("where")!);
    return Promise.resolve(ok({ features: [] }));
  };
  const ids = Array.from({ length: AREA_BATCH + 1 }, (_, i) => i + 1);
  await fetchAreaFeatures([...ids, 1, 2, 0, -3, 2.5], fetchFn, noSleep);
  assertEquals(wheres.length, 2);
  assertStringIncludes(wheres[0], "Area_ID IN (1,2,3,");
  assertEquals(wheres[1], `Area_ID IN (${AREA_BATCH + 1})`);
});

Deno.test("fetchCampingFeatures reads every row when the server's pages are smaller than PAGE_SIZE", async () => {
  const total = 619;
  const { fetchFn, urls } = layer(total, () => 250);
  assertEquals((await fetchCampingFeatures(fetchFn, noSleep)).length, total);
  const offsets = urls.slice(1).map((u) => new URL(u).searchParams.get("resultOffset"));
  assertEquals(offsets, ["0", "250", "500"]);
});

Deno.test("query retries once when the body breaks off after the headers", async () => {
  let calls = 0;
  const broken = () => {
    calls++;
    if (calls === 1) {
      const body = new ReadableStream({ start(c) { c.error(new TypeError("connection reset")); } });
      return Promise.resolve(new Response(body, { status: 200 }));
    }
    return Promise.resolve(ok({ features: [] }));
  };
  await query("https://x.test/q", {}, broken, noSleep);
  assertEquals(calls, 2);
});

Deno.test("fetchAreaFeatures asks for OBJECTID order", async () => {
  let order = "";
  const fetchFn = (url: string) => {
    order = new URL(url).searchParams.get("orderByFields") ?? "";
    return Promise.resolve(ok({ features: [] }));
  };
  await fetchAreaFeatures([1], fetchFn, noSleep);
  assertEquals(order, "OBJECTID");
});
