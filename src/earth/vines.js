// Vineyards: rows of vines on posts wherever the map has one (land.js), down the slope as they are planted in Franconia. Every
// vine near by with its leaves, further away whole rows as simple walls of leaves. Which rows, and how far apart, is made up.
import * as THREE from 'three';
import { rng, hash } from '../surface/noise.js';
import { Builder, V, dirOf } from '../surface/trees.js';
import { LAND } from './land.js';
import { createRows, LEAF } from './rows.js';

const GAP = 2, SEG = 4;      // m: between rows, and a piece of a row

// a piece of a row, 4 m along x. cards: how many twigs; wood: with trunks and posts
function piece(seed, leaf, cards, size, wood) {
  const R = rng(seed), b = new Builder(), side = V(0, 0, 0), col = new THREE.Color(), bark = new THREE.Color(0.24, 0.19, 0.15), post = new THREE.Color(0.3, 0.27, 0.23);
  const nrm = (q, n) => n.set(0, 0.35 + 0.5 * Math.max(0, q.y - 1.2), q.z * 4).normalize();
  for (let i = 0; i < cards; i++) {
    const x = (i + R()) / cards * SEG - SEG / 2, t = R(), y = 0.62 + 1.2 * t, z = (R() - 0.5) * 0.42, d = dirOf(R() < 0.5 ? 0 : Math.PI, 0.35 + 1.1 * R()); d.z += (z > 0 ? 1 : -1) * (0.1 + 0.5 * R()); d.normalize();
    side.set(R() - 0.5, R() - 0.5, 0.3 * (R() - 0.5)).cross(d).normalize(); const L = size * (0.75 + 0.5 * R());
    b.card(V(x, y, z).addScaledVector(d, -0.3 * L), d, side, L, L * 0.75, 'aspen', col.copy(leaf).multiplyScalar((0.42 + 0.5 * t + 0.9 * Math.abs(z)) * (0.8 + 0.4 * R())), nrm, 0.12, 0.2);
  }
  if (wood) {
    for (let k = 0; k < 4; k++) { const x = k - 1.5 + 0.1 * (R() - 0.5); b.limb([V(x, -0.1, 0), V(x + 0.04, 0.35, 0.03), V(x - 0.03, 0.72, 0), V(x + 0.3, 0.86, 0)], [0.032, 0.026, 0.024, 0.012], 5, bark, 2); }
    b.limb([V(-SEG / 2, -0.2, 0), V(-SEG / 2, 1.95, 0)], [0.04, 0.036], 6, post, 9, 'barkBirch');
  }
  return b.geo();
}
// three pieces at once, as a wall of leaves with an uneven top
function wall(seed, leaf) {
  const R = rng(seed), b = new Builder(), L = 3 * SEG, N = 4, dark = leaf.clone().multiplyScalar(0.16), light = new THREE.Color(), n = V(0, 0, 0);
  for (const s of [-1, 1]) {
    const base = b.n;
    for (let i = 0; i <= N; i++) { const x = i / N * L - L / 2, h = i % N ? 1.6 + 0.4 * R() : 1.75, k = 0.36 + 0.2 * R(); b.vert(V(x, 0.45, s * 0.26), n.set(0, 0.15, s).normalize(), LEAF, dark, 0); b.vert(V(x, h, 0), n.set(0, 0.8, s * 0.6).normalize(), LEAF, light.copy(leaf).multiplyScalar(i % N ? k : 0.46), 0.03); }
    for (let i = 0; i < N; i++) { const a = base + 2 * i; b.idx.push(...(s > 0 ? [a, a + 2, a + 1, a + 1, a + 2, a + 3] : [a, a + 1, a + 2, a + 1, a + 3, a + 2])); }
  }
  return b.geo();
}

// leaf: the colour of the leaves; the rest: rows.js
export const createVines = ({ leaf, ...o }) => createRows({
  ...o, kind: LAND.vines, gap: GAP, step: SEG, full: 26, leafy: 84, sorts: [[piece(5, leaf, 88, 0.42, true), piece(6, leaf, 22, 0.8, false), wall(7, leaf)]],
  sort: (X, Z, row, n, d) => { if (hash(row, n, 9) < 0.015) return null; const k = 0.82 + 0.3 * hash(row, n, 3) + 0.12 * (d - 0.5), w = hash(row, n >> 2, 4); return { sort: 0, high: 0.9 + 0.2 * hash(row, n, 5), tint: [k * (0.95 + 0.25 * w * d), k, k] }; },
});
