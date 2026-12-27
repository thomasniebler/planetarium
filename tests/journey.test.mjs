// The drive that goes from an orbit to the stars, the gravity on the way, and what is found around other stars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cruiseLimit, cruiseSpeed, glideStep, sweep } from '../src/galaxy/journey.js';
import { ASIDE, CROWD, aheadDistance, createPace } from '../src/galaxy/pace.js';
import * as g from '../src/galaxy/gravity.js';
import { SGR_A } from '../src/galaxy/blackhole.js';
import { beltsOf, moonsOf, MEASURED } from '../src/galaxy/debris.js';
import { ringRows } from '../src/solar/belts.js';
import { createApi } from '../src/api.js';
import { createShip } from '../src/galaxy/spaceship.js';

const near = (a, b, rel, msg) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${msg ?? ''} ${a} vs ${b}`);

test('a cruise from orbit to 4.2 light-years takes under a minute, never jumps and never overshoots', () => {
  const D = 268000, dt = 1 / 30; let x = 400 / 1.496e8, v = 0, t = 0, top = 0; // AU
  while (D - x > 0.15 && t < 120) {
    const limit = cruiseLimit({ near: Math.min(x, D - x), from: x, target: D - x });
    const next = cruiseSpeed(v, 1, limit, dt);
    assert.ok(next <= limit * 1.0000001);
    v = next; top = Math.max(top, v); x += v * dt; t += dt;
    assert.ok(x < D);
  }
  assert.ok(t > 20 && t < 60, `${t} s`); assert.ok(top > 5e4);
});
test('on course, stars passed on the way do not brake; the target does, down to the holding distance', () => {
  assert.equal(cruiseLimit({ near: 3, from: 500, target: 1000 }), 500);
  assert.equal(cruiseLimit({ near: 3, from: 500 }), 3);
  assert.equal(cruiseLimit({ near: 3, from: 500, target: 30, hold: 30, floor: 1 }), 0);
});
test('a system crossed between two frames is noticed', () => {
  near(sweep([-10, 0.5, 0], [10, 0.5, 0], [0, 0, 0], 1), (10 - Math.sqrt(0.75)) / 20, 1e-9);
  assert.equal(sweep([-10, 2, 0], [10, 2, 0], [0, 0, 0], 1), null);
  assert.equal(sweep([10, 0, 0], [20, 0, 0], [0, 0, 0], 1), null);
});
test('the free camera leaves gently and still arrives', () => {
  let gone = 0; const D = 1e6;
  assert.ok(glideStep(D, 0, 1, 0.05, 5) < 0.3);
  for (let k = 0; k < 400; k++) gone += glideStep(D - gone, gone, 1, 0.05, 5);
  near(gone, D, 1e-6);
});
test('gravity: Earth, its inside, the Sun at 1 AU, the Milky Way at the Sun', () => {
  const earth = { name: 'Earth', mass: 3.0035e-6, radius: 6.371e6 };
  near(g.pull({ ...earth, to: [0, -6.371e6, 0] }).g, 9.82, 0.003);
  near(g.pull({ ...earth, to: [0, -6.371e6 / 2, 0] }).g, 4.91, 0.003);
  near(g.pull({ name: 'Sun', mass: 1, to: [g.AU_M, 0, 0] }).g, 5.93e-3, 0.001);
  const mw = g.milkyWayPull([-8.2, 0.02, 0]);
  near(mw.g, 2.1e-10, 0.15); assert.ok(mw.a[0] > 0 && Math.abs(mw.a[2]) < 0.1 * mw.a[0]); // towards the centre
  const sum = g.total([g.pull({ name: 'a', mass: 1, to: [g.AU_M, 0, 0] }), g.pull({ name: 'b', mass: 1, to: [-g.AU_M, 0, 0] })]);
  assert.ok(sum.g < 1e-12); assert.equal(sum.sources.length, 2); near(sum.sources[0].share, 0.5, 1e-9);
});
test('hovering at the black hole: Newton far away, without limit at the horizon', () => {
  const rs = SGR_A.rsKm * 1e3, at = (r) => g.hoverPull({ name: 'hole', mass: g.SGR_MASS, to: [r * rs, 0, 0] });
  near(at(1000).g, g.pull({ name: '', mass: g.SGR_MASS, to: [1000 * rs, 0, 0] }).g, 1e-3);
  near(at(2).g, (299792458 ** 2 / (8 * rs)) * Math.SQRT2, 1e-3); // c²/(2 r_s)/4 · √2
  assert.ok(at(1.0001).g > 50 * at(2).g);
  const inside = g.total([at(0.5)]); assert.equal(inside.g, Infinity); assert.equal(inside.sources[0].share, 1);
});
test('enlarged bodies: at the drawn surface one stands on the real one, far away distances are real, in between monotone', () => {
  near(g.trueDistance(100, 100, 100), 1, 1e-9); near(g.trueDistance(5000, 100, 100), 5000, 1e-9);
  for (let d = 100, last = 0; d < 1e4; d *= 1.05) { const t = g.trueDistance(d, 100, 100); assert.ok(t > last); last = t; }
  assert.equal(g.trueDistance(7, 1, 1), 7);
});
test('numbers of every size are readable', () => {
  assert.equal(g.fmtSmall(9.81), '9.81'); assert.equal(g.fmtSmall(2.1e-10), '2.1 × 10⁻¹⁰'); assert.equal(g.fmtSmall(4.2e6), '4.2 × 10⁶');
});
test('belts and moons: the same every time, off the planets, marked as invented unless measured', () => {
  const prox = { name: 'Proxima Cen', mass: 0.122, lum: 0.00151, planets: [['d', 0.02881, 5.1], ['b', 0.04848, 11.2]] };
  assert.deepEqual(beltsOf(prox), beltsOf(prox));
  assert.ok(beltsOf(prox).every((b) => b.invented && b.to > b.from));
  assert.ok(beltsOf(prox).some((b) => b.kind === 'outer' && b.from > 0.05));
  const outer = beltsOf({ name: 'HR 8799', mass: 1.5, lum: 4.9, planets: [['b', 68]] }).find((b) => b.kind === 'outer');
  assert.deepEqual([outer.from, outer.to, outer.invented], [145, 429, false]); assert.ok(outer.source);
  assert.equal(Object.keys(MEASURED).length, 11);
  Object.values(MEASURED).forEach((b) => assert.ok(b.from > 0 && b.to > b.from && b.source));
  const jup = { a: 5.2, e: 0.05, radiusEarth: 11, massEarth: 318 }, ms = moonsOf({ name: 'X', mass: 1 }, 'b', jup);
  assert.ok(ms.length >= 2); const hill = 5.2 * 0.95 * Math.cbrt(318 * 3.0035e-6 / 3);
  ms.forEach((m) => assert.ok(m.a < 0.35 * hill && m.a > 11 * 6371 / 1.496e8));
  near(moonsOf({ name: 'X', mass: 1 }, 'b', { ...jup })[0].days, 365.25 * Math.sqrt(ms[0].a ** 3 / (318 * 3.0035e-6)), 1e-9);
  const rows = ringRows(beltsOf(prox), 7, 0.1); assert.ok(rows.length > 1000 && rows.every((r) => r.length === 10 && r.every(Number.isFinite)));
});
test('the ship takes over speed, throttle and place from the planets\' pilot', (t) => {
  const old = globalThis.addEventListener; globalThis.addEventListener = () => {};
  t.after(() => { if (old) globalThis.addEventListener = old; else delete globalThis.addEventListener; });
  const state = { on: true, drive: 'cruise', lapseExp: 3, fov: 60, cruiseLimit: () => 2 };
  const ship = createShip({ camera: new THREE.PerspectiveCamera(), dom: new EventTarget(), state });
  ship.enter(new THREE.Vector3(5, 0, 0), new THREE.Quaternion(), { throttle: 1, speed: 2 });
  const info = ship.update(0.1);
  near(ship.ship.speed, 2, 1e-9); near(ship.pos.z, -0.2, 1e-9); assert.ok(info.cruise && info.viewBeta === 0);
  near(ship.ship.coordinateYears, 0.1 / 31557600, 1e-9); // real time, whatever the time-lapse
  ship.stop(); ship.update(0.1); assert.equal(ship.ship.speed, 0);
});
test('a journey is answered by its own arrival only, and fails when another takes its place', async () => {
  let n = 0; const { api, emit } = createApi({ travel: (name) => name !== 'nowhere' && ++n });
  await assert.rejects(api.travel('nowhere'), /nothing to fly to/);
  const vega = api.travel('Vega'); emit('interrupted', { name: 'Vega', trip: 1 });
  const sun = api.travel('Sun'); let done = false; sun.then(() => { done = true; });
  await assert.rejects(vega, /interrupted/);
  emit('arrive', { name: 'Vega', trip: 1 }); await new Promise((r) => setImmediate(r)); assert.equal(done, false);
  emit('arrive', { name: 'Sun', trip: 2 }); assert.equal((await sun).name, 'Sun');
});

test('a visit is answered by its own landing: not by another one, and not after it was given up', async () => {
  let n = 0; const { api, emit } = createApi({ visit: async (name) => (name === 'tear' ? { id: ++n, trip: 9 } : { id: ++n, system: name, body: `${name} b` }) }), soon = () => new Promise((r) => setImmediate(r));
  const vega = api.visit('Vega'); await soon(); emit('interrupted', { name: 'Vega', visit: 1 }); await assert.rejects(vega, /interrupted/);
  const sirius = api.visit('Sirius'); await soon(); emit('interrupted', { name: 'x', trip: 2 }); emit('arrive', { name: 'Sirius', trip: 3 }); emit('land', { body: 'Sirius b', system: 'Sirius' }); assert.equal((await sirius).body, 'Sirius b');
  const lost = api.visit('Altair'); await soon(); emit('land', { body: 'Mars', system: 'Sun' }); await assert.rejects(lost, /ended on Mars/);
  const tear = api.visit('tear'); await soon(); emit('arrive', { name: 'tear', trip: 9 }); assert.equal((await tear).trip, 9);
});

// a cloud of stars, always the same one: 0.14 per cubic parsec, as round the Sun
function starCloud(half = 40) {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), n = Math.round(0.14 * (2 * half) ** 3);
  return Float32Array.from({ length: 3 * n }, () => (2 * rnd() - 1) * half);
}
test('steered by hand between the stars with Shift, the speed does not jump', () => {
  const pos = starCloud(), n = pos.length / 3, pace = createPace(() => [[pos, n]]), dt = 1 / 60;
  for (const dir of [[1, 0, 0], [0.6, 0.8, 0], [0, -0.6, 0.8]]) {
    const at = dir.map((x) => -25 * x); let v = 0, before = 0, worst = 1, lo = Infinity, hi = 0;
    for (let i = 0; i < 180; i++) {
      const p = pace.look(at, dir, true);
      v = cruiseSpeed(v, 1, cruiseLimit({ near: Math.min(p.spacing, p.ahead), boost: true }), dt);
      for (let k = 0; k < 3; k++) at[k] += v * dt * dir[k];
      if (i > 60) { worst = Math.min(worst, v / before); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      before = v;
    }
    assert.ok(worst > 0.85, `a frame at ${worst} of the speed before`); assert.ok(hi / lo < 4, `${lo} to ${hi} pc/s`);
  }
});
test('the pace: the short list says the same as going through every star, and is rarely made anew', () => {
  const pos = starCloud(20), n = pos.length / 3, pace = createPace(() => [[pos, n]]), dir = [0.6, 0, 0.8];
  for (let i = 0; i < 300; i++) {
    const at = [-9 + 0.036 * i, 1, -12 + 0.048 * i], p = pace.look(at, dir), all = [];
    let ahead = Infinity;
    for (let j = 0; j < n; j++) { const d = [0, 1, 2].map((k) => pos[3 * j + k] - at[k]), r = Math.hypot(...d); all.push(r); ahead = Math.min(ahead, aheadDistance(r, ...d, dir)); }
    all.sort((a, b) => a - b);
    near(p.nearest, all[0], 1e-9); near(p.spacing, all[CROWD - 1], 1e-9);
    if (ahead <= p.spacing) near(p.ahead, ahead, 1e-9); else assert.ok(p.ahead > p.spacing);
  }
  assert.ok(pace.scans < 12, `${pace.scans} scans`);
});
test('a star the nose points at counts with its real distance, one beside or behind does not', () => {
  assert.equal(aheadDistance(2, 2, 0, 0, [1, 0, 0]), 2);
  near(aheadDistance(2, 0, 2, 0, [1, 0, 0]), 2 * (1 + ASIDE), 1e-12);
  assert.ok(aheadDistance(2, -2, 0, 0, [1, 0, 0]) > aheadDistance(2, 0, 2, 0, [1, 0, 0]));
  assert.equal(aheadDistance(0, 0, 0, 0, [1, 0, 0]), 0);
  const p = createPace(() => [[Float32Array.of(5, 0, 0), 1]]).look([0, 0, 0], [1, 0, 0]);  // fewer stars than CROWD
  assert.equal(p.spacing, Infinity); assert.equal(p.ahead, 5); assert.deepEqual(p.star, [5, 0, 0]);
});
