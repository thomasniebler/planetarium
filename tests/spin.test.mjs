// The same world for everyone: how the globes are turned and who lives there go by the date and the planet alone
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../src/bodies.js';
import { Sim } from '../src/physics.js';
import { dayLength, daysAt, facing, LOCKED, towards, turnAt } from '../src/solar/spin.js';
import { solarSpec } from '../src/solar/landing.js';
import { genome } from '../src/surface/creature-plans.js';

const TURN = 2 * Math.PI, apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('a globe turns by the date: the same for everyone, once round in a day, also before 2000', () => {
  const now = daysAt(Date.UTC(2026, 11, 22, 18));
  assert.equal(now, 9852.25);
  assert.equal(turnAt(now, 1.026), turnAt(now, 1.026));
  assert.ok(apart(turnAt(now + 1.026, 1.026), turnAt(now, 1.026)) < 1e-6);
  assert.ok(Math.abs(apart(turnAt(now + 1.026 / 4, 1.026), turnAt(now, 1.026)) - TURN / 4) < 1e-6);
  for (const t of [-5000.3, 0, now]) { const a = turnAt(t, 0.41); assert.ok(a >= 0 && a < TURN); }
});

test('towards: the short way round, never faster than asked, and it arrives', () => {
  assert.ok(Math.abs(towards(0.1, TURN - 0.1, 0.05) - 0.05) < 1e-12);
  assert.ok(apart(towards(7, 2), 2) < 1e-12);
  let a = 3; for (let i = 0; i < 200; i++) a = towards(a, 0, 0.025); assert.ok(Math.abs(a) < 1e-9);
});

test('facing: the middle of the map (+x) ends up in the direction given', () => {
  for (const [x, z] of [[1, 0], [0, 1], [-0.6, 0.8], [0.3, -0.9]]) {
    const a = facing(x, z), l = Math.hypot(x, z);   // three.js turns +x about y to (cos a, 0, -sin a)
    assert.ok(Math.abs(Math.cos(a) - x / l) < 1e-12 && Math.abs(-Math.sin(a) - z / l) < 1e-12);
  }
});

test('planets of other stars: a day of 10 to 40 hours, none close to the star', () => {
  for (let s = 0; s < 97; s += 1.7) { const d = dayLength(s, 200) * 24; assert.ok(d >= 10 && d <= 40); assert.equal(dayLength(s, 200) * 24, d); }
  assert.equal(dayLength(5, LOCKED - 1), null);
});

test('moons at a date: who opens the page later sees them where they have got to in the meantime', () => {
  const at = (sim, name) => { const i = sim.index.get(name), p = sim.parent[i], d = [0, 1, 2].map((k) => sim.pos[3 * i + k] - sim.pos[3 * p + k]), l = Math.hypot(...d); return d.map((x) => x / l); };
  const early = new Sim(BODIES), late = new Sim(BODIES), old = new Sim(BODIES);
  early.reset(9852, { datedMoons: true }); late.reset(9852.5, { datedMoons: true });
  for (let i = 0; i < 100; i++) early.advance(0.005);
  assert.ok(Math.abs(early.t - 9852.5) < 1e-6);
  for (const name of ['Moon', 'Io', 'Europa', 'Titan', 'Triton', 'Phobos']) {
    const a = at(early, name), b = at(late, name), deg = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;
    assert.ok(deg < 5, `${name}: ${deg.toFixed(2)} degrees apart`);
  }
  // experiments and shared scenarios keep their starting places
  old.reset(9852); const a = at(old, 'Io'); old.reset(100); assert.deepEqual(at(old, 'Io').map((x) => x.toFixed(9)), a.map((x) => x.toFixed(9)));
});

test('the species go by the planet, wherever one lands; ice and deserts have their own', () => {
  const colors = { ground: [0.2, 0.4, 0.1], ground2: [0.4, 0.4, 0.3], sky: [0.3, 0.5, 0.9], haze: null };
  const defs = [{ name: 'S' }, { name: 'P', seed: 12.3, radiusKm: 6000, color: '#808080', world: { kind: 'terran', tempK: 288, pressureBar: 1, colors, life: { aliens: 20, wise: 0, cityDensity: 0 } } }];
  const sim = { n: 2, defs, pos: Float64Array.of(0, 0, 0, 1, 0, 0), pole: [[0, 0, 1], [0, 0, 1]], radius: [0.005, 4e-5], mass: [1, 3e-6], alive: [1, 1], isMoon: [0, 0], parent: [-1, 0] };
  const site = (lat, lon, rgb, ground) => { const grid = (n) => ({ n, half: 0.1, rgb: Float32Array.from({ length: 3 * n * n }, (_, i) => rgb[i % 3]), relief: new Float32Array(n * n).fill(0.05), ground: Float32Array.from({ length: 4 * n * n }, (_, i) => ground[i % 4]) }); return { lat, lon, near: grid(16), wide: grid(16) }; };
  const at = (up, ...s) => solarSpec(sim, 1, up, { map: site(...s) });
  const kin = (s) => genome({ ...s, ...s.species }, 0), green = [0, 0, 0, 0];
  const a = at([1, 0, 0], 10, 20, [0.2, 0.4, 0.1], green), b = at([0, 0.6, 0.8], 37, 200, [0.3, 0.35, 0.1], green), ice = at([0, 1, 0], 88, 0, [0.9, 0.95, 1], [0, 1, 0, 0]);
  assert.notEqual(a.seed, b.seed);
  assert.deepEqual(kin(a), kin(b));
  assert.equal(ice.kind, 'ice'); assert.notDeepEqual(kin(ice), kin(a));
});
