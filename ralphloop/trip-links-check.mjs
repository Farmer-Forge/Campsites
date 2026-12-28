// The pure half of Part A, without a browser: node ralphloop/trip-links-check.mjs [path to trip-links.ts]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { tripLinks, arrivalDates } = await import(pathToFileURL(resolve(process.argv[2] ?? 'src/app/core/util/trip-links.ts')));
const stop = (n, lat = 30 + n, lng = -90 - n) => ({ number: n, name: `Stop ${n}`, lat, lng });
const read = (u) => { const q = new URL(u).searchParams; return { o: q.get('origin'), d: q.get('destination'), w: q.get('waypoints')?.split('|') ?? [], api: q.get('api'), mode: q.get('travelmode') }; };
const at = (s) => `${s.lat},${s.lng}`;
let n = 0; const ok = (name, f) => { f(); n++; console.log(`PASS ${n} ${name}`); };
const home = { lat: 38.62703, lng: -90.1994 };
for (const [count, links] of [[0, 0], [1, 1], [4, 1], [5, 2], [8, 2], [9, 3]]) ok(`${count} stops give ${links} links, every stop once and in order`, () => {
  const stops = Array.from({ length: count }, (_, i) => stop(i + 1)); const r = tripLinks(home, stops);
  assert.equal(r.links.length, links); assert.deepEqual(r.leftOut, []);
  const all = r.links.map((l) => read(l.url));
  assert.deepEqual(all.flatMap((q) => [...q.w, q.d]), stops.map(at));
  all.forEach((q, i) => { assert.ok(q.w.length <= 3); assert.equal(q.api, '1'); assert.equal(q.mode, 'driving'); assert.equal(q.o, i ? all[i - 1].d : at(home)); });
});
ok('labels: 1 to 4, 5 to 8, 9 to 9', () => assert.deepEqual(tripLinks(null, [1,2,3,4,5,6,7,8,9].map((i) => stop(i))).links.map((l) => [l.from, l.to]), [[1, 4], [5, 8], [9, 9]]));
ok('no start point: only the first link has no origin', () => assert.deepEqual(tripLinks(null, [1,2,3,4,5].map((i) => stop(i))).links.map((l) => read(l.url).o), [null, at(stop(4))]));
ok('stops at 0,0 are left out, named, and not counted', () => {
  const r = tripLinks(null, [stop(1, 0, 0), stop(2), stop(3), stop(4, 0, 0), stop(5), stop(6), stop(7, 0, 0)]);
  assert.equal(r.links.length, 1); assert.deepEqual([r.links[0].from, r.links[0].to], [2, 6]); assert.deepEqual(r.leftOut.map((s) => s.number), [1, 4, 7]);
});
ok('no stop with a location: no link', () => assert.equal(tripLinks(home, [stop(1, 0, 0)]).links.length, 0));
ok('a stop on the equator still counts', () => assert.equal(tripLinks(null, [stop(1, 0, -80)]).links.length, 1));
ok('the address is encoded', () => assert.match(tripLinks(home, [stop(1), stop(2)]).links[0].url, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&travelmode=driving&origin=38\.62703%2C-90\.1994&destination=32%2C-92&waypoints=31%2C-91$/));
ok('arrival dates over a month end, a leap day, 0 nights and a clock change', () => {
  assert.deepEqual(arrivalDates('2028-02-28', [1, 1, 0, 2]), ['2028-02-28', '2028-02-29', '2028-03-01', '2028-03-01']);
  assert.deepEqual(arrivalDates('2027-03-13', [1, 1, 1]), ['2027-03-13', '2027-03-14', '2027-03-15']);
  assert.deepEqual(arrivalDates(null, [1, 2]), [null, null]);
});
console.log(`TRIP LINKS CHECK PASSED: all ${n}.`);
