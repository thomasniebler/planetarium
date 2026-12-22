// One landmark for every borough of a city world: five shapes, each lofted from rings of points, so that the facade
// (towerMaterial in props.js) runs round them in one piece. Beside each stands a lift with a viewing platform.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth } from './noise.js';

export const LIFT = { h: 300, r: 11, gap: 0.16 };       // the platform: height above the plaza, radius (m), half the gap in its railing (radians)
export const LANDMARKS = ['Turning Tower', 'Needle', 'Gate', 'Terraces', 'Braid'];

// sections: { c: [x, y, z] middle, a, b: half widths, turn: radians, p: 2 round .. 8 nearly square, tilt: the ring's own
// up direction (default: up) }, from the bottom to the top. Attribute `along`: metres round the ring; v: metres up
function loft(sections, m) {
  const P = [], A = [], idx = [], n = sections.length;
  // (one width for the whole length, or the windows would lean)
  const wide = sections.reduce((s, q) => Math.max(s, q.a, q.b), 0) * 6.6;
  for (const q of sections) for (let k = 0; k <= m; k++) {
    const t = k / m * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), r = (Math.abs(c) ** (q.p ?? 2) + Math.abs(s) ** (q.p ?? 2)) ** (-1 / (q.p ?? 2)), x = r * c * q.a, z = r * s * q.b, u = q.turn ?? 0;
    const X = x * Math.cos(u) - z * Math.sin(u), Z = x * Math.sin(u) + z * Math.cos(u), w = q.lean ?? 0;       // lean: the ring stands across a path that leans this far towards +x
    P.push(q.c[0] + X * Math.cos(w), q.c[1] - X * Math.sin(w), q.c[2] + Z); A.push(k / m * wide, q.v ?? q.c[1]);
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < m; k++) { const a = i * (m + 1) + k, b = a + m + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('along', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(idx); g.computeVertexNormals();
  // the seam: both of its edges belong to the same wall
  const N = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * (m + 1), b = a + m, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; for (const k of [a, b]) N.setXYZ(k, x / l, y / l, z / l); }
  // lids
  const lid = (i, up) => { const p = [], c = sections[i].c; for (let k = 0; k < m; k++) { const a = 3 * (i * (m + 1) + k), b = a + 3, e = up ? [b, a] : [a, b]; p.push(...c, P[e[0]], P[e[0] + 1], P[e[0] + 2], P[e[1]], P[e[1] + 1], P[e[1] + 2]); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('along', new THREE.Float32BufferAttribute(new Float32Array(2 * m * 3), 2)); o.computeVertexNormals(); return o; };
  return mergeGeometries([g.toNonIndexed(), lid(n - 1, true)]);
}
const steps = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

const SHAPES = [
  () => loft(steps(60, (t) => ({ c: [0, 760 * t, 0], a: 36 * (1 - 0.45 * t), b: 36 * (1 - 0.45 * t), turn: 2.1 * t, p: 5 })), 36),
  () => mergeGeometries([
    loft(steps(40, (t) => ({ c: [0, 1050 * t, 0], a: 30 * (1 - t) ** 1.5 + 6 * (1 - t) + 0.5, b: 30 * (1 - t) ** 1.5 + 6 * (1 - t) + 0.5 })), 32),
    ...[[430, 40, 16], [560, 28, 11], [660, 20, 8]].map(([y, r, h]) => loft(steps(10, (t) => { const k = Math.sin(Math.PI * t) ** 0.45; return { c: [0, y + (t - 0.5) * 2 * h, 0], a: 6 + r * k, b: 6 + r * k }; }), 40)),
  ]),
  // an arch, as a chain would hang, upside down
  () => { const W = 58, H = 430, k = 2.2, y = (x) => H * (1 - (Math.cosh(k * x / W) - 1) / (Math.cosh(k) - 1)); let v = 0, last = null;
    return loft(steps(72, (t) => { const q = 2 * t - 1, x = W * Math.sin(q * Math.PI / 2), Y = y(x), e = 0.05, lean = Math.atan2(2 * e, y(Math.min(W, x + e)) - y(Math.max(-W, x - e))); if (last) v += Math.hypot(x - last[0], Y - last[1]); last = [x, Y]; const w = 9 + 8 * Math.abs(q) ** 2; return { c: [x, Y, 0], a: w, b: w * 1.25, p: 4, lean, v }; }), 28); },
  () => mergeGeometries(Array.from({ length: 9 }, (_, i) => { const r = 45 * (1 - i / 9.6), y = i * 46; return loft(steps(3, (t) => ({ c: [0, y + 46 * t, 0], a: r * (1 - 0.05 * t), b: r * (1 - 0.05 * t), turn: i * 0.32, p: 3 + (i % 2) * 3 })), 36); })),
  () => mergeGeometries([0, 1, 2].map((k) => loft(steps(80, (t) => { const a = k * 2.094 + 4.2 * t, r = 25 * (1 - 0.62 * t) * (0.72 + 0.28 * Math.cos(t * 12)); return { c: [r * Math.cos(a), 880 * t, r * Math.sin(a)], a: 14 * (1 - 0.5 * t), b: 14 * (1 - 0.5 * t), turn: a, p: 3 }; }), 24))),
];
// solid round the foot: [x, z, radius]
const FEET = [[[0, 0, 37]], [[0, 0, 36]], [[-58, 0, 21], [58, 0, 21]], [[0, 0, 45]], [[0, 0, 39]]];

const box = (w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); if (ry) g.rotateY(ry); return g; };
function pylon() {
  const p = [], H = LIFT.h, R = 2.6;
  for (let k = 0; k < 4; k++) p.push(box(0.5, H - 1, 0.5, R, H / 2 - 0.5, 0, k * Math.PI / 2 + Math.PI / 4));
  for (let y = 10; y < H; y += 10) for (let k = 0; k < 4; k++) p.push(box(0.22, 0.4, 3.9, 1.84, y, 0, k * Math.PI / 2));
  const disc = new THREE.CylinderGeometry(LIFT.r, 4, 5, 48, 1).toNonIndexed(); disc.translate(0, H - 2.55, 0); p.push(disc);
  const n = 60; for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < LIFT.gap) continue; p.push(box(0.07, 1.1, 0.07, LIFT.r - 0.2, H + 0.55, 0, a)); p.push(box(0.09, 0.07, 1.18, LIFT.r - 0.2, H + 1.12, 0, a)); }
  return mergeGeometries(p);
}

// { b, kind, x, z: metres from the plaza along the borough's axes, turn, tall, lift: [x, z] }: where a borough's landmark
// stands: near its plaza, away from the boulevards
export function landmarkOf(boroughs, b) {
  if (b.mark) return b.mark;
  const ways = boroughs.links(b).map((l) => Math.atan2(l.dir[1], l.dir[0])).sort((p, q) => p - q); let a = b.wide * 6.28, gap = 0;
  ways.forEach((w, i) => { const n = i + 1 < ways.length ? ways[i + 1] : ways[0] + Math.PI * 2; if (n - w > gap) { gap = n - w; a = w + gap / 2; } });
  const x = 168 * Math.cos(a), z = 168 * Math.sin(a);
  return (b.mark = { b, kind: Math.min(LANDMARKS.length - 1, Math.floor(b.kind * LANDMARKS.length)), a, x, z, tall: 0.8 + 0.5 * b.wide, lift: [106 * Math.cos(a), 106 * Math.sin(a)] });
}

export function createLandmarks({ map, hf, mat, low, shadows }) {
  const group = new THREE.Group(), CAP = 48, m4 = new THREE.Matrix4(), col = new THREE.Color();
  const made = SHAPES.map((f) => { const g = f(); g.setAttribute('aPart', new THREE.InstancedBufferAttribute(new Float32Array(4 * CAP), 4)); const m = new THREE.InstancedMesh(g, mat, CAP); m.setColorAt(0, col); return m; });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.7, roughness: 0.38 }), glass = new THREE.MeshStandardMaterial({ color: 0xbfd8e6, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const lifts = new THREE.InstancedMesh(pylon(), steel, CAP), tube = new THREE.CylinderGeometry(2.25, 2.25, LIFT.h - 5, 24, 1, true); tube.translate(0, (LIFT.h - 5) / 2, 0); const tubes = new THREE.InstancedMesh(tube, glass, CAP);
  // the lift's cabin: a glass bucket, under one's feet while it goes
  const cabin = new THREE.Group(); { const f = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.16, 32), steel), w = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 1.15, 32, 1, true), glass), r = new THREE.Mesh(new THREE.TorusGeometry(2, 0.04, 8, 48), steel); f.position.y = -0.08; w.position.y = 0.58; r.rotation.x = Math.PI / 2; r.position.y = 1.15; cabin.add(f, w, r); } cabin.visible = false;
  for (const m of [...made, lifts, tubes]) { m.count = 0; m.frustumCulled = false; m.castShadow = shadows && m !== tubes; m.receiveShadow = shadows && m !== tubes; group.add(m); } group.add(cabin);
  let here = [];
  const self = {
    group, cabin, list: here,
    // boroughs: those near by, nearest first
    update(boroughs) {
      const n = made.map(() => 0); let k = 0; here = self.list = [];
      for (const b of boroughs.slice(0, CAP)) {
        const q = landmarkOf(map.boroughs, b), v = map.view(b), [x, z] = map.put(b, q.x, q.z), y = hf.H(x, z), a = q.a + Math.PI / 2, i = n[q.kind]++, M = made[q.kind];
        const c = v.c * Math.cos(a) - v.s * Math.sin(a), s = v.s * Math.cos(a) + v.c * Math.sin(a);     // its x: across the way from the plaza
        m4.set(c, 0, -s, x, 0, q.tall, 0, y - 1, s, 0, c, z, 0, 0, 0, 1); M.setMatrixAt(i, m4); M.setColorAt(i, col.setRGB(b.wide, b.seed % 3 ? 0 : 1, 0)); M.geometry.attributes.aPart.setXYZW(i, 0, 0, 0, 1);
        const [lx, lz] = map.put(b, ...q.lift), ly = hf.H(lx, lz), gc = v.c * Math.cos(q.a) - v.s * Math.sin(q.a), gs = v.s * Math.cos(q.a) + v.c * Math.sin(q.a);       // the gap looks towards the plaza
        if (k < CAP) { m4.set(-gc, 0, gs, lx, 0, 1, 0, ly, -gs, 0, -gc, lz, 0, 0, 0, 1); lifts.setMatrixAt(k, m4); tubes.setMatrixAt(k++, m4); }
        here.push({ b, name: LANDMARKS[q.kind], x, y, z, h: q.tall * [760, 1050, 430, 414, 880][q.kind], r: 40, feet: FEET[q.kind].map(([fx, fz, r]) => ({ x: x + c * fx - s * fz, z: z + s * fx + c * fz, r })), lift: { x: lx, y: ly, z: lz, top: ly + LIFT.h, gap: Math.atan2(-gs, -gc) } });
      }
      made.forEach((M, i) => { M.count = n[i]; M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = M.geometry.attributes.aPart.needsUpdate = true; });
      lifts.count = tubes.count = k; lifts.instanceMatrix.needsUpdate = tubes.instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const m of [...made, lifts, tubes]) { m.geometry.dispose(); m.dispose(); } cabin.traverse((o) => o.geometry?.dispose()); steel.dispose(); glass.dispose(); },
  };
  return self;
}
