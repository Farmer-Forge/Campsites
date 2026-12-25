import { assertEquals } from "jsr:@std/assert";
import { toCampgroundRow, toParkRow } from "./transform.ts";

Deno.test("toCampgroundRow converts an NPS record into a PostGIS-ready row", () => {
  const record = {
    id: "abc123",
    parkCode: "acad",
    name: "Blackwoods Campground",
    description: "A campground in Acadia.",
    latitude: "44.3106",
    longitude: "-68.2044",
    amenities: { showers: "Yes" },
    fees: [{ cost: "30.00", description: "Per night" }],
    reservationUrl: "https://www.recreation.gov/camping/campgrounds/232473",
    directionsUrl: "https://www.nps.gov/acad/planyourvisit/camping.htm",
    images: [],
    contacts: {},
  };

  const row = toCampgroundRow(record);

  assertEquals(row?.id, "abc123");
  assertEquals(row?.location, "POINT(-68.2044 44.3106)");
  assertEquals(row?.park_code, "acad");
});

Deno.test("toCampgroundRow returns null when coordinates are missing", () => {
  const record = {
    id: "bad1",
    parkCode: "acad",
    name: "No Coords",
    description: "",
    latitude: "",
    longitude: "",
    amenities: {},
    fees: [],
    reservationUrl: "",
    directionsUrl: "",
    images: [],
    contacts: {},
  };

  assertEquals(toCampgroundRow(record), null);
});

Deno.test("toCampgroundRow reads state from the Physical address entry", () => {
  const record = {
    id: "phys1",
    parkCode: "acad",
    name: "Physical Address Campground",
    description: "",
    latitude: "44.3106",
    longitude: "-68.2044",
    amenities: {},
    fees: [],
    reservationUrl: "",
    directionsUrl: "",
    images: [],
    contacts: {},
    addresses: [
      { type: "Mailing", stateCode: "DC" },
      { type: "Physical", stateCode: "ME" },
    ],
  };

  const row = toCampgroundRow(record as any);

  assertEquals(row?.state, "ME");
});

Deno.test("toCampgroundRow falls back to the first address when none is typed Physical", () => {
  const record = {
    id: "mail1",
    parkCode: "acad",
    name: "Mailing Only Campground",
    description: "",
    latitude: "44.3106",
    longitude: "-68.2044",
    amenities: {},
    fees: [],
    reservationUrl: "",
    directionsUrl: "",
    images: [],
    contacts: {},
    addresses: [{ type: "Mailing", stateCode: "ME" }],
  };

  const row = toCampgroundRow(record as any);

  assertEquals(row?.state, "ME");
});

Deno.test("toCampgroundRow sets state to null when no address is present", () => {
  const record = {
    id: "noaddr1",
    parkCode: "acad",
    name: "No Address Campground",
    description: "",
    latitude: "44.3106",
    longitude: "-68.2044",
    amenities: {},
    fees: [],
    reservationUrl: "",
    directionsUrl: "",
    images: [],
    contacts: {},
  };

  const row = toCampgroundRow(record as any);

  assertEquals(row?.state, null);
});

Deno.test("toParkRow keeps the park code and short name", () => {
  const record = { parkCode: "grsm", name: "Great Smoky Mountains", fullName: "Great Smoky Mountains National Park" };

  assertEquals(toParkRow(record), { park_code: "grsm", name: "Great Smoky Mountains" });
});

Deno.test("toParkRow returns null when the code or name is missing", () => {
  assertEquals(toParkRow({ parkCode: "grsm", name: "" }), null);
  assertEquals(toParkRow({ parkCode: "", name: "Great Smoky Mountains" }), null);
});

Deno.test("toCampgroundRow flips Priest Rock's longitude back to the western hemisphere", () => {
  const record = {
    id: "7FDEE7A6-EB52-43E9-A4D8-193545AB5207",
    parkCode: "lacl",
    name: "Priest Rock Public Use Cabin",
    description: "",
    latitude: "60.3093333056",
    longitude: "154.177",
    amenities: {},
    fees: [],
    reservationUrl: "",
    directionsUrl: "",
    images: [],
    contacts: {},
  };

  assertEquals(toCampgroundRow(record)?.location, "POINT(-154.177 60.3093333056)");
  assertEquals(toCampgroundRow({ ...record, longitude: "-154.177" })?.location, "POINT(-154.177 60.3093333056)");
  assertEquals(toCampgroundRow({ ...record, id: "guam1", longitude: "144.7" })?.location, "POINT(144.7 60.3093333056)");
});

Deno.test("toCampgroundRow moves Fort Ebey from Texas to Washington", () => {
  const record = {
    id: "2E0F6571-F19E-4AE9-98AC-6AC486B48B7C",
    parkCode: "ebla",
    name: "Fort Ebey State Park",
    description: "",
    latitude: "35.6474198894",
    longitude: "-101.628934057",
    amenities: {},
    fees: [],
    reservationUrl: "",
    directionsUrl: "",
    images: [],
    contacts: {},
  };

  assertEquals(toCampgroundRow(record)?.location, "POINT(-122.7596487 48.2169165)");
  // NPS fixes its own point: keep theirs.
  assertEquals(
    toCampgroundRow({ ...record, latitude: "48.22", longitude: "-122.77" })?.location,
    "POINT(-122.77 48.22)",
  );
  // Another campground at the same Texas point is left alone.
  assertEquals(toCampgroundRow({ ...record, id: "tx1" })?.location, "POINT(-101.628934057 35.6474198894)");
});
