// The heap of boulders that Phobos is made of here (src/nbody/rubble.js)
import assert from 'node:assert/strict';
import test from 'node:test';
import { pullPairs } from '../src/nbody/tree.js';
import { DT, G, MARS, PHOBOS, Rubble, elements, place } from '../src/nbody/rubble.js';

const fresh = async (a, n = 700) => { const h = new Rubble({ n }); await h.begin(); if (a) h.launch(a); return h; };
const run = (h, hours) => { while (h.t < hours * 3600) h.step(); return h; };

test('left alone, the heap has the mass and about the size of Phobos and stays a heap', async () => {
  const h = await fresh(null); assert.ok(Math.abs(h.mass.reduce((a, b) => a + b) / PHOBOS.mass - 1) < 1e-5);
  const before = h.shape(); for (const r of before) assert.ok(r > 9 && r < 15, `${r} km`);
  run(h, 6); h.shape().forEach((r, k) => assert.ok(Math.abs(r / before[k] - 1) < 0.12, `${before[k]} -> ${r}`));
  assert.ok(h.loose() < 0.01); assert.ok(Math.hypot(...h.centre()) < 0.05, 'nothing pushes it, so it does not move');
  assert.ok(h.bonds.n > 0.97 * h.bonds.all);
});
test('where Phobos is today it holds, close to Mars it is torn apart, and nobody tells it when', async () => {
  const today = run(await fresh(9376), 6), near = run(await fresh(5400), 6);
  assert.ok(today.loose() < 0.005, `${today.loose()} loose`); assert.ok(near.loose() > 0.6, `${near.loose()} loose`);
  assert.ok(near.shape()[1] > 5 * near.shape()[0] * 0.5, 'strung out along the orbit');
  // momentum aside, the middle stays on its circle
  assert.ok(Math.abs(Math.hypot(...near.centre()) / 5400 - 1) < 0.02);
});
test('the boulders pull on each other as they would one by one, also the outermost', async () => {
  const h = await fresh(null); h.gravity(); const by = new Float32Array(4 * h.n); pullPairs(h.near, h.mass, 0.15 ** 2, by);
  for (let i = 0; i < h.n; i++) {
    const off = Math.hypot(...[0, 1, 2].map((k) => h.self[3 * i + k] - G * by[4 * i + k])); assert.ok(off < 0.04 * G * PHOBOS.mass / PHOBOS.radius ** 2, `${i}: ${off}`);
  }
});
test('orbits: taken from place and speed, they give the place back, and lead where gravity leads', () => {
  const v = Math.sqrt(MARS.gm / 5600), pos = [5600, 0, 3, 100, 5500, -8], vel = [0.02, v * 1.01, 0.004, -v * 0.985, 0.01, 0.006], el = elements({ pos, vel, n: 2 });
  for (let i = 0; i < 2; i++) {
    place(el, i).forEach((x, k) => assert.ok(Math.abs(x - pos[3 * i + k]) < 0.5, `${x} ${pos[3 * i + k]}`));
    const x = pos.slice(3 * i, 3 * i + 3), u = vel.slice(3 * i, 3 * i + 3);
    { const f = -MARS.gm / Math.hypot(...x) ** 3; for (let c = 0; c < 3; c++) u[c] -= f * x[c] * DT / 2; }        // (leapfrog)
    for (let k = 0; k < 4000; k++) { const f = -MARS.gm / Math.hypot(...x) ** 3; for (let c = 0; c < 3; c++) u[c] += f * x[c] * DT; for (let c = 0; c < 3; c++) x[c] += u[c] * DT; }
    place(el, i, 4000 * DT).forEach((y, k) => assert.ok(Math.abs(y - x[k]) < 25, `${y} ${x[k]}`));
  }
});
