// Bodies for the people and animals of the Earth. Unlike the invented creatures (one of a kind, each with bones of its
// own) these come in crowds: a body is sculpted once, its walk, rest and other movements are worked out in advance as rows
// of bone matrices, and the graphics card moves hundreds of them (crowd.js). No WebGL in here: it runs in a worker.
import * as THREE from 'three';
import { muscle, distance, buildSkin } from '../surface/creature-mesh.js';
import { ANIMALS } from './species.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

class Plan {
  constructor() { this.bones = []; this.muscles = []; this.tags = []; this.parts = []; this.legs = []; }
  bone(parent, p) { this.bones.push({ parent, p }); return this.bones.length - 1; }
  add(bone, a, b, ra, rb, tag = 0, o = {}) { this.muscles.push(muscle(bone, a, b, ra, rb, o)); this.tags.push(tag); }
  both(bones, a, b, ra, rb, tag = 0, o = {}) { for (const s of [1, -1]) this.add(Array.isArray(bones) ? bones[s > 0 ? 0 : 1] : bones, [s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], ra, rb, tag, o); }
  // a hard part (horn, tusk, glass): a tapering tube along points, flat: squashed across its first side direction
  tube(bone, pts, rad, look, { segs = 8, flat = 1 } = {}) {
    const P = pts.map((p) => new THREE.Vector3(...p)), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), ref = new THREE.Vector3(), n = new THREE.Vector3(), out = { position: [], normal: [], index: [], bone, look };
    P.forEach((q, i) => {
      t.copy(P[Math.min(P.length - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize(); if (!i) ref.set(Math.abs(t.x) > 0.9 ? 0 : 1, 0, Math.abs(t.x) > 0.9 ? 1 : 0);
      u.copy(ref).addScaledVector(t, -ref.dot(t)).normalize(); ref.copy(u); w.crossVectors(t, u);
      for (let k = 0; k <= segs; k++) { const a = k / segs * TAU; n.copy(u).multiplyScalar(Math.cos(a) * flat).addScaledVector(w, Math.sin(a)); out.position.push(q.x + n.x * rad[i], q.y + n.y * rad[i], q.z + n.z * rad[i]); n.copy(u).multiplyScalar(Math.cos(a) / flat).addScaledVector(w, Math.sin(a)).normalize(); out.normal.push(n.x, n.y, n.z); }
    });
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < segs; k++) { const a = i * (segs + 1) + k, b = a + segs + 1; out.index.push(a, a + 1, b, a + 1, b + 1, b); }
    this.parts.push(out);
  }
}

// ---- people --------------------------------------------------------------------------------------------------------------
// What a part of the surface is: the crowd's material colours each of these by the person (crowd.js)
export const SKIN = 0, HAIR = 1, TOP = 2, LEGS = 3, SHOE = 4, GLASS = 5;
const glass = (r, bone, [x, y, z]) => r.tube(bone, [-0.075, -0.073, -0.068, 0, 0.012, 0.035, 0.06, 0.088].map((d) => [x, y, z + d]), [0.0005, 0.03, 0.004, 0.0035, 0.018, 0.031, 0.034, 0.027], GLASS, { segs: 12 });
export const glassAt = (bone, at) => { const r = new Plan(); glass(r, bone, at); return r.parts[0]; };
function human({ female }) {
  const r = new Plan(), w = female ? 0.9 : 1, sh = female ? 0.165 : 0.187;
  const pelvis = r.bone(-1, [0, 0.96, 0]), belly = r.bone(pelvis, [0, 1.08, 0]), chest = r.bone(belly, [0, 1.22, -0.01]), neck = r.bone(chest, [0, 1.47, -0.02]), head = r.bone(neck, [0, 1.55, 0]);
  Object.assign(r, { pelvis, belly, chest, neck, head, arms: [] });
  const k = 0.05;
  // jacket or shirt: hips, waist, rib cage, shoulders, collar
  r.add(pelvis, [0, 0.95, 0], [0, 1.0, 0], 0.13 * (female ? 1.03 : 1), 0.128, TOP, { k, w: [1.28, 1, 0.92] });
  r.add(belly, [0, 1.03, 0], [0, 1.14, 0], 0.125 * w, 0.122 * w, TOP, { k, w: [1.24, 1, 0.92] });
  r.add(chest, [0, 1.17, -0.005], [0, 1.33, -0.012], 0.13 * w, 0.135 * w, TOP, { k, w: [1.3, 1, 0.92] });
  r.both(chest, [0.05, 1.425, -0.024], [sh - 0.02, 1.4, -0.022], 0.058, 0.052, TOP, { k });
  if (female) r.both(chest, [0.066, 1.265, 0.078], [0.068, 1.255, 0.083], 0.056, 0.055, TOP, { k: 0.05 });
  r.add(chest, [0, 1.42, -0.022], [0, 1.468, -0.016], 0.074, 0.06, TOP, { k: 0.04, w: [1.1, 1, 0.95] });
  // neck and head
  r.add(neck, [0, 1.44, -0.02], [0, 1.545, 0.002], 0.05 * w, 0.046 * w, SKIN, { k: 0.02 });
  const H = (x, y, z) => [x, 1.55 + y, z];
  r.add(head, H(0, 0.12, -0.012), H(0, 0.125, -0.035), 0.085, 0.086, SKIN, { k: 0.04, w: [0.9, 1, 1.04] });
  r.add(head, H(0, 0.085, 0.036), H(0, 0.022, 0.05), 0.063, 0.04 * w, SKIN, { k: 0.045, w: [0.96, 1, 0.9] });
  r.both(head, H(0.036, 0.074, 0.062), H(0.05, 0.08, 0.034), 0.019, 0.022, SKIN, { k: 0.03 });
  r.both(head, H(0.044, 0.032, 0.0), H(0.02, 0.004, 0.055), 0.024, 0.02, SKIN, { k: 0.04 }); r.both(head, H(0.036, 0.05, 0.045), H(0.03, 0.03, 0.052), 0.03, 0.027, SKIN, { k: 0.04 });
  r.add(head, H(0, -0.002, 0.066), H(0, 0.001, 0.069), 0.0175, 0.016, SKIN, { k: 0.025 });
  r.add(head, H(0, 0.104, 0.093), H(0, 0.068, 0.108), 0.0075, 0.0105, SKIN, { k: 0.017 });                       // nose
  r.both(head, H(0.0085, 0.064, 0.101), H(0.0085, 0.066, 0.097), 0.0072, 0.007, SKIN, { k: 0.008 });
  r.add(head, H(-0.013, 0.0335, 0.088), H(0.013, 0.0335, 0.088), 0.0078, 0.0078, SKIN, { k: 0.012 }); r.add(head, H(-0.01, 0.0235, 0.086), H(0.01, 0.0235, 0.086), 0.0082, 0.0082, SKIN, { k: 0.01 });     // lips
  r.both(head, H(0.012, 0.112, 0.085), H(0.046, 0.114, 0.066), 0.0095, 0.009, SKIN, { k: 0.02 });                  // brow
  r.both(head, H(0.0315, 0.0935, 0.0985), H(0.0315, 0.0935, 0.1), 0.0135, 0.0135, SKIN, { carve: true, k: 0.022, w: [1.3, 0.9, 1] });
  r.both(head, H(0.0315, 0.0935, 0.0735), H(0.0315, 0.0935, 0.074), 0.0135, 0.0135, SKIN, { k: 0.004 });           // the eye itself; painted in the shader
  r.both(head, H(0.078, 0.1, -0.012), H(0.077, 0.066, -0.004), 0.0145, 0.0095, SKIN, { k: 0.008, w: [0.5, 1, 1.15] });
  // hair
  if (female) {
    r.add(head, H(0, 0.143, -0.025), H(0, 0.13, -0.05), 0.0935, 0.0935, HAIR, { k: 0.01, w: [0.93, 1, 1.02] });
    r.add(head, H(0, 0.1, -0.075), H(0, -0.05, -0.085), 0.072, 0.055, HAIR, { k: 0.03, w: [1.15, 1, 0.75] }); r.both(head, H(0.068, 0.13, -0.01), H(0.07, 0.0, -0.035), 0.028, 0.024, HAIR, { k: 0.03 });
  } else { r.add(head, H(0, 0.15, -0.026), H(0, 0.138, -0.045), 0.089, 0.0895, HAIR, { k: 0.008, w: [0.91, 1, 1.02] }); r.add(head, H(0, 0.09, -0.07), H(0, 0.06, -0.066), 0.055, 0.04, HAIR, { k: 0.02, w: [1.2, 1, 0.8] }); }
  for (const s of [1, -1]) {
    // arms: sleeve, then the hand
    const a = [s * sh, 1.405, -0.02], b = [s * (sh + 0.11), 1.15, -0.03], c = [s * (sh + 0.21), 0.92, 0.012];
    const up = r.bone(chest, a), fo = r.bone(up, b), ha = r.bone(fo, c), th = 0.93 * w + 0.05;
    r.add(up, a, b, 0.056 * th, 0.047 * th, TOP, { k: 0.04 }); r.add(fo, b, [lerp(b[0], c[0], 0.93), lerp(b[1], c[1], 0.93), lerp(b[2], c[2], 0.93)], 0.046 * th, 0.034 * th, TOP, { k: 0.02 });
    r.add(ha, [c[0], c[1] + 0.02, c[2]], [c[0] + s * 0.022, c[1] - 0.06, c[2] + 0.012], 0.026 * w, 0.034 * w, SKIN, { k: 0.012, w: [0.55, 1, 1.15] });
    r.add(ha, [c[0] + s * 0.027, c[1] - 0.07, c[2] + 0.014], [c[0] + s * 0.04, c[1] - 0.142, c[2] + 0.03], 0.03 * w, 0.016 * w, SKIN, { k: 0.012, w: [0.5, 1, 1.2] }); r.add(ha, [c[0] + s * 0.01, c[1] - 0.03, c[2] + 0.03], [c[0] + s * 0.024, c[1] - 0.09, c[2] + 0.058], 0.013, 0.01, SKIN, { k: 0.01 });
    r.arms.push({ up, fo, ha, side: s });
    // legs: trousers to the ankle, shoes
    const h = [s * 0.088, 0.93, 0], kn = [s * 0.094, 0.5, 0.012], an = [s * 0.096, 0.09, -0.02], to = [s * 0.106, 0.035, 0.115];
    const t = r.bone(pelvis, h), l = r.bone(t, kn), f = r.bone(l, an);
    r.add(t, h, kn, 0.093 * (female ? 1.02 : 1), 0.064 * w, LEGS, { k: 0.05 }); r.add(l, kn, [an[0], 0.13, an[2]], 0.063 * w, 0.05 * w, LEGS, { k: 0.02 }); r.add(l, [kn[0], 0.38, -0.02], [kn[0], 0.26, -0.025], 0.056 * w, 0.045 * w, LEGS, { k: 0.04 });
    r.add(f, [an[0], 0.095, an[2]], [an[0], 0.05, an[2] - 0.012], 0.044, 0.043, SHOE, { k: 0.02 }); r.add(f, [an[0], 0.045, 0.0], to, 0.044, 0.036, SHOE, { k: 0.02, w: [0.95, 0.85, 1] });
    r.legs.push({ hip: t, knee: l, foot: f, side: s, l1: Math.hypot(h[1] - kn[1], h[2] - kn[2]), l2: Math.hypot(kn[1] - an[1], kn[2] - an[2]) });
  }
  // a glass of Silvaner, for those who hold one: bowl, stem and foot (upright when the forearm is level)
  const g = r.arms[1], c = r.bones[g.ha].p; glass(r, g.ha, [c[0] - 0.02, c[1] - 0.085, c[2] + 0.045]);
  r.height = 1.76; r.cell = 0.021; r.box = { lo: [-0.13, 1.5, -0.17], hi: [0.13, 1.82, 0.14] }; r.fineCell = 0.0072; r.stride = 1.42; r.people = true;
  return r;
}

// ---- animals on four legs --------------------------------------------------------------------------------------------------
// a: see species.js. Lengths there are shares of the height at the shoulder.
function beast(a) {
  const r = new Plan(), h = a.h, D = a.depth * h * 0.95, L = a.len * h - 0.66 * D, W = a.wide ?? 0.8, T = a.leg * h, zc = L / 2, zp = -L / 2, k = 0.1 * h, yc = h - D / 2, back = a.rump ?? 1;
  const yp = h * back - D * 0.46, pelvis = r.bone(-1, [0, yp, zp]), mid = r.bone(pelvis, [0, (yp + yc) / 2, 0]), chest = r.bone(mid, [0, yc, zc * 0.72]); Object.assign(r, { pelvis, belly: mid, chest });
  // trunk
  r.add(pelvis, [0, yp + 0.02 * h, zp + 0.02 * h], [0, yp, zp * 0.45], D * 0.4, D * 0.44, 0, { k, w: [W, 1, 1] });
  r.add(mid, [0, (yp + yc) / 2 - D * (a.belly ?? 0.06), zp * 0.45], [0, yc - D * (a.belly ?? 0.06), zc * 0.4], D * 0.5, D * 0.52, 0, { k, w: [W * 1.04, 1, 1] });
  r.add(chest, [0, yc, zc * 0.4], [0, yc - 0.02 * h, zc * 0.9], D * 0.5, D * 0.4, 0, { k, w: [W * 0.92, 1, 1] });
  r.add(chest, [0, h - D * 0.17, zc * 0.35], [0, h - D * 0.18, zc * 0.72], D * 0.14, D * 0.16, 0, { k, w: [0.8, 1, 1] });
  if (a.hump) for (const [z, y, q, s] of a.hump) r.add(z > 0 ? chest : mid, [0, h - D * 0.2, z * L], [0, h + y * h, z * L - 0.02 * h], q * h * 1.25, q * h * 0.75, 0, { k: 0.16 * h, w: [s ?? 0.75, 1, 1] });
  // neck and head
  const NL = a.neck * h, na = a.neckUp, n0 = [0, h - D * 0.3, zc * 0.86], n1 = [0, n0[1] + Math.sin(na) * NL * 0.5, n0[2] + Math.cos(na) * NL * 0.5], n2 = [0, n0[1] + Math.sin(na) * NL, n0[2] + Math.cos(na) * NL], nr = a.neckR * h;
  const nA = r.bone(chest, n0), nB = r.bone(nA, n1), head = r.bone(nB, n2); r.neck = [nA, nB]; r.head = head;
  r.add(nA, [n0[0], n0[1] - D * 0.08, n0[2] - 0.05 * h], n1, nr * 1.65, nr * 1.15, 0, { k: 0.12 * h, w: [0.72, 1.1, 1] }); r.add(nB, n1, n2, nr * 1.15, nr * 0.9, 0, { k: 0.05 * h, w: [0.76, 1.08, 1] });
  const hl = a.head * h, tilt = -(a.headTilt ?? -0.5), cs = Math.cos(tilt), sn = Math.sin(tilt), X = (x, y, z) => [x * hl, n2[1] + (y * cs - z * sn) * hl, n2[2] + (z * cs + y * sn) * hl], mw = a.muzzle ?? 0.8, hw = a.headW ?? 0.8;
  r.add(head, X(0, 0.02, 0.02), X(0, 0.02, 0.32), 0.25 * hl * (a.skull ?? 1), 0.2 * hl, 0, { k: 0.1 * hl, w: [hw, 1, 1] });
  r.add(head, X(0, -0.005, 0.3), X(0, -0.03, 0.82), 0.185 * hl, 0.115 * hl * (a.nose ?? 1), 0, { k: 0.09 * hl, w: [mw, 1, 1] });
  r.add(head, X(0, -0.12, 0.12), X(0, -0.1, 0.74), 0.12 * hl, 0.075 * hl * (a.nose ?? 1), 0, { k: 0.07 * hl, w: [mw, 1, 1] });
  r.both(head, X(0.13 * hw, 0.09, 0.3), X(0.15 * hw, 0.07, 0.22), 0.055 * hl, 0.06 * hl, 0, { k: 0.05 * hl });
  r.eyes = [X((a.eyeX ?? 0.2) * hw, 0.07, 0.3), 0.05 * hl * (a.eye ?? 1)]; r.nose = [X(0, -0.02, 0.92), hl];
  // ears
  const ear = a.ear * hl, ew = a.earW ?? 0.42, el = a.earUp ?? 0.5;
  if (a.earFan) for (const s of [1, -1]) { const f = a.earFan, e0 = X(s * 0.23, 0.02, 0.1); r.tube(head, [[0, 0, 0], [0.09, 0, -0.08], [0.2, -0.07, -0.25], [0.3, -0.16, -0.45], [0.34, -0.26, -0.62], [0.33, -0.31, -0.72]].map(([x, y, z]) => [e0[0] + s * x * ear * 1.3, e0[1] + y * ear * 1.3, e0[2] + z * ear * 1.25]), [0.2, 0.34, 0.52, 0.56, 0.36, 0.02].map((v) => v * ear * (0.75 + 0.25 * f)), 'fur', { segs: 18, flat: 0.055 }); }
  else for (const s of [1, -1]) { const e0 = X(s * 0.17 * hw, 0.17, 0.02), e1 = [e0[0] + s * Math.cos(el) * ear, e0[1] + Math.sin(el) * ear, e0[2] - 0.15 * ear]; r.tube(head, [0, 0.12, 0.35, 0.65, 0.88, 1].map((t) => e0.map((v, i) => lerp(v, e1[i], t))), [0.6, 0.85, 1, 0.8, 0.45, 0.02].map((v) => v * ear * ew * 0.5), 'fur', { segs: 8, flat: 0.45 }); }
  a.horns?.((pts, rad, look = 'horn') => { for (const s of [1, -1]) r.tube(head, pts.map(([x, y, z]) => X(s * x, y, z)), rad.map((v) => v * hl), look); });
  if (a.mane) r.add(nA, [0, n0[1] + nr * 0.9, n0[2] - 0.03 * h], [0, n2[1] + nr * 0.6, n2[2] - 0.06 * h], nr * a.mane, nr * a.mane * 0.7, 0, { k: 0.02 * h, w: [0.3, 1, 1] });
  if (a.ruff) { r.add(nB, [0, n1[1] - nr * 0.2, n1[2]], [0, n2[1], n2[2] - 0.03 * h], nr * 2.2 * a.ruff, nr * 2.0 * a.ruff, 2, { k: 0.05 * h, w: [0.9, 1.1, 0.8] }); r.add(nA, [0, n0[1] - D * 0.1, n0[2]], n1, nr * 2.1 * a.ruff, nr * 2.2 * a.ruff, 2, { k: 0.06 * h, w: [0.8, 1.1, 0.8] }); }
  r.trunk = [];
  if (a.trunk) { let p = X(0, -0.06, 0.78), par = head; const n = 5, step = a.trunk * h / n; for (let i = 0; i < n; i++) { const b = r.bone(par, p), q = [0, p[1] - step * (i ? 1 : 0.86), p[2] + (i ? -0.02 : 0.36) * step]; r.add(b, p, q, lerp(0.15, 0.055, i / n) * hl, lerp(0.15, 0.055, (i + 1) / n) * hl, 0, { k: 0.05 * hl }); r.trunk.push(b); par = b; p = q; } }
  // tail
  r.tail = []; { let p = [0, h * back - D * 0.17, zp - D * 0.24], par = pelvis; const n = 4, st = a.tail * h / n; for (let i = 0; i < n; i++) { const b = r.bone(par, p), q = [0, p[1] - st * Math.sin(a.tailDown ?? 1.35), p[2] - st * Math.cos(a.tailDown ?? 1.35)]; r.add(b, p, q, (a.tailR ?? 0.02) * h * (i ? 1 : 1.3), (a.tailR ?? 0.02) * h * (i === n - 1 ? (a.tuft ?? 1) : 1), 0, { k: 0.03 * h }); r.tail.push(b); par = b; p = q; } }
  // legs
  const fr = (a.foot ?? 0.045) * h;
  for (const front of [false, true]) for (const s of [1, -1]) {
    const x = s * W * D * (a.stance ?? 0.3), z = front ? zc * 0.72 : zp * 0.96, on = front ? chest : pelvis, el2 = h - D * (front ? 0.86 : 0.9), B = a.pillar ? 0.35 : 1;
    const J = front ? [[x, yc - 0.02 * h, z + 0.03 * h * B], [x * 1.06, el2, z - 0.07 * h * B], [x, el2 * 0.5, z + 0.012 * h], [x, fr * 0.8, z - 0.005 * h]]
      : [[x * 0.92, yp + 0.02 * h, z + 0.02 * h], [x * 1.1, el2, z + 0.12 * h * B], [x, el2 * 0.62, z - 0.12 * h * B], [x, fr * 0.8, z - 0.06 * h * B]];
    const b0 = r.bone(on, J[0]), b1 = r.bone(b0, J[1]), b2 = r.bone(b1, J[2]), b3 = r.bone(b2, J[3]);
    r.add(on, [J[0][0] * 0.9, J[0][1] + 0.05 * h, J[0][2]], J[1], T * (front ? 2 : 2.5), T * 1.5, 0, { k: 0.1 * h, w: [0.62, 1, 1.1] });
    r.add(b0, J[0], J[1], T * (front ? 1.8 : 2.4), T * (front ? 1.2 : 1.45), 0, { k: 0.08 * h, w: [0.72, 1, 1.1] });
    r.add(b1, J[1], J[2], T * (front ? 1.2 : 1.4), T * 0.74, 0, { k: 0.04 * h }); r.add(b2, J[2], [J[3][0], J[3][1] + fr * 0.4, J[3][2]], T * 0.76, T * (a.pillar ? 0.9 : 0.55), 1, { k: 0.02 * h });
    r.add(b3, [J[3][0], fr * 0.75, J[3][2]], [J[3][0], fr * 0.6, J[3][2] + fr * (a.paw ?? 0.6)], fr * 0.72, fr * 0.78, 3, { k: 0.02 * h });
    const d = (p, q) => Math.hypot(p[1] - q[1], p[2] - q[2]); r.legs.push({ hip: b0, knee: b1, hock: b2, foot: b3, side: s, front, l1: d(J[0], J[1]), l2: d(J[1], J[2]), rest: J });
  }
  r.height = Math.max(h, n2[1] + 0.3 * hl); r.reach = L + NL; r.cell = 0.024 * h * Math.min(1, 0.7 + a.leg * 6); r.fineCell = r.cell * 0.42; r.L = h - D;
  const lo = X(0, 0, 0); r.box = { lo: [-0.34 * hl, Math.min(lo[1], r.nose[0][1]) - 0.3 * hl, n2[2] - 0.22 * hl], hi: [0.34 * hl, lo[1] + 0.32 * hl, r.nose[0][2] + 0.12 * hl] };
  if (a.trunk) r.box.hi[2] = r.nose[0][2] - 0.02 * hl;
  r.stride = a.stride ?? 1.5 * (h - D * 0.6); r.runStride = r.stride * 2.1;
  // which bend of the neck brings the mouth down to the grass
  r.mouth = X(0, -0.1, 0.92); const reach = (q) => { const p = [n0, n1, n2].map((v) => v.slice()); const rot = (v, c, e) => [v[0], c[1] + (v[1] - c[1]) * Math.cos(e) - (v[2] - c[2]) * Math.sin(e), c[2] + (v[1] - c[1]) * Math.sin(e) + (v[2] - c[2]) * Math.cos(e)];
    let m = r.mouth, B1 = p[1], H1 = p[2]; m = rot(m, p[2], q * 0.1); m = rot(m, B1, q * 0.4); m = rot(m, n0, q * 0.6); return m; };
  r.graze = 0; if (!a.browse) for (let q = 0; q < 2.6; q += 0.05) { const m = reach(q); r.graze = q; if (m[1] < 0.03 * h || (q > 0.8 && m[2] < zc * 0.72 + 0.34 * h)) break; }
  r.look = a;
  return r;
}

// ---- upright birds: penguins --------------------------------------------------------------------------------------------------
function penguin(a) {
  const r = new Plan(), h = a.h, X = (x, y, z) => [x * h, y * h, z * h], k = 0.1 * h;
  const pelvis = r.bone(-1, X(0, 0.25, 0)), belly = r.bone(pelvis, X(0, 0.42, 0)), chest = r.bone(belly, X(0, 0.58, 0)), neck = r.bone(chest, X(0, 0.76, 0)), head = r.bone(neck, X(0, 0.87, 0.01)); Object.assign(r, { pelvis, belly, chest, neck: [neck], head, arms: [], tail: [], trunk: [] });
  r.add(pelvis, X(0, 0.2, -0.01), X(0, 0.32, 0), 0.115 * h, 0.15 * h, 0, { k }); r.add(belly, X(0, 0.32, 0.005), X(0, 0.52, 0.01), 0.155 * h, 0.148 * h, 0, { k }); r.add(chest, X(0, 0.52, 0.01), X(0, 0.7, 0), 0.146 * h, 0.09 * h, 0, { k });
  r.add(neck, X(0, 0.7, 0), X(0, 0.84, 0.005), 0.085 * h, 0.062 * h, 0, { k: 0.05 * h }); r.add(head, X(0, 0.88, 0), X(0, 0.885, 0.035), 0.066 * h, 0.05 * h, 0, { k: 0.03 * h }); r.tube(head, [X(0, 0.882, 0.07), X(0, 0.878, 0.11), X(0, 0.862, 0.15), X(0, 0.85, 0.165)], [0.02, 0.014, 0.007, 0.001].map((v) => v * h), 'beak');
  r.add(pelvis, X(0, 0.14, -0.08), X(0, 0.05, -0.17), 0.045 * h, 0.012 * h, 0, { k: 0.05 * h, w: [1.2, 1, 0.7] });
  for (const s of [1, -1]) {
    const up = r.bone(chest, X(s * 0.115, 0.66, 0)); r.add(up, X(s * 0.12, 0.65, 0), X(s * 0.165, 0.33, -0.01), 0.05 * h, 0.03 * h, 0, { k: 0.02 * h, w: [0.3, 1, 1.15] }); r.arms.push({ up, fo: null, ha: null, side: s });
    const hip = r.bone(pelvis, X(s * 0.065, 0.2, 0)), knee = r.bone(hip, X(s * 0.065, 0.115, 0.02)), foot = r.bone(knee, X(s * 0.065, 0.04, -0.005)); r.add(hip, X(s * 0.065, 0.2, 0), X(s * 0.065, 0.1, 0.01), 0.065 * h, 0.045 * h, 0, { k: 0.05 * h }); r.add(knee, X(s * 0.065, 0.1, 0.01), X(s * 0.065, 0.035, 0), 0.04 * h, 0.022 * h, 1, { k: 0.02 * h }); r.add(foot, X(s * 0.065, 0.018, 0.0), X(s * 0.075, 0.014, 0.085), 0.024 * h, 0.022 * h, 3, { k: 0.01 * h, w: [1.6, 0.7, 1] });
    r.legs.push({ hip, knee, foot, side: s, l1: Math.hypot(0.085, 0.02) * h, l2: Math.hypot(0.075, 0.025) * h });
  }
  r.height = h; r.cell = 0.022 * h; r.fineCell = 0.01 * h; r.box = { lo: X(-0.1, 0.8, -0.1), hi: X(0.1, 0.97, 0.1) }; r.eyes = [X(0.05, 0.895, 0.03), 0.011 * h]; r.nose = [X(0, 2, 2), h]; r.stride = 0.32 * h; r.runStride = 0.5 * h; r.L = 0.2 * h; r.look = a; r.waddle = true; r.graze = 0;
  return r;
}

export function planOf(name) {
  if (name === 'man' || name === 'woman') return human({ female: name === 'woman' });
  const a = ANIMALS[name]; return a.plan === 'penguin' ? penguin(a) : beast(a);
}

// ---- skin: plain arrays for the graphics card ------------------------------------------------------------------------------------
// aMat: people: which part it is, blended (skin, hair, top, legs; shoes are what is left, a glass is -1 everywhere);
// animals: colour, and how much of the pattern shows. aBone: two bones, the share of the first, light reaching into folds
export function build(name, far = false) {
  const r = planOf(name), f = far ? 2.3 : 1, g = buildSkin({ muscles: r.muscles, nBones: r.bones.length, cell: r.cell * f, fine: r.box, fineCell: r.fineCell * f * (far ? 1.35 : 1), soft: 0.7 });
  const n = g.position.length / 3, out = { position: [...g.position], normal: [...g.normal], index: [...g.index], aMat: [], aBone: [] }, solid = r.muscles.map((m, i) => [m, r.tags[i]]).filter(([m]) => !m.carve);
  for (let v = 0; v < n; v++) {
    const x = g.position[3 * v], y = g.position[3 * v + 1], z = g.position[3 * v + 2], w = [0, 0, 0, 0, 0]; let best = 1e9;
    for (const [m, t] of solid) { const d = distance(m, x, y, z); if (d < best) { best = d; w.fill(0); w[t] = 1; } }
    if (r.people) out.aMat.push(w[0], w[1], w[2], w[3]); else out.aMat.push(...coat(r, x, y, z, g.normal[3 * v], g.normal[3 * v + 1], g.normal[3 * v + 2], w));
    const a = g.skinWeight[4 * v], b = g.skinWeight[4 * v + 1]; out.aBone.push(g.skinIndex[4 * v], g.skinIndex[4 * v + 1], a / Math.max(1e-6, a + b), g.ao[v]);
  }
  for (const p of r.parts) {
    if (far && p.look === GLASS) continue; const base = out.position.length / 3; out.position.push(...p.position); out.normal.push(...p.normal); for (const i of p.index) out.index.push(i + base);
    for (let v = 0; v < p.position.length / 3; v++) { if (p.look === GLASS) out.aMat.push(-1, -1, -1, -1); else out.aMat.push(...(r.look.parts?.[p.look] ?? { fur: r.look.coat.side, horn: [0.2, 0.17, 0.13], tusk: [0.62, 0.55, 0.42], beak: [0.03, 0.03, 0.03] }[p.look]), p.look === 'fur' ? 0.3 : -1); out.aBone.push(p.bone, p.bone, 1, 0.95); }
  }
  // triangles look outwards
  const P = out.position, N = out.normal, I = out.index;
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]], e = (i, j, q) => P[i + q] - P[j + q], X = [e(b, a, 1) * e(c, a, 2) - e(b, a, 2) * e(c, a, 1), e(b, a, 2) * e(c, a, 0) - e(b, a, 0) * e(c, a, 2), e(b, a, 0) * e(c, a, 1) - e(b, a, 1) * e(c, a, 0)]; if (X[0] * (N[a] + N[b] + N[c]) + X[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + X[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) [I[t + 1], I[t + 2]] = [I[t + 2], I[t + 1]]; }
  return { position: new Float32Array(P), normal: new Float32Array(N), index: new Uint32Array(I), aMat: new Float32Array(out.aMat), aBone: new Float32Array(out.aBone) };
}
function coat(r, x, y, z, nx, ny, nz, w) {
  const a = r.look, c = a.coat, h = a.h; if (a.paint) return a.paint({ x: x / h, y: y / h, z: z / h, nx, ny, nz, leg: w[1] || w[3], ruff: w[2], hoof: w[3], mix: mix3, smooth, c });
  const up = ny, low = smooth(0.62, 0.25, y / h); let col = up > 0 ? mix3(c.side, c.back, smooth(0.1, 0.8, up)) : mix3(c.side, c.belly, smooth(0.0, 0.7, -up) * (1 - low));
  col = mix3(col, c.leg ?? c.side, low * 0.9); if (w[2]) col = c.ruff ?? c.back; if (w[3]) col = mix3(col, c.hoof ?? [0.05, 0.045, 0.04], smooth(0.1, 0.04, y / h));
  const [np, hl] = r.nose, d = Math.hypot(y - np[1], z - np[2]) / hl; if (Math.abs(x) < 0.4 * hl && c.nose) col = mix3(col, c.nose, smooth(0.3, 0.12, d));
  return [...col, w[3] ? 0 : 1 - low * (a.legsPlain ?? 0)];
}

// ---- movements: for each clip rows of bone matrices (three texels a bone), the last row as the first -----------------------------------
const q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), v1 = new THREE.Vector3();
class Pose {
  constructor(r) { this.r = r; this.rest = r.bones.map((b) => new THREE.Vector3(...b.p)); this.P = this.rest.map((p) => p.clone()); this.Q = r.bones.map(() => new THREE.Quaternion()); }
  root(b, dx, dy, dz, pitch = 0, yaw = 0, roll = 0) { this.P[b].copy(this.rest[b]).add(v1.set(dx, dy, dz)); this.Q[b].setFromEuler(e1.set(pitch, yaw, roll)); }
  // an arm: the body is sculpted with the arms held away, so that sleeves and trousers do not grow together
  arm(b, pitch, yaw, roll, side) { this.turn(b, 0, 0, 0); this.Q[b].copy(this.Q[this.r.bones[b].parent]).multiply(q1.setFromEuler(e1.set(pitch, yaw, roll))).multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), -side * (this.r.roll ?? 0.4))); }
  turn(b, pitch = 0, yaw = 0, roll = 0) { const p = this.r.bones[b].parent; this.P[b].copy(this.rest[b]).sub(this.rest[p]).applyQuaternion(this.Q[p]).add(this.P[p]); this.Q[b].copy(this.Q[p]).multiply(q1.setFromEuler(e1.set(pitch, yaw, roll))); }
  // thigh and shin so that the ankle comes to (y, z); fwd: the knee bends forwards (1) or back (-1). All in the plane of the walk
  leg(l, y, z, fwd, end = l.foot, footTilt = 0) {
    const b = l.hip, p = this.r.bones[b].parent; this.P[b].copy(this.rest[b]).sub(this.rest[p]).applyQuaternion(this.Q[p]).add(this.P[p]);
    const H = this.P[b]; let dy = y - H.y, dz = z - H.z, d = Math.hypot(dy, dz); const max = (l.l1 + l.l2) * 0.998, min = Math.abs(l.l1 - l.l2) * 1.02 + 1e-4; if (d > max) { dy *= max / d; dz *= max / d; d = max; } if (d < min) { dy *= min / d; dz *= min / d; d = min; }
    const a0 = Math.atan2(dz, -dy), c = Math.acos(clamp((l.l1 * l.l1 + d * d - l.l2 * l.l2) / (2 * l.l1 * d), -1, 1)), a = a0 + fwd * c, ky = H.y - Math.cos(a) * l.l1, kz = H.z + Math.sin(a) * l.l1, ay = H.y + dy, az = H.z + dz, a2 = Math.atan2(az - kz, ky - ay);
    const R = this.rest, r0 = Math.atan2(R[l.knee].z - R[b].z, R[b].y - R[l.knee].y), r1 = Math.atan2(R[end].z - R[l.knee].z, R[l.knee].y - R[end].y);
    const x = H.x; this.Q[b].setFromEuler(e1.set(-(a - r0), 0, 0)); this.P[l.knee].set(x + R[l.knee].x - R[b].x, ky, kz); this.Q[l.knee].setFromEuler(e1.set(-(a2 - r1), 0, 0)); this.P[end].set(x + R[end].x - R[b].x, ay, az); this.Q[end].setFromEuler(e1.set(footTilt, 0, 0));
  }
  write(out, o) {
    for (let b = 0; b < this.P.length; b++) { const { x, y, z, w } = this.Q[b], p = this.P[b], r = this.rest[b], m = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], t = [p.x, p.y, p.z];
      for (let i = 0; i < 3; i++, o += 4) { out[o] = m[3 * i]; out[o + 1] = m[3 * i + 1]; out[o + 2] = m[3 * i + 2]; out[o + 3] = t[i] - (m[3 * i] * r.x + m[3 * i + 1] * r.y + m[3 * i + 2] * r.z); } }
  }
}
// where a foot is in its cycle u (0: it touches down): on the ground for the share duty, then through the air. → [forwards, height, tilt]
function step(u, duty, stride, lift) {
  u -= Math.floor(u); const half = stride * duty / 2; if (u < duty) { const t = u / duty; return [lerp(half, -half, t), 0, 0.5 * smooth(0.7, 1, t)]; }
  const t = (u - duty) / (1 - duty), s = t * t * (3 - 2 * t); return [lerp(-half, half, s), lift * Math.sin(Math.PI * Math.pow(t, 0.85)), lerp(0.55, -0.22, smooth(0, 0.75, t)) * (1 - smooth(0.85, 1, t))];
}
const PEOPLE_CLIPS = {
  walk: { n: 32, s: 1 }, stand: { n: 40, s: 7 }, chat: { n: 48, s: 6 }, drink: { n: 56, s: 9 }, photo: { n: 24, s: 5 }, sit: { n: 32, s: 8 }, wave: { n: 32, s: 1.6 }, run: { n: 28, s: 1 }, pedal: { n: 24, s: 1 },
};
const BEAST_CLIPS = { walk: { n: 32, s: 1 }, run: { n: 28, s: 1 }, graze: { n: 48, s: 7 }, stand: { n: 40, s: 8 } };
export const clipsOf = (name, people = name === 'man' || name === 'woman') => { const t = people ? PEOPLE_CLIPS : BEAST_CLIPS, out = {}; let row = 0; for (const [k, c] of Object.entries(t)) { out[k] = { row, n: c.n, seconds: c.s }; row += c.n + 1; } return { clips: out, rows: row }; };

// The same movements for a body that was not sculpted here but measured out elsewhere (people.js): only its joints are known,
// seventeen in the order of tools/earth/people/build-meshes.mjs
export function planFrom(joints, height) {
  const r = { bones: joints.map((p, i) => ({ parent: [-1, 0, 1, 2, 3, 2, 5, 6, 0, 8, 9, 2, 11, 12, 0, 14, 15][i], p })), pelvis: 0, belly: 1, chest: 2, neck: 3, head: 4, arms: [], legs: [], height, people: true, roll: 0.16 }, d = (a, b) => Math.hypot(joints[a][1] - joints[b][1], joints[a][2] - joints[b][2]);
  for (const [k, side] of [[5, 1], [11, -1]]) { r.arms.push({ up: k, fo: k + 1, ha: k + 2, side }); r.legs.push({ hip: k + 3, knee: k + 4, foot: k + 5, side, l1: d(k + 3, k + 4), l2: d(k + 4, k + 5) }); }
  r.stride = 1.42 * joints[8][1] / 0.93; return r;
}

export function bake(name, r = planOf(name)) {
  const p = new Pose(r), { clips, rows } = clipsOf(name, r.people), W = r.bones.length * 3, data = new Float32Array(4 * W * rows);
  for (const [k, c] of Object.entries(clips)) for (let i = 0; i <= c.n; i++) { (r.people ? person : r.waddle ? waddle : animal)(p, r, k, (i % c.n) / c.n); p.write(data, 4 * W * (c.row + i)); }
  return { data, width: W, height: rows, clips, stride: r.stride, runStride: r.runStride ?? r.stride * 1.9, height_m: r.height };
}

function person(p, r, clip, u) {
  const a = u * TAU, S = Math.sin, C = Math.cos, [R, L] = [r.arms[1], r.arms[0]], [, ay, az] = r.bones[r.legs[0].foot].p, hip = r.bones[r.legs[0].hip].p[1], br = S(a), walk = clip === 'walk', run = clip === 'run';
  if (walk || run) {
    const st = run ? r.stride * 1.75 : r.stride, duty = run ? 0.36 : 0.61, bob = run ? 0.045 * C(2 * a - 0.9) - 0.03 : 0.018 * C(2 * a + Math.PI) - 0.018, lean = run ? 0.13 : 0.03;
    p.root(r.pelvis, 0.018 * S(a), bob, 0, lean * 0.6, 0.09 * C(a), 0.035 * S(a)); p.turn(r.belly, 0.01, -0.05 * C(a), -0.025 * S(a)); p.turn(r.chest, lean, -0.14 * C(a), -0.015 * S(a)); p.turn(r.neck, -lean * 0.8, 0.05 * C(a)); p.turn(r.head, -0.02, 0.05 * C(a), 0.01 * S(a));
    for (const l of r.legs) { const [z, y, t] = step(u + (l.side > 0 ? 0 : 0.5), duty, st, run ? 0.2 : 0.1), heel = Math.max(0, t) * 0.13; p.leg(l, ay + y + heel * 0.8, z + az - heel * 0.2, 1, l.foot, t); }
    for (const m of r.arms) { const s = C(a) * (m.side > 0 ? -1 : 1) * (run ? 0.75 : 0.42); p.arm(m.up, -s + (run ? 0.1 : 0.03), 0, m.side * 0.05, m.side); p.turn(m.fo, run ? -1.5 : -0.22 + Math.min(0, -s * 0.5)); p.turn(m.ha, 0); }
    return;
  }
  if (clip === 'sit' || clip === 'pedal') {
    const bike = clip === 'pedal'; p.root(r.pelvis, 0, (bike ? 0.93 : 0.46) - hip, 0, bike ? 0.35 : -0.06); p.turn(r.belly, bike ? 0.12 : 0.06 + 0.008 * br); p.turn(r.chest, bike ? 0.1 : 0.06 + 0.01 * br); p.turn(r.neck, bike ? -0.25 : -0.02); p.turn(r.head, bike ? -0.2 : 0.02, bike ? 0 : 0.35 * S(a), 0);
    for (const l of r.legs) { const b = a + (l.side > 0 ? 0 : Math.PI); if (bike) p.leg(l, 0.33 + 0.17 * C(b), 0.2 + 0.17 * S(b), 1, l.foot, 0.15 + 0.15 * S(b)); else p.leg(l, ay, 0.44 + l.side * 0.03, 1, l.foot, 0); }
    for (const m of r.arms) { if (bike) { p.arm(m.up, -0.95, 0, m.side * 0.04, m.side); p.turn(m.fo, -0.35); } else { p.arm(m.up, -0.5, 0, m.side * 0.06, m.side); p.turn(m.fo, -0.75, -m.side * 0.35); } p.turn(m.ha, bike ? 0 : 0.35); }
    return;
  }
  // on their feet: the weight shifts slowly from one leg to the other
  const sh = 0.022 * S(a), look = clip === 'photo' ? -0.32 : 0; p.root(r.pelvis, sh, -0.006, 0, 0, 0.03 * S(a + 1), sh * 1.1); p.turn(r.belly, 0.005 * br, 0, -sh * 0.8); p.turn(r.chest, look * 0.2 + 0.012 * S(3 * a), 0.03 * S(a + 2), -sh * 0.8);
  const nod = clip === 'chat' ? 0.05 * S(4 * a) + 0.03 * S(7 * a) : 0; p.turn(r.neck, look * 0.5 + nod * 0.4); p.turn(r.head, look * 0.6 + nod, (clip === 'stand' ? 0.5 : 0.22) * S(a) * (clip === 'photo' ? 0.2 : 1), 0.03 * S(2 * a));
  for (const l of r.legs) { p.leg(l, ay, az + l.side * 0.035, 1, l.foot, 0); }
  for (const m of [R, L]) {
    const s = m.side; let up = 0.02, side = s * 0.06, fo = -0.18, tw = 0, ha = 0;
    if (clip === 'chat') { const g = Math.max(0, S(s > 0 ? 2 * a : 3 * a + 2)); up = -0.18 - 0.3 * g; fo = -0.7 - 0.75 * g + 0.12 * S(9 * a) * g; tw = -s * 0.3; }
    if (clip === 'drink' && s < 0) { const sip = smooth(0.55, 0.68, u) * (1 - smooth(0.78, 0.92, u)); up = -0.35 - 0.62 * sip; fo = -1.22 - 0.92 * sip; tw = 0.25 + 0.3 * sip; ha = 0.0 + 0.25 * (1 - sip); if (sip) p.turn(r.head, -0.16 * sip, 0, 0); }
    if (clip === 'photo') { up = -1.15; fo = -0.72; tw = -s * 0.5; side = s * 0.02; }
    if (clip === 'wave' && s < 0) { up = -0.25; side = -2.35; fo = -0.35; tw = 0; p.arm(m.up, up, 0, side, m.side); p.turn(m.fo, 0, 0, -0.45 + 0.4 * S(2 * a)); p.turn(m.ha, 0); continue; }
    p.arm(m.up, up, 0, side, m.side); p.turn(m.fo, fo, tw); p.turn(m.ha, ha);
  }
}

function animal(p, r, clip, u) {
  const a = u * TAU, S = Math.sin, C = Math.cos, A = r.look, h = A.h, moving = clip === 'walk' || clip === 'run', run = clip === 'run', graze = clip === 'graze', hop = run ? 1 : 0;
  const bob = moving ? (run ? 0.045 * h * S(a) : 0.008 * h * C(2 * a)) : 0.002 * h * S(3 * a), pitch = run ? 0.07 * C(a) : 0;
  const kneel = graze ? 0.1 : 0; p.root(r.pelvis, moving && !run ? 0.012 * h * S(a) : 0.004 * h * S(a), bob - 0.012 * h, 0, pitch, 0, moving ? 0.025 * S(a) : 0); p.turn(r.belly, run ? -0.05 * C(a) : 0.002 * S(3 * a), moving ? 0.03 * S(a) : 0); p.turn(r.chest, run ? -0.05 * C(a) : kneel, moving ? -0.05 * S(a) : 0);
  // neck: nods with the steps, goes down to the grass, or up to look around
  const bite = graze ? 0.05 * Math.max(0, S(9 * a)) : 0, down = graze ? r.graze : moving ? (run ? (A.runNeck ?? 0.25) + 0.1 * S(a) : 0.12 + 0.05 * S(2 * a)) : -0.06 + 0.03 * S(a), side = graze ? 0.18 * S(a) : clip === 'stand' ? 0.45 * S(a) * Math.abs(S(a)) : 0;
  p.turn(r.neck[0], down * 0.6 + bite, side * 0.5); p.turn(r.neck[1], down * 0.4, side * 0.4); p.turn(r.head, graze ? r.graze * 0.1 + bite : -down * 0.75, side * 0.4, 0);
  r.trunk.forEach((b, i) => p.turn(b, (i ? 0.1 : 0) + 0.09 * S(a - i * 0.6) + (graze ? 0.16 * i * (0.5 + 0.5 * S(2 * a)) : 0), 0, 0.05 * S(2 * a + i)));
  r.tail.forEach((b, i) => p.turn(b, run ? (i ? 0 : 0.6) : 0, 0, (i ? 0.2 : 0.12) * S((moving ? 1 : 5) * a - i * 0.7) * (graze || clip === 'stand' ? Math.max(0.15, S(a + 1)) : 0.6)));
  for (const l of r.legs) {
    // walk: hind left, front left, hind right, front right; run: a gallop, the hind pair and then the front pair nearly together
    const off = run ? (l.front ? 0.5 : 0) + (l.side > 0 ? 0 : 0.1) : (l.side > 0 ? 0 : 0.5) + (l.front ? 0.25 : 0), J = l.rest, [z, y, t] = moving ? step(u + 1 - off, run ? 0.3 : 0.64, run ? r.runStride : r.stride, (run ? 0.16 : 0.075) * h * (A.pillar ? 0.6 : 1)) : [0, 0, 0];
    // the lowest part of the leg stands upright on the ground and folds back in the air
    const len = Math.hypot(J[2][1] - J[3][1], J[2][2] - J[3][2]), rest = Math.atan2(J[2][2] - J[3][2], J[2][1] - J[3][1]), air = y / (0.16 * h), tilt = rest + (moving ? -z / (r.L * 1.9) * 0.5 : 0) + (l.front ? 1.15 : 0.6) * air * (A.pillar ? 0.5 : 1);
    const fy = J[3][1] + y, fz = J[3][2] + z, hy = fy + Math.cos(tilt) * len, hz = fz + Math.sin(tilt) * len;
    p.leg(l, hy, hz, l.front ? -1 : 1, l.hock); const k = p.P[l.hock]; const an = Math.atan2(fz - k.z, k.y - fy), an0 = Math.atan2(J[3][2] - J[2][2], J[2][1] - J[3][1]);
    p.Q[l.hock].setFromEuler(e1.set(-(an - an0), 0, 0)); const sL = Math.hypot(fz - k.z, k.y - fy), c = len / Math.max(1e-6, sL); p.P[l.foot].set(k.x + J[3][0] - J[2][0], k.y + (fy - k.y) * c, k.z + (fz - k.z) * c); p.Q[l.foot].setFromEuler(e1.set(t * 0.8, 0, 0));
  }
}

function waddle(p, r, clip, u) {
  const a = u * TAU, S = Math.sin, C = Math.cos, h = r.height, go = clip === 'walk' || clip === 'run', bow = clip === 'graze' ? 0.55 : 0; p.root(r.pelvis, go ? 0.02 * h * S(a) : 0, 0, 0, 0.02, go ? 0.18 * C(a) : 0, go ? 0.16 * S(a) : 0.02 * S(a));
  p.turn(r.belly, 0); p.turn(r.chest, bow * 0.2, 0, go ? -0.05 * S(a) : 0); p.turn(r.neck[0], bow * 0.8, clip === 'stand' ? 0.5 * S(a) : 0, 0); p.turn(r.head, bow * 0.7 * (0.8 + 0.2 * S(4 * a)), clip === 'stand' ? 0.5 * S(a) : 0, go ? -0.1 * S(a) : 0);
  for (const m of r.arms) p.turn(m.up, 0, 0, m.side * (go ? 0.4 + 0.08 * S(2 * a) : 0.08 + 0.12 * Math.max(0, S(2 * a)) * (clip === 'stand' ? 1 : 0)));
  for (const l of r.legs) { const [z, y, t] = go ? step(u + (l.side > 0 ? 0 : 0.5), 0.62, r.stride, 0.045 * h) : [0, 0, 0]; p.leg(l, 0.04 * h + y, z - 0.005 * h, 1, l.foot, t * 0.4); }
}
