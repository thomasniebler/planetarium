// Gravity between many particles after Barnes and Hut (1986): particles far away are taken together. No drawing, no
// browser: runs in the worker, in the tests, and its nodes go to the graphics card as they are (tracers.js).
//
// The nodes lie in the order of a walk through the tree. Node i:
//   A[4i..]: centre of mass x, y, z, and mass
//   B[4i..]: squared distance from which it counts as one point (negative: a particle, always), the node after its
//            branch, kind of particle (-1: a cell), galaxy (of a cell: how many particles are in it)
// So a walk needs no stack: far enough away, add it and jump behind its branch; otherwise go on with the next node.
const LEAF = 8;

export class Tree {
  constructor(max, { eps = 0.5, theta = 0.8 } = {}) {
    this.eps2 = eps * eps; this.theta = theta; this.max = max; this.n = 0;
    this.order = Int32Array.from({ length: max }, (_, i) => i);
    this.tmp = new Int32Array(max); this.oct = new Uint8Array(max);
    this.cap = Math.ceil(1 + 1.5 * max / 1024) * 1024;      // whole rows of a texture 1024 wide
    this.A = new Float32Array(4 * this.cap); this.B = new Float32Array(4 * this.cap);
  }
  // other arrays to write into (they travel between workers)
  use(A, B) { this.A = A; this.B = B; }

  build(pos, mass, kind = null, gal = null) {
    const n = mass.length;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 3 * n; i++) { const v = pos[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (!Number.isFinite(lo + hi)) throw new Error('a particle has left the numbers');
    this.pos = pos; this.mass = mass; this.kind = kind; this.gal = gal; this.n = 0;
    const c = (lo + hi) / 2;
    this.cell(0, n, c, c, c, (hi - lo) / 2 * 1.0001 + 1e-9, 0);
    return this.n;
  }

  particle(p) {
    const { A, B, pos, mass } = this, i = this.n++, o = 4 * i;
    A[o] = pos[3 * p]; A[o + 1] = pos[3 * p + 1]; A[o + 2] = pos[3 * p + 2]; A[o + 3] = mass[p];
    B[o] = -1; B[o + 1] = i + 1; B[o + 2] = this.kind ? this.kind[p] : 0; B[o + 3] = this.gal ? this.gal[p] : 0;
  }

  // particles order[a..b) lie in the cube round (cx, cy, cz)
  cell(a, b, cx, cy, cz, half, depth) {
    const { pos, mass, order, tmp, oct } = this;
    if (b - a === 1) { this.particle(order[a]); return; }
    if (this.n + (b - a) + 1 > this.cap) throw new Error('tree is full');
    const me = this.n++;
    let m = 0, x = 0, y = 0, z = 0;
    for (let k = a; k < b; k++) { const p = order[k], q = mass[p]; m += q; x += q * pos[3 * p]; y += q * pos[3 * p + 1]; z += q * pos[3 * p + 2]; }
    if (m > 0) { x /= m; y /= m; z /= m; } else { x = cx; y = cy; z = cz; }
    if (b - a <= LEAF || depth > 40) for (let k = a; k < b; k++) this.particle(order[k]);
    else {
      const count = [0, 0, 0, 0, 0, 0, 0, 0], start = [0, 0, 0, 0, 0, 0, 0, 0];
      for (let k = a; k < b; k++) {
        const p = 3 * order[k], o = (pos[p] > cx ? 1 : 0) | (pos[p + 1] > cy ? 2 : 0) | (pos[p + 2] > cz ? 4 : 0);
        oct[k] = o; count[o]++; tmp[k] = order[k];
      }
      for (let o = 1; o < 8; o++) start[o] = start[o - 1] + count[o - 1];
      const at = start.slice();
      for (let k = a; k < b; k++) order[a + at[oct[k]]++] = tmp[k];
      const h = half / 2;
      for (let o = 0; o < 8; o++) if (count[o]) this.cell(a + start[o], a + start[o] + count[o], cx + (o & 1 ? h : -h), cy + (o & 2 ? h : -h), cz + (o & 4 ? h : -h), h, depth + 1);
    }
    const { A, B } = this, o = 4 * me;
    // seen from inside the cube, or from close by, a cell is never one point; the offset of its centre of mass counts (Barnes 1994)
    const reach = 2 * half / this.theta + Math.hypot(x - cx, y - cy, z - cz);
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = m;
    B[o] = reach * reach; B[o + 1] = this.n; B[o + 2] = -1; B[o + 3] = b - a;
  }
}

// The pull (without G) of a tree at one place, into out[o..]: acceleration x, y, z and potential. tracers.js does the same for the stars on the graphics card
export function pullAt(A, B, n, eps2, x, y, z, out, o) {
  let ax = 0, ay = 0, az = 0, phi = 0;
  for (let j = 0; j < n;) {
    const q = 4 * j, dx = A[q] - x, dy = A[q + 1] - y, dz = A[q + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > B[q]) {
      const i2 = 1 / (d2 + eps2), mi = A[q + 3] * Math.sqrt(i2), f = mi * i2;
      ax += f * dx; ay += f * dy; az += f * dz; phi -= mi;
      j = B[q + 1];
    } else j++;
  }
  out[o] = ax; out[o + 1] = ay; out[o + 2] = az; out[o + 3] = phi;
}

// The same, every pair by itself: what the tree is measured against
export function pullPairs(pos, mass, eps2, out) {
  const n = mass.length;
  out.fill(0);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const dx = pos[3 * j] - pos[3 * i], dy = pos[3 * j + 1] - pos[3 * i + 1], dz = pos[3 * j + 2] - pos[3 * i + 2];
    const i2 = 1 / (dx * dx + dy * dy + dz * dz + eps2), i1 = Math.sqrt(i2), f = i1 * i2, a = mass[j] * f, b = mass[i] * f;
    out[4 * i] += a * dx; out[4 * i + 1] += a * dy; out[4 * i + 2] += a * dz; out[4 * i + 3] -= mass[j] * i1;
    out[4 * j] -= b * dx; out[4 * j + 1] -= b * dy; out[4 * j + 2] -= b * dz; out[4 * j + 3] -= mass[i] * i1;
  }
}
