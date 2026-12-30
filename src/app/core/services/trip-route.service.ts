import { inject, Injectable } from '@angular/core';
import { TripRouteAnswer } from '../util/trip-route';
import { SupabaseService } from './supabase.service';

/** Longer than the function gives the provider (15 s), so a lost connection ends too. */
const TIMEOUT_MS = 30_000;

/** A trip's driving route, from the trip-route function. Only the trip's id is sent. */
@Injectable({ providedIn: 'root' })
export class TripRouteService {
  private readonly supabase = inject(SupabaseService);

  /** Never throws: anything but an answer is "failed". */
  async getRoute(tripId: string): Promise<TripRouteAnswer> {
    try {
      const { data, error } = await this.supabase.client.functions.invoke<TripRouteAnswer>('trip-route', {
        body: { tripId },
        timeout: TIMEOUT_MS,
      });
      return error || !data?.status ? { status: 'failed' } : data;
    } catch {
      return { status: 'failed' };
    }
  }
}
