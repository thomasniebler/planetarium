// The surveyed houses round Würzburg (src/earth/survey.js, tools/earth/build-houses.py)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflate } from '../src/earth/data.js';
import { USE, readShapes, houseOf, outline, facing, unroll, widen, Shell } from '../src/earth/survey.js';
import { createTown, keepOut } from '../src/earth/town.js';
import { wallTextures } from '../src/surface/walltex.js';

const dir = new URL('../public/earth/wuerzburg/', import.meta.url), info = JSON.parse(await readFile(new URL('place.json', dir), 'utf8'));
const square = async (k) => { const [i, j] = k.split(',').map(Number), T = info.shapes.tileM; return readShapes(await inflate(await readFile(new URL(`shapes/${i}_${j}.bin`, dir))), (i + 0.5) * T, (j + 0.5) * T); };
const middle = await square('0,-1');
const at = (s, x, z, use) => { let best = 0, d = Infinity; for (let i = 0; i < s.n; i++) if (use === undefined || s.use[i] === use) { const e = Math.hypot(s.x[i] - x, s.z[i] - z); if (e < d) { d = e; best = i; } } return best; };

test('every square of the survey is there and complete', async () => {
  for (const [k, n] of Object.entries(info.shapes.tiles)) { const s = await square(k); assert.equal(s.n, n, k); assert.equal(s.first[n], s.X.length); assert.equal(s.ring0[n], s.len.length); assert.equal(s.ref0.at(-1), s.ref.length); }
});

test('houses stand on closed outlines, below their roofs', () => {
  let open = 0;
  for (let i = 0; i < middle.n; i += 7) {
    const h = houseOf(middle, i), foot = outline(h), ends = new Map(); assert.ok(h.rings.some((r) => r.what === 0));
    for (let k = 0; k < foot.length; k += 2) { const p = `${foot[k]},${foot[k + 1]}`; ends.set(p, (ends.get(p) ?? 0) + 1); }
    if ([...ends.values()].some((n) => n % 2)) open++;
    for (const r of h.rings) if (r.what === 0) assert.ok(facing(h.p, r.at).y > -0.01, 'a roof faces up');
  }
  assert.ok(open < 0.04 * middle.n / 7, `${open} outlines are not closed`);
});

test('the cathedral has its towers and the Residence its size', () => {
  const dom = houseOf(middle, at(middle, 158, -389, USE.church)), top = Math.max(...dom.p.map((p) => p[1])); assert.ok(top > 45 && top < 110, `${top} m`);
  const res = houseOf(middle, at(middle, 631, -274, USE.palace)), xs = res.p.map((p) => p[0]); assert.ok(Math.max(...xs) - Math.min(...xs) > 100);
});

test('a gable wall knows its tip, a roof grows over its walls in its own plane', () => {
  const p = [[0, 0, 0], [8, 0, 0], [8, 5, 0], [4, 9, 0], [0, 5, 0]], ring = [0, 1, 2, 3, 4], n = facing(p, ring); assert.ok(n.z > 0.99);
  const u = unroll(p, ring, n); assert.deepEqual([u.len, u.tall, u.peak, u.rise], [8, 5, 4, 4]);
  const roof = [[0, 5, 0], [0, 5, 10], [4, 9, 10], [4, 9, 0]], m = facing(roof, [0, 1, 2, 3]); assert.ok(m.y > 0.7 && m.x < -0.7);
  const w = widen(roof, [0.5, 0, 0, 0], m); assert.ok(Math.abs(w[0][0] + 0.5) < 1e-6 && Math.abs(w[0][1] - 4.5) < 1e-6 && Math.abs(w[2][0] - 4) < 1e-6);
});

test('the meshes have sound numbers', () => {
  const s = new Shell(); for (let i = 0; i < 400; i++) s.add({ x: middle.x[i], y: 180, z: middle.z[i], id: 0.5, sort: 1, low: 179 }, houseOf(middle, i), () => 180);
  for (const g of s.build()) for (const a of Object.values(g.attributes)) for (const v of a.array) if (!Number.isFinite(v)) assert.fail('not a number');
});

test('one runs into the walls as they are, from outside, and the laser stops there', () => {
  const place = { houses: [], tiles: new Map(), surveyed: { tileM: 2000, tiles: { '0,-1': middle.n } }, shapes: new Map([['0,-1', middle]]) };
  const town = createTown({ at: { place, ox: 700, oz: -700, water: null }, H: () => 180, low: false, walls: wallTextures(null, 'town'), near: 300 }); let blocked = 0, met = 0, tried = 0;
  for (let i = 0; i < middle.n; i += 11) {
    const x = middle.x[i] - 700, z = middle.z[i] + 700; if (Math.hypot(x, z) > 250 || Math.hypot(x, z) < 40 || middle.use[i] === USE.canopy) continue; tried++;
    const f = outline(houseOf(middle, i)); if (f.length < 12) continue; const v = { x: x + (f[0] + f[2]) / 2, y: 180, z: z + (f[1] + f[3]) / 2 }, was = { ...v }; town.collide(v); if (Math.hypot(v.x - was.x, v.z - was.z) > 0.2) blocked++;
    const from = { x: x + (f[0] + f[2]) / 2 - 40, y: 181.5, z: z + (f[1] + f[3]) / 2 }, d = town.raycast(from, { x: 1, y: 0, z: 0 }, 60); if (d !== null && d <= 40.1) met++;
  }
  assert.ok(tried > 10); assert.ok(blocked >= tried * 0.9, `${blocked} of ${tried}`); assert.ok(met >= tried * 0.9, `${met} of ${tried}`); town.dispose();
});

test('nobody stays inside a wall, on it or too close to it', () => {
  const p = [[0, 0, 0], [8, 0, 0], [8, 5, 0], [0, 5, 0], [8, 0, -6], [8, 5, -6], [0, 0, -6], [0, 5, -6]], wall = (...at) => ({ what: 2, at });
  const o = { x: 0, z: 0, r: 10, foot: outline({ p, rings: [wall(0, 1, 2, 3), wall(1, 4, 5, 2), wall(4, 6, 7, 5), wall(6, 0, 3, 7)] }) };
  for (const [x, z, X, Z] of [[4, 0, 4, 0.35], [8, -3, 8.35, -3], [4, -6, 4, -6.35], [0, -3, -0.35, -3], [4, -0.1, 4, 0.35], [4, 0.1, 4, 0.35], [4, 2, 4, 2]]) { const v = { x, z }; keepOut(v, o, 0.35); assert.ok(Math.hypot(v.x - X, v.z - Z) < 1e-9, `${x}, ${z} → ${v.x}, ${v.z}`); }
  // the same with a real house: the middle of each of its walls
  const i = at(middle, 631, -274, USE.palace), foot = outline(houseOf(middle, i)), O = { x: 0, z: 0, r: 200, foot };
  for (let k = 0; k < foot.length; k += 4) { const x = (foot[k] + foot[k + 2]) / 2, z = (foot[k + 1] + foot[k + 3]) / 2, v = { x, z }; keepOut(v, O, 0.35); assert.ok(Math.hypot(v.x - x, v.z - z) > 0.2, `wall ${k / 4}`); }
});
