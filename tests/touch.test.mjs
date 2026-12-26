// Controls for fingers: the stick's numbers, and which buttons there are
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stickAt, pedalsAt, paceAt, buttonsFor, forFingers } from '../src/touch.js';

test('stick: dead in the middle, full at the rim and beyond, up is forwards', () => {
  assert.deepEqual(stickAt(3, 3, 56), { x: 0, y: 0 });
  assert.ok(Math.abs(stickAt(0, -56, 56).y - 1) < 1e-9);
  const far = stickAt(300, 300, 56);
  assert.ok(Math.abs(Math.hypot(far.x, far.y) - 1) < 1e-9 && far.x > 0 && far.y < 0);
  const half = Math.hypot(...Object.values(stickAt(20, -20, 56)));
  assert.ok(half > 0.3 && half < 0.6);
});

test('driving: a diagonal stick still gives full throttle, small steering stays small', () => {
  const d = pedalsAt({ x: 0.7, y: 0.7 });
  assert.equal(d.throttle, 1); assert.ok(d.steer > 0.5 && d.steer < 0.7);
  assert.ok(pedalsAt({ x: -0.2, y: 0 }).steer > -0.1);
  assert.equal(pedalsAt({ x: 1, y: 0.1 }).throttle, 0);
  assert.equal(pedalsAt({ x: 0, y: -1 }).throttle, -1);
});

test('walking: up to a walk over most of the way, a run at the rim, without a jump in between', () => {
  assert.equal(paceAt(0, 3), 0); assert.equal(paceAt(0.75, 3), 1); assert.equal(paceAt(1, 3), 3);
  assert.ok(Math.abs(paceAt(0.7501, 3) - 1) < 0.01);
});

test('buttons: only what works here is offered', () => {
  const codes = (s) => buttonsFor(s).map((b) => b[0]);
  assert.ok(!codes({ mode: 'walk' }).includes('KeyE') && !codes({ mode: 'walk' }).includes('KeyT'));
  assert.deepEqual(buttonsFor({ mode: 'walk', use: 'Pick up' }).find((b) => b[0] === 'KeyE').slice(1), ['Pick up', { now: true }]);
  assert.ok(codes({ mode: 'ship', local: true, near: true }).includes('KeyL') && !codes({ mode: 'ship', local: false, near: false }).includes('KeyL'));
  assert.ok(codes({ mode: 'ship', local: true, near: true, byhand: true }).includes('KeyG') && !codes({ mode: 'ship', local: true, near: true, byhand: true }).includes('KeyL'));
  assert.ok(codes({ mode: 'ship', local: false }).includes('KeyG') && !codes({ mode: 'ship', local: true }).includes('KeyG'));
  assert.deepEqual(codes({ mode: 'earth' }), []);
  assert.deepEqual(codes({ mode: 'indoors' }), ['Space', 'Escape']); assert.ok(codes({ mode: 'indoors', floating: true }).includes('KeyC'));
  for (const mode of ['walk', 'drive', 'lander', 'low', 'ship', 'space', 'indoors']) { const c = codes({ mode, use: 'x', takeoff: true, call: true, carrying: true, near: true }); assert.equal(new Set(c).size, c.length, mode); }
});

test('texts do not ask for keys that are not there', () => {
  assert.equal(forFingers('E: pick up the crate'), '');
  assert.equal(forFingers('Your trusty ship. Press T to take off.'), 'Your trusty ship. You can take off here.');
  assert.equal(forFingers('Welcome to Mars.'), 'Welcome to Mars.');
});

test('beacon toggle is available in the ship More controls', () => {
  assert.deepEqual(buttonsFor({ mode: 'ship' }).find(b => b[0] === 'KeyU'), ['KeyU', 'Beacon', { more: true }]);
  assert.deepEqual(buttonsFor({ mode: 'ship', beacon: true }).find(b => b[0] === 'KeyU'), ['KeyU', 'Clear beacon', { more: true }]);
});

test('scanning is offered on an expedition only, on foot and in the rover', () => {
  for (const mode of ['walk', 'drive']) { assert.ok(buttonsFor({ mode, scan: true }).some((b) => b[0] === 'KeyX')); assert.ok(!buttonsFor({ mode }).some((b) => b[0] === 'KeyX')); }
});
