import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BODIES, G0 } from '../src/bodies.js';
import { Sim } from '../src/physics.js';
import { throwBody } from '../src/solar/cue.js';
import { createCatPlay, fallDays, KEEPS, ORDER, TIMES } from '../src/solar/cat.js';

const run = (play, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { play.step(1 / 30); each(); } };
const table = () => { const log = [], names = ['Venus']; const play = createCatPlay({ next: () => names.shift() ?? null, act: (a) => log.push(a), release: (q) => log.push(`release ${q}`), done: () => { log.push('done'); play.end(); } }); return { log, play }; };

test('whatever leaves the paw ends in the Sun, about when it was said to', () => {
  for (const name of ORDER) for (const side of [0.62, -0.62]) {
    const sim = new Sim(BODIES); sim.reset(9850, { datedMoons: true }); sim.breakup = true; sim.grown = Float64Array.from(sim.radius, (r, i) => r * (i ? 100 : 20));
    const i = sim.index.get(name), d = [0, 1, 2].map((k) => sim.pos[k] - sim.pos[3 * i + k]), r = Math.hypot(...d), mu = G0 * sim.mass[0], v = KEEPS * Math.sqrt(mu / r), l = Math.hypot(d[0], d[1]), c = Math.cos(side), s = Math.sin(side);
    throwBody(sim, i, [(d[0] * c - d[1] * s) / l * v, (d[0] * s + d[1] * c) / l * v, 0]);
    const days = fallDays(r, mu); let t = 0; while (sim.alive[i] && t < 1.2 * days) { t += Math.abs(sim.advance(Math.min(20, days / 60))); }
    assert.ok(!sim.alive[i] && sim.mergedInto[i] === 0, `${name} into the Sun`); assert.ok(t > 0.7 * days && t < 1.05 * days, `${name}: ${t.toFixed(0)} of ${days.toFixed(0)} days`);
  }
});

test('she takes her time, pushes once, and goes on to the next one', () => {
  const { log, play } = table(); play.begin('Mars'); run(play, 40); assert.equal(play.state.act, 'fall'); play.landed(); assert.equal(play.state.fallen, 1); run(play, TIMES.after + 0.2);
  assert.deepEqual(log.slice(0, 9), ['eyes', 'sit', 'reach', 'tap', 'push', 'release 1', 'gone', 'fall', 'after']); assert.equal(play.state.name, 'Venus');
});

test('“No!” makes her stop, look, and do it faster', () => {
  const { log, play } = table(); play.begin('Mars'); assert.equal(play.no(), false, 'nobody there yet'); run(play, TIMES.eyes + TIMES.sit + TIMES.reach + 1); assert.equal(play.state.act, 'tap'); assert.equal(play.no(), true); assert.equal(play.state.act, 'stare'); assert.equal(play.no(), true);
  run(play, 8); assert.ok(log.includes('release 1.5')); assert.equal(log.filter((x) => x.startsWith('release')).length, 1); assert.equal(play.no(), false, 'too late');
});

test('stroking her holds the planet for a while and no longer', () => {
  const a = table().play, b = table().play; for (const p of [a, b]) { p.begin('Mars'); run(p, TIMES.eyes + 0.5); } assert.equal(a.stroke(), true);
  run(a, TIMES.sit); run(b, TIMES.sit); assert.equal(a.state.act, 'sit'); assert.notEqual(b.state.act, 'sit'); run(a, TIMES.purr); assert.notEqual(a.state.act, 'sit');
});

test('nothing jumps: the paw, the planet and the lids move in small steps, all the time', () => {
  for (const no of [false, true]) {
    const { play } = table(); play.begin('Mars'); let was = null; let asked = false;
    run(play, 24, () => {
      if (no && !asked && play.state.act === 'tap' && play.state.t > 1) { asked = true; play.no(); }
      const p = play.pose({}), now = [play.slide(), p.k * p.high, p.lean, p.k, p.roll]; for (const x of [...now, p.lids, p.lit, p.slit]) assert.ok(Number.isFinite(x));
      if (was) now.forEach((x, k) => assert.ok(Math.abs(x - was[k]) < 0.09, `value ${k} jumps by ${(x - was[k]).toFixed(3)} in ${play.state.act} at ${play.state.t.toFixed(2)}`)); was = now;
    });
  }
});

test('her file is whole: every corner has bones that exist and weigh one together', async () => {
  const b = await readFile(new URL('../public/cat/cat.bin', import.meta.url)), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), n = new DataView(buf).getUint32(4, true), h = JSON.parse(Buffer.from(buf, 8, n)), at = (k, T) => new T(buf, 8 + n + h.arrays[k].at, h.arrays[k].length);
  const W = at('weight', Uint8Array), B = at('bone', Uint8Array), I = at('index', Uint16Array); assert.equal(h.bones.length, 12); for (let i = 0; i < h.n; i++) { assert.equal(W[4 * i] + W[4 * i + 1] + W[4 * i + 2] + W[4 * i + 3], 255); assert.ok(B[4 * i] < 12); } assert.ok(I.every((i) => i < h.n)); assert.equal(I.length, 69000);
});
