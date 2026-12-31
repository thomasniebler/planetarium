import test from 'node:test';
import assert from 'node:assert/strict';
import { gloveSkins, gloveMuscles, place } from '../src/surface/glove-skin.js';
import { distance } from '../src/surface/creature-mesh.js';

const { hand, sleeve } = gloveSkins(true);
test('hand and sleeve are closed skins: every edge has two sides', () => {
  for (const s of [hand, sleeve]) {
    const edges = new Map(); for (let i = 0; i < s.index.length; i += 3) for (let e = 0; e < 3; e++) { const a = s.index[i + e], b = s.index[i + (e + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`; edges.set(k, (edges.get(k) ?? 0) + (a < b ? 1 : -1)); }
    assert.ok(s.index.length > 3000); assert.ok([...edges.values()].every((v) => v === 0));
    assert.ok(s.position.every(Number.isFinite)); assert.ok(s.info.every((v) => v >= 0 && v <= 1.001));
  }
});
test('the hand holds the grip: something of it on every side, and the glove ends inside the cuff', () => {
  const near = (x, y, z) => Math.min(...gloveMuscles().map((m) => distance(m, x, y, z)));
  for (const p of [[0.03, -0.09, 0.07], [-0.022, -0.09, 0.05], [0, -0.09, 0.022], [0.01, -0.09, 0.118]]) assert.ok(near(...p) < 0.006, `${p}: ${near(...p)}`);
  assert.ok(near(...place(0.01)) < 0);
});
