// What an empire looks like: the standard and the ring round it that fills up with gold, the emperor in gold, lightning, and the
// wreath of a demigod. Few triangles, few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AFTER } from '../surface/waves.js';
import { HOLD_R } from './empire.js';

const RED = new THREE.Color(0xff3b5c), GOLD = new THREE.Color(0xffc53a), W = 14, HH = 5, SEG = 120;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const bare = (g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; };

let cloth = null;
function emblem() {           // purple, a crown, and a flash of lightning
  if (cloth) return cloth; const [c, x] = canvas(512, 320);
  const g = x.createLinearGradient(0, 0, 512, 320); g.addColorStop(0, '#6a1fb0'); g.addColorStop(0.55, '#b3207a'); g.addColorStop(1, '#ff6a3c'); x.fillStyle = g; x.fillRect(0, 0, 512, 320);
  x.strokeStyle = '#ffd23f'; x.lineWidth = 14; x.strokeRect(15, 15, 482, 290); x.fillStyle = '#ffd23f'; x.strokeStyle = '#7a3a00'; x.lineWidth = 5; x.lineJoin = 'round';
  const shape = (p) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.stroke(); x.fill(); };
  shape([[166, 122], [150, 56], [202, 90], [256, 40], [310, 90], [362, 56], [346, 122]]); shape([[272, 138], [200, 226], [246, 226], [222, 288], [318, 192], [266, 192], [300, 138]]);
  for (const [a, b] of [[150, 52], [256, 36], [362, 52]]) { x.beginPath(); x.arc(a, b, 11, 0, 7); x.stroke(); x.fill(); }
  cloth = new THREE.CanvasTexture(c); cloth.colorSpace = THREE.SRGBColorSpace; cloth.anisotropy = 4; return cloth;
}

// the visitor, in gold, one hand raised: about 7 m with the plinth
function statueGeometry() {
  const parts = [], put = (g, x, y, z, rx = 0, rz = 0, s = null) => { if (s) g.scale(...s); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))); g.translate(x, y, z); parts.push(bare(g)); }, limb = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 16);
  for (const s of [1, -1]) { put(limb(0.3, 1.1), s * 0.38, 2.9, s * 0.12, -s * 0.12, s * 0.06); put(new THREE.SphereGeometry(0.36, 18, 12), s * 0.42, 2.15, 0.22, 0, 0, [0.95, 0.62, 1.45]); }
  put(limb(0.62, 0.75), 0, 4.25, 0, 0, 0, [1.05, 1, 0.8]); put(new THREE.BoxGeometry(1.05, 1.35, 0.5), 0, 4.45, -0.62); put(new THREE.BoxGeometry(0.62, 0.4, 0.2), 0, 4.35, 0.5);
  put(new THREE.SphereGeometry(0.58, 28, 20), 0, 5.55, 0.02); put(new THREE.TorusGeometry(0.45, 0.07, 10, 28), 0, 5.55, 0.33);
  put(limb(0.22, 0.75), 0.98, 5.2, 0, 0, -0.5); put(limb(0.2, 0.7), 1.18, 6.12, 0.05, 0, 0.12); put(new THREE.SphereGeometry(0.26, 14, 10), 1.12, 6.7, 0.06);
  put(limb(0.22, 0.7), -0.9, 4.45, 0, 0, -0.42); put(limb(0.2, 0.55), -0.88, 3.85, 0.18, -0.5, 0.75); put(new THREE.SphereGeometry(0.25, 14, 10), -0.62, 3.65, 0.36);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; put(new THREE.ConeGeometry(0.09, 0.34, 6), Math.cos(a) * 0.4, 6.13, Math.sin(a) * 0.4); }       // a crown over the helmet
  put(new THREE.CylinderGeometry(0.46, 0.44, 0.14, 24, 1, true), 0, 6, 0);
  const g = mergeGeometries(parts); parts.forEach((p) => p.dispose()); return g;
}
function wreath() {           // leaves of gold in a circle that is open in front
  const parts = []; for (let i = 0; i < 22; i++) { const a = 0.35 + (i / 21) * (Math.PI * 2 - 0.7), g = new THREE.SphereGeometry(0.055, 8, 6); g.scale(0.32, 1.35, 0.75); g.rotateX(i < 11 ? 1 : -1); g.rotateY(-a); g.translate(Math.sin(a) * 0.2, (i % 2) * 0.03, Math.cos(a) * 0.2); parts.push(bare(g)); }
  const g = mergeGeometries(parts); parts.forEach((p) => p.dispose()); return g;
}

// H(x, z): height of the ground there
export function createReignView({ scene, low = false, H, shadows = false }) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xffb938, metalness: low ? 0.35 : 1, roughness: 0.27, emissive: 0x4a2600, emissiveIntensity: 0.35 }), stone = new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 0.85 }), wood = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.4, metalness: 0.5 });
  const flagMat = new THREE.MeshStandardMaterial({ map: null, side: THREE.DoubleSide, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0.16 });
  const solid = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = shadows; return o; };
  let flag = null, ring = null, statue = null, bolts = [], leaves = null; const halos = new Set();
  function wave(t, air) {
    const p = flag.sheet.geometry.attributes.position, amp = air > 0.02 ? 0.3 : 0.07, w = air > 0.02 ? t : 0;      // (without air it is kept out by a wire, as on the Moon)
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 2.9; p.setZ(i, amp * u * Math.sin(u * 7 - w * 5 + 0.7 * p.getY(i)) + 0.12 * u * Math.sin(w * 2.1)); } p.needsUpdate = true; if (air > 0.02 || !flag.still) { flag.sheet.geometry.computeVertexNormals(); flag.still = true; }
  }
  const clearFlag = () => { if (!flag) return; scene.remove(flag.obj); flag.obj.traverse((o) => o.geometry?.dispose()); flag = null; };
  const clearRing = () => { if (!ring) return; scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); ring = null; };
  const clearStatue = () => { if (!statue) return; scene.remove(statue.obj); statue.obj.traverse((o) => o.geometry?.dispose()); statue = null; };
  return {
    get flag() { return flag?.obj.position ?? null; }, get statue() { return statue?.obj.position ?? null; },
    plant(x, z, yaw, grown = false) {
      clearFlag(); flagMat.map ??= emblem(); flagMat.emissiveMap ??= flagMat.map; const obj = new THREE.Group(), pole = solid(new THREE.CylinderGeometry(0.045, 0.06, HH, 10).translate(0, HH / 2, 0), wood), knob = solid(new THREE.SphereGeometry(0.14, 14, 10).translate(0, HH + 0.1, 0), gold), sheet = solid(new THREE.PlaneGeometry(2.9, 1.8, W, 6).translate(1.5, HH - 1, 0), flagMat);
      obj.add(pole, knob, sheet); obj.position.set(x, H(x, z) - 0.05, z); obj.rotation.y = yaw; scene.add(obj); flag = { obj, sheet, up: grown ? 1 : 0, still: false }; obj.scale.y = grown ? 1 : 0.02;
    },
    strike: clearFlag,
    // the ring of ground that has to be held; how much of it is gold already: share
    circle(share) {
      if (share === null || !flag) { clearRing(); return; }
      if (!ring) {
        const pos = new Float32Array(6 * (SEG + 1)), idx = [], c = flag.obj.position; for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2; [HOLD_R, HOLD_R - 0.45].forEach((r, k) => { const x = Math.sin(a) * r, z = Math.cos(a) * r; pos.set([x, H(c.x + x, c.z + z) - c.y + 0.1, z], 6 * i + 3 * k); }); if (i < SEG) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(6 * (SEG + 1)), 3)); g.setIndex(idx);
        ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })); ring.renderOrder = 4; ring.layers.set(AFTER); ring.position.copy(c); scene.add(ring);
      }
      const col = ring.geometry.attributes.color; for (let i = 0; i <= SEG; i++) for (const k of [0, 1]) { const q = i / SEG <= share ? GOLD : RED; col.setXYZ(2 * i + k, q.r, q.g, q.b); } col.needsUpdate = true;
    },
    raise(x, z, yaw, grown = false) {
      clearStatue(); const obj = new THREE.Group(), base = solid(new THREE.CylinderGeometry(1.35, 1.6, 2, 8), stone), man = solid(statueGeometry(), gold); base.position.y = 0.95; obj.add(base, man);
      let y = Infinity; for (let k = 0; k < 6; k++) y = Math.min(y, H(x + 1.4 * Math.cos(k), z + 1.4 * Math.sin(k))); obj.position.set(x, y, z); obj.rotation.y = yaw; scene.add(obj); statue = { obj, up: grown ? 1 : 0, y }; if (!grown) obj.position.y = y - 7.5;
    },
    // a flash of lightning down to p
    bolt(p) {
      const pos = [], at = (y) => (y ? [(Math.random() - 0.5) * 5 * Math.min(1, y / 9), y, (Math.random() - 0.5) * 5 * Math.min(1, y / 9)] : [0, 0, 0]); let a = at(0);
      const strip = (q, r, w) => { for (const [dx, dz] of [[w, 0], [0, w]]) pos.push(q[0] - dx, q[1], q[2] - dz, q[0] + dx, q[1], q[2] + dz, r[0] + dx, r[1], r[2] + dz, q[0] - dx, q[1], q[2] - dz, r[0] + dx, r[1], r[2] + dz, r[0] - dx, r[1], r[2] - dz); };
      for (let y = 3; y <= 72; y += 3) { const b = at(y); strip(a, b, 0.11 + 0.002 * y); if (y % 12 === 0) { let q = b; for (let k = 0; k < 4; k++) { const r = [q[0] + (Math.random() - 0.5) * 6, q[1] - 2.4 * Math.random(), q[2] + (Math.random() - 0.5) * 6]; strip(q, r, 0.05); q = r; } } a = b; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.9, 3), side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); o.renderOrder = 6; o.layers.set(AFTER); o.frustumCulled = false; o.position.copy(p); scene.add(o); bolts.push({ o, t: 0 });
    },
    // c: a creature; it gets its wreath, and sparks round it. Goes with it: c.obj carries it
    crown(c) {
      leaves ??= wreath(); const g = new THREE.Group(), w = solid(leaves, gold), k = Math.max(0.6, Math.min(1.6, c.sp.rig.headLen * 1.5 || 1)); w.scale.setScalar(k); g.add(w);
      const arc = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3)), new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); arc.layers.set(AFTER); arc.frustumCulled = false; g.add(arc);
      const head = c.body.P ? c.sp.rig.at(c.sp.rig.head) : [0, 1, 0], rest = [head[0], Math.max(c.sp.rig.height, head[1]) + 0.1, head[2]]; c.obj.add(g); halos.add({ c, g, arc, rest, k, next: Math.random() * 3 });
    },
    update(dt, t, air = 1) {
      if (flag) { if (flag.up < 1) { flag.up = Math.min(1, flag.up + dt * 1.6); flag.obj.scale.y = Math.max(0.02, 1 - (1 - flag.up) ** 3); } wave(t, air); }
      if (statue?.up < 1) { statue.up = Math.min(1, statue.up + dt / 4); statue.obj.position.y = statue.y - 7.5 * (1 - statue.up) ** 2; }
      bolts = bolts.filter((b) => { b.t += dt; const a = b.t < 0.09 ? 1 : b.t < 0.15 ? 0.15 : Math.max(0, 1 - (b.t - 0.15) / 0.4); b.o.material.opacity = a; if (b.t < 0.55) return true; scene.remove(b.o); b.o.geometry.dispose(); b.o.material.dispose(); return false; });
      for (const h of halos) {
        h.g.visible = h.c.obj.visible; if (!h.g.visible) continue; h.c.body.point(h.c.sp.rig.head, h.rest, h.g.position); h.g.rotation.y = 0.6 * t; h.next -= dt; h.arc.visible = h.next < 0.35 && Math.floor(h.next * 24) % 3 !== 0;
        if (h.arc.visible) { const p = h.arc.geometry.attributes.position, a = Math.random() * 6.28; for (let i = 0; i < 12; i++) { const q = a + i * 0.32, r = h.k * (0.27 + 0.1 * Math.random()); p.setXYZ(i, Math.sin(q) * r, (Math.random() - 0.5) * 0.16, Math.cos(q) * r); } p.needsUpdate = true; } if (h.next < 0) h.next = 1 + 3 * Math.random();
      }
    },
    solids(x, z, r) { const out = [], add = (p, q, h) => { if (p && Math.hypot(p.x - x, p.z - z) < r + q) out.push({ x: p.x, z: p.z, r: q, top: p.y + h }); }; add(flag?.obj.position, 0.1, HH); add(statue?.obj.position, 1.5, 7); return out; },
    carry(M, Q) { for (const o of [flag?.obj, ring, statue?.obj, ...bolts.map((b) => b.o)]) if (o) { o.position.applyMatrix4(M); o.quaternion.premultiply(Q); } if (statue) statue.y = statue.obj.position.y + 7.5 * (1 - statue.up) ** 2; },
    clear() { clearFlag(); clearRing(); clearStatue(); for (const b of bolts) { scene.remove(b.o); b.o.geometry.dispose(); b.o.material.dispose(); } bolts = []; for (const h of halos) { h.arc.geometry.dispose(); h.arc.material.dispose(); } halos.clear(); },
  };
}
