import test from 'node:test';
import assert from 'node:assert/strict';
import { HDR, KNEE, rollOff } from '../src/common/picture.js';
import { createGuard, createPace, figures } from '../src/common/performance.js';

test('colours up to the knee are shown exactly as they were written', () => {
  for (const x of [0, 0.01, 0.2, KNEE]) assert.equal(rollOff(x), x);
});

test('above it light rolls off: always brighter, never beyond white, without a kink', () => {
  let before = rollOff(KNEE);
  for (let x = KNEE + 0.01; x < 4; x += 0.01) { const y = rollOff(x); assert.ok(y > before && y < 1, `at ${x}`); before = y; }
  const h = 1e-5; assert.ok(Math.abs((rollOff(KNEE + h) - KNEE) / h - 1) < 1e-3);
  assert.ok(rollOff(1) > 0.8);          // what used to be white stays nearly white
});

test('nothing counts as HDR before a picture has been begun', () => { assert.equal(HDR.value, 0); assert.equal(HDR.used, false); });

test('frame rate: the slow pictures are not hidden by the mean', () => {
  const f = figures([...Array(95).fill(10), ...Array(5).fill(100)]);
  assert.equal(f.medianMs, 10); assert.equal(f.p95Ms, 100); assert.equal(f.worstMs, 100); assert.ok(Math.abs(f.fps - 1000 / 14.5) < 1e-9);
  assert.equal(figures([]), null);
});

test('the level of graphics follows the name of the card', async () => {
  globalThis.location ??= { search: '', href: 'http://x/' };
  const { strongCard } = await import('../src/common/gfx.js');
  for (const n of ['ANGLE (AMD, AMD Radeon RX 9060 XT (0x7590) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)', 'NVIDIA GeForce GTX 980, or similar', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max)', 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics)']) assert.equal(strongCard(n), true, n);
  for (const n of ['Apple GPU', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)', 'ANGLE (AMD, AMD Radeon(TM) 780M Graphics)', 'ANGLE (AMD, AMD Radeon(TM) RX Vega 10 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel(R) HD Graphics, or similar', 'ANGLE (Intel, Intel(R) Arc(TM) Graphics)', 'Adreno (TM) 740', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2)', '']) assert.equal(strongCard(n), false, n);
  assert.equal(strongCard('NVIDIA GeForce RTX 4070', true), false);
});

test('the guard lowers the resolution of a slow device, not of one held at 30, and not for a hiccup', () => {
  const run = (ms, s) => { const g = createGuard(); let hits = 0; for (let t = 0; t < s * 1000; t += ms) hits += g.tick(ms); return hits; };
  assert.equal(run(1000 / 30, 60), 0); assert.equal(run(1000 / 60, 60), 0); assert.ok(run(50, 7) === 1);
  const g = createGuard(); assert.equal(g.tick(5000), false);
  for (let k = 0; k < 40; k++) g.tick(50); let hits = 0; for (let k = 0; k < 600; k++) hits += g.tick(16); assert.equal(hits, 0);
});

test('unwatched views reset consecutive slow windows and the partial window', () => {
  const guard = createGuard();
  for (let i=0; i<119; i++) assert.equal(guard.tick(50), false);
  guard.rest();
  for (let i=0; i<119; i++) assert.equal(guard.tick(50), false);
  assert.equal(guard.tick(50), true);
});

test('detail goes down when it stays slow, not for the town being built, and comes back at most twice', () => {
  const run = (p, ms, seconds, step) => { for (let t = 0; t < seconds * 1000; t += ms) step = Math.max(0, Math.min(3, step - p.tick(ms, step))); return step; };
  const p = createPace({ limits: [24, 36, 36] });
  assert.equal(run(p, 60, 2.1, 0), 0); assert.equal(run(p, 16.7, 6, 0), 0);      // one slow window
  assert.equal(run(p, 400, 20, 0), 0);                                             // standstills while something is made
  assert.equal(run(p, 30, 20, 0), 1);                                              // 33 a second: less grass, still sharp
  assert.equal(run(p, 50, 30, 1), 3);
  let step = 3, ups = 0; for (let k = 0; k < 6; k++) { const up = run(p, 16.7, 60, step); if (up < step) ups++; step = run(p, 50, 30, up); assert.equal(step, 3); }
  assert.ok(ups >= 1 && ups <= 4, `came back ${ups} times`);
});
