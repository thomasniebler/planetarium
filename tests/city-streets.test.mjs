import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoroughs } from '../src/surface/boroughs.js';
import { createField } from '../src/surface/field.js';
import { createFrame } from '../src/surface/frame.js';
import { carry, placeUnder } from '../src/surface/travel.js';
import { createCityMap } from '../src/surface/city-map.js';
import { building, landUse, BLOCK } from '../src/surface/city.js';
import { landmarkOf } from '../src/surface/city-landmarks.js';
import { tilesOf, ringOf, createWays, along, metres, step, drive, LANE, HOOD } from '../src/surface/street-ways.js';
import { createStreets, SIZES, hull } from '../src/surface/city-streets.js';
import { BUILT } from '../src/earth/wrecks.js';
import { SHAPES as EARTH } from '../src/earth/shapes.js';

const R = 7e6, SEED = 40307, DENS = 0.85, unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const B = createBoroughs(SEED, R), FIELD = createField({ kind: 'city', seed: SEED, R }), A = B.where(unit([1, 0.3, 0.2])).b, W = createWays(B, FIELD, DENS);
const HOODS = []; for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) HOODS.push(...W.hood(A, i, j));
const place = (w, t) => { const [i, f] = along(w, t), j = (i + 1) % w.n; return [w.x[i] + (w.x[j] - w.x[i]) * f, w.z[i] + (w.z[j] - w.z[i]) * f]; };

test('every block belongs to one ring, and no ring cuts a giant building', () => {
  for (let i = -12; i < 12; i++) for (let j = -12; j < 12; j++) {
    const seen = new Map(), tiles = tilesOf(i, j, A.seed, DENS); assert.deepEqual(tiles, tilesOf(i, j, A.seed, DENS));
    tiles.forEach((t, k) => { for (let a = t[0]; a < t[2]; a++) for (let b = t[1]; b < t[3]; b++) { assert.ok(!seen.has(`${a},${b}`)); seen.set(`${a},${b}`, k); } }); assert.equal(seen.size, HOOD * HOOD);
    const giant = new Set([...seen].filter(([k]) => landUse(...k.split(',').map(Number), A.seed, DENS) === 'superblock').map(([, k]) => k)); assert.ok(giant.size <= 1, 'one ring round the whole of a giant');
  }
});

test('rings turn right only, stay in their lane, and never come near each other, a building or the plaza', () => {
  const r = ringOf([0, 0, 2, 1]); for (let i = 0; i < r.n; i++) { const a = [r.x[i], r.z[i]], b = [r.x[(i + 1) % r.n], r.z[(i + 1) % r.n]], c = [r.x[(i + 2) % r.n], r.z[(i + 2) % r.n]]; assert.ok((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -1e-2, 'to the right'); }
  assert.ok(HOODS.length > 60, `${HOODS.length} rings`); const cell = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`; HOODS.forEach((w, k) => { for (let i = 0; i < w.n; i++) { const q = key(w.x[i], w.z[i]); (cell.get(q) ?? cell.set(q, []).get(q)).push([w.x[i], w.z[i], k]); } });
  const m = landmarkOf(B, A), wide = SIZES.cargo.W;
  HOODS.forEach((w, k) => { for (let i = 0; i < w.n; i++) {
    const x = w.x[i], z = w.z[i]; assert.ok(Math.hypot(x, z) > 60 && Math.hypot(x - m.x, z - m.z) > 80); for (const l of B.links(A)) if (l.dir[0] * x + l.dir[1] * z > 0) assert.ok(Math.abs(l.dir[0] * z - l.dir[1] * x) > 13, 'on a boulevard');
    for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const o of cell.get(key(x + 4 * p, z + 4 * q)) ?? []) if (o[2] !== k) assert.ok(Math.hypot(o[0] - x, o[1] - z) > wide + 0.4, 'two ways too close');
    const bi = Math.floor(x / BLOCK), bj = Math.floor(z / BLOCK), b = building(bi, bj, A.seed, DENS); if (b) assert.ok(Math.abs(x - b.x) > b.w / 2 + wide / 2 || Math.abs(z - b.z) > b.d / 2 + wide / 2, 'through a house');
    assert.ok(Math.abs(w.y[i] - FIELD.height(B.spot(A, x, z), 0)) < 0.35, 'over the road');
  } });
});

test('boulevards lead over the bridge and back, without a jump', () => {
  const ways = B.links(A).map((l) => W.boulevard(A, l)).filter(Boolean); assert.ok(ways.length);
  for (const w of ways) for (let i = 0; i < w.n; i++) { const j = (i + 1) % w.n, d = Math.hypot(w.x[j] - w.x[i], w.z[j] - w.z[i]); assert.ok(d < 4.3); assert.ok(Math.abs(w.y[j] - w.y[i]) < 0.35 * d + 0.05, `a step of ${w.y[j] - w.y[i]} m`); assert.ok(w.y[i] > 40, 'not through the canal'); }
});

test('the same cars at the same time for everybody; nobody touches the one ahead', () => {
  const again = createWays(createBoroughs(SEED, R), FIELD, DENS).hood(A, 1, 1), mine = W.hood(A, 1, 1); assert.deepEqual(again.map((w) => w.cars.map((c) => [c.id, c.t0, c.kind])), mine.map((w) => w.cars.map((c) => [c.id, c.t0, c.kind])));
  for (const w of [...HOODS, ...B.links(A).map((l) => W.boulevard(A, l)).filter(Boolean)]) for (const t of [0, 1234.5, 1798751550.3]) {
    const at = w.cars.map((c) => ({ s: metres(w, c.t0 + t), L: SIZES[c.kind].L })).sort((a, b) => a.s - b.s); if (at.length > 1) at.forEach((c, k) => { const o = at[(k + 1) % at.length]; assert.ok(((o.s - c.s) % w.len + w.len) % w.len > (c.L + o.L) / 2 + 0.5); });
  }
});

test('somebody in the road: they stop, queue, wait, and are back on time afterwards', () => {
  const w = W.hood(A, 1, 1).filter((q) => q.cars.length > 2).sort((a, b) => b.cars.length - a.cars.length)[0]; let t = 5000; const p = place(w, 3), me = [{ x: p[0], z: p[1], r: 0.45, me: true }], DT = 1 / 30;
  const apart = () => { const at = w.cars.map((c) => ({ s: metres(w, c.t0 + t - c.late), L: SIZES[c.kind].L })).sort((a, b) => a.s - b.s); return Math.min(...at.map((c, k) => { const o = at[(k + 1) % at.length]; return ((o.s - c.s) % w.len + w.len) % w.len - (c.L + o.L) / 2; })); };
  // (nobody steps in front of a car that is too close to stop)
  while (w.cars.some((c) => { const d = ((metres(w, 3) - metres(w, c.t0 + t)) % w.len + w.len) % w.len; return d < 16 || d > w.len - 4; })) t += DT;
  let least = 1e9; for (let k = 0; k < 60 / DT; k++) { t += DT; step(w, DT, t, me, SIZES); for (const c of w.cars) { const q = place(w, c.t0 + t - c.late); least = Math.min(least, Math.hypot(q[0] - p[0], q[1] - p[1]) - SIZES[c.kind].L / 2); } assert.ok(apart() > 0, 'into the one ahead'); }
  assert.ok(least > 0.45, `${least} m`); assert.ok(w.cars.every((c) => c.v < 0.3), 'all of them wait'); assert.ok(w.cars.some((c) => c.held?.me));
  for (let k = 0; k < 400 / DT; k++) { t += DT; step(w, DT, t, [], SIZES); assert.ok(apart() > 0); } assert.ok(w.cars.every((c) => c.late === 0), 'back on time');
});

const globe = [[R, 0, 0], [0, R, 0], [0, 0, R]];
function world(u) { const hf = { frame: createFrame(globe, u), field: FIELD, H: (x, z) => FIELD.height(placeUnder(hf.frame, x, z), 0) + hf.frame.sag(x, z) }; let t = 7e8; const map = createCityMap(hf), s = createStreets({ map, hf, dens: DENS, low: true, shadows: false, clock: () => t }); return { hf, map, s, tick(dt, me, eye = me, pause = 0) { t += dt + pause; s.update(dt, me, [], eye, 1, 400); } }; }

test('a car that is rammed leaves its way, comes along into another frame, and returns to its rounds', () => {
  const w = world(B.spot(A, 300, 200)), me = { x: 0, y: w.hf.H(0, 0), z: 0, driving: true }; w.s.lay(0, 0); w.tick(0.02, me); const o = w.s.cars[0]; assert.ok(o, 'cars close by');
  const before = w.s.count, solid = w.s.solids(o.x, o.z, 5).find((q) => q.ref === o); solid.yields.knock([1, 0, 0], [o.x - 1, o.y + 0.6, o.z], 9000, 14); for (let k = 0; k < 60; k++) w.tick(1 / 30, me); assert.ok(w.s.wrecks.list.includes(o) && o.off && w.s.count >= before - 8);
  assert.ok(solid.alive(), 'still something to run into'); const was = placeUnder(w.hf.frame, o.x, o.z), from = w.hf.frame, to = createFrame(globe, B.spot(A, 900, 200)), m = carry(from, to); w.hf.frame = to; w.s.carry(m, 0); const is = placeUnder(to, o.x, o.z); assert.ok(Math.hypot(...is.map((v, k) => v - was[k])) * R < 0.5, 'where it lay');
  o.gone = true; const far = { x: o.x + 300, y: 0, z: o.z, driving: false }; w.tick(0.02, far); w.tick(0.02, far); assert.ok(!o.off && !o.wreck && o.late === 0); w.s.dispose();
});

test('one is pushed out of a car, not through it', () => {
  const w = world(B.spot(A, 300, 200)), me = { x: 0, y: w.hf.H(0, 0), z: 0, driving: false }; w.s.lay(0, 0); w.tick(0.02, me); const o = w.s.cars[0], p = { x: o.x + 0.2, y: o.y, z: o.z + 0.1 }; w.s.push(p); const d = Math.hypot(p.x - o.x, p.z - o.z); assert.ok(d > SIZES[o.kind].W / 2 + 0.2 && d < 4); w.s.dispose();
  for (const k of ['pod', 'cargo', 'shuttle']) { const g = hull(k); g.computeBoundingBox(); const b = g.boundingBox, S = SIZES[k]; assert.ok(Math.abs(b.max.x - b.min.x - S.W) < 0.25 && Math.abs(b.max.z - b.min.z - S.L) < 0.05 && b.max.y < S.H + 0.05, k); }
});

test('a car keeps its distance from somebody wherever on the road they stand, also between two samples', () => {
  const side = 300, c = [[0, 0], [side, 0], [side, side], [0, side]].map(([x, z]) => ({ x, z, r: 6 })), r = 0.45;
  for (const kind of Object.keys(SIZES)) for (let k = 0; k < 12; k++) {
    const way = drive(c, 10); way.y = way.x.map(() => 0); way.cars = [{ kind, t0: 0, late: 0 }]; const i = 60, f = k / 12, at = { x: way.x[i] + (way.x[i + 1] - way.x[i]) * f, z: way.z[i] + (way.z[i + 1] - way.z[i]) * f, y: 0, r }, S = SIZES[kind]; let least = 1e9;
    for (let t = 0; t < 40; t += 1 / 60) { step(way, 1 / 60, t, [at], SIZES); const [j, g] = along(way, t - way.cars[0].late); least = Math.min(least, Math.hypot(way.x[j] + (way.x[(j + 1) % way.n] - way.x[j]) * g - at.x, way.z[j] + (way.z[(j + 1) % way.n] - way.z[j]) * g - at.z)); }
    assert.ok(least > S.L / 2 + r + 0.6, `${kind} ${k}: ${least}`); assert.ok(way.cars[0].held, 'it waits');
  }
});

test('the cars of the city leave the measurements of those on the Earth alone', () => { assert.deepEqual([BUILT.bus.L, BUILT.bus.m], [12, 11000]); for (const k of Object.keys(SIZES)) { assert.equal(BUILT[k], SIZES[k]); assert.ok(!(k in EARTH)); } });

test('a pause of the page does not carry a waiting car through whoever it waits for', () => {
  const w = world(B.spot(A, 300, 200)), away = { x: 0, y: w.hf.H(0, 0), z: 0, driving: false }; w.s.lay(0, 0); w.tick(0.02, away); w.tick(0.02, away);
  const o = w.s.cars.find((c) => c.v > 4), me = { x: o.x + Math.sin(o.yaw) * 16, y: o.y, z: o.z + Math.cos(o.yaw) * 16, driving: false }; for (let k = 0; k < 180; k++) w.tick(1 / 30, me);
  assert.ok(o.held && o.late > 0, 'it waits'); const at = [o.x, o.z], late = o.late; w.tick(0.1, me, me, 5); assert.ok(Math.hypot(o.x - at[0], o.z - at[1]) < 0.3, `leapt ${Math.hypot(o.x - at[0], o.z - at[1])} m`); assert.ok(Math.abs(o.late - late - 5.1) < 0.2); w.s.dispose();
});
