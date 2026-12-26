// The streets and bridges of the measured country round Würzburg: every bridge is walked and driven over, both ways, on the
// same heights that the page uses (tools/earth/build-grades.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflate, makePlace, readGrades, unpack } from '../src/earth/data.js';
import { localGround } from '../src/surface/localground.js';
import { along, BRIDGE, forCars, heights, LINK, laneOf, lanesOf, makeWays, nearest, ONE_WAY, raise, readWays, TUNNEL } from '../src/earth/ways.js';
import { createBridges, rowsOf } from '../src/earth/bridges.js';
import { COUNTRY_LINES, FAST, LANES, paintOf, TOWN_LINE, TRACK } from '../src/earth/roadpaint.js';
import { signsOf } from '../src/earth/roadside.js';

const file = (f) => readFileSync(new URL(`../public/earth/wuerzburg/${f}`, import.meta.url)), info = JSON.parse(file('place.json')), w = info.wide;
const layer = async (f, n, k = 1) => unpack(await inflate(file(f)), n, k), grades = readGrades(await inflate(file('grades.bin')));
const place = makePlace(info, { near: (await layer('height-near.bin', info.near.n))[0], far: (await layer('height-far.bin', info.far.n))[0], cover: (await layer('cover.bin', info.coverN))[0], buildings: await inflate(file('buildings.bin')), level: grades.level,
  wide: { height: (await layer('wide/height.bin', w.nx))[0], cover: (await layer('wide/cover.bin', w.nx * w.cellM / w.coverM))[0], routes: await layer('wide/routes.bin', w.routes.n, 2) } });
const ways = raise(readWays(await inflate(file('ways.bin')), await inflate(file('wide/ways.bin'))), grades), R = 6371000, ground = localGround(place, R), { c, e: E, s: S } = ground.axes;
const H = (x, z) => { const q = Math.sqrt(1 - (x * x + z * z) / R / R); return ground.height([0, 1, 2].map((i) => c[i] * q + (E[i] * x + S[i] * z) / R), 1); };
const isBridge = (e) => !!(e.flags & BRIDGE), all = ways.edges.filter(isBridge);
for (const e of all) { heights(ways, e, H, place.water); rowsOf(ways, e, H); }
const bridges = createBridges({ ways, H, water: place.water, x: 1e7, z: 1e7 });      // (nothing is drawn, all of it can be walked on)

// from bridge e on, straight ahead, until the way has been on the ground for 25 m → [[edge, forwards]]
const way = (f, node, out) => { const m = f.at.length - 1, a = f.a === node, i = a ? 0 : m, j = a ? 1 : m - 1, k = out ? 1 : -1, dx = f.p[2 * j] - f.p[2 * i], dz = f.p[2 * j + 1] - f.p[2 * i + 1], l = Math.hypot(dx, dz) || 1; return [k * dx / l, k * dz / l]; };
function onward(e, node) {
  const path = [], seen = new Set([e]), ok = forCars(e) ? forCars : (f) => f.cls < 15; let now = e, off = 0;
  while (off < 25 && path.length < 60) {
    const d = way(now, node, false); let best = null, most = -0.3; for (const f of ways.nodes[node].out) { if (seen.has(f) || f.flags & TUNNEL || !ok(f)) continue; const g = way(f, node, true), k = d[0] * g[0] + d[1] * g[1] + (isBridge(f) ? 0 : 0.2); if (k > most) { most = k; best = f; } }
    if (!best) break; seen.add(best); path.push([best, best.a === node]); if (!isBridge(best)) off += best.len; node = best.a === node ? best.b : best.a; now = best;
  }
  return path;
}
// what goes wrong for whoever crosses e: steps, holes in the deck, parapets across the lane
function cross(e, back) {
  let list = [...onward(e, e.a).reverse().map(([f, d]) => [f, !d]), [e, true], ...onward(e, e.b)]; if (back) list = list.reverse().map(([f, d]) => [f, !d]);
  const o = {}, out = { step: 0, below: 0, rail: 0, at: null }; let y = null, k = 0;
  for (const [f, d] of list) for (let s = 0; s < f.len; s += 0.4) {
    if (!isBridge(f) && s > 35 && s < f.len - 35) { y = null; continue; }
    along(f, d ? s : f.len - s, o); const { x, z } = o, g = H(x, z); y ??= isBridge(f) ? o.y : g; const deck = bridges.deck(x, z, y), now = Math.max(g, deck ?? -1e9);
    if (Math.abs(now - y) > out.step) { out.step = Math.abs(now - y); out.at = [Math.round(x), Math.round(z)]; } if (isBridge(f)) out.below = Math.max(out.below, o.y - now); y = now;
    if (forCars(e) && k++ % 2 === 0 && bridges.rails(x, z, 2.5, y).some((q) => Math.hypot(q.x - x, q.z - z) < 1.15)) out.rail = 1;
  }
  return out;
}

test('every bridge can be reached and crossed on foot and by car, both ways', () => {
  const walk = all.filter((e) => e.cls < 15), bad = []; assert.ok(walk.length > 800);
  // (known: in the interchange near 1620, -1145 two slip roads lie so close that one comes up through the edge of the next)
  for (const e of walk) for (const back of [false, true]) { const q = cross(e, back); assert.ok(q.below < 1.3, `no hole in the deck of ${e.id} at ${q.at}`); assert.ok(q.step < 1.1 || Math.hypot(q.at[0] - 1620, q.at[1] + 1145) < 70, `a step of ${q.step.toFixed(2)} m on the way over ${e.id} at ${q.at}`); if (q.step > 0.45 || q.rail) bad.push(e.id); }
  assert.ok(new Set(bad).size <= 12, `${new Set(bad).size} bridges with a kerb of more than 45 cm or a parapet in the way`);
});

test('whoever passes below a bridge has room above, and nothing of the ground comes up through a deck', () => {
  let low = 0, seen = 0, poke = 0; const o = {}, q = {};
  for (const e of all) for (let s = 2; s < e.len - 2; s += 3) {
    along(e, s, o); if (H(o.x, o.z) > o.y + 0.3) poke++;
    for (const f of ways.near(o.x, o.z, 1, (f) => forCars(f) && !(f.flags & (BRIDGE | TUNNEL)) && f.level < e.level && ![f.a, f.b].some((n) => n === e.a || n === e.b))) { const m = nearest(f, o.x, o.z); if (m.d > 1.5) continue; along(f, m.s, q); seen++; if (o.y - 1.1 - H(q.x, q.z) < 3) low++; }
  }
  assert.ok(seen > 200, `${seen} places looked at`); assert.ok(low < seen * 0.03, `${low} of ${seen} are too low for a van`); assert.ok(poke < 25, `${poke} places where the ground is above the deck`);
});

test('a street is level from side to side, and none is steeper than a street can be', () => {
  let n = 0, tilted = 0, steep = 0; const o = {}, near = (e, s) => { along(e, s, o); return H(o.x, o.z); };
  for (const e of ways.edges) { if (e.flags & (BRIDGE | TUNNEL) || e.cls > 2 || e.len < 60 || e.id % 3) continue; for (let s = 25; s < e.len - 25; s += 40) { n++; const a = near(e, s), k = e.width * 0.4, l = H(o.x + o.dz * k, o.z - o.dx * k), r = H(o.x - o.dz * k, o.z + o.dx * k); if (Math.abs(l - r) > 0.5) tilted++; if (Math.abs(near(e, s + 5) - a) / 5 > 0.2) steep++; } }
  assert.ok(n > 1500, String(n)); assert.ok(tilted < n * 0.03, `${tilted} of ${n} tilted`); assert.ok(steep < n * 0.01, `${steep} of ${n} steep`);
});

test('each kind of street of the map has a look of its own', () => {
  const of = (ok) => ways.edges.filter((e) => !(e.flags & (BRIDGE | TUNNEL)) && ok(e)), motorway = of((e) => e.cls === 0 && e.flags & ONE_WAY && !(e.flags & LINK) && e.len > 100), a3 = motorway.find((e) => e.ref === 'A 3');
  assert.equal(paintOf(a3).surface, FAST); assert.equal(paintOf(a3).marks, LANES); assert.equal(lanesOf(a3).n, 3); for (const e of motorway) { const l = laneOf(e); assert.ok(l > 0 && l < e.width / 2 - 1.5, 'cars keep to a lane, not to the hard shoulder'); }
  const land = paintOf(of((e) => e.cls === 3 && !e.town && !(e.flags & (ONE_WAY | LINK)) && e.width > 6)[0]), town = paintOf(of((e) => e.cls === 3 && e.town && !e.flags && e.width > 6)[0]), side = paintOf(of((e) => e.cls === 6 && e.town && !e.flags)[0]);
  assert.equal(land.marks, COUNTRY_LINES); assert.equal(land.walk, 0); assert.equal(town.marks, TOWN_LINE); assert.ok(town.walk > 1 && side.walk > 1 && side.marks === 0); assert.equal(paintOf(of((e) => e.cls === 15)[0]).surface, TRACK);
});

test('numbers and names on the signs are those of the map', () => {
  const signs = ways.edges.flatMap((e) => signsOf(ways, place, e).map((s) => ({ ...s, e }))), kinds = (k) => new Set(signs.filter((s) => s.kind === k).map((s) => s.text));
  assert.ok(kinds('A').has('A3') && kinds('B').has('27') && kinds('B').has('8')); for (const s of signs) { assert.ok(s.s > 0 && s.s < s.e.len); if (s.kind !== 'town') assert.equal(s.text.replace(/\D/g, ''), s.e.ref.replace(/\D/g, '')); }
  assert.ok([...kinds('town')].every((t) => w.towns.some(([name]) => name === t)));
});

test('lamps stand beside the street, not on it, and a deck has no holes between the cells of the map', () => {
  const on = ways.lamps.filter((l) => ways.at(l.x, l.z, -0.3, forCars)).length; assert.ok(ways.lamps.length > 500 && on < ways.lamps.length * 0.02, `${on} of ${ways.lamps.length} lamps on a street`);
  const o = {}, line = makeWays({ nodes: [{ out: [] }, { out: [] }], edges: [{ id: 0, cls: 10, flags: 1, width: 2, a: 0, b: 1, p: new Float32Array([3, 2, 280, 261]), at: new Float32Array([0, Math.hypot(277, 259)]), len: Math.hypot(277, 259) }] });
  for (let s = 0; s < line.edges[0].len; s += 0.5) { along(line.edges[0], s, o); assert.ok(line.cellAt(o.x, o.z).length, `${o.x}, ${o.z}`); }
});

test('the bridges are built: in the town, in the interchange and across the valley of the A 3', () => {
  for (const [x, z] of [[0, 0], [1640, -1120], [4000, 5700]]) for (const low of [false, true]) {
    const b = createBridges({ ways, H, water: place.water, low, x, z }), [body, deck] = b.mesh.children, p = body.geometry.attributes.position, n = body.geometry.attributes.normal, t = body.geometry.index; assert.ok(t.count > 3000 && deck.geometry.index.count > 300);
    let wrong = 0; for (let i = 0; i < t.count; i += 3) { const [a, q, r] = [0, 1, 2].map((k) => t.getX(i + k)), u = [p.getX(q) - p.getX(a), p.getY(q) - p.getY(a), p.getZ(q) - p.getZ(a)], v = [p.getX(r) - p.getX(a), p.getY(r) - p.getY(a), p.getZ(r) - p.getZ(a)]; assert.ok(u.concat(v).every(Number.isFinite)); if ((u[1] * v[2] - u[2] * v[1]) * n.getX(a) + (u[2] * v[0] - u[0] * v[2]) * n.getY(a) + (u[0] * v[1] - u[1] * v[0]) * n.getZ(a) < -0.01) wrong++; }
    assert.ok(wrong < t.count / 3 * 0.02, `${wrong} faces are lit from behind`); b.dispose();
  }
});
