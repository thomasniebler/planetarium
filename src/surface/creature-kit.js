// The building kit for bodies: bones, muscles, and everything that sits on the skin (eyes, horns, fins, things carried).
import * as THREE from 'three';
import { muscle, distance } from './creature-mesh.js';

export const KIND = { skin: 0, eye: 1, horn: 2, metal: 3, fin: 4, cloth: 5 };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// smooth noise in space, 0..1, and what is made of it: lumps under the skin, -1..1, and folds of cloth, 0..1 with sharp valleys
const dice = (x, y, z) => { let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1)) | 0; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), side = (c) => lerp(lerp(dice(i, j, c), dice(i + 1, j, c), u), lerp(dice(i, j + 1, c), dice(i + 1, j + 1, c), u), v);
  return lerp(side(k), side(k + 1), w);
}
export const lumps = (x, y, z) => noise3(x, y, z) + 0.5 * noise3(x * 2.1 + 7, y * 2.1, z * 2.1) + 0.25 * noise3(x * 4.3, y * 4.3 + 3, z * 4.3) - 0.875;
// folds of cloth that hangs: long ones along y, `wide` across, d deep, and a finer set of creases between them (all of it outwards, so that nobody shows through)
export function hang(x, y, z, wide, d) {
  const w = 0.6 * noise3(x / wide / 2, y / wide / 2.5, z / wide / 2 + 5), fold = (s, k) => 1 - Math.abs(2 * noise3(x / wide * s + w + k, y / wide * s * 0.22 + w, z / wide * s + k) - 1);
  return d * (1.1 * Math.pow(fold(1, 0), 3) + 0.4 * Math.pow(fold(2.3, 9), 4) - 1.2);
}

// ---- the building kit -------------------------------------------------------------------------------------------------
export class Rig {
  constructor() { this.bones = []; this.muscles = []; this.parts = []; this.legs = []; this.eyes = []; this.arms = []; this.wings = []; this.neck = []; this.tail = []; this.spine = []; this.creases = []; this.finer = Rig.finer; }
  static finer = 1;           // more than 1 while a body is built that is seen from an arm's length away
  bone(name, parent, x, y, z) { this.bones.push({ name, parent, p: [x, y, z] }); return this.bones.length - 1; }
  at(b) { return this.bones[b].p; }
  add(bone, a, b, ra, rb, o) { this.muscles.push(muscle(bone, a, b, ra, rb, o)); }
  // both sides of the body at once
  pair(bones, a, b, ra, rb, o) { for (const s of [1, -1]) this.add(Array.isArray(bones) ? bones[s > 0 ? 0 : 1] : bones, [s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], ra, rb, o); }
  // skin that folds where a body bends: rings around the axis a (unit length) at p, over the length L, `n` of them, depth d,
  // no further from the axis than R
  crease(p, a, L, R, n, d) { const l = Math.hypot(...a) || 1; this.creases.push({ p, a: a.map((v) => v / l), L, R, n, d }); }
  folds(x, y, z, h) {
    let out = 0;
    for (const c of this.creases) {
      const X = x - c.p[0], Y = y - c.p[1], Z = z - c.p[2], s = (X * c.a[0] + Y * c.a[1] + Z * c.a[2]) / c.L; if (s < -1 || s > 1) continue;
      const r = Math.sqrt(Math.max(0, X * X + Y * Y + Z * Z - s * s * c.L * c.L)); if (r > c.R) continue;
      const wob = 1.1 * noise3(x * 5 / h + 9, y * 5 / h, z * 5 / h) + 0.35 * noise3(x * 14 / h, y * 14 / h + 5, z * 14 / h), f = Math.abs(Math.sin((s * c.n * 0.5 + wob) * Math.PI));
      out += c.d * (1 - s * s) * (1 - s * s) * (1 - smooth(0.7, 1, r / c.R)) * (0.45 + 0.55 * noise3(x * 7 / h, y * 7 / h, z * 7 / h + 11)) * Math.pow(1 - f, 2.2);       // narrow valleys between round rolls
    }
    return out;
  }
  field(x, y, z) { let d = 1e3; for (const m of this.muscles) if (!m.carve) d = Math.min(d, distance(m, x, y, z)); return d; }
  // a horn, claw, finger or feeler: a tapering tube along points (bone: one index, or one per point)
  tube(bone, pts, rad, kind, { segs = 8, color = null } = {}) {
    segs = Math.round(segs * this.finer);
    const position = [], normal = [], index = [], skin = [], t = V(0, 0, 0), u = V(0, 0, 0), w = V(0, 0, 0), n = V(0, 0, 0), ref = V(0, 0, 0);
    const P = pts.map((p) => (p.isVector3 ? p : V(...p)));
    P.forEach((q, i) => {
      t.copy(P[Math.min(P.length - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize();
      if (!i) ref.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0);
      u.copy(ref).addScaledVector(t, -ref.dot(t)).normalize(); ref.copy(u); w.crossVectors(t, u);
      for (let k = 0; k <= segs; k++) {
        const a = k / segs * Math.PI * 2; n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
        position.push(q.x + n.x * rad[i], q.y + n.y * rad[i], q.z + n.z * rad[i]); normal.push(n.x, n.y, n.z); skin.push(Array.isArray(bone) ? bone[i] : bone);
      }
    });
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < segs; k++) { const a = i * (segs + 1) + k, b = a + segs + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    this.parts.push({ position, normal, index, skin, kind, color });
  }
  // a box with rounded shading: tablets, satchels, buckles. half = half its sides, turn = about x, y, z
  box(bone, c, half, kind, { turn = [0, 0, 0], color = null } = {}) {
    const position = [], normal = [], index = [], skin = [], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), p = V(0, 0, 0), n = V(0, 0, 0);
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
      const base = position.length / 3, u = (a + 1) % 3, v = (a + 2) % 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.set(0, 0, 0).setComponent(a, s * half[a]).setComponent(u, i * half[u]).setComponent(v, j * half[v]).applyQuaternion(q); n.set(0, 0, 0).setComponent(a, s).setComponent(u, i * 0.12).setComponent(v, j * 0.12).normalize().applyQuaternion(q); position.push(c[0] + p.x, c[1] + p.y, c[2] + p.z); normal.push(n.x, n.y, n.z); skin.push(bone); }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    this.parts.push({ position, normal, index, skin, kind, color });
  }
  // part of a sphere: an eyeball (local = the direction from its centre, z = where it looks) or an eyelid
  ball(bone, c, r, dir, kind, { cap = Math.PI, segs = 20, color = null } = {}) {
    segs = Math.round(segs * this.finer);
    const position = [], normal = [], index = [], skin = [], local = [], q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(...dir).normalize()), n = V(0, 0, 0);
    const rings = Math.max(5, Math.round(segs * 0.6 * cap / Math.PI));
    for (let i = 0; i <= rings; i++) for (let k = 0; k <= segs; k++) {
      const a = k / segs * Math.PI * 2, b = i / rings * cap; n.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b));
      local.push(n.x, n.y, n.z); n.applyQuaternion(q); position.push(c[0] + n.x * r, c[1] + n.y * r, c[2] + n.z * r); normal.push(n.x, n.y, n.z); skin.push(bone);
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < segs; k++) { const a = i * (segs + 1) + k, b = a + segs + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    this.parts.push({ position, normal, index, skin, local, kind, color });
  }
  // a thin skin between rays (sail, frill, tail fin): rows of points, all rows equally long; bones per row
  web(rows, bones, color) {
    const nu = this.finer > 1 ? 3 : 1, nv = this.finer > 1 ? 2 : 1;
    if (nu > 1) {        // rounded off between the rays and along them
      const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), at = (A, i, t) => { const q = (k) => A[clamp(i + k, 0, A.length - 1)]; return q(0).map((_, c) => cat(q(-1)[c], q(0)[c], q(1)[c], q(2)[c], t)); };
      const dense = (A, n) => Array.from({ length: (A.length - 1) * n + 1 }, (_, k) => at(A, Math.min(A.length - 2, Math.floor(k / n)), k / n - Math.min(A.length - 2, Math.floor(k / n))));
      const long = rows.map((r) => dense(r, nv)), cols = long[0].map((_, j) => dense(long.map((r) => r[j]), nu)); bones = cols[0].map((_, i) => bones[Math.round(i / nu)]); rows = cols[0].map((_, i) => cols.map((c) => c[i]));
    }
    const position = [], normal = [], index = [], skin = [], local = [], m = rows[0].length, a = V(0, 0, 0), b = V(0, 0, 0);
    rows.forEach((row, i) => row.forEach((p, j) => {
      position.push(...p); skin.push(bones[i]); local.push(i / nu, j / (m - 1), 0);
      a.fromArray(rows[Math.min(rows.length - 1, i + 1)][j]).sub(b.fromArray(rows[Math.max(0, i - 1)][j]));
      const c = V(...row[Math.min(m - 1, j + 1)]).sub(b.fromArray(row[Math.max(0, j - 1)])); a.cross(c); if (a.length() < 1e-9) a.set(1, 0, 0); a.normalize(); normal.push(a.x, a.y, a.z);
    }));
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m - 1; j++) { const q = i * m + j; index.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); }
    this.parts.push({ position, normal, index, skin, local, kind: KIND.fin, color });
  }
  // an eye that sits in the skin where the line from p along dir leaves the head, with an upper and a lower lid
  eye(head, p, dir, r, { k = 0.4, sink = 0.28 } = {}) {
    const d = V(...dir).normalize(); let t = 0;
    for (let k = 0; k < 60; k++) { const f = this.field(p[0] + d.x * t, p[1] + d.y * t, p[2] + d.z * t); t += Math.max(r * 0.05, -f); if (f > 0) break; }
    const c = [0, 1, 2].map((i) => p[i] + d.getComponent(i) * (t - r * sink)), back = (k) => [0, 1, 2].map((i) => c[i] - d.getComponent(i) * r * k);
    this.add(head, back(0.45), back(0.41), r * 1.1, r * 1.1, { k: r * k });
    const eye = this.bone('eye', head, ...c), b = this.bone('lid', head, ...c), b2 = this.bone('lid2', head, ...c), dv = d.toArray();
    this.ball(eye, c, r, dv, KIND.eye, { segs: 24 });
    this.ball(b, c, r * 1.07, dv, KIND.skin, { cap: 1.62, segs: 20 }); this.ball(b2, c, r * 1.05, dv, KIND.skin, { cap: 1.62, segs: 20 });
    this.eyes.push({ eye, lid: b, lid2: b2, dir: d, axis: V(0, 1, 0).cross(d).normalize(), side: Math.sign(c[0]) || 1 });
  }
}

// A mouth that opens wide: ahead of its corner (z0) everything below the slit (y) goes with the jaw and everything above with the head
export const biteWeights = (head, jaw, at, hs, y0, z0) => (x, y, z, w) => {
  const t = smooth(z0, z0 + 0.12, (z - at[2]) / hs); if (t <= 0 || w[head] + w[jaw] < 0.3) return;
  const low = (y - at[1]) / hs < y0 ? 1 : 0, all = w[head] + w[jaw]; w[jaw] = lerp(w[jaw], all * low, t); w[head] = all - w[jaw];
};
export const mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const hsl = (h, s, l) => { const c = new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l); return [c.r, c.g, c.b]; };
