// Invented animals, but built like real ones: a body plan (walker on four, six or two legs, armoured crawler, glider,
// and the people of the lantern) is turned into bones, muscles, eyes, horns and claws. What the world is like decides
// what lives there: strong gravity makes low, stout bodies with thick legs, weak gravity tall and slender ones
// (weight grows with volume, the strength of a leg only with its cross-section), and the hide follows the ground.
import * as THREE from 'three';
import { rng } from './noise.js';
import { muscle, distance, buildSkin } from './creature-mesh.js';

export const KIND = { skin: 0, eye: 1, horn: 2, metal: 3, fin: 4, cloth: 5 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- the building kit -------------------------------------------------------------------------------------------------
class Rig {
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

const mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hsl = (h, s, l) => { const c = new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l); return [c.r, c.g, c.b]; };

// Hide colours: earthy versions of the ground the animal lives on, dark above and pale below (countershading), with a
// stronger colour kept for the few places that are for show.
function hideColours(R, spec) {
  const g = spec.colors?.ground2 ?? [0.4, 0.35, 0.3], g1 = spec.colors?.ground ?? g, hs = {};
  new THREE.Color().setRGB(...mixC(g, g1, R())).getHSL(hs);
  const h = lerp(hs.h, [0.07, 0.09, 0.1, 0.06, 0.03][Math.floor(R() * 5)], 0.35 + 0.5 * R()), s = Math.min(0.42, 0.14 + 0.28 * R());
  const l = 0.3 + 0.17 * R();
  return { back: hsl(h, s, l * 0.62), side: hsl(h + 0.012, s * 0.95, l), belly: hsl(h + 0.025, s * 0.55, Math.min(0.6, l * 1.45)), mark: hsl(h - 0.02, s * 0.9, R() < 0.65 ? l * 0.32 : Math.min(0.72, l * 1.9)),
    show: hsl(R() < 0.6 ? 0.03 + 0.07 * R() : 0.5 + 0.1 * R(), 0.5, 0.36), horn: hsl(0.09, 0.2, 0.26 + 0.24 * R()),
    iris: hsl([0.1, 0.13, 0.05, 0.3, 0.55][Math.floor(R() * 5)], 0.62, 0.3) };
}

// ---- walkers and crawlers ----------------------------------------------------------------------------------------------
function walker(g, R) {
  const r = new Rig(), h = g.h, S = (...p) => p.map((v) => v * h), st = g.stout, W = g.wide;
  const zp = g.zp, zc = g.zc, bl = zc - zp, yb = g.sprawl ? 0.95 : 1.07, br = g.girth;
  const X = (x, y, z) => S(x, y, z), k1 = 0.13 * h;
  const pelvis = r.bone('pelvis', -1, ...X(0, yb, zp)), mid = r.bone('mid', pelvis, ...X(0, yb + 0.02, zp + bl * 0.5)), chest = r.bone('chest', mid, ...X(0, yb, zc - 0.05));
  r.spine.push(pelvis, mid, chest);
  // trunk: hips, belly, rib cage, the ridge of the back, the breast
  r.add(pelvis, X(0, yb - 0.02, zp - 0.02), X(0, yb - 0.04, zp + bl * 0.4), br * 0.78 * h, br * 0.98 * h, { k: k1, w: [0.86 * W, 1, 1] });
  r.add(mid, X(0, yb - 0.06, zp + bl * 0.42), X(0, yb - 0.05, zc - 0.1), br * 1.04 * h, br * 1.02 * h, { k: k1, w: [0.84 * W, g.sprawl ? 0.8 : 1, 1] });
  r.add(chest, X(0, yb - 0.05, zc - 0.12), X(0, yb + 0.02, zc + 0.12), br * h, br * 0.62 * h, { k: k1, w: [0.8 * W, 1.05, 1] });
  const zh = lerp(zp, zc, 0.62), yh = yb + br * (0.72 + 0.7 * g.hump);
  r.add(mid, X(0, yb + br * 0.68, zp + 0.05), X(0, yh, zh), 0.1 * h, 0.14 * h, { k: 0.22 * h });
  r.add(chest, X(0, yh, zh), X(0, yb + br * 0.55, zc + 0.12), 0.14 * h, 0.11 * h, { k: 0.22 * h });
  r.add(chest, X(0, yb - br * 0.6, zc - 0.15), X(0, yb - br * 0.35, zc + 0.12), 0.15 * h, 0.11 * h, { k: k1 });

  // neck: bends from its first direction to its last, thick at the shoulders
  const nN = g.neckN; let p = [0, yb + 0.05, zc + 0.08], parent = chest, prev = p;
  const nr = (t) => lerp(br * 0.62, 0.125 * g.head + 0.008, Math.pow(t, 0.7)) * lerp(1, st, 0.4);
  for (let i = 0; i < nN; i++) {
    const b = r.bone('neck' + i, parent, ...X(...p)); r.neck.push(b); parent = b;
    const e = lerp(g.neck0, g.neck1, nN > 1 ? i / (nN - 1) : 1), q = [0, p[1] + Math.sin(e) * g.neck / nN, p[2] + Math.cos(e) * g.neck / nN];
    r.add(b, X(...p), X(...q), nr(i / nN) * h, nr((i + 1) / nN) * h, { k: 0.08 * h, w: [0.78, 1.05, 1] });
    if (i === 0) r.add(b, X(0, prev[1] - 0.12, prev[2] - 0.02), X(q[0], q[1] - 0.05, q[2]), br * 0.45 * h, nr(1 / nN) * 0.8 * h, { k: 0.1 * h, w: [0.7, 1, 1] });
    prev = p; p = q;
  }
  const hs = g.head * 0.62 * h;                                   // head: s = its unit of length
  const hp = X(...p), H = (x, y, z) => [hp[0] + x * hs, hp[1] + y * hs, hp[2] + z * hs], head = r.bone('head', parent, ...hp), sn = g.snout, mw = g.muzzle;
  r.head = head;
  r.add(head, H(0, 0.04, 0.0), H(0, 0.03, 0.3), 0.2 * hs, 0.18 * hs, { k: 0.1 * hs, w: [0.88, 0.95, 1] });
  r.add(head, H(0, 0.0, 0.26), H(0, -0.055, 0.32 + sn), 0.155 * hs, 0.088 * hs, { k: 0.09 * hs, w: [mw, 0.95, 1] });
  r.add(head, H(0, -0.045, 0.3 + sn), H(0, -0.05, 0.34 + sn), 0.086 * hs, 0.08 * hs, { k: 0.05 * hs, w: [mw * 1.12, 0.85, 1] });
  r.pair(head, H(0.105, 0.13, 0.12), H(0.1, 0.09, 0.4), 0.05 * hs, 0.032 * hs, { k: 0.05 * hs });          // brow
  r.pair(head, H(0.1, -0.07, 0.04), H(0.075, -0.09, 0.3), 0.105 * hs, 0.05 * hs, { k: 0.06 * hs });         // cheek
  if (g.crest) r.add(head, H(0, 0.1 + g.crest * 0.05, 0.26), H(0, 0.13 + g.crest * 0.16, -0.12), 0.09 * hs, 0.13 * hs, { k: 0.08 * hs, w: [0.32, 1, 1] });
  const jaw = r.bone('jaw', head, ...H(0, -0.1, 0.04)); r.jaw = jaw;
  r.add(jaw, H(0, -0.155, 0.08), H(0, -0.165, 0.29 + sn), 0.085 * hs, 0.056 * hs, { k: 0.022 * hs, w: [mw * 1.02, 0.72, 1] });
  r.add(head, H(0, -0.122, 0.24), H(0, -0.122, 0.42 + sn), 0.12 * hs, 0.1 * hs, { carve: true, k: 0.014 * hs, w: [1.3 * mw, 0.1, 1] });
  r.pair(head, H(0.045 * mw, 0.0, 0.385 + sn), H(0.05 * mw, 0.012, 0.36 + sn), 0.02 * hs, 0.016 * hs, { carve: true, k: 0.012 * hs });
  const eyeAt = [[0.19, 0.06, 0.054], [0.33, 0.045, 0.034], [0.05, 0.1, 0.03]];
  for (let i = 0; i < g.eyes / 2; i++) for (const s of [1, -1]) r.eye(head, H(0, eyeAt[i][1], eyeAt[i][0]), [s, 0.16, i === 2 ? -0.1 : 0.42], eyeAt[i][2] * hs * g.eyeSize);
  // tail
  const tN = g.tailN; p = [0, yb + 0.05, zp - br * 0.55]; parent = pelvis;
  for (let i = 0; i < tN; i++) {
    const b = r.bone('tail' + i, parent, ...X(...p)); r.tail.push(b); parent = b;
    const t = i / tN, e = lerp(g.tail0, g.tail1, t), q = [0, p[1] + Math.sin(e) * g.tail / tN, p[2] - Math.cos(e) * g.tail / tN];
    const tr = (v) => lerp(g.tailR, 0.016, Math.pow(v, 0.75));
    r.add(b, X(...p), X(...q), tr(t) * h, tr((i + 1) / tN) * h, { k: (i ? 0.03 : 0.14) * h, w: [0.85, 1, 1] });
    p = q;
  }
  // legs, from the hind pair to the front pair
  const lr = (0.8 + 0.4 * (st - 0.8)) * (g.sprawl ? 1.3 : 1), n = g.pairs;
  for (let i = 0; i < n; i++) for (const s of [1, -1]) {
    const f = n > 1 ? i / (n - 1) : 0, front = n > 1 && f > 0.6, z = lerp(zp + 0.03, zc - 0.02, f), on = f < 0.3 ? pelvis : f > 0.7 ? chest : mid;
    let J;
    if (g.sprawl) {
      const sp = lerp(-0.55, 0.5, f), o = (d) => [s * d * Math.cos(sp), s * 0, d * Math.sin(sp)], a = o(0.55), b = o(1.05), c = o(1.28);
      const x0 = s * br * W * 0.62;
      J = [[x0, yb - 0.08, z], [x0 + a[0], yb + 0.32, z + a[2]], [x0 + b[0], 0.34, z + b[2]], [x0 + c[0], 0.05, z + c[2]], [x0 + c[0] * 1.13, 0.03, z + c[2] * 1.13]];
    } else {
      const x = s * br * W * 0.56;
      J = front ? [[x * 1.05, yb - 0.1, z], [x * 1.12, 0.6, z - 0.13], [x, 0.24, z + 0.03], [x, 0.05, z + 0.07], [x, 0.03, z + 0.18]]
        : [[x, yb - 0.05, z], [x * 1.12, 0.62, z + 0.17], [x, 0.29, z - 0.16], [x, 0.05, z - 0.03], [x, 0.03, z + 0.1]];
      if (n === 1) J = [[x, yb - 0.04, z], [x * 1.1, 0.66, z + 0.26], [x, 0.32, z - 0.14], [x * 0.95, 0.05, z + 0.06], [x * 0.95, 0.03, z + 0.24]];
    }
    const b0 = r.bone('hip', on, ...X(...J[0])), b1 = r.bone('knee', b0, ...X(...J[1])), b2 = r.bone('ankle', b1, ...X(...J[2])), b3 = r.bone('ball', b2, ...X(...J[3]));
    const T = (a, b, t) => X(...J[a].map((v, c) => lerp(v, J[b][c], t)));
    if (g.sprawl) {
      r.add(b0, T(0, 1, -0.1), T(0, 1, 1), 0.15 * lr * h, 0.075 * lr * h, { k: 0.06 * h });
      r.add(b1, T(1, 2, 0), T(1, 2, 1), 0.085 * lr * h, 0.042 * lr * h, { k: 0.03 * h });
      r.add(b2, T(2, 3, 0), T(2, 3, 1), 0.045 * lr * h, 0.032 * lr * h, { k: 0.02 * h });
    } else {
      const big = n === 1 ? 1.25 : front ? 0.85 : 1;
      r.add(on, X(J[0][0] * 0.75, yb + 0.05, J[0][2] - 0.02), T(0, 1, 0.3), 0.15 * big * h, 0.13 * big * lr * h, { k: 0.12 * h, w: [0.75, 1, 1.15] });
      r.add(b0, T(0, 1, 0.05), T(0, 1, 1), 0.165 * big * lr * h, 0.08 * lr * h, { k: 0.07 * h, w: [0.78, 1, 1.12] });
      r.add(b1, T(1, 2, 0), T(1, 2, 1), 0.082 * lr * h, 0.043 * lr * h, { k: 0.035 * h });
      const bz = front ? 0.02 : -0.045, m = T(1, 2, 0.12), m2 = T(1, 2, 0.6);
      r.add(b1, [m[0], m[1], m[2] + bz * h], [m2[0], m2[1], m2[2] + bz * 0.6 * h], 0.072 * big * lr * h, 0.035 * lr * h, { k: 0.05 * h });
      r.add(b2, T(2, 3, 0), T(2, 3, 1), 0.047 * lr * h, 0.043 * lr * h, { k: 0.025 * h, w: [1, 1, 1.12] });
    }
    // foot
    const fr = 0.05 * lr * g.foot, dir = V(J[4][0] - J[3][0], 0, J[4][2] - J[3][2]).normalize(), sideways = V(dir.z, 0, -dir.x);
    if (g.hoof) {
      for (const q of [-1, 1]) {
        const a = J[3].map((v, c) => v + [sideways.x, 0, sideways.z][c] * q * fr * 0.62), F = (up, fw, w = 0) => X(a[0] + dir.x * fw + sideways.x * q * w, up, a[2] + dir.z * fw + sideways.z * q * w);
        r.add(b3, X(a[0], 0.075, a[2]), F(0.055, 0.05), fr * 0.72 * h, fr * 0.62 * h, { k: 0.015 * h });
        r.tube(b3, [F(0.085, 0.03), F(0.05, 0.055), F(0.004, 0.085, 0.004)], [fr * 0.6 * h, fr * 0.78 * h, fr * 0.86 * h], KIND.horn, { segs: 10 });
        r.tube(b3, [F(0.004, 0.085, 0.004), F(0.003, 0.085, 0.004)], [fr * 0.86 * h, 0.0001], KIND.horn, { segs: 10 });
      }
    } else {
      const toes = g.toes;
      r.add(b3, X(J[3][0], 0.045, J[3][2] - 0.01), X(J[3][0] + dir.x * 0.05, 0.035, J[3][2] + dir.z * 0.05), fr * 1.05 * h, fr * 0.8 * h, { k: 0.02 * h, w: [1.15, 0.8, 1] });
      for (let t = 0; t < toes; t++) {
        const a = (t / (toes - 1) - 0.5) * 1.25, d = V(dir.x * Math.cos(a) + sideways.x * Math.sin(a), 0, dir.z * Math.cos(a) + sideways.z * Math.sin(a)), L = (n === 1 ? 0.23 : 0.14) * g.foot * (1 - 0.25 * Math.abs(a));
        const F = (y, l) => X(J[3][0] + d.x * l, y, J[3][2] + d.z * l), tr = fr * 0.5;
        r.add(b3, F(0.04, 0.02), F(0.036, L * 0.55), tr * h, tr * 0.86 * h, { k: 0.012 * h });
        r.add(b3, F(0.036, L * 0.55), F(0.024, L), tr * 0.86 * h, tr * 0.72 * h, { k: 0.01 * h });
        r.tube(b3, [F(0.034, L * 0.95), F(0.036, L * 1.12), F(0.022, L * 1.28), F(0.002, L * 1.38)], [tr * 0.55 * h, tr * 0.48 * h, tr * 0.27 * h, 0.0005], KIND.horn, { segs: 7 });
      }
    }
    r.legs.push({ hip: b0, knee: b1, ankle: b2, ball: b3, side: s, front, order: i, sprawl: g.sprawl });
  }
  // small arms of the two-legged ones, held against the breast
  if (n === 1 && g.arms) for (const s of [1, -1]) {
    const a = [s * br * 0.66, yb - 0.1, zc - 0.02], b = [s * br * 0.85, yb - 0.3, zc - 0.05], c = [s * br * 0.62, yb - 0.32, zc + 0.16], d = [s * br * 0.6, yb - 0.4, zc + 0.22];
    const u = r.bone('arm', chest, ...X(...a)), f = r.bone('fore', u, ...X(...b)), m = r.bone('hand', f, ...X(...c));
    r.add(u, X(...a), X(...b), 0.06 * h, 0.04 * h, { k: 0.05 * h }); r.add(f, X(...b), X(...c), 0.04 * h, 0.024 * h, { k: 0.02 * h }); r.add(m, X(...c), X(...d), 0.026 * h, 0.018 * h, { k: 0.012 * h });
    for (let t = -1; t <= 1; t++) r.tube(m, [X(...d), X(d[0] + t * 0.018, d[1] - 0.05, d[2] + 0.035), X(d[0] + t * 0.024, d[1] - 0.1, d[2] + 0.03)], [0.014 * h, 0.01 * h, 0.001], KIND.horn, { segs: 6 });
    r.arms.push({ upper: u, fore: f, hand: m, side: s });
  }
  // for show and for defence
  const along = (t) => { const pts = r.spine.concat(r.neck).map((b) => r.at(b)); const q = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(q)); return [lerp(pts[i][1], pts[i + 1][1], q - i), lerp(pts[i][2], pts[i + 1][2], q - i), r.spine.concat(r.neck)[Math.round(q)]]; };
  const top = (y, z) => { let t = 0; for (let k = 0; k < 40; k++) { const f = r.field(0, y + t, z); if (f > -0.002 * h) break; t -= f - 0.002 * h; } return y + t; };
  if (g.horns === 1) for (const s of [1, -1]) {
    const L = g.hornL, pts = [], rad = [];
    for (let i = 0; i <= 9; i++) { const t = i / 9, a = 0.5 + t * g.hornCurl; pts.push(H(s * (0.1 + 0.2 * t * L + 0.05 * Math.sin(a)), 0.14 + L * (0.62 * Math.sin(a) * t + 0.1 * t), 0.06 - L * 0.62 * t * Math.cos(a) * 1.0)); rad.push((0.052 * (1 - t) + 0.004) * hs * (1 + 0.1 * (i % 2))); }
    r.tube(head, pts, rad, KIND.horn, { segs: 10 });
  }
  if (g.horns === 2) for (const [z, L] of [[0.3 + sn, 0.34], [0.2 + sn * 0.5, 0.2]]) r.tube(head, [0, 0.35, 0.7, 1].map((t) => H(0, 0.03 + (0.6 - z) * 0.1 + L * t, z + 0.02 - 0.12 * t * t)), [0.06, 0.045, 0.024, 0.002].map((v) => v * hs * (0.6 + L)), KIND.horn, { segs: 10 });
  if (g.horns === 3) for (const s of [1, -1]) {          // feelers that taste the air
    const pts = [], rad = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(H(s * (0.09 + 0.4 * t), 0.12 + 0.75 * t - 0.55 * t * t, 0.22 + 0.85 * t)); rad.push(lerp(0.02, 0.003, t) * hs * (1 + 0.25 * (i % 2))); }
    r.tube(head, pts, rad, KIND.skin, { segs: 6 });
  }
  if (g.spikes) for (let i = 0; i < 15; i++) {
    const t = (i + 0.5) / 15 * 0.8, [y, z, b] = along(t), yt = top(y, z), L = g.spikes * h * (0.35 + 0.65 * Math.sin(Math.PI * (t / 0.8))) * 0.24;
    for (const s of g.sprawl ? [-1, 0, 1] : [0]) r.tube(b, [0, 0.2, 0.45, 0.7, 0.88, 1].map((q) => [s * (0.2 + 0.05 * q) * h, yt - 0.03 * h * (1 + s * s) * (1 - q) + L * q, z - L * 0.75 * q * q]), [1, 0.8, 0.55, 0.32, 0.15, 0.01].map((v) => v * 0.034 * h), KIND.horn, { segs: 8 });
  }
  if (g.sail) {
    const rows = [], bs = [];
    for (let i = 0; i <= 22; i++) { const t = 0.02 + i / 22 * 0.6, [y, z, b] = along(t), yt = top(y, z) - 0.02 * h, L = g.sail * h * Math.pow(Math.sin(Math.PI * i / 22), 0.7) * (i % 2 ? 0.93 : 1); bs.push(b); rows.push([0, 0.25, 0.5, 0.75, 1].map((q) => [0, yt + L * q, z - L * 0.3 * q * q])); }
    r.web(rows, bs);
  }
  if (g.frill) for (const s of [1, -1]) {
    const rows = [], bs = [];
    for (let i = 0; i <= 12; i++) { const a = -1.0 + i / 12 * 2.3, L = g.frill * hs * (0.7 + 0.3 * Math.sin(Math.PI * i / 12)) * (i % 2 ? 0.92 : 1); bs.push(head); rows.push([0, 0.33, 0.66, 1].map((q) => H(s * (0.13 + L / hs * q * Math.cos(a)), 0.03 + (0.1 + L / hs * q) * Math.sin(a), -0.03 - 0.4 * q * L / hs))); }
    r.web(rows, bs);
  }
  r.hipH = (yb - 0.05) * h; r.cell = (g.sprawl ? 0.027 : 0.02) * h; r.width = br * W * h;
  r.headBox = { lo: [-0.36 * hs, hp[1] - 0.32 * hs, hp[2] - 0.16 * hs], hi: [0.36 * hs, hp[1] + 0.4 * hs, hp[2] + (0.5 + sn) * hs] };
  r.headLen = (0.4 + sn) * hs; r.mouth = H(0, -0.13, 0.4 + sn);
  r.length = Math.max(r.headBox.hi[2], 0) - r.at(r.tail.at(-1))[2]; r.height = Math.max(r.headBox.hi[1], (yb + br) * h);
  // armour: overlapping rings across the back
  if (g.armour) r.shape = (x, y, z) => { const u = z / (0.19 * h), f = u - Math.floor(u), up = smooth(yb - 0.05, yb + 0.12, y / h) * smooth(zp - 0.75, zp - 0.4, z / h) * (1 - smooth(zc + 0.02, zc + 0.12, z / h)); return -0.05 * h * g.armour * up * f * (1 - smooth(0.9, 1, f)); };
  // who is where on the body: back to belly, bare legs, dark muzzle, the pattern strongest on the flanks
  const c = g.colours;
  r.paint = (x, y, z, nx, ny, nz) => {
    const Y = y / h, up = clamp(ny * 0.6 + (Y - yb) * 0.9, -1, 1), leg = 1 - smooth(0.25, 0.75, Y);
    let col = up > 0 ? mixC(c.side, c.back, smooth(0, 0.7, up)) : mixC(c.side, c.belly, smooth(0, 0.65, -up) * (1 - leg));
    const hz = (z - hp[2]) / hs, hy = Math.hypot(y - hp[1], z - hp[2]) / hs;
    if (hy < 1.4 && y > hp[1] - 0.5 * hs && z > hp[2] - 0.1 * hs) col = mixC(col, c.back, 0.75 * smooth(0.22 + sn * 0.4, 0.34 + sn, hz));
    col = mixC(col, c.back.map((v) => v * 0.8), 0.6 * leg * smooth(0.5, 0.05, Y));
    return { col, mask: (1 - leg * 0.75) * smooth(-0.75, -0.1, up), scale: 0.55 + 0.45 * smooth(-0.2, 0.6, up) };
  };
  return r;
}

// ---- gliders: long wings of skin and muscle, riding the wind -------------------------------------------------------------
function glider(g) {
  const r = new Rig(), s0 = g.h, X = (x, y, z) => [x * s0, y * s0, z * s0];
  const pelvis = r.bone('pelvis', -1, ...X(0, 0, -0.35)), mid = r.bone('mid', pelvis, ...X(0, 0, 0)), chest = r.bone('chest', mid, ...X(0, 0.01, 0.3));
  r.spine.push(pelvis, mid, chest);
  r.add(mid, X(0, 0, -0.55), X(0, 0.01, 0.05), 0.09 * s0, 0.19 * s0, { k: 0.1 * s0, w: [1, 0.85, 1] });
  r.add(chest, X(0, 0.01, 0.05), X(0, 0.02, 0.5), 0.2 * s0, 0.13 * s0, { k: 0.1 * s0, w: [1, 0.9, 1] });
  const n0 = r.bone('neck0', chest, ...X(0, 0.03, 0.5)), n1 = r.bone('neck1', n0, ...X(0, 0.05, 0.72)); r.neck.push(n0, n1);
  r.add(n0, X(0, 0.03, 0.45), X(0, 0.05, 0.72), 0.12 * s0, 0.075 * s0, { k: 0.08 * s0 });
  const hp = X(0, 0.06, 0.88), hs = 0.62 * s0, H = (x, y, z) => [x * hs, hp[1] + y * hs, hp[2] + z * hs], head = r.bone('head', n1, ...hp); r.head = head;
  r.add(n1, X(0, 0.05, 0.7), hp, 0.075 * s0, 0.07 * s0, { k: 0.05 * s0 });
  r.add(head, H(0, 0, -0.03), H(0, 0, 0.2), 0.14 * hs, 0.12 * hs, { k: 0.07 * hs, w: [0.95, 0.9, 1] });
  r.add(head, H(0, -0.01, 0.18), H(0, -0.05, 0.62), 0.1 * hs, 0.025 * hs, { k: 0.06 * hs, w: [0.8, 1, 1] });
  const jaw = r.jaw = r.bone('jaw', head, ...H(0, -0.06, 0.05));
  r.add(jaw, H(0, -0.09, 0.1), H(0, -0.09, 0.56), 0.06 * hs, 0.016 * hs, { k: 0.015 * hs, w: [0.9, 0.8, 1] });
  r.add(head, H(0, 0.08, 0.12), H(0, 0.15, -0.16), 0.07 * hs, 0.06 * hs, { k: 0.06 * hs, w: [0.6, 1, 1] });
  for (const s of [1, -1]) r.eye(head, H(0, 0.02, 0.2), [s, 0.12, 0.4], 0.036 * hs);
  let p = [0, 0, -0.5], parent = pelvis;
  for (let i = 0; i < 7; i++) { const b = r.bone('tail' + i, parent, ...X(...p)), q = [0, p[1] - 0.004, p[2] - 0.2]; r.tail.push(b); parent = b; r.add(b, X(...p), X(...q), lerp(0.085, 0.012, i / 7) * s0, lerp(0.085, 0.012, (i + 1) / 7) * s0, { k: (i ? 0.02 : 0.08) * s0 }); p = q; }
  r.web([-1, -0.6, -0.2, 0.2, 0.6, 1].map((a) => [0, 0.4, 0.75, 1].map((q) => X(a * 0.22 * q, p[1], p[2] + 0.12 - (0.34 - 0.08 * a * a) * q))), Array(6).fill(parent));
  const span = [0.1, 0.42, 0.85, 1.4, 2.0, 2.5], chord = [0.42, 0.44, 0.37, 0.27, 0.15, 0.025], sweep = [0.02, 0.05, 0.04, -0.06, -0.26, -0.52];
  for (const s of [1, -1]) {
    let par = chest; const chain = [];
    for (let i = 0; i < 5; i++) {
      const b = r.bone('wing' + i, par, ...X(s * span[i], 0.04, sweep[i])); chain.push(b); par = b;
      const a = X(s * span[i], 0.04, sweep[i]), c = X(s * span[i + 1], 0.04, sweep[i + 1]);
      r.add(b, a, c, chord[i] * s0, chord[i + 1] * s0, { k: 0.05 * s0, w: [1, 0.085, 1] });                                     // the blade
      r.add(b, [a[0], a[1], a[2] + chord[i] * 0.72 * s0], [c[0], c[1], c[2] + chord[i + 1] * 0.72 * s0], lerp(0.055, 0.02, i / 5) * s0, lerp(0.055, 0.02, (i + 1) / 5) * s0, { k: 0.05 * s0 });   // the arm in its leading edge
    }
    r.wings.push({ chain, side: s });
  }
  r.hipH = 0; r.cell = 0.027 * s0; r.width = 2.5 * s0; r.headLen = 0.65 * hs; r.mouth = H(0, -0.06, 0.6);
  r.headBox = { lo: [-0.3 * hs, hp[1] - 0.22 * hs, hp[2] - 0.12 * hs], hi: [0.3 * hs, hp[1] + 0.22 * hs, hp[2] + 0.7 * hs] };
  r.length = 3.4 * s0; r.height = 0.4 * s0;
  const c = g.colours;
  r.paint = (x, y, z, nx, ny) => ({ col: ny > 0 ? mixC(c.side, c.back, smooth(0, 0.6, ny)) : mixC(c.side, c.belly, smooth(0, 0.6, -ny)), mask: smooth(-0.3, 0.3, ny), scale: 0.6 });
  return r;
}

// ---- the people of the lantern -------------------------------------------------------------------------------------------
function person(g) {
  const r = new Rig(), o = { k: 0.035 };
  const pelvis = r.bone('pelvis', -1, 0, 1.22, 0), mid = r.bone('mid', pelvis, 0, 1.42, 0), chest = r.bone('chest', mid, 0, 1.64, -0.01); r.spine.push(pelvis, mid, chest);
  const n0 = r.bone('neck0', chest, 0, 1.86, -0.03), n1 = r.bone('neck1', n0, 0, 1.96, -0.005), head = r.bone('head', n1, 0, 2.07, 0.01); r.neck.push(n0, n1); r.head = head;
  r.add(pelvis, [0, 1.2, 0], [0, 1.4, 0], 0.12, 0.1, { k: 0.06, w: [1.1, 1, 0.85] }); r.add(mid, [0, 1.4, 0], [0, 1.62, 0], 0.1, 0.135, { k: 0.06, w: [1.1, 1, 0.8] });
  r.add(chest, [0, 1.62, -0.01], [0, 1.76, -0.02], 0.14, 0.11, { k: 0.06, w: [1.2, 1, 0.78] }); r.pair(chest, [0.02, 1.8, -0.02], [0.18, 1.74, -0.02], 0.05, 0.055, o);
  r.add(n0, [0, 1.8, -0.03], [0, 1.96, -0.008], 0.062, 0.046, { k: 0.05 }); r.add(n1, [0, 1.96, -0.008], [0, 2.06, 0.0], 0.046, 0.047, { k: 0.03 });
  r.pair(n1, [0.035, 2.05, -0.01], [0.012, 1.83, 0.035], 0.013, 0.011, { k: 0.02 });       // the two cords of the throat
  const H = (x, y, z) => [x, 2.07 + y, 0.01 + z];
  r.add(head, H(0, 0.098, 0.012), H(0, 0.13, -0.05), 0.079, 0.082, { k: 0.04, w: [0.92, 1, 1] });     // a long skull
  r.add(head, H(0, 0.13, -0.05), H(0, 0.158, -0.13), 0.08, 0.056, { k: 0.05, w: [0.9, 1, 1] });
  r.add(head, H(0, 0.07, 0.03), H(0, -0.03, 0.05), 0.066, 0.034, { k: 0.04, w: [0.95, 1, 0.9] });
  r.pair(head, H(0.046, 0.03, 0.062), H(0.058, 0.048, 0.018), 0.015, 0.018, { k: 0.03 });      // cheekbones
  r.pair(head, H(0.01, 0.106, 0.077), H(0.056, 0.104, 0.05), 0.012, 0.011, { k: 0.026 });     // brow
  r.add(head, H(0, 0.088, 0.083), H(0, 0.034, 0.1), 0.0075, 0.0105, { k: 0.02, w: [0.85, 1, 1] });  // nose
  r.pair(head, H(0.0068, 0.0265, 0.104), H(0.008, 0.03, 0.097), 0.0034, 0.0034, { carve: true, k: 0.003 });
  const jaw = r.jaw = r.bone('jaw', head, ...H(0, 0.03, 0.0));
  r.pair(head, H(0.004, 0.0085, 0.082), H(0.02, 0.006, 0.071), 0.0085, 0.0055, { k: 0.009 }); r.pair(jaw, H(0.003, -0.0065, 0.079), H(0.017, -0.004, 0.07), 0.009, 0.0055, { k: 0.008 });
  r.add(jaw, H(0, -0.036, 0.06), H(0, -0.038, 0.064), 0.02, 0.018, { k: 0.03 });
  r.pair(head, H(0, 0.0012, 0.093), H(0.0245, 0.0018, 0.077), 0.0085, 0.006, { carve: true, k: 0.0025, w: [1, 0.25, 1] });
  for (const s of [1, -1]) r.eye(head, H(s * 0.027, 0.072, 0.01), [s * 0.36, -0.02, 1], 0.027, { k: 0.35, sink: 0.6 });
  const legs = [], arms = [];
  for (const s of [1, -1]) {
    const J = [[s * 0.1, 1.18, 0], [s * 0.115, 0.66, 0.05], [s * 0.11, 0.13, -0.04], [s * 0.115, 0.035, 0.08]];
    const b0 = r.bone('hip', pelvis, ...J[0]), b1 = r.bone('knee', b0, ...J[1]), b2 = r.bone('ankle', b1, ...J[2]), b3 = r.bone('ball', b2, ...J[3]);
    r.add(b0, J[0], J[1], 0.08, 0.05, { k: 0.05 }); r.add(b1, J[1], J[2], 0.052, 0.034, { k: 0.02 }); r.add(b2, [J[2][0], 0.1, -0.05], J[3], 0.036, 0.034, { k: 0.02, w: [1.15, 0.9, 1] });
    r.add(b3, J[3], [J[3][0] + s * 0.01, 0.026, 0.17], 0.036, 0.024, { k: 0.015, w: [1.3, 0.8, 1] });
    legs.push({ hip: b0, knee: b1, ankle: b2, ball: b3, side: s, front: false, order: 0 });
    const A = [[s * 0.205, 1.735, -0.02], [s * 0.255, 1.4, -0.045], [s * 0.265, 1.09, 0.02], [s * 0.265, 1.0, 0.035]];
    const u = r.bone('arm', chest, ...A[0]), f = r.bone('fore', u, ...A[1]), m = r.bone('hand', f, ...A[2]);
    r.add(u, A[0], A[1], 0.05, 0.036, { k: 0.04 }); r.add(f, A[1], A[2], 0.037, 0.021, { k: 0.02 }); r.add(m, A[2], A[3], 0.022, 0.03, { k: 0.015, w: [0.5, 1, 1.15] });
    for (let t = 0; t < 4; t++) {
      const thumb = t === 0, z0 = thumb ? 0.055 : 0.012 + t * 0.014, y0 = thumb ? 1.05 : 0.985, L = thumb ? 0.07 : [0, 0.115, 0.125, 0.105][t], x = s * 0.265, cu = -s * 0.012, out = thumb ? 0.02 : 0;
      const pts = [0, 0.25, 0.42, 0.62, 0.78, 0.94, 1].map((q) => [x + cu * q * q * 2.2, y0 - L * q, z0 + out * q * 1.6 + (t - 2) * 0.004 * q]);
      r.tube(m, pts, [0.0092, 0.0078, 0.0086, 0.007, 0.0074, 0.0055, 0.0008], KIND.skin, { segs: 9 });
    }
    arms.push({ upper: u, fore: f, hand: m, side: s });
  }
  r.legs = legs; r.arms = arms; r.palm = [0.262, 0.97, 0.04];
  // a narrow circlet of old gold: what is left of the halo in the stories travellers tell
  const ring = [], rr = [], mid0 = H(0, 0.118, -0.03);
  for (let i = 0; i <= 48; i++) {
    const a = i / 48 * Math.PI * 2, d = V(Math.sin(a), 0.16 + 0.15 * Math.cos(a), Math.cos(a)).normalize(); let t = 0.03; while (r.field(mid0[0] + d.x * t, mid0[1] + d.y * t, mid0[2] + d.z * t) < 0.0035) t += 0.0008;
    ring.push([mid0[0] + d.x * t, mid0[1] + d.y * t, mid0[2] + d.z * t]); rr.push(0.0032);
  }
  r.tube(head, ring, rr, KIND.metal, { segs: 8 });
  r.tube(chest, Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI * 2; return [Math.sin(a) * 0.061, 1.916 - 0.008 * Math.cos(a), -0.02 + Math.cos(a) * 0.062]; }), Array(41).fill(0.0085), KIND.metal, { segs: 8 });     // and one that closes the collar
  // the robe: a second skin over the first, falling to the ankles, with folds that deepen towards the hem
  const c = new Rig(), kk = 0.05;
  c.add(chest, [0, 1.6, -0.01], [0, 1.72, -0.02], 0.165, 0.14, { k: kk, w: [1.2, 1, 0.82] }); c.add(chest, [0, 1.72, -0.025], [0, 1.835, -0.03], 0.16, 0.088, { k: kk, w: [1.15, 1, 0.85] }); c.add(chest, [0, 1.83, -0.03], [0, 1.85, -0.026], 0.094, 0.09, { k: 0.02, w: [1, 0.8, 1] });
  c.add(mid, [0, 1.4, 0], [0, 1.62, 0], 0.135, 0.158, { k: kk, w: [1.12, 1, 0.84] }); c.add(pelvis, [0, 1.36, 0], [0, 1.15, 0], 0.14, 0.165, { k: kk, w: [1.12, 1, 0.9] });
  c.add(pelvis, [0, 1.15, 0], [0, 0.6, 0], 0.165, 0.215, { k: kk, w: [1.1, 1, 0.95] }); c.add(pelvis, [0, 0.6, 0], [0, 0.06, 0], 0.215, 0.262, { k: kk, w: [1.05, 1, 1] });
  c.add(pelvis, [0, -0.41, 0], [0, -0.4, 0], 0.5, 0.5, { carve: true, k: 0.008, w: [2.2, 1, 2.2] });
  arms.forEach(({ upper, fore, side: s }) => {
    c.add(upper, [s * 0.17, 1.74, -0.02], [s * 0.255, 1.4, -0.045], 0.078, 0.066, { k: kk });
    c.add(fore, [s * 0.255, 1.42, -0.045], [s * 0.264, 1.2, 0.0], 0.066, 0.092, { k: 0.03, w: [0.8, 1, 1.1] });
    c.add(fore, [s * 0.264, 1.12, 0.012], [s * 0.264, 1.07, 0.02], 0.085, 0.085, { carve: true, k: 0.008, w: [0.75, 1, 1.05] });
  });
  c.shape = (x, y, z) => {
    if (Math.abs(x) > 0.2 && y > 1.0) return 0.004 * Math.sin(y * 70 + z * 30 + x * 20);
    const a = Math.atan2(x, z), low = smooth(1.35, 0.2, y), f = Math.cos(a * 13 + 1.7 * Math.sin(a * 3 + 1) + y * 1.2) + 0.5 * Math.cos(a * 22 + 2.1 * Math.sin(a * 2) - y * 2);
    return 0.024 * low * f + 0.004 * (1 - low) * Math.sin(y * 26 + a * 4) + 0.012 * smooth(0.07, 0.0, Math.abs(y - 1.36));
  };
  c.weigh = (x, y, z, w) => {
    const t = smooth(1.2, 0.35, y) * (Math.abs(x) < 0.32 ? 1 : 0); if (!t || w[pelvis] <= 0) return;
    const m = w[pelvis] * t * 0.72, L = smooth(-0.12, 0.12, x), kn = smooth(0.95, 0.45, y); w[pelvis] -= m;
    w[legs[0].hip] += m * L * (1 - kn); w[legs[0].knee] += m * L * kn; w[legs[1].hip] += m * (1 - L) * (1 - kn); w[legs[1].knee] += m * (1 - L) * kn;
  };
  r.cloth = c;
  r.hidden = (x, y) => y > 0.24 && y < 1.82 && !(Math.abs(x) > 0.2 && y < 1.2);       // no skin under the robe that could poke through
  r.hipH = 1.18; r.cell = 0.0165; r.fineCell = 0.0042; r.width = 0.3; r.height = 2.28; r.length = 0.5; r.headLen = 0.2; r.mouth = H(0, 0, 0.12);
  r.headBox = { lo: [-0.13, 2.0, -0.23], hi: [0.13, 2.34, 0.16] };
  r.paint = (x, y, z, nx, ny, nz) => {
    let col = mixC(g.colours.side, g.colours.belly, 0.35 * smooth(-0.4, 0.6, nz)); const ly = y - 2.07;
    if (y > 2) { const m = Math.exp(-Math.pow((ly - 0.001) / 0.01, 2) - Math.pow(x / 0.022, 4)) * smooth(0.05, 0.07, z); col = mixC(col, g.colours.show, 0.55 * m); }
    return { col, mask: y > 2 ? 0.8 * smooth(0.1, 0.18, ly - 0.045 * nz) : 0.15, scale: 0.12 };
  };
  return r;
}

// ---- species ---------------------------------------------------------------------------------------------------------
// What a species of this world looks like. plan: 'walker', 'crawler', 'strider' or 'glider' (default: the dice decide).
export function genome(spec, i = 0, plan = null) {
  const R = rng((spec.seed ?? 1) * 7 + i * 101), G = (spec.g || 9.81) / 9.81, u = (a, b) => a + (b - a) * R();
  plan ??= ['walker', 'strider', 'crawler'][(Math.floor(rng((spec.seed ?? 1) * 13 + 5)() * 3) + i) % 3];
  const stout = clamp(Math.pow(G, 0.45), 0.62, 1.7), tall = clamp(Math.pow(G, -0.3), 0.7, 1.6), c = hideColours(R, spec);
  const g = { plan, stout, colours: c, eyes: 2, eyeSize: u(1.05, 1.35), toes: 3, foot: 1, wide: 1, hump: 0, crest: 0, pattern: Math.floor(R() * 4), patternScale: u(0.7, 1.4), pupil: R() < 0.5 ? 1 : 0, glow: 0, armour: 0, tex: 0 };
  if (plan === 'walker') Object.assign(g, {
    h: u(0.85, 1.75) * tall, pairs: R() < 0.55 ? 3 : 2, zp: -u(0.5, 0.75), zc: u(0.5, 0.7), girth: u(0.29, 0.36), hump: u(0, 0.5), neck: u(0.8, 1.35), neckN: 5, neck0: u(0.3, 0.75), neck1: u(0.6, 1.1),
    head: u(0.62, 0.78), snout: u(0.24, 0.44), muzzle: u(0.75, 1.15), eyes: R() < 0.5 ? 4 : 2, tail: u(0.6, 1.2), tailN: 6, tail0: -0.5, tail1: -u(0.8, 1.3), tailR: 0.11, hoof: R() < 0.6, foot: u(1.05, 1.3),
    horns: [1, 1, 2, 0][Math.floor(R() * 4)], hornL: u(0.6, 1.25), hornCurl: u(0.8, 2.2), sail: R() < 0.25 ? u(0.3, 0.5) : 0, crest: R() < 0.35 ? u(0.3, 0.9) : 0, tex: 1 });
  else if (plan === 'strider') Object.assign(g, {
    h: u(0.95, 1.5) * tall, pairs: 1, zp: -0.12, zc: u(0.42, 0.55), girth: u(0.23, 0.27), neck: u(0.5, 0.95), neckN: 5, neck0: u(0.5, 0.9), neck1: u(1.0, 1.4), head: u(0.62, 0.8), snout: u(0.24, 0.46), muzzle: u(0.6, 0.85),
    eyes: R() < 0.3 ? 4 : 2, tail: u(1.2, 1.6), tailN: 8, tail0: 0.02, tail1: u(-0.05, 0.12), tailR: 0.165, hoof: false, arms: R() < 0.75, horns: 0, crest: R() < 0.6 ? u(0.4, 1.2) : 0, frill: R() < 0.35 ? u(0.35, 0.6) : 0, spikes: R() < 0.35 ? u(0.3, 0.6) : 0 });
  else if (plan === 'crawler') Object.assign(g, {
    eyeSize: u(0.9, 1.2), h: u(0.36, 0.62) * tall, pairs: R() < 0.6 ? 3 : 4, sprawl: true, zp: -u(1.0, 1.35), zc: u(0.85, 1.15), girth: u(0.42, 0.52), wide: u(1.35, 1.6), neck: 0.55, neckN: 3, neck0: 0.05, neck1: 0.1, head: u(1.25, 1.6), snout: u(0.12, 0.3), muzzle: u(1.1, 1.45),
    eyes: R() < 0.6 ? 6 : 4, tail: u(1.4, 2.4), tailN: 8, tail0: -0.12, tail1: -0.16, tailR: 0.27, hoof: false, foot: 1.25, horns: 3, armour: u(0.6, 1), spikes: R() < 0.5 ? u(0.4, 0.9) : 0 });
  else if (plan === 'glider') Object.assign(g, { h: u(0.8, 1.5) * (spec.kind === 'gas' ? 1.7 : 1) });
  else if (plan === 'person') Object.assign(g, { h: 1, eyes: 2, pattern: 1, patternScale: 1.6, pupil: 2, glow: 0.5, tex: 2,
    colours: { back: [0.3, 0.33, 0.37], side: [0.42, 0.45, 0.48], belly: [0.56, 0.57, 0.57], mark: [0.22, 0.29, 0.36], show: [0.3, 0.17, 0.18], horn: [0.4, 0.4, 0.4], iris: [0.12, 0.065, 0.035], cloth: [[0.1, 0.13, 0.2], [0.26, 0.12, 0.07], [0.3, 0.26, 0.19]][i % 3] } });
  return g;
}

const PLANS = { walker, strider: walker, crawler: walker, glider, person };
export function buildRig(g, seed = 1) { return PLANS[g.plan](g, rng(seed)); }

function assemble(rig, skin, detail, only) {
  const A = { position: [], normal: [], color: [], aSkin: [], aLocal: [], skinIndex: [], skinWeight: [] }, index = [];
  const c = rig.colours, push = (g, kind, colour) => {
    const base = A.position.length / 3, n = g.position.length / 3;
    for (let v = 0; v < n; v++) {
      const p = [g.position[3 * v], g.position[3 * v + 1], g.position[3 * v + 2]], q = [g.normal[3 * v], g.normal[3 * v + 1], g.normal[3 * v + 2]];
      const t = kind === KIND.skin ? rig.paint(...p, ...q) : { col: colour, mask: 0, scale: 1 };
      A.position.push(...p); A.normal.push(...q); A.color.push(...t.col); A.aSkin.push(g.ao?.[v] ?? 0.95, kind, t.mask, t.scale);
      A.aLocal.push(...(g.local && kind !== KIND.skin ? [g.local[3 * v], g.local[3 * v + 1], g.local[3 * v + 2]] : p));
      for (let s = 0; s < 4; s++) { A.skinIndex.push(g.skinIndex ? g.skinIndex[4 * v + s] : g.skin[v]); A.skinWeight.push(g.skinWeight ? g.skinWeight[4 * v + s] : s ? 0 : 1); }
    }
    const hide = kind === KIND.skin && rig.hidden, gone = (i) => hide && hide(g.position[3 * i], g.position[3 * i + 1]);
    for (let t = 0; t < g.index.length; t += 3) {        // triangles face the way their normals point
      const [a, b, d] = [g.index[t], g.index[t + 1], g.index[t + 2]], P = g.position, e = (i, j, k) => P[3 * i + k] - P[3 * j + k], N = g.normal; if (gone(a) && gone(b) && gone(d)) continue;
      const s = (e(b, a, 1) * e(d, a, 2) - e(b, a, 2) * e(d, a, 1)) * (N[3 * a] + N[3 * b] + N[3 * d]) + (e(b, a, 2) * e(d, a, 0) - e(b, a, 0) * e(d, a, 2)) * (N[3 * a + 1] + N[3 * b + 1] + N[3 * d + 1]) + (e(b, a, 0) * e(d, a, 1) - e(b, a, 1) * e(d, a, 0)) * (N[3 * a + 2] + N[3 * b + 2] + N[3 * d + 2]);
      if (s < 0) index.push(a + base, d + base, b + base); else index.push(a + base, b + base, d + base);
    }
  };
  push(skin, only ?? KIND.skin, c.cloth);
  if (only === undefined) for (const p of rig.parts) if (detail || p.kind !== KIND.skin) push(p, p.kind, p.color ?? { [KIND.eye]: c.iris, [KIND.horn]: c.horn, [KIND.metal]: [0.75, 0.52, 0.2], [KIND.fin]: c.show }[p.kind]);
  const out = { index: new Uint32Array(index) };
  for (const [k, v] of Object.entries(A)) out[k] = k === 'skinIndex' ? new Uint16Array(v) : new Float32Array(v);
  return out;
}

export function volume({ position: p, index }) {
  let v = 0;
  for (let i = 0; i < index.length; i += 3) { const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2]; v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6; }
  return Math.abs(v);
}

// The expensive half, plain arrays only, so that a worker can do it: { near, far, clothNear, clothFar, massKg }.
export function sculpt(g, { low = false, seed = 1 } = {}) {
  const rig = buildRig(g, seed); rig.colours = g.colours;
  const nBones = rig.bones.length, make = (cell, fine) => buildSkin({ muscles: rig.muscles, nBones, cell, fine: fine && rig.headBox, fineCell: rig.fineCell ? rig.fineCell * cell / rig.cell : cell / 2, shape: rig.shape });
  const robe = (f) => rig.cloth && assemble(rig, buildSkin({ muscles: rig.cloth.muscles, nBones, cell: rig.cell * f, shape: rig.cloth.shape, weigh: rig.cloth.weigh, soft: 2 }), false, KIND.cloth);
  const coarse = make(rig.cell * 1.8, !low || g.plan === 'person');
  return { far: assemble(rig, coarse, false), near: low ? null : assemble(rig, make(rig.cell, true), true), clothFar: robe(1.7) ?? null, clothNear: low ? null : robe(1) ?? null, massKg: volume(coarse) * 1000 };
}

// A species at once: bones, what a field guide would say, and geometries that are still empty until fill(sculpt(...)).
export function createSpecies(g, { low = false, seed = 1 } = {}) {
  const rig = buildRig(g, seed), geo = () => new THREE.BufferGeometry(), geos = { near: low ? null : geo(), far: geo() }, cloth = rig.cloth ? { near: low ? null : geo(), far: geo() } : {};
  const put = (to, from) => { if (!to || !from) return; for (const [k, v] of Object.entries(from)) if (k === 'index') to.setIndex(new THREE.BufferAttribute(v, 1)); else to.setAttribute(k, new THREE.BufferAttribute(v, k === 'aSkin' || k === 'skinIndex' || k === 'skinWeight' ? 4 : 3)); };
  return {
    genome: g, rig, geos, cloth, ready: false, height: rig.height, radius: Math.max(rig.width, 0.45 * Math.min(rig.length, 2.5)), eyes: g.eyes, massKg: 0,
    fill(d) { put(geos.near, d.near); put(geos.far, d.far); put(cloth.near, d.clothNear); put(cloth.far, d.clothFar); this.massKg = d.massKg; this.ready = true; },
    dispose() { for (const x of [...Object.values(geos), ...Object.values(cloth)]) x?.dispose(); },
  };
}
