// The universe in a glass (src/glass): the way down, what is said on it, and what floats there. No pictures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIGH, WINE, FAR, EDGE, END, NO_WAY_BACK, SIGHTS, near, far, inside, realm, cloud, pace, step, seconds, length, scale, sight, fill, again } from '../src/glass/dive.js';
import { gaze, path, clear, molecules, electrons, nucleus, scatter, tangles, NUCLEON } from '../src/glass/field.js';

test('a round takes about a minute and a half, and the way never stops by itself', () => {
  const t = seconds(); assert.ok(t > 70 && t < 110, `${t} s`);
  for (let x = 0; x <= END; x += 0.05) assert.ok(pace(x) > 0.1, `at ${x}`);
  assert.equal(step(END, 1), END); assert.equal(step(0, 1, -1), 0); assert.equal(step(FAR + 0.1, 5, -3, FAR + 0.02), FAR + 0.02);
  assert.equal(step(5, 1, 0), 5);
});

test('it begins and ends in the clouds and hides every handover', () => {
  assert.equal(cloud(0), 1); assert.equal(cloud(END), 1); assert.equal(cloud(20), 0);
  assert.equal(inside(WINE), 0); assert.equal(inside(FAR), 1); assert.ok(inside(WINE + 0.22) > 0.999);
  assert.equal(realm(0), 'bridge'); assert.equal(realm(10), 'wine'); assert.equal(realm(FAR), 'universe');
  assert.ok(NO_WAY_BACK < FAR && near(0) === HIGH && far(FAR) === EDGE);
  assert.ok(Math.abs(10 ** far(END) - 1.3e7) < 1e6, 'ends about two radii from the middle of the Earth');
});

test('lengths read like lengths', () => {
  assert.equal(length(1.7e-15), '2 fm'); assert.equal(length(0.28), '28 cm'); assert.equal(length(2e-9), '2 nm'); assert.equal(length(3e11), '2 AU'); assert.equal(length(1e6), '1,000 km');
  for (let x = 0; x < END; x += 0.03) assert.doesNotMatch(scale(x), /NaN|undefined|^0 |e[+-]/, `at ${x}`);
});

test('the words come in order, and each says how much of it is true', () => {
  for (let i = 1; i < SIGHTS.length; i++) assert.ok(SIGHTS[i][0] > SIGHTS[i - 1][0]);
  for (const s of SIGHTS) assert.ok(s.length === 4 && s.every((v) => v !== ''));
  assert.equal(sight(0).title, 'Würzburg'); assert.equal(sight(END).title, SIGHTS.at(-1)[1]);
});

test('the glass gets emptier with every round, but never empty, and is filled up again', () => {
  for (let r = 1; r < 5; r++) assert.ok(fill(r) < fill(r - 1) && fill(r) > 0.2);
  assert.equal(fill(5), 1); assert.equal(again(0), null); for (let r = 1; r < 12; r++) assert.ok(again(r));
});

test('the camera looks along a turn, and nothing stands in its way', () => {
  for (const e of [2, -3, -9.6]) { const G = gaze(e, 0.3, 0.2); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.ok(Math.abs(G[i].reduce((s, v, k) => s + v * G[j][k], 0) - (i === j ? 1 : 0)) < 1e-9); }
  assert.equal(clear(path(-4).map((v) => v / 1e-6), 1, 1e-6, -3, -5), false);
  const cells = scatter(10, { unit: 1e-6, near: 10, far: 60, size: [2, 4], from: -4, to: -6, seed: 2 });
  assert.equal(cells.length, 10); for (const c of cells) assert.ok(clear(c.p, c.r, 1e-6, -4, -6));
  for (const o of tangles()) assert.ok(clear(o.p, 2.4, 1e-9, -6.2, -8.3, 0.08));
});

test('one molecule in 25 is alcohol, as in a wine of 12 %, and water is as dense as water', () => {
  const list = molecules(2.5), tails = list.filter((m) => m.kind === 'ethanol').length, dense = list.length / (4 / 3 * Math.PI * 2.5 ** 3);
  assert.ok(tails / list.length > 1 / 40 && tails / list.length < 1 / 17, `${tails} of ${list.length}`);
  assert.ok(dense > 20 && dense < 31, `${dense} per nm³`);
  assert.deepEqual(list[0].atoms[0], { el: 'O', p: [0, 0, 0] }); for (const m of list) assert.equal(m.atoms.length, m.kind === 'water' ? 3 : 9);
});

test('the electrons of oxygen: two inside, six outside, as far out as Slater says', () => {
  const all = electrons(8000), mean = (s) => { const l = all.filter((o) => o.shell === s); return l.reduce((t, o) => t + Math.hypot(...o.p), 0) / l.length; };
  assert.ok(Math.abs(all.filter((o) => o.shell === 0).length / 8000 - 0.25) < 0.02);
  // <r> = 3/2 a/Z for 1s, 5 a/Z for 2p, 6 a/Z for 2s, in ångströms
  for (const [s, want] of [[0, 1.5 * 0.529 / 7.66], [1, 6 * 0.529 / 4.49], [2, 5 * 0.529 / 4.45]]) assert.ok(Math.abs(mean(s) / want - 1) < 0.05, `shell ${s}: ${mean(s)} for ${want}`);
});

test('oxygen-16 has eight protons and eight neutrons, side by side', () => {
  const all = nucleus(); assert.equal(all.length, 16); assert.equal(all.filter((n) => n.proton).length, 8); assert.ok(all[0].proton);
  for (let i = 0; i < 16; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(...all[i].p.map((v, k) => v - all[j].p[k])) > 1.5 * NUCLEON, `${i} and ${j}`);
});
