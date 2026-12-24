import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, G0, untouched } from '../src/bodies.js';
import { Sim, elementsToState } from '../src/physics.js';
import { SWARMS, ringRows, rockAt, rockIndex, rockRound, rocksOf, rowPlace, solarRows, starRock } from '../src/solar/belts.js';
import { beltsOf } from '../src/galaxy/debris.js';
import { capture, put } from '../src/solar/parallel.js';
import { legCost } from '../src/game/expedition.js';

test('every dot of the belts and of the comet cloud has a name of its own that leads back to it', () => {
  const rows = solarRows(), names = new Set();
  assert.equal(rows.length, SWARMS.reduce((s, x) => s + x.n, 0));
  for (let id = 0; id < rows.length; id++) { const r = rockAt(id); names.add(r.name); assert.equal(rockIndex(r.name), id); assert.ok(r.radiusKm > 4 && r.radiusKm < 301 && r.massKg > 0 && r.world.tempK > 0, r.name); }
  assert.equal(names.size, rows.length);
  for (const no of ['Belt rock 0', 'Belt rock 16001', 'Comet', 'Comet 6001', 'Mars', '']) assert.equal(rockIndex(no), -1, no);
});
test('names are addresses: these must never move', () => {
  const [a, e] = solarRows()[rockIndex('Belt rock 5')], [b] = solarRows()[rockIndex('Comet 12')];
  assert.deepEqual([a, e, b].map((x) => +x.toFixed(4)), [2.4336, 0.033, 31930.5163]);
});
test('a body takes over exactly where its dot is drawn, and keeps to its orbit', () => {
  for (const name of ['Belt rock 5', 'Trojan rock 9', 'Kuiper object 77', 'Scattered object 3', 'Comet 12']) for (const t of [0, 9855, 40000]) {
    const id = rockIndex(name), p = rowPlace(solarRows()[id], t), { r } = elementsToState(rockAt(id).el, G0, t);
    assert.ok(Math.hypot(...p.map((x, k) => x - r[k])) < 1e-4 * Math.hypot(...p), `${name} at ${t}`);
  }
});
test('asleep, the place kept for a small body changes nothing for the others', () => {
  const run = (defs) => { const s = new Sim(defs); s.reset(9855); for (let k = 0; k < 20; k++) s.advance(1); return Array.from(s.pos.slice(0, 9)); };
  assert.equal(BODIES.at(-1).rock, true); assert.deepEqual(run(BODIES), run(BODIES.slice(0, -1)));
});
test('a checkpoint is one of the catalogue: with a small body awake it is still made, and read back into the same simulation', () => {
  const defs = BODIES.map((b) => ({ ...b })), sim = new Sim(defs), k = sim.n - 1; sim.reset(9855);
  const x = rockAt(rockIndex('Kuiper object 77')), { r, v } = elementsToState(x.el, G0, sim.t); Object.assign(defs[k], x, { guest: false }); sim.defs[k] = defs[k]; sim.summon(k, r, v);
  const state = capture(sim), there = sim.pos.slice(3 * k); assert.equal(state.bodies.length, BODIES.length - 1); assert.ok(!state.bodies.includes('Small body') && !state.bodies.includes('Kuiper object 77'));
  sim.advance(1); put(sim, state); assert.equal(sim.t, 9855); assert.equal(sim.alive[k], 1); assert.ok(there.every(Number.isFinite));
});
test('round other stars, too: "AU Mic rock 7000"', () => {
  const host = { name: 'AU Mic', system: { name: 'AU Mic', mass: 0.5, lum: 0.1, planets: [['b', 0.0645, 8.46]] } }, belts = beltsOf(host.system), rows = rocksOf(host.system, belts);
  assert.deepEqual(rows, rocksOf(host.system, belts)); assert.equal(rows.length, ringRows(belts, 1).length);
  const r = rockRound(host, belts, rows, 6999); assert.equal(r.name, 'AU Mic rock 7000'); assert.deepEqual(starRock(r.name), { star: 'AU Mic', id: 6999 });
  for (let id = 0; id < rows.length; id += 97) { const x = rockRound(host, belts, rows, id), b = belts.find((y) => y.kind === x.belt); assert.ok(x.el[0] >= b.from * 0.999 && x.el[0] <= b.to * 1.001); assert.ok(x.world.g > 0); }
  assert.equal(starRock('Belt rock 5'), null); assert.equal(starRock('Sirius'), null); assert.equal(rockRound(host, belts, rows, 1e5), null);
});
test('an expedition can pay for a comet, and it is dearer than Mars', () => {
  const at = (body, x) => ({ star: 'Sun', body, au: [x, 0, 0], ly: [0, 0, 0] }), E = at('Earth', 1);
  assert.ok(legCost(E, at('Comet 12', 36000)) * 2 < 100); assert.ok(legCost(E, at('Comet 12', 36000)) > legCost(E, at('Mars', 1.5)));
});
test('an empty seat for a small body does not make a system look tampered with', () => {
  const sim = { defs: [{ name: 'Star' }, { name: 'Planet b' }, { name: 'Guest', guest: true }, { name: 'Rock', rock: true }], alive: [1, 1, 0, 0], massMult: [1, 1, 1, 1] };
  assert.equal(untouched(sim), true); assert.equal(untouched({ ...sim, massMult: undefined }), true);
  assert.equal(untouched({ ...sim, alive: [1, 0, 0, 0] }), false);
  assert.equal(untouched({ ...sim, massMult: [1, 2, 1, 1] }), false);
});
