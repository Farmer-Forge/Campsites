// Before an account is deleted, its photo files in Gear are removed (GearForge
// spec 2026-12-26, section 5). Files in Storage have no foreign key to the
// user, so deleting the user alone would leave them behind. Campsites and Gear
// share one login, so both ways to delete an account come through here.

// The parts of a Supabase client used here. Importing the client's own type
// would make `deno test supabase/functions` resolve the whole package, and fail.
type Failure = { message: string } | null;
type AdminClient = {
  schema(name: "gear"): {
    rpc(name: "account_photo_files", args: { p_profile_id: string }): PromiseLike<{ data: unknown; error: Failure }>;
  };
  storage: { from(bucket: string): { remove(names: string[]): PromiseLike<{ error: Failure }> } };
};

const BUCKET = "item-photos";
const BATCH = 100;

/** Asks for the person's files (up to 1,000 at a time) and removes them. */
export type PhotoStore = {
  list(userId: string): Promise<string[]>;
  remove(names: string[]): Promise<void>;
};

/** Must be given the service-role client: nobody else may ask for these files. */
export function photoStore(admin: AdminClient): PhotoStore {
  return {
    async list(userId) {
      const { data, error } = await admin.schema("gear").rpc("account_photo_files", { p_profile_id: userId });
      if (error) throw new Error(`asking for the photo files failed: ${error.message}`);
      return (data ?? []) as string[];
    },
    async remove(names) {
      const { error } = await admin.storage.from(BUCKET).remove(names);
      if (error) throw new Error(`removing photo files failed: ${error.message}`);
    },
  };
}

/**
 * Removes every photo file of a person's own household, and returns how many.
 * Throws if any is still there: the caller must then not delete the user.
 * Safe to run again after it stopped half way.
 */
export async function removeAccountPhotos(store: PhotoStore, userId: string): Promise<number> {
  let removed = 0;
  let before: string[] = [];
  for (;;) {
    const names = await store.list(userId);
    if (names.length === 0) return removed;
    // Storage answers a removal that did nothing without an error.
    const seen = new Set(before);
    if (names.some((name) => seen.has(name))) throw new Error("some photo files could not be removed");
    for (let n = 0; n < names.length; n += BATCH) await store.remove(names.slice(n, n + BATCH));
    removed += names.length;
    before = names;
  }
}
