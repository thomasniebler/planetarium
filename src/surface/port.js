// The spaceport of a city world as one sees it: the building with its rooms, the ships on its apron, everybody who waits in
// there, and in every other borough the same building as an empty shell. Where the walls are says port-plan.js.
// The light of the lamps is worked out once, corner by corner, when the model is made: no lamp costs anything later on, and
// it is as coloured on a phone as anywhere. Two shades (uA, uB) belong to the borough, the rest is the same everywhere.
import * as THREE from 'three';
import { patchMaterial, rng, GLSL_NOISE } from './noise.js';
import { WALLS, THINGS, PARKED, GUESTS, SPOTS, SITE, HALF, DEEP, TOP, UP, CEIL, RAMP, TALL, roomAt, slope } from './port-plan.js';
import { portName, delay, lightYears, WORDS } from './port-words.js';
import { genome, createSpecies } from './creature-plans.js';
import { sculptLater, Pose, skinned } from './creatures.js';
import { skinMaterial } from './creature-skin.js';
import { Body } from './creature-motion.js';

const PI = Math.PI, C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const WHITE = C(0xe9e6df), STEEL = C(0x9aa2ab), DARK = C(0x23272e), WOOD = C(0x7a4a26), CREAM = C(0xd9cdb8), SOFT = C(0xb9c4cf);
const CANDY = [0xff5a4e, 0xffb02e, 0x2ec4a6, 0x3f8cff, 0xb05cff, 0xff6fb5].map(C);
// what the shader does with a surface: see SKIN
const PLAIN = 0, CHIPS = 1, PAVED = 2, PLANKS = 3, STARS = 4, PANELS = 5, CHECKS = 6, METAL = 7, GRADE = 8;
// how high the roof is over a place, m
export const roofAt = (x, z) => TOP + 0.35 + 2.3 * Math.max(0, Math.sin(PI * (x + 13) / 42)) + 1.1 * Math.max(0, z / 17) ** 2;

// ---- building with little pieces ---------------------------------------------------------------------------------------
export function builder() {
  const P = [], N = [], K = [], M = [];      // position, normal, colour, (share of uA, share of uB, kind)
  const self = {
    P, N, K, M,
    tri(a, b, c, n, col, kind = 0, acc = 0) { for (const [k, p] of [a, b, c].entries()) { P.push(...p); N.push(...(n.length === 3 && Array.isArray(n[0]) ? n[k] : n)); K.push(...col); M.push(acc > 0 ? acc : 0, acc < 0 ? -acc : 0, kind); } },
    quad(a, b, c, d, n, col, kind, acc) { self.tri(a, b, c, n, col, kind, acc); self.tri(a, c, d, n, col, kind, acc); },
    // one side of a box, cut into pieces of at most `cell` metres, so that lamplight can fall off across it
    face(o, u, v, n, col, kind, acc, cell) {
      const lu = Math.hypot(...u), lv = Math.hypot(...v), nu = Math.max(1, Math.ceil(lu / cell - 1e-6)), nv = Math.max(1, Math.ceil(lv / cell - 1e-6)), at = (i, j) => o.map((x, k) => x + u[k] * i / nu + v[k] * j / nv);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) self.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), n, col, kind, acc);
    },
    box(x0, x1, y0, y1, z0, z1, col, { kind = 0, acc = 0, cell = 1.6, skip = '' } = {}) {
      const X = x1 - x0, Y = y1 - y0, Z = z1 - z0, f = (s, ...a) => { if (!skip.includes(s)) self.face(...a, col, kind, acc, cell); };
      f('t', [x0, y1, z1], [X, 0, 0], [0, 0, -Z], [0, 1, 0]); f('b', [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0]);
      f('f', [x0, y0, z1], [X, 0, 0], [0, Y, 0], [0, 0, 1]); f('k', [x1, y0, z0], [-X, 0, 0], [0, Y, 0], [0, 0, -1]);
      f('r', [x1, y0, z1], [0, 0, -Z], [0, Y, 0], [1, 0, 0]); f('l', [x0, y0, z0], [0, 0, Z], [0, Y, 0], [-1, 0, 0]);
    },
    // any of three's shapes, moved there
    geo(g, col, { kind = 0, acc = 0, at = [0, 0, 0], turn = null, scale = 1 } = {}) {
      if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn))); if (scale !== 1) g.scale(scale, scale, scale); g.translate(...at); const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position.array, n = q.attributes.normal.array;
      for (let i = 0; i < p.length; i += 3) { P.push(p[i], p[i + 1], p[i + 2]); N.push(n[i], n[i + 1], n[i + 2]); K.push(...col); M.push(acc > 0 ? acc : 0, acc < 0 ? -acc : 0, kind); } if (q !== g) q.dispose(); g.dispose();
    },
    lathe(pts, at, col, o = {}) { self.geo(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), o.seg ?? 32), col, { ...o, at }); },
    rod(a, b, r, col, o = {}) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(o.r1 ?? r, r, d.length(), o.seg ?? 10, 1, o.open ?? false); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); A.add(B).multiplyScalar(0.5); self.geo(g, col, { ...o, at: A.toArray() }); },
    // light: f(position, normal) → [r, g, b, how much of the sky reaches it]
    make(light = null) {
      const g = new THREE.BufferGeometry(); for (const [name, a] of [['position', P], ['normal', N], ['color', K], ['aMix', M]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
      if (light) { const L = new Float32Array(P.length / 3 * 4); for (let i = 0; i < P.length / 3; i++) L.set(light([P[3 * i], P[3 * i + 1], P[3 * i + 2]], [N[3 * i], N[3 * i + 1], N[3 * i + 2]]), 4 * i); g.setAttribute('aLit', new THREE.BufferAttribute(L, 4)); }
      g.computeBoundingSphere(); return g;
    },
  };
  return self;
}

// ---- the lamps ------------------------------------------------------------------------------------------------------------
// [x, y, z, colour, strength]; each lights its own room (the hall and its gallery are one)
const warm = [1, 0.83, 0.62], cool = [0.78, 0.9, 1], pink = [1, 0.32, 0.62], teal = [0.2, 0.95, 0.85], amber = [1, 0.6, 0.2], violet = [0.62, 0.38, 1];
const LAMPS = {
  hall: [...[-6, 0, 6].flatMap((x) => [-9, -3, 4, 10].map((z) => [x, 9.6, z, warm, 17])), [4.8, 4.5, -10, cool, 7], [-3, 4.5, -10, cool, 7], [2, 2, -4.8, teal, 1.6], [9.5, 3, 4, violet, 3], [-9.5, 3, 7, pink, 3]],
  passports: [...[13, 17, 21].flatMap((x) => [-9, -3, 3, 9].map((z) => [x, 4.7, z, cool, 6.5])), [12.1, 2.4, 0, teal, 2.4]],
  bar: [...[-21, -17, -13].map((x) => [x, 2.5, -2.2, amber, 2.6]), ...[-21, -17, -13].map((x) => [x, 2.6, -5.1, pink, 3]), [-20.6, 3, 3.6, amber, 3.4], [-14.6, 3, 5, violet, 3.4], [-20.2, 3, 9.2, teal, 3.4], [-12, 4.4, 10, pink, 2.4], [-23, 4.4, 0, violet, 2.6]],
  gallery: [...[13, 17, 21].flatMap((x) => [-9, -2, 5, 11].map((z) => [x, 9.6, z, warm, 13]))],
  out: [[0, 9, 15.6, warm, 12], [-14, 5.6, 15, pink, 5], [17, 9, 15.6, teal, 7], [18.5, 4.6, -14.4, warm, 6], ...PARKED.map((p) => [p.x, 9, p.z, cool, 16])],
};
const BASE = { hall: 0.13, passports: 0.16, bar: 0.05, gallery: 0.13, out: 0 };
function lamplight(p, n) {
  const q = p.map((v, k) => v + n[k] * 0.25), room = roomAt(...q)?.id ?? (q[1] > TOP && q[1] < roofAt(q[0], q[2]) && Math.abs(q[2]) < DEEP && q[0] > -10 && q[0] < HALF ? (q[0] < 10 ? 'hall' : 'gallery') : 'out'), sets = room === 'gallery' && q[0] < 10 || room === 'hall' ? ['hall', ...(q[0] > 6 ? ['gallery'] : [])] : room === 'gallery' ? ['gallery', ...(q[0] < 14 ? ['hall'] : [])] : [room], out = [BASE[room], BASE[room], BASE[room], room === 'out' ? 1 : room === 'hall' ? 0.45 : room === 'gallery' ? 0.5 : 0.22];
  // (under the gallery the lamps on the roof do not shine)
  const below = room === 'hall' && q[2] < -7 && q[1] < CEIL;
  if (n[1] < -0.5 && p[1] > TOP && room !== 'out') { out[0] += 0.26; out[1] += 0.21; out[2] += 0.16; }      // (what the floor throws back up at the roof)
  for (const s of sets) for (const [x, y, z, c, k] of LAMPS[s]) { if (below && y > UP) continue; const dx = x - p[0], dy = y - p[1], dz = z - p[2], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1, f = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d) * k / (d2 + 1.2) + 0.012 * k / (d2 + 4); for (let j = 0; j < 3; j++) out[j] += c[j] * f; }
  return out;
}

// ---- the building ---------------------------------------------------------------------------------------------------------
function build(low) {
  const s = builder(), glow = builder(), glass = builder(), cell = low ? 2.4 : 1.2, b = (o, col, more = {}) => s.box(o.x0, o.x1, o.y0, o.y1, o.z0, o.z1, col, { cell, ...more });
  const lamp = (x0, x1, y0, y1, z0, z1, col, acc = 0) => glow.box(x0, x1, y0, y1, z0, z1, col, { acc, cell: 9 }), ONE = [1, 1, 1];
  // floors
  s.box(-10, 10, -0.05, 0, -DEEP, DEEP, WHITE, { kind: CHIPS, cell, skip: 'bfkrl' }); s.box(10, HALF, -0.05, 0, -DEEP, DEEP, SOFT, { kind: CHIPS, cell, skip: 'bfkrl' }); s.box(-HALF, -10, -0.05, 0, -6, DEEP, C(0x2a1830), { kind: CHECKS, cell, skip: 'bfkrl' });
  { // the paved ground, with a bevelled rim
    const e = 0.6, { x, z0, z1 } = SITE, i = [-x + e, x - e, z0 + e, z1 - e], y = -0.125, c = C(0x8f9296);
    s.box(i[0], i[1], -0.05, 0, DEEP, i[3], c, { kind: PAVED, cell: 3, skip: 'bfkrl' }); s.box(i[0], i[1], -0.05, 0, i[2], -DEEP, c, { kind: PAVED, cell: 3, skip: 'bfkrl' }); for (const k of [-1, 1]) s.box(k < 0 ? i[0] : HALF, k < 0 ? -HALF : i[1], -0.05, 0, -DEEP, DEEP, c, { kind: PAVED, cell: 3, skip: 'bfkrl' });
    const O = [[-x, y, z1], [x, y, z1], [x, y, z0], [-x, y, z0]], I = [[i[0], 0, i[3]], [i[1], 0, i[3]], [i[1], 0, i[2]], [i[0], 0, i[2]]]; for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; s.quad(O[k], O[m], I[m], I[k], [0, 1, 0], c, PAVED, 0); }
  }
  // walls; the glass goes up to the roof, with bars every 2.5 m
  for (const o of WALLS) {
    if (o.what === 'wall') { b(o, CREAM, { kind: PANELS }); continue; }
    if (o.what === 'parapet') continue;      // (drawn in one piece, below)
    if (o.what === 'railing') { for (let x = o.x0; x <= o.x1 + 0.01; x += 1.7) s.rod([x, CEIL + 0.3, -6.94], [x, UP + 1.05, -6.94], 0.03, STEEL, { kind: METAL }); s.rod([o.x0, UP + 1.05, -6.94], [o.x1, UP + 1.05, -6.94], 0.045, STEEL, { kind: METAL }); glass.box(o.x0, o.x1, UP + 0.1, UP + 0.95, -6.95, -6.93, ONE, { cell: 99 }); continue; }
    if (o.what === 'block') { s.box(-HALF, -10, 0, UP, -DEEP, -6, CREAM, { kind: PANELS, cell, skip: 'b' }); continue; }
    const X = o.x1 - o.x0 > o.z1 - o.z0, lo = X ? o.x0 : o.z0, hi = X ? o.x1 : o.z1, at = X ? (o.z0 + o.z1) / 2 : (o.x0 + o.x1) / 2, n = Math.max(1, Math.round((hi - lo) / 2.5)), up = o.y1 >= TOP;
    const point = (t, y) => (X ? [t, y, at] : [at, y, t]), head = (t) => (up ? roofAt(...(X ? [t, at] : [at, t])) + 0.02 : o.y1), nn = X ? [0, 0, 1] : [1, 0, 0];
    for (let k = 0; k < n; k++) { const p = lo + (hi - lo) * k / n, q = lo + (hi - lo) * (k + 1) / n; glass.quad(point(p, o.y0), point(q, o.y0), point(q, head(q)), point(p, head(p)), nn, ONE, 0, 0); }
    for (let k = 0; k <= n; k++) { const t = lo + (hi - lo) * k / n, w = 0.07; const m = Math.min(hi - w, Math.max(lo + w, t)); s.box(...(X ? [m - w, m + w] : [at - 0.11, at + 0.11]), o.y0, head(m), ...(X ? [at - 0.11, at + 0.11] : [m - w, m + w]), WHITE, { cell: 3, kind: METAL, skip: 'tb' }); }
    for (const y of [o.y0 + 0.08, ...(up && o.y0 < UP ? [UP] : []), ...(up ? [8.2] : [o.y1 - 0.1])]) if (y < o.y1 && y >= o.y0) s.box(...(X ? [lo, hi] : [at - 0.08, at + 0.08]), y - 0.07, y + 0.07, ...(X ? [at - 0.08, at + 0.08] : [lo, hi]), WHITE, { cell: 3, kind: METAL });
  }
  // the upper floor, the ramp and the bar's roof
  s.box(-10, 10, CEIL, UP, -DEEP, -7, WHITE, { kind: STARS, cell, skip: 'bfkrl' }); s.box(10, HALF, CEIL, UP, -DEEP, DEEP, WHITE, { kind: STARS, cell, skip: 'bfkrl' }); s.box(-10, 10, CEIL, UP, -DEEP, -7, WHITE, { cell, skip: 'tbkrl' }); s.box(10, HALF, CEIL, UP, -DEEP, DEEP, WHITE, { cell, skip: 'tbr' }); lamp(-7, 10, CEIL + 0.1, CEIL + 0.16, -7, -6.985, ONE, 1); s.box(-10, 10, CEIL - 0.02, CEIL, -DEEP, -7, WHITE, { cell, skip: 'tfkrl' }); s.box(10, HALF, CEIL - 0.02, CEIL, -DEEP, DEEP, WHITE, { cell, skip: 'tfkrl' });
  { const l = Math.hypot(13, UP), n = [0, 13 / l, UP / l]; s.face([RAMP.x0, 0.01, 6], [RAMP.x1 - RAMP.x0, 0, 0], [0, UP, -13], n, CREAM, STARS, 0, cell); for (let k = 0; k < 13; k++) { const y = slope(5.5 - k) + 0.25; lamp(RAMP.x1 - 0.04, RAMP.x1 - 0.005, y, y + 0.06, 5.1 - k, 5.9 - k, ONE, 1); } }
  { // the parapet beside it, with a rail of light on top
    const { x1, z0, z1 } = RAMP, X = x1 + 0.15, n = 13, l = Math.hypot(13, UP), up = [0, 13 / l, UP / l]; for (let k = 0; k < n; k++) { const a = z0 - k, c = a - 1, A = slope(a) + 1, D = slope(c) + 1; s.quad([X, 0, a], [X, 0, c], [X, D, c], [X, A, a], [1, 0, 0], WHITE, 0, 0.85); s.quad([x1, slope(c), c], [x1, slope(a), a], [x1, A, a], [x1, D, c], [-1, 0, 0], WHITE, 0, 0.85); s.quad([x1, A, a], [X, A, a], [X, D, c], [x1, D, c], up, WHITE, 0, 0); }
    s.quad([x1, 0, z0], [X, 0, z0], [X, 1, z0], [x1, 1, z0], [0, 0, 1], WHITE, 0, 0.85); s.rod([x1 + 0.075, 1.1, z0], [x1 + 0.075, UP + 1.1, z1], 0.045, STEEL, { kind: METAL });
  }
  s.box(-25, -9.9, UP - 0.32, UP + 0.12, -6, DEEP + 1.6, WHITE, { cell: 3, skip: 'b' }); s.box(-25, -9.9, UP - 0.34, UP - 0.32, -6, DEEP + 1.6, C(0x33203c), { cell, skip: 'tfkrl' }); lamp(-25.03, -9.9, UP - 0.16, UP - 0.04, DEEP + 1.6, DEEP + 1.66, ONE, -1); lamp(-25.06, -25, UP - 0.16, UP - 0.04, -6, DEEP + 1.66, ONE, -1);
  { // the roof: one swinging sheet, coloured underneath
    const X0 = -11.6, X1 = 26.4, Z0 = -15, Z1 = 17, nx = low ? 19 : 38, nz = low ? 8 : 16, at = (i, j, up) => { const x = X0 + (X1 - X0) * i / nx, z = Z0 + (Z1 - Z0) * j / nz; return [x, roofAt(x, z) + up, z]; };
    const nor = (p, k) => { const e = 0.1, a = (roofAt(p[0] + e, p[2]) - roofAt(p[0] - e, p[2])) / (2 * e), c = (roofAt(p[0], p[2] + e) - roofAt(p[0], p[2] - e)) / (2 * e), l = Math.hypot(a, 1, c); return [-a / l * k, k / l, -c / l * k]; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const t = [at(i, j, 0.42), at(i, j + 1, 0.42), at(i + 1, j + 1, 0.42), at(i + 1, j, 0.42)], u = [at(i, j, 0), at(i + 1, j, 0), at(i + 1, j + 1, 0), at(i, j + 1, 0)]; for (const [q, k, c, kind, acc] of [[t, 1, WHITE, METAL, 0], [u, -1, WHITE, GRADE, 0]]) { s.tri(q[0], q[1], q[2], [nor(q[0], k), nor(q[1], k), nor(q[2], k)], c, kind, acc); s.tri(q[0], q[2], q[3], [nor(q[0], k), nor(q[2], k), nor(q[3], k)], c, kind, acc); } }
    for (let i = 0; i < nx; i++) for (const [j, n] of [[0, -1], [nz, 1]]) { const q = [at(i, j, 0), at(i + 1, j, 0), at(i + 1, j, 0.42), at(i, j, 0.42)]; if (n < 0) q.reverse(); glow.quad(...q, [0, 0, n], ONE, 0, n > 0 ? 1 : -1); }
    for (let j = 0; j < nz; j++) for (const [i, n] of [[0, -1], [nx, 1]]) { const q = [at(i, j, 0), at(i, j, 0.42), at(i, j + 1, 0.42), at(i, j + 1, 0)]; if (n > 0) q.reverse(); s.quad(...q, [n, 0, 0], WHITE, METAL, 0); }
    // rows of light under it
    for (const x of [-6, 0, 6, 13, 17, 21]) for (const z of [-9, -3, 4, 10]) { const y = roofAt(x, z) - 0.12; lamp(x - 0.12, x + 0.12, y - 0.05, y, z - 1.5, z + 1.5, [1, 0.9, 0.75]); }
    // columns that branch
    for (const [x, z] of [[-9.6, 12.4], [9.7, 12.4], [9.7, -6.6], [23.4, 12.4]]) { s.rod([x, 0, z], [x, 6.6, z], 0.2, WHITE, { r1: 0.15, seg: 16, acc: 0.9 }); for (const [dx, dz] of [[1.8, 1.2], [-1.8, 1.2], [1.8, -1.6], [-1.8, -1.6]]) s.rod([x, 6.5, z], [x + dx, roofAt(x + dx, z + dz) + 0.05, z + dz], 0.13, WHITE, { r1: 0.06, seg: 10, acc: 0.9 }); }
  }
  // lamps of the rooms below
  for (const x of [13, 17, 21]) for (const z of [-9, -3, 3, 9]) lamp(x - 1, x + 1, CEIL - 0.06, CEIL - 0.02, z - 0.15, z + 0.15, [0.8, 0.92, 1]); for (const x of [-3, 4.8]) lamp(x - 1.2, x + 1.2, CEIL - 0.06, CEIL - 0.02, -10.15, -9.85, [0.8, 0.92, 1]);
  // the tower: a stem, a glass cab, a hat, rings of light
  const T = [-17, 0, -9.5]; s.lathe([[2.5, UP], [2.1, 8], [1.55, 14], [1.35, 22], [1.5, 27], [2.4, 29.6], [4.7, 31], [4.9, 31.4], [4.6, 31.6]], T, WHITE, { kind: METAL }); s.lathe([[4.4, 34.4], [5.6, 34.7], [5.5, 35.1], [3, 35.9], [0.5, 36.4], [0.12, 37], [0.05, TALL], [0.001, TALL]], T, WHITE, { kind: METAL }); s.lathe([[0.001, 34.35], [4.4, 34.4]].reverse(), T, DARK); s.lathe([[4.6, 31.62], [0.001, 31.6]], T, DARK);
  { const g = new THREE.LatheGeometry([new THREE.Vector2(4.5, 31.6), new THREE.Vector2(5.05, 34.4)], 32); glass.geo(g, ONE, { at: T }); for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * PI, c = Math.cos(a), n = Math.sin(a); s.rod([T[0] + 4.5 * c, 31.6, T[2] + 4.5 * n], [T[0] + 5.05 * c, 34.4, T[2] + 5.05 * n], 0.05, WHITE, { seg: 6 }); } }
  s.rod([T[0], 31.6, T[2]], [T[0], 34.4, T[2]], 0.6, DARK, { seg: 12 }); for (const [y, r, acc] of [[31.2, 4.93, 1], [35, 5.57, -1], [14, 1.6, 1], [18, 1.5, -1], [22, 1.4, 1], [26, 1.5, -1]]) glow.geo(new THREE.TorusGeometry(r, y > 30 ? 0.09 : 0.07, 6, 40), ONE, { turn: [PI / 2, 0, 0], at: [T[0], y, T[2]], acc }); glow.geo(new THREE.SphereGeometry(0.22, 12, 8), [1, 0.12, 0.08], { at: [T[0], TALL, T[2]] }); glow.geo(new THREE.CylinderGeometry(1.5, 1.7, 0.7, 24, 1, true), [1, 0.75, 0.45], { at: [T[0], 32.3, T[2]] });
  inside(s, glow, glass, lamp, low); apron(s, glow, glass);
  return { solid: s.make(lamplight), glow: glow.make(), glass: glass.make(), corners: s.P.length / 3 };
}

function inside(s, glow, glass, lamp, low) {
  const seg = low ? 14 : 28, ONE = [1, 1, 1], rnd = rng(77); let n = 0;
  for (const o of THINGS) {
    const k = n++; const mx = (o.x0 + o.x1) / 2, mz = (o.z0 + o.z1) / 2;
    if (o.what === 'desk') { s.box(o.x0, o.x1, 0, 1.05, o.z0, o.z1, WHITE, { acc: 0.9, cell: 0.8 }); s.box(o.x0 - 0.1, o.x1 + 0.1, 1.05, 1.12, o.z0 - 0.1, o.z1 + 0.1, DARK, { kind: METAL }); for (const x of [1.2, 2, 2.8]) { s.box(x - 0.3, x + 0.3, 1.12, 1.5, -3.98, -3.92, DARK); lamp(x - 0.27, x + 0.27, 1.16, 1.47, -3.92, -3.91, [0.35, 0.9, 1]); } lamp(o.x0, o.x1, 0.06, 0.12, o.z1, o.z1 + 0.02, ONE, -1); }
    else if (o.what === 'belt') { s.box(o.x0, o.x1, 0, 0.42, o.z0, o.z1, STEEL, { kind: METAL, cell: 1 }); s.box(o.x0 + 1.15, o.x1 - 1.15, 0.42, 0.62, o.z0 + 1.1, o.z1 - 1.1, WHITE, { acc: -0.9, cell: 1 }); s.box(o.x0 + 0.08, o.x1 - 0.08, 0.42, 0.46, o.z0 + 0.08, o.z1 - 0.08, DARK, { cell: 1 }); lamp(o.x0, o.x1, 0.3, 0.35, o.z1, o.z1 + 0.015, [1, 0.75, 0.2]); }
    else if (o.what === 'bench') { for (let i = 0; i < 4; i++) { const x = o.x0 + 0.38 + i * 0.75; s.geo(new THREE.SphereGeometry(0.36, seg, 10, 0, 2 * PI, PI * 0.5, PI * 0.5).scale(1, 0.62, 0.95), CANDY[(k + i) % 6], { at: [x, 0.48, mz] }); s.geo(new THREE.CylinderGeometry(0.35, 0.35, 0.05, seg), CANDY[(k + i) % 6], { at: [x, 0.47, mz] }); } s.rod([o.x0 + 0.1, 0.24, mz], [o.x1 - 0.1, 0.24, mz], 0.05, STEEL, { kind: METAL }); for (const x of [o.x0 + 0.75, o.x1 - 0.75]) s.rod([x, 0, mz], [x, 0.26, mz], 0.05, STEEL, { kind: METAL }); }
    else if (o.what === 'tree') {
      s.lathe([[1.0, 0], [1.15, 0.5], [1.08, 0.56], [0.95, 0.5], [0.001, 0.46]], [o.x, 0, o.z], WHITE, { acc: k % 2 ? 0.9 : -0.9, seg }); let p = [o.x, 0.4, o.z]; const lean = k % 2 ? 0.16 : -0.2;
      for (let i = 0; i < 7; i++) { const q = [p[0] + lean * (0.3 + 0.12 * i), p[1] + 0.55, p[2] + 0.06 * Math.sin(i)]; s.rod(p, q, 0.13 - 0.01 * i, C(0x6d5138), { r1: 0.12 - 0.01 * i, seg: 9 }); p = q; }
      for (let i = 0; i < (low ? 9 : 15); i++) { const a = i * 2.4, up = 0.9 - 0.09 * (i % 9), L = 1.7 + 0.4 * rnd(); let q = p, w = 0; for (let j = 1; j <= 6; j++) { const t = j / 6, r = L * t, e = [p[0] + Math.cos(a) * r, p[1] + up * Math.sin(t * 2.2) * 0.8 - 0.75 * t * t, p[2] + Math.sin(a) * r], v = 0.24 * Math.sin(PI * Math.min(0.97, t)) + 0.02, sx = -Math.sin(a), sz = Math.cos(a), A = [q[0] - sx * w, q[1] - 0.05, q[2] - sz * w], B = [q[0] + sx * w, q[1] - 0.05, q[2] + sz * w], c = [e[0] - sx * v, e[1] - 0.05, e[2] - sz * v], D = [e[0] + sx * v, e[1] - 0.05, e[2] + sz * v], col = i % 3 ? C(0x2f8f4e) : C(0x7fbf3a); s.quad(A, c, e, q, [0, 1, 0], col, 0, 0); s.quad(q, e, D, B, [0, 1, 0], col, 0, 0); s.quad(q, e, c, A, [0, -1, 0], col, 0, 0); s.quad(B, D, e, q, [0, -1, 0], col, 0, 0); q = e; w = v; } }
    } else if (o.what === 'counter') { s.box(o.x0, o.x1, 0, 1.06, o.z0, o.z1, WHITE, { kind: PANELS, cell: 0.8, acc: -0.7 }); s.box(o.x0 - 0.08, o.x1, 1.06, 1.13, o.z0 - 0.1, o.z1 + 0.12, DARK, { kind: METAL }); glass.box(o.x0 + 0.2, 16.6, 1.13, 2.1, 0.0, 0.03, ONE, { cell: 99 }); glass.box(19.4, o.x1 - 0.1, 1.13, 2.1, 0, 0.03, ONE, { cell: 99 }); s.box(16.9, 17.3, 1.13, 1.2, -0.3, 0.1, C(0xb3202a), {}); s.rod([17.1, 1.2, -0.1], [17.1, 1.42, -0.1], 0.03, WOOD); s.geo(new THREE.SphereGeometry(0.055, 10, 8), WOOD, { at: [17.1, 1.46, -0.1] }); s.box(18.6, 19.1, 1.13, 1.27, -0.4, -0.02, C(0xf2eddf), {}); }
    else if (o.what === 'rail') { for (const x of [13.65, 16.1, 18.55, 20.95]) { s.rod([x, 0, mz], [x, 1, mz], 0.035, STEEL, { kind: METAL }); s.geo(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 16), STEEL, { at: [x, 0.02, mz], kind: METAL }); } s.box(13.65, 20.95, 0.8, 0.92, mz - 0.01, mz + 0.01, C(0xd3264a), {}); }
    else if (o.what === 'vending') { s.box(o.x0, o.x1, 0, 2.1, o.z0, o.z1, CANDY[4], { cell: 0.7 }); lamp(o.x1, o.x1 + 0.01, 0.95, 1.95, o.z0 + 0.15, o.z1 - 0.65, [0.75, 0.95, 1]); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) s.box(o.x1 + 0.012, o.x1 + 0.09, 1 + 0.32 * i, 1.17 + 0.32 * i, o.z0 + 0.24 + 0.27 * j, o.z0 + 0.4 + 0.27 * j, CANDY[(i + j) % 6], {}); s.box(o.x1, o.x1 + 0.03, 0.4, 0.65, o.z0 + 0.3, o.z1 - 0.7, DARK, {}); lamp(o.x1, o.x1 + 0.012, 1.3, 1.5, o.z1 - 0.5, o.z1 - 0.2, [1, 0.25, 0.2]); }
    else if (o.what === 'gate') { s.box(o.x0, o.x1, 0, 2.45, o.z0, o.z1, WHITE, { cell: 0.8, kind: METAL }); lamp(k % 2 ? o.x1 : o.x0 - 0.01, k % 2 ? o.x1 + 0.01 : o.x0, 0.2, 2.3, mz - 0.06, mz + 0.06, [0.2, 1, 0.6]); lamp(mx - 0.06, mx + 0.06, 0.2, 2.3, o.z1, o.z1 + 0.01, [0.2, 1, 0.6]); if (o.x0 < 11) s.box(o.x0, 13.85, 2.45, 2.75, o.z0, o.z1, WHITE, { cell: 0.8, kind: METAL }); }
    else if (o.what === 'bar') { s.box(o.x0, o.x1, 0.12, 1.02, o.z0, o.z1 - 0.12, WOOD, { kind: PLANKS, cell: 0.7 }); s.box(o.x0 - 0.12, o.x1 + 0.12, 1.02, 1.12, o.z0 - 0.08, o.z1 + 0.14, C(0x3a1c10), { kind: PLANKS, cell: 0.7 }); s.rod([o.x0, 0.24, o.z1 + 0.06], [o.x1, 0.24, o.z1 + 0.06], 0.035, C(0xc9962f), { kind: METAL }); lamp(o.x0, o.x1, 0.94, 0.98, o.z1 - 0.12, o.z1 - 0.1, ONE, -1);
      for (let i = 0; i < 6; i++) { const x = o.x0 + 1.2 + i * 1.62, c = CANDY[i]; glass.lathe([[0.03, 0.02], [0.012, 0.1], [0.08, 0.24]], [x, 1.12, -2.75], ONE, { seg: 12 }); glow.lathe([[0.001, 0.11], [0.022, 0.115], [0.062, 0.2], [0.001, 0.2]], [x, 1.12, -2.75], c, { seg: 12 }); } }
    else if (o.what === 'shelf') { s.box(o.x0, o.x1, 0, 3.2, -5.98, -5.84, C(0x1d1024), { cell: 0.8 }); for (const y of [0.95, 1.5, 2.05, 2.6]) { s.box(o.x0, o.x1, y - 0.04, y, -5.84, o.z1, WOOD, { kind: PLANKS }); lamp(o.x0, o.x1, y - 0.055, y - 0.04, -5.82, -5.78, ONE, y > 1.6 ? 1 : -1); if (y > 2.5) continue; for (let x = o.x0 + 0.25; x < o.x1 - 0.15; x += 0.24 + 0.16 * rnd()) { const h = 0.22 + 0.18 * rnd(), r = 0.045 + 0.04 * rnd(), c = CANDY[Math.floor(rnd() * 6)]; (rnd() < 0.3 ? glow : s).lathe([[0.001, 0], [r, 0.005], [r, h * 0.6], [r * 0.35, h * 0.78], [r * 0.32, h], [0.001, h]], [x, y, -5.66], c, { seg: low ? 7 : 12, kind: METAL }); } } }
    else if (o.what === 'table') { s.lathe([[0.001, 0], [0.34, 0], [0.32, 0.04], [0.05, 0.08], [0.045, 1.0], [0.3, 1.03]], [o.x, 0, o.z], STEEL, { kind: METAL, seg }); s.lathe([[0.001, 1.08], [0.53, 1.08], [0.56, 1.05], [0.53, 1.02], [0.001, 1.02]].reverse(), [o.x, 0, o.z], WHITE, { acc: 0.6, seg }); glow.geo(new THREE.TorusGeometry(0.565, 0.012, 6, seg), ONE, { turn: [PI / 2, 0, 0], at: [o.x, 1.05, o.z], acc: k % 2 ? 1 : -1 }); const c = CANDY[k % 6]; glow.geo(new THREE.SphereGeometry(0.075, 14, 10), c, { at: [o.x, 1.16, o.z] }); glow.geo(new THREE.CylinderGeometry(0.17, 0.05, 0.1, 18), [1, 0.7, 0.4], { at: [o.x, 2.95, o.z] }); s.rod([o.x, 3.0, o.z], [o.x, CEIL, o.z], 0.012, DARK, { seg: 5 }); s.lathe([[0.21, 2.9], [0.09, 3.12], [0.001, 3.14]], [o.x, 0, o.z], c, { seg }); }
    else if (o.what === 'stool') { s.lathe([[0.001, 0], [0.24, 0], [0.22, 0.03], [0.035, 0.06], [0.03, 0.62], [0.12, 0.66]], [o.x, 0, o.z], STEEL, { kind: METAL, seg }); s.lathe([[0.12, 0.65], [0.21, 0.67], [0.23, 0.72], [0.19, 0.77], [0.001, 0.775]], [o.x, 0, o.z], CANDY[k % 6], { seg }); }
    else if (o.what === 'telescope') { const y = UP; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; s.rod([o.x + 0.36 * Math.cos(a), y, o.z + 0.36 * Math.sin(a)], [o.x, y + 1.15, o.z], 0.03, WOOD); } s.rod([o.x, y + 1.22, o.z + 0.75], [o.x, y + 1.95, o.z - 0.85], 0.075, C(0xc9962f), { r1: 0.12, seg: 20, kind: METAL }); s.rod([o.x, y + 1.17, o.z + 0.86], [o.x, y + 1.23, o.z + 0.73], 0.045, DARK, { seg: 14 }); s.rod([o.x, y + 1.93, o.z - 0.81], [o.x, y + 1.99, o.z - 0.94], 0.14, C(0xc9962f), { seg: 20, kind: METAL }); s.geo(new THREE.SphereGeometry(0.1, 14, 10), STEEL, { at: [o.x, y + 1.2, o.z + 0.02], kind: METAL }); }
    else if (o.what === 'sofa') { const long = o.x1 - o.x0 > o.z1 - o.z0, c = CANDY[(k * 2) % 6], y = UP, soft = (x0, x1, y0, y1, z0, z1) => s.box(x0, x1, y0, y1, z0, z1, c, { cell: 0.6 }); soft(o.x0, o.x1, y + 0.1, y + 0.34, o.z0, o.z1); if (long) { soft(o.x0, o.x1, y + 0.34, y + 0.82, o.z1 - 0.24, o.z1); for (let i = 0; i < 3; i++) soft(o.x0 + 0.06 + i * 1.3, o.x0 + 1.32 + i * 1.3, y + 0.34, y + 0.46, o.z0 + 0.03, o.z1 - 0.27); } else { soft(o.x1 - 0.24, o.x1, y + 0.34, y + 0.82, o.z0, o.z1); for (let i = 0; i < 3; i++) soft(o.x0 + 0.03, o.x1 - 0.27, y + 0.34, y + 0.46, o.z0 + 0.06 + i * 1.3, o.z0 + 1.32 + i * 1.3); } }
    else if (o.what === 'plinth') { const c = [[0.15, 0.5, 0.95], [0.95, 0.55, 0.2], [0.35, 0.8, 0.45]][k % 3]; s.lathe([[0.001, UP + 1].reverse().reverse(), [0.4, UP + 1], [0.36, UP + 0.94], [0.34, UP + 0.08], [0.45, UP]].reverse(), [o.x, 0, o.z], WHITE, { seg }); s.geo(new THREE.SphereGeometry(0.3, low ? 20 : 40, 20), c, { at: [o.x, UP + 1.48, o.z], kind: STARS }); glow.geo(new THREE.TorusGeometry(0.4, 0.012, 6, 40), ONE, { turn: [1.2, 0.3, 0], at: [o.x, UP + 1.48, o.z], acc: k % 2 ? 1 : -1 }); }
    else if (o.what === 'post') { s.lathe([[0.13, 0], [0.13, 0.86], [0.1, 0.93], [0.001, 0.95]], [o.x, 0, o.z], WHITE, { seg: 16, acc: 0.9 }); glow.geo(new THREE.CylinderGeometry(0.134, 0.134, 0.07, 16, 1, true), ONE, { at: [o.x, 0.72, o.z], acc: -1 }); }
  }
}

function apron(s, glow, glass) {
  const ONE = [1, 1, 1], ring = (x, z, r0, r1, col, acc = 0) => { const g = new THREE.RingGeometry(r0, r1, 64); g.rotateX(-PI / 2); glow.geo(g, col, { at: [x, 0.012, z], acc }); };
  for (const p of PARKED) {
    ring(p.x, p.z, p.r + 0.3, p.r + 0.45, ONE, p.kind === 'rocket' ? -1 : 1); for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI; glow.geo(new THREE.SphereGeometry(0.09, 8, 6), [1, 0.72, 0.3], { at: [p.x + (p.r + 0.9) * Math.cos(a), 0.04, p.z + (p.r + 0.9) * Math.sin(a)] }); }
    const at = [p.x, 0, p.z];
    if (p.kind === 'saucer') {
      s.lathe([[0.001, 1.35], [1.6, 1.35], [2.6, 1.6], [5.3, 2.35], [5.75, 2.55]], at, WHITE, { kind: METAL, seg: 64 }); s.lathe([[5.75, 2.55], [5.4, 2.8], [3.4, 3.35], [2.1, 3.6], [1.95, 3.75]], at, CANDY[2], { seg: 64, kind: METAL }); glass.lathe([[1.95, 3.7], [1.85, 4.3], [1.4, 4.95], [0.7, 5.3], [0.001, 5.4]], at, ONE, { seg: 40 });
      s.lathe([[0.55, 3.62], [0.5, 4.15], [0.001, 4.2]], at, CANDY[0], { seg: 24 }); s.geo(new THREE.SphereGeometry(0.3, 18, 12), CANDY[2], { at: [p.x, 4.5, p.z] }); glow.geo(new THREE.TorusGeometry(5.68, 0.07, 6, 72), [0.3, 1, 0.85], { turn: [PI / 2, 0, 0], at: [p.x, 2.56, p.z] });
      for (let k = 0; k < 16; k++) { const a = k / 16 * 2 * PI; glow.geo(new THREE.SphereGeometry(0.15, 10, 8), CANDY[k % 6], { at: [p.x + 4.5 * Math.cos(a), 3.09, p.z + 4.5 * Math.sin(a)] }); } for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.4, c = Math.cos(a), n = Math.sin(a); s.rod([p.x + 2.2 * c, 1.6, p.z + 2.2 * n], [p.x + 3 * c, 0.1, p.z + 3 * n], 0.09, STEEL, { kind: METAL }); s.geo(new THREE.CylinderGeometry(0.4, 0.5, 0.1, 20), STEEL, { at: [p.x + 3 * c, 0.05, p.z + 3 * n], kind: METAL }); } glow.geo(new THREE.CylinderGeometry(1.3, 1.3, 0.05, 32), [0.4, 0.9, 1], { at: [p.x, 1.34, p.z] });
    } else if (p.kind === 'rocket') {
      const prof = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [Math.max(0.001, 1.75 * Math.sin(PI * (0.17 + 0.83 * t)) ** 0.8), 1.7 + 11.5 * t]; }), cut = (a, b, c) => s.lathe(prof.slice(a, b + 1), at, c, { seg: 48, kind: METAL });
      cut(0, 5, CANDY[0]); cut(5, 9, WHITE); cut(9, 13, CANDY[0]); cut(13, 18, WHITE); cut(18, 24, CANDY[0]); s.lathe([[0.001, 1.5], [0.7, 1.2], [0.55, 1.75]], at, DARK, { kind: METAL }); s.rod([p.x, 13.1, p.z], [p.x, 14.4, p.z], 0.05, STEEL, { r1: 0.015, kind: METAL }); for (const y of [6.6, 9]) { s.geo(new THREE.TorusGeometry(0.4, 0.08, 10, 28), C(0xc9962f), { at: [p.x, y, p.z + (y < 7 ? 1.72 : 1.53)], turn: [y < 7 ? 0 : -0.16, 0, 0], kind: METAL }); glow.geo(new THREE.CircleGeometry(0.36, 24), [1, 0.8, 0.45], { at: [p.x, y, p.z + (y < 7 ? 1.74 : 1.56)], turn: [y < 7 ? 0 : -0.16, 0, 0] }); }
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + PI / 2, c = Math.cos(a), n = Math.sin(a), f = (r, y, w) => [p.x + c * r - n * w, y, p.z + n * r + c * w], edge = [[1.35, 5.4], [2.3, 3.6], [2.95, 0.1], [2.65, 0.05], [2.1, 1.5], [1.1, 2.4]]; for (const w of [-1, 1]) { const q = edge.map(([r, y]) => f(r, y, w * 0.09)), nn = [-n * w, 0, c * w]; for (let j = 1; j < 5; j++) if (w > 0) s.tri(q[0], q[j + 1], q[j], nn, CANDY[1], 0, 0); else s.tri(q[0], q[j], q[j + 1], nn, CANDY[1], 0, 0); } for (let j = 0; j < 6; j++) { const A = edge[j], B = edge[(j + 1) % 6], dr = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dr, dy), nn = [c * -dy / l, dr / l, n * -dy / l]; s.quad(f(...A, -0.09), f(...B, -0.09), f(...B, 0.09), f(...A, 0.09), nn, CANDY[1], 0, 0); s.quad(f(...A, 0.09), f(...B, 0.09), f(...B, -0.09), f(...A, -0.09), nn.map((v) => -v), CANDY[1], 0, 0); } }
    } else {      // a hauler: a snub cabin, two rows of drums, four engines
      const y = 2.5; s.geo(new THREE.CapsuleGeometry(1.25, 1.6, 10, 28), CANDY[1], { turn: [PI / 2, 0, 0], at: [p.x, y, p.z + 3.4], kind: METAL }); glass.geo(new THREE.SphereGeometry(1.29, 28, 14, 0, PI, PI * 0.22, PI * 0.3), ONE, { at: [p.x, y, p.z + 4.2] }); s.geo(new THREE.SphereGeometry(1.262, 28, 14, 0, PI, PI * 0.22, PI * 0.3), DARK, { at: [p.x, y, p.z + 4.2] }); s.rod([p.x, y, p.z + 2], [p.x, y, p.z - 4.4], 0.42, STEEL, { kind: METAL, seg: 20 });
      for (let k = 0; k < 3; k++) for (const e of [-1, 1]) { const z = p.z + 1.2 - k * 2.15, x = p.x + e * 1.55; s.geo(new THREE.CylinderGeometry(1, 1, 1.85, 28), CANDY[(2 * k + (e + 1) / 2 + 2) % 6], { turn: [PI / 2, 0, 0], at: [x, y, z] }); for (const q of [-0.6, 0.6]) s.geo(new THREE.TorusGeometry(1.01, 0.05, 6, 32), STEEL, { at: [x, y, z + q], kind: METAL }); s.rod([p.x, y, z], [x, y, z], 0.12, STEEL, { kind: METAL }); }
      for (const [ex, ey] of [[-0.8, 0.7], [0.8, 0.7], [-0.8, -0.7], [0.8, -0.7]]) { s.geo(new THREE.CylinderGeometry(0.34, 0.6, 1.1, 24, 1, true), STEEL, { turn: [PI / 2, 0, 0], at: [p.x + ex, y + ey, p.z - 4.9], kind: METAL }); s.geo(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 20), DARK, { turn: [PI / 2, 0, 0], at: [p.x + ex, y + ey, p.z - 4.3], kind: METAL }); glow.geo(new THREE.CircleGeometry(0.5, 20), [0.35, 0.65, 1], { turn: [0, PI, 0], at: [p.x + ex, y + ey, p.z - 5.3] }); }
      for (const z of [3.1, -3.6]) for (const e of [-1, 1]) { s.rod([p.x + e * 0.4, y - 0.4, p.z + z], [p.x + e * 1.9, 0.1, p.z + z], 0.1, STEEL, { kind: METAL }); s.geo(new THREE.CylinderGeometry(0.35, 0.42, 0.1, 18), STEEL, { at: [p.x + e * 1.9, 0.05, p.z + z], kind: METAL }); }
    }
  }
}
// the same building from afar: its masses, closed
function shell() {
  const s = builder(), glow = builder(), o = { cell: 99 }, pane = C(0x2b3b4a);
  s.box(-SITE.x, SITE.x, -0.4, 0, SITE.z0, SITE.z1, C(0x8f9296), { ...o, skip: 'b' }); s.box(-HALF, -10, 0, UP, -6, DEEP, pane, { ...o, skip: 'bt' }); s.box(-HALF, -10, 0, UP, -DEEP, -6, CREAM, { ...o, skip: 'b' }); s.box(-25, -9.9, UP - 0.3, UP + 0.12, -6, DEEP + 1.6, WHITE, o); s.box(-10, HALF, UP, TOP + 1, -DEEP, DEEP, pane, { ...o, skip: 'tb' }); s.box(-10, 10, 0, UP, -DEEP, DEEP, pane, { ...o, skip: 'tb' }); s.box(10, HALF, 0, UP, -DEEP, DEEP, CREAM, { ...o, skip: 'tb' });
  for (let i = 0; i < 12; i++) { const x0 = -11.6 + i * 38 / 12, x1 = x0 + 38 / 12, q = [[x0, roofAt(x0, 17), 17], [x1, roofAt(x1, 17), 17], [x1, roofAt(x1, -15), -15], [x0, roofAt(x0, -15), -15]], n = [-(q[1][1] - q[0][1]) / 3.17, 1, 0], l = Math.hypot(...n), N = n.map((v) => v / l); s.quad(...q.map((p) => [p[0], p[1] + 0.4, p[2]]), N, WHITE, 0, 0); s.quad(...[...q].reverse(), N.map((v) => -v), WHITE, 0, 1); glow.quad(q[0], q[1], [x1, q[1][1] + 0.42, 17], [x0, q[0][1] + 0.42, 17], [0, 0, 1], [1, 1, 1], 0, 1); }
  const T = [-17, 0, -9.5]; s.lathe([[2.5, UP], [1.55, 14], [1.35, 22], [2.4, 29.6], [4.9, 31.4], [5.05, 34.4], [5.5, 35], [0.5, 36.4], [0.05, TALL]], T, WHITE, { seg: 14 }); glow.lathe([[4.95, 31.9], [5.1, 34.2]], T, [1, 0.75, 0.45], { seg: 14 }); glow.box(-23.5, -10.5, 0.4, 4.4, DEEP + 0.02, DEEP + 0.05, [0.55, 0.2, 0.4], o); glow.box(-9.5, 9.5, 0.4, 9.6, DEEP + 0.02, DEEP + 0.05, [0.5, 0.4, 0.28], o);
  return { solid: s.make(() => [0, 0, 0, 1]), glow: glow.make() };
}

// ---- surfaces ---------------------------------------------------------------------------------------------------------------
const SKIN = /* glsl */`
  vec3 q = vAt; int kind = int(vMix.z + 0.5); float own = clamp(vMix.x + vMix.y, 0.0, 1.0), px = max(length(fwidth(q)), 1e-4), near = 1.0 - smoothstep(0.03, 0.14, px); portR = 0.55; portM = 0.0;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (vMix.x > vMix.y ? uA : uB) * 1.1, own);
  vec2 f = abs(vNo.y) > 0.5 ? q.xz : abs(vNo.x) > 0.5 ? q.zy : q.xy;
  if (kind == 1) {        // terrazzo, in slabs
    vec3 c = diffuseColor.rgb; for (int k = 0; k < 2; k++) { vec2 g = f * (k == 0 ? 9.0 : 21.0), i = floor(g); float h = sh21(i + 7.0 * float(k)); vec2 o = 0.25 + 0.5 * vec2(sh21(i + 3.1), sh21(i + 8.7)); float d = length((fract(g) - o) * vec2(1.0, 0.7 + 0.6 * h)); float m = step(0.45, h) * (1.0 - smoothstep(0.2, 0.2 + px * 14.0, d)) * near;
      vec3 t = h < 0.6 ? uA : h < 0.72 ? uB : h < 0.86 ? vec3(0.95, 0.7, 0.25) : vec3(0.12, 0.14, 0.18); c = mix(c, t, 0.75 * m); }
    vec2 e = abs(fract(f / 2.0) - 0.5) * 2.0; c *= 1.0 - 0.35 * smoothstep(0.012, 0.006, 1.0 - max(e.x, e.y)) * near; diffuseColor.rgb = c * 0.72; portR = 0.16;
  } else if (kind == 2) { // concrete slabs of the apron
    vec2 e = abs(fract(f / 3.0) - 0.5) * 3.0; float j = 1.0 - smoothstep(1.47, 1.485, max(e.x, e.y)); diffuseColor.rgb *= (0.62 + 0.25 * svn(f * 0.7) + 0.16 * svn(f * 9.0) * near) * mix(0.55, 1.0, j) * (0.92 + 0.12 * sh21(floor(f / 3.0 + 0.5))); portR = 0.85;
  } else if (kind == 3) { float r = floor(f.y * 9.0), g = svn(vec2(f.x * 3.0 + r * 9.1, f.y * 60.0)); diffuseColor.rgb *= (0.65 + 0.6 * g) * (0.8 + 0.4 * sh21(vec2(r, 3.0))); portR = 0.32;
  } else if (kind == 4) { // a carpet with a sky on it
    vec2 g = f * 1.6, i = floor(g), o = 0.2 + 0.6 * vec2(sh21(i), sh21(i + 5.0)); float h = sh21(i + 11.0), d = length(fract(g) - o), a = atan(fract(g).y - o.y, fract(g).x - o.x), w = 0.035 + 0.07 * h * (0.55 + 0.45 * cos(a * 5.0)); vec3 night = mix(vec3(0.05, 0.05, 0.16), uB * 0.35, svn(f * 0.3)) * (0.85 + 0.3 * sh21(floor(f * 90.0)) * near);
    diffuseColor.rgb = vNo.y > 0.5 && length(vNo.xz) < 0.5 ? mix(night, h < 0.4 ? uA : h < 0.7 ? vec3(1.0, 0.8, 0.35) : vec3(0.9), step(0.6, h * 1.3) * (1.0 - smoothstep(w, w + px, d)) * min(1.0, 0.05 / px)) : diffuseColor.rgb * (0.55 + 0.75 * smoothstep(0.35, 0.65, sfbm(q.xy * 5.0 + q.z * 3.0))); portR = 0.92;
  } else if (kind == 5) { // panels, with a band of the borough's colours
    vec2 e = abs(fract(f / vec2(2.0, 1.3)) - 0.5) * vec2(2.0, 1.3); float j = min(1.0 - e.x, 0.65 - e.y); diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.006, 0.012 + px, j)) * (0.93 + 0.1 * sh21(floor(f / vec2(2.0, 1.3) + 0.5)));
    float wave = 2.05 + 0.32 * sin(f.x * 0.42); float s = (f.y - wave) / 0.14; if (own < 0.1 && s > 0.0 && s < 3.0) diffuseColor.rgb = s < 1.0 ? uA : s < 2.0 ? vec3(0.95, 0.62, 0.16) : uB; portR = 0.42;
  } else if (kind == 6) { vec2 e = floor(f / 0.8); float c = mod(e.x + e.y, 2.0); diffuseColor.rgb = mix(vec3(0.035, 0.025, 0.05), mix(uB, vec3(0.5), 0.2) * 0.55, c); portR = 0.1;
  } else if (kind == 7) { portR = 0.3; portM = 0.25;
  } else if (kind == 8) { // the underside of the roof: the borough's two colours in broad ribs
    float t = clamp((q.x + 11.6) / 38.0, 0.0, 1.0), r = abs(fract(q.x / 1.25) - 0.5) * 2.0; diffuseColor.rgb = mix(mix(uA, vec3(1.0, 0.62, 0.25), smoothstep(0.1, 0.5, t)), uB, smoothstep(0.45, 0.95, t)) * mix(0.55, 1.0, smoothstep(0.06, 0.16, r)); portR = 0.6; }`;
const FAR = (far) => (far ? 'attribute vec3 iA, iB; flat varying vec3 uA, uB;' : ''), VARS = 'varying vec3 vMix;';
function materials(low, u) {
  const uniforms = { ...u }, solid = (far) => {
    const m = low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1 });
    patchMaterial(m, `port${far ? '-far' : ''}${low ? '-low' : ''}`, { uniforms, vertexPars: `${FAR(far)} attribute vec3 aMix; attribute vec4 aLit; ${VARS} varying vec3 vAt, vNo; varying vec4 vLamp;`, vertexBegin: `vAt = position; vNo = normal; vMix = aMix; vLamp = aLit; ${far ? 'uA = iA; uB = iB;' : ''}`,
      fragPars: `${GLSL_NOISE} ${far ? 'flat varying vec3 uA, uB;' : 'uniform vec3 uA, uB;'} uniform float uLamp; ${VARS} varying vec3 vAt, vNo; varying vec4 vLamp; float portR, portM;`, fragColor: SKIN, fragEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * vLamp.rgb * uLamp;' });
    const first = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { first(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = portR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = portM;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vLamp.a; reflectedLight.indirectSpecular *= mix(vLamp.a, 1.0, 0.25);'); };
    return m;
  }, glow = (far) => patchMaterial(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), `port-glow${far ? '-far' : ''}`, { uniforms, vertexPars: `${FAR(far)} attribute vec3 aMix; ${VARS}`, vertexBegin: `vMix = aMix; ${far ? 'uA = iA; uB = iB;' : ''}`, fragPars: `${far ? 'flat varying vec3 uA, uB;' : 'uniform vec3 uA, uB;'} uniform float uGlow; ${VARS}`, fragColor: 'diffuseColor.rgb = mix(diffuseColor.rgb, vMix.x > vMix.y ? uA : uB, clamp(vMix.x + vMix.y, 0.0, 1.0)) * uGlow;' });
  const pane = low ? new THREE.MeshLambertMaterial({ color: 0x9fc4d6, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: 0xa8cede, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
  return { solid: solid(false), glow: glow(false), glass: pane, farSolid: solid(true), farGlow: glow(true), all() { return [this.solid, this.glow, this.glass, this.farSolid, this.farGlow]; } };
}
// a borough's two colours: far apart on the wheel, never muddy
export function shades(b) { const h = (b.seed * 0.61803) % 1; return [new THREE.Color().setHSL(h, 0.82, 0.55), new THREE.Color().setHSL((h + 0.36 + 0.2 * b.wide) % 1, 0.78, 0.56)]; }

// ---- what is written ---------------------------------------------------------------------------------------------------------
const FONT = 'system-ui, "Segoe UI", Helvetica, Arial, sans-serif';
function picture(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { g: c.getContext('2d'), t, w, h }; }
function fit(g, s, x, y, wide, size, weight = 700) { g.font = `${weight} ${size}px ${FONT}`; const w = g.measureText(s).width; if (w > wide) g.font = `${weight} ${Math.floor(size * wide / w)}px ${FONT}`; g.fillText(s, x, y); }
const ink = (c) => `#${c.getHexString()}`;
function drawBoard(p, name, flights, turn) {
  const { g, w, h, t } = p; g.fillStyle = '#070b12'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#ffd23f'; fit(g, 'DEPARTURES', 40, 52, 520, 56, 800); g.fillStyle = '#8fb4d8'; g.textAlign = 'right'; fit(g, name.toUpperCase(), w - 40, 52, 700, 40, 600);
  const row = (h - 96) / 8; for (let k = 0; k < 8; k++) {
    const f = flights[k], y = 96 + row * (k + 0.5); g.fillStyle = k % 2 ? '#0d1520' : '#111c2b'; g.fillRect(20, y - row / 2 + 3, w - 40, row - 6); if (!f) continue; const late = (k + turn) % 5;
    g.textAlign = 'left'; g.fillStyle = '#7fe3ff'; fit(g, `X${101 + k * 37}`, 44, y, 130, 40, 600); g.fillStyle = '#fff'; fit(g, f.name, 200, y, 620, 46); g.fillStyle = '#b9c8d8'; fit(g, `${lightYears(f.ly)} ly`, 850, y, 240, 38, 500);
    const [s, c] = late === 0 ? ['BOARDING, PROBABLY', '#5dff9b'] : [delay(f.ly), '#ff9d5c']; g.textAlign = 'right'; g.fillStyle = c; fit(g, s, w - 44, y, 540, 40, 700);
  }
  t.needsUpdate = true;
}
function drawSign(p, name) { const { g, w, h, t } = p; g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; const k = g.createLinearGradient(0, 0, w, 0); k.addColorStop(0, '#ffffff'); k.addColorStop(0.5, '#fff1c4'); k.addColorStop(1, '#ffffff'); g.shadowColor = 'rgba(10, 14, 30, 0.95)'; g.shadowBlur = 26; g.fillStyle = k; for (let i = 0; i < 3; i++) fit(g, name.toUpperCase(), w / 2, h * 0.4, w - 60, 150, 900); g.shadowBlur = 8; g.fillStyle = '#ffffff'; fit(g, 'SPACEPORT · EVERY GALAXY, MOST DAYS', w / 2, h * 0.83, w - 200, 42, 600); g.shadowBlur = 0; t.needsUpdate = true; }
// posters and the bar's menu, on one sheet of 4 x 2
const POSTERS = [['VISIT JUPITER', 'No solid ground. No solid plans.', '#ff9a3c', '#5b1d0c'], ['MARS', 'Now with 100 % more robots', '#e8512f', '#fff1de'], ['PLUTO', 'We still think of you.', '#2b3a67', '#f7e7ce'], ['LIQUIDS', 'over 100 ml, incl. oceans, must be declared', '#ffe14d', '#20201e'], ['BLACK HOLES', 'Outbound only.', '#0a0a0d', '#ffb15c'], ['TOILETS', '♂ ♀ ☿ ⚷ ⚸ ☄ and other', '#14b8a6', '#04211d'], ['STAFF ONLY', 'or very confident', '#d9dde2', '#22262b']];
function drawPosters(p) {
  const { g, w, h, t } = p, W = w / 4, H = h / 2; g.textBaseline = 'middle';
  POSTERS.forEach(([big, small, back, fore], i) => {
    const x = i % 4 * W, y = Math.floor(i / 4) * H; g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.fillStyle = back; g.fillRect(x, y, W, H); g.fillStyle = fore; g.globalAlpha = 0.9; g.beginPath();
    if (i === 0 || i === 1 || i === 2) { g.arc(x + W * 0.5, y + H * 0.36, W * (i === 2 ? 0.2 : 0.3), 0, 7); g.fill(); g.globalAlpha = 0.35; g.fillStyle = back; for (let k = -3; k < 4; k++) if (i === 0) g.fillRect(x, y + H * (0.36 + k * 0.055), W, H * 0.02); if (i === 1) for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + W * (0.36 + 0.055 * k), y + H * (0.3 + 0.03 * (k * 3 % 5)), W * 0.03, 0, 7); g.fill(); } }
    else if (i === 4) { g.lineWidth = 16; g.strokeStyle = fore; g.arc(x + W / 2, y + H * 0.36, W * 0.24, 0, 7); g.stroke(); g.beginPath(); g.ellipse(x + W / 2, y + H * 0.36, W * 0.42, W * 0.07, -0.15, 0, 7); g.lineWidth = 9; g.stroke(); }
    else { g.textAlign = 'center'; g.fillStyle = fore; fit(g, ['', '', '', '≈', '', '⚥', '✋'][i], x + W / 2, y + H * 0.36, W, 230, 700); }
    g.globalAlpha = 1; g.fillStyle = fore; g.textAlign = 'center'; fit(g, big, x + W / 2, y + H * 0.72, W - 50, 74, 900); fit(g, small, x + W / 2, y + H * 0.86, W - 50, 32, 500); g.restore();
  });
  { const x = 3 * W, y = H; g.fillStyle = '#160b1f'; g.fillRect(x, y, W, H); g.fillStyle = '#ff7ad9'; g.textAlign = 'center'; fit(g, 'THE LAST ORDER', x + W / 2, y + 48, W - 40, 50, 900); WORDS.drinks.forEach(([n], k) => { g.textAlign = 'left'; g.fillStyle = k % 2 ? '#7fe3ff' : '#ffe08a'; fit(g, n, x + 28, y + 118 + k * 56, W - 130, 32, 600); g.textAlign = 'right'; fit(g, ['∞', '1 star', '−200°', '5 bn t', '0 or 1', 'free'][k], x + W - 26, y + 118 + k * 56, 90, 28, 500); }); }
  t.needsUpdate = true;
}
// where the posters hang: [tile, x, y, z, turn about y, width]
const HUNG = [[0, 23.8, 2.5, 8, -PI / 2, 1.9], [1, 23.8, 2.5, 5.2, -PI / 2, 1.9], [2, 23.8, 2.5, 2.4, -PI / 2, 1.9], [3, 13.2, 2.6, 12.8, PI, 1.7], [4, 9.82, 2.6, 4, -PI / 2, 1.9], [5, -3.2, 2.5, -12.82, 0, 1.6], [6, -5.6, 2.5, -12.82, 0, 1.6], [7, -10.18, 2.5, 4.4, -PI / 2, 1.9]];

// host: { low, shadows, hf, spec, atmoU, cloudU, g, flights(): [{ name, ly }], exposure(): the camera's }; at(b): the port of a borough in the frame (city.port)
export function createPort({ low, shadows, spec, hf, atmoU, cloudU, flights }) {
  const group = new THREE.Group(), here = new THREE.Group(), u = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uLamp: { value: 1 }, uGlow: { value: 1 } }, mats = materials(low, u), made = build(low), gone = [made.solid, made.glow, made.glass, ...mats.all()];
  const mesh = (g, m, cast) => { const o = new THREE.Mesh(g, m); o.castShadow = shadows && cast; o.receiveShadow = shadows && cast; o.matrixAutoUpdate = true; here.add(o); return o; };
  mesh(made.solid, mats.solid, true); mesh(made.glow, mats.glow, false); mesh(made.glass, mats.glass, false).renderOrder = 2; group.add(here); here.visible = false;
  // the writing
  const big = low ? 1024 : 2048, board = picture(1664, 640), sign = picture(big, big / 8), post = picture(low ? 1024 : 2048, low ? 512 : 1024), lit = (t, more = {}) => { const m = new THREE.MeshBasicMaterial({ map: t, ...more }); gone.push(m, t); return m; }, plane = (w, h) => { const g = new THREE.PlaneGeometry(w, h); gone.push(g); return g; };
  if (low) { sign.g.scale(0.5, 0.5); post.g.scale(0.5, 0.5); sign.w = 2048; sign.h = 256; post.w = 2048; post.h = 1024; }
  const boardM = lit(board.t), signM = lit(sign.t, { transparent: true, depthWrite: false }), postM = lit(post.t); const put = (g, m, x, y, z, turn = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = turn; here.add(o); return o; };
  put(plane(11.4, 4.38), boardM, 2, 7.6, -5.5); put(plane(11.4, 4.38), boardM, 2, 7.6, -5.74, PI); put(plane(18, 2.25), signM, 7, 11.05, 17.12); drawPosters(post);
  { const f = builder(); f.box(-3.8, 7.8, 5.3, 9.9, -5.72, -5.53, DARK, { cell: 2 }); for (const x of [-2.5, 6.5]) f.rod([x, 9.9, -5.62], [x, roofAt(x, -5.62), -5.62], 0.05, STEEL); for (const [, x, y, z, a, w] of HUNG) { const c = Math.abs(Math.cos(a)) > 0.5, d = 0.035, e = w / 2 + 0.06, q = c ? [x - e, x + e, z - d, z + d] : [x - d, x + d, z - e, z + e], n = [Math.sin(a) * 0.05, Math.cos(a) * 0.05]; f.box(q[0] - n[0], q[1] - n[0], y - e, y + e, q[2] - n[1], q[3] - n[1], DARK, { cell: 3 }); } const g = f.make(lamplight); gone.push(g); mesh(g, mats.solid, true); }
  { const P = [], UV = [], I = []; HUNG.forEach(([k, x, y, z, a, w], i) => { const c = Math.cos(a), s = Math.sin(a), u0 = k % 4 / 4, v0 = 1 - (Math.floor(k / 4) + 1) / 2; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + c * p * w / 2, y + q * w / 2, z - s * p * w / 2); UV.push(u0 + (p + 1) / 8, v0 + (q + 1) / 4); } I.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); gone.push(g); put(g, postM, 0, 0, 0); }
  // what moves: a mobile of planets under the roof, and what nobody has claimed on the belt
  const mobile = new THREE.Group(), balls = [[0.9, 0, 0.85, 0.45, 1], [0.24, 1.7, 0.9, 0.55, 0.3], [0.34, 2.4, 0.35, 0.65, 0.95], [0.3, 3.2, 0.95, 0.35, 0.25], [0.62, 4.2, 0.95, 0.72, 0.5], [0.52, 5.4, 0.5, 0.9, 0.75]].map(([r, d, cr, cg, cb], k) => { const f = builder(); f.geo(new THREE.SphereGeometry(r, low ? 18 : 36, low ? 10 : 20), k ? [cr, cg, cb] : [1, 0.62, 0.15], { kind: k === 0 ? 0 : 4, at: [0, 0, 0] }); if (k === 4) { const g = new THREE.RingGeometry(0.85, 1.25, 48); g.rotateX(-PI / 2 + 0.35); f.geo(g, [0.95, 0.8, 0.5]); const h = new THREE.RingGeometry(0.85, 1.25, 48); h.rotateX(PI / 2 + 0.35); f.geo(h, [0.95, 0.8, 0.5]); } const g = f.make(() => [0.95, 0.9, 0.8, 0.5]), o = new THREE.Mesh(g, k ? mats.solid : mats.glow); gone.push(g); o.userData.d = d; mobile.add(o); return o; }); mobile.position.set(1, 8.6, 5); here.add(mobile);
  const cases = Array.from({ length: 7 }, (_, k) => { const f = builder(), c = CANDY[k % 6]; if (k === 2) { f.lathe([[0.001, 0], [0.26, 0], [0.26, 0.3], [0.001, 0.3]].reverse().reverse(), [0, 0, 0], DARK); f.geo(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 24), DARK, { at: [0, 0.32, 0] }); } else if (k === 5) { f.box(-0.3, 0.3, 0, 0.4, -0.2, 0.2, C(0xb58a56)); for (let i = 0; i < 4; i++) f.box(-0.2 + i * 0.12, -0.15 + i * 0.12, 0.1, 0.3, 0.2, 0.205, DARK); } else { f.box(-0.32, 0.32, 0.05, 0.42 + 0.1 * (k % 3), -0.14, 0.14, c, { kind: k % 2 ? 0 : 7 }); f.box(-0.33, 0.33, 0.2, 0.24, -0.15, 0.15, DARK); f.rod([-0.1, 0.46 + 0.1 * (k % 3), 0], [0.1, 0.46 + 0.1 * (k % 3), 0], 0.02, DARK); } const g = f.make(() => [0.5, 0.52, 0.56, 0.2]), o = new THREE.Mesh(g, mats.solid); gone.push(g); o.castShadow = o.receiveShadow = shadows; here.add(o); return o; });

  // ---- the other boroughs
  const far = shell(), MOST = 32, iA = new Float32Array(3 * MOST), iB = new Float32Array(3 * MOST), shells = [['solid', mats.farSolid], ['glow', mats.farGlow]].map(([k, m]) => { const g = far[k]; g.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 3)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 3)); const o = new THREE.InstancedMesh(g, m, MOST); o.count = 0; o.frustumCulled = false; group.add(o); gone.push(g, o); return o; }), m4 = new THREE.Matrix4();

  // ---- who waits there: made when somebody comes near
  let folk = null, dead = false; const kinds = new Map(), want = { speed: 0, yaw: 0, head: 'level', look: null, chew: false, hurry: false, low: 0, strike: 0, gape: 0, greet: 0, speak: false }, look = new THREE.Vector3();
  let at = null, name = '', turn = 0, since = 9;
  const toWorld = (x, z) => [at.x + at.c * x - at.s * z, at.z + at.s * x + at.c * z];
  function invite() {
    folk = GUESTS.filter((q) => !low || q.id !== 'myco').map((q, i) => {
      let k = kinds.get(q.people);
      if (!k) {
        const like = { ...spec, seed: 1200 + 7 * kinds.size }, G = genome(like, 20, q.people), opt = { low, seed: 5 + kinds.size }, sp = createSpecies(G, opt), mat = skinMaterial(sp, { atmoU, cloudU, low }); k = { sp, mat }; kinds.set(q.people, k); gone.push(sp, mat);
        const own = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.customProgramCacheKey = () => `${key}-indoors`; mat.onBeforeCompile = (sh, r) => { own.call(mat, sh, r); sh.uniforms.uIndoors = u.uLamp; sh.fragmentShader = `uniform float uIndoors;\n${sh.fragmentShader}`.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.95, 0.85, 0.8) * (0.62 + 0.5 * inverseTransformDirection(normal, viewMatrix).y) * ao * uIndoors;\n#include <opaque_fragment>'); };
        const wanted = () => !dead; sculptLater(G, opt, wanted, (d) => { sp.fill(d); if (!low) sculptLater(G, { ...opt, close: true }, wanted, (e) => sp.refine(e)); });
      }
      const { sp, mat } = k, body = new Body(sp, { H: () => at.y, g: Math.max(3, spec.g), R: rng(40 + i), size: 0.96 + 0.08 * (i % 3) }), pose = new Pose(body.matrices), r = Math.max(sp.height, sp.rig.length * 0.75, sp.rig.width) * 1.25, obj = new THREE.Group(), m = skinned(sp.geos.near ?? sp.geos.far, mat, pose, r); obj.add(m); obj.scale.setScalar(body.size); let cloth = null; if (sp.cloth.near || sp.cloth.far) obj.add(cloth = skinned(sp.cloth.near ?? sp.cloth.far, mat, pose, r));
      m.castShadow = shadows; group.add(obj); gone.push(pose); return { ...q, body, pose, obj, m, cloth, sp, said: i, speak: 0, fresh: true };
    });
    settle();
  }
  // everybody on their spot, wherever the frame says that is
  function settle() { for (const f of folk ?? []) { const [x, z] = toWorld(f.x, f.z); f.body.put(x, z, f.yaw - Math.atan2(at.s, at.c)); f.obj.position.set(x, at.y, z); f.obj.rotation.y = f.body.yaw; } }

  const self = {
    group, corners: made.corners, get at() { return at; }, get name() { return name; }, get flights() { return list; }, get guests() { return folk ?? []; },
    // ports: those near by, nearest first, as city.port.at gives them
    update(ports) {
      const p = ports[0] ?? null, moved = !p || !at || p.b.id !== at.b.id; at = p; here.visible = !!p; if (!p) { for (const o of shells) o.count = 0; return; }
      here.position.set(p.x, p.y, p.z); here.rotation.y = -Math.atan2(p.s, p.c); here.updateMatrixWorld(true);
      if (moved) { const [a, b] = shades(p.b); u.uA.value.copy(a); u.uB.value.copy(b); name = portName(p.b); drawSign(sign, name); since = 99; }
      settle(); let n = 0; for (const q of ports.slice(1, MOST + 1)) { m4.set(q.c, 0, -q.s, q.x, 0, 1, 0, q.y, q.s, 0, q.c, q.z, 0, 0, 0, 1); shells[0].setMatrixAt(n, m4); shells[1].setMatrixAt(n, m4); const [a, b] = shades(q.b); a.toArray(iA, 3 * n); b.toArray(iB, 3 * n); n++; }
      for (const o of shells) { o.count = n; o.instanceMatrix.needsUpdate = true; o.geometry.attributes.iA.needsUpdate = o.geometry.attributes.iB.needsUpdate = true; }
    },
    // who: { x, y, z } of the visitor; day: 0..1; exposure: the lamps keep the brightness they have for the eye
    move(dt, t, who, day, exposure) {
      if (!at) return; const e = 1 / Math.max(0.05, exposure), d = Math.hypot(who.x - at.x, who.z - at.z); u.uLamp.value = 0.62 * e; u.uGlow.value = (low ? 0.9 : 1.7) * e; boardM.color.setScalar((low ? 0.9 : 1.05) * e); signM.color.setScalar((low ? 1 : 1.5) * e); postM.color.setScalar(0.42 * e);
      const nearBy = d < 260; mobile.visible = nearBy; for (const c of cases) c.visible = d < 90; if (!nearBy) return;
      if ((since += dt) > 9) { since = 0; list = flights().slice(0, 8); drawBoard(board, name, list, turn++); }
      balls.forEach((o, k) => { const a = t * 0.5 / (1 + k) + k * 2.1; o.position.set(o.userData.d * Math.cos(a), 0.25 * Math.sin(k * 1.7), o.userData.d * Math.sin(a)); o.rotation.y = t * 0.4; });
      cases.forEach((o, k) => { const L = 2 * (6.4 + 1.5), s = (t * 0.45 + k * L / 7) % L, X0 = 1.55, X1 = 7.95, Z0 = -10.85, Z1 = -9.35; let x, z, a; if (s < 6.4) { x = X0 + s; z = Z1; a = 0; } else if (s < 7.9) { x = X1; z = Z1 - (s - 6.4); a = 1.57; } else if (s < 14.3) { x = X1 - (s - 7.9); z = Z0; a = 0; } else { x = X0; z = Z0 + (s - 14.3); a = 1.57; } o.position.set(x + (a ? (x > 5 ? 0.45 : -0.45) : 0), 0.46, z + (a ? 0 : z > -10 ? 0.25 : -0.25)); o.rotation.y = a + 0.25 * Math.sin(k * 5); });
      if (!folk && d < 130) invite(); if (!folk) return;
      const q = Math.atan2(at.s, at.c); for (const f of folk) {
        f.obj.visible = f.sp.ready && d < (low ? 45 : 110); if (!f.obj.visible) continue; const p = f.obj.position, r = Math.hypot(p.x - who.x, p.z - who.z); f.speak = Math.max(0, f.speak - dt); f.m.geometry = r < 6 && f.sp.geos.close || (f.sp.geos.near ?? f.sp.geos.far); if (f.cloth) f.cloth.geometry = f.sp.cloth.near ?? f.sp.cloth.far;
        want.yaw = f.yaw - q; want.look = r < 6 && Math.abs(who.y - at.y) < 2 ? look.set(who.x, who.y + 1.6, who.z) : null; want.greet = f.speak > 0 ? 1 : 0; want.speak = f.speak > 0; f.body.update(Math.min(0.05, dt), want); f.obj.rotation.y = f.body.yaw; f.pose.fresh = true;
      }
    },
    redraw() { since = 99; },
    dispose() { dead = true; for (const o of gone) o.dispose?.(); },
  };
  let list = [];
  return self;
}
export { SPOTS };
