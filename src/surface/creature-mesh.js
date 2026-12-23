// Bodies for the creatures: a skeleton dressed with overlapping muscles (tapered, squashed capsules) that melt into one
// distance field. The skin is the surface of that field, so a shoulder flows into the neck and a thigh into the flank
// without seams. Every vertex then learns which bones move it, and how deep it sits in a fold (ambient occlusion).
// No three.js in here: plain arrays in, plain arrays out, so that the tests can run it.

const FAR = 1e3;

// One muscle: from a (radius ra) to b (radius rb), stretched by w = [wx, wy, wz] about its middle; k = how softly it
// melts into what is already there; carve = cut it out instead. bone = index of the bone that carries it.
export function muscle(bone, a, b, ra, rb, { k = 0.05, w = null, carve = false } = {}) {
  return { bone, a, b, ra, rb, k, w, carve, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] };
}

// Signed distance (m, negative inside) from a point to a muscle; first-order exact for the stretched ones too.
export function distance(P, x, y, z) {
  const { a, b, ra, rb, w, m } = P;
  let ax = a[0], ay = a[1], az = a[2], bx = b[0], by = b[1], bz = b[2];
  let ix = 1, iy = 1, iz = 1;
  if (w) {
    ix = 1 / w[0]; iy = 1 / w[1]; iz = 1 / w[2];
    x = m[0] + (x - m[0]) * ix; y = m[1] + (y - m[1]) * iy; z = m[2] + (z - m[2]) * iz;
    ax = m[0] + (ax - m[0]) * ix; ay = m[1] + (ay - m[1]) * iy; az = m[2] + (az - m[2]) * iz;
    bx = m[0] + (bx - m[0]) * ix; by = m[1] + (by - m[1]) * iy; bz = m[2] + (bz - m[2]) * iz;
  }
  bx -= ax; by -= ay; bz -= az; x -= ax; y -= ay; z -= az;
  const L = bx * bx + by * by + bz * bz;
  let t = L > 1e-12 ? (x * bx + y * by + z * bz) / L : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  x -= bx * t; y -= by * t; z -= bz * t;
  const len = Math.sqrt(x * x + y * y + z * z), d = len - (ra + (rb - ra) * t);
  if (!w || len < 1e-9) return w ? d * Math.min(w[0], w[1], w[2]) : d;
  const gx = x / len * ix, gy = y / len * iy, gz = z / len * iz;
  return d / Math.sqrt(gx * gx + gy * gy + gz * gz);
}

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };

function boundsOf(P, pad) {
  const w = P.w ?? [1, 1, 1], r = Math.max(P.ra, P.rb), lo = [], hi = [];
  for (let c = 0; c < 3; c++) { lo.push(Math.min(P.a[c], P.b[c]) - r * w[c] - pad); hi.push(Math.max(P.a[c], P.b[c]) + r * w[c] + pad); }
  return [lo, hi];
}

// Sample the field of all muscles on a grid. reach: how far (m) from the skin the values stay valid.
function sampleField(muscles, lo, hi, cell, reach, shape) {
  const n = [0, 1, 2].map((c) => Math.ceil((hi[c] - lo[c]) / cell) + 1), [nx, ny, nz] = n;
  const d = new Float32Array(nx * ny * nz).fill(FAR);
  for (const P of [...muscles.filter((p) => !p.carve), ...muscles.filter((p) => p.carve)]) {
    const [bl, bh] = boundsOf(P, P.carve ? P.k + cell : Math.max(P.k, reach) + cell);
    const s = [0, 1, 2].map((c) => Math.max(0, Math.floor((bl[c] - lo[c]) / cell))), e = [0, 1, 2].map((c) => Math.min(n[c] - 1, Math.ceil((bh[c] - lo[c]) / cell)));
    for (let k = s[2]; k <= e[2]; k++) for (let j = s[1]; j <= e[1]; j++) {
      let i = s[0], q = i + nx * (j + ny * k);
      const y = lo[1] + j * cell, z = lo[2] + k * cell;
      for (; i <= e[0]; i++, q++) {
        const v = distance(P, lo[0] + i * cell, y, z);
        d[q] = P.carve ? -smin(-d[q], v, P.k) : smin(d[q], v, P.k);
      }
    }
  }
  if (shape) {
    for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) {
      if (Math.abs(d[q]) < reach) d[q] += shape(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
    }
  }
  const at = (x, y, z) => {
    const fx = (x - lo[0]) / cell, fy = (y - lo[1]) / cell, fz = (z - lo[2]) / cell;
    const i = Math.min(nx - 2, Math.max(0, Math.floor(fx))), j = Math.min(ny - 2, Math.max(0, Math.floor(fy))), k = Math.min(nz - 2, Math.max(0, Math.floor(fz)));
    const u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fy - j)), w = Math.min(1, Math.max(0, fz - k)), q = i + nx * (j + ny * k), Y = nx, Z = nx * ny;
    const a = d[q] + (d[q + 1] - d[q]) * u, b = d[q + Y] + (d[q + Y + 1] - d[q + Y]) * u;
    const c = d[q + Z] + (d[q + Z + 1] - d[q + Z]) * u, e = d[q + Y + Z] + (d[q + Y + Z + 1] - d[q + Y + Z]) * u;
    return (a + (b - a) * v) * (1 - w) + (c + (e - c) * v) * w;
  };
  return { d, n, lo, cell, at };
}

// Naive surface nets: one vertex per cell that the skin passes through, one quad per crossed grid edge.
function surfaceNets({ d, n: [nx, ny, nz], lo, cell }, keep) {
  const pos = [], idx = [], vert = new Int32Array(nx * ny * nz).fill(-1), Y = nx, Z = nx * ny;
  const corner = [0, 1, Y, Y + 1, Z, Z + 1, Z + Y, Z + Y + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = i + Y * j + Z * k;
    let neg = 0;
    for (let c = 0; c < 8; c++) if (d[q + corner[c]] < 0) neg++;
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of edges) {
      const da = d[q + corner[a]], db = d[q + corner[b]];
      if ((da < 0) === (db < 0)) continue;
      const t = da / (da - db);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++;
    }
    vert[q] = pos.length / 3;
    pos.push(lo[0] + (i + sx / m) * cell, lo[1] + (j + sy / m) * cell, lo[2] + (k + sz / m) * cell);
  }
  const tri = (a, b, c) => { if (!keep || keep((pos[3 * a] + pos[3 * b] + pos[3 * c]) / 3, (pos[3 * a + 1] + pos[3 * b + 1] + pos[3 * c + 1]) / 3, (pos[3 * a + 2] + pos[3 * b + 2] + pos[3 * c + 2]) / 3)) idx.push(a, b, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = i + Y * j + Z * k, in0 = d[q] < 0;
    for (const [s, u, v] of [[1, Y, Z], [Y, Z, 1], [Z, 1, Y]]) {
      if (in0 === (d[q + s] < 0)) continue;
      const a = vert[q - u - v], b = vert[q - v], c = vert[q], e = vert[q - u];
      if (a < 0 || b < 0 || c < 0 || e < 0) continue;
      if (in0) { tri(a, b, c); tri(a, c, e); } else { tri(a, c, b); tri(a, e, c); }
    }
  }
  return { pos, idx };
}

// Drop the vertices that no triangle uses.
function compact({ pos, idx }) {
  const map = new Int32Array(pos.length / 3).fill(-1), out = [];
  const index = idx.map((v) => { if (map[v] < 0) { map[v] = out.length / 3; out.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); } return map[v]; });
  return { pos: out, idx: index };
}

// The skin of a body. nBones: number of bones; fine: a box { lo, hi } (the head) meshed at half the cell size.
// ref: the cell size that sets how far shade and the softness of the joints reach (so that a finer skin bends alike).
// Returns { position, normal, index, ao, skinIndex, skinWeight } as typed arrays.
export function buildSkin({ muscles, nBones, cell, fine = null, fineCell = cell / 2, shape = null, weigh = null, soft = 1, ref = cell }) {
  const reach = Math.max(cell * 6, ref * 5.2), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const P of muscles) if (!P.carve) { const [l, h] = boundsOf(P, cell * 3); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], l[c]); hi[c] = Math.max(hi[c], h[c]); } }
  const inFine = fine && ((x, y, z, p) => x > fine.lo[0] - p && x < fine.hi[0] + p && y > fine.lo[1] - p && y < fine.hi[1] + p && z > fine.lo[2] - p && z < fine.hi[2] + p);
  const parts = [], F = sampleField(muscles, lo, hi, cell, reach, shape);
  parts.push([compact(surfaceNets(F, fine && ((x, y, z) => !inFine(x, y, z, 0)))), F]);
  if (fine) {
    const c2 = fineCell, pad = cell * 2.5, l = fine.lo.map((v, c) => Math.max(lo[c], v - pad)), h = fine.hi.map((v, c) => Math.min(hi[c], v + pad));
    const G = sampleField(muscles, l, h, c2, reach, shape);
    parts.push([compact(surfaceNets(G, (x, y, z) => inFine(x, y, z, cell * 0.8))), G]);
  }
  const position = [], normal = [], index = [], ao = [];
  for (const [{ pos, idx }, G] of parts) {
    const base = position.length / 3, e = G.cell * 0.9;
    for (let v = 0; v < pos.length; v += 3) {
      let x = pos[v], y = pos[v + 1], z = pos[v + 2], gx, gy, gz;
      for (let it = 0; it < 2; it++) {      // the way out of the body, and one step onto the exact surface
        gx = G.at(x + e, y, z) - G.at(x - e, y, z); gy = G.at(x, y + e, z) - G.at(x, y - e, z); gz = G.at(x, y, z + e) - G.at(x, y, z - e);
        const l = Math.hypot(gx, gy, gz) || 1, s = Math.max(-0.5, Math.min(0.5, G.at(x, y, z) / l * 2 * e / cell)) * cell * 0.5; gx /= l; gy /= l; gz /= l;
        if (it === 0) { x -= gx * s; y -= gy * s; z -= gz * s; }
      }
      let occ = 0;
      for (const [h, w] of [[1.5, 0.4], [3, 0.35], [5, 0.25]]) { const r = h * (G === F ? ref : ref * fineCell / cell); occ += w * Math.max(0, 1 - Math.max(0, G.at(x + gx * r, y + gy * r, z + gz * r)) / r); }
      position.push(x, y, z); normal.push(gx, gy, gz); ao.push(1 - Math.min(0.72, occ * 1.05));
    }
    for (const i of idx) index.push(i + base);
  }
  // bone weights: close muscles win, then the weights are smoothed along the skin so that joints bend instead of folding
  const nV = position.length / 3, solid = muscles.filter((p) => !p.carve), W = new Float32Array(nV * nBones), T = new Float32Array(solid.length);
  const size = solid.map((p) => (Math.hypot(p.a[0] - p.b[0], p.a[1] - p.b[1], p.a[2] - p.b[2]) / 2 + Math.max(p.ra, p.rb)) * Math.max(1, ...(p.w ?? [1])));
  for (let v = 0; v < nV; v++) {
    const x = position[3 * v], y = position[3 * v + 1], z = position[3 * v + 2];
    let dm = 1e9;
    for (let p = 0; p < solid.length; p++) {
      const o = size[p], dx = x - solid[p].m[0], dy = y - solid[p].m[1], dz = z - solid[p].m[2], far = Math.sqrt(dx * dx + dy * dy + dz * dz) - o;
      T[p] = far > dm + 8 * ref ? 1e3 : distance(solid[p], x, y, z); if (T[p] < dm) dm = T[p];      // too far away to matter
    }
    let sum = 0;
    for (let p = 0; p < solid.length; p++) {
      if (T[p] > 999) continue;
      const w = Math.exp(-(T[p] - dm) / (0.3 * Math.min(solid[p].ra, solid[p].rb) + 0.6 * ref)), q = v * nBones + solid[p].bone;
      if (w > W[q]) { sum += w - W[q]; W[q] = w; }
    }
    for (let b = 0; b < nBones; b++) W[v * nBones + b] /= sum;
  }
  // neighbours along the skin, each once per direction
  const rounds = Math.min(16, Math.round(soft * 4 * (ref / cell) ** 2)), from = new Uint32Array(nV + 1), S = new Float32Array(nBones);
  for (const v of index) from[v + 1]++;
  for (let v = 0; v < nV; v++) from[v + 1] += from[v];
  const next = new Uint32Array(index.length), fill = from.slice();
  for (let i = 0; i < index.length; i += 3) for (let e = 0; e < 3; e++) next[fill[index[i + e]]++] = index[i + (e + 1) % 3];
  // which bones matter at all around a vertex: nearly always fewer than eight of fifty
  const used = Array.from({ length: nV }, (_, v) => { const u = []; for (let b = 0; b < nBones; b++) if (W[v * nBones + b] > 0.004) u.push(b); else W[v * nBones + b] = 0; return u; });
  for (let r = 0; r < rounds; r++) for (let v = 0; v < nV; v++) {
    const n = from[v + 1] - from[v]; if (!n) continue;
    const mine = used[v], o = v * nBones; for (const b of mine) S[b] = 0;
    for (let i = from[v]; i < from[v + 1]; i++) { const w = next[i], q = w * nBones; for (const b of used[w]) { if (W[o + b] === 0 && !mine.includes(b)) { mine.push(b); S[b] = 0; } S[b] += W[q + b]; } }
    for (const b of mine) W[o + b] = 0.4 * W[o + b] + 0.6 * S[b] / n;
  }
  const skinIndex = new Uint16Array(nV * 4), skinWeight = new Float32Array(nV * 4);
  for (let v = 0; v < nV; v++) {
    const w = W.subarray(v * nBones, (v + 1) * nBones);
    weigh?.(position[3 * v], position[3 * v + 1], position[3 * v + 2], w);
    let sum = 0;
    for (let s = 0; s < 4; s++) {
      let best = 0, bw = 0;
      for (let b = 0; b < nBones; b++) if (w[b] > bw) { bw = w[b]; best = b; }
      skinIndex[4 * v + s] = best; skinWeight[4 * v + s] = bw; sum += bw; w[best] = 0;
    }
    for (let s = 0; s < 4; s++) skinWeight[4 * v + s] /= sum || 1;
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), index, ao: new Float32Array(ao), skinIndex, skinWeight };
}
