/** A place on a trip as the Google link needs it. `number` is the stop's number on the page (1 is the first). */
export interface RoutePoint {
  number: number;
  name: string;
  lat: number;
  lng: number;
}

export interface TripLink {
  /** The numbers of the first and last stop this link goes to. */
  from: number;
  to: number;
  url: string;
}

/** Google takes 3 waypoints in a phone's browser (9 elsewhere), so 3 + the destination on every device. */
const STOPS_PER_LINK = 4;

const at = (p: { lat: number; lng: number }): string => `${p.lat},${p.lng}`;

/**
 * Google Maps driving links for a trip, in order, at most 4 stops each. A later link starts at the
 * previous link's last stop. With no start point the first link names no origin, and Google uses the
 * device's location. Stops at 0,0 have no location: they're in no link and come back in `leftOut`.
 */
export function tripLinks(
  start: { lat: number; lng: number } | null,
  stops: RoutePoint[],
): { links: TripLink[]; leftOut: RoutePoint[] } {
  const isPlaced = (s: RoutePoint): boolean => !(s.lat === 0 && s.lng === 0);
  const placed = stops.filter(isPlaced);
  const links: TripLink[] = [];
  let origin = start;
  for (let i = 0; i < placed.length; i += STOPS_PER_LINK) {
    const group = placed.slice(i, i + STOPS_PER_LINK);
    const last = group[group.length - 1];
    const params = new URLSearchParams({ api: '1', travelmode: 'driving' });
    if (origin) params.set('origin', at(origin));
    params.set('destination', at(last));
    if (group.length > 1) params.set('waypoints', group.slice(0, -1).map(at).join('|'));
    links.push({ from: group[0].number, to: last.number, url: `https://www.google.com/maps/dir/?${params}` });
    origin = last;
  }
  return { links, leftOut: stops.filter((s) => !isPlaced(s)) };
}

/** The arrival date at each stop, as YYYY-MM-DD: the start date plus the nights at earlier stops. Plain calendar days, no time zone. */
export function arrivalDates(startsOn: string | null, nights: number[]): (string | null)[] {
  if (!startsOn) return nights.map(() => null);
  const day = new Date(`${startsOn}T00:00:00Z`);
  return nights.map((n) => {
    const arrive = day.toISOString().slice(0, 10);
    day.setUTCDate(day.getUTCDate() + n);
    return arrive;
  });
}
