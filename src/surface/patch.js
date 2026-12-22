// Works out pieces of a planet's ground as grids of points: level k has a point every 2^k metres, always at the same
// places of its frame, so that a piece that moves along keeps the points it had. Every point also knows where it would be
// on the next coarser grid; the picture glides from one to the other (clipmap.js). Runs in a worker (ground-worker.js) or,
// where there is none, in the page.
import { smooth } from './noise.js';

const T = 256, MASK = T - 1;
export const sizeOf = (k) => 2 ** k;

export function createPatches(field, frame, sunDir = null) {
  const levels = new Map(), u = [0, 0, 0], hl = sunDir ? Math.hypot(sunDir[0], sunDir[2]) : 0;
  const shaded = sunDir && sunDir[1] > -0.05 && sunDir[1] < 0.93 && hl > 0.05, elev = shaded ? sunDir[1] / hl : 0, sx = shaded ? sunDir[0] / hl : 0, sz = shaded ? sunDir[2] / hl : 0;
  const level = (k) => {
    let l = levels.get(k);
    if (!l) levels.set(k, l = { k, c: sizeOf(k), i: new Int32Array(T * T).fill(1 << 30), j: new Int32Array(T * T), h: new Float32Array(T * T), y: new Float32Array(T * T), w: new Float32Array(T * T), sh: new Float32Array(T * T) });
    return l;
  };
  // index of a point in its level's store, worked out if it is new. h: height above the bare globe, y: in the frame,
  // w: height above open water (big where there is none)
  function at(l, i, j) {
    const p = (j & MASK) * T + (i & MASK);
    if (l.i[p] === i && l.j[p] === j) return p;
    const x = i * l.c, z = j * l.c, s = frame.sag(x, z); frame.place(x, s, z, u);
    const n = Math.hypot(u[0], u[1], u[2]); u[0] /= n; u[1] /= n; u[2] /= n;
    const h = field.height(u, l.c * 0.6), w = field.water(u);
    l.i[p] = i; l.j[p] = j; l.h[p] = h; l.w[p] = w === null ? 1e4 : h - w; l.y[p] = s + (w === null ? h : Math.max(h, w)); l.sh[p] = -1;
    return p;
  }
  // share of the sun the hills around let through
  function shade(l, p, i, j) {
    if (!shaded) return 1;
    if (l.sh[p] >= 0) return l.sh[p];
    const x = i * l.c, z = j * l.c, y = l.y[p]; let top = -1;
    for (let t = l.c * 2.5, k = l.k; t < 60000; t *= 1.45) {
      while (sizeOf(k + 1) < t / 5) k++;
      const q = level(k), px = (x + sx * t) / q.c, pz = (z + sz * t) / q.c, a = Math.floor(px), b = Math.floor(pz), f = px - a, g = pz - b;
      const h = (q.y[at(q, a, b)] * (1 - f) + q.y[at(q, a + 1, b)] * f) * (1 - g) + (q.y[at(q, a, b + 1)] * (1 - f) + q.y[at(q, a + 1, b + 1)] * f) * g;
      top = Math.max(top, (h - y) / t);
      if ((9000 - y) / t < elev && top < elev - 0.02) break;
    }
    return (l.sh[p] = smooth(-0.02, 0.02, elev - top));
  }
  const N = [0, 0, 0];
  function normal(l, i, j) {
    const c = 2 * l.c, dx = l.y[at(l, i - 1, j)] - l.y[at(l, i + 1, j)], dz = l.y[at(l, i, j - 1)] - l.y[at(l, i, j + 1)], n = Math.hypot(dx, c, dz);
    N[0] = dx / n; N[1] = c / n; N[2] = dz / n;
  }
  return {
    // the grid of (2m + 1)^2 points of level k round the point (ci, cj), both even. Arrays, point by point, row by row:
    // place: x, height, z (metres from the middle one; height: in the frame), normal, coarse: normal and height on
    // the next grid, more: height above water or how molten, height above the globe, share of sun
    build(k, ci, cj, m, lava) {
      const n = 2 * m + 1, l = level(k), up = level(k + 1), place = new Float32Array(3 * n * n), nor = new Float32Array(3 * n * n), coarse = new Float32Array(4 * n * n), more = new Float32Array(3 * n * n);
      for (let b = 0, v = 0; b < n; b++) for (let a = 0; a < n; a++, v++) {
        const i = ci + a - m, j = cj + b - m, p = at(l, i, j);
        place[3 * v] = (a - m) * l.c; place[3 * v + 1] = l.y[p]; place[3 * v + 2] = (b - m) * l.c;
        normal(l, i, j); nor[3 * v] = N[0]; nor[3 * v + 1] = N[1]; nor[3 * v + 2] = N[2];
        let hot = l.w[p]; if (lava) { const x = i * l.c, z = j * l.c; frame.place(x, frame.sag(x, z), z, u); hot = l.c < 40 ? field.glow(u) : 0; }
        more[3 * v] = Math.max(-1e4, hot); more[3 * v + 1] = l.h[p]; more[3 * v + 2] = shade(l, p, i, j);
        if (!(i & 1) && !(j & 1)) { const q = at(up, i >> 1, j >> 1); normal(up, i >> 1, j >> 1); coarse[4 * v] = N[0]; coarse[4 * v + 1] = N[1]; coarse[4 * v + 2] = N[2]; coarse[4 * v + 3] = up.y[q]; }
      }
      // between the coarser grid's points: halfway along the edges its triangles have there (the diagonal runs from
      // the corner with the smaller x and larger z to the one across, as in clipmap.js)
      for (let b = 0, v = 0; b < n; b++) for (let a = 0; a < n; a++, v++) {
        if (!(a & 1) && !(b & 1)) continue;
        const p = (a & 1) && (b & 1) ? v + n - 1 : a & 1 ? v - 1 : v - n, q = (a & 1) && (b & 1) ? v - n + 1 : a & 1 ? v + 1 : v + n;
        for (let e = 0; e < 4; e++) coarse[4 * v + e] = (coarse[4 * p + e] + coarse[4 * q + e]) / 2;
      }
      return { place, normal: nor, coarse, more };
    },
    forget() { levels.clear(); },
  };
}
