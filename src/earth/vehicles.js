// What drives, rolls and floats: bodies lofted from cross-sections, with windows, lamps and wheels drawn or added on.
// Every kind is one geometry, drawn once for all of its kind; the paint is each one's own. Makes are invented.
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';

// aLook.x: 0 paint, 1 glass, 2 rubber and black parts, 3 lamps in front, 4 tail lamps, 5 metal, 6 windows in a band (drawn), 7 white, 8 wood, 9 second colour;
// aLook.yz: where along the side a window band lies (metres); aLook.w: the radius of the wheel a vertex belongs to, 0: none; aHub: its axle (y, z)
class Mould {
  constructor() { this.p = []; this.n = []; this.l = []; this.h = []; this.i = []; }
  v(p, n, look, u = 0, w = 0, r = 0, hy = 0, hz = 0) { this.p.push(...p); this.n.push(...n); this.l.push(look, u, w, r); this.h.push(hy, hz); return this.p.length / 3 - 1; }
  // a box from corner to corner; taper: how much narrower and shorter the top is
  box(a, b, look, taper = [0, 0]) {
    const c = [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2], q = (x, y, z) => [c[0] + (x - c[0]) * (y === b[1] ? 1 - taper[0] : 1), y, c[2] + (z - c[2]) * (y === b[1] ? 1 - taper[1] : 1)], [x, y, z] = a, [X, Y, Z] = b;
    for (const f of [[[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], [[X, y, z], [x, y, z], [x, Y, z], [X, Y, z]], [[X, y, Z], [X, y, z], [X, Y, z], [X, Y, Z]], [[x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z]], [[x, Y, Z], [X, Y, Z], [X, Y, z], [x, Y, z]], [[x, y, z], [X, y, z], [X, y, Z], [x, y, Z]]]) {
      const P = f.map((k) => q(...k)), n = new THREE.Vector3(...P[1]).sub(new THREE.Vector3(...P[0])).cross(new THREE.Vector3(...P[3]).sub(new THREE.Vector3(...P[0]))).normalize().toArray(), o = P.map((k) => this.v(k, n, look, k[2], k[1])); this.i.push(o[0], o[1], o[2], o[0], o[2], o[3]);
    }
  }
  // rings: [{ z, pts: [[x, y] ...from the middle of the floor up the right side to the middle of the roof], look: [per point] }] mirrored to the left side
  loft(rings, caps = true) {
    const m = rings[0].pts.length;
    for (const s of [1, -1]) {
      const id = rings.map((r) => r.pts.map(([x, y]) => [s * x, y, r.z])), N = (i, j) => { const a = id[Math.min(rings.length - 1, i + 1)][j], b = id[Math.max(0, i - 1)][j], c = id[i][Math.min(m - 1, j + 1)], d = id[i][Math.max(0, j - 1)], u = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]), w = new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2]); return w.cross(u).multiplyScalar(s).normalize(); };
      for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < m; j++) {
        const look = rings[i].look?.[j] ?? 0, q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => { const n = N(a, b); if (j === m - 2 && b === m - 1) n.set(0, 1, 0); return this.v(id[a][b], n.toArray(), look, id[a][b][2], id[a][b][1]); });
        if (s > 0) this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); else this.i.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
      if (caps) for (const [i, d] of [[0, -1], [rings.length - 1, 1]]) { const c = this.v([0, id[i].reduce((a, p) => a + p[1], 0) / m, rings[i].z], [0, 0, d], rings[i].cap ?? 0, rings[i].z, 1), o = id[i].map((p) => this.v(p, [0, 0, d], rings[i].cap ?? 0, rings[i].z, p[1])); for (let j = 0; j + 1 < m; j++) { if ((d > 0) === (s > 0)) this.i.push(c, o[j], o[j + 1]); else this.i.push(c, o[j + 1], o[j]); } }
    }
  }
  wheel(x, z, r, w = 0.2, segs = 16) {
    const s = Math.sign(x), ring = (q, y, nx, look) => Array.from({ length: segs + 1 }, (_, k) => { const a = k / segs * Math.PI * 2; return this.v([x + s * q, r + Math.sin(a) * y, z + Math.cos(a) * y], nx ? [s, 0, 0] : [0, Math.sin(a), Math.cos(a)], look, 0, 0, r, r, z); });
    const join = (a, b) => { for (let k = 0; k < segs; k++) this.i.push(a[k], a[k + 1], b[k], a[k + 1], b[k + 1], b[k]); };
    join(ring(-w / 2, r, 0, 2), ring(w / 2, r, 0, 2)); join(ring(w / 2, r, 1, 2), ring(w / 2, r * 0.68, 1, 2)); join(ring(w / 2 - 0.015, r * 0.68, 1, 5), ring(w / 2 - 0.03, r * 0.12, 1, 5)); join(ring(w / 2 - 0.02, r * 0.16, 1, 5), ring(w / 2 - 0.02, 0.001, 1, 5));
  }
  cylinder(a, b, r0, r1, look, segs = 10) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), t = B.clone().sub(A).normalize(), u = new THREE.Vector3(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize(), w = t.clone().cross(u), rows = [[A, r0], [B, r1]].map(([c, r]) => Array.from({ length: segs + 1 }, (_, k) => { const q = k / segs * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(q)).addScaledVector(w, Math.sin(q)); return this.v(c.clone().addScaledVector(n, r).toArray(), n.toArray(), look); }));
    for (let k = 0; k < segs; k++) this.i.push(rows[0][k], rows[0][k + 1], rows[1][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]);
    const c = this.v(b, t.toArray(), look), rim = rows[1].map((q) => this.v(this.p.slice(3 * q, 3 * q + 3), t.toArray(), look)); for (let k = 0; k < segs; k++) this.i.push(c, rim[k], rim[k + 1]);
  }
  done() {
    const g = new THREE.BufferGeometry(), P = this.p, N = this.n, I = this.i;
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]], e = (i, j, q) => P[i + q] - P[j + q], X = [e(b, a, 1) * e(c, a, 2) - e(b, a, 2) * e(c, a, 1), e(b, a, 2) * e(c, a, 0) - e(b, a, 0) * e(c, a, 2), e(b, a, 0) * e(c, a, 1) - e(b, a, 1) * e(c, a, 0)]; if (X[0] * (N[a] + N[b] + N[c]) + X[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + X[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) [I[t + 1], I[t + 2]] = [I[t + 2], I[t + 1]]; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aLook', new THREE.Float32BufferAttribute(this.l, 4)); g.setAttribute('aHub', new THREE.Float32BufferAttribute(this.h, 2)); g.setIndex(I); return g;
  }
}
const lerp = (a, b, t) => a + (b - a) * t, at = (k, z) => { let i = 0; while (i < k.length - 2 && z > k[i + 1][0]) i++; const [a, u] = k[i], [b, v] = k[i + 1], t = Math.min(1, Math.max(0, (z - a) / (b - a))), s = t * t * (3 - 2 * t); return lerp(u, v, s); };

// a car: outlines from the side (z from the tail to the nose, height) for bonnet and roof, and from above (half width)
function car({ L, W, belt, roof, wide, wheelR = 0.32, axles, glass, pillars, low = 0.2 }, far = false) {
  const m = new Mould(), rings = [], n = far ? 14 : 34;
  for (let i = 0; i <= n; i++) {
    const z = -L / 2 + L * i / n, b = at(belt, z), r = Math.max(b + 0.004, at(roof, z)), w = at(wide, z) * W / 2, cab = r > b + 0.12, tw = w * (cab ? 0.76 : 0.88), y0 = low + 0.12 * Math.max(0, Math.abs(z) / (L / 2) - 0.86) / 0.14;
    const arch = Math.max(0, ...axles.map((a) => { const d = Math.abs(z - a); return d < wheelR * 1.17 ? Math.sqrt((wheelR * 1.17) ** 2 - d * d) + wheelR - y0 : 0; })), y1 = y0 + arch;
    const inGlass = cab && z > glass[0] && z < glass[1] && !pillars.some((p) => Math.abs(z - p) < 0.05), steep = Math.abs(at(roof, z + 0.05) - at(roof, z - 0.05)) > 0.028, front = z >= glass[1] - 0.02 && cab && steep, back = z <= Math.min(glass[0], -L / 2 + 0.9) + 0.02 && z > -L / 2 + 0.06 && cab && steep;
    rings.push({ z, pts: [[0, y0], [w * 0.82, y0], [w * 0.97, Math.max(y1, y0 + 0.02)], [w, Math.max(y1 + 0.02, lerp(y0, b, 0.55))], [w * 0.985, b - 0.05], [w * 0.95, b], [lerp(w * 0.95, tw, 0.88), lerp(b, r, 0.84)], [tw * 0.86, lerp(b, r, 0.965)], [tw * 0.45, r], [0, r + (cab ? 0.012 : 0.02)]],
      look: [2, 2, 0, 0, 0, inGlass ? 1 : 0, 0, front || back ? 1 : 0, front || back ? 1 : 0] });
  }
  m.loft(rings); const zf = L / 2, wf = at(wide, zf - 0.1) * W / 2, hf = at(belt, zf - 0.12);
  for (const s of [1, -1]) {
    m.box([s * wf * 0.62 - 0.17, hf - 0.2, zf - 0.16], [s * wf * 0.62 + 0.17, hf - 0.06, zf + 0.012], 3, [0.1, 0.1]); const wb = at(wide, -zf + 0.1) * W / 2, hb = at(belt, -zf + 0.1); m.box([s * wb * 0.78 - 0.11, hb - 0.3, -zf - 0.012], [s * wb * 0.78 + 0.11, hb - 0.12, -zf + 0.1], 4);
    const zm = glass[1] + 0.12, wm = at(wide, zm) * W / 2, hm = at(belt, zm); m.box([s * (wm + 0.09) - 0.09, hm + 0.02, zm - 0.06], [s * (wm + 0.09) + 0.09, hm + 0.14, zm + 0.04], 0);
    for (const a of axles) m.wheel(s * (W / 2 - 0.13), a, wheelR, 0.2, far ? 7 : 16);
  }
  m.box([-wf * 0.5, low + 0.12, zf - 0.02], [wf * 0.5, hf - 0.24, zf + 0.006], 2); m.box([-0.26, low + 0.2, zf], [0.26, low + 0.31, zf + 0.014], 7); m.box([-0.26, low + 0.32, -zf - 0.012], [0.26, low + 0.43, -zf], 7);
  return m.done();
}
export const MODELS = {
  hatch: (far) => car({ L: 4.1, W: 1.78, belt: [[-2.05, 0.86], [-1.7, 0.98], [0.8, 0.94], [1.6, 0.88], [1.95, 0.76], [2.05, 0.62]], roof: [[-2.05, 0.9], [-1.95, 1.1], [-1.35, 1.44], [-0.2, 1.48], [0.35, 1.42], [1.15, 0.95], [1.6, 0.88], [1.95, 0.76], [2.05, 0.62]], wide: [[-2.05, 0.86], [-1.6, 0.99], [1.3, 1], [2.05, 0.8]], axles: [-1.28, 1.3], glass: [-1.45, 0.42], pillars: [-0.42] }, far),
  estate: (far) => car({ L: 4.75, W: 1.84, belt: [[-2.38, 0.88], [-2.1, 0.98], [0.8, 0.94], [1.8, 0.88], [2.26, 0.74], [2.38, 0.6]], roof: [[-2.38, 0.92], [-2.28, 1.1], [-1.85, 1.42], [-0.5, 1.47], [0.3, 1.42], [1.2, 0.95], [1.8, 0.88], [2.26, 0.74], [2.38, 0.6]], wide: [[-2.38, 0.88], [-1.8, 0.99], [1.5, 1], [2.38, 0.78]], axles: [-1.42, 1.44], glass: [-1.9, 0.4], pillars: [-1.05, -0.32] }, far),
  van: (far) => car({ L: 5.5, W: 2.0, belt: [[-2.75, 1.0], [-2.5, 1.12], [1.6, 1.12], [2.2, 1.02], [2.75, 0.75]], roof: [[-2.75, 2.3], [-2.6, 2.42], [1.0, 2.44], [1.5, 2.25], [2.35, 1.12], [2.75, 0.75]], wide: [[-2.75, 0.96], [-2.3, 1], [2.0, 1], [2.75, 0.84]], axles: [-1.6, 1.75], glass: [0.75, 1.55], pillars: [], wheelR: 0.35 }, far),
  bus() {
    const m = new Mould(), L = 12, rings = []; for (const [z, w, top] of [[-6, 1.16, 2.9], [-5.85, 1.26, 3.02], [5.7, 1.26, 3.02], [5.95, 1.2, 2.95], [6, 1.1, 2.8]]) rings.push({ z, pts: [[0, 0.32], [w * 0.96, 0.32], [w, 0.5], [w, 1.05], [w * 0.99, 2.45], [w * 0.95, top - 0.14], [w * 0.8, top], [0, top + 0.02]], look: [2, 0, 0, 6, 0, 0, 0], cap: 0 }); m.loft(rings);
    m.box([-1.08, 0.95, 5.99], [1.08, 2.55, 6.03], 1); m.box([-0.95, 1.4, -6.03], [0.95, 2.4, -5.99], 1); m.box([-0.7, 2.6, 6.0], [0.7, 2.8, 6.035], 3); for (const s of [1, -1]) { m.box([s * 0.95 - 0.18, 0.55, 5.98], [s * 0.95 + 0.18, 0.72, 6.03], 3); m.box([s * 1.0 - 0.12, 0.9, -6.03], [s * 1.0 + 0.12, 1.25, -5.98], 4); for (const z of [-3.1, 3.3]) m.wheel(s * 1.12, z, 0.48, 0.3); } return m.done();
  },
  truck() {
    const m = new Mould(); m.box([-1.24, 0.95, -6.1], [1.24, 3.75, 3.1], 9); m.box([-0.55, 0.55, -6.1], [0.55, 0.95, 5.2], 2); m.box([-1.22, 0.6, 3.5], [1.22, 3.05, 5.75], 0, [0.03, 0.08]); m.box([-1.08, 1.75, 5.62], [1.08, 2.7, 5.74], 1); for (const s of [1, -1]) { m.box([s * 1.2 - 0.03, 1.75, 4.3], [s * 1.2 + 0.035, 2.6, 5.3], 1); m.box([s * 0.95 - 0.2, 0.75, 5.7], [s * 0.95 + 0.2, 0.95, 5.79], 3); m.box([s * 1.05 - 0.14, 0.8, -6.14], [s * 1.05 + 0.14, 0.95, -6.08], 4); for (const z of [4.6, 1.9, -3.2, -4.4]) m.wheel(s * 1.08, z, 0.48, 0.28); } return m.done();
  },
  // trains and trams: cars that are strung together. nose: a rounded front at +z
  ...Object.fromEntries([['ice', 24.8, 1.43, 3.75, 6], ['iceHead', 24.8, 1.43, 3.75, 6, 6.2], ['regional', 24.6, 1.4, 4.1, 6], ['regionalHead', 24.6, 1.4, 4.1, 6, 1.4], ['tram', 9.2, 1.2, 3.3, 6], ['tramHead', 9.2, 1.2, 3.3, 6, 1.1]].map(([name, L, W, H, look, nose = 0]) => [name, () => {
    const m = new Mould(), rings = [], y0 = name[0] === 't' ? 0.32 : 0.55, add = (z, k) => { const f = Math.sqrt(Math.max(0, 1 - k * k)), w = W * lerp(0.28, 1, Math.pow(f, 0.7)), top = lerp(y0 + 0.9, H, nose > 3 ? Math.pow(f, 1.15) : lerp(0.55, 1, Math.pow(f, 0.5))), b = Math.min(y0 + 1.15, lerp(y0, top, 0.42)), wt = Math.min(y0 + (H > 3.5 ? 1.95 : 1.95), lerp(b, top, 0.74)), front = k > 0.25 && k < 0.8, side = k === 0; rings.push({ z, pts: [[0, y0], [w * 0.9, y0], [w, y0 + 0.35 * f + 0.05], [w, b], [w * 0.985, wt], [w * 0.93, lerp(wt, top, 0.45)], [w * 0.66, lerp(wt, top, 0.92)], [0, top]], look: [2, 9, 9, side ? look : 0, front ? 1 : 0, front ? 1 : 0, front ? 1 : 0] }); };
    add(-L / 2 + 0.25, 0); if (nose) { add(L / 2 - nose, 0); for (let i = 1; i <= 12; i++) add(L / 2 - nose + nose * i / 12, i / 12 * 0.985); } else add(L / 2 - 0.25, 0); m.loft(rings); m.box([-W * 0.7, y0 + 0.3, -L / 2 - 0.02], [W * 0.7, H - 0.5, -L / 2 + 0.26], 2); if (!nose) m.box([-W * 0.7, y0 + 0.3, L / 2 - 0.26], [W * 0.7, H - 0.5, L / 2 + 0.02], 2); else for (const s of [1, -1]) m.box([s * W * 0.42 - 0.13, y0 + 0.5, L / 2 - (nose > 3 ? 1.6 : 0.45)], [s * W * 0.42 + 0.13, y0 + 0.66, L / 2 - (nose > 3 ? 0.7 : 0.08)], 3);
    for (const z of [-L * 0.36, L * 0.36 - (nose > 3 ? 1.5 : 0)]) { m.box([-W * 0.8, 0.25, z - 1.5], [W * 0.8, y0 + 0.02, z + 1.5], 2); for (const s of [1, -1]) for (const d of [-1.1, 1.1]) if (L > 12 || d > 0) m.wheel(s * 0.75, z + d, name[0] === 't' ? 0.3 : 0.46, 0.13); } return m.done();
  }])),
  engine() { const m = new Mould(); m.box([-1.45, 1.05, -9], [1.45, 3.9, 9], 0, [0.12, 0.05]); m.box([-1.3, 0.55, -8.6], [1.3, 1.05, 8.6], 2); m.box([-1.47, 1.5, -8.9], [1.47, 1.75, 8.9], 7); for (const s of [1, -1]) { m.box([-1.15, 2.55, s * 8.75 - 0.16], [1.15, 3.35, s * 8.75 + 0.12], 1); for (const x of [-1, 1]) { m.box([x * 0.95 - 0.13, 1.8, s * 8.95 - 0.08], [x * 0.95 + 0.13, 1.98, s * 8.95 + 0.06], 3); for (const d of [-1.3, 1.3]) m.wheel(x * 0.75, s * 5.2 + d, 0.6, 0.13); } } return m.done(); },
  wagon() { const m = new Mould(); m.box([-1.3, 0.95, -9.6], [1.3, 1.25, 9.6], 2); for (const s of [-1, 1]) m.box([-1.22, 1.25, s * 4.75 - 4.5], [1.22, 3.85, s * 4.75 + 4.5], 0); for (const z of [-7.2, 7.2]) for (const s of [1, -1]) for (const d of [-0.9, 0.9]) m.wheel(s * 0.75, z + d, 0.46, 0.13); return m.done(); },
  // an excursion boat and a barge; y = 0 is the waterline
  boat() {
    const m = new Mould(), rings = []; for (let i = 0; i <= 18; i++) { const t = i / 18, z = -21 + 42 * t, w = 3.7 * Math.pow(Math.min(1, t / 0.08 + 0.55), 0.6) * Math.pow(Math.max(0, 1 - Math.max(0, (t - 0.72) / 0.28) ** 2.2), 0.6) + 0.05, d = 1.35 + 0.75 * Math.max(0, (t - 0.72) / 0.28) ** 2; rings.push({ z, pts: [[0, -0.7], [w * 0.75, -0.7], [w * 0.95, 0.1], [w, d * 0.8], [w, d], [w * 0.97, d + 0.02], [0, d + 0.03]], look: [2, 2, 9, 7, 7, 8] }); } m.loft(rings);
    m.box([-3.1, 1.3, -17], [3.1, 3.55, 9.5], 7, [0.02, 0.03]); for (const s of [1, -1]) m.box([s * 3.08 - 0.03, 1.9, -16.3], [s * 3.08 + 0.05, 3.15, 9.0], 6); m.box([-3.3, 3.55, -17.6], [3.3, 3.68, 10.2], 7); m.box([-1.5, 3.68, 5.6], [1.5, 5.6, 9.2], 7, [0.08, 0.1]); m.box([-1.42, 4.4, 5.55], [1.42, 5.25, 9.16], 1, [0.05, 0.05]);
    for (const s of [1, -1]) { m.box([s * 3.2 - 0.025, 4.5, -17.3], [s * 3.2 + 0.025, 4.56, 5.4], 5); for (let z = -17.2; z < 5.4; z += 2.05) m.box([s * 3.2 - 0.02, 3.68, z - 0.02], [s * 3.2 + 0.02, 4.5, z + 0.02], 5); } for (let z = -15; z < 4; z += 2.4) for (const s of [-1.7, 1.7]) m.box([s - 0.9, 4.02, z - 0.22], [s + 0.9, 4.1, z + 0.22], 8); m.cylinder([0, 5.5, 6.5], [0, 7.4, 6.2], 0.05, 0.03, 5, 6); return m.done();
  },
  barge() {
    const m = new Mould(), rings = []; for (let i = 0; i <= 22; i++) { const t = i / 22, z = -52 + 104 * t, w = 5.6 * Math.pow(Math.min(1, t / 0.05 + 0.7), 0.7) * Math.pow(Math.max(0, 1 - Math.max(0, (t - 0.9) / 0.1) ** 2.4), 0.5) + 0.05, d = 1.5 + 0.9 * Math.max(0, (t - 0.88) / 0.12) ** 2; rings.push({ z, pts: [[0, -1.2], [w * 0.85, -1.2], [w, -0.6], [w, 0.4], [w, d], [w * 0.98, d + 0.02], [0, d + 0.02]], look: [2, 2, 9, 0, 0, 5] }); } m.loft(rings);
    m.box([-4.7, 1.45, -34], [4.7, 2.7, 40], 9); for (let i = 0; i < 9; i++) m.box([-4.85, 2.7, -33.6 + i * 8.2], [4.85, 2.95, -26 + i * 8.2], 5, [0.06, 0.02]); m.box([-4.2, 1.45, -49], [4.2, 3.9, -39], 7, [0.02, 0.02]); m.box([-4.22, 2.5, -48.4], [4.22, 3.3, -39.8], 6); m.box([-2.4, 3.9, -44.5], [2.4, 6.3, -40.3], 7, [0.05, 0.05]); m.box([-2.42, 4.9, -44.4], [2.42, 5.85, -40.15], 1, [0.03, 0.03]); m.cylinder([0, 2.4, 47.5], [0, 6.2, 47.5], 0.09, 0.05, 5, 6); m.box([-1, 2.0, -51], [1, 2.6, -49.6], 0); m.cylinder([3, 3.9, -47.5], [3, 5.4, -47.7], 0.25, 0.22, 2); return m.done();
  },
  bike() { const m = new Mould(), t = (a, b, r = 0.016, l = 0) => m.cylinder(a, b, r, r, l, 6); for (const z of [-0.52, 0.53]) { const segs = 22; for (const [r0, r1, l] of [[0.345, 0.315, 2]]) for (let k = 0; k < segs; k++) { const a = k / segs * Math.PI * 2, b = (k + 1) / segs * Math.PI * 2, q = (g, r, x) => [x, 0.345 + Math.sin(g) * r, z + Math.cos(g) * r]; for (const x of [-0.016, 0.016]) { const o = [q(a, r0, x), q(b, r0, x), q(b, r1, x), q(a, r1, x)].map((p) => m.v(p, [Math.sign(x), 0, 0], l)); m.i.push(o[0], o[1], o[2], o[0], o[2], o[3]); } } for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; m.cylinder([0, 0.345, z], [0, 0.345 + Math.sin(a) * 0.32, z + Math.cos(a) * 0.32], 0.002, 0.002, 5, 3); } }
    t([0, 0.345, -0.52], [0, 0.3, -0.05]); t([0, 0.345, -0.52], [0, 0.82, -0.2]); t([0, 0.3, -0.05], [0, 0.9, -0.23]); t([0, 0.82, -0.2], [0, 0.85, 0.36]); t([0, 0.3, -0.05], [0, 0.8, 0.37], 0.019); t([0, 0.345, 0.53], [0, 0.98, 0.33]); t([-0.28, 1.0, 0.27], [0.28, 1.0, 0.27], 0.013, 2); m.box([-0.07, 0.9, -0.38], [0.07, 0.95, -0.12], 2); return m.done(); },
  lamp() { const m = new Mould(); m.cylinder([0, 0, 0], [0, 4.6, 0], 0.07, 0.045, 2, 8); m.cylinder([0, 4.55, 0], [0, 4.7, 0], 0.05, 0.13, 2, 8); m.cylinder([0, 4.7, 0], [0, 5.05, 0], 0.12, 0.19, 3, 10); m.cylinder([0, 5.05, 0], [0, 5.2, 0], 0.22, 0.04, 2, 10); return m.done(); },
  bench() { const m = new Mould(); for (const s of [-0.7, 0.7]) m.box([s - 0.03, 0, -0.2], [s + 0.03, 0.42, 0.2], 2); for (const z of [-0.14, 0, 0.14]) m.box([-0.9, 0.42, z - 0.055], [0.9, 0.46, z + 0.055], 8); for (const y of [0.6, 0.76]) m.box([-0.9, y, -0.27], [0.9, y + 0.11, -0.235], 8); for (const s of [-0.7, 0.7]) m.box([s - 0.025, 0.42, -0.26], [s + 0.025, 0.87, -0.21], 2); return m.done(); },
  // a bishop in stone, robe, mitre and crook, more or less
  saint() { const m = new Mould(), rings = [[0, 0.42, 0.34], [0.5, 0.36, 0.3], [1.0, 0.33, 0.27], [1.35, 0.36, 0.25], [1.62, 0.33, 0.21], [1.76, 0.14, 0.13], [1.84, 0.085, 0.09], [1.94, 0.115, 0.125], [2.04, 0.12, 0.13], [2.12, 0.11, 0.115], [2.16, 0.13, 0.08], [2.3, 0.115, 0.05], [2.44, 0.01, 0.01]], N = 20, id = [];
    for (const [y, a, b] of rings) id.push(Array.from({ length: N + 1 }, (_, k) => { const q = k / N * Math.PI * 2, fold = y < 1.4 ? 1 + 0.07 * Math.sin(q * 7) * (1.4 - y) : 1; return m.v([Math.sin(q) * a * fold, y, Math.cos(q) * b * fold], [Math.sin(q), 0.1, Math.cos(q) * a / b], 0); }));
    for (let i = 0; i + 1 < id.length; i++) for (let k = 0; k < N; k++) m.i.push(id[i][k], id[i][k + 1], id[i + 1][k + 1], id[i][k], id[i + 1][k + 1], id[i + 1][k]);
    m.cylinder([0.3, 1.5, 0.05], [0.44, 1.18, 0.3], 0.085, 0.07, 0, 8); m.cylinder([-0.3, 1.5, 0.05], [-0.16, 1.2, 0.34], 0.085, 0.07, 0, 8); m.box([-0.2, 1.12, 0.3], [0.02, 1.4, 0.38], 0); m.cylinder([0.45, 0.0, 0.33], [0.45, 2.15, 0.33], 0.025, 0.025, 0, 6); for (let k = 0; k < 6; k++) { const q = (a) => [0.35 + Math.cos(a) * 0.1, 2.15 + Math.sin(a) * 0.12, 0.33]; m.cylinder(q(k * 0.8), q(k * 0.8 + 0.8), 0.024, 0.022, 0, 6); } return m.done(); },
  // a barrel as a table, with a bottle and two glasses on it
  barrel() { const m = new Mould(); m.cylinder([0, 0, 0], [0, 0.5, 0], 0.27, 0.34, 8, 18); m.cylinder([0, 0.5, 0], [0, 1.0, 0], 0.34, 0.27, 8, 18); for (const [y, r] of [[0.08, 0.288], [0.3, 0.322], [0.68, 0.322], [0.9, 0.292]]) m.cylinder([0, y, 0], [0, y + 0.045, 0], r, r, 5, 18); m.cylinder([0, 1.0, 0], [0, 1.03, 0], 0.4, 0.4, 8, 20);
    m.cylinder([0.08, 1.03, 0.05], [0.08, 1.19, 0.05], 0.055, 0.055, 0, 12); m.cylinder([0.08, 1.19, 0.05], [0.08, 1.24, 0.05], 0.055, 0.017, 0, 12); m.cylinder([0.08, 1.24, 0.05], [0.08, 1.31, 0.05], 0.016, 0.016, 0, 8); return m.done(); },
};

function material(low, cloudU) {
  const plain = low || !Object.keys(cloudU).length, mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0 }), u = { uDay: { value: 1 }, ...(!plain && cloudU) }; mat.userData.u = u;
  patchMaterial(mat, `vehicle${plain ? '-low' : ''}`, {
    uniforms: u,
    vertexPars: 'attribute vec4 aLook; attribute vec2 aHub; attribute vec3 iPaint, iSecond; attribute float iRoll; varying vec4 vLook; varying vec3 vPaint, vSecond, vWP; varying float vX; varying vec2 vHub;',
    vertexNormal: 'float rc = 1.0, rs = 0.0; if (aLook.w > 0.0) { rc = cos(iRoll / aLook.w); rs = sin(iRoll / aLook.w); objectNormal.yz = vec2(objectNormal.y * rc - objectNormal.z * rs, objectNormal.y * rs + objectNormal.z * rc); }',
    vertexBegin: 'if (aLook.w > 0.0) { vec2 q = transformed.yz - aHub; transformed.yz = aHub + vec2(q.x * rc - q.y * rs, q.x * rs + q.y * rc); } vLook = aLook; vPaint = iPaint; vSecond = iSecond; vX = position.y; vHub = position.yz - aHub;',
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')}${plain ? '' : CLOUD_GLSL} varying vec4 vLook; varying vec3 vPaint, vSecond, vWP; varying float vX; varying vec2 vHub; uniform float uDay;`,
    fragColor: `int look = int(vLook.x + 0.5); vec3 c = vPaint, glowV = vec3(0.0); float rough = 0.32, night = 1.0 - uDay;
      if (look == 6) { float z = vLook.y, f = abs(fract(z / 1.62) - 0.5), pane = smoothstep(0.455, 0.44, f); pane = mix(pane, 0.85, smoothstep(0.1, 0.5, fwidth(z))); c = mix(vPaint, vec3(0.018, 0.022, 0.026), pane); rough = mix(0.32, 0.06, pane); glowV = vec3(1.0, 0.78, 0.5) * 0.7 * pane * night; }
      else if (look == 1) { c = vec3(0.016, 0.02, 0.023); rough = 0.05; } else if (look == 2) { c = vec3(0.022); rough = 0.85; }
      else if (look == 3) { c = vec3(0.75); rough = 0.12; glowV = vec3(1.0, 0.9, 0.72) * (0.25 + 5.0 * night); } else if (look == 4) { c = vec3(0.35, 0.01, 0.008); rough = 0.2; glowV = vec3(1.0, 0.03, 0.02) * (0.05 + 1.6 * night); }
      else if (look == 5) { c = vec3(0.34, 0.35, 0.36); rough = 0.35; if (vLook.w > 0.0) c *= mix(0.3, 0.12 + 0.88 * smoothstep(0.2, 0.5, abs(fract(atan(vHub.y, vHub.x) * 0.7958) - 0.5) * 2.0), smoothstep(0.05, 0.02, fwidth(vHub.x))) ; } else if (look == 7) { c = vec3(0.66, 0.66, 0.64); rough = 0.45; } else if (look == 8) { c = vec3(0.25, 0.145, 0.075) * (0.75 + 0.5 * svn(vWP.xz * vec2(9.0, 7.0) + vWP.y * 31.0)); rough = 0.75; } else if (look == 9) { c = vSecond; rough = 0.5; }
      if (vSecond.x < 0.0) glowV = vec3(0.0);          // parked, lights off
      diffuseColor.rgb = c;`,
    fragEmissive: 'totalEmissiveRadiance += glowV + diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * 0.07 * (1.0 - uDay);', ...(!plain && { sunVis: 'cloudSun(vWP)' }),
  });
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (sh) => { was(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;'); };
  return mat;
}

// light on the ground, at night: round under a lamp, a cone in front of a car
function lightMaterial(uDay) {
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uDay }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vQ; varying float vBeam; attribute vec3 iPaint; void main() { vQ = uv; vBeam = normal.x; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec2 vQ; varying float vBeam; uniform float uDay; void main() {\n#include <logdepthbuf_fragment>\n float k; if (vBeam > 0.5) { float w = 0.18 + 0.8 * vQ.y; k = smoothstep(1.0, 0.2, abs(vQ.x) / w) * smoothstep(0.0, 0.12, vQ.y) * pow(1.0 - vQ.y, 1.5) * 0.5; } else { float d = length(vQ); k = pow(max(0.0, 1.0 - d), 1.6) * 0.32; } gl_FragColor = vec4(vec3(1.0, 0.74, 0.44) * k * (1.0 - uDay) * (vBeam > 0.5 ? vec3(1.0, 1.15, 1.5) : vec3(1.0)), 1.0); }' });
  return mat;
}
function lightShape(beam) {
  const g = new THREE.BufferGeometry(), P = beam ? [-6, 0, 0, 6, 0, 0, 6, 0, 24, -6, 0, 24] : [-9, 0, -9, 9, 0, -9, 9, 0, 9, -9, 0, 9]; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(beam ? [-1, 0, 1, 0, 1, 1, -1, 1] : [-1, -1, 1, -1, 1, 1, -1, 1], 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => [beam ? 1 : 0, 0, 0]).flat(), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); return g;
}
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(0, 0, 0, 'YXZ'), p4 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), GREY = [0.4, 0.4, 0.4];
// All vehicles of a scene: begin(), then put() for each of them, then end()
export function createFleet({ low, cloudU = {}, shadows }) {
  const group = new THREE.Group(), mat = material(low, cloudU), glow = lightMaterial(mat.userData.u.uDay), kinds = new Map();
  const make = (kind, max) => {
    const [name, far] = kind.split(':'), light = name === 'pool' || name === 'beam', geo = light ? lightShape(name === 'beam') : MODELS[name](!!far), mesh = new THREE.InstancedMesh(geo, light ? glow : mat, max), I = {}; for (const [k, n] of [['iPaint', 3], ['iSecond', 3], ['iRoll', 1]]) { I[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); I[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, I[k]); }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.castShadow = mesh.receiveShadow = shadows && !light; mesh.frustumCulled = false; group.add(mesh); const old = kinds.get(kind), K = { mesh, I, max, n: 0 }; if (old) { K.n = old.n; mesh.instanceMatrix.array.set(old.mesh.instanceMatrix.array); for (const k in I) I[k].array.set(old.I[k].array); group.remove(old.mesh); old.mesh.geometry.dispose(); old.mesh.dispose(); } kinds.set(kind, K); return K;
  };
  return {
    group,
    begin() { for (const K of kinds.values()) K.n = 0; },
    put(kind, x, y, z, yaw, pitch = 0, roll = 0, paint = GREY, second = GREY, rolled = 0) {
      let K = kinds.get(kind); if (!K || K.n >= K.max) K = make(kind, K ? K.max * 2 : 16); const i = K.n++; K.mesh.setMatrixAt(i, m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(pitch, yaw, roll)), one)); K.I.iPaint.array.set(paint, 3 * i); K.I.iSecond.array.set(second, 3 * i); K.I.iRoll.array[i] = rolled % 1000;
    },
    end() { for (const K of kinds.values()) { K.mesh.count = K.n; K.mesh.visible = K.n > 0; if (!K.n) continue; K.mesh.instanceMatrix.needsUpdate = true; for (const a of Object.values(K.I)) a.needsUpdate = true; } },
    setDay(d) { mat.userData.u.uDay.value = d; },
    dispose() { for (const K of kinds.values()) { K.mesh.geometry.dispose(); K.mesh.dispose(); } mat.dispose(); glow.dispose(); },
  };
}
