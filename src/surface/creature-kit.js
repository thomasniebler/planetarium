// The building kit for bodies: bones, muscles, and everything that sits on the skin (eyes, horns, fins, things carried).
import * as THREE from 'three';
import { muscle, distance } from './creature-mesh.js';

export const KIND = { skin: 0, eye: 1, horn: 2, metal: 3, fin: 4, cloth: 5 };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- the building kit -------------------------------------------------------------------------------------------------
export class Rig {
  constructor() { this.bones = []; this.muscles = []; this.parts = []; this.legs = []; this.eyes = []; this.arms = []; this.wings = []; this.neck = []; this.tail = []; this.spine = []; }
  bone(name, parent, x, y, z) { this.bones.push({ name, parent, p: [x, y, z] }); return this.bones.length - 1; }
  at(b) { return this.bones[b].p; }
  add(bone, a, b, ra, rb, o) { this.muscles.push(muscle(bone, a, b, ra, rb, o)); }
  // both sides of the body at once
  pair(bones, a, b, ra, rb, o) { for (const s of [1, -1]) this.add(Array.isArray(bones) ? bones[s > 0 ? 0 : 1] : bones, [s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], ra, rb, o); }
  field(x, y, z) { let d = 1e3; for (const m of this.muscles) if (!m.carve) d = Math.min(d, distance(m, x, y, z)); return d; }
  // a horn, claw, finger or feeler: a tapering tube along points (bone: one index, or one per point)
  tube(bone, pts, rad, kind, { segs = 8, color = null } = {}) {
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
    const position = [], normal = [], index = [], skin = [], local = [], m = rows[0].length, a = V(0, 0, 0), b = V(0, 0, 0);
    rows.forEach((row, i) => row.forEach((p, j) => {
      position.push(...p); skin.push(bones[i]); local.push(i, j / (m - 1), 0);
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
