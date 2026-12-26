// What is planted in rows on the mapped land (land.js): vines (vines.js) and crops (crops.js). Each square of land is planted once, as
// pieces of rows in three stages: in full near by, plainer, and three pieces as one far away.
import * as THREE from 'three';
import { forestMaterial } from '../surface/trees.js';

const CELL = 48, O = 16, C = 3;                    // m: a square; numbers of a matrix and of a colour
export const LEAF = [0.632, 0.61];                 // a spot in the middle of a leaf in the picture of the twigs

// at: the place seen from the site (data.js placeAt); H: ground height there; free(x, z): may something stand there; kind: of the
// land; gap, step: metres between rows and along them; full, leafy, reach: how far the stages go; sorts: three shapes each, step,
// step and 3 * step long (x), rows are gap apart (z); sort(X, Z, row, number, dice): { sort, high, tint } or null for a hole;
// area: the pieces cover the ground, and lean both ways with it. Or, instead of kind and sort: pieces(x0, z0, x1, z1, put) calls
// put({ x, z, c, s, n, len: m }, { sort, high, tint }, key) for each piece in a rectangle; three neighbours with one key are one far away
export function createRows({ at, H, free, windK, ground, cloudU, reach = 520, shadows = true, kind, gap, step, full, leafy, sorts, sort: choose, area = false, pieces = null }) {
  const { place: { land }, ox, oz } = at, group = new THREE.Group(), mat = forestMaterial(windK, ground, cloudU), cells = new Map(), per = (r, a) => Math.ceil(Math.PI * r * r / a * 1.1);
  const caps = [per(full + 6, gap * step), per(leafy + CELL, gap * step), per(reach, gap * step * 3)], levels = sorts.map((l) => l.map((g, k) => {
    const m = new THREE.InstancedMesh(g, mat, caps[k]); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(C * caps[k]), C); m.count = 0; m.frustumCulled = false; m.castShadow = shadows && k < 2 && !area; m.receiveShadow = shadows; group.add(m); return m;
  }));
  // a piece from one end to the other, following the ground
  function put(out, p, half, shrink = 1) {
    const { x, z, c, s, q } = p, a = H(x - c * half, z - s * half), b = H(x + c * half, z + s * half), w = gap / 2, across = area ? (H(x - s * w, z + c * w) - H(x + s * w, z - c * w)) / gap : 0;
    out.m.push(c * shrink, (b - a) / (2 * half) * shrink, s * shrink, 0, 0, q.high, 0, 0, -s, across, c, 0, x, (a + b) / 2, z, 1); out.c.push(...q.tint); out.at.push(x, z);
  }
  const none = () => ({ m: [], c: [], at: [] }), pack = (o) => ({ n: o.at.length / 2, m: new Float32Array(o.m), c: new Float32Array(o.c), at: o.at });
  function fill(i, j) {
    const x0 = i * CELL + ox, z0 = j * CELL + oz, near = sorts.map(none), far = sorts.map(none), g = new Map(), h = step / 2, e = area ? h : h + 0.6, w = area ? gap / 2 : 0;
    if (pieces) pieces(x0, z0, x0 + CELL, z0 + CELL, (at, q, key) => {
      const x = at.x - ox, z = at.z - oz; if (!free(x, z)) return; const p = { ...at, x, z, q, k: at.len / step }; put(near[q.sort], p, at.len / 2, p.k); if (!g.has(key)) g.set(key, []); g.get(key).push(p);
    });
    else land.rows(kind, x0, z0, x0 + CELL, z0 + CELL, gap, step, (X, Z, c, s, row, n, d, v) => {
      const x = X - ox, z = Z - oz; if (land.at(X + c * e, Z + s * e) !== v || land.at(X - c * e, Z - s * e) !== v || (w && (land.at(X - s * w, Z + c * w) !== v || land.at(X + s * w, Z - c * w) !== v))) return;
      if (!free(x, z) || !free(x + c * h, z + s * h) || !free(x - c * h, z - s * h)) return; const q = choose(X, Z, row, n, d, v); if (!q) return;
      const p = { x, z, c, s, n, q, k: 1 }, k = `${v},${row},${Math.floor(n / 3)},${q.sort}`; put(near[q.sort], p, h); if (!g.has(k)) g.set(k, []); g.get(k).push(p);
    });
    // three in a row as one, the rest one by one
    for (const l of g.values()) if (l.length === 3) { const p = l.sort((a, b) => a.n - b.n)[1]; put(far[p.q.sort], p, 1.5 * step * p.k, p.k); } else for (const p of l) put(far[p.q.sort], p, h * p.k, p.k / 3);
    cells.set(`${i},${j}`, { x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, any: g.size > 0, near: near.map(pack), far: far.map(pack) });
  }
  // squares that are still missing round (x, z), nearest first
  function missing(x, z) {
    const out = [], n = Math.ceil(reach / CELL); for (let i = Math.floor(x / CELL) - n; i <= x / CELL + n; i++) for (let j = Math.floor(z / CELL) - n; j <= z / CELL + n; j++) { const d = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z); if (d < reach && !cells.has(`${i},${j}`)) out.push([d, i, j]); }
    return out.sort((a, b) => a[0] - b[0]);
  }
  const add = (m, o, k, n) => { if (m.count + n > m.instanceMatrix.count) return; m.instanceMatrix.array.set(k === null ? o.m : o.m.subarray(O * k, O * k + O), O * m.count); m.instanceColor.array.set(k === null ? o.c : o.c.subarray(C * k, C * k + C), C * m.count); m.count += n; };
  let bx = NaN, bz = NaN, todo = [], fresh = false, share = 1;
  function sort(x, z) {
    bx = x; bz = z; for (const l of levels) for (const m of l) m.count = 0;
    for (const c of cells.values()) {
      if (!c.any) continue; const d = Math.hypot(c.x - x, c.z - z);
      levels.forEach((l, i) => {
        if (d > leafy) { if (d < reach * (0.4 + 0.6 * share)) add(l[2], c.far[i], null, c.far[i].n); return; }
        const { n, at: p } = c.near[i]; for (let k = 0; k < n; k++) add(l[Math.hypot(p[2 * k] - x, p[2 * k + 1] - z) < full ? 0 : 1], c.near[i], k, 1);
      });
    }
    for (const l of levels) for (const m of l) for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; }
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
    // the streets have arrived: plant again, and leave them out
    again() { cells.clear(); bx = NaN; },
    // something has changed at (x, z)
    mend(x, z) { cells.delete(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`); bx = NaN; },
    setDensity(k) { share = k; bx = NaN; },
    // over into another frame of the ground (as in town.js); home: the houses count in that one from now on
    carry(M, Q, home) { group.position.applyMatrix4(M); group.quaternion.premultiply(Q); group.updateMatrixWorld(true); if (home) { group.position.set(0, 0, 0); group.quaternion.identity(); cells.clear(); bx = NaN; } },
    dispose() { for (const l of levels) for (const m of l) { m.geometry.dispose(); m.dispose(); } mat.dispose(); },
  };
}
