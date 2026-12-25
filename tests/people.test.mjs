import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inflate } from '../src/earth/data.js';
import { read } from '../src/earth/people.js';
import { bake, planFrom } from '../src/earth/bodies.js';

const DIR = new URL('../public/earth/people/', import.meta.url), head = read(await inflate(fs.readFileSync(new URL('people.bin', DIR))));

test('twelve dressed people, men and women, with a picture for every layer they use', () => {
  assert.equal(head.looks.length, 12); assert.equal(head.looks.filter((k) => k.male).length, 6); assert.equal(fs.readdirSync(DIR).filter((f) => f.endsWith('.webp')).length, head.layers);
  for (const k of head.looks) for (const s of k.skins) assert.ok(s >= 0 && s < 8, k.id);
});
test('every body stands on the ground, is as tall as it says, and has no hole in its numbers', () => {
  for (const k of head.looks) k.lods.forEach((m, l) => {
    const n = m.position.length / 3, y = m.position.filter((_, i) => i % 3 === 1), low = y.reduce((a, b) => Math.min(a, b)), high = y.reduce((a, b) => Math.max(a, b)), what = `${k.id} ${l}`;
    assert.ok(Math.abs(low) < 0.03 && high > k.height - 0.03 && high < k.height + 0.08, `${what}: ${low} to ${high}`); assert.ok(m.index.every((i) => i < n), what); assert.equal(m.uv.length, 2 * n);
    for (let v = 0; v < n; v++) { assert.equal(m.weight[4 * v] + m.weight[4 * v + 1] + m.weight[4 * v + 2] + m.weight[4 * v + 3], 255, what); assert.ok(m.bone[4 * v] < 17 && m.look[4 * v] < 11 && m.look[4 * v + 1] < head.layers, what); }
    assert.ok(m.index.length / 3 < [17000, 4600, 1500][l], `${what}: ${m.index.length / 3} triangles`);
  });
});
test('they move: feet stay on the ground, a seat is at the height of a bench', () => {
  for (const k of head.looks) {
    const b = bake(null, planFrom(k.rig, k.height)), at = (row, bone, p) => [0, 1, 2].map((i) => { const o = 4 * (b.width * row + 3 * bone + i); return b.data[o] * p[0] + b.data[o + 1] * p[1] + b.data[o + 2] * p[2] + b.data[o + 3]; });
    assert.ok(b.data.every(Number.isFinite)); const { walk, sit, stand } = b.clips; assert.ok(Math.abs(at(sit.row, 8, k.rig[8])[1] - 0.46) < 0.03, k.id);
    for (let i = 0; i < walk.n; i++) { const low = Math.min(...[10, 16].map((f) => at(walk.row + i, f, [k.rig[f][0], 0, k.rig[f][2]])[1])); assert.ok(low > -0.03 && low < 0.08, `${k.id} ${i}: ${low}`); }
    const hand = at(stand.row, 7, k.rig[7]); assert.ok(hand[1] > 0.6 && hand[1] < 1.05 && hand[0] > 0.12, `${k.id}: arms hang down, ${hand}`);
  }
});
