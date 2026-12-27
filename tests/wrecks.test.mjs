import test from 'node:test';
import assert from 'node:assert/strict';
import { createWrecks, BUILT } from '../src/earth/wrecks.js';
import { createCarPhysics, airDensity } from '../src/surface/car-physics.js';

const car = (kind, x, z, yaw = 0, v = 0) => ({ kind, x, y: 0, z, yaw, pitch: 0, L: BUILT[kind].L, v }), eye = { x: 0, z: 0 };
const finite = (o) => [o.x, o.y, o.z, o.yaw, o.pitch, o.roll, ...o.body.v].every(Number.isFinite);
const settle = (W, s = 12, each = () => {}) => { for (let i = 0; i < s * 60; i++) { W.update(1 / 60, eye); each(); } };
// the rover, driving to -z at a car that stands across its way, as life.js hands it over
function ram(kind, speed, seconds = 3) {
  const events = [], o = car(kind, 0, -12, Math.PI / 2), W = createWrecks({ ground: () => 0, event: (e) => events.push(e) }), Y = W.yields(o), B = BUILT[kind], hits = [];
  const wall = { get x() { return o.x; }, get z() { return o.z; }, hx: B.L / 2, hz: B.W / 2, get c() { return Math.sin(o.yaw); }, get s() { return Math.cos(o.yaw); }, get top() { return o.y + B.H; }, what: 'car', alive: () => true, yields: Y };
  const R = createCarPhysics({ g: 9.81, rho: airDensity({ pressureBar: 1, tempK: 288 }), kind: 'terran', ground: () => 0, solids: () => [wall], onHit: (e) => hits.push(e) }); R.place(0, 0, 0); R.state.v = [0, 0, -speed]; let after = null, since = 0;
  for (let i = 0; i < seconds * 60; i++) { R.update(1 / 60, { throttle: 0, steer: 0, brake: 0 }); if (hits.length && ++since === 20) after = R.state.speed; W.update(1 / 60, eye); assert.ok(R.state.p.every(Number.isFinite)); }
  settle(W); return { o, W, R, hits, events, after };
}

test('the rover knocks a car out of its way: far when fast, a little when slow, and drives on', () => {
  const slow = ram('hatch', 5), fast = ram('hatch', 25), far = (r) => Math.hypot(r.o.x, r.o.z + 12);
  assert.ok(slow.hits.some((h) => h.what === 'rammed') && fast.hits.some((h) => h.what === 'rammed'));
  assert.ok(far(slow) > 0.3 && far(slow) < 8, `${far(slow)}`); assert.ok(far(fast) > 15 && far(fast) < 160, `${far(fast)}`);
  assert.ok(fast.after > 12, `the rover keeps going: ${fast.after}`); assert.ok(fast.o.dent[3] > 0.2 && !(slow.o.dent?.[3] > 0.2), 'a dent that fits the speed');
  for (const r of [slow, fast]) { assert.ok(finite(r.o)); assert.ok(r.o.body.asleep, 'comes to rest'); assert.equal(r.events.filter((e) => e.what === 'rest').length, 1); assert.ok(r.o.y > -0.3 && r.o.y < 2.2, `${r.o.y}`); }
});
test('a bus is no hatchback', () => { const a = ram('hatch', 20), b = ram('bus', 20); assert.ok(Math.hypot(b.o.x, b.o.z + 12) < 0.3 * Math.hypot(a.o.x, a.o.z + 12)); assert.ok(b.after < a.after); });
test('one car sends the next one off, and a wall holds', () => {
  const a = car('suv', 0, 0), b = car('estate', 0.3, 8, 0.4), freed = [], W = createWrecks({ ground: () => 0, others: () => [b].filter((o) => !o.body), freed: (o) => freed.push(o), walls: (p, r) => { if (p.z > 20 - r) p.z = 20 - r; } });
  assert.ok(!b.body); W.hit(a, [0, 0, 1], [0, 0.6, -2], 18); settle(W); assert.deepEqual(freed, [a, b]); assert.ok(b.z > 9 && b.z < 20 && a.z < 20 && finite(a) && finite(b)); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.7, 'not inside each other');
});
test('it stands still on a slope, sinks in the river, and there are never too many', () => {
  const o = car('hatch', 0, 0), W = createWrecks({ ground: (x, z) => 0.12 * z }); o.y = 0; W.hit(o, [1, 0, 0], [-1, 0.5, 0], 3); settle(W); assert.ok(o.body.asleep && Math.hypot(o.x, o.z) < 5, `${o.x} ${o.z}`); assert.ok(Math.abs(o.y - 0.12 * o.z) < 0.35);
  const heard = [], w = car('estate', 0, 0), R = createWrecks({ ground: (x) => (x > 5 ? -4 : 0), water: -0.8, event: (e) => heard.push(e.what) }); R.hit(w, [1, 0, 0], [-1, 0.6, 0], 14); let top = 0; settle(R, 4, () => { if (w.x > 8) top = Math.max(top, w.y); }); assert.ok(heard.includes('splash')); assert.ok(w.y > -2.5, `floats at first: ${w.y}`); settle(R, 14); assert.ok(w.y < -2.5, `then no longer: ${w.y}`); settle(R, 20); assert.equal(R.list.length, 0);
  const M = createWrecks({ ground: () => 0, most: 4 }); for (let i = 0; i < 9; i++) M.hit(car('hatch', i * 20, 0), [0, 0, 1], [i * 20, 0.6, -2], 5); M.update(0.1, eye); assert.equal(M.list.length, 4);
});

test('a train wakes and pushes what lies on its tracks, and leaves alone what lies beside them', () => {
  const train = { x: 0, y: 0, z: -40, yaw: 0, L: 12, W: 2.6, firm: true, vx: 0, vz: 0 }, on = car('hatch', 0, 0), off = car('hatch', 6, 0), W = createWrecks({ ground: () => 0, others: () => [train] });
  for (const o of [on, off]) W.hit(o, [0, 0, 1], [o.x, 0.6, -2], 0.5); settle(W, 6); assert.ok(on.body.asleep && off.body.asleep); const z = on.z, was = off.z;
  train.vz = 10; settle(W, 7, () => { train.z += 10 / 60; assert.ok(off.body.asleep); }); assert.ok(on.z > z + 3 || Math.abs(on.x) > 1.5, `${on.x} ${on.z}`); assert.equal(off.z, was); assert.ok(finite(on));
});
