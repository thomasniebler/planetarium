// The models of a city's street life: market stalls with seven kinds of wares, strings of lights, a fountain, things to play
// on, containers and a crane, and the front of a shop. Each is one shape drawn many times (instances), painted corner by
// corner; two of its colours (A, B) come with the instance, so no two stalls side by side look alike. All invented.
import * as THREE from 'three';
import { patchMaterial } from './noise.js';
import { builder } from './port.js';
import { nearOnly } from './sun-shadow.js';
import { WARES } from './bustle-plan.js';

const PI = Math.PI, C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, ONE = [1, 1, 1];
const WOOD = C(0x7d6248), BOARD = C(0x94785a), DARK = C(0x2a2420), CREAM = C(0xf3ead8), STEEL = C(0x98a0a8), STONE = C(0xb9b2a6), LEAF = C(0x3f8f3a), SOIL = C(0x3a2718);
export const CANDY = [0xff4d4d, 0xffa51f, 0xffdf3a, 0x38c172, 0x19c3c9, 0x3d7bff, 0x9a4dff, 0xff5fb0].map(C);
// what the shader does with a surface: nothing, a lamp, a window that is lit from inside, water, metal, wet or glossy
const LAMP = 1, LIT = 2, WATER = 3, METAL = 4, GLOSS = 5;
const A = { acc: 1 }, B = { acc: -1 };
const dice = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// a striped canopy from (y0, z0) at the wall down to (y1, z1), with a scalloped edge
function awning(s, w, y0, z0, y1, z1, n, drop = 0.24) {
  const dx = w / n, l = Math.hypot(y1 - y0, z1 - z0), N = [0, (z1 - z0) / l, (y0 - y1) / l], M = N.map((v) => -v);
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + i * dx, b = a + dx, c = i % 2 ? CREAM : ONE, acc = i % 2 ? 0 : 1, p = [[a, y1, z1], [b, y1, z1], [b, y0, z0], [a, y0, z0]];
    s.quad(...p, N, c, 0, acc); s.quad(...[...p].reverse().map((q) => [q[0], q[1] - 0.02, q[2]]), M, c, 0, acc);
    const arc = Array.from({ length: 7 }, (_, k) => [a + dx / 2 - dx / 2 * Math.cos(k / 6 * PI), y1 - drop * (0.35 + 0.65 * Math.sin(k / 6 * PI)), z1 + 0.01]), top = [[a, y1, z1 + 0.01], [b, y1, z1 + 0.01]];
    for (let k = 0; k < 6; k++) { const m = [a + dx / 2, y1, z1 + 0.01]; s.tri(k < 3 ? top[0] : m, arc[k], arc[k + 1], [0, 0, 1], c, 0, acc); s.tri(arc[k + 1], arc[k], k < 3 ? top[0] : m, [0, 0, -1], c, 0, acc); if (k === 2) s.tri(top[0], arc[3], m, [0, 0, 1], c, 0, acc); if (k === 5) s.tri(m, arc[6], top[1], [0, 0, 1], c, 0, acc); }
  }
}
const ball = (s, low, r, col, at, o = {}) => s.geo(new THREE.IcosahedronGeometry(r, o.fine ?? (low ? 1 : 2)), col, { ...o, at });

// what lies on the counter (z 0.3 to 1.05, top at y 0.96) and hangs on the back wall (z -0.95)
const GOODS = {
  fruit(s, low) {
    const r = dice(5), kinds = [[CANDY[0], 0.085], [CANDY[1], 0.1], [C(0xb8e04a), 0.07], [CANDY[6], 0.065], [CANDY[2], 0.11]];
    kinds.forEach(([c, R], k) => { const x = -1.3 + k * 0.65; s.box(x - 0.29, x + 0.29, 0.96, 1.08, 0.36, 1.02, WOOD); const n = Math.floor(0.52 / (2 * R)), m = Math.floor(0.6 / (2 * R)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) s.geo(new THREE.IcosahedronGeometry(R * (0.9 + 0.2 * r()), low ? 0 : 1), c.map((v) => v * (0.8 + 0.3 * r())), { kind: GLOSS, at: [x - 0.26 + R + i * 0.52 / n, 1.1 + R * 0.5 + (m - j) * 0.02 + 0.07 * Math.sin(i * 2 + j), 0.4 + R + j * 0.6 / m] }); });
    for (let k = 0; k < 7; k++) ball(s, low, 0.13, CANDY[(k * 3) % 8], [-1.35 + k * 0.45, 2.3 - 0.12 * (k % 2), -0.7], { kind: GLOSS });
  },
  planets(s, low) {
    for (let k = 0; k < 6; k++) { const x = -1.35 + k * 0.54, R = 0.14 + 0.055 * (k * 5 % 4), y = 1.2 + R + 0.12 * (k % 2), z = 0.55 + 0.28 * (k % 2), c = CANDY[(k * 3 + 1) % 8]; s.lathe([[0.001, 0.96], [0.13, 0.96], [0.03, 1.03], [0.02, y - R * 0.9]], [x, 0, z], STEEL, { seg: 10, kind: METAL }); const g = new THREE.SphereGeometry(R, low ? 10 : 20, low ? 6 : 12); s.geo(g, c, { kind: GLOSS, at: [x, y, z] }); for (const h of [-0.35, 0.1, 0.45]) s.geo(new THREE.CylinderGeometry(R * Math.sqrt(1 - (h - 0.06) ** 2) + 0.004, R * Math.sqrt(1 - (h + 0.06) ** 2) + 0.004, 0.12 * R, low ? 10 : 20, 1, true).rotateX(PI), CANDY[(k * 3 + 4) % 8], { kind: GLOSS, at: [x, y + h * R, z] }); if (k % 3 === 1) { const t = new THREE.TorusGeometry(R * 1.7, R * 0.2, 4, 32); t.scale(1, 1, 0.1); s.geo(t, CREAM, { turn: [1.25, 0.25, 0], at: [x, y, z] }); } }
    for (let k = 0; k < 9; k++) ball(s, low, 0.06 + 0.02 * (k % 3), CANDY[(k * 5) % 8], [-1.3 + k * 0.32, 1.7 + 0.25 * (k % 3), -0.86], { kind: LAMP });
  },
  jars(s, low) { for (let k = 0; k < 16; k++) { const back = k > 8, x = back ? -1.3 + (k - 9) * 0.43 : -1.4 + k * 0.35, y = back ? 1.62 : 0.96, z = back ? -0.8 : 0.5 + 0.3 * (k % 2), h = 0.22 + 0.14 * (k * 7 % 5) / 4; s.lathe([[0.001, 0], [0.11, 0], [0.12, h * 0.7], [0.06, h], [0.07, h + 0.03]].map(([r, v]) => [r, y + v]), [x, 0, z], CANDY[(k * 3) % 8], { kind: k % 2 ? LAMP : GLOSS, seg: low ? 8 : 16 }); s.geo(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 10), WOOD, { at: [x, y + h + 0.05, z] }); } s.box(-1.55, 1.55, 1.56, 1.61, -0.95, -0.62, WOOD); },
  carpets(s) {
    for (let k = 0; k < 7; k++) { const c = CANDY[(k * 3) % 8], d = CANDY[(k * 3 + 2) % 8]; for (const [x0, x1, q] of [[-1.5, -1.1, d], [-1.1, 1.1, c], [1.1, 1.5, d]]) s.rod([x0, 1.06 + (k > 3 ? 0.18 : 0), 0.42 + 0.19 * (k > 3 ? k - 3.5 : k)], [x1, 1.06 + (k > 3 ? 0.18 : 0), 0.42 + 0.19 * (k > 3 ? k - 3.5 : k)], 0.095, q, { seg: 12 }); }
    for (let k = 0; k < 3; k++) { const x = -1.05 + k * 1.05; for (let i = 0; i < 5; i++) { const e = 0.46 - i * 0.09, c = CANDY[(k * 3 + i * 2) % 8]; s.quad([x - e, 1.05 + i * 0.13, -0.93 + i * 0.006], [x + e, 1.05 + i * 0.13, -0.93 + i * 0.006], [x + e, 2.45 - i * 0.13, -0.93 + i * 0.006], [x - e, 2.45 - i * 0.13, -0.93 + i * 0.006], [0, 0, 1], i === 4 ? CREAM : c, 0, 0); } }
  },
  soup(s, low) {
    for (let k = 0; k < 3; k++) { const x = -1.1 + k * 1.1, c = [C(0xd8402a), C(0x4fc04a), C(0xe0a020)][k], seg = low ? 12 : 24; s.lathe([[0.001, 0.97], [0.3, 0.97], [0.36, 1.1], [0.36, 1.36], [0.4, 1.38], [0.33, 1.36], [0.33, 1.3]], [x, 0, 0.66], STEEL, { kind: METAL, seg }); s.geo(new THREE.CircleGeometry(0.335, seg).rotateX(-PI / 2), c, { kind: GLOSS, at: [x, 1.31, 0.66] }); for (let i = 0; i < 4; i++) ball(s, true, 0.05, CREAM, [x + 0.17 * Math.cos(i * 1.7 + k), 1.32, 0.66 + 0.17 * Math.sin(i * 1.7 + k)]); s.rod([x + 0.1, 1.3, 0.6], [x + 0.28, 1.72, 0.5], 0.015, WOOD); }
    for (let k = 0; k < 10; k++) s.lathe([[0.03, 0], [0.11, 0.07], [0.1, 0.075], [0.001, 0.02]].map(([r, v]) => [r, 1.65 + 0.05 * (k % 5) + v]), [-0.9 + 1.8 * Math.floor(k / 5), 0, -0.78], CANDY[k % 8], { seg: 12 }); s.box(-1.5, 1.5, 1.58, 1.63, -0.95, -0.6, WOOD);
  },
  hats(s, low) {
    const seg = low ? 10 : 20; for (let k = 0; k < 5; k++) { const x = -1.3 + k * 0.65, c = CANDY[(k * 3) % 8], z = 0.68, n = [1, 2, 1, 3, 1][k]; s.rod([x, 0.96, z], [x, 1.2, z], 0.02, WOOD); for (let i = 0; i < n; i++) { const X = x + (i - (n - 1) / 2) * 0.17, R = n > 1 ? 0.1 : 0.17; if (k % 2) s.lathe([[R * 1.5, 1.2], [R * 0.9, 1.23], [R * 0.85, 1.42], [0.001, 1.46]], [X, 0, z], c, { seg }); else { s.lathe([[R * 1.1, 1.2], [R * 0.6, 1.42], [0.001, 1.62]], [X, 0, z], c, { seg }); ball(s, low, 0.05, CREAM, [X, 1.63, z]); } s.lathe([[R * 0.97, 1.235], [R * 0.95, 1.28]], [X, 0, z], CANDY[(k * 3 + 4) % 8], { seg }); } }
    for (let k = 0; k < 6; k++) s.lathe([[0.2, -0.02], [0.11, 0.03], [0.1, 0.16], [0.001, 0.18]].map(([r, v]) => [r, 1.5 + 0.55 * (k % 2) + v]), [-1.25 + k * 0.5, 0, -0.78], CANDY[(k * 5 + 2) % 8], { seg });
  },
  plants(s, low) {
    for (let k = 0; k < 7; k++) { const x = -1.35 + k * 0.45, z = 0.5 + 0.28 * (k % 2), h = 0.2 + 0.1 * (k * 5 % 4); s.lathe([[0.001, 0.96], [0.08, 0.96], [0.11, 1.12], [0.09, 1.12]], [x, 0, z], CANDY[(k * 3) % 8], { seg: 12 }); if (k % 3 === 0) { s.lathe([[0.07, 0], [0.1, h * 0.5], [0.05, h], [0.001, h + 0.02]].map(([r, v]) => [r, 1.12 + v]), [x, 0, z], LEAF, { seg: 9 }); ball(s, low, 0.05, CANDY[7], [x, 1.15 + h, z], { kind: LAMP }); } else for (let i = 0; i < 7; i++) { const a = i * 0.9, e = [x + Math.cos(a) * 0.16, 1.16 + h * (0.6 + 0.4 * (i % 3) / 2), z + Math.sin(a) * 0.16]; s.rod([x, 1.1, z], e, 0.012, LEAF, { seg: 4, open: true }); ball(s, true, 0.05, i % 2 ? CANDY[(k + i) % 8] : LEAF, e, { fine: low ? 0 : 1 }); } }
    for (let k = 0; k < 3; k++) { const x = -1 + k; s.lathe([[0.001, 1.9], [0.16, 2.0], [0.2, 2.15], [0.17, 2.15]], [x, 0, -0.84], WOOD, { seg: 12 }); for (let i = 0; i < 9; i++) { const a = i * 0.7; s.rod([x + 0.1 * Math.cos(a), 2.14, -0.84 + 0.1 * Math.sin(a)], [x + 0.28 * Math.cos(a), 1.75 - 0.1 * (i % 3), -0.84 + 0.24 * Math.sin(a)], 0.018, i % 2 ? LEAF : CANDY[7], { seg: 5 }); } }
  },
};
// only the first s.cast corners of a model throw a shadow: what is small comes after them
function cast(s) { const g = s.make(); g.userData.cast = s.cast ?? Infinity; return g; }
function stall(ware, low) {
  const s = builder(), b = (...a) => s.box(...a, { cell: 9 }); s.box(-1.65, 1.65, -0.6, 0.9, 0.3, 1.02, WOOD, { cell: 9 }); s.box(-1.7, 1.7, 0.9, 0.96, 0.24, 1.1, CREAM, { cell: 9 });
  for (let i = 0; i < 7; i++) s.box(-1.6 + i * 0.47, -1.22 + i * 0.47, 0.1, 0.82, 1.02, 1.045, ONE, { cell: 9, ...(i % 2 ? A : B) }); 
  // the back: boards, no two quite alike, and a cloth over them, for most people first see a stall from behind
  for (let i = 0; i < 11; i++) { const t = 0.82 + 0.3 * ((i * 7) % 5) / 4; b(-1.65 + i * 0.3, -1.36 + i * 0.3, -0.6, 2.55, -1.05, -0.97, BOARD.map((v) => v * t)); }
  for (let i = 0; i < 6; i++) { const x = -1.5 + i * 0.5, o = i % 2 ? B : A, y = 0.95, N = [0, 0, -1]; s.quad([x + 0.5, y, -1.07], [x, y, -1.07], [x, 2.5, -1.07], [x + 0.5, 2.5, -1.07], N, ONE, 0, o.acc); s.tri([x + 0.5, y, -1.07], [x + 0.25, y - 0.3, -1.07], [x, y, -1.07], N, ONE, 0, o.acc); s.quad([x + 0.25, 1.48, -1.075], [x + 0.11, 1.75, -1.075], [x + 0.25, 2.02, -1.075], [x + 0.39, 1.75, -1.075], N, CREAM, 0, 0); }
  for (const x of [-1.66, 1.66]) { s.rod([x, -0.6, 1.02], [x, 2.62, 1.02], 0.045, WOOD, { seg: 8 }); s.rod([x, -0.6, -1.02], [x, 3.05, -1.02], 0.045, WOOD, { seg: 8 }); s.rod([x, 3.05, -1.02], [x, 2.62, 1.02], 0.035, WOOD, { seg: 6 }); }
  awning(s, 3.6, 3.12, -1.08, 2.66, 1.5, 9); s.cast = s.P.length / 3; for (const x of [-0.85, 0.85]) { s.rod([x, 2.72, 0.5], [x, 2.5, 0.5], 0.008, DARK, { seg: 4 }); ball(s, low, 0.11, [1, 0.78, 0.42], [x, 2.4, 0.5], { kind: LAMP }); }
  GOODS[ware](s, low);
  for (let i = 2; i < s.P.length; i += 3) s.P[i] += s.P[i] < -0.45 ? -0.43 : 0.42;      // room behind the counter for those with four legs
  return cast(s);
}

export const POLES = [[-18.3, -17], [-18.3, 0], [-18.3, 17], [0, -17], [0, 17], [18.3, -17], [18.3, 0], [18.3, 17]];
// eight poles, and lights in every colour strung from one to the other
function lights(low) {
  const s = builder(), P = POLES, top = 5.2, wires = [[0, 4], [4, 5], [5, 3], [3, 7], [2, 3], [7, 4], [0, 2], [5, 7], [1, 4], [1, 3], [6, 4], [6, 3]]; let n = 0;
  for (const [x, z] of P) { s.rod([x, -1.2, z], [x, top + 0.2, z], 0.07, WOOD, { seg: 8 }); ball(s, low, 0.17, [1, 0.8, 0.45], [x, top + 0.34, z], { kind: LAMP }); for (let k = 0; k < 4; k++) s.rod([x, 1.2 + k * 1, z], [x, 1.6 + k * 1, z], 0.076, ONE, { seg: 8, ...(k % 2 ? A : B) }); }
  s.cast = s.P.length / 3; for (const [a, b] of wires) { const [x0, z0] = P[a], [x1, z1] = P[b], l = Math.hypot(x1 - x0, z1 - z0), m = Math.round(l / (low ? 1.8 : 0.95)), at = (t) => [x0 + (x1 - x0) * t, top - 0.16 * Math.sqrt(l) * 4 * t * (1 - t), z0 + (z1 - z0) * t]; for (let k = 0; k < m; k++) { s.rod(at(k / m), at((k + 1) / m), 0.012, DARK, { seg: 3, open: true }); if (k) { const p = at(k / m); s.geo(new THREE.IcosahedronGeometry(0.085, low ? 0 : 1), CANDY[n++ % 8], { kind: LAMP, at: [p[0], p[1] - 0.09, p[2]] }); } } }
  return cast(s);
}
// a basin with three bowls one above the other, in bright tiles
function basin(low) {
  const s = builder(), seg = low ? 32 : 72, tile = (r0, y0, r1, y1, n, pick) => { for (let k = 0; k < n; k++) { const a = k / n * 2 * PI, b = (k + 1) / n * 2 * PI, p = (r, y, t) => [r * Math.cos(t), y, r * Math.sin(t)], m = (a + b) / 2, dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, N = [Math.cos(m) * dy / l, -dr / l, Math.sin(m) * dy / l], [c, acc] = pick(k); s.quad(p(r0, y0, b), p(r0, y0, a), p(r1, y1, a), p(r1, y1, b), N, c, GLOSS, acc); } };
  const mosaic = (q) => (k) => { const v = (k * 7 + q * 3) % 5; return v === 0 ? [CREAM, 0] : v < 3 ? [ONE, 1] : v === 3 ? [ONE, -1] : [CANDY[2], 0]; };
  for (let r = 0; r < 3; r++) tile(9.2, -0.6 + (r ? 0.6 + (r - 1) * 0.35 : 0), 9.2, r * 0.35, 96, mosaic(r)); tile(9.2, 0.7, 8.6, 0.7, 96, mosaic(4)); tile(8.6, 0.7, 8.6, 0.1, 96, mosaic(5)); s.geo(new THREE.CircleGeometry(8.6, seg).rotateX(-PI / 2), C(0x14707f), { kind: WATER, at: [0, 0.5, 0] });
  for (const [r, y, c] of [[3.4, 1.5, 1], [2.1, 2.9, -1], [1.1, 4.0, 1]]) { s.lathe([[0.25, y - 0.9], [0.4, y - 0.5], [r * 0.7, y - 0.25], [r, y + 0.1], [r, y + 0.2], [r * 0.9, y + 0.12]], [0, 0, 0], ONE, { seg, kind: GLOSS, acc: c }); s.geo(new THREE.CircleGeometry(r * 0.92, seg).rotateX(-PI / 2), C(0x2a9fb0), { kind: WATER, at: [0, y + 0.13, 0] }); }
  s.lathe([[0.9, 0.4], [0.45, 0.9], [0.3, 4.1], [0.12, 4.5], [0.3, 4.75], [0.001, 5.0]], [0, 0, 0], CREAM, { seg: 20 }); for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI; ball(s, true, 0.13, CANDY[k % 8], [8 * Math.cos(a), 0.46, 8 * Math.sin(a)], { kind: LAMP }); } return s.make();
}
// its water: jets from the rim towards the middle, and what runs over the bowls. aFlow: how far along, which one
function jets(low) {
  const P = [], F = [], I = [], m = low ? 10 : 18, tube = (path, r, id) => { const base = P.length / 3, k = low ? 4 : 6; for (let i = 0; i <= m; i++) { const t = i / m, [x, y, z] = path(t), q = path(Math.min(1, t + 0.01)), o = path(Math.max(0, t - 0.01)), d = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), u = new THREE.Vector3(-d.z, 0, d.x); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize(); const v = new THREE.Vector3().crossVectors(d, u); for (let j = 0; j < k; j++) { const a = j / k * 2 * PI, R = r * (0.6 + 1.6 * t); P.push(x + R * (u.x * Math.cos(a) + v.x * Math.sin(a)), y + R * (u.y * Math.cos(a) + v.y * Math.sin(a)), z + R * (u.z * Math.cos(a) + v.z * Math.sin(a))); F.push(t, id); } } for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) { const a = base + i * k + j, b = base + i * k + (j + 1) % k; I.push(a, b, a + k, b, b + k, a + k); } };
  for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI, c = Math.cos(a), n = Math.sin(a); tube((t) => { const r = 8 - 3.9 * t; return [r * c, 0.5 + 4 * 2.3 * t * (1 - t), r * n]; }, 0.045, k); }
  for (const [r, y, n] of [[1.1, 4.2, 9], [2.1, 3.1, 14], [3.4, 1.7, 22]]) for (let k = 0; k < n; k++) { const a = k / n * 2 * PI + r, c = Math.cos(a), s = Math.sin(a), h = y - ({ 4.2: 3.05, 3.1: 1.65, 1.7: 0.5 })[y]; tube((t) => [(r + 0.35 * t) * c, y - h * t * t, (r + 0.35 * t) * s], 0.05, k * 3 + y); } for (let k = 0; k < 3; k++) tube((t) => [0.25 * t * Math.cos(k * 2.1), 4.9 + 4 * 1.7 * t * (1 - t) - 0.6 * t, 0.25 * t * Math.sin(k * 2.1)], 0.05, 40 + k);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(F, 2)); g.setIndex(I); return g;
}
// five petals and a yellow middle, half turned to the sky
function flower(s, r, x, y, z, acc) { for (let i = 0; i < 5; i++) { const a = i * 1.257 + x * 9, c = Math.cos(a), n = Math.sin(a), q = (k, h, w) => [x + k * r * c - w * r * n, y + h * r, z + k * r * n + w * r * c]; s.quad(q(0, 0, 0), q(0.8, 0.3, -0.5), q(1.25, 0.45, 0), q(0.8, 0.3, 0.5), [0.3 * c, -0.95, 0.3 * n], ONE, 0, acc.acc); s.quad(q(0.8, 0.3, 0.5), q(1.25, 0.45, 0), q(0.8, 0.3, -0.5), q(0, 0, 0), [-0.3 * c, 0.95, -0.3 * n], ONE, 0, acc.acc); } ball(s, true, 0.35 * r, CANDY[2], [x, y + 0.12 * r, z], { fine: 0 }); }
const MODELS = {
  bench() { const s = builder(); for (let k = 0; k < 4; k++) s.box(-1.1, 1.1, 0.42, 0.47, -0.33 + k * 0.17, -0.19 + k * 0.17, ONE, { cell: 9, ...(k % 2 ? A : B) }); for (const x of [-0.85, 0.85]) s.box(x - 0.06, x + 0.06, -0.5, 0.42, -0.3, 0.3, STEEL, { cell: 9, kind: METAL }); return s.make(); },
  bed(low) { const s = builder(), r = dice(17), n = low ? 24 : 70; s.box(-2.5, 2.5, -0.5, 0.42, -1, 1, STONE, { cell: 9 }); s.box(-2.35, 2.35, 0.42, 0.45, -0.85, 0.85, SOIL, { cell: 9 }); s.cast = s.P.length / 3; for (let k = 0; k < n; k++) { const x = -2.25 + 4.5 * r(), z = -0.75 + 1.5 * r(), h = 0.25 + 0.4 * r(), y = 0.45 + h, band = Math.floor((x + 2.5) / 1.25); s.rod([x, 0.44, z], [x, y, z], 0.014, LEAF, { seg: 3, open: true }); flower(s, 0.1 + 0.06 * r(), x, y, z, band % 2 ? A : B); ball(s, true, 0.16, LEAF.map((v) => v * (0.7 + 0.6 * r())), [x + 0.1, 0.5, z + 0.05], { fine: 0 }); } return cast(s); },
  dome(low) { const s = builder(), g = new THREE.IcosahedronGeometry(4.2, low ? 1 : 2), p = g.attributes.position, seen = new Set(); let n = 0; for (let t = 0; t < p.count; t += 3) for (let e = 0; e < 3; e++) { const a = [0, 1, 2].map((k) => p.getComponent(t + e, k)), b = [0, 1, 2].map((k) => p.getComponent(t + (e + 1) % 3, k)), id = [a, b].map((q) => q.map((v) => v.toFixed(2)).join()).sort().join('|'); if (seen.has(id) || a[1] < -0.3 || b[1] < -0.3) continue; seen.add(id); s.rod(a, b, 0.045, CANDY[n++ % 8], { seg: low ? 4 : 6, open: true }); ball(s, true, 0.09, CREAM, a, { fine: low ? 0 : 1 }); } s.geo(new THREE.CylinderGeometry(4.5, 4.5, 0.66, 40), ONE, { at: [0, -0.28, 0], ...A }); g.dispose(); return s.make(); },
  slide(low) { const s = builder(), N = low ? 10 : 24, at = (t) => [0, 2.35 * (1 - t) ** 1.5 * (1 + 0.5 * t) + 0.25, -2.4 + 6.4 * t]; for (let i = 0; i < N; i++) { const a = at(i / N), b = at((i + 1) / N), n = [0, b[2] - a[2], a[1] - b[1]], l = Math.hypot(...n), U = n.map((v) => v / l); for (const q of [0, 1]) { const p = [[-0.5, b[1] - q * 0.05, b[2]], [0.5, b[1] - q * 0.05, b[2]], [0.5, a[1] - q * 0.05, a[2]], [-0.5, a[1] - q * 0.05, a[2]]]; s.quad(...(q ? p.reverse() : p), q ? U.map((v) => -v) : U, ONE, GLOSS, 1); } for (const x of [-0.5, 0.5]) s.rod([x, a[1] + 0.12, a[2]], [x, b[1] + 0.12, b[2]], 0.08, ONE, { seg: 8, ...B }); } s.box(-0.7, 0.7, 2.5, 2.6, -3.9, -2.4, CANDY[2], { cell: 9 }); for (const [x, z] of [[-0.65, -3.85], [0.65, -3.85], [-0.65, -2.45], [0.65, -2.45]]) s.rod([x, -0.5, z], [x, 4, z], 0.06, CANDY[5], { seg: 8 }); s.lathe([[1.25, 4], [0.7, 4.6], [0.001, 5.5]], [0, 0, -3.15], ONE, { seg: 24, ...B }); ball(s, low, 0.14, [1, 0.8, 0.4], [0, 5.55, -3.15], { kind: LAMP }); for (let k = 0; k < 6; k++) s.rod([-0.6, 0.3 + k * 0.4, -3.95], [0.6, 0.3 + k * 0.4, -3.95], 0.035, CREAM, { seg: 6 }); return s.make(); },
  hopper(low) { const s = builder(); s.lathe([[1.6, -0.5], [1.6, 0.24], [1.45, 0.3], [1.2, 0.28]], [0, 0, 0], ONE, { seg: low ? 20 : 40, ...A }); s.geo(new THREE.CircleGeometry(1.22, 32).rotateX(-PI / 2), DARK, { at: [0, 0.27, 0] }); for (let k = 0; k < 3; k++) s.geo(new THREE.RingGeometry(0.25 + k * 0.32, 0.38 + k * 0.32, 32).rotateX(-PI / 2), ONE, { at: [0, 0.28, 0], ...B }); return s.make(); },
  box(low) { const s = builder(), o = { cell: 9 }; s.box(-3, 3, 0.06, 2.56, -1.19, 1.19, ONE, { ...o, ...A }); for (const x of [-3, 3]) for (const z of [-1.19, 1.19]) s.box(x - 0.05, x + 0.05, 0, 2.6, z - 0.05, z + 0.05, ONE, { ...o, ...A }); for (let i = 0; i < (low ? 8 : 20); i++) { const x = -2.85 + i * 5.7 / (low ? 8 : 20); for (const z of [-1.215, 1.215]) s.box(x, x + (low ? 0.36 : 0.15), 0.18, 2.44, z - 0.02, z + 0.02, ONE, { ...o, ...A, skip: 'tb' }); } for (const z of [-0.58, 0.58]) { s.box(3, 3.03, 0.2, 2.42, z - 0.55, z + 0.55, CREAM, o); s.rod([3.06, 0.3, z * 0.4], [3.06, 2.3, z * 0.4], 0.025, STEEL, { kind: METAL, seg: 6 }); } for (const z of [-1.24, 1.24]) s.box(-1.2, 1.2, 1.5, 2.1, z - 0.015, z + 0.015, ONE, { ...o, ...B }); return s.make(); },
  crane(low) { const s = builder(), Y = C(0xffc21f), rail = (a, b, r = 0.16) => s.rod(a, b, r, Y, { seg: 8 }); for (const x of [-12.5, 12.5]) { for (const z of [-7, 7]) { rail([x, -0.8, z], [x, 13, z * 0.45]); s.box(x - 0.7, x + 0.7, -0.5, 0.5, z - 0.5, z + 0.5, DARK, { cell: 9 }); } rail([x, 7, -5], [x, 7, 5], 0.1); } for (const z of [-3.1, 3.1]) { s.box(-13.5, 13.5, 12.8, 13.5, z - 0.25, z + 0.25, Y, { cell: 9 }); for (let k = 0; k < (low ? 6 : 14); k++) s.box(-13.2 + k * 27 / (low ? 6 : 14), -12.3 + k * 27 / (low ? 6 : 14), 12.95, 13.35, z - 0.27, z + 0.27, DARK, { cell: 9 }); } for (const x of [-13, 0, 13]) { s.rod([x, 13.5, 0], [x, 14, 0], 0.05, DARK); ball(s, low, 0.2, CANDY[0], [x, 14.1, 0], { kind: LAMP }); } return s.make(); },
  // what hangs from it, at y 0 where its rails are
  load() { const s = builder(); s.box(-1.4, 1.4, -0.2, 0.5, -3.3, 3.3, C(0xffc21f), { cell: 9 }); for (const x of [-1.1, 1.1]) for (const z of [-1, 1]) s.rod([x, -0.2, z], [x * 2.6, -6.4, z], 0.025, DARK, { seg: 4 }); s.box(-3.05, 3.05, -6.6, -6.4, -1.2, 1.2, DARK, { cell: 9 }); return s.make(); },
  // 5 m of a shop: window, door, canopy, a lamp. At the wall (z = 0), from the pavement up
  shop(low) {
    const s = builder(), o = { cell: 9 }, r = dice(29); s.box(-2.5, 2.5, -0.6, 0.35, 0, 0.34, ONE, { ...o, ...B }); for (const [x0, x1] of [[-2.5, -2.32], [0.92, 1.1], [2.32, 2.5]]) s.box(x0, x1, -0.6, 3.1, 0, 0.34, ONE, { ...o, ...B }); s.box(-2.5, 2.5, 3.1, 3.95, 0, 0.36, DARK, o); s.box(-2.5, 2.5, 3.95, 4.05, 0, 0.5, ONE, { ...o, ...A });
    s.quad([-2.32, 0.35, 0.03], [0.92, 0.35, 0.03], [0.92, 3.1, 0.03], [-2.32, 3.1, 0.03], [0, 0, 1], [1, 0.82, 0.55], LIT, 0); s.quad([1.1, -0.2, 0.06], [2.32, -0.2, 0.06], [2.32, 3.1, 0.06], [1.1, 3.1, 0.06], [0, 0, 1], ONE, LIT, 1);
    for (let y = 0; y < 3; y++) { s.box(-2.3, 0.9, 0.95 + y * 0.68, 0.99 + y * 0.68, 0.04, 0.26, WOOD, o); for (let k = 0; k < (low ? 6 : 11); k++) { const w = 3.1 / (low ? 6 : 11), x = -2.25 + k * w, h = 0.18 + 0.3 * r(), c = CANDY[Math.floor(r() * 8)]; if (r() < 0.18) continue; if (k % 3 === 1) ball(s, true, Math.min(0.14, h / 2), c, [x + w / 2, 0.99 + y * 0.68 + Math.min(0.14, h / 2), 0.16], { kind: GLOSS }); else s.box(x + 0.03, x + w - 0.04, 0.99 + y * 0.68, 0.99 + y * 0.68 + h, 0.08, 0.22, c, o); } }
    s.box(1.1, 2.32, 2.5, 2.56, 0.05, 0.2, ONE, { ...o, ...B }); s.rod([1.24, 0.9, 0.16], [1.24, 1.5, 0.16], 0.025, STEEL, { kind: METAL, seg: 6 }); awning(s, 4.9, 3.14, 0.34, 2.86, 1.5, low ? 7 : 11, 0.2); for (const x of [-2.3, 2.3]) s.rod([x, 3.05, 0.34], [x, 2.84, 1.46], 0.02, STEEL, { seg: 4 });
    for (const x of [-2.1, 0, 2.1]) ball(s, true, 0.07, [1, 0.8, 0.5], [x, 2.78, 0.62], { kind: LAMP }); return s.make();
  },
  lights, basin,
};

// ---- surfaces ---------------------------------------------------------------------------------------------------------------
function materials(low, u) {
  const solid = low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1 });
  patchMaterial(solid, `bustle-${low}`, { uniforms: u, vertexPars: 'attribute vec3 aMix, iA, iB; flat varying vec3 vA, vB; varying vec3 vMix, vAt;', vertexBegin: 'vA = iA; vB = iB; vMix = aMix; vAt = position;',
    fragPars: 'flat varying vec3 vA, vB; varying vec3 vMix, vAt; uniform float uGlow, uNight, uTime; float kitR, kitM;',
    fragColor: `int kind = int(vMix.z + 0.5); float own = clamp(vMix.x + vMix.y, 0.0, 1.0); diffuseColor.rgb *= mix(vec3(1.0), vMix.x > vMix.y ? vA : vB, own); vec3 lampC = vec3(0.0); kitR = 0.72; kitM = 0.0;
      if (kind == ${LAMP}) { lampC = diffuseColor.rgb * uGlow * (0.35 + 1.9 * uNight); kitR = 0.3; } else if (kind == ${LIT}) { float fall = 0.55 + 0.45 * smoothstep(0.2, 3.0, vAt.y); lampC = mix(diffuseColor.rgb, vec3(1.0, 0.8, 0.5), 0.5) * uGlow * fall * (0.16 + 0.75 * uNight); diffuseColor.rgb *= 0.4; kitR = 0.15; }
      else if (kind == ${WATER}) { float r = length(vAt.xz), w = sin(r * 9.0 - uTime * 5.0) * 0.5 + sin(vAt.x * 7.0 + uTime * 2.3) * sin(vAt.z * 6.0 - uTime * 1.9) * 0.5; diffuseColor.rgb *= 0.8 + 0.5 * smoothstep(0.35, 0.95, w); lampC = mix(vA, vec3(0.1, 0.6, 0.8), 0.6) * uGlow * uNight * 0.28; kitR = 0.06; }
      else if (kind == ${METAL}) { kitR = 0.32; kitM = 0.6; } else if (kind == ${GLOSS}) kitR = 0.28;`, fragEmissive: 'totalEmissiveRadiance += lampC + diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * uGlow * uNight * 0.14;' });
  const first = solid.onBeforeCompile; solid.onBeforeCompile = (sh, r) => { first(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kitR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kitM;'); };
  const water = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, depthWrite: false }); patchMaterial(water, 'bustle-jets', { uniforms: u, lamps: false, vertexPars: 'attribute vec2 aFlow; attribute vec3 iA; varying vec2 vFlow; flat varying vec3 vA;', vertexBegin: 'vFlow = aFlow; vA = iA;', fragPars: 'varying vec2 vFlow; flat varying vec3 vA; uniform float uTime, uGlow, uNight, uDayC;', fragColor: 'float f = fract(vFlow.x * 2.5 - uTime * 1.5 + vFlow.y * 0.37); diffuseColor.a = (0.35 + 0.5 * smoothstep(0.1, 0.5, f) * smoothstep(1.0, 0.6, f)) * (1.0 - 0.6 * vFlow.x); diffuseColor.rgb = mix(vec3(0.8, 0.95, 1.0) * uDayC * 0.62 * uGlow, mix(vA, vec3(0.5, 0.9, 1.0), 0.4) * uGlow * 1.1, uNight);' });
  return { solid, water };
}

// names of shops: on one sheet, each in two lines of its own colours
const COLS = 2, TW = 512, TH = 96, INK = ['#fff3c4', '#8ff6ff', '#ffb3e1', '#c9ff8a', '#ffffff', '#ffcf5a'];
function sheet(names) {
  const rows = Math.ceil(names.length / COLS), c = document.createElement('canvas'); c.width = COLS * TW; c.height = rows * TH; const g = c.getContext('2d'); g.fillStyle = '#0c0d12'; g.fillRect(0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'middle';
  names.forEach((n, i) => { const x = (i % COLS + 0.5) * TW, y = (Math.floor(i / COLS) + 0.53) * TH; let size = 58; do g.font = `${i % 3 ? 800 : 'italic 700'} ${size}px system-ui, "Segoe UI", Helvetica, Arial, sans-serif`; while (g.measureText(n).width > TW - 36 && (size -= 2) > 14); g.fillStyle = INK[i % INK.length]; g.fillText(n, x, y); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { t, rows };
}

const MOST = { stall: 90, lights: 8, basin: 8, bench: 80, bed: 40, dome: 8, slide: 8, hopper: 40, box: 160, crane: 8, load: 8, shop: 420 };
// everything one puts down at once: begin(), put(...), done()
export function createKit({ low, shadows, names }) {
  const group = new THREE.Group(), u = { uGlow: { value: 1 }, uNight: { value: 0 }, uTime: { value: 0 }, uDayC: { value: 1 } }, { solid, water } = materials(low, u), sets = new Map(), gone = [solid, water], m4 = new THREE.Matrix4();
  // the shape is made when the first of its kind is put down
  function set(key) {
    let s = sets.get(key); if (s) return s; const plain = low || key.endsWith('~'), name = key.replace('~', ''), jet = name === 'jets', ware = WARES.includes(name), max = Math.ceil((ware ? MOST.stall / 3 : MOST[jet ? 'basin' : name]) * (low && name === 'shop' ? 0.4 : 1)), g = jet ? jets(plain) : ware ? stall(name, plain) : MODELS[name](plain), all = g.attributes.position.count, mesh = new THREE.InstancedMesh(g, jet ? water : solid, max);
    const iA = new THREE.InstancedBufferAttribute(new Float32Array(3 * max), 3), iB = new THREE.InstancedBufferAttribute(new Float32Array(3 * max), 3); g.setAttribute('iA', iA); g.setAttribute('iB', iB); mesh.frustumCulled = false; mesh.castShadow = shadows && !jet && !key.endsWith('~'); mesh.receiveShadow = shadows && !jet; if (jet) mesh.renderOrder = 2; if (mesh.castShadow) { nearOnly(mesh); const { onBeforeShadow: before, onAfterShadow: after } = mesh; mesh.onBeforeShadow = (...a) => { before(...a); g.setDrawRange(0, Math.min(all, g.userData.cast ?? all)); }; mesh.onAfterShadow = (...a) => { after(...a); g.setDrawRange(0, Infinity); }; } group.add(mesh); gone.push(g, mesh); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); iA.setUsage(THREE.DynamicDrawUsage); iB.setUsage(THREE.DynamicDrawUsage); g.computeBoundingSphere(); const ball = g.boundingSphere;
    sets.set(key, s = { mesh, iA, iB, max, n: 0, M: new Float32Array(16 * max), A: new Float32Array(3 * max), B: new Float32Array(3 * max), r: ball.radius + Math.hypot(ball.center.x, ball.center.z), up: ball.center.y }); return s;
  }
  const { t, rows } = sheet(names), signM = new THREE.MeshBasicMaterial({ map: t }), max = low ? 170 : 420, sg = new THREE.PlaneGeometry(4.7, 0.72), tile = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); sg.setAttribute('iTile', tile); gone.push(t, signM, sg);
  patchMaterial(signM, 'bustle-sign', { lamps: false, vertexPars: 'attribute float iTile;', vertexBegin: `vMapUv = vec2((mod(iTile, ${COLS}.0) + uv.x) / ${COLS}.0, 1.0 - (floor(iTile / ${COLS}.0) + 1.0 - uv.y) / ${rows}.0);` });
  const signs = new THREE.InstancedMesh(sg, signM, max); signs.frustumCulled = false; signs.count = 0; group.add(signs); gone.push(signs); let n = 0;
  const self = {
    group, u, sets,
    begin() { for (const s of sets.values()) s.n = 0; n = 0; },
    // (c, s): the direction of its own x; a, b: its two colours; far: seen from so far that a plainer shape will do. Returns what move() wants, or null
    put(name, x, y, z, c, s, a, b, far = false) { const S = set(far && !low ? name + '~' : name); if (S.n >= S.max) return null; const o = { S, i: S.n++ }; S.A.set(a, 3 * o.i); S.B.set(b, 3 * o.i); self.move(o, x, y, z, c, s); return o; },
    move({ S, i }, x, y, z, c, s) { m4.set(c, 0, -s, x, 0, 1, 0, y, s, 0, c, z, 0, 0, 0, 1).toArray(S.M, 16 * i); },
    sign(i, x, y, z, c, s) { if (n >= max) return; signs.setMatrixAt(n, m4.set(c, 0, -s, x - 0.38 * s, 0, 1, 0, y + 3.52, s, 0, c, z + 0.38 * c, 0, 0, 0, 1)); tile.array[n++] = i; },
    done() { signs.count = n; signs.instanceMatrix.needsUpdate = tile.needsUpdate = true; self.show(null); },
    // what of it is drawn in this picture: seen(x, y, z, r) says what can be seen; null: all of it
    show(seen) { for (const S of sets.values()) { let k = 0; for (let i = 0; i < S.n; i++) { const o = 16 * i; if (seen && !seen(S.M[o + 12], S.M[o + 13] + S.up, S.M[o + 14], S.r)) continue; for (let e = 0; e < 16; e++) S.mesh.instanceMatrix.array[16 * k + e] = S.M[o + e]; for (let e = 0; e < 3; e++) { S.iA.array[3 * k + e] = S.A[3 * i + e]; S.iB.array[3 * k + e] = S.B[3 * i + e]; } k++; } S.mesh.count = k; S.mesh.visible = k > 0; if (k) S.mesh.instanceMatrix.needsUpdate = S.iA.needsUpdate = S.iB.needsUpdate = true; } },
    light(day, exposure, t) { const e = 1 / Math.max(0.05, exposure); u.uGlow.value = (low ? 0.8 : 1.1) * e; u.uNight.value = 1 - day; u.uTime.value = t % 1000; u.uDayC.value = day; signM.color.setScalar((low ? 0.75 : 0.9) * e * (0.7 + 0.7 * (1 - day))); },
    dispose() { for (const o of gone) o.dispose(); },
  }; return self;
}
