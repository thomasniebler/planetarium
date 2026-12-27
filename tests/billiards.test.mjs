import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../src/bodies.js';
import { Sim } from '../src/physics.js';
import { invariants } from '../src/solar/diagnostics.js';
import { MAX_SHARDS, collide, largestLeft, speedAtContact } from '../src/solar/shards.js';
import { KM_S, assist, fly, layTable, shotAt, speedOf, throwBody } from '../src/solar/cue.js';

const make = (grown = true) => {
  const sim = new Sim(BODIES); sim.reset(9800, { datedMoons: true }); sim.breakup = true;
  if (grown) sim.grown = Float64Array.from(sim.radius, (r, i) => r * (i ? 100 : 20));
  return sim;
};
const totals = (sim) => {
  const S = sim.shards; let m = 0; const p = [0, 0, 0], c = [0, 0, 0];
  const add = (w, r, v, a) => { m += w; for (let k = 0; k < 3; k++) { p[k] += w * v[a + k]; c[k] += w * r[a + k]; } };
  for (let i = 0; i < sim.n; i++) if (sim.alive[i]) add(sim.mass[i], sim.pos, sim.vel, 3 * i);
  if (S) for (let s = 0; s < S.n; s++) if (S.mass[s] > 0) add(S.mass[s], S.pos, S.vel, 3 * s);
  return { m, p, c };
};
const close = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} against ${b}`);
const same = (a, b, eps = 2e-15) => { close(a.m, b.m, eps, 'mass'); for (let k = 0; k < 3; k++) { close(a.p[k], b.p[k], eps, 'momentum'); close(a.c[k], b.c[k], 1e-14, 'centre of mass'); } };
// puts body a next to b, coming at it with v km/s
function meet(sim, a, b, kmS) {
  const i = sim.index.get(a), j = sim.index.get(b), R = sim.grown ? sim.grown[i] + sim.grown[j] : sim.radius[i] + sim.radius[j];
  for (let k = 0; k < 3; k++) { sim.pos[3 * i + k] = sim.pos[3 * j + k] + (k ? 0 : R * 0.99); sim.vel[3 * i + k] = sim.vel[3 * j + k] - (k ? 0 : kmS * KM_S); }
  sim.computeAcc();
  return [i, j];
}

test('slow worlds merge, fast ones break, and small ones do little to big ones', () => {
  const E = 3.0035e-6, M = 3.2271e-7, J = 9.5458e-4;
  assert.ok(largestLeft(E, E, 5) > 0.95); assert.ok(largestLeft(E, E, 40) < 0.2);
  const half = [...Array(60)].findIndex((_, v) => largestLeft(E, E, v) < 0.5); assert.ok(half > 18 && half < 28, `half is lost at ${half} km/s`);
  assert.ok(largestLeft(E, M, 100) < largestLeft(E, M, 30)); assert.ok(largestLeft(J, E, 60) > 0.98); assert.equal(largestLeft(1, 1, 700), 1); assert.equal(largestLeft(E, 0, 50), 1);
  for (let v = 1; v < 300; v++) { const x = largestLeft(E, M, v); assert.ok(x > 0 && x <= 1 && x <= largestLeft(E, M, v - 0.5) + 1e-12); }
});

test('mass, momentum and centre of mass come out of a collision as they went in, and no energy is won', () => {
  for (const [a, b, v] of [['Mars', 'Earth', 5], ['Mars', 'Earth', 60], ['Venus', 'Earth', 25], ['Venus', 'Earth', 200], ['Earth', 'Jupiter', 150], ['Ceres', 'Mars', 240]]) for (const grown of [true, false]) {
    const sim = make(grown), [i, j] = meet(sim, a, b, v), before = totals(sim), kin = (s) => { let e = 0; for (let q = 0; q < s.n; q++) if (s.alive[q]) for (let k = 0; k < 3; k++) e += s.mass[q] * s.vel[3 * q + k] ** 2; const S = s.shards; if (S) for (let q = 0; q < S.n; q++) for (let k = 0; k < 3; k++) e += S.mass[q] * S.vel[3 * q + k] ** 2; return e; };
    const e0 = kin(sim), volume = sim.radius[i] ** 3 + sim.radius[j] ** 3;
    collide(sim, i, j); sim.updateMasses();
    same(totals(sim), before);
    assert.ok(kin(sim) <= e0 * (1 + 1e-12), 'no energy from nothing');
    const e = sim.events[0], S = sim.shards; assert.equal(S.count, e.pieces); assert.ok(e.kmS >= v - 1e-6);
    assert.ok(Math.abs(sim.radius[e.into] ** 3 + S.radius.reduce((q, r) => q + r ** 3, 0) - volume) < 1e-9 * volume, 'nothing is squeezed');
    if (v === 5) assert.equal(e.pieces, 0); if (v === 60 || v === 200) assert.ok(e.pieces >= 5);
  }
});

test('it stays that way while the pieces fly, pull and fall back', () => {
  const sim = make(); const [i, j] = meet(sim, 'Mars', 'Earth', 30), before = totals(sim), v0 = [0, 1, 2].map((k) => before.p[k] / before.m);
  collide(sim, i, j); sim.updateMasses(); const born = sim.shards.count, e0 = invariants(sim).energy;
  sim.advance(0.5); close(invariants(sim).energy / e0, 1, 1e-6, 'energy in flight');
  for (let d = 0; d < 60; d++) sim.advance(1);
  const after = totals(sim); close(after.m, before.m, 1e-14, 'mass'); for (let k = 0; k < 3; k++) close(after.p[k] / after.m, v0[k], 1e-12, 'momentum');
  assert.ok(born >= 5); assert.ok(sim.shards.count <= born);
});

test('a piece that comes down becomes part of the body', () => {
  const sim = make(); const [i, j] = meet(sim, 'Mars', 'Earth', 40); collide(sim, i, j); sim.updateMasses();
  const S = sim.shards, s = S.mass.findIndex((m) => m > 0), E = sim.index.get('Earth'), n = S.count, was = sim.mass[E], piece = S.mass[s];
  for (let k = 0; k < 3; k++) { S.pos[3 * s + k] = sim.pos[3 * E + k] + (k ? 0 : sim.grown[E] * 1.01); S.vel[3 * s + k] = sim.vel[3 * E + k] - (k ? 0 : 50 * KM_S); }
  const before = totals(sim); sim.computeAcc(); sim.advance(0.01);
  assert.equal(S.count, n - 1); close(sim.mass[E], was + piece, 1e-18, 'mass'); close(totals(sim).m, before.m, 2e-15, 'mass'); assert.deepEqual(S.hits, [E]);
});

test('there are never more pieces than there is room for', () => {
  const sim = make();
  for (const [a, b] of [['Mars', 'Earth'], ['Mercury', 'Venus'], ['Pluto', 'Ceres'], ['Eris', 'Haumea'], ['Venus', 'Earth']]) { const [i, j] = meet(sim, a, b, 120), before = totals(sim); collide(sim, i, j); sim.updateMasses(); same(totals(sim), before); }
  assert.ok(sim.shards.count <= MAX_SHARDS && sim.shards.count > 20);
  sim.reset(9800); assert.equal(sim.shards, null);
});

test('an exploded Sun is nothing to hit', () => {
  const sim = make(); sim.massMult[0] = 0; sim.updateMasses(); const E = sim.index.get('Earth'), r = sim.radius[E];
  for (let k = 0; k < 3; k++) sim.pos[3 * E + k] = sim.pos[k];
  sim.computeAcc(); sim.advance(0.01); assert.ok(sim.alive[0] && sim.alive[E]); assert.equal(sim.radius[E], r); assert.equal(sim.events.length, 0);
});

test('without breaking up everything is as before', () => {
  const sim = new Sim(BODIES); sim.reset(0); const [i, j] = meet(sim, 'Mars', 'Earth', 60); sim.advance(0.004);
  assert.ok(sim.events.length === 1 && sim.shards === null && !('kmS' in sim.events[0])); assert.ok(sim.alive[i] + sim.alive[j] === 1);
});

test('a throw aimed at a planet hits it in the real simulation, and when it was said to', () => {
  for (const [a, b, v] of [['Mars', 'Earth', 60], ['Earth', 'Mars', 40], ['Venus', 'Jupiter', 90], ['Ceres', 'Earth', 80], ['Mercury', 'Venus', 60]]) {
    const sim = make(), i = sim.index.get(a), j = sim.index.get(b), shot = shotAt(layTable(sim, i, { reach: (k) => sim.grown[k] }), j, v);
    assert.equal(shot.hit?.body, j, `${a} to ${b}`);
    throwBody(sim, i, shot.v); for (let left = shot.hit.days - 1; left > 0;) left -= sim.advance(Math.min(left, 10)); assert.ok(sim.alive[i] && sim.alive[j], `${a} not too early`);
    for (let d = 0; d < 20 && !sim.events.length; d++) sim.advance(0.1);
    const e = sim.events[0]; assert.ok(e, `${a} hits ${b}`); assert.deepEqual([e.dead, e.into].sort(), [i, j].sort()); assert.ok(Math.abs(e.kmS / shot.hit.kmS - 1) < 0.05, `${e.kmS} against ${shot.hit.kmS}`);
  }
});

test('a target out of reach is refused, and nothing flies faster than the limit', () => {
  for (const [a, b, v] of [['Earth', 'Neptune', 45], ['Earth', 'Eris', 45], ['Mercury', 'Pluto', 20]]) { const sim = make(); assert.equal(shotAt(layTable(sim, sim.index.get(a)), sim.index.get(b), v), null, `${a} to ${b}`); }
  for (const [a, b] of [['Earth', 'Jupiter'], ['Venus', 'Mars'], ['Earth', 'Neptune']]) for (const v of [30, 45, 120, 250]) {
    const sim = make(), shot = shotAt(layTable(sim, sim.index.get(a)), sim.index.get(b), v); if (shot) assert.ok(Math.hypot(...shot.v) <= 250 * KM_S * (1 + 1e-9), `${a} to ${b} at ${v}`);
  }
});

test('the help turns a near miss into a hit and leaves a wide miss alone', () => {
  const sim = make(), i = sim.index.get('Mars'), j = sim.index.get('Earth'), table = layTable(sim, i, { reach: (k) => sim.grown[k] }), good = shotAt(table, j, 60).v;
  const turned = (a) => [good[0] * Math.cos(a) - good[1] * Math.sin(a), good[0] * Math.sin(a) + good[1] * Math.cos(a), 0];
  assert.equal(fly(table, turned(0.04)).hit, null); assert.equal(assist(table, turned(0.04)).hit?.body, j);
  const wide = [0, 0, 100 * KM_S], away = assist(table, wide); assert.equal(away.hit, null); assert.deepEqual(away.v, wide);
});

test('the moons come along, and a short pull is no throw', () => {
  const sim = make(), E = sim.index.get('Earth'), M = sim.index.get('Moon'), rel = () => [0, 1, 2].map((k) => sim.vel[3 * M + k] - sim.vel[3 * E + k]), was = rel();
  throwBody(sim, E, [0.02, 0, 0]); rel().forEach((x, k) => close(x, was[k], 1e-15, 'moon')); close(sim.vel[3 * E] - sim.vel[0], 0.02, 1e-15, 'speed');
  assert.equal(speedOf(5), 0); assert.ok(speedOf(60) < speedOf(200)); assert.equal(speedOf(5000), 250);
});

test('an impact has a speed even when gravity pushes (the lever in the workshop goes below zero)', () => {
  for (const mu of [-1e-3, -1, 0, 1e-3]) { const v = speedAtContact(0.001, mu, 0.02, 0.001); assert.ok(Number.isFinite(v) && v >= 0, `mu ${mu}: ${v}`); }
  assert.ok(speedAtContact(0.001, 1e-6, 0.02, 0.001) > speedAtContact(0.001, 0, 0.02, 0.001));
});
