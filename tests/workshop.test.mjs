// The workshop behind the scenery (src/workshop/rules.js): the tear, the lever, and loose things under any gravity
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEAR, inTear, through, NOTCHES, notchOf, nextNotch, clampG, leverAngle, createLoose, touch, swing, G0 } from '../src/workshop/rules.js';

const room = { min: [-5, 0, -5], max: [5, 6, 5] };
const run = (l, s, dt = 1 / 60) => { for (let t = 0; t < s; t += dt) l.update(dt); };

test('the tear can be walked through at eye height, the canvas beside it cannot', () => {
  assert.ok(inTear(0, 1.65) && inTear(0, 0.1) && !inTear(2, 1.65) && !inTear(0, TEAR.top + 0.1) && !inTear(0, -0.1));
  assert.equal(through([0, 1.65, 1], [0, 1.65, -1]), 1);
  assert.equal(through([0, 1.65, -1], [0, 1.65, 1]), -1);
  assert.equal(through([3, 1.65, 1], [3, 1.65, -1]), 0);
  assert.equal(through([0, 1.65, 3], [0, 1.65, 1]), 0);
  assert.equal(through([-2, 1.65, 1], [2, 1.65, -1]), 1, 'it counts where the plane is crossed, not where one ends up');
  assert.equal(through([0, 1.65, 4000], [0.1, 1.65, -4000]), 1, 'a fast ship does not jump over it');
});

test('the lever: every notch in turn, the handle always moves the same way', () => {
  let g = -1; const seen = []; for (let i = 0; i < NOTCHES.length; i++) { seen.push(g); g = nextNotch(g); }
  assert.deepEqual(seen, NOTCHES.map((n) => n.g)); assert.equal(g, -1);
  assert.equal(NOTCHES[notchOf(1.1)].name, 'Normal');
  for (let x = -1, last = -Infinity; x <= 3; x += 0.05) { const a = leverAngle(x); assert.ok(a > last - 1e-9, `at ${x}`); last = a; }
  assert.equal(clampG(-9), -1); assert.equal(clampG(9), 3); assert.equal(clampG(NaN), 1);
});

test('things fall to the floor, come to rest there, and on the ceiling when gravity is turned round', () => {
  const l = createLoose({ room, items: [{ p: [0, 3, 0], r: 0.2, rolls: true }, { p: [1, 2, 0], r: 0.1 }] });
  run(l, 6); for (const it of l.list) { assert.ok(Math.abs(it.p[1] - it.r) < 0.01, `${it.p[1]}`); assert.ok(it.asleep); }
  l.setG(-G0); run(l, 6); for (const it of l.list) { assert.ok(Math.abs(6 - it.p[1] - it.r) < 0.01, `${it.p[1]}`); assert.ok(it.asleep); assert.equal(it.down[1], -1); }
  l.setG(G0); run(l, 6); for (const it of l.list) assert.ok(it.p[1] < 0.3);
});

test('without gravity what lay on the floor drifts off and does not come to rest', () => {
  const l = createLoose({ room, items: [{ p: [0, 0.2, 0], r: 0.2 }], random: () => 0.5 });
  run(l, 2); l.setG(0); run(l, 5);
  assert.ok(l.list[0].p[1] > 0.8 && !l.list[0].asleep);
  run(l, 120); for (let k = 0; k < 3; k++) assert.ok(l.list[0].p[k] >= room.min[k] && l.list[0].p[k] <= room.max[k]);
});

test('a table holds what stands on it, and nothing ends up inside of anything', () => {
  const solids = [{ min: [-1, 0, -1], max: [1, 1, 1] }, { x: 3, z: 0, r: 0.7, y0: 0, y1: 1 }];
  const items = Array.from({ length: 24 }, (_, i) => ({ p: [-1 + (i % 6) * 0.9, 2 + 0.5 * Math.floor(i / 6), 0.05 * i - 0.5], r: 0.15, rolls: i % 2 === 0 }));
  const l = createLoose({ room, solids, items: [{ p: [0, 1.5, 0], r: 0.1 }, ...items] });
  run(l, 10);
  for (const it of l.list) { assert.ok(it.p.every(Number.isFinite)); for (const s of solids) { const n = touch(it.p, it.r, s); assert.ok(!n || n[3] < 0.02, `${it.p} ${n}`); } }
  assert.ok(l.list.some((it) => it.p[1] > 1));
});

test('whoever walks into a ball sends it off', () => {
  const l = createLoose({ room, items: [{ p: [0, 0.2, 0], r: 0.2, rolls: true }] });
  run(l, 2); l.kick([-0.4, 0.3, 0], 0.35, [2, 0, 0]); run(l, 0.5);
  assert.ok(l.list[0].p[0] > 0.4);
});

test('a lamp comes to hang still; with gravity reversed it leans on the ceiling', () => {
  const l = { a: 0.5, v: 0 }; for (let i = 0; i < 3000; i++) swing(l, G0, 1.3, 1 / 60);
  assert.ok(Math.abs(l.a) < 0.01);
  l.a = 0.05; for (let i = 0; i < 1500; i++) swing(l, -G0, 1.3, 1 / 60);
  assert.ok(Math.abs(l.a) > 1.38);
});
