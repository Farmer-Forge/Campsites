/** One stretch of driving, joined to its stops by id: never by its place in the list. */
export interface RouteLeg {
  /** Null when it leaves the start area. */
  fromStopId: string | null;
  toStopId: string;
  metres: number;
  seconds: number;
}

export interface TripRoute {
  /** Longitude first, as the function sends it. */
  line: [lng: number, lat: number][];
  legs: RouteLeg[];
  metres: number;
  seconds: number;
  fromStartArea: boolean;
}

/** What the trip-route function answers. "failed" also stands for no answer at all. */
export type TripRouteAnswer =
  | ({ status: 'ok' } & TripRoute)
  | { status: 'no_route' | 'too_many_stops' | 'in_progress' | 'out_of_date' | 'limit_reached' | 'failed' };

/** A stop as the labels need it. `placed` is false when the campground has no location. */
export interface RouteStop {
  stopId: string;
  name: string;
  placed: boolean;
}

/** "142 mi · 2 h 35 min": whole miles (one decimal under 10), and 5-minute steps (single minutes under an hour). */
export function driveText(metres: number, seconds: number): string {
  const miles = metres / 1609.344;
  const tenths = Math.round(miles * 10) / 10;
  const far = tenths < 10 ? String(tenths) : Math.round(miles).toLocaleString('en-US');
  let minutes = Math.round(seconds / 60);
  if (minutes >= 60) {
    minutes = Math.round(minutes / 5) * 5;
  }
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  const time = [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ');
  return `${far} mi · ${time}`;
}

/** Whether the route is for these stops, in this order, with this start: an answer can be for an older trip. */
export function routeFits(route: TripRoute, stops: RouteStop[], hasStart: boolean): boolean {
  const ids = stops.filter((s) => s.placed).map((s) => s.stopId);
  const want = [...(hasStart ? [null] : []), ...ids];
  return (
    route.fromStartArea === hasStart &&
    route.legs.length === want.length - 1 &&
    route.legs.every((leg, i) => leg.fromStopId === want[i] && leg.toStopId === want[i + 1])
  );
}

/** The words above each stop, by stop id: the drive that ends there. */
export function legLabels(route: TripRoute, stops: RouteStop[]): Map<string, string> {
  const labels = new Map<string, string>();
  for (const { fromStopId, toStopId, metres, seconds } of route.legs) {
    const drive = driveText(metres, seconds);
    const to = stops.findIndex((s) => s.stopId === toStopId);
    const from = stops.findIndex((s) => s.stopId === fromStopId);
    if (fromStopId === null) {
      labels.set(toStopId, `about ${drive} from your start area`);
    } else {
      // Stops with no location in between are passed over, so say where the drive is measured from.
      labels.set(toStopId, to - from === 1 ? drive : `${drive} from ${stops[from].name}`);
    }
  }
  return labels;
}
