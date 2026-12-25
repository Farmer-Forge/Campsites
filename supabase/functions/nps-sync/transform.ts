interface NpsAddressRecord {
  type?: string;
  stateCode?: string;
}

export interface NpsCampgroundRecord {
  id: string;
  parkCode: string;
  name: string;
  description: string;
  latitude: string;
  longitude: string;
  amenities: Record<string, unknown>;
  fees: unknown[];
  reservationUrl: string;
  directionsUrl: string;
  images: unknown[];
  contacts: unknown;
  addresses?: NpsAddressRecord[];
}

export interface CampgroundRow {
  id: string;
  park_code: string;
  name: string;
  description: string;
  location: string; // WKT, e.g. 'POINT(lng lat)'
  state: string | null;
  amenities: Record<string, unknown>;
  fees: unknown[];
  reservation_url: string;
  directions_url: string;
  images: unknown[];
  contact: unknown;
}

// NPS's field names here are this codebase's best recollection of its
// schema, unverified against a live response — a missing/renamed field
// must degrade to null, never throw.
function resolveState(addresses: NpsAddressRecord[] | undefined): string | null {
  if (!addresses || addresses.length === 0) return null;
  const physical = addresses.find((a) => a.type === "Physical");
  return (physical ?? addresses[0]).stateCode ?? null;
}

// "Priest Rock Public Use Cabin" (Alaska): NPS sends its longitude with the sign
// flipped (+154.18, in Russia). Corrected here so every sync stores the fixed value
// (Shawn, 2026-10-27). Not a general rule: real US places such as Guam have a
// positive longitude.
const PRIEST_ROCK_ID = "7FDEE7A6-EB52-43E9-A4D8-193545AB5207";

// "Fort Ebey State Park" (Washington): NPS sends a point in the Texas panhandle
// (35.647, -101.629), though its address says WA. Corrected to the campground's
// OpenStreetMap point (Shawn, 2026-12-24), so osm-sync also sees its own copy as the
// duplicate it is. Only a point east of -110 is replaced, so a fix by NPS wins.
const FORT_EBEY_ID = "2E0F6571-F19E-4AE9-98AC-6AC486B48B7C";
const FORT_EBEY_POINT = { lat: 48.2169165, lng: -122.7596487 };

export function toCampgroundRow(record: NpsCampgroundRecord): CampgroundRow | null {
  let lat = parseFloat(record.latitude);
  let lng = parseFloat(record.longitude);
  if (!record.id || Number.isNaN(lat) || Number.isNaN(lng)) {
    return null;
  }
  if (record.id === PRIEST_ROCK_ID && lng > 0) lng = -lng;
  if (record.id === FORT_EBEY_ID && lng > -110) ({ lat, lng } = FORT_EBEY_POINT);
  return {
    id: record.id,
    park_code: record.parkCode,
    name: record.name,
    description: record.description,
    location: `POINT(${lng} ${lat})`,
    state: resolveState(record.addresses),
    amenities: record.amenities ?? {},
    fees: record.fees ?? [],
    reservation_url: record.reservationUrl,
    directions_url: record.directionsUrl,
    images: record.images ?? [],
    contact: record.contacts ?? {},
  };
}

export interface NpsParkRecord {
  parkCode: string;
  name: string;
}

export interface ParkRow {
  park_code: string;
  name: string;
}

// `name` is NPS's short form ("Great Smoky Mountains"), not `fullName`
// ("Great Smoky Mountains National Park") — it's what fits the Finder's
// park filter.
export function toParkRow(record: NpsParkRecord): ParkRow | null {
  if (!record.parkCode || !record.name) return null;
  return { park_code: record.parkCode, name: record.name };
}
