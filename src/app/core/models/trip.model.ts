import { Campground } from './campground.model';

/** Where a trip begins: often someone's home, so only its owner sees it. */
export interface TripStart {
  label: string | null;
  lat: number;
  lng: number;
}

export interface Trip {
  id: string;
  name: string;
  createdAt: string;
  /** The first day, YYYY-MM-DD. */
  startsOn: string | null;
  start: TripStart | null;
}

/** What a save changes: a part left out stays as it is, and null clears it. */
export type TripStartChange = Partial<Pick<Trip, 'start' | 'startsOn'>>;

export interface TripStop {
  stopId: string;
  campground: Campground;
  /** Nights spent here, 0 to 60; 0 is passing through. */
  nights: number;
}
