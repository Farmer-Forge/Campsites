export type SuggestionStatus = 'pending' | 'approved' | 'rejected';

/** A signed-in user's request to add a Campground (CONTEXT.md, Suggestion). */
export interface Suggestion {
  id: string;
  name: string;
  lat: number;
  lng: number;
  website: string | null;
  notes: string | null;
  status: SuggestionStatus;
  reviewNote: string | null;
  /** The Campground it became; null until it's approved, or if that Campground was removed since. */
  campgroundId: string | null;
  createdAt: string;
}

/** A campground already in Campsites that a Suggestion may repeat: close by, or alike by name. */
export interface DuplicateHint {
  id: string;
  name: string;
  agency: string;
  state: string | null;
  lat: number;
  lng: number;
  distanceMeters: number;
  similarity: number;
}

/** A Suggestion as a Moderator sees it. */
export interface QueuedSuggestion extends Suggestion {
  /** Null when the sender's account is gone. */
  senderName: string | null;
  hints: DuplicateHint[];
}

export interface SuggestionInput {
  name: string;
  lat: number | null;
  lng: number | null;
  website: string;
  notes: string;
}

export interface ApprovalInput {
  name: string;
  lat: number | null;
  lng: number | null;
  agency: string | null;
  website: string;
  description: string;
}

/** The words people see for each status. */
export const STATUS_LABELS: Record<SuggestionStatus, string> = {
  pending: 'Pending',
  approved: 'Added',
  rejected: 'Not added',
};
