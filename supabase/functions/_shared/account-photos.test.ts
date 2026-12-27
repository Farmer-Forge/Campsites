import { assertEquals, assertRejects } from "jsr:@std/assert";
import { type PhotoStore, removeAccountPhotos } from "./account-photos.ts";

// A store that holds names in memory and answers at most 1,000 at a time, as the database does.
function fake(count: number, over: Partial<PhotoStore> = {}) {
  const files = new Set(Array.from({ length: count }, (_, n) => `7/1/${String(n).padStart(5, "0")}.jpg`));
  const batches: number[] = [];
  const store: PhotoStore = {
    list: () => Promise.resolve([...files].sort().slice(0, 1000)),
    remove: (names) => {
      batches.push(names.length);
      for (const name of names) files.delete(name);
      return Promise.resolve();
    },
    ...over,
  };
  return { files, batches, store };
}

Deno.test("no files: nothing is removed", async () => {
  const { batches, store } = fake(0);
  assertEquals(await removeAccountPhotos(store, "u"), 0);
  assertEquals(batches, []);
});

Deno.test("files go in batches of 100", async () => {
  const { files, batches, store } = fake(250);
  assertEquals(await removeAccountPhotos(store, "u"), 250);
  assertEquals(files.size, 0);
  assertEquals(batches, [100, 100, 50]);
});

Deno.test("more than 1,000 files: it asks again until none are left", async () => {
  const { files, store } = fake(2105);
  assertEquals(await removeAccountPhotos(store, "u"), 2105);
  assertEquals(files.size, 0);
});

Deno.test("asking fails: it throws, and removes nothing", async () => {
  const { batches, store } = fake(3, { list: () => Promise.reject(new Error("no such function")) });
  await assertRejects(() => removeAccountPhotos(store, "u"), Error, "no such function");
  assertEquals(batches, []);
});

Deno.test("removing fails: it throws", async () => {
  const { store } = fake(3, { remove: () => Promise.reject(new Error("storage is down")) });
  await assertRejects(() => removeAccountPhotos(store, "u"), Error, "storage is down");
});

Deno.test("a removal that leaves a file in place without an error: it throws, and doesn't go round for ever", async () => {
  const { files, store } = fake(3);
  const stubborn = { ...store, remove: (names: string[]) => store.remove(names.slice(1)) };
  await assertRejects(() => removeAccountPhotos(stubborn, "u"), Error, "could not be removed");
  assertEquals(files.size, 1);
});
