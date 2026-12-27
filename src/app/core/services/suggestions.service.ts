import { inject, Injectable } from '@angular/core';
import {
  ApprovalInput,
  DuplicateHint,
  QueuedSuggestion,
  Suggestion,
  SuggestionInput,
  SuggestionStatus,
} from '../models/suggestion.model';
import { SupabaseService } from './supabase.service';

/* eslint-disable @typescript-eslint/no-explicit-any */
function toSuggestion(row: any): Suggestion {
  return {
    id: row.id,
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    website: row.website ?? null,
    notes: row.notes ?? null,
    status: row.status,
    reviewNote: row.review_note ?? null,
    campgroundId: row.campground_id ?? null,
    createdAt: row.created_at,
  };
}

function toHint(hint: any): DuplicateHint {
  return {
    id: hint.id,
    name: hint.name,
    agency: hint.agency,
    state: hint.state ?? null,
    lat: hint.lat,
    lng: hint.lng,
    distanceMeters: hint.distance_m,
    similarity: hint.similarity,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** The codes the Suggestion functions raise with a sentence written for people. */
const PLAIN_CODES = ['22023', '42501', 'P0001', 'P0002'];

/** The function's own sentence when it wrote one for people; otherwise the fallback. */
export function suggestionError(err: unknown, fallback: string): string {
  const e = (err ?? {}) as { code?: string; message?: string };
  // Postgres's own 42501 ("permission denied for function …", an expired sign-in) isn't written for people.
  const plain = PLAIN_CODES.includes(e.code ?? '') && !e.message?.startsWith('permission denied');
  return plain && e.message ? e.message : fallback;
}

/** True when someone else reviewed the Suggestion first, or it's gone: the queue on screen is out of date. */
export function isStaleReview(err: unknown): boolean {
  return ['P0001', 'P0002'].includes((err as { code?: string } | null)?.code ?? '');
}

/** Suggest a campground, and the Moderators' queue (MDC design, Part C). Every write is a database function. */
@Injectable({ providedIn: 'root' })
export class SuggestionsService {
  private readonly supabase = inject(SupabaseService);

  /** Is the signed-in user a Moderator? False when it can't be found out. */
  async isModerator(): Promise<boolean> {
    const { data, error } = await this.supabase.client.rpc('is_moderator');
    return !error && data === true;
  }

  async suggest(input: SuggestionInput): Promise<void> {
    const { error } = await this.supabase.client.rpc('suggest_campground', input);
    if (error) throw error;
  }

  /** The signed-in user's own Suggestions, newest first. */
  async mine(): Promise<Suggestion[]> {
    const { data, error } = await this.supabase.client.rpc('my_campground_suggestions');
    if (error) throw error;
    return (data ?? []).map(toSuggestion);
  }

  /** Up to 100 Suggestions with one status, or with any (null). Moderators only. */
  async queue(status: SuggestionStatus | null): Promise<QueuedSuggestion[]> {
    const { data, error } = await this.supabase.client.rpc('moderation_queue', { status_filter: status });
    if (error) throw error;
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    return (data ?? []).map((row: any) => ({
      ...toSuggestion(row),
      senderName: row.sender_name ?? null,
      hints: (row.duplicate_hints ?? []).map(toHint),
    }));
  }

  async approve(id: string, input: ApprovalInput): Promise<void> {
    const { error } = await this.supabase.client.rpc('approve_campground_suggestion', { suggestion_id: id, ...input });
    if (error) throw error;
  }

  async reject(id: string, note: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('reject_campground_suggestion', {
      suggestion_id: id,
      review_note: note,
    });
    if (error) throw error;
  }
}
