import { inject, Injectable } from '@angular/core';
import { Campground } from '../models/campground.model';
import { SupabaseService } from './supabase.service';

export interface Coordinates {
  lat: number;
  lng: number;
}

/** One row of the Finder's name search (`search_campgrounds_by_name`). */
export interface NameMatch {
  id: string;
  name: string;
  agency: string;
  state: string | null;
  lat: number;
  lng: number;
}

const PAGE_SIZE = 1000;

/* eslint-disable @typescript-eslint/no-explicit-any */
function toCampground(row: any): Campground {
  return {
    id: row.id,
    parkCode: row.park_code ?? null,
    name: row.name,
    description: row.description,
    lat: row.lat,
    lng: row.lng,
    agency: row.agency,
    state: row.state ?? null,
    amenities: row.amenities ?? {},
    fees: row.fees ?? [],
    reservationUrl: row.reservation_url,
    // An MDC row's link is the area's map, not directions: without it, Directions opens Google Maps.
    directionsUrl: row.id.startsWith('mdc:') ? '' : row.directions_url,
    images: row.images ?? [],
    contact: row.contact,
    distanceMeters: row.distance_m ?? 0,
    retired: row.retired === true,
  };
}

@Injectable({ providedIn: 'root' })
export class CampgroundsService {
  private readonly supabase = inject(SupabaseService);

  async getNearest(
    coords: Coordinates,
    agencies: string[],
    maxDistanceMeters: number,
    states?: string[],
    parks?: string[],
  ): Promise<Campground[]> {
    const results: Campground[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await this.supabase.client
        .rpc('nearest_campgrounds', {
          user_lat: coords.lat,
          user_lng: coords.lng,
          agency_filter: agencies,
          max_distance_m: maxDistanceMeters,
          state_filter: states ?? null,
          park_filter: parks ?? null,
        })
        .range(from, from + PAGE_SIZE - 1);
      if (error) {
        throw error;
      }
      const rows = data ?? [];
      results.push(...rows.map(toCampground));
      if (rows.length < PAGE_SIZE) {
        return results;
      }
    }
  }

  async getByIds(ids: string[], agencies?: string[]): Promise<Campground[]> {
    if (ids.length === 0) {
      return [];
    }
    const { data, error } = await this.supabase.client.rpc('get_campgrounds_by_ids', {
      campground_ids: ids,
      agency_filter: agencies ?? null,
    });
    if (error) {
      throw error;
    }
    return (data ?? []).map(toCampground);
  }

  async getParkCodes(): Promise<string[]> {
    const codes = new Set<string>();
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await this.supabase.client
        .from('campgrounds')
        .select('park_code')
        .not('park_code', 'is', null)
        .order('id')
        .range(from, from + PAGE_SIZE - 1);
      if (error) {
        throw error;
      }
      const rows = data ?? [];
      rows.forEach((r) => codes.add(r.park_code));
      if (rows.length < PAGE_SIZE) {
        return [...codes].sort();
      }
    }
  }

  async getParkNames(): Promise<Record<string, string>> {
    const { data, error } = await this.supabase.client.from('parks').select('park_code, name');
    if (error) {
      throw error;
    }
    return Object.fromEntries((data ?? []).map((p) => [p.park_code, p.name]));
  }

  async searchByName(query: string): Promise<{ id: string; name: string }[]> {
    const escaped = query.replace(/[\\%_]/g, '\\$&');
    const { data, error } = await this.supabase.client
      .from('campgrounds')
      .select('id, name')
      .ilike('name', `%${escaped}%`)
      .limit(20);
    if (error) {
      throw error;
    }
    return data ?? [];
  }

  /** The Finder's name search: up to 10 Searchable, non-retired campgrounds, best match first. */
  async findByName(query: string): Promise<NameMatch[]> {
    const { data, error } = await this.supabase.client.rpc('search_campgrounds_by_name', {
      q: query,
      max_results: 10,
    });
    if (error) {
      throw error;
    }
    return (data ?? []).map((row: NameMatch) => ({
      id: row.id,
      name: row.name,
      agency: row.agency,
      state: row.state ?? null,
      lat: row.lat,
      lng: row.lng,
    }));
  }
}
