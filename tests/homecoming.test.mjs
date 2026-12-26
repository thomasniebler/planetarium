// Coming home from an expedition: round to Würzburg, and what one brought is on show there
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundTo, roundToDay } from '../src/solar/approach.js';
import { SAMPLES, SHELF, createExpedition, shelve } from '../src/game/expedition.js';
import { createProgress } from '../src/game/progress.js';
import { SHOWN, colourOf, exhibits, layout, plateOf } from '../src/game/trophies.js';

const len = (v) => Math.hypot(...v), dir = (v) => v.map((x) => x / len(v)), dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
// the pilot in small: as fast as the height allows, always towards the point it is given
function fly(from, aim, R = 1) {
  let p = [...from], low = Infinity;
  for (let i = 0; i < 6000; i++) { const h = len(p) - R; if (h < 0.05) return { p, low, i }; const to = aim(p) ?? [0, 0, 0], d = dir(to.map((x, k) => x - p[k])); if (dot(dir(p), W) < 0.8) low = Math.min(low, len(p)); p = p.map((x, k) => x + d[k] * h * 0.03); }
  return { p, low, i: Infinity };
}
const W = dir([0.3, 0.8, -0.5]);

test('from any side the ship ends above the place, and does not graze the planet on the way', () => {
  const sides = [W.map((x) => -25 * x), [25, 0, 0], [-25, 0, 0], [0, 25, 0], [0, -25, 0], [0, 0, 25], [3, -1, 2], [-1.3, -0.2, 0.4]];
  for (const from of sides) { const { p, low, i } = fly(from, (q) => roundTo(q, W, 1)); assert.ok(Number.isFinite(i), `${from}`); assert.ok(dot(dir(p), W) > 0.97, `${from}: ${dot(dir(p), W)}`); assert.ok(low > 1.25, `${from}: down to ${low}`); }
});
test('far away and close to the ground nothing is bent', () => {
  assert.equal(roundTo([100, 0, 0], W, 1), null); assert.equal(roundTo([1.05, 0, 0], W, 1), null); assert.equal(roundTo([0.5, 0, 0], W, 1), null);
  assert.equal(roundToDay(W.map((x) => 5 * x), W, 1), null); assert.ok(roundToDay(W.map((x) => -5 * x), W, 1));
  const { p } = fly(W.map((x) => -20 * x), (q) => roundToDay(q, W, 1)); assert.ok(dot(dir(p), W) > 0.4);
});
const E = { star: 'Sun', body: 'Earth', au: [1, 0, 0], ly: [0, 0, 0] }, M = { ...E, body: 'Mars', au: [1.5, 0, 0] }, mars = { name: 'Mars', tempK: 210, pressureBar: 0.006, g: 3.72, esc: 5 };
test('what comes home goes on the shelf and stays there', () => {
  const kept = new Map(), storage = () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) });
  const p = createProgress({ storage }), x = createExpedition({ kept: p.expedition, save: p.save }); x.start(E); assert.equal(x.homing, false);
  x.land(M, mars); assert.equal(x.homing, true); x.take({ id: 'a', what: 'sample', name: 'Gypsum', points: 5 }); x.take({ id: 'b', what: 'sample', name: 'Gypsum', points: 5 }); x.take({ id: 'ruin', what: 'ruin', name: 'Ruin', points: 28 }); x.lift(); x.land(E, {});
  assert.equal(x.homing, false); const again = createProgress({ storage }).expedition.shelf; assert.equal(again.length, 2); assert.equal(again.find((f) => f.name === 'Gypsum').n, 2); assert.equal(exhibits(again)[0].name, 'Ruin');
});
test('the shelf keeps the best, and survives whatever is stored', () => {
  const s = []; for (let i = 0; i < SHELF + 20; i++) shelve(s, { what: 'sample', name: `Stone ${i}`, place: 'Mars', points: i }); assert.equal(s.length, SHELF); assert.ok(s.every((f) => f.points >= 20)); assert.equal(exhibits(s).length, SHOWN);
  const p = createProgress({ storage: () => ({ getItem: () => '{"v":1,"expedition":{"shelf":[null,3,{"what":"sample"},{"what":"sample","name":"Gypsum","place":"Mars","points":-3,"n":"x"}]}}' }) });
  assert.deepEqual(p.expedition.shelf, [{ what: 'sample', name: 'Gypsum', place: 'Mars', points: 0, n: 1 }]);
});
test('stones with room between them, each find in its colour, each plate says it is invented', () => {
  for (const n of [1, 5, 6, 7, 12]) { const l = layout(n); assert.equal(l.length, n); for (const a of l) for (const b of l) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.5); }
  for (const [name, , colour] of Object.values(SAMPLES).flat()) assert.equal(colourOf({ what: 'sample', name }), colour);
  for (const what of ['sample', 'species', 'folk', 'ruin']) assert.match(plateOf({ what, name: what === 'ruin' ? 'Ruin' : 'X', place: 'Mars', points: 7, n: 2 }), /Mars: 7 points, brought home 2 times \(invented\)/);
});
