// Vineyards: rows of vines on posts wherever the map has one (land.js), down the slope as they are planted in Franconia. Every
// vine near by with its leaves, further away whole rows as simple walls of leaves. Which rows, and how far apart, is made up.
import * as THREE from 'three';
import { rng, hash } from '../surface/noise.js';
import { Builder, forestMaterial, V, dirOf } from '../surface/trees.js';
import { LAND } from './land.js';

const GAP = 2, SEG = 4, CELL = 48, FULL = 26, LEAFY = 84;      // m: between rows, a piece of a row, a square, up to where every leaf and up to where cards
const LEAF = [0.632, 0.61];                              // a spot in the middle of a leaf in the picture of the twigs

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

// at: the place seen from the site (data.js placeAt); H: ground height there; free(x, z): may something stand there; leaf: colour
export function createVines({ at, H, free, leaf, windK, ground, cloudU, reach = 520, shadows = true }) {
  const { place: { land }, ox, oz } = at, group = new THREE.Group(), mat = forestMaterial(windK, ground, cloudU), cells = new Map(), O = 16, C = 3;
  const caps = [700, 4600, Math.ceil(Math.PI * reach * reach / (GAP * 3 * SEG) * 1.1)], levels = [piece(5, leaf, 88, 0.42, true), piece(6, leaf, 22, 0.8, false), wall(7, leaf)].map((g, k) => {
    const m = new THREE.InstancedMesh(g, mat, caps[k]); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * caps[k]), 3); m.count = 0; m.frustumCulled = false; m.castShadow = shadows && k < 2; m.receiveShadow = shadows; group.add(m); return m;
  });
  const tint = (row, n, d) => { const k = 0.82 + 0.3 * hash(row, n, 3) + 0.12 * (d - 0.5), w = hash(row, n >> 2, 4); return [k * (0.95 + 0.25 * w * d), k, k]; };
  // a piece from one end to the other, following the ground
  function put(out, x, z, c, s, half, high, row, n, d) {
    const x0 = x - c * half, z0 = z - s * half, x1 = x + c * half, z1 = z + s * half, a = H(x0, z0), b = H(x1, z1);
    out.m.push(c, (b - a) / (2 * half), s, 0, 0, high, 0, 0, -s, 0, c, 0, x, (a + b) / 2, z, 1); out.c.push(...tint(row, n, d)); out.at.push(x, z);
  }
  function fill(i, j) {
    const x0 = i * CELL + ox, z0 = j * CELL + oz, near = { m: [], c: [], at: [] }, far = { m: [], c: [], at: [] }, has = new Map(), pieces = [];
    land.rows(LAND.vines, x0, z0, x0 + CELL, z0 + CELL, GAP, SEG, (X, Z, c, s, row, n, d, v) => {
      const x = X - ox, z = Z - oz, e = SEG / 2 + 0.6; if (land.at(X + c * e, Z + s * e) !== v || land.at(X - c * e, Z - s * e) !== v || !free(x, z) || !free(x + c * SEG / 2, z + s * SEG / 2) || !free(x - c * SEG / 2, z - s * SEG / 2)) return;
      pieces.push([x, z, c, s, row, n, d]); has.set(`${v},${row},${n}`, 1);
    });
    for (const [x, z, c, s, row, n, d] of pieces) if (hash(row, n, 9) > 0.015) put(near, x, z, c, s, SEG / 2, 0.9 + 0.2 * hash(row, n, 5), row, n, d);
    // three in a row as one wall, the rest one by one
    const g = new Map(); for (const p of pieces) { const k = `${p[6]},${p[2]},${p[4]},${Math.floor(p[5] / 3)}`; if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
    for (const l of g.values()) {
      if (l.length === 3) { const p = l.sort((a, b) => a[5] - b[5])[1]; put(far, p[0], p[1], p[2], p[3], 1.5 * SEG, 1, p[4], p[5], p[6]); } else for (const p of l) { put(far, p[0], p[1], p[2], p[3], SEG / 2, 1, p[4], p[5], p[6]); for (const q of [0, 1, 2]) far.m[far.m.length - 16 + q] /= 3; }
    }
    const pack = (o) => ({ n: o.at.length / 2, m: new Float32Array(o.m), c: new Float32Array(o.c), at: o.at }); cells.set(`${i},${j}`, { x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, near: pack(near), far: pack(far) });
  }
  // squares that are still missing round (x, z), nearest first
  function missing(x, z) {
    const out = [], n = Math.ceil(reach / CELL); for (let i = Math.floor(x / CELL) - n; i <= x / CELL + n; i++) for (let j = Math.floor(z / CELL) - n; j <= z / CELL + n; j++) { const d = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z); if (d < reach && !cells.has(`${i},${j}`)) out.push([d, i, j]); }
    return out.sort((a, b) => a[0] - b[0]);
  }
  const add = (m, o, k, n) => { if (m.count + n > m.instanceMatrix.count) return; m.instanceMatrix.array.set(k === null ? o.m : o.m.subarray(O * k, O * k + O), O * m.count); m.instanceColor.array.set(k === null ? o.c : o.c.subarray(C * k, C * k + C), C * m.count); m.count += n; };
  let bx = NaN, bz = NaN, todo = [], fresh = false, share = 1;
  function sort(x, z) {
    bx = x; bz = z; for (const m of levels) m.count = 0;
    for (const c of cells.values()) {
      if (!c.near.n) continue; const d = Math.hypot(c.x - x, c.z - z);
      if (d > LEAFY) { if (d < reach * (0.4 + 0.6 * share)) add(levels[2], c.far, null, c.far.n); continue; }
      const { n, at: p } = c.near; for (let k = 0; k < n; k++) add(levels[Math.hypot(p[2 * k] - x, p[2 * k + 1] - z) < FULL ? 0 : 1], c.near, k, 1);
    }
    for (const m of levels) for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; }
  }
  return {
    group, levels,
    // where one is, in the frame of the houses; ms: for how long to go on planting in this picture
    update(t, x, z, ms = 1.5) {
      mat.userData.u.uTime.value = t; const moved = !(Math.hypot(x - bx, z - bz) < 5);
      if (moved) { for (const [k, c] of cells) if (Math.hypot(c.x - x, c.z - z) > reach + 2 * CELL) cells.delete(k); todo = missing(x, z); }
      const t0 = performance.now(); while (todo.length && performance.now() - t0 < ms) { const [, i, j] = todo.shift(); fill(i, j); fresh = true; }
      if (moved || (fresh && (!todo.length || todo.length % 40 === 0))) { sort(x, z); fresh = false; }
    },
    // something new stands there (a ship that has landed): plant it again
    again() { cells.clear(); bx = NaN; },
    setDensity(k) { share = k; bx = NaN; },
    // over into another frame of the ground (town.js has the same); again: the houses count in that one from now on
    carry(M, Q, home) { group.position.applyMatrix4(M); group.quaternion.premultiply(Q); group.updateMatrixWorld(true); if (home) { group.position.set(0, 0, 0); group.quaternion.identity(); cells.clear(); bx = NaN; } },
    dispose() { for (const m of levels) { m.geometry.dispose(); m.dispose(); } mat.dispose(); },
  };
}
