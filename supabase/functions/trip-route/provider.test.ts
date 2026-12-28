import { assertEquals, assertRejects } from "jsr:@std/assert";
import { getRoute, ProviderError } from "./provider.ts";

const points = [
  { stopId: null, lat: 37, lng: -90 },
  { stopId: "s1", lat: 38, lng: -90 },
  { stopId: "s2", lat: 38, lng: -91 },
];
const good = () => ({
  features: [{
    geometry: { coordinates: [[-90, 37], [-90, 37.5], [-90, 38], [-91, 38]] },
    properties: {
      segments: [{ distance: 1000, duration: 60 }, { distance: 2000, duration: 120 }],
      way_points: [0, 2, 3],
    },
  }],
});
function answering(answer: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init! });
    return Promise.resolve(answer());
  };
  return { calls, options: { key: "KEY", fetcher: fetcher as typeof fetch } };
}
const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

Deno.test("getRoute sends coordinates longitude first with a 5 km snap, and nothing about the trip", async () => {
  const { calls, options } = answering(json(good()));
  await getRoute(points, options);
  assertEquals(calls.length, 1);
  assertEquals(calls[0].url, "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson");
  assertEquals(new Headers(calls[0].init.headers).get("authorization"), "KEY");
  assertEquals(JSON.parse(String(calls[0].init.body)), {
    coordinates: [[-90, 37], [-90, 38], [-91, 38]],
    radiuses: [5000, 5000, 5000],
    instructions: true,
  });
});

Deno.test("getRoute can be pointed at a stub", async () => {
  const { calls, options } = answering(json(good()));
  await getRoute(points, { ...options, url: "http://stub/route" });
  assertEquals(calls[0].url, "http://stub/route");
});

Deno.test("getRoute gives each leg its stops, miles, time and part of the line", async () => {
  assertEquals(await getRoute(points, answering(json(good())).options), [
    { from_stop_id: null, to_stop_id: "s1", metres: 1000, seconds: 60, line: [[-90, 37], [-90, 37.5], [-90, 38]] },
    { from_stop_id: "s1", to_stop_id: "s2", metres: 2000, seconds: 120, line: [[-90, 38], [-91, 38]] },
  ]);
});

Deno.test("getRoute: two points on the same spot still make a leg", async () => {
  const body = good();
  body.features[0].properties = {
    segments: [{ distance: 0, duration: 0 }, { distance: 2000, duration: 120 }],
    way_points: [0, 0, 3],
  };
  const legs = await getRoute(points, answering(json(body)).options);
  assertEquals(legs[0], { from_stop_id: null, to_stop_id: "s1", metres: 0, seconds: 0, line: [[-90, 37], [-90, 37]] });
});

const broken: Record<string, (b: ReturnType<typeof good>) => unknown> = {
  "a leg missing": (b) => { b.features[0].properties.segments.pop(); return b; },
  "a leg too many": (b) => { b.features[0].properties.segments.push({ distance: 1, duration: 1 }); return b; },
  "a way point missing": (b) => { b.features[0].properties.way_points.pop(); return b; },
  "way points past the line": (b) => { b.features[0].properties.way_points = [0, 2, 9]; return b; },
  "way points backwards": (b) => { b.features[0].properties.way_points = [0, 3, 2]; return b; },
  "a distance that is not a number": (b) => { b.features[0].properties.segments[0].distance = "far" as never; return b; },
  "a distance missing": (b) => { b.features[0].properties.segments[0] = { duration: 1 } as never; return b; },
  "a place that is not two numbers": (b) => { b.features[0].geometry.coordinates[1] = ["-90x", "37x"] as never; return b; },
  "a place missing": (b) => { b.features[0].geometry.coordinates[1] = null as never; return b; },
  "no route in it": () => ({ features: [] }),
  "nothing in it": () => null,
};
for (const [name, change] of Object.entries(broken)) {
  Deno.test(`getRoute refuses an answer with ${name}`, async () => {
    const error = await assertRejects(() => getRoute(points, answering(json(change(good()))).options), ProviderError);
    assertEquals(error.message, "unexpected answer");
  });
}

Deno.test("getRoute asks once, whatever the refusal, and never repeats the provider's words", async () => {
  for (const status of [403, 404, 429, 500]) {
    const body = { error: { code: 2010, message: "Could not find routable point within 5000 m of -90.1994 38.62703" } };
    const { calls, options } = answering(json(body, status));
    const error = await assertRejects(() => getRoute(points, options), ProviderError);
    assertEquals(error.message, `status ${status}, code 2010`);
    assertEquals(calls.length, 1);
  }
  const words = answering(json({ error: "38.62703 is wrong" }, 403));
  assertEquals((await assertRejects(() => getRoute(points, words.options), ProviderError)).message, "status 403, code none");
});

Deno.test("getRoute: not JSON, no connection and no answer in time are all provider errors", async () => {
  const html = answering(() => new Response("<html>38.62703</html>"));
  assertEquals((await assertRejects(() => getRoute(points, html.options), ProviderError)).message, "unexpected answer");
  const down = answering(() => Promise.reject(new TypeError("cannot reach 38.62703")));
  assertEquals((await assertRejects(() => getRoute(points, down.options), ProviderError)).message, "no connection");
  const slow = ((_: string, init: RequestInit) =>
    new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)))) as typeof fetch;
  assertEquals((await assertRejects(() => getRoute(points, { key: "KEY", fetcher: slow, timeoutMs: 20 }), ProviderError)).message, "timed out");
});
