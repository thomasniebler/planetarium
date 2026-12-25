// Fields that grow something. Where a field is comes from the map (land.js); what grows there is read off the satellite's picture of
// June, which shows every strip: gold is ripe barley, light green is wheat, dark green is beet, and brown stays bare earth. Which crop
// it really was is a guess. A field is a carpet of ears or leaves with single ones standing out of it near by.
import * as THREE from 'three';
import { rng, hash } from '../surface/noise.js';
import { Builder, V, dirOf } from '../surface/trees.js';
import { LAND } from './land.js';
import { createRows, LEAF } from './rows.js';

const SIDE = 4, WIDE = 2;                             // m: how long and how wide a piece of a field is
export const CROP = { corn: 0, beet: 1 };
const GREEN = [0.2, 0.27, 0.075], GOLD = [0.52, 0.39, 0.17], BEET = [0.085, 0.19, 0.04];
// the carpet, L long: n x m humps at a height, with dark edges down to the ground
function carpet(b, R, L, n, m, high, top, foot) {
  const base = b.n, up = V(0, 1, 0), c = new THREE.Color(), at = (i, j) => base + i * (m + 1) + j;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const rim = i % n === 0 || j % m === 0; b.vert(V((i / n - 0.5) * L, high * (rim ? 1 : 0.88 + 0.24 * R()), (j / m - 0.5) * WIDE), up.set(0.3 * (R() - 0.5), 1, 0.3 * (R() - 0.5)).normalize(), LEAF, c.setScalar(top * (rim ? 1 : 0.9 + 0.2 * R())), 0.02); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
    const a = b.n, w = V(0, 1, 0); for (const [x, z] of [[x0, z0], [x1, z1]]) { b.vert(V(x * L / 2, -0.15, z * WIDE / 2), w, LEAF, c.setScalar(foot), 0); b.vert(V(x * L / 2, high, z * WIDE / 2), w, LEAF, c.setScalar(top), 0.02); } b.idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
}
// stalks with ears (corn as in wheat and barley): thin triangles
function ears(b, R, n, wide) {
  const c = new THREE.Color(), nr = V(0, 1, 0), rows = Math.round(WIDE / 0.25);
  for (let k = 0; k < n; k++) {
    const x = (R() - 0.5) * SIDE, z = (Math.floor(R() * rows) + 0.5 + 0.3 * (R() - 0.5)) / rows * WIDE - WIDE / 2, a = R() * 6.28, h = 0.72 + 0.2 * R(), lean = 0.1 * R(), dx = Math.cos(a), dz = Math.sin(a), w = wide * (0.8 + 0.5 * R()), t = 0.75 + 0.5 * R(), i = b.n;
    nr.set(0.4 * dz, 1, -0.4 * dx).normalize(); const p = (y, s, k2, sway) => b.vert(V(x + dx * s + dz * lean * y, y * h, z + dz * s - dx * lean * y), nr, LEAF, c.setScalar(t * k2), sway);
    p(0.55, -0.35 * w, 0.6, 0.03); p(0.55, 0.35 * w, 0.6, 0.03); p(0.9, -w, 1, 0.07); p(0.9, w, 1.05, 0.07); p(1.06, 0, 1.2, 0.1); b.idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4);
  }
}
// rows of beet, half a metre apart: tufts of large leaves
function leaves(b, R, step, size) {
  const c = new THREE.Color(), side = V(0, 0, 0), nrm = (q, n) => n.set(0, 1, 0);
  for (let r = 0; r < 4; r++) for (let x = step / 2; x < SIDE; x += step) for (let k = 0; k < 3; k++) {
    const d = dirOf(R() * 6.28, 0.5 + 0.6 * R()), L = size * (0.75 + 0.5 * R()); side.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(d).normalize();
    b.card(V(x - SIDE / 2, 0.02, (r + 0.5) / 4 * WIDE - WIDE / 2), d, side, L, L * 0.8, 'aspen', c.setScalar(0.65 + 0.6 * R()), nrm, 0.05, 0.4);
  }
}
const built = (seed, f) => { const b = new Builder(); f(b, rng(seed)); return b.geo(); };
export const shapes = () => [
  [built(3, (b, R) => { carpet(b, R, SIDE, 6, 4, 0.62, 0.66, 0.58); ears(b, R, 900, 0.0085); }), built(4, (b, R) => { carpet(b, R, SIDE, 3, 2, 0.66, 0.74, 0.6); ears(b, R, 60, 0.026); }), built(5, (b, R) => carpet(b, R, 3 * SIDE, 1, 1, 0.74, 0.88, 0.65))],
  [built(6, (b, R) => { leaves(b, R, 0.28, 0.42); }), built(7, (b, R) => { carpet(b, R, SIDE, 3, 2, 0.1, 0.4, 0.2); leaves(b, R, 0.8, 0.62); }), built(8, (b, R) => carpet(b, R, 3 * SIDE, 1, 1, 0.24, 0.5, 0.3))],
];
// a colour of the picture (0..255) → what grows there, or null for bare earth
export function cropOf(r, g, b) {
  const q = r / Math.max(1, g); return q > 1.12 && r + g + b > 330 ? null : q > 0.66 ? CROP.corn : CROP.beet;
}
// colour(X, Z): the satellite's picture there, [r, g, b], evened out over some metres, or null; the rest: rows.js
export const createCrops = ({ colour, ...o }) => createRows({
  ...o, kind: LAND.field, gap: WIDE, step: SIDE, full: 20, leafy: 78, area: true, sorts: shapes(),
  sort(X, Z, row, n) {
    const p = colour(X, Z), sort = p && cropOf(...p); if (!p || sort === null) return null;
    // green wheat turns to gold as the picture does; light and dark strips stay lighter and darker
    const [r, g, b] = p, ripe = Math.min(1, Math.max(0, (r / Math.max(1, g) - 0.7) / 0.32)), [A, B] = sort === CROP.beet ? [BEET, BEET] : [GREEN, GOLD], k = Math.min(1.25, Math.max(0.75, ((r + g + b) / (sort === CROP.beet ? 120 : 165 + 90 * ripe)) ** 0.35)) * (0.95 + 0.1 * hash(row, n, 3));
    return { sort, high: 0.99 + 0.02 * hash(row, n, 5), tint: A.map((v, i) => k * (v + (B[i] - v) * ripe)) };
  },
});
