// The gardens round the houses: fences, hedges and walls between them, drives and paths, trees and shrubs. The houses, the streets and
// some 4,700 walls, fences and hedges are on the map; which ground belongs to which house, and what stands on it, is made up
// (tools/earth/build-gardens.py). Squares of 2 km, loaded on the way (data.js loadGardens) into place.gardens.
import * as THREE from 'three';
import { rng, hash } from '../surface/noise.js';
import { Builder, V, dirOf } from '../surface/trees.js';
import { createRows, LEAF } from './rows.js';
import { PLANT } from './land.js';

export const HEDGE = 0, METAL = 1, WOOD = 2, WALL = 3, MAPPED = 8;
const BIN = 48, STEP = 2, NAME = ['hedge', 'fence', 'fence', 'wall'];      // m: squares for looking things up, and a piece of a fence

// ---- one square: x, z in metres from the place's middle; fences and drives as x0, z0, x1, z1 ----
export function readGardens(bytes, cx, cz) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), [nf, nd, np] = [0, 4, 8].map((o) => v.getUint32(o, true)); let o = 12;
  const metres = (n, mid) => { const a = new Float32Array(n); for (let i = 0; i < n; i++, o += 2) a[i] = mid + v.getInt16(o, true) / 20; return a; }, small = (n) => { const a = bytes.slice(o, o + n); o += n; return a; };
  const lines = (n) => [metres(n, cx), metres(n, cz), metres(n, cx), metres(n, cz)];
  const fences = { n: nf, at: lines(nf), kind: small(nf), high: small(nf), bins: new Map(), flat: new Set() }, drives = { n: nd, at: lines(nd), kind: small(nd), bins: new Map() }, plants = { n: np, x: metres(np, cx), z: metres(np, cz), kind: small(np), high: small(np) };
  for (const l of [fences, drives]) for (let i = 0; i < l.n; i++) {
    const [ax, az, bx, bz] = l.at.map((a) => a[i]), m = Math.ceil(Math.hypot(bx - ax, bz - az) / STEP) || 1; let was = null;
    for (let j = 0; j <= m; j++) { const k = bin(ax + (bx - ax) * j / m, az + (bz - az) * j / m); if (k === was) continue; was = k; if (!l.bins.has(k)) l.bins.set(k, []); if (l.bins.get(k).at(-1) !== i) l.bins.get(k).push(i); }
  }
  return { fences, drives, plants };
}
const bin = (x, z) => Math.floor(x / BIN) * 4096 + Math.floor(z / BIN);
// f(square, number) for every fence or drive that may touch a rectangle
function each(place, what, x0, z0, x1, z1, f) {
  if (!place.gardens?.size) return; const T = place.plots.tileM;
  for (let p = Math.floor((x0 - 40) / T); p <= Math.floor((x1 + 40) / T); p++) for (let q = Math.floor((z0 - 40) / T); q <= Math.floor((z1 + 40) / T); q++) {      // (a garden belongs to the square of its house and may reach over)
    const s = place.gardens.get(`${p},${q}`)?.[what]; if (!s) continue; const seen = new Set();
    for (let i = Math.floor(x0 / BIN); i <= Math.floor(x1 / BIN); i++) for (let j = Math.floor(z0 / BIN); j <= Math.floor(z1 / BIN); j++) for (const k of s.bins.get(i * 4096 + j) ?? []) if (!seen.has(k)) { seen.add(k); f(s, k); }
  }
}
// the pieces of about 2 m whose middle lies in a rectangle, but for those that the rover has flattened:
// f({ x, z, c, s: which way it runs, len, sort, mapped, high: m, id: the dice of the whole fence, n: number in it, own: square, key })
export function fencesIn(place, x0, z0, x1, z1, f) {
  each(place, 'fences', x0, z0, x1, z1, (s, k) => {
    const ax = s.at[0][k], az = s.at[1][k], dx = s.at[2][k] - ax, dz = s.at[3][k] - az, L = Math.hypot(dx, dz); if (L < 0.3) return;
    const m = Math.max(1, Math.round(L / STEP)), kind = s.kind[k], id = hash(Math.round(ax * 20), Math.round(az * 20), 3);
    for (let n = 0; n < m; n++) {
      const t = (n + 0.5) / m, x = ax + dx * t, z = az + dz * t, key = k * 1024 + n; if (x < x0 || x >= x1 || z < z0 || z >= z1 || s.flat.has(key)) continue;
      f({ x, z, c: dx / L, s: dz / L, len: L / m, sort: kind & 7, mapped: kind >= MAPPED, high: s.high[k] / 10, id, n, own: s, key });
    }
  });
}
export function plantsIn(place, x0, z0, x1, z1, f) {
  if (!place.gardens?.size) return; const T = place.plots.tileM;
  for (let p = Math.floor(x0 / T); p <= Math.floor(x1 / T); p++) for (let q = Math.floor(z0 / T); q <= Math.floor(z1 / T); q++) {
    const s = place.gardens.get(`${p},${q}`)?.plants; if (s) for (let k = 0; k < s.n; k++) if (s.x[k] >= x0 && s.x[k] < x1 && s.z[k] >= z0 && s.z[k] < z1) f({ x: s.x[k], z: s.z[k], kind: s.kind[k], high: s.high[k] / 10 });
  }
}
// what stands in a garden, for the forest (trees.js): the name of the tree there, how large, and up to how far one draws it
export const treeOf = (t, d, high) => (t.kind === PLANT.hedge ? { name: 'bush', high: 0, scale: t.high / 1.7, far: high ? 380 : 130 } : { name: t.kind === PLANT.needles ? 'conifer' : t.kind === PLANT.fruit ? 'oak' : d < 0.4 ? 'ash' : d < 0.7 ? 'oak' : 'birch', high: t.high, scale: 0, far: t.high < 6 ? (high ? 900 : 300) : high ? 1e9 : 400 + 600 * (d * 7 % 1) });
// is the map of the gardens there for (x, z)? (then no trees are strewn there)
export const gardened = (place, x, z) => !!place.plots && `${Math.floor(x / place.plots.tileM)},${Math.floor(z / place.plots.tileM)}` in place.plots.tiles;

// ---- drives and paths: painted onto the ground with the streets (roadpaint.js), as if they were short ones ----
export const WIDE = [1.3, 2.9];
export function drivesIn(place, x, z, r) {
  const out = [];
  each(place, 'drives', x - r, z - r, x + r, z + r, (s, k) => {
    const p = [s.at[0][k], s.at[1][k], s.at[2][k], s.at[3][k]], len = Math.hypot(p[2] - p[0], p[3] - p[1]), kind = s.kind[k]; if (len < 0.3) return;
    out.push({ cls: 10, flags: 0, width: WIDE[kind & 1], ground: kind & 2 ? 'gravel' : kind & 4 ? 'slabs' : 'setts', p, at: [0, len], len, cut: [0, len, 0] });
  });
  return out;
}
export function driveAt(place, x, z, more = 0) {
  let on = false; each(place, 'drives', x - 2, z - 2, x + 2, z + 2, (s, k) => { if (!on && away(x, z, s.at[0][k], s.at[1][k], s.at[2][k], s.at[3][k]) < WIDE[s.kind[k] & 1] / 2 + more) on = true; }); return on;
}
const away = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - t * dx, z - az - t * dz); };

// ---- the shapes: a piece of 2 m along x, 1 m high; it is stretched to its height ----
const PLAIN = [0.508, 0.0193];      // a spot of mean colour in the picture of the bark, for what is not a leaf
// the faces of a box, without its bottom. ends: with those at its two ends
function box(b, x0, x1, y0, y1, z0, z1, col, uv = PLAIN, ends = true, top = 1) {
  const face = (p, n, k) => { const o = b.n, c = col.clone().multiplyScalar(k); for (const q of p) b.vert(V(...q), n, uv, c, 0); b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], V(0, 0, 1), 1); face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], V(0, 0, -1), 1); face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], V(0, 1, 0), top);
  if (ends) { face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], V(1, 0, 0), 1); face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], V(-1, 0, 0), 1); }
}
// clipped hedges: twigs on a dark body, so that one does not look through
function hedge(seed, leaf, cards, size, L = STEP) {
  const R = rng(seed), b = new Builder(), col = new THREE.Color(), side = V(0, 0, 0), D = 0.3, h = L / 2 + 0.03;
  box(b, -h, h, -0.15, 0.9, -D * 0.8, D * 0.8, col.copy(leaf).multiplyScalar(L > STEP ? 0.3 : 0.2), LEAF);
  const nrm = (q, n) => n.set(q.x / h * 0.15, Math.max(0.12, (q.y - 0.55) * 1.6), q.z * 3).normalize();
  for (let i = 0; i < cards; i++) {
    const x = (i + R()) / cards * L - L / 2, up = R() < 0.3, out = Math.sign(R() - 0.5) || 1, y = up ? 0.9 + 0.05 * R() : 0.03 + 0.92 * R(), z = (up ? 2 * R() - 1 : out) * D * (0.86 + 0.16 * R()), d = up ? V(R() - 0.5, 0.2, R() - 0.5) : V((R() - 0.5) * 1.6, R() - 0.25, out * 0.22); d.normalize();
    side.set((R() - 0.5) * 0.9, up ? 1 : (R() - 0.5) * 0.9, up ? (R() - 0.5) * 0.9 : out).cross(d).normalize(); const l = size * (0.7 + 0.6 * R());
    b.card(V(x, y, z).addScaledVector(d, -0.45 * l), d, side, l, l * 0.95, i % 3 ? 'oak' : 'ash', col.copy(leaf).multiplyScalar((0.42 + 0.4 * y + (up ? 0.12 : 0)) * (0.75 + 0.5 * R())), nrm, 0.02);
  }
  return b.geo();
}
const WHITE = new THREE.Color(1, 1, 1);
// welded mesh: upright bars 5 cm apart; bars: how many of them are drawn
function mesh(bars, wide, L = STEP) {
  const b = new Builder(), h = L / 2, n = V(0, 0.2, 1).normalize(), strip = (x0, x1, y0, y1, z) => { const o = b.n; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) b.vert(V(x, y, z), n, PLAIN, WHITE, 0); b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let i = 0; i < bars; i++) { const x = (i + 0.5) / bars * L - h; strip(x - wide / 2, x + wide / 2, 0.04, 1, 0); }
  for (const y of bars > 20 ? [0.06, 0.24, 0.42, 0.6, 0.78, 0.96] : [0.06, 0.5, 0.96]) strip(-h, h, y - 0.006, y + 0.006, 0.006);
  for (let x = -h; x < h; x += STEP) box(b, x - 0.03, x + 0.03, -0.2, 1.03, -0.03, 0.03, WHITE, PLAIN, bars > 20); return b.geo();
}
function boards(near, L = STEP) {
  const b = new Builder(), R = rng(12), n = 14, h = L / 2, c = new THREE.Color();
  if (near === null) { box(b, -h, h, 0.05, 0.93, -0.015, 0.015, c.setScalar(0.72), PLAIN, false); return b.geo(); }
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n * L - h, y = 0.97 + 0.03 * R(), w = 0.046; c.setScalar(0.82 + 0.36 * R()); if (near) { box(b, x - w, x + w, 0.05, y, 0.0, 0.022, c, PLAIN); continue; }
    const o = b.n; for (const [p, q] of [[x - w, 0.05], [x + w, 0.05], [x + w, y], [x - w, y]]) b.vert(V(p, q, 0.01), V(0, 0.2, 1).normalize(), PLAIN, c, 0); b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  for (const y of [0.22, 0.76]) box(b, -h, h, y, y + 0.07, -0.035, 0, c.setScalar(0.85), PLAIN, false);
  box(b, -h - 0.04, -h + 0.04, -0.2, 0.95, -0.11, -0.035, c.setScalar(0.8), PLAIN); return b.geo();
}
function masonry(L = STEP) {
  const b = new Builder(), h = L / 2 + 0.01; box(b, -h, h, -0.3, 0.93, -0.11, 0.11, WHITE, PLAIN, true); box(b, -h, h, 0.93, 1, -0.15, 0.15, new THREE.Color(0.86, 0.86, 0.86), PLAIN, true, 1.1); return b.geo();
}
// what colour: hedges of thuja, privet, hornbeam; fences in anthracite, moss green, zinc; boards weathered, brown, painted; walls rendered, of shell limestone, of concrete
const TINTS = [[[0.72, 0.88, 0.8], [1, 1, 0.95], [1.25, 1.12, 0.85]], [[0.045, 0.05, 0.055], [0.05, 0.1, 0.065], [0.36, 0.38, 0.39]], [[0.34, 0.31, 0.27], [0.27, 0.16, 0.09], [0.4, 0.24, 0.12], [0.62, 0.61, 0.57]], [[0.6, 0.57, 0.5], [0.42, 0.38, 0.31], [0.4, 0.4, 0.38]]];
export function lookOf(p) {
  const l = TINTS[p.sort], i = p.sort === WALL && p.mapped ? 1 : p.sort === METAL ? (p.id < 0.55 ? 0 : p.id < 0.85 ? 1 : 2) : Math.min(l.length - 1, Math.floor(p.id * l.length)), k = p.sort === HEDGE ? 0.88 + 0.24 * hash(p.n, Math.round(p.id * 1e6), 5) : 0.9 + 0.2 * (p.id * 97 % 1);
  return { sort: p.sort, high: p.high * (p.sort === HEDGE ? 0.95 + 0.1 * hash(p.n, Math.round(p.id * 1e6), 8) : 1), tint: l[i].map((v) => v * k) };
}
// leaf: the colour of the leaves; high: the better level of graphics; the rest: rows.js
export function createGardens({ leaf, high, ...o }) {
  const { place } = o.at;
  return createRows({
    ...o, reach: high ? 260 : 160, gap: 12, step: STEP, full: high ? 26 : 13, leafy: high ? 100 : 60,
    sorts: [[hedge(3, leaf, high ? 170 : 110, high ? 0.4 : 0.5), hedge(4, leaf, 26, 0.75), hedge(5, leaf, 24, 1.1, 3 * STEP)], [mesh(40, 0.007), mesh(14, 0.014), mesh(6, 0.03, 3 * STEP)], [boards(true), boards(false), boards(null, 3 * STEP)], [masonry(), masonry(), masonry(3 * STEP)]],
    pieces: (x0, z0, x1, z1, put) => fencesIn(place, x0, z0, x1, z1, (p) => put(p, lookOf(p), `${p.id},${Math.floor(p.n / 3)}`)),
  });
}

// ---- running into them ----
// what stands round (x, z), for the rover: hedges and fences give way, walls do not
export function fenceSolids(place, x, z, r, H) {
  const out = []; fencesIn(place, x - r, z - r, x + r, z + r, (p) => { if (p.high < 0.3) return; const y = H(p.x, p.z), own = p.own, ref = { get alive() { return !own.flat.has(p.key); }, set alive(v) { if (!v) own.flat.add(p.key); }, x: p.x, z: p.z, y, sort: p.sort }; out.push({ x: p.x, z: p.z, hx: p.len / 2, hz: p.sort === HEDGE ? 0.3 : 0.08, c: p.c, s: p.s, top: y + p.high, what: NAME[p.sort], breaks: p.sort === WALL ? 0 : p.sort === METAL ? 3.5 : 2.5, cost: p.sort === METAL ? 0.12 : 0.07, ref, alive: () => ref.alive }); });
  return out;
}
// v { x, z } (a walker, radius r) away from the fences; in the air one climbs over. → what one ran into, or null
export function keepOff(place, v, r = 0.3) {
  let hit = null; fencesIn(place, v.x - 2, v.z - 2, v.x + 2, v.z + 2, (p) => {
    if (p.high < 0.3) return; const dx = v.x - p.x, dz = v.z - p.z, a = dx * p.c + dz * p.s, b = -dx * p.s + dz * p.c, room = r + (p.sort === HEDGE ? 0.25 : 0.1), h = p.len / 2, over = Math.abs(a) - h; if (over >= room || Math.abs(b) >= room) return;
    hit = NAME[p.sort]; if (over <= 0) { const m = (b < 0 ? -1 : 1) * room - b; v.x -= p.s * m; v.z += p.c * m; } else { const d = Math.hypot(over, b); if (d >= room || d < 1e-6) return; const k = room / d - 1, A = Math.sign(a) * over * k, B = b * k; v.x += p.c * A - p.s * B; v.z += p.s * A + p.c * B; }
  });
  return hit;
}
