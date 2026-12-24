// The gravity of many particles on each other (src/nbody): the tree against the sum over every pair, what must be kept,
// and galaxies that stand still when nobody disturbs them
import { createPacer } from '../src/nbody/pacer.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Tree, pullAt, pullPairs } from '../src/nbody/tree.js';
import { createPull, GROUP, shares } from '../src/nbody/pull.js';
import { NBody } from '../src/nbody/system.js';
import { approach, BULGE, DISC, HALO, makeGalaxy, makePair, profile } from '../src/nbody/galaxies.js';
import { EPS, Pair, THETA, WAYS } from '../src/nbody/pair.js';
import { GALAXIES } from '../src/galaxy/lgmodel.js';
import { G, KMS, rng } from '../src/galaxy/units.js';

const small = (seed = 3) => makeGalaxy(GALAXIES[0], { halo: 1600, bulge: 400, disc: 1000 }, 600, { seed, eps: EPS });
const wrong = (tree, out, exact) => Array.from({ length: tree.order.length }, (_, k) => { // relative error of each acceleration, sorted
  const i = tree.order[k]; let d = 0, m = 0; for (let q = 0; q < 3; q++) { d += (out[4 * k + q] - exact[4 * i + q]) ** 2; m += exact[4 * i + q] ** 2; } return Math.sqrt(d / m);
}).sort((a, b) => a - b);

test('the tree comes close to the sum over every pair, with and without WebAssembly', async () => {
  const g = small(), n = g.mass.length, tree = new Tree(n, { eps: EPS, theta: THETA }), exact = new Float64Array(4 * n);
  tree.build(g.pos, g.mass, g.kind); pullPairs(g.pos, g.mass, EPS * EPS, exact);
  const out = [];
  for (const plain of [false, true]) {
    const p = await createPull(n, { plain }), a = new Float32Array(4 * n);
    assert.equal(p.fast, !plain); assert.equal(p.pull(tree, 0, tree.n, a), n);
    const e = wrong(tree, a, exact); assert.ok(e[n >> 1] < 0.01, `median ${e[n >> 1]}`); assert.ok(e[Math.floor(0.99 * n)] < 0.05, `99 % ${e[Math.floor(0.99 * n)]}`);
    for (let k = 0; k < n; k++) assert.ok(Math.abs(a[4 * k + 3] / exact[4 * tree.order[k] + 3] - 1) < 0.02, 'potential');
    out.push(a);
  }
  for (let k = 0; k < 4 * n; k++) assert.ok(Math.abs(out[0][k] - out[1][k]) <= 1e-3 * Math.hypot(...out[0].subarray(4 * (k >> 2), 4 * (k >> 2) + 3)) + 1e-4 * Math.abs(out[0][k]), `${k}`);
});

test('with an angle of nearly nothing the tree is the sum over every pair', async () => {
  const g = small(5), n = 500, pos = g.pos.slice(0, 3 * n), mass = g.mass.slice(0, n), tree = new Tree(n, { eps: EPS, theta: 1e-3 }), exact = new Float64Array(4 * n), out = new Float32Array(4 * n);
  tree.build(pos, mass); pullPairs(pos, mass, EPS * EPS, exact); (await createPull(n)).pull(tree, 0, tree.n, out);
  assert.ok(wrong(tree, out, exact).at(-1) < 2e-4);
});

test('a walk skips whole branches and never leaves a particle out or counts one twice', () => {
  const g = small(), n = g.mass.length, tree = new Tree(n, { eps: EPS, theta: THETA }); tree.build(g.pos, g.mass, g.kind);
  const total = g.mass.reduce((s, m) => s + m, 0), { A, B } = tree;
  for (const at of [[0, 0, 0], [8, 0, 0], [300, -20, 5]]) {
    let m = 0; for (let j = 0; j < tree.n;) { const d2 = (A[4 * j] - at[0]) ** 2 + (A[4 * j + 1] - at[1]) ** 2 + (A[4 * j + 2] - at[2]) ** 2; if (d2 > B[4 * j]) { m += A[4 * j + 3]; j = B[4 * j + 1]; } else j++; }
    assert.ok(Math.abs(m / total - 1) < 1e-5);
  }
  const out = new Float64Array(4); pullAt(A, B, tree.n, EPS * EPS, 1e5, 0, 0, out, 0); assert.ok(Math.abs(-out[0] * 1e10 / total - 1) < 1e-2, 'from far away it is one point');
});

test('particles on one spot, without mass or alone do not trip the tree', async () => {
  const n = 40, pos = new Float64Array(3 * n), mass = new Float64Array(n).fill(1), tree = new Tree(n), p = await createPull(n), out = new Float32Array(4 * n);
  tree.build(pos, mass); assert.equal(p.pull(tree, 0, tree.n, out), n); assert.ok(out.every(Number.isFinite));
  mass.fill(0); pos.forEach((_, i) => { pos[i] = i % 7; }); tree.build(pos, mass); p.pull(tree, 0, tree.n, out); assert.ok(out.every((x) => x === 0));
  const one = new Tree(1); one.build([1, 2, 3], [5]); assert.equal(p.pull(one, 0, 1, out), 1); assert.equal(Math.abs(out[0]), 0);
  assert.throws(() => tree.build(pos.map(() => NaN), mass));
});

test('shared out over several workers it is the same force', async () => {
  const g = small(), n = g.mass.length, tree = new Tree(n, { eps: EPS, theta: THETA }), p = await createPull(n), whole = new Float32Array(4 * n);
  tree.build(g.pos, g.mass); p.pull(tree, 0, tree.n, whole);
  for (const parts of [1, 2, 5, 9]) {
    const { cut, before } = shares(tree, parts), out = new Float32Array(4 * n);
    assert.equal(cut.length, parts + 1); assert.equal(before[parts], n);
    for (let k = 0; k < parts; k++) { const some = new Float32Array(4 * n), m = p.pull(tree, cut[k], cut[k + 1], some); assert.equal(m, before[k + 1] - before[k]); assert.ok(m < n / parts + 2 * GROUP); out.set(some.subarray(0, 4 * m), 4 * before[k]); }
    assert.deepEqual(out, whole);
  }
});

test('two bodies go round each other as Kepler says', async () => {
  const m = 1e10, r = 20, v = Math.sqrt(G * m / (2 * r)), s = new NBody({ pos: Float64Array.of(r / 2, 0, 0, -r / 2, 0, 0), vel: Float64Array.of(0, v, 0, 0, -v, 0), mass: Float64Array.of(m, m) }, { eps: 0.01 });
  const T = 2 * Math.PI * (r / 2) / v; await s.pull();
  for (let k = 0; k < 400; k++) await s.step(T / 400);
  assert.ok(Math.hypot(s.pos[0] - r / 2, s.pos[1]) < 0.01 * r, `${s.pos}`);
});

test('energy, momentum and angular momentum are kept, and a galaxy left alone stays as it is', async () => {
  const g = small(), s = new NBody(g, { eps: EPS, theta: THETA }); await s.pull();
  const half = (kind, pick) => { const c = [0, 0, 0]; let n = 0; for (let i = 0; i < s.n; i++) if (g.kind[i] === BULGE) { n++; for (let q = 0; q < 3; q++) c[q] += g.pos[3 * i + q]; }
    const r = []; for (let i = 0; i < s.n; i++) if (g.kind[i] === kind) r.push(pick(...[0, 1, 2].map((q) => g.pos[3 * i + q] - c[q] / n))); return r.sort((a, b) => a - b)[r.length >> 1]; };
  const a = s.sums(), M = g.mass.reduce((x, y) => x + y, 0), R = half(DISC, (x, y) => Math.hypot(x, y)), H = half(HALO, Math.hypot);
  assert.ok(Math.abs(-2 * a.kin / a.pot - 1) < 0.1, `virial ${-2 * a.kin / a.pot}`);
  for (let k = 0; k < 300; k++) await s.step(1);
  const b = s.sums();
  assert.ok(Math.abs(b.energy / a.energy - 1) < 0.003, `energy ${b.energy / a.energy - 1}`);
  assert.ok(Math.hypot(...b.p.map((x, q) => x - a.p[q])) / M < 1 * KMS, 'less than 1 km/s from nowhere');
  assert.ok(Math.hypot(...b.l.map((x, q) => x - a.l[q])) / Math.hypot(...a.l) < 0.01, 'spin');
  assert.ok(Math.abs(half(DISC, (x, y) => Math.hypot(x, y)) / R - 1) < 0.12); assert.ok(Math.abs(half(HALO, Math.hypot) / H - 1) < 0.12);
  assert.ok(half(DISC, (x, y, z) => Math.abs(z)) < 0.25 * R, 'still a disc');
});

test('masses and rotation are those of the model', () => {
  const g = small(), [h, d, b] = [[0.7, 0.8], [1, 1], [0.9, 1]].map(([lo, hi], i) => { const m = GALAXIES[0].comps[i][0]; return [lo * m * (1 - 1e-9), hi * m * (1 + 1e-9)]; }), of = (k) => g.mass.reduce((s, m, i) => s + (g.kind[i] === k ? m : 0), 0);
  for (const [k, m] of [[HALO, h], [DISC, d], [BULGE, b]]) assert.ok(of(k) >= m[0] && of(k) <= m[1], `${k}: ${of(k)}`);     // (halo and bulge end somewhere)
  const P = profile(GALAXIES[0]), at8 = Math.sqrt(G * P.inside(8.2) / 8.2) / KMS; assert.ok(at8 > 200 && at8 < 260, `${at8} km/s at the Sun`);
  let spin = 0; for (let k = 0; k < g.stars.type.length; k++) spin += g.stars.pos[3 * k] * g.stars.vel[3 * k + 1] - g.stars.pos[3 * k + 1] * g.stars.vel[3 * k]; assert.ok(spin > 0);
});

test('the two set out from the measured places, and the same seed makes the same galaxies', () => {
  const from = approach({ apart: WAYS.measured.apart }), a = makePair({ n: 2000, stars: 300, from }), b = makePair({ n: 2000, stars: 300, from });
  assert.ok(from.t > 3000 && from.t < 5000, `${from.t}`); assert.deepEqual(a, b);
  for (let g = 0; g < 2; g++) { const c = [0, 0, 0]; let M = 0; a.mass.forEach((m, i) => { if (a.gal[i] === g) { M += m; for (let q = 0; q < 3; q++) c[q] += m * a.pos[3 * i + q]; } }); c.forEach((x, q) => assert.ok(Math.abs(x / M - from.pos[3 * g + q]) < 1e-6)); }
  assert.equal(approach({ apart: 100, m31Tangential: 400 }), null);      // that one flies past
});

test('without dark matter the disc flies apart', async () => {
  const p = new Pair({ way: 'measured', n: 3000, stars: 10, seed: 2 }); await p.begin();
  const size = () => { const r = []; for (let i = 0; i < p.sys.n; i++) if (p.sys.gal[i] === 0 && p.sys.kind[i] === DISC) r.push(Math.hypot(...[0, 1, 2].map((q) => p.sys.pos[3 * i + q] - p.at[0][q]))); return r.sort((a, b) => a - b)[Math.floor(0.8 * r.length)]; };
  p.state(); const before = size(); await p.setDark(false); for (let k = 0; k < 150; k++) await p.step(); p.state(true);
  assert.ok(size() > 1.4 * before, `${before} -> ${size()}`);
  await p.setDark(true); assert.ok(Math.abs(p.sys.mass.reduce((s, m) => s + m, 0) / p.weight.reduce((s, m) => s + m, 0) - 1) < 1e-12);
});

test('nobody tells the galaxies to merge: they do', async () => {
  const p = new Pair({ way: 'headon', n: 3000, stars: 10 }); await p.begin(); p.state();
  const apart = () => { const w = p.state().where; return Math.hypot(w[3] - w[0], w[4] - w[1], w[5] - w[2]); }, far = apart(); let near = far, later = 0, end = far;
  for (let k = 0; k < 1700; k++) { await p.step(); if (k % 3 === 2) { const d = apart(); if (d < near) near = d; if (k > 500) later = Math.max(later, d); end = d; } }
  assert.ok(near < 12, `${near}`); assert.ok(later < 0.6 * far, `${later}: braked by their haloes`); assert.ok(end < 10, `${end}: one galaxy in the end`);
  const { books } = p.state(true); assert.ok(Math.abs(books.energy) < 0.01, `${books.energy}`); assert.ok(books.drift < 3 * KMS, `${books.drift / KMS} km/s`);
});

test('the graphics card gets as much work as it can take, also where 30 pictures a second are the most', () => {
  // a picture takes `idle` s or what the work takes on top of `own`, whichever is longer
  const run = (idle, own, perRow) => { const p = createPacer(192); let dt = idle; for (let i = 0; i < 1500; i++) dt = Math.max(idle, own + perRow * p.next(dt)); return { rows: p.rows, dt }; };
  assert.equal(run(1 / 30, 0.004, 2e-5).rows, 768, 'a telephone that saves power still finishes four steps per picture');
  const slow = run(1 / 60, 0.014, 1e-3); assert.ok(slow.dt < 0.028 && slow.rows >= 12, JSON.stringify(slow));
  const lame = run(0.07, 0.07, 1e-3); assert.ok(lame.dt < 0.11 && lame.rows > 15, JSON.stringify(lame));
});

test('the bytes in pull.js are kernel.wat', async () => {
  const src = await readFile(new URL('../src/nbody/pull.js', import.meta.url), 'utf8'), bytes = Buffer.from(src.match(/KERNEL = '([^']+)'/)[1], 'base64');
  assert.ok(WebAssembly.validate(bytes)); const { instance } = await WebAssembly.instantiate(bytes); assert.deepEqual(Object.keys(instance.exports).sort(), ['memory', 'pull']);
});
