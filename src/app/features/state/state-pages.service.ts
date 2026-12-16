import { inject, Injectable, makeStateKey, PLATFORM_ID, TransferState } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ResolveFn } from '@angular/router';
import { CampgroundsService } from '../../core/services/campgrounds.service';
import { PageSeo } from '../../core/seo';
import { STATE_BY_SLUG, UsState } from '../../core/us-states';

/** The agencies, in the finder's order (it breaks ties between equal counts). */
const AGENCIES = ['NPS', 'USFS', 'BLM', 'USACE', 'FWS', 'STATE'];

/** Display names (design 2026-11-30, §7). */
export const AGENCY_NAMES: Record<string, string> = {
  NPS: 'National Park Service',
  USFS: 'Forest Service',
  BLM: 'Bureau of Land Management',
  USACE: 'Army Corps of Engineers',
  FWS: 'Fish & Wildlife Service',
  STATE: 'State parks, forests & conservation areas',
};

/** The intro sentence's pieces ("217 in national forests") and the description's places. */
const PHRASES: Record<string, (n: number) => string> = {
  USFS: (n) => `${n} in national forests`,
  BLM: (n) => `${n} on BLM land`,
  STATE: (n) => `${n} on state lands`,
  NPS: (n) => `${n} in national parks`,
  USACE: (n) => `${n} at Army Corps lakes`,
  FWS: (n) => `${n} on wildlife refuges`,
};
const PLACES: Record<string, string> = {
  USFS: 'national forests',
  BLM: 'BLM land',
  STATE: 'state lands',
  NPS: 'national parks',
  USACE: 'Army Corps lakes',
  FWS: 'wildlife refuges',
};

/** Any point: the state filter picks the rows; the order is by name. */
const CENTER = { lat: 39.8, lng: -98.6 };
/** The finder's "All": half the earth's circumference. */
const EVERYWHERE_METERS = 20038000;
const TITLE_MAX = 60;

/** One campground on a state page: only what the page shows, so the prerendered page stays small. */
export interface StateCampground {
  id: string;
  name: string;
  agency: string;
  lat: number;
  lng: number;
  reservationUrl: string | null;
  directionsUrl: string | null;
}

export interface AgencyCount {
  agency: string;
  name: string;
  count: number;
}

export interface StatePage {
  state: UsState;
  /** By name. */
  campgrounds: StateCampground[];
  /** Agencies with at least one campground, most first. */
  counts: AgencyCount[];
  intro: string;
  /** Undefined when the state has no campgrounds: the page gets noindex. */
  seo: PageSeo | undefined;
  /** The browser couldn't load the rows. */
  failed: boolean;
}

function joinAnd(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The page's words, from its rows (design 2026-11-30, §5.6 and §7). */
export function buildStatePage(state: UsState, campgrounds: StateCampground[], failed = false): StatePage {
  const n = campgrounds.length;
  const counts = AGENCIES.map((agency) => ({
    agency,
    name: AGENCY_NAMES[agency],
    count: campgrounds.filter((c) => c.agency === agency).length,
  }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count || AGENCIES.indexOf(a.agency) - AGENCIES.indexOf(b.agency));
  if (n === 0) {
    return {
      state,
      campgrounds,
      counts,
      intro: `Campsites doesn't list any public campgrounds in ${state.name} yet.`,
      seo: undefined,
      failed,
    };
  }
  const intro =
    `Campsites lists ${n} public campground${n === 1 ? '' : 's'} in ${state.name}: ` +
    `${joinAnd(counts.map((c) => PHRASES[c.agency](c.count)))}. ` +
    'Pick a spot on the map or start from your location to see the closest ones first.';
  const full = `Campgrounds in ${state.name}: ${n} Federal & State Sites | Campsites`;
  const title = full.length <= TITLE_MAX ? full : full.slice(0, full.lastIndexOf(' | '));
  const places = joinAnd(counts.slice(0, 3).map((c) => PLACES[c.agency]));
  const description = `Map of ${n} public campgrounds in ${state.name}: ${places}. With links to book and directions.`;
  return { state, campgrounds, counts, intro, seo: { title, description }, failed };
}

/**
 * Loads a state's rows once per app: while prerendering from Supabase (and hands them to the browser in
 * the page, as TransferState), in the browser from that hand-off or, after a link inside the app, from
 * Supabase. A prerender that can't load them fails the build, so an empty page never ships.
 */
@Injectable({ providedIn: 'root' })
export class StatePagesService {
  private readonly campgrounds = inject(CampgroundsService);
  private readonly transfer = inject(TransferState);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly pages = new Map<string, Promise<StatePage>>();

  load(state: UsState): Promise<StatePage> {
    let page = this.pages.get(state.code);
    if (!page) {
      page = this.fetch(state);
      this.pages.set(state.code, page);
    }
    return page;
  }

  private async fetch(state: UsState): Promise<StatePage> {
    const key = makeStateKey<StateCampground[]>(`state-campgrounds-${state.code}`);
    const handed = this.transfer.get(key, null);
    if (handed) return buildStatePage(state, handed);
    try {
      const rows = await this.campgrounds.getNearest(CENTER, AGENCIES, EVERYWHERE_METERS, [state.code]);
      const list: StateCampground[] = rows
        .map((c) => ({
          id: c.id,
          name: c.name,
          agency: c.agency,
          lat: c.lat,
          lng: c.lng,
          reservationUrl: c.reservationUrl || null,
          directionsUrl: c.directionsUrl || null,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
      if (!this.isBrowser) this.transfer.set(key, list);
      return buildStatePage(state, list);
    } catch (err) {
      if (!this.isBrowser) throw err;
      this.pages.delete(state.code);
      return buildStatePage(state, [], true);
    }
  }
}

function stateOf(slug: string | null): UsState {
  const state = slug ? STATE_BY_SLUG.get(slug) : undefined;
  if (!state) throw new Error(`no state page for "${slug}"`); // the route's canMatch lets only known slugs in
  return state;
}

export const statePageResolver: ResolveFn<StatePage> = (route) =>
  inject(StatePagesService).load(stateOf(route.paramMap.get('state')));

export const stateSeoResolver: ResolveFn<PageSeo | undefined> = (route) => {
  const pages = inject(StatePagesService);
  return pages.load(stateOf(route.paramMap.get('state'))).then((page) => page.seo);
};

export const stateTitleResolver: ResolveFn<string> = (route) =>
  `Campgrounds in ${stateOf(route.paramMap.get('state')).name}`;
