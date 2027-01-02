import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoroughs } from '../src/surface/boroughs.js';
import { createField } from '../src/surface/field.js';
import { createFrame } from '../src/surface/frame.js';
import { placeUnder } from '../src/surface/travel.js';
import { createCity, BLOCK } from '../src/surface/city.js';
import { atmosphereUniforms } from '../src/surface/atmosphere.js';
import { landmarkOf } from '../src/surface/city-landmarks.js';
import { createBustlePlan, tread, along, THINGS, WARES } from '../src/surface/bustle-plan.js';
import { bakeFolk } from '../src/surface/folk-crowd.js';
import { genome, createSpecies } from '../src/surface/creature-plans.js';
import { SELLS } from '../src/surface/bustle-words.js';
import { SPECS } from '../src/surface/test-specs.js';
import { surfaceForTest } from './support/surface.mjs';

const R = 7e6, SEED = 40307, unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, globe = [[R, 0, 0], [0, R, 0], [0, 0, R]];
const B = createBoroughs(SEED, R), FIELD = createField({ kind: 'city', seed: SEED, R }), HOME = B.where(unit([1, 0.3, 0.2])).b, spec = { ...structuredClone(SPECS.city), seed: SEED };
function cityAt(u) { const hf = { frame: createFrame(globe, u), field: FIELD, H: (x, z) => FIELD.height(placeUnder(hf.frame, x, z), 0) + hf.frame.sag(x, z) }, city = createCity({ spec, hf, low: true, atmoU: atmosphereUniforms(), shadows: false }); city.update(0, 0, true); return { hf, city }; }
const planOf = (city) => createBustlePlan({ B: city.map.boroughs, city, ground: (A, x, z) => FIELD.height(B.spot(A, x, z), 0) });
const here = cityAt(B.spot(HOME, 0, 0)), P = planOf(here.city), A = here.city.borough, N = 9, lots = [];
for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) { const l = P.lot(A, i, j); if (l) lots.push(l); }
// the corners of a thing as it lies
const corners = (o) => { const T = THINGS[o.what], [w, d] = o.q % 2 ? [T.d, T.w] : [T.w, T.d]; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [o.x + a * w / 2, o.z + b * d / 2]); };

test('every kind of lot is there, in a borough’s middle a market with something to buy, and the same from wherever one lands', () => {
  assert.deepEqual([...new Set(lots.map((l) => l.kind))].sort(), ['fountain', 'freight', 'market', 'playground']);
  const m = here.city.marketOf(A), lot = P.lot(A, ...m); assert.equal(lot.kind, 'market'); assert.ok(Math.hypot(lot.x, lot.z) < 400); assert.ok(lot.slots.filter((s) => s.sells).length >= 8); assert.equal(here.city.get(A, ...m), null, 'no house on it');
  for (const w of WARES) assert.ok(SELLS[w].length);
  const there = cityAt(B.spot(HOME, 800, -500)), Q = planOf(there.city), A2 = there.city.map.boroughs.where(B.spot(HOME, 0, 0)).b; for (const l of lots.slice(0, 40)) { const { A: _, ...a } = l, { A: __, ...b } = Q.lot(A2, l.i, l.j); assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b))); } there.city.dispose();
  for (const dir of [[0, 1, 0], [-1, 0.2, 0.4], [0.3, -0.8, 0.5]]) { const b = here.city.map.boroughs.where(unit(dir)).b; assert.ok(here.city.marketOf(b), 'another borough without a market'); }
});

test('nothing stands in a house, on the plaza, a boulevard, a port, the landmark or in each other', () => {
  const m = landmarkOf(B, A);
  for (const l of lots) for (const [n, o] of l.things.entries()) {
    if (o.what === 'lights') continue; for (const [x, z] of corners(o)) {
      assert.ok(Math.hypot(x, z) > 50 && Math.hypot(x - m.x, z - m.z) > 40, `${l.kind} ${o.what}`); assert.ok(!here.city.blocked(A, x, z, 0)); assert.ok(Math.abs(x - l.x) < BLOCK / 2 && Math.abs(z - l.z) < BLOCK / 2, 'over the kerb');
      for (const k of B.links(A)) if (k.dir[0] * x + k.dir[1] * z > 0) assert.ok(Math.abs(k.dir[0] * z - k.dir[1] * x) > 12, 'on a boulevard');
      for (let i = l.i - 1; i <= l.i + 1; i++) for (let j = l.j - 1; j <= l.j + 1; j++) { const b = here.city.get(A, i, j); if (b) assert.ok(Math.abs(x - b.lx) > b.w / 2 || Math.abs(z - b.lz) > b.d / 2, 'in a house'); }
    }
    for (const q of l.things.slice(n + 1)) { if (q.what === 'lights' || o.what === 'crane' || q.what === 'crane' || q.up !== o.up) continue; const a = corners(o), b = corners(q); assert.ok(a[1][0] <= b[0][0] + 1e-6 || b[1][0] <= a[0][0] + 1e-6 || a[2][1] <= b[0][1] + 1e-6 || b[2][1] <= a[0][1] + 1e-6, `${l.kind}: ${o.what} in ${q.what}`); }
  }
});

test('whoever walks stays on the pavement: out of houses, basins, stalls and the roadway, without a leap', () => {
  const ways = P.wide(A).map((w) => ({ ...w, wide: true })), q = {}, last = {}; for (let i = -6; i < 6; i++) for (let j = -6; j < 6; j++) { const r = P.round(A, i, j); if (r) ways.push({ ...r, ring: true }); ways.push(...(P.lot(A, i, j)?.ways ?? [])); } assert.ok(ways.length > 80);
  const solid = lots.flatMap((l) => l.things.filter((o) => THINGS[o.what].h));
  for (const w0 of ways) {
    const w = tread(w0, (x, z) => FIELD.height(B.spot(A, x, z), 0)); assert.ok(w.len > 10); assert.ok(w.P.every((p, i) => !i || Math.hypot(p[0] - w.P[i - 1][0], p[1] - w.P[i - 1][1]) < 2.01));
    for (const dir of [1, -1]) for (let s = 0; s < 2 * w.len; s += 1.5) {
      along(w, s, dir, w.amp, q); const bi = Math.floor(q.x / BLOCK), bj = Math.floor(q.z / BLOCK);
      for (let i = bi - 1; i <= bi; i++) for (let j = bj - 1; j <= bj; j++) { const b = here.city.get(A, i, j); if (b) assert.ok(Math.abs(q.x - b.lx) > b.w / 2 || Math.abs(q.z - b.lz) > b.d / 2, `${w.id}: into a house at ${q.x}, ${q.z}: ${b.lx}, ${b.lz}, ${b.w}, ${b.d}, ${b.giant}`); }
      if (w.ring) { const e = Math.min(...[q.x, q.z].map((v) => { const k = ((v % BLOCK) + BLOCK) % BLOCK; return Math.min(k, BLOCK - k); })); assert.ok(e > 4.4, `${w.id}: ${e} m from the middle of the road`); }
      for (const o of solid) { const T = THINGS[o.what]; if (Math.abs(q.x - o.x) + Math.abs(q.z - o.z) > 15) continue; if (T.round) assert.ok(Math.hypot(q.x - o.x, q.z - o.z) > T.round, `${w.id ?? 'lot'}: into ${o.what}`); else if (o.what !== 'bench' && o.what !== 'bed') { const [hw, hd] = o.q % 2 ? [T.d / 2, T.w / 2] : [T.w / 2, T.d / 2]; assert.ok(Math.abs(q.x - o.x) > hw - 0.3 || Math.abs(q.z - o.z) > hd - 0.3, `${w.id ?? 'lot'}: into ${o.what}`); } }
      if (s > 0 && !w.closed) assert.ok(Math.hypot(q.x - last.x, q.z - last.z) < 1.5 + 2 * w.amp + 0.1); last.x = q.x; last.z = q.z;
    }
  }
});

test('shop fronts lie on the wall, above the pavement, and not into the floor above', () => {
  let n = 0; for (const b of here.city.list) { if (b.A !== A || !b.alive) continue; for (const f of P.shops(b)) { n++; const dx = Math.abs(f.x - b.lx), dz = Math.abs(f.z - b.lz); assert.ok(Math.abs((f.q % 2 ? dx - b.w / 2 : dz - b.d / 2)) < 1e-6); assert.ok((f.q % 2 ? dz + 2.5 - b.d / 2 : dx + 2.5 - b.w / 2) < 0.01, 'round the corner'); } } assert.ok(n > 20, `${n} shops`);
});

test('the movements of every people run in a circle, upright and with both ends alike', () => {
  for (const p of ['pip', 'murrak', 'person', 'ool', 'myco', 'ikkar']) for (const g of [3, 12]) {
    const sp = createSpecies(genome(spec, 20, p), { low: true, seed: 5 }), b = bakeFolk(sp, g); assert.ok(b.data.every(Number.isFinite), p); assert.ok(b.speed > 0.2 && b.speed < 6 && b.stride > 0.1, `${p}: ${b.speed} m/s`);
    for (const c of Object.values(b.clips)) { const row = (r) => b.data.subarray(4 * b.width * r, 4 * b.width * (r + 1)), a = row(c.row), e = row(c.row + c.n), d = row(c.row + 1), y = row(c.row + c.n - 1); let jump = 0, usual = 0; a.forEach((v, k) => { assert.equal(v, e[k]); jump = Math.max(jump, Math.abs(v - y[k])); usual = Math.max(usual, Math.abs(v - d[k])); }); assert.ok(jump < 6 * usual + 0.15 * sp.height, `${p}: a jerk of ${jump}`); } sp.dispose();
  }
});

test('two visitors who land in different places see the same people in the same places, and a change of frame moves nobody', async (t) => {
  await surfaceForTest(t); const { createBustle } = await import('../src/surface/bustle.js'); let now = 1.8e9; const make = (u) => { const w = cityAt(u), b = createBustle({ kin: spec, local: 'murrak', city: w.city, hf: w.hf, low: true, shadows: false, atmoU: atmosphereUniforms(), cloudU: {}, clock: () => now }); return { ...w, b }; };
  const a = make(B.spot(HOME, 90, 20)), c = make(B.spot(HOME, 60, 50)), me = (w) => { const [x, z] = w.city.map.put(w.city.map.boroughs.where(B.spot(HOME, 0, 0)).b, 75, 35); return { x, z, y: w.hf.H(x, z) }; }, look = (w, far) => { const p = me(w), eye = { ...p, y: p.y + 2 }; w.b.lay(p.x, p.z); w.b.update(1 / 30, { ...p, x: p.x + far }, eye, 1, 1); return new Map(w.b.shown.map((o) => [o.id, placeUnder(w.hf.frame, o.at.x, o.at.z).map((v) => v * R)])); };
  const one = look(a, 1000), two = look(c, 1000); assert.ok(one.size > 20, `${one.size} people`); let same = 0; for (const [id, p] of one) { const q = two.get(id); if (!q) continue; same++; assert.ok(Math.hypot(...p.map((v, k) => v - q[k])) < 0.3, id); } assert.ok(same > 0.8 * one.size);
  a.hf.frame = createFrame(globe, B.spot(HOME, 400, 0)); a.city.carry(0, 0); const three = look(a, 1000); let kept = 0; for (const [id, p] of one) if (three.has(id)) { kept++; assert.ok(Math.hypot(...p.map((v, k) => v - three.get(id)[k])) < 0.3); } assert.ok(kept > 0.8 * one.size);
  // whoever is shot is away for a while, and somebody in their way is walked round
  const o = c.b.shown.find((q) => !q.still), y = me(c); c.b.shot(o, (l) => l[0]); c.b.update(1 / 30, { ...y, x: y.x + 1000 }, y, 1, 1); assert.ok(!c.b.shown.includes(o)); now += 100; c.b.update(1 / 30, { ...y, x: y.x + 1000 }, y, 1, 1);
  const w = c.b.shown.filter((q) => !q.still && q.far < 30)[0], stop = { ...w.at }; let least = 9; for (let k = 0; k < 90; k++) { now += 1 / 30; c.b.update(1 / 30, stop, y, 1, 1); const d = Math.hypot(w.at.x - stop.x, w.at.z - stop.z); if (k > 20) least = Math.min(least, d); } assert.ok(least > 0.55, `${least} m`);
  // things are solid on foot
  for (const s of c.b.solidsHere.slice(0, 30)) { const p = { x: s.x + 0.1, y: s.low + 0.6, z: s.z + 0.1 }; c.b.keep(p); assert.ok(Math.hypot(p.x - s.x, p.z - s.z) > 0.3, s.what); } for (const k of [a, c]) { k.b.dispose(); k.city.dispose(); }
});

test('in the real surface: to the market on foot, a word with a seller, and everything gone with the world', async (t) => {
  const said = [], { surface: s } = await surfaceForTest(t, { hud: { say: (x) => said.push(x), setPanel() {} } }), S = s._debug.state, step = (n) => { for (let k = 0; k < n; k++) s.update(1 / 20); };
  s.enter(structuredClone(SPECS.city)); step(30); const b = S.world.bustle, m = s.nearby(5000).find((n) => n.what === 'market'); assert.ok(m, 'the market is on the list'); assert.match(m.name, /Market$/); assert.ok(b.crowds.length >= 2);
  const at = b.market; S.pos.set(at.x, at.y, at.z); step(40); const seller = b.shown.find((o) => o.sells); assert.ok(seller, 'sellers'); const [x, z] = [seller.at.x, seller.at.z]; let found = null; for (let k = 0; k < 16 && !found; k++) { const a = k / 16 * 6.283; S.pos.set(x + 2.6 * Math.cos(a), at.y, z + 2.6 * Math.sin(a)); S.pos.y = S.hf.H(S.pos.x, S.pos.z); step(1); found = b.near(S.pos)?.sells ? b.near(S.pos) : null; } assert.ok(found); step(1); assert.equal(s.can.use, 'Talk', 'a button for it on a phone'); const go = s.walkTo('seller'); assert.ok(go && go.distM < 12); const f = found.front, back = { x: 2 * found.at.x - f.x, z: 2 * found.at.z - f.z }, far = 2.2; S.pos.set(f.x + far * (f.x - back.x) / 5.4, 0, f.z + far * (f.z - back.z) / 5.4); S.pos.y = S.hf.H(S.pos.x, S.pos.z); step(1); assert.ok(s.walkTo('seller')); step(120); assert.ok(b.near(S.pos)?.sells, 'close enough to talk after walking there');
  said.length = 0; s.act('use'); assert.ok(said.some((l) => SELLS[found.sells].includes(l)), said.join('|'));
  let freed = 0; b.kit.group.traverse((o) => o.geometry?.addEventListener('dispose', () => freed++)); s.enter(structuredClone(SPECS.moon ?? SPECS.rocky)); assert.ok(!S.world?.bustle && freed > 3); s.exit?.();
});
