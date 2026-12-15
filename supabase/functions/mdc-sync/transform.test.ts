import { assert, assertEquals, assertThrows } from "jsr:@std/assert";
import {
  ArcGisFeature,
  AreaFacts,
  CampingPoint,
  describe,
  representative,
  safeUrl,
  toAreaFacts,
  toCampingPoint,
  toRows,
} from "./transform.ts";

const camping = JSON.parse(await Deno.readTextFile(new URL("./fixtures/camping.json", import.meta.url))) as {
  features: ArcGisFeature[];
};
const areas = JSON.parse(await Deno.readTextFile(new URL("./fixtures/areas.json", import.meta.url))) as {
  features: ArcGisFeature[];
};

const points = camping.features.map(toCampingPoint).filter((p): p is CampingPoint => p !== null);
const facts = new Map<number, AreaFacts>(
  areas.features.map(toAreaFacts).filter((e): e is [number, AreaFacts] => e !== null),
);
const { rows, nameless } = toRows(points, facts);
const byId = new Map(rows.map((r) => [r.id, r]));

Deno.test("one row per Conservation area, sorted by Area_ID", () => {
  assertEquals(rows.map((r) => r.id), ["mdc:7307", "mdc:8426", "mdc:9016", "mdc:9134", "mdc:999999"]);
  assertEquals(nameless, []);
  assertEquals(rows.reduce((n, r) => n + r.camping_points, 0), camping.features.length);
});

Deno.test("Amidon: official name, its one point, MDC's links", () => {
  const a = byId.get("mdc:8426")!;
  assertEquals(a.name, "Amidon Memorial Conservation Area");
  assertEquals(a.camping_points, 1);
  assertEquals(a.designated_points, 0);
  assertEquals([a.lat.toFixed(4), a.lng.toFixed(4)], ["37.5449", "-90.1516"]);
  assertEquals(a.reservation_url, "https://mdc.mo.gov/conservation-area/a8426");
  assertEquals(a.directions_url, "https://mdc.mo.gov/media/area/map/8426");
  assertEquals(a.reg_link, "https://mdc.mo.gov/discover-nature/places/area-regs/8426");
  assertEquals(a.county, "Bollinger, Madison");
  assert(a.description.startsWith("Primitive camping at 1 marked spot on this Missouri Department of Conservation area"));
});

Deno.test("Sugar Creek: 16 points, pinned at one of them, the one nearest their average", () => {
  const s = byId.get("mdc:7307")!;
  assertEquals(s.camping_points, 16);
  const mine = points.filter((p) => p.areaId === 7307);
  assert(mine.some((p) => p.lat === s.lat && p.lng === s.lng), "the pin is a real camping point");
  const rep = representative(mine);
  assertEquals([rep.lat, rep.lng], [s.lat, s.lng]);
  assert(s.description.includes("16 marked spots across this"));
});

Deno.test("an area with no facts row keeps the camping layer's name and no links", () => {
  const t = byId.get("mdc:999999")!;
  assertEquals(t.name, "Test Hollow CA");
  assertEquals([t.reservation_url, t.directions_url, t.county], ["", "", ""]);
  assertEquals(t.has_facts, false);
  assertEquals(byId.get("mdc:8426")!.has_facts, true);
  assertEquals(t.designated_points, 1);
  assert(t.description.startsWith("Designated camping at 1 marked spot"));
});

Deno.test("representative: nearest the average, ties to the lowest OBJECTID", () => {
  const p = (objectId: number, lng: number, lat: number): CampingPoint => ({
    objectId, areaId: 1, areaName: "X", designated: false, lng, lat,
  });
  assertEquals(representative([p(3, -92, 38), p(1, -92.2, 38), p(2, -91.8, 38)]).objectId, 3);
  assertEquals(representative([p(5, -92.1, 38), p(4, -91.9, 38)]).objectId, 4);
  assertThrows(() => representative([]));
});

Deno.test("describe: primitive, designated, mixed; singular and plural", () => {
  assert(describe(1, 0).startsWith("Primitive camping at 1 marked spot on this"));
  assert(describe(4, 4).startsWith("Designated camping at 4 marked spots across this"));
  assert(describe(4, 1).startsWith("Designated and primitive camping at 4 marked spots"));
  assert(describe(2, 0).endsWith("Check the area's regulations before you go."));
});

Deno.test("the description is stored HTML-escaped", () => {
  assert(byId.get("mdc:8426")!.description.includes("area&#39;s regulations"));
  assert(!byId.get("mdc:8426")!.description.includes("'"));
});

Deno.test("toCampingPoint drops features with no area or no usable point", () => {
  const ok = { attributes: { OBJECTID: 1, Type: "Primitive Camping Area", Area_ID: 5, Area_Name: "A" }, geometry: { x: -92, y: 38 } };
  assert(toCampingPoint(ok) !== null);
  assertEquals(toCampingPoint({ ...ok, attributes: { ...ok.attributes, Area_ID: null } }), null);
  assertEquals(toCampingPoint({ ...ok, attributes: { ...ok.attributes, Area_ID: 5.5 } }), null);
  assertEquals(toCampingPoint({ ...ok, geometry: null }), null);
  assertEquals(toCampingPoint({ ...ok, geometry: { x: 0, y: 0 } }), null);
  assertEquals(toCampingPoint({ ...ok, geometry: { x: "-92", y: 38 } }), null);
  assertEquals(toCampingPoint({ ...ok, geometry: { x: -92, y: 95 } }), null);
});

Deno.test("safeUrl keeps http(s) only", () => {
  assertEquals(safeUrl("https://mdc.mo.gov/x"), "https://mdc.mo.gov/x");
  assertEquals(safeUrl("javascript:alert(1)"), "");
  assertEquals(safeUrl("not a url"), "");
  assertEquals(safeUrl(42), "");
});

Deno.test("an area whose facts row has a bad link keeps no link", () => {
  const f = toAreaFacts({ attributes: { Area_ID: 9, OFF_Name: "Y", Sum_Link: "javascript:x", Map_Link: "", Reg_Link: null } })!;
  assertEquals(f[1].sumLink, "");
  const { rows: r } = toRows([{ objectId: 1, areaId: 9, areaName: "Y CA", designated: false, lng: -92, lat: 38 }], new Map([f]));
  assertEquals(r[0].reservation_url, "");
  assertEquals(r[0].name, "Y");
});

Deno.test("an area with no name in either layer is nameless, never a row", () => {
  const pt = (objectId: number, areaId: number, areaName: string): CampingPoint => ({
    objectId, areaId, areaName, designated: false, lng: -92, lat: 38,
  });
  const out = toRows([pt(1, 5, ""), pt(2, 6, "Six CA")], new Map());
  assertEquals(out.rows.map((r) => r.id), ["mdc:6"]);
  assertEquals(out.nameless, ["mdc:5"]);
});
