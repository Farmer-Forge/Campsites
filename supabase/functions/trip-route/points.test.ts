import { assert, assertEquals, assertNotEquals } from "jsr:@std/assert";
import { buildPoints, hashPoints, roundStart } from "./points.ts";

const rad = (d: number) => d * Math.PI / 180;
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

Deno.test("roundStart moves no start more than 3.6 km, and gives the same point each time", () => {
  const lngs = [-180, -179.99, -156.7, -122.4, -90.2, -80.1, -0.01, 0, 0.01, 151.2, 179.99, 180];
  let furthest = 0;
  for (let lat = -90; lat <= 90; lat += 0.0137) {
    for (const lng of lngs) {
      const start = { lat, lng };
      const rounded = roundStart(lat, lng);
      assertEquals(roundStart(lat, lng), rounded);
      assert(Math.abs(rounded.lat) <= 90 && Math.abs(rounded.lng) <= 180, `${lat},${lng} went out of range`);
      furthest = Math.max(furthest, km(start, rounded));
    }
  }
  assert(furthest <= 3.6, `moved ${furthest} km`);
  assert(furthest > 3, `only moved ${furthest} km, so it isn't a 5 km grid`);
});

Deno.test("roundStart: starts in one square share a point; either side of a line don't", () => {
  // Florida, Missouri, Alaska: a rounded point is the middle of its square.
  for (const [lat, lng] of [[25.76, -80.19], [38.63, -90.2], [64.84, -147.72]]) {
    const middle = roundStart(lat, lng);
    const step = 5 / 111.195;
    assertEquals(roundStart(middle.lat + step * 0.49, middle.lng), middle);
    assertEquals(roundStart(middle.lat, middle.lng + step * 0.49), middle);
    assertNotEquals(roundStart(middle.lat + step * 0.51, middle.lng), middle);
  }
});

Deno.test("roundStart keeps 6 decimals", () => {
  const { lat, lng } = roundStart(38.62703, -90.1994);
  assertEquals([lat, lng], [Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
});

const stop = (id: string, lat: number, lng: number) => ({ id, lat, lng });
const S1 = stop("s1", 38, -90), S2 = stop("s2", 38, -91), S3 = stop("s3", 39, -91), NOWHERE = stop("s0", 0, 0);

Deno.test("buildPoints: the rounded start, then the stops exactly, in order", () => {
  assertEquals(buildPoints({ lat: 38.62703, lng: -90.1994 }, [S1, S2]), [
    { stopId: null, ...roundStart(38.62703, -90.1994) },
    { stopId: "s1", lat: 38, lng: -90 },
    { stopId: "s2", lat: 38, lng: -91 },
  ]);
  assertEquals(buildPoints(null, [S1]), [{ stopId: "s1", lat: 38, lng: -90 }]);
});

Deno.test("buildPoints: a stop with no location is left out, wherever it is", () => {
  const ids = (stops: typeof S1[]) => buildPoints(null, stops).map((p) => p.stopId);
  assertEquals(ids([NOWHERE, S1, S2, S3]), ["s1", "s2", "s3"]);
  assertEquals(ids([S1, NOWHERE, S2, S3]), ["s1", "s2", "s3"]);
  assertEquals(ids([S1, S2, S3, NOWHERE]), ["s1", "s2", "s3"]);
  assertEquals(ids([S1, { id: "x", lat: null, lng: null }] as never), ["s1"]);
});

Deno.test("buildPoints: a start that rounds to 0,0 is still a start", () => {
  const [start] = buildPoints({ lat: 0.001, lng: 0.001 }, [S1]);
  assertEquals([start.stopId, Math.abs(start.lat), Math.abs(start.lng)], [null, 0, 0]);
});

Deno.test("hashPoints changes with the order, a stop's id and a coordinate, and nothing else", async () => {
  const points = buildPoints({ lat: 38.62703, lng: -90.1994 }, [S1, S2, S3]);
  const hash = await hashPoints(points);
  assertEquals(await hashPoints(structuredClone(points)), hash);
  // A few metres, in the same square.
  assertEquals(await hashPoints(buildPoints({ lat: 38.62704, lng: -90.1994 }, [S1, S2, S3])), hash);
  for (const other of [
    buildPoints({ lat: 38.62703, lng: -90.1994 }, [S2, S1, S3]),
    buildPoints({ lat: 38.62703, lng: -90.1994 }, [{ ...S1, id: "s9" }, S2, S3]),
    buildPoints({ lat: 38.62703, lng: -90.1994 }, [{ ...S1, lat: 38.00001 }, S2, S3]),
    buildPoints(null, [S1, S2, S3]),
  ]) assertNotEquals(await hashPoints(other), hash);
});
