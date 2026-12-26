// The journey of a particle of light (src/galaxy/photon.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOIL, LIGHT_RADIUS_S, MEAN_YEARS, clock, collisions, big, epitaph, flown, inside, kindOfLight, walkOut, watched, years } from '../src/galaxy/photon.js';

test('it gets cooler and thinner all the way out, from X-rays to visible light', () => {
  let was = inside(0); assert.equal(kindOfLight(was.nm), 'X-ray');
  for (let r = 0.01; r <= 1; r += 0.01) { const now = inside(r); assert.ok(now.kelvin < was.kelvin && now.density < was.density, `at ${r}`); was = now; }
  assert.equal(kindOfLight(inside(1).nm), 'visible light'); assert.ok(Math.abs(inside(1).nm - 502) < 2);
});

test('the walks end where the gas boils, each takes its own time, and the mean is the published one', () => {
  const all = Array.from({ length: 1500 }, (_, i) => walkOut(i + 1)), mean = all.reduce((a, w) => a + w.years, 0) / all.length;
  for (const w of all) { assert.ok(Math.abs(Math.hypot(...w.at.at(-1)) - BOIL) < 1e-9); assert.ok(w.at.slice(0, -1).every((p) => Math.hypot(...p) < BOIL)); }
  assert.ok(Math.abs(mean / MEAN_YEARS - 1) < 0.08, `mean ${mean}`);
  assert.ok(new Set(all.map((w) => Math.round(w.years))).size > 400);
  assert.deepEqual(walkOut(7), walkOut(7));
});

test('about 10²⁴ collisions', () => { const n = collisions(MEAN_YEARS); assert.ok(n > 1e24 && n < 3e24); assert.equal(big(1.79e24), '1.8 × 10²⁴'); });

test('to the Earth: forwards only, all the way, and slow where there is something to see', () => {
  const total = 499 - LIGHT_RADIUS_S; let was = 0;
  assert.equal(flown(0, total), 0); assert.equal(flown(1, total), total);
  for (let u = 0.01; u <= 1; u += 0.01) { const s = flown(u, total); assert.ok(s > was); was = s; }
  assert.ok(flown(0.05, total) < 1); assert.ok(total - flown(0.95, total) < 0.05);
  for (const s of [1, 60, 193, 400, total - 1.28]) assert.ok(Math.abs(flown(watched(s, total), total) - s) < 1e-6);
});

test('words', () => {
  assert.equal(clock(499), '8:19'); assert.equal(years(170004), '170,000 years'); assert.equal(years(1 / 12), '30 days');
  assert.match(epitaph({ years: 170000, seconds: 497, pushes: 3 }).pushes, /3 times/); assert.match(epitaph({ years: 1, seconds: 1 }).text, /30,000 km/);
});
