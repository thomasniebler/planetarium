import test from 'node:test';
import assert from 'node:assert/strict';
import { AU_KM, BODIES } from '../src/bodies.js';
import { Sim } from '../src/physics.js';
import { ODDITIES, oddityIndex, oddityState, placeOddities } from '../src/solar/oddities.js';
import { createRevenge } from '../src/solar/revenge.js';
import { indexCommands } from '../src/catalogue-search.js';
import { registry } from '../src/commands.js';

const day = (...utc) => (Date.UTC(...utc) - Date.UTC(2000, 0, 1, 12)) / 86400000;
const NOW = day(2026, 11, 22);
const dist = (a, i, b, j) => Math.hypot(...[0, 1, 2].map((k) => a[3 * i + k] - b[3 * j + k]));

test('the Roadster stands where JPL Horizons sees it', () => {
  // Horizons, target -143205, geocentric, 2022-Jan-01 10:00 UT: RA 20 53 22.02, Dec -17 20 51.7 (ICRF), 2.42 AU
  const sim = new Sim(BODIES), t = day(2022, 0, 1, 10); sim.reset(t);
  const E = sim.index.get('Earth'), r = oddityState(ODDITIES[0], t).r.map((x, k) => x + sim.pos[k] - sim.pos[3 * E + k]);
  const D = Math.PI / 180, e = 23.4392911 * D, d = Math.hypot(...r);
  const y = r[1] * Math.cos(e) - r[2] * Math.sin(e), z = r[1] * Math.sin(e) + r[2] * Math.cos(e);
  const ra = (Math.atan2(y, r[0]) / D + 360) % 360, dec = Math.asin(z / d) / D;
  assert.ok(Math.abs(ra - (20 + 53 / 60 + 22.02 / 3600) * 15) < 0.25, `RA ${ra}`);
  assert.ok(Math.abs(dec + (17 + 20 / 60 + 51.7 / 3600)) < 0.1, `Dec ${dec}`);
  assert.ok(Math.abs(d - 2.42) < 0.01, `${d} AU`);
});

test('the Roadster and the teapot fall with the planets without disturbing them', () => {
  const a = new Sim(BODIES), b = new Sim(BODIES);
  a.reset(NOW); b.reset(NOW); placeOddities(b);
  for (let k = 0; k < 60; k++) { a.advance(1); b.advance(1); }
  assert.deepEqual(a.pos, b.pos);
  ODDITIES.forEach((o, i) => {
    const want = oddityState(o, b.t).r, off = Math.hypot(...want.map((x, k) => b.tracers.pos[3 * i + k] - b.pos[k] - x));
    assert.ok(off < 1e-3, `${o.name}: ${off} AU from its Kepler orbit after 60 days`);
  });
});

test('without a Sun everything leaves in a straight line', () => {
  const sim = new Sim(BODIES); sim.reset(NOW); placeOddities(sim);
  sim.massMult[0] = 0; sim.updateMasses();
  const T = sim.tracers, p = T.pos.slice(), v = T.vel.slice();
  for (let k = 0; k < 100; k++) sim.advance(1);
  for (let i = 0; i < T.n; i++) {
    const want = [0, 1, 2].map((k) => p[3 * i + k] + v[3 * i + k] * 100);
    assert.ok(dist(T.pos, i, want, 0) < 2e-3);
  }
});

test('names of the oddities', () => {
  assert.equal(oddityIndex('Tesla'), 0); assert.equal(oddityIndex('starman'), 0);
  assert.equal(oddityIndex("Russell's teapot"), 1); assert.equal(oddityIndex('Teekanne'), 1);
  assert.equal(oddityIndex('Mars'), -1);
});

test('the teapot is in no list, but answers to its name', () => {
  const find = indexCommands([{ label: 'Go to Mars', name: 'Mars' }, { label: 'Go to teapot', name: 'Teapot', secret: true }]);
  assert.deepEqual(find('').map((c) => c.name), ['Mars']);
  assert.deepEqual(find('tea').map((c) => c.name), []);
  assert.deepEqual(find('teapot').map((c) => c.name), ['Teapot']);
  const search = registry(['Mars'], { go() {}, mode() {}, experiment() {}, extra: [{ label: 'Oops', aliases: ['Ups'] }] });
  assert.equal(search('ups')[0].label, 'Oops');
});

test('Pluto takes its revenge, whatever the date', () => {
  for (const t of [NOW, day(1985, 5, 1), day(2060, 2, 9)]) {
    const sim = new Sim(BODIES); sim.reset(t);
    const grudge = createRevenge(sim), P = grudge.pluto, E = grudge.earth;
    assert.equal(grudge.start(), true);
    assert.equal(sim.mass[P], sim.mass[sim.index.get('Jupiter')]);
    assert.equal(sim.alive[sim.index.get('Charon')], 0);
    assert.equal(sim.events.length, 0);
    let frames = 0; while (grudge.on && frames++ < 6000) grudge.advance(1, 1 / 10);
    assert.equal(sim.mergedInto[E], P, 'the Earth is part of Pluto');
    assert.ok(sim.t - t > 200 && sim.t - t < 700, `${sim.t - t} days`);
    assert.equal(grudge.start(), false); // nobody left to be angry with
    sim.reset(t);
    assert.equal(sim.mass[P], sim.mass0[P]); assert.equal(sim.alive[E], 1);
  }
});
