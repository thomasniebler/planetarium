// Light at 30 km/h (src/surface/slowlight.js): the formulas against special relativity, and the pictures the view is made of
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C, TOP, betaOf, gammaOf, dopplerAt, townwards, runnerwards, shifted, planck, views } from '../src/surface/slowlight.js';
import { makeRoom } from '../src/surface/slowtown.js';

const near = (a, b, e = 1e-9, m) => assert.ok(Math.abs(a - b) < e, `${m ?? ''} ${a} is not ${b}`), ang = (d) => d * Math.PI / 180;

test('nobody is measured faster than light, however fast they run', () => {
  for (const u of [0, 1.4, 4, TOP, 100, 1e4]) { assert.ok(betaOf(u) < 1); near(u, gammaOf(u) * betaOf(u) * C, 1e-6 * (1 + u)); }
  near(gammaOf(TOP), 2.786, 1e-3); assert.ok(betaOf(TOP) > 0.9 && betaOf(TOP) < 0.95);
});

test('directions crowd together ahead: aberration, and back again', () => {
  const b = [0.6, 0, 0];                                   // what lies exactly to the side is seen at cos = 0.6
  const n = runnerwards([0, 1, 0], b); near(n[0], 0.6); near(n[1], 0.8); near(Math.hypot(...n), 1);
  for (const v of [[1, 0, 0], [-1, 0, 0], [0, 0.6, 0.8], [0.48, -0.6, 0.64]]) { const back = townwards(runnerwards(v, b), b); v.forEach((x, i) => near(back[i], x)); }
});

test('Doppler: ahead, behind, and the slow watch to the side', () => {
  const b = [0, 0, -0.8]; near(dopplerAt([0, 0, -1], b), 3); near(dopplerAt([0, 0, 1], b), 1 / 3);
  near(dopplerAt(runnerwards([1, 0, 0], b), b), 1 / 0.6);  // seen from the side, as the town has it: the runner's watch is slow
  near(dopplerAt([1, 0, 0], b), 0.6);
});

test('colours stay when nothing moves, and shift the right way', () => {
  const c = [0.5, 0.3, 0.2]; shifted(c, 1).forEach((v, i) => near(v, c[i], 1e-9));
  const white = [1, 1, 1], blue = shifted(white, 1.5), red = shifted(white, 0.7); assert.ok(blue[2] > blue[0]); assert.ok(red[0] > red[2]);
  assert.ok(planck(4.36)[1] > 35 && planck(4.36)[1] < 50);                       // the headlight effect that the eye has to cope with
  const leaf = shifted([0.08, 0.16, 0.05], 1.25); assert.ok(leaf[0] > leaf[1] && leaf[0] > leaf[2], 'running at a tree turns it red: infrared comes into view');
  for (const D of [0.01, 0.23, 1, 4.4, 10]) assert.ok(shifted([0.2, 0.9, 0.1], D).every((v) => Number.isFinite(v) && v >= 0));
});

test('the pictures cover the whole view, at every speed and wherever one looks', () => {
  const most = new Set();
  for (const aspect of [0.46, 1.78, 2.2]) for (const beta of [0, 0.17, 0.43, 0.7, betaOf(TOP)]) for (let y = 0; y < 360; y += 30) for (const p of [-80, -20, 0, 35]) {
    const Y = ang(y), P = ang(p), back = [Math.sin(Y) * Math.cos(P), -Math.sin(P), Math.cos(Y) * Math.cos(P)], right = [Math.cos(Y), 0, -Math.sin(Y)], up = [Math.sin(Y) * Math.sin(P), Math.cos(P), Math.cos(Y) * Math.sin(P)], ty = Math.tan(ang(35)), tx = ty * aspect, b = [0, 0, -beta], list = views({ right, up, back, tx, ty }, b);
    most.add(list.length); assert.ok(list.length <= 6);
    for (let i = -1; i <= 1.001; i += 0.1) for (let j = -1; j <= 1.001; j += 0.1) {
      const v = right.map((r, k) => r * i * tx + up[k] * j * ty - back[k]), l = Math.hypot(...v), d = townwards(v.map((x) => x / l), b), dot = (q) => q[0] * d[0] + q[1] * d[1] + q[2] * d[2];
      assert.ok(list.some((o) => { const z = dot(o.f); return z > 0 && Math.abs(dot(o.r)) <= z * o.tx * 1.0001 && Math.abs(dot(o.u)) <= z * o.ty * 1.0001; }), `aspect ${aspect}, ${beta} c, looking to ${y}, ${p}: nothing at ${i.toFixed(1)}, ${j.toFixed(1)} (${list.length} pictures)`);
    }
    if (beta === 0) assert.equal(list.length, 1);
  }
  assert.ok(most.has(1) && most.has(2));
});

test('the light that is after somebody is never dropped for a new flash', () => {
  const chase = { chase: true }, list = [chase];
  for (let i = 0; i < 6; i++) { makeRoom(list, chase).push({ i }); assert.ok(list.includes(chase)); assert.ok(list.length <= 3); }
  assert.deepEqual(list.slice(1).map((e) => e.i), [4, 5], 'the oldest others went');
  makeRoom(list).push({ i: 6 }); assert.ok(!list.includes(chase), 'afterwards it is one like any other');
});
