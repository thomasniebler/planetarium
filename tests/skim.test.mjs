// Low flight: the flying itself, over grounds made up for the purpose
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSkim, ceilingOf, doorOf, fastest, LOWEST, BOOST } from '../src/game/skim.js';

const R = 3.39e6, high = (p) => Math.hypot(...p) - R;
const fly = (ground, { alt = 200, speed = 0, r = R, nose = [0, 0, -1] } = {}) => createSkim({ at: [0, r + alt, 0], nose, speed, R: r, ground, high: (p) => Math.hypot(...p) - r });
const run = (s, seconds, stick, each = () => {}, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) { s.update(dt, typeof stick === 'function' ? stick(t) : stick); each(s.state, t); } return s.state; };
// hills by the way along the flight: `long` metres from top to top
const hills = (tall, long, r = R) => (u) => tall * Math.sin(Math.atan2(-u[2], u[1]) * r * 2 * Math.PI / long);

test('hands off: straight on, level, and it stays at its height', () => {
  const s = run(fly(() => 0), 60, { throttle: 1 });
  assert.ok(Math.abs(s.alt - 200) < 1, `${s.alt}`); assert.ok(Math.abs(s.v - fastest(R)) < 3); assert.ok(Math.abs(s.P[0]) < 1e-3);
  assert.ok(Math.abs(Math.hypot(...s.F) - 1) < 1e-9 && Math.abs(s.F[0] * s.U[0] + s.F[1] * s.U[1] + s.F[2] * s.U[2]) < 1e-9);
});

test('low down is not slow: the same speed at 20 m as at 2000 m', () => {
  assert.ok(Math.abs(run(fly(() => 0, { alt: 20 }), 20, { throttle: 1 }).v - run(fly(() => 0, { alt: 2000 }), 20, { throttle: 1 }).v) < 0.1);
  assert.ok(run(fly(() => 0, { alt: 20 }), 20, { throttle: 1, boost: true }).v > 1.9 * fastest(R)); assert.equal(BOOST, 2);
});

test('it banks into a curve to the right, comes round, and rights itself', () => {
  const f = fly(() => 0, { speed: 150 }), s = run(f, 3, { x: 1, throttle: 0.5 }); assert.ok(s.bank > 0.9 && s.F[0] > 0.5);
  run(f, 2, { throttle: 0.5 }); assert.ok(Math.abs(s.bank) < 0.01 && Math.abs(s.turn) < 0.01); assert.ok(Math.abs(s.alt - 200) < 1);
});

test('it never touches the ground, however hard one tries', () => {
  for (const [tall, long] of [[60, 900], [400, 5000], [900, 6000], [25, 200]]) for (const dt of [1 / 60, 1 / 14]) for (const boost of [false, true]) {
    let low = 1e9; run(fly(hills(tall, long), { alt: tall + 40, speed: 200 }), 60, { y: -1, throttle: 1, boost }, (s) => { low = Math.min(low, s.alt); }, dt);
    assert.ok(low > 0.5, `${tall}/${long}, boost ${boost}, dt ${dt}: ${low}`);
  }
  // a cliff of 800 m
  let low = 1e9; const s = run(fly((u) => (-u[2] * R > 4000 ? 800 : 0), { alt: 30, speed: 300 }), 40, { throttle: 1 }, (q) => { low = Math.min(low, q.alt); }); assert.ok(low > -1 && s.alt > 5, `${low}`);
});

test('following the ground: over hills it keeps its height within reason, and the stick changes it', () => {
  const f = fly(hills(120, 4000), { alt: 150, speed: 200 }); f.follow(60); let low = 1e9, top = 0;
  run(f, 90, { throttle: 0.7 }, (s, t) => { if (t > 15) { low = Math.min(low, s.alt); top = Math.max(top, s.alt); } });
  assert.ok(low > 45 && top < 190, `${low} ${top}`);
  run(f, 2, { y: 1, throttle: 0.7 }); assert.ok(f.state.hold > 150); assert.equal(f.follow(false), null);
  const g = fly(() => 0, { alt: 300 }); g.follow(40); run(g, 60, { throttle: 0 }); assert.ok(Math.abs(g.state.alt - 40) < 2, `${g.state.alt}`);
});

test('without speed it hovers, turns on the spot and goes straight up', () => {
  const f = fly(() => 0, { alt: 50 }), s = run(f, 2, { x: 1 }); assert.ok(s.v === 0 && s.F[0] > 0.8); run(f, 3, { y: 1 }); assert.ok(s.alt > 80 && s.alt < 100, `${s.alt}`);
});

test('a roll is once round, and back to level', () => {
  const f = fly(() => 0, { speed: 100 }); assert.ok(f.roll(1)); assert.equal(f.roll(1), false); let most = 0; run(f, 2, { throttle: 0.3 }, () => { most = Math.max(most, f.lean); }); assert.ok(most > 6 && Math.abs(f.lean) < 0.01);
});

test('a small moon: slower, a low ceiling, and round it all the way back', () => {
  const r = 11267; assert.ok(fastest(r) < 150 && ceilingOf(r) < 1200 && doorOf(r) < ceilingOf(r) && doorOf(R) > 1000);
  const f = fly(() => 0, { r, alt: 100 }), lap = 2 * Math.PI * (r + 100) / fastest(r); let near = 1e9; run(f, 1.2 * lap, { throttle: 1 }, (s, t) => { if (t > 0.5 * lap) near = Math.min(near, Math.hypot(s.P[0], s.P[1] - r - 100, s.P[2])); });
  assert.ok(near < 10, `${near}`); assert.ok(Math.abs(f.state.alt - 100) < 1);
});

test('it takes over a dive, and a nose that points straight down', () => {
  assert.ok(fly(() => 0, { alt: 900, nose: [0, -1, -1] }).state.climb < -0.5); let low = 1e9;
  const s = run(fly(() => 0, { alt: 900, speed: 300, nose: [0, -1, 0] }), 20, { throttle: 1 }, (q) => { low = Math.min(low, q.alt); }); assert.ok(low >= LOWEST - 1 && Number.isFinite(s.v));
});
