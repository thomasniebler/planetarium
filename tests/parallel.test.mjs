// The lateral drive: neighbouring Solar systems are comparable, bounded, and the way home leads exactly home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, AU_KM } from '../src/bodies.js';
import { Sim } from '../src/physics.js';
import { placeOddities } from '../src/solar/oddities.js';
import { STATIONS, SPAN, capture, changeDay, createNeighbours, differences, openAddresses, put, stationAt } from '../src/solar/parallel.js';
import { orbitPoints } from '../src/solar/ghost.js';
import { arrivalAt, describe, standingIn } from '../src/galaxy/lateral.js';

const T = 9853.37;            // 23 December 2026, in the evening
function running() { const s = new Sim(BODIES); s.reset(T, { datedMoons: true }); placeOddities(s); return s; }
const sim = running(), home = structuredClone(capture(sim));
const neighbour = createNeighbours(home, changeDay(T));
const states = new Map(STATIONS.map((s) => [s.w, neighbour(s.w)]));
const J = sim.index.get('Jupiter');

test('an unchanged Jupiter leads back to where it began, moons, car and teapot included', () => {
  const same = states.get(0);
  assert.equal(same.t, home.t);
  same.pos.forEach((x, k) => assert.ok(Math.abs(x - home.pos[k]) * AU_KM < 1, `coordinate ${k}: ${(x - home.pos[k]) * AU_KM} km`));
  same.tracers.pos.forEach((x, k) => assert.ok(Math.abs(x - home.tracers.pos[k]) * AU_KM < 1));
  const d = differences(home, same);
  assert.deepEqual([d.fell, d.left], [[], []]); assert.ok(d.moved[0].km < 1);
});

test('only Jupiter’s mass is another one, and the same request gives the same universe', () => {
  for (const s of STATIONS) states.get(s.w).massMult.forEach((m, i) => assert.equal(m, i === J ? s.factor : 1));
  assert.deepEqual(neighbour(2), states.get(2));
  assert.deepEqual(home, capture(sim), 'the universe one comes from is not touched');
});

test('a hundred times Jupiter: its large moons are gone and the planets stand elsewhere', () => {
  const d = differences(home, states.get(3));
  assert.deepEqual(d.fell.map((f) => f.name).sort(), ['Callisto', 'Europa', 'Ganymede', 'Io']);
  const km = (n) => d.moved.find((m) => m.name === n).km;
  assert.ok(km('Earth') > 3e5 && km('Earth') < 1e7, `Earth ${km('Earth')} km`);
  assert.ok(d.moved.every((m, i, a) => !i || a[i - 1].km >= m.km));
});

test('a hundredth of Jupiter: its moons go round the Sun by themselves', () => {
  const there = states.get(-1), d = differences(home, there);
  assert.deepEqual(d.left.sort(), ['Callisto', 'Europa', 'Ganymede', 'Io']);
  const s = running(); put(s, there);
  for (const n of d.left) { const i = s.index.get(n); assert.equal(s.parent[i], 0); assert.equal(s.isMoon[i], 0); assert.ok(s.period0[i] > 100); }
});

test('there and back: the simulation is the same object, and exactly as it was', () => {
  const s = running(), pos = s.pos, before = structuredClone(capture(s));
  put(s, states.get(3)); s.advance(40);
  assert.equal(s.pos, pos); assert.notDeepEqual(capture(s), before);
  put(s, before);
  assert.deepEqual(capture(s), before);
  const other = running(); s.advance(1); other.advance(1);
  assert.deepEqual(s.pos, other.pos, 'and it runs on as if nothing had been');
});

test('a broken state changes nothing', () => {
  const s = running(), before = structuredClone(capture(s)), bad = structuredClone(states.get(1)); bad.pos[4] = NaN;
  assert.throws(() => put(s, bad)); assert.deepEqual(capture(s), before);
  assert.throws(() => neighbour(0.5)); assert.throws(() => createNeighbours(home, T + 1));
});

test('the cursor stops at the nearest universe', () => {
  assert.equal(stationAt(0.4).w, 0); assert.equal(stationAt(1.6).w, 2); assert.equal(stationAt(-9).w, -1);
  assert.equal(T - changeDay(T) >= SPAN, true);
});

test('every neighbour has an address, a stale token does not travel, and back is back', async () => {
  const { nav, chart } = await openAddresses(T, 'Earth'), at = nav.current;
  const old = nav.begin(chart(1), 1), plan = nav.begin(chart(3), 1);
  assert.throws(() => nav.commit(old.token)); assert.equal(nav.current, at);
  const there = nav.commit(plan.token);
  assert.notEqual(there.realityId, at.realityId); assert.equal(there.epochDays, at.epochDays); assert.deepEqual(there.spatial, at.spatial);
  assert.equal(nav.back(), at);
  const ids = new Set(STATIONS.filter((s) => s.w).map((s) => nav.begin(chart(s.w), 1).target.realityId)); assert.equal(ids.size, 4);
  const again = await openAddresses(T, 'Earth'); assert.equal(again.nav.current.realityId, at.realityId);
});

test('an orbit starts at its body; an unbound one is not drawn', () => {
  const e = sim.index.get('Earth'), p = orbitPoints(home, e);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(p[k] - (home.pos[3 * e + k] - home.pos[k])) < 1e-9);
  const free = structuredClone(home); for (let k = 0; k < 3; k++) free.vel[3 * e + k] = home.vel[k] + 3 * (home.vel[3 * e + k] - home.vel[k]);
  assert.equal(orbitPoints(free, e), null);
});

test('in words, and where the ship arrives if its moon is gone', () => {
  const d = differences(home, states.get(3)), text = describe(d).join(' ');
  assert.match(text, /have fallen into Jupiter\. .*Earth is .* million km/);
  assert.deepEqual(arrivalAt('Io', d), { body: 'Jupiter', missing: 'Io' });
  assert.deepEqual(arrivalAt('Earth', d), { body: 'Earth', missing: null });
});

test('on the ground it says which universe one stands in, and nothing at home', () => {
  assert.equal(standingIn(null), '');
  assert.match(standingIn({ name: 'Heavy Jupiter' }), /Another universe \(invented\): Heavy Jupiter\./);
});
