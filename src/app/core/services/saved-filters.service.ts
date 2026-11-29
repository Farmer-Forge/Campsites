import { inject, Injectable, signal } from '@angular/core';
import { SavedFilter, SavedFilterInput } from '../models/saved-filter.model';
import { SupabaseService } from './supabase.service';

const COLUMNS = 'id, name, agencies, states, parks, is_near_me, radius_miles';

/* eslint-disable @typescript-eslint/no-explicit-any */
function toSavedFilter(row: any): SavedFilter {
  return {
    id: row.id,
    name: row.name,
    agencies: row.agencies ?? [],
    states: row.states ?? null,
    parks: row.parks ?? null,
    isNearMe: row.is_near_me === true,
    radiusMiles: row.radius_miles,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** The signed-in user's saved filters (spec 3, change #15): loaded once per user, cleared on sign-out. */
@Injectable({ providedIn: 'root' })
export class SavedFiltersService {
  private readonly supabase = inject(SupabaseService);
  readonly list = signal<SavedFilter[]>([]);
  private loadedFor: string | null = null;
  /** Bumped by every save, delete and sign-out: a load that started before one is stale. */
  private generation = 0;

  constructor() {
    this.supabase.onSignOut(() => this.clear());
  }

  async load(): Promise<void> {
    const userId = this.supabase.session()?.user.id;
    if (!userId) {
      this.clear();
      return;
    }
    if (this.loadedFor === userId) return;
    const generation = ++this.generation;
    const { data, error } = await this.supabase.client
      .from('saved_filters')
      .select(COLUMNS)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });
    if (error) {
      throw error;
    }
    // A save, delete or sign-out happened meanwhile: this answer is stale, so ask again.
    if (generation !== this.generation) return this.load();
    this.list.set((data ?? []).map(toSavedFilter));
    this.loadedFor = userId;
  }

  async save(input: SavedFilterInput): Promise<void> {
    const userId = this.supabase.session()?.user.id;
    if (!userId) {
      throw new Error('Not signed in');
    }
    const { data, error } = await this.supabase.client
      .from('saved_filters')
      .insert({
        user_id: userId,
        name: input.name,
        agencies: input.agencies,
        states: input.states,
        parks: input.parks,
        is_near_me: input.isNearMe,
        radius_miles: input.radiusMiles,
      })
      .select(COLUMNS)
      .single();
    if (error) {
      throw error;
    }
    this.generation++;
    this.list.update((list) => [toSavedFilter(data), ...list]);
  }

  async remove(id: number): Promise<void> {
    const { error } = await this.supabase.client.from('saved_filters').delete().eq('id', id);
    if (error) {
      throw error;
    }
    this.generation++;
    this.list.update((list) => list.filter((f) => f.id !== id));
  }

  private clear(): void {
    this.generation++;
    this.list.set([]);
    this.loadedFor = null;
  }
}
