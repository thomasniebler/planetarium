// Landing by hand: the flying, the marks and what is kept of them
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLander, copilot, judge, leastBurn, tankFor, pullOf, thrustOf, PAD } from '../src/game/lander.js';
import { createProgress } from '../src/game/progress.js';
import { createShake } from '../src/game/feel.js';

const WORLDS = { Phobos: [0.0057, 0], Pluto: [0.62, 1e-4], Moon: [1.62, 0], Mars: [3.71, 0.02], Earth: [9.81, 1.2], Venus: [8.87, 65], Titan: [1.35, 5.4], Jupiter: [24.8, 0.2] };
const start = (g, air, more = {}) => createLander({ at: { x: 40, y: 140, z: -25 }, v: { x: -4, y: -12, z: 3 }, yaw: 0.8, g, air, seed: 3, ...more });
function fly(l, hand, { fps = 60, most = 180, floor = () => 0, ok } = {}) {
  let n = 0, last = null; while (!l.state.landed && n < most * fps) { last = l.update(1 / fps, hand(l.state), floor, ok) ?? last; n++; } return { s: n / fps, last };
}

test('every world can be landed on softly, within a reasonable time, at any frame rate', () => {
  for (const [name, [g, air]] of Object.entries(WORLDS)) for (const fps of [12, 30, 60]) {
    const l = start(g, air), { s } = fly(l, (st) => copilot(st, g), { fps });
    assert.ok(l.state.landed, `${name} at ${fps}: never came down`);
    assert.ok(['feather', 'good'].includes(l.state.landed.grade), `${name} at ${fps}: ${JSON.stringify(l.state.landed)}`);
    assert.ok(s < 60, `${name}: ${s} s`); assert.ok(l.state.fuel > 0.1, `${name}: fuel ${l.state.fuel}`);
  }
});
test('nobody at the controls: that is a crash, everywhere', () => {
  for (const [name, [g, air]] of Object.entries(WORLDS)) { const l = start(g, air, { at: { x: 0, y: 140, z: 0 }, v: { x: 0, y: -12, z: 0 } }); fly(l, () => ({})); if (name !== 'Venus') assert.equal(l.state.landed?.grade, 'crash', name); assert.ok(l.state.landed, name); }
});
test('the tank is generous, but not endless', () => {
  for (const [g] of Object.values(WORLDS)) { assert.ok(tankFor(140, 12, g) > 2.5 * leastBurn(140, 12, g)); assert.ok(thrustOf(g) > 1.7 * pullOf(g)); }
  const l = start(3.71, 0); fly(l, () => ({ thrust: 1 }), { most: 900 }); assert.equal(l.state.landed.grade, 'crash');
});
test('the stick goes where one looks: forwards at yaw 0 is north (-z), to the right is east', () => {
  const go = (yaw, stick) => { const l = createLander({ at: { x: 0, y: 100, z: 0 }, v: { x: 0, y: 0, z: 0 }, yaw, g: 1.62 }); for (let i = 0; i < 60; i++) l.update(1 / 60, { thrust: 0.6, ...stick }, () => 0); return l.state; };
  let s = go(0, { y: 1 }); assert.ok(s.vz < -0.8 && Math.abs(s.vx) < 1e-6 && s.lz < 0);
  s = go(0, { x: 1 }); assert.ok(s.vx > 0.8 && Math.abs(s.vz) < 1e-6);
  s = go(Math.PI / 2, { y: 1 }); assert.ok(s.vx < -0.8 && Math.abs(s.vz) < 1e-6);        // yaw is turned to the left: west
});
test('beside the pad, or where something stands, the ship pushes itself off and can still land', () => {
  const l = createLander({ at: { x: PAD + 20, y: 30, z: 0 }, v: { x: 0, y: -3, z: 0 }, g: 3.71 });
  let r = null; for (let i = 0; i < 900 && r !== 'bump'; i++) r = l.update(1 / 60, {}, () => 0);
  assert.equal(r, 'bump'); assert.ok(l.state.vy > 0 && l.state.vx < 0);
  fly(l, (s) => copilot(s, 3.71)); assert.ok(l.state.landed.grade !== 'crash' && l.state.bumps === 1);
  const m = createLander({ at: { x: 3, y: 30, z: 0 }, v: { x: 0, y: -3, z: 0 }, g: 3.71 }); let q = null; for (let i = 0; i < 900 && !q; i++) q = m.update(1 / 60, {}, () => 0, () => false); assert.equal(q, 'bump');
});
test('marks: softer is better, and a bump costs', () => {
  const p = (o) => judge({ sink: 0.5, drift: 0.1, off: 1, fuel: 0.6, ...o });
  assert.deepEqual(p({}), { grade: 'feather', points: 100 });
  assert.equal(p({ sink: 2 }).grade, 'good'); assert.equal(p({ sink: 3 }).grade, 'rough'); assert.deepEqual(p({ sink: 9 }), { grade: 'crash', points: 0 });
  assert.ok(p({ sink: 2 }).points < p({ sink: 1 }).points && p({ bumps: 1 }).points < 100 && p({ off: 9 }).points < p({ off: 2 }).points);
  assert.equal(p({ drift: 5 }).grade, 'crash'); assert.equal(p({ tilt: 0.4 }).grade, 'crash');
});
test('what is kept: records, and nothing breaks if the browser keeps nothing or nonsense', () => {
  const box = new Map(), storage = () => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) });
  const p = createProgress({ storage }); assert.equal(box.size, 0);            // nothing is stored before there is something to store
  assert.deepEqual(p.landed('Sun/Mars', { grade: 'crash', points: 0 }), { best: 0, record: false, first: false }); assert.equal(p.summary.worlds, 0);
  assert.deepEqual(p.landed('Sun/Mars', { grade: 'good', points: 70 }), { best: 70, record: false, first: true });
  assert.deepEqual(p.landed('Sun/Mars', { grade: 'feather', points: 90 }), { best: 90, record: true, first: false });
  assert.deepEqual(p.landed('Sun/Mars', { grade: 'rough', points: 40 }), { best: 90, record: false, first: false });
  const again = createProgress({ storage }).summary; assert.deepEqual(again, { worlds: 1, landings: 4, crashes: 1, best: { 'Sun/Mars': { points: 90, grade: 'feather' } } });
  p.forget(); assert.equal(box.size, 0); assert.equal(p.summary.landings, 0);
  for (const bad of ['{', 'null', '7', '{"v":1,"landings":{"a":null,"b":{"grade":"toString"}}}', '{"v":9}']) assert.equal(createProgress({ storage: () => ({ getItem: () => bad }) }).summary.worlds, 0);
  const blocked = createProgress({ storage: () => { throw new Error('no'); } }); blocked.landed('x', { grade: 'good', points: 5 }); assert.equal(blocked.summary.worlds, 1); blocked.forget();
});
test('the shaking dies down, and is not there for those who asked for less motion', () => {
  const s = createShake(), m = createShake({ calm: () => true }); s.knock(0.9); s.knock(0.9); m.knock(1); assert.equal(s.strength, 1);
  const o = s.update(0.02); assert.ok(Math.abs(o.x) + Math.abs(o.y) > 0 && Math.abs(o.x) < 0.05); assert.deepEqual(Object.values(m.update(0.02)).map(Math.abs), [0, 0, 0]);
  for (let i = 0; i < 100; i++) s.update(0.02); assert.ok(Math.abs(s.update(0.02).x) < 1e-9);
});
