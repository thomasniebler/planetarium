// The ground of a whole planet (src/surface/frame.js, field.js, patch.js) and the ship that flies down to it (solar/pilot.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrame, invertRows, heightAbove, faceOf, onFace } from '../src/surface/frame.js';
import { createField, gridSpan, TILES } from '../src/surface/field.js';
import { createPatches } from '../src/surface/patch.js';
import * as THREE from 'three';
import { frameStep, nextFrame, carry, placeUnder, way, createCells } from '../src/surface/travel.js';
import { createBoulders } from '../src/surface/boulders.js';
import { building } from '../src/surface/city.js';
import { from, waitAt } from '../src/surface/descent-limits.js';

const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m ?? ''} ${a}, expected ${b} ± ${d}`);
const ball = (a, b = a, c = a) => [[a, 0, 0], [0, b, 0], [0, 0, c]];
const KINDS = ['rock', 'desert', 'ice', 'lava', 'ocean', 'terran', 'city'], living = (k) => k === 'terran' || k === 'ocean';

test('a frame: level, right-handed, there and back, on spheres, flattened giants and potatoes', () => {
  for (const globe of [ball(6.4e6), ball(7.1e7, 6.7e7, 7.1e7), ball(13000, 11000, 9000), [[0, 0, 1e6], [0, 1e6, 0], [-1e6, 0, 0]]]) {
    const f = createFrame(globe, unit([0.3, 0.5, -0.7])), at = f.fromFrame([120, 30, -80]), back = f.toFrame(at);
    [120, 30, -80].forEach((v, k) => near(back[k], v, 1e-6 * f.R / 1000 + 1e-6));
    near(f.X[0] * f.Y[0] + f.X[1] * f.Y[1] + f.X[2] * f.Y[2], 0, 1e-12);
    assert.equal(f.sag(0, 0), -0 + f.sag(0, 0)); near(f.sag(0, 0), 0, 1e-9);
    // a point on the bare globe is at height 0 and named by a vector of length 1
    const s = f.sag(0.1 * f.R, 0.05 * f.R); assert.ok(s < 0);
    near(Math.hypot(...f.place(0.1 * f.R, s, 0.05 * f.R)), 1, 1e-9);
    near(heightAbove(invertRows(globe), f.fromFrame([0.1 * f.R, s, 0.05 * f.R])), 0, 1e-6 * f.R);
  }
});

test('the ground is the same from every frame, and never a hole', () => {
  for (const kind of KINDS) {
    const R = 3e6, field = createField({ kind, living: living(kind), seed: 7, R }), u = unit([0.5, 0.4, 0.6]);
    const a = createFrame(ball(R), u), b = createFrame(ball(R), unit([0.501, 0.402, 0.6]), [0, 1, 0]);
    const p = a.fromFrame([900, a.sag(900, 400), 400]), q = b.toFrame(p);
    near(field.height(unit(b.place(...q))), field.height(unit(a.place(900, a.sag(900, 400), 400))), 1e-3, kind);
    for (let i = 0; i < 1500; i++) {
      const v = unit([Math.sin(i * 1.7), Math.cos(i * 2.3), Math.sin(i * 0.9 + 1)]), h = field.height(v, i % 3 ? 0 : 40), w = field.water(v);
      assert.ok(Number.isFinite(h) && (w === null || Number.isFinite(w)), `${kind} ${v}`);
      assert.ok(Math.abs(h) < 12000, `${kind}: ${h} m`);
    }
  }
});

test('no step where the faces of the cube meet', () => {
  for (const kind of KINDS) {
    const field = createField({ kind, living: living(kind), seed: 11, R: 2e6 });
    for (let i = 0; i < 40; i++) {
      const t = -0.9 + i * 0.045, h1 = field.height(unit([1, t, 1 - 1e-7])), h2 = field.height(unit([1 - 1e-7, t, 1]));   // 0.2 m apart
      near(h1, h2, 1.5, kind);
    }
  }
  assert.equal(faceOf([0, -1, 0.1]), 3); assert.deepEqual(onFace(0, [1, 0.5, 0]).map((x) => +x.toFixed(6) + 0), [0, 0.5]);
});

test('fine tiles of the map join without a seam and agree with the coarse map', () => {
  const R = 6.4e6, field = createField({ kind: 'terran', living: true, seed: 5, R }), flat = createField({ kind: 'terran', living: true, seed: 5, R });
  const relief = (x, y) => 900 + 500 * Math.sin(x * 9) * Math.cos(y * 7);
  const grid = (key, n) => { const g = gridSpan(key, n), height = new Float32Array(n * n), ground = new Uint8Array(5 * n * n); for (let i = 0; i < n * n; i++) height[i] = relief(g.x0 + ((i % n) + 0.5) / n * g.w, g.y0 + (Math.floor(i / n) + 0.5) / n * g.w); return { ...g, height, ground }; };
  for (const f of [field, flat]) for (let k = 0; k < 6; k++) f.add(String(k), grid(String(k), 262));
  field.add(`0/4/4`, grid('0/4/4', 134)); field.add('0/5/4', grid('0/5/4', 134));
  const edge = 2 * 5 / TILES - 1, at = (x, y) => unit([1, y, -x]);
  near(field.height(at(edge - 1e-9, 0.1), 0), field.height(at(edge + 1e-9, 0.1), 0), 0.5, 'seam');
  near(field.height(at(0.17, 0.12), 0), flat.height(at(0.17, 0.12), 0), 40, 'coarse and fine');
});

test('measured ground nearby leaves no holes around it', () => {
  const R = 6371000, field = createField({ kind: 'terran', living: true, seed: 4100, R }), n = 64, c = unit([1, 0.1, 0.1]);
  for (const key of ['0', '0/4/4', '0/3/4']) { const g = gridSpan(key, n); field.add(key, { ...g, height: new Float32Array(n * n).fill(300), ground: new Uint8Array(5 * n * n) }); }
  field.setLocal({ water: 170, height: () => 250, weight: (u) => Math.max(0, Math.min(1, 1.5 - Math.hypot(u[0] - c[0], u[1] - c[1], u[2] - c[2]) * R / 20000)) });
  for (let i = -40; i < 40; i++) for (let j = -40; j < 40; j++) assert.ok(Number.isFinite(field.height(unit([c[0], c[1] + i * 1e-4, c[2] + j * 1e-4]))));
});

test('pieces: the edge of a grid is the next coarser grid, and what one walks on is what one sees', () => {
  const R = 1.7e6, field = createField({ kind: 'rock', living: false, seed: 2, R }), f = createFrame(ball(R), unit([1, 0.2, 0.3])), P = createPatches(field, f, [0.5, 0.6, 0.6]);
  const m = 8, n = 2 * m + 1, fine = P.build(2, 4, -6, m, false), coarse = P.build(3, 2, -3, m, false);
  for (const v of fine.place) assert.ok(Number.isFinite(v));
  // each point of the fine grid that is also one of the coarse grid: its "coarse" height is that one's
  const world = (d, k, i0, j0, a, b) => ({ x: (i0 + a - m) * 2 ** k, z: (j0 + b - m) * 2 ** k, y: d.place[3 * (b * n + a) + 1], c: d.coarse[4 * (b * n + a) + 3] });
  const seen = new Map(); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const w = world(coarse, 3, 2, -3, a, b); seen.set(`${w.x},${w.z}`, w.y); }
  let shared = 0; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const w = world(fine, 2, 4, -6, a, b), y = seen.get(`${w.x},${w.z}`); if (y === undefined) continue; shared++; near(w.c, y, 1e-3); }
  assert.ok(shared > 60, String(shared));
});

test('ground is made ready before the ship has to wait for it, also over small moons', () => {
  for (const R of [6000, 11000, 1.7e6, 6.4e6, 7e7]) assert.ok(from(R, 1000) > 2 * waitAt(R) && from(R, 1000) > 2000);
});

// ---- going round the planet (src/surface/travel.js) ----
const plain = (R, kind = 'desert') => { const field = createField({ kind, living: false, seed: 11, R }), v = { R, field, frame: createFrame(ball(R), unit([0.2, 0.4, 0.9])) }; v.H = (x, z) => field.height(unit(v.frame.place(x, v.frame.sag(x, z), z))); v.waterAt = () => -1e9; return v; };

test('from frame to frame: things stay on the ground, x and z count on, and start again before they get too large', () => {
  for (const R of [11000, 1.7e6, 6.4e6]) {
    const hf = plain(R), globe = ball(R), step = frameStep(R); let f = hf.frame, x = 0, wraps = 0;
    for (let k = 0; k < 40; k++) {
      x = f.x0 + step; const z = f.z0 + 5, g = nextFrame(globe, f, x, z), m = carry(f, g), y = f.sag(x + 30, z - 20), p = [x + 30, y + 2, z - 20], q = m.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3]);
      const a = f.fromFrame(p), b = g.fromFrame(q); a.forEach((v, i) => near(b[i], v, 1e-6 * R + 1e-6));
      const jump = Math.round((q[0] - p[0]) / 64012) * 64012; if (jump) wraps++;
      near(q[0] - jump, p[0], 0.3, `R ${R}`); near(q[2], p[2], 0.3, `R ${R}`); near(q[1], g.sag(q[0], q[2]) + 2, 0.02, `R ${R}`);
      assert.ok(Math.abs(g.x0) <= 32100, `x0 ${g.x0}`); f = g;
    }
    if (step * 40 > 40000) assert.ok(wraps > 0);
  }
});

test('once round a small moon and back at the start', () => {
  const R = 11000, globe = ball(R), start = createFrame(globe, unit([0.2, 0.4, 0.9])); let f = start, gone = 0; const step = frameStep(R);
  while (gone < 2 * Math.PI * R - step / 2) { f = nextFrame(globe, f, f.x0 + step, f.z0); gone += step; }
  const t = way(f, f.u0, start.u0); assert.ok(t.m < 1.5 * step, `${t.m} m from the start`);
  const half = way(start, start.u0, start.u0.map((v) => -v)); near(half.m, Math.PI * R, 1);
  const east = way(start, start.u0, placeUnder(start, 500, 0)); near(east.m, 500, 1); near(east.x, 1, 1e-3);
});

test('squares on the ground: the same spots with the same dice from wherever one comes, also at a corner of the cube', () => {
  const R = 1.2e5;
  for (const u of [unit([0.2, 0.4, 0.9]), unit([1, 1, 0.999]), unit([1, 0.02, 0.998])]) {
    const a = plain(R), b = plain(R); a.frame = createFrame(ball(R), u); b.frame = nextFrame(ball(R), createFrame(ball(R), u, [0, 1, 0.3]), 300, -200);
    const ca = createCells(a, 80), cb = createCells(b, 80), o = b.frame.toFrame(a.frame.fromFrame([0, 0, 0])), la = ca.near(0, 0, 400), lb = new Map(cb.near(o[0], o[2], 460).map((c) => [c.id, c]));
    assert.ok(la.length > 60 && la.length < 160, `${la.length}`);
    for (const c of la) {
      const d = lb.get(c.id); assert.ok(d, c.id); assert.equal(ca.dice(c, 3), cb.dice(d, 3)); const s = ca.spot(c, 0.3, 0.7), t = cb.spot(d, 0.3, 0.7); assert.equal(!s, !t); if (!s) continue;
      const q = b.frame.toFrame(a.frame.fromFrame([s[0], a.frame.sag(s[0], s[1]), s[1]])); near(q[0], t[0], 0.05); near(q[2], t[1], 0.05);
    }
  }
});

test('boulders: they stay where they are when one goes away and comes back; what was blown up stays gone', () => {
  const hf = plain(3e6), geos = [new THREE.BoxGeometry(), new THREE.BoxGeometry()], b = createBoulders({ geos, mat: new THREE.MeshBasicMaterial(), hf, kind: 'rock', low: true });
  const all = () => b.list.map((r) => `${r.id} ${r.x.toFixed(2)} ${r.z.toFixed(2)}`).sort();
  b.update(0, 0); const first = all(), shot = b.list[0]; assert.ok(first.length > 10); b.kill(shot);
  b.update(3000, 0); assert.ok(b.list.length > 10); b.update(0, 0); assert.deepEqual(all(), first.filter((r) => !r.startsWith(`${shot.id} `)));
});

test('a city: the same block is the same building, giants take four blocks, the plaza stays free', () => {
  let n = 0, giants = 0;
  for (let i = -30; i < 30; i++) for (let j = -30; j < 30; j++) {
    const b = building(i, j, 77, 0.8); assert.deepEqual(b, building(i, j, 77, 0.8)); if (!b) continue; n++; giants += b.giant;
    assert.ok(b.h > 5 && b.h < 2400 && Math.hypot(b.x, b.z) - Math.hypot(b.w, b.d) / 2 > 30, JSON.stringify(b));
  }
  assert.ok(n > 1500 && giants > 20, `${n} ${giants}`);
});
