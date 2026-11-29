/** A user's named set of Finder filters (spec 3, change #15; table saved_filters, 0028). */
export interface SavedFilter {
  id: number;
  name: string;
  agencies: string[];
  /** null: all states. */
  states: string[] | null;
  /** null: all parks; '' stands for "Not in a national park". */
  parks: string[] | null;
  isNearMe: boolean;
  radiusMiles: number;
}

export type SavedFilterInput = Omit<SavedFilter, 'id'>;
