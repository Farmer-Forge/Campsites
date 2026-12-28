import { inject, Injectable, signal } from '@angular/core';
import { Trip, TripStartChange, TripStop } from '../models/trip.model';
import { CampgroundsService } from './campgrounds.service';
import { SupabaseService } from './supabase.service';

const TRIP_COLUMNS = 'id, name, created_at, starts_on, start_label, start_lat, start_lng';

/* eslint-disable @typescript-eslint/no-explicit-any */
function toTrip(row: any): Trip {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    startsOn: row.starts_on,
    start: row.start_lat === null ? null : { label: row.start_label, lat: row.start_lat, lng: row.start_lng },
  };
}

@Injectable({ providedIn: 'root' })
export class TripsService {
  private readonly supabase = inject(SupabaseService);
  private readonly campgrounds = inject(CampgroundsService);
  readonly trips = signal<Trip[]>([]);

  constructor() {
    this.supabase.onSignOut(() => this.trips.set([]));
  }

  async loadTrips(): Promise<void> {
    const userId = this.supabase.session()?.user.id;
    if (!userId) {
      this.trips.set([]);
      return;
    }
    const { data, error } = await this.supabase.client
      .from('trips')
      .select(TRIP_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) {
      throw error;
    }
    this.trips.set((data ?? []).map(toTrip));
  }

  async getTrip(id: string): Promise<Trip | null> {
    const userId = this.supabase.session()?.user.id;
    if (!userId) {
      return null;
    }
    const { data, error } = await this.supabase.client
      .from('trips')
      .select(TRIP_COLUMNS)
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return data ? toTrip(data) : null;
  }

  async getTripStops(id: string): Promise<TripStop[]> {
    const { data, error } = await this.supabase.client
      .from('trip_stops')
      .select('id, campground_id, position, nights')
      .eq('trip_id', id)
      .order('position');
    if (error) {
      throw error;
    }
    const stops = data ?? [];
    const campgrounds = await this.campgrounds.getByIds(stops.map((s) => s.campground_id));
    const byId = new Map(campgrounds.map((c) => [c.id, c]));
    return stops.flatMap((s) => {
      const campground = byId.get(s.campground_id);
      return campground ? [{ stopId: s.id, campground, nights: s.nights }] : [];
    });
  }

  async loadAllStops(tripIds: string[]): Promise<Map<string, TripStop[]>> {
    const result = new Map<string, TripStop[]>(tripIds.map((id) => [id, []]));
    if (tripIds.length === 0) {
      return result;
    }
    const { data, error } = await this.supabase.client
      .from('trip_stops')
      .select('id, trip_id, campground_id, position, nights')
      .in('trip_id', tripIds)
      .order('position');
    if (error) {
      throw error;
    }
    const rows = data ?? [];
    const campgrounds = await this.campgrounds.getByIds([...new Set(rows.map((r) => r.campground_id as string))]);
    const byId = new Map(campgrounds.map((c) => [c.id, c]));
    for (const row of rows) {
      const campground = byId.get(row.campground_id);
      if (campground) {
        result.get(row.trip_id)?.push({ stopId: row.id, campground, nights: row.nights });
      }
    }
    return result;
  }

  async createTrip(name: string, campgroundIds: string[]): Promise<string> {
    const userId = this.supabase.session()?.user.id;
    if (!userId) {
      throw new Error('Not signed in');
    }
    const { data: trip, error } = await this.supabase.client
      .from('trips')
      .insert({ user_id: userId, name })
      .select('id')
      .single();
    if (error) {
      throw error;
    }
    const { error: stopsError } = await this.supabase.client
      .from('trip_stops')
      .insert(campgroundIds.map((campground_id, position) => ({ trip_id: trip.id, campground_id, position })));
    if (stopsError) {
      await this.supabase.client.from('trips').delete().eq('id', trip.id);
      throw stopsError;
    }
    await this.loadTrips();
    return trip.id;
  }

  async renameTrip(id: string, name: string): Promise<void> {
    const { data, error } = await this.supabase.client.from('trips').update({ name }).eq('id', id).select();
    if (error) {
      throw error;
    }
    if (!data || data.length === 0) {
      throw new Error('No matching trip to rename');
    }
    this.trips.update((trips) => trips.map((t) => (t.id === id ? { ...t, name } : t)));
  }

  /** Saves the parts given, in one update. A null start clears the point, name included. */
  async setStart(tripId: string, change: TripStartChange): Promise<void> {
    const { start, startsOn } = change;
    const { data, error } = await this.supabase.client
      .from('trips')
      .update({
        ...(start !== undefined && {
          start_label: start?.label ?? null,
          start_lat: start?.lat ?? null,
          start_lng: start?.lng ?? null,
        }),
        ...(startsOn !== undefined && { starts_on: startsOn }),
      })
      .eq('id', tripId)
      .select('id');
    if (error) {
      throw error;
    }
    if (!data || data.length === 0) {
      throw new Error('No matching trip to change');
    }
    this.trips.update((trips) => trips.map((t) => (t.id === tripId ? { ...t, ...change } : t)));
  }

  async setNights(tripId: string, stopId: string, nights: number): Promise<void> {
    const { data, error } = await this.supabase.client
      .from('trip_stops')
      .update({ nights })
      .eq('id', stopId)
      .eq('trip_id', tripId)
      .select('id');
    if (error) {
      throw error;
    }
    if (!data || data.length === 0) {
      throw new Error('No matching stop to change');
    }
  }

  async deleteTrip(id: string): Promise<void> {
    const { data, error } = await this.supabase.client.from('trips').delete().eq('id', id).select();
    if (error) {
      throw error;
    }
    if (!data || data.length === 0) {
      throw new Error('No matching trip to delete');
    }
    this.trips.update((trips) => trips.filter((t) => t.id !== id));
  }

  async addStop(tripId: string, campgroundId: string): Promise<void> {
    const { data, error } = await this.supabase.client
      .from('trip_stops')
      .select('position')
      .eq('trip_id', tripId)
      .order('position', { ascending: false })
      .limit(1);
    if (error) {
      throw error;
    }
    const position = data && data.length > 0 ? data[0].position + 1 : 0;
    const { error: insertError } = await this.supabase.client
      .from('trip_stops')
      .insert({ trip_id: tripId, campground_id: campgroundId, position });
    if (insertError) {
      throw insertError;
    }
  }

  async removeStop(tripId: string, stopId: string): Promise<void> {
    const { error } = await this.supabase.client.from('trip_stops').delete().eq('id', stopId).eq('trip_id', tripId);
    if (error) {
      throw error;
    }
  }

  async getTripIdsForCampground(id: string): Promise<string[]> {
    const { data, error } = await this.supabase.client.from('trip_stops').select('trip_id').eq('campground_id', id);
    if (error) {
      throw error;
    }
    return [...new Set((data ?? []).map((r) => r.trip_id as string))];
  }

  async reorderStops(tripId: string, orderedStopIds: string[]): Promise<void> {
    const { error } = await this.supabase.client.rpc('reorder_trip_stops', {
      p_trip_id: tripId,
      p_stop_ids: orderedStopIds,
    });
    if (error) {
      throw error;
    }
  }
}
