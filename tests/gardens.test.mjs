// The gardens round the houses of Würzburg (src/earth/gardens.js, tools/earth/build-gardens.py)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFile } from 'node:fs/promises';
import { inflate, loadGardens } from '../src/earth/data.js';
import { readGardens, fencesIn, plantsIn, drivesIn, driveAt, gardened, treeOf, lookOf, fenceSolids, keepOff, createGardens, MAPPED, WALL } from '../src/earth/gardens.js';
import { readShapes, houseOf, outline } from '../src/earth/survey.js';

const dir = new URL('../public/earth/wuerzburg/', import.meta.url), info = JSON.parse(await readFile(new URL('place.json', dir), 'utf8')), T = info.gardens.tileM;
const file = async (k, what, read) => { const [i, j] = k.split(',').map(Number); return read(await inflate(await readFile(new URL(`${what}/${i}_${j}.bin`, dir))), (i + 0.5) * T, (j + 0.5) * T); };
const square = await file('1,0', 'gardens', readGardens), all = [2000, 0, 4000, 2000];
const placed = (s = square) => ({ plots: info.gardens, gardens: new Map([['1,0', s]]) });
const pieces = (p, ...box) => { const out = []; fencesIn(p, ...box, (f) => out.push(f)); return out; };

test('every square of the gardens is there and complete', async () => {
  for (const [k, n] of Object.entries(info.gardens.tiles)) { const g = await file(k, 'gardens', readGardens); assert.equal(g.fences.n, n, k); assert.equal(g.plants.high.length, g.plants.n, k); for (const a of g.fences.kind) assert.ok((a & 7) <= WALL && a < 2 * MAPPED, k); }
});

test('each piece of a fence belongs to one rectangle only', () => {
  const p = placed(), whole = pieces(p, ...all); let sum = 0; assert.ok(whole.length > 5000);
  for (let x = 2000; x < 4000; x += 250) for (let z = 0; z < 2000; z += 250) sum += pieces(p, x, z, x + 250, z + 250).length;
  assert.equal(sum, whole.length); for (const f of whole) assert.ok(f.len > 0.2 && f.len < 3.1 && Math.abs(Math.hypot(f.c, f.s) - 1) < 1e-6);
  assert.ok(whole.some((f) => f.mapped) && whole.some((f) => !f.mapped));
});

test('neither fences nor trees stand in a house', async () => {
  const s = await file('1,0', 'shapes', readShapes), feet = []; for (let i = 0; i < s.n; i++) { const t = outline(houseOf(s, i)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < t.length; k += 2) { x0 = Math.min(x0, t[k]); x1 = Math.max(x1, t[k]); z0 = Math.min(z0, t[k + 1]); z1 = Math.max(z1, t[k + 1]); } feet.push([t, x0, x1, z0, z1]); }
  const inside = (x, z) => feet.some(([t, x0, x1, z0, z1]) => { if (x < x0 || x > x1 || z < z0 || z > z1) return false; let on = false; for (let k = 0; k < t.length; k += 4) if (t[k + 1] > z !== t[k + 3] > z && x < (t[k + 2] - t[k]) * (z - t[k + 1]) / (t[k + 3] - t[k + 1]) + t[k]) on = !on; return on; });
  const p = placed(); let bad = 0, n = 0; plantsIn(p, ...all, (t) => { n++; if (inside(t.x, t.z)) bad++; }); assert.ok(n > 3000); assert.equal(bad, 0, `${bad} of ${n} plants`);
  const made = pieces(p, ...all).filter((f) => !f.mapped); bad = made.filter((f) => inside(f.x, f.z)).length; assert.ok(bad < made.length * 0.005, `${bad} of ${made.length} pieces of fences`);
});

test('a drive is paved, and no fence runs across it', () => {
  const p = placed(), d = drivesIn(p, 3000, 1000, 1000); assert.ok(d.length > 400); let shut = 0;
  for (const e of d) { const x = (e.p[0] + e.p[2]) / 2, z = (e.p[1] + e.p[3]) / 2; assert.ok(driveAt(p, x, z)); if (pieces(p, x - 0.4, z - 0.4, x + 0.4, z + 0.4).some((f) => !f.mapped)) shut++; }
  assert.ok(shut < d.length * 0.03, `${shut} of ${d.length}`); assert.ok(gardened(p, 3000, 1000)); assert.ok(!gardened(p, 90000, 0));
});

test('a walker is stopped by a fence from either side, the rover goes through and leaves a gap', () => {
  const p = placed(), f = pieces(p, ...all).find((q) => q.sort === 2 && q.high > 0.5 && q.len > 1.9); assert.ok(f);
  for (const side of [-1, 1]) { const v = { x: f.x - f.s * 0.05 * side, z: f.z + f.c * 0.05 * side }; assert.equal(keepOff(p, v), 'fence'); assert.ok(((v.x - f.x) * -f.s + (v.z - f.z) * f.c) * side > 0.3); }
  const s = fenceSolids(p, f.x, f.z, 0.5, () => 200).find((o) => o.x === f.x && o.z === f.z); assert.ok(s.breaks > 0 && s.alive() && s.top > 200);
  s.ref.alive = false; assert.ok(!s.alive()); assert.ok(!pieces(p, f.x - 0.1, f.z - 0.1, f.x + 0.1, f.z + 0.1).some((q) => q.key === f.key)); square.fences.flat.clear();
  assert.ok(fenceSolids(p, 3000, 1000, 900, () => 0).every((o) => (o.what === 'wall') === !o.breaks));
});

test('fences are planted within their limits, and gone after they were run over', (t) => {
  const was = globalThis.document, blank = () => ({ addEventListener() {}, removeEventListener() {} }); globalThis.document = { createElement: blank, createElementNS: blank }; t.after(() => { if (was === undefined) delete globalThis.document; else globalThis.document = was; });
  const m = new THREE.Color(0.1, 0.2, 0.05), u = { value: 0 }, at = { place: placed(), ox: 100, oz: -50 };
  const g = createGardens({ at, H: () => 5, free: () => true, windK: 1, ground: { uSunCol: u, uSunDirW: u }, cloudU: {}, shadows: false, leaf: m, high: false });
  const run = () => { for (let i = 0; i < 40; i++) g.update(0, 2200, 550, 1000); return g.levels.flat().reduce((a, l) => a + l.count, 0); }, n = run(); assert.ok(n > 50);
  for (const l of g.levels.flat()) { assert.ok(l.count < l.instanceMatrix.count); for (let i = 0; i < 16 * l.count; i++) assert.ok(Number.isFinite(l.instanceMatrix.array[i])); }
  const near = pieces(at.place, 2290, 490, 2310, 510)[0] ?? pieces(at.place, 2270, 470, 2330, 530)[0]; assert.ok(near); near.own.flat.add(near.key); g.mend(near.x - 100, near.z + 50); assert.equal(run(), n - 1); near.own.flat.clear(); g.dispose();
});

test('what grows in a garden has a size, and small things are not drawn far away', () => {
  let n = 0; plantsIn(placed(), 2000, 0, 2500, 500, (t) => { for (const high of [false, true]) { const q = treeOf(t, 0.5, high); assert.ok((q.high || q.scale) > 0.3 && q.far > 100); if (q.name === 'bush') assert.ok(q.far < 500); } n++; }); assert.ok(n > 50);
  for (const f of pieces(placed(), 2000, 0, 2300, 300)) { const l = lookOf(f); assert.ok(l.high > 0 && l.tint.every((v) => v > 0 && v < 2)); }
});

test('a square without fences is loaded for its plants', async (t) => {
  const was = globalThis.fetch; globalThis.fetch = async (url) => new Response(await readFile(new URL(url.split('/wuerzburg/')[1], dir))); t.after(() => { globalThis.fetch = was; });
  const k = Object.keys(info.gardens.tiles).find((q) => info.gardens.tiles[q] === 0), [i, j] = k.split(',').map(Number), p = { dir: '/earth/wuerzburg', plots: info.gardens, gardens: new Map() };
  await loadGardens(p, (i + 0.5) * T, (j + 0.5) * T, 10); assert.ok(p.gardens.get(k).plants.n + p.gardens.get(k).drives.n > 0); assert.ok(gardened(p, (i + 0.5) * T, (j + 0.5) * T));
});
