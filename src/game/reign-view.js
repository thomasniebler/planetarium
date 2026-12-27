// What an empire looks like: the standard and the ring round it that fills up with gold, the emperor in gold, lightning, and the
// wreath of a demigod. Few triangles, few draw calls.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AFTER } from '../surface/waves.js';
import { buildSkin, muscle } from '../surface/creature-mesh.js';
import { noise3, smooth } from '../surface/creature-kit.js';
import { crownShape } from '../solar/crown.js';
import { HOLD_R } from './empire.js';
import { limestone, metres } from './trophy-look.js';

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

// The visitor in gold: a figure in a spacesuit that is cast in one piece, like the creatures (creature-mesh.js), one hand raised to
// the people, the other on the hip, with a cape in the wind. 1.8 units high, looking along z. And two parts with a finish of their own
let cast = null;
// takes the steps of the grid out of a cast skin, without making it thinner (Taubin 1995: one step in, a slightly longer one out)
function even({ position: p, index }, times) {
  const n = p.length / 3, sum = new Float32Array(3 * n), count = new Uint16Array(n);
  for (let t = 0; t < 2 * times; t++) {
    sum.fill(0); count.fill(0);
    for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) { const a = index[i + k], b = index[i + (k + 1) % 3]; count[a]++; for (let c = 0; c < 3; c++) sum[3 * a + c] += p[3 * b + c]; }
    const w = t % 2 ? -0.53 : 0.5; for (let i = 0; i < n; i++) if (count[i]) for (let c = 0; c < 3; c++) p[3 * i + c] += w * (sum[3 * i + c] / count[i] - p[3 * i + c]);
  }
}
function sculpt(low) {
  if (cast) return cast; const m = [], add = (a, b, ra, rb, k = 0.03, w = null, carve = false) => m.push(muscle(0, a, b, ra, rb, { k, w, carve })), ring = (a, r, tube, w = 1) => { for (let i = 0; i < 12; i++) { const p = (j) => { const t = j / 12 * 2 * Math.PI; return [a[0] + Math.cos(t) * r, a[1], a[2] + Math.sin(t) * r * w]; }; add(p(i), p(i + 1), tube, tube, 0.006); } };
  // legs: the left one a step ahead; knee pads, boots with a sole and a cuff
  for (const [hip, knee, foot, out] of [[[0.1, 0.9, 0], [0.135, 0.5, 0.1], [0.15, 0.1, 0.1], 0.12], [[-0.1, 0.9, 0], [-0.15, 0.5, -0.01], [-0.19, 0.1, -0.08], -0.35]]) {
    const at = (t, z = 0) => [knee[0] + (foot[0] - knee[0]) * t, knee[1] + (foot[1] - knee[1]) * t, knee[2] + (foot[2] - knee[2]) * t + z], s = Math.sin(out), c = Math.cos(out), toe = (d, y, x = 0) => [foot[0] + s * d + c * x, y, foot[2] + c * d - s * x];
    add(hip, knee, 0.108, 0.078, 0.05); add(knee, foot, 0.08, 0.072, 0.03); add(at(0, 0.052), at(0.12, 0.052), 0.042, 0.038, 0.015); add(at(0.5), at(0.62), 0.09, 0.093, 0.012); add(at(0.62), at(0.96), 0.082, 0.07, 0.02);
    add(toe(-0.03, 0.075), toe(0.17, 0.066), 0.078, 0.07, 0.03); for (const x of [-0.022, 0.022]) add(toe(-0.06, 0.024, x), toe(0.205, 0.024, x), 0.056, 0.06, 0.006, [1, 0.42, 1]);
  }
  // trunk, belt, chest pack with two knobs, the pack on the back with its two bottles, a hose on either side
  add([0, 0.93, 0], [0, 1.0, 0], 0.158, 0.155, 0.05, [1.06, 1, 0.84]); add([0, 1.1, 0], [0, 1.3, 0], 0.15, 0.185, 0.05, [1.12, 1, 0.84]); add([0.14, 1.4, 0], [-0.14, 1.4, 0], 0.095, 0.095, 0.05); ring([0, 1.04, 0.003], 0.165, 0.021, 0.82); add([0.03, 1.04, 0.142], [-0.03, 1.04, 0.142], 0.026, 0.026, 0.004);
  for (const y of [1.22, 1.3]) add([0.07, y, 0.165], [-0.07, y, 0.165], 0.047, 0.047, 0.004, [1, 1, 0.7]); for (const x of [0.055, 0, -0.055]) add([x, 1.31, 0.2], [x, 1.31, 0.212], 0.015, 0.013, 0.002);
  for (const x of [0.085, -0.085]) { add([x, 1.08, -0.2], [x, 1.42, -0.2], 0.095, 0.095, 0.02); add([x * 1.25, 1.42, -0.12], [x * 1.55, 1.44, 0.04], 0.017, 0.017, 0.006); add([x * 1.55, 1.44, 0.04], [x * 1.1, 1.27, 0.17], 0.017, 0.017, 0.006); }
  // the right arm goes up, the hand is open; the left one rests on the belt
  const joint = (p, r) => add(p, [p[0], p[1] + 0.001, p[2]], r, r, 0.012);
  add([-0.2, 1.4, 0], [-0.35, 1.6, 0.03], 0.086, 0.068, 0.04); joint([-0.35, 1.6, 0.03], 0.074); add([-0.35, 1.6, 0.03], [-0.33, 1.84, 0.08], 0.064, 0.055, 0.02); add([-0.332, 1.8, 0.074], [-0.33, 1.83, 0.08], 0.066, 0.068, 0.008); add([-0.329, 1.87, 0.086], [-0.326, 1.91, 0.092], 0.045, 0.043, 0.015, [1.05, 1, 0.62]);
  for (const [i, x] of [-0.036, -0.012, 0.012, 0.036].entries()) add([-0.326 + x, 1.92, 0.093], [-0.326 + 1.5 * x, 1.99 + 0.014 * (i % 3 ? 1 : 0), 0.1], 0.0155, 0.0135, 0.006); add([-0.29, 1.88, 0.088], [-0.262, 1.93, 0.105], 0.017, 0.014, 0.01);
  add([0.2, 1.4, 0], [0.41, 1.23, -0.05], 0.086, 0.068, 0.04); joint([0.41, 1.23, -0.05], 0.074); add([0.41, 1.23, -0.05], [0.235, 1.07, 0.06], 0.064, 0.054, 0.02); add([0.262, 1.095, 0.043], [0.246, 1.08, 0.053], 0.064, 0.066, 0.008); add([0.215, 1.055, 0.075], [0.17, 1.045, 0.11], 0.044, 0.036, 0.015, [1, 0.8, 1]);
  // neck ring, helmet with a rim round the visor and an ear on each side
  ring([0, 1.475, 0.005], 0.128, 0.026); add([0, 1.61, 0.01], [0, 1.625, 0.01], 0.168, 0.168, 0.015); for (const s of [1, -1]) add([s * 0.155, 1.61, 0], [s * 0.18, 1.61, 0], 0.045, 0.04, 0.006);
  for (let i = 0; i < 16; i++) { const p = (j) => { const t = j / 16 * 2 * Math.PI; return [Math.cos(t) * 0.133, 1.618 + Math.sin(t) * 0.098, 0.012 + 0.176 * Math.sqrt(1 - (Math.cos(t) * 0.133 / 0.176) ** 2 - (Math.sin(t) * 0.098 / 0.176) ** 2)]; }; add(p(i), p(i + 1), 0.0125, 0.0125, 0.004); }
  const cell = low ? 0.024 : 0.013, skin = buildSkin({ muscles: m, nBones: 1, cell, soft: 0, ref: 0.02 });
  if (!low) even(skin, 6);
  // creases where the suit bends: the light needs something to play with
  const pos = skin.position, nor = skin.normal; for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = pos.subarray(i, i + 3), limb = smooth(0.17, 0.24, Math.abs(x)) + smooth(0.92, 0.82, y) * smooth(0.3, 0.36, y), f = Math.min(1, limb) * 0.0024 * Math.sin(y * 78 + 16 * noise3(x * 7, y * 7, z * 7)); for (let c = 0; c < 3; c++) pos[i + c] += nor[i + c] * f; }
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.BufferAttribute(pos, 3)); body.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: pos.length }, (_, i) => 0.35 + 0.65 * skin.ao[Math.floor(i / 3)]), 3)); body.setIndex(skin.index); body.computeVertexNormals();
  const visor = new THREE.SphereGeometry(0.174, 32, 24).translate(0, 1.618, 0.012), cape = new THREE.PlaneGeometry(1, 1, 40, 30), q = cape.attributes.position;
  for (let i = 0; i < q.count; i++) { const u = q.getX(i) * 2, v = 0.5 - q.getY(i), fold = Math.sin(u * 11 + 2 * v) * (0.012 + 0.05 * v), wide = 0.19 + 0.28 * v ** 1.3; q.setXYZ(i, u * wide + 0.12 * v * v, 1.43 - 1.3 * v + 0.05 * v * v * u * u, -0.1 - 0.25 * smooth(0, 0.16, v) + 0.17 * u * u * (1 - v) - 0.24 * v * v + fold); } cape.computeVertexNormals();
  const crown = crownShape(), place = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.62, 0.01), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0.2, 0.05)), new THREE.Vector3(0.19, 0.19, 0.19));
  return (cast = { body, visor, cape, crown: crown.gold.clone().applyMatrix4(place), gems: crown.stones.clone().applyMatrix4(place) });
}
// a laurel wreath of radius 1: two sprays of folded leaves on a twig, open in front, pointing up and outwards
function wreath() {
  const pos = [], uv = [], v = new THREE.Vector3(), out = new THREE.Vector3(), along = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), wide = new THREE.Vector3(), lift = new THREE.Vector3();
  for (const s of [1, -1]) for (let i = 0; i < 13; i++) for (const k of [0, 1, 2]) {       // three to a knot: up, out, down
    const a = s * (Math.PI - 0.05 - i * 0.205 - 0.05 * k), len = (0.52 - 0.012 * i) * (k === 1 ? 1 : 0.9); out.set(Math.sin(a), 0, Math.cos(a)); along.set(-s * Math.cos(a), 0, s * Math.sin(a));
    dir.copy(along).addScaledVector(up, [0.75, 0.05, -0.5][k]).addScaledVector(out, [0.12, 0.42, 0.16][k]).normalize(); lift.copy(out).addScaledVector(up, 0.25 * (1 - k)); lift.addScaledVector(dir, -lift.dot(dir)).normalize(); wide.crossVectors(dir, lift);
    const at = (t, w) => { const u = Math.sin(Math.PI * t ** 0.8) ** 0.85 * 0.088; return v.copy(out).multiplyScalar(1.02).addScaledVector(dir, t * len).addScaledVector(wide, w * u).addScaledVector(lift, 0.045 * Math.abs(w) * Math.sin(Math.PI * t) + 0.1 * t * t).toArray(); };
    for (let j = 0; j < 7; j++) for (const w of [-1, 1]) { const p = at(j / 7, 0), q = at((j + 1) / 7, 0), r = at((j + 1) / 7, w), o = at(j / 7, w), t = w > 0 ? [p, q, r, p, r, o] : [p, r, q, p, o, r]; for (const c of t) { pos.push(...c); uv.push(0, 0); } }
  }
  const leaves = new THREE.BufferGeometry(); leaves.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); leaves.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); leaves.computeVertexNormals();
  const twig = bare(new THREE.TorusGeometry(1, 0.035, 8, 48, Math.PI * 2 - 1).rotateX(Math.PI / 2).rotateY(-Math.PI / 2 - 0.5 + Math.PI)), g = mergeGeometries([leaves, twig]); leaves.dispose(); twig.dispose(); return g;
}
// where it sits: round the skull, which is the thickest there is on the head (ears, horns and frills are not), a little above its
// middle. In the body as it was built: { at, a, b }, half as wide and as long as the skull is there
export function browOf(rig) {
  const on = rig.muscles.filter((m) => m.bone === rig.head && !m.carve), thick = (m) => Math.max(m.ra, m.rb), most = Math.max(...on.map(thick)), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const m of on) if (thick(m) > 0.8 * most) for (const [p, r] of [[m.a, m.ra], [m.b, m.rb]]) for (let c = 0; c < 3; c++) { const mid = (m.a[c] + m.b[c]) / 2, w = m.w?.[c] ?? 1; for (const e of [-r, r]) { const q = mid + (p[c] - mid + e) * w; lo[c] = Math.min(lo[c], q); hi[c] = Math.max(hi[c], q); } }
  const at = lo.map((v, c) => (v + hi[c]) / 2), half = lo.map((v, c) => (hi[c] - v) / 2); at[1] += 0.45 * half[1]; return { at, a: 0.93 * half[0], b: 0.93 * half[2] };
}

// H(x, z): height of the ground there
export function createReignView({ scene, low = false, H, shadows = false }) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xffb938, metalness: low ? 0.35 : 1, roughness: 0.34, emissive: 0x4a2600, emissiveIntensity: 0.3 }), laurel = Object.assign(gold.clone(), { side: THREE.DoubleSide, roughness: 0.3 }), shaded = Object.assign(gold.clone(), { vertexColors: true }), polish = new THREE.MeshStandardMaterial({ color: 0xffa51f, metalness: low ? 0.35 : 1, roughness: 0.14, emissive: 0x3a1a00, emissiveIntensity: 0.3 }), ruby = new THREE.MeshStandardMaterial({ color: 0xff2d6b, roughness: 0.15, emissive: 0x7a0a30, emissiveIntensity: 0.6 }), drape = new THREE.MeshStandardMaterial({ color: 0xd98a1c, metalness: low ? 0.3 : 0.9, roughness: 0.42, side: THREE.DoubleSide, emissive: 0x3a1c00, emissiveIntensity: 0.3 }), plate = new THREE.MeshStandardMaterial({ map: null, color: 0x8c8c8c, metalness: 0.4, roughness: 0.4 }), stone = new THREE.MeshStandardMaterial({ roughness: 0.92, bumpScale: 1.6 }), wood = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.4, metalness: 0.5 });
  const flagMat = new THREE.MeshStandardMaterial({ map: null, color: 0xb4b4b4, side: THREE.DoubleSide, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0.05 });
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
      clearStatue(); const obj = new THREE.Group(), p = sculpt(low), man = new THREE.Group(), step = (w, h, y) => { const o = solid(metres(new RoundedBoxGeometry(w, h, w, 3, 0.05), 0.9), stone); o.position.y = y + h / 2; obj.add(o); };
      step(3.2, 0.9, -0.55); step(2.5, 0.3, 0.35); step(1.95, 1.35, 0.65); step(2.3, 0.22, 2); man.add(solid(p.body, shaded), solid(p.visor, polish), solid(p.crown, polish), solid(p.cape, drape), solid(p.gems, ruby)); man.scale.setScalar(2.7); man.position.y = 2.22; obj.add(man);
      flagMat.map ??= emblem(); plate.map ??= flagMat.map; const S = limestone(); stone.map = S.map; if (!low) stone.bumpMap = S.bump; stone.needsUpdate = true; const sign = solid(new THREE.BoxGeometry(1.2, 0.75, 0.05), plate); sign.position.set(0, 1.33, 0.98); obj.add(sign);
      let y = Infinity; for (let k = 0; k < 6; k++) y = Math.min(y, H(x + 1.4 * Math.cos(k), z + 1.4 * Math.sin(k))); obj.position.set(x, y, z); obj.rotation.y = yaw; scene.add(obj); statue = { obj, up: grown ? 1 : 0, y }; if (!grown) obj.position.y = y - 7.5;
    },
    // a flash of lightning down to p
    bolt(p) {
      const pos = [], strip = (q, r, w) => { for (const [dx, dz] of [[w, 0], [0, w]]) pos.push(q[0] - dx, q[1], q[2] - dz, q[0] + dx, q[1], q[2] + dz, r[0] + dx, r[1], r[2] + dz, q[0] - dx, q[1], q[2] - dz, r[0] + dx, r[1], r[2] + dz, r[0] - dx, r[1], r[2] - dz); };
      // a crooked way from a to b, halved again and again; on it hang thinner ones that lead nowhere
      const way = (a, b, w, n, twigs) => { let l = [a, b], k = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 0.11; for (let i = 0; i < n; i++, k *= 0.6) l = l.flatMap((p, j) => (j ? [[0, 1, 2].map((c) => (p[c] + l[j - 1][c]) / 2 + (Math.random() - 0.5) * k * (c === 1 ? 0.6 : 2)), p] : [p])); l.forEach((p, j) => { if (!j) return; strip(l[j - 1], p, w * (1 - 0.6 * (twigs ? 0 : j / l.length))); if (twigs && j % 9 === 4 && p[1] > 5) way(p, [p[0] + (Math.random() - 0.5) * 16, p[1] - 4 - 9 * Math.random(), p[2] + (Math.random() - 0.5) * 16], w * 0.45, 4, false); }); };
      way([(Math.random() - 0.5) * 16, 80, (Math.random() - 0.5) * 16], [0, 0, 0], 0.035, 6, true);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.9, 3), side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); o.renderOrder = 6; o.layers.set(AFTER); o.frustumCulled = false; o.position.copy(p); scene.add(o); bolts.push({ o, t: 0 });
    },
    // c: a creature; it gets its wreath, and sparks round it. Goes with it: c.obj carries it
    crown(c) {
      leaves ??= wreath(); const g = new THREE.Group(), w = solid(leaves, laurel); w.visible = false; g.add(w);
      const arc = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3)), new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); arc.layers.set(AFTER); arc.frustumCulled = false; g.add(arc);
      c.obj.add(g); halos.add({ c, g, w, arc, brow: null, next: Math.random() * 3 });
    },
    update(dt, t, air = 1) {
      if (flag) { if (flag.up < 1) { flag.up = Math.min(1, flag.up + dt * 1.6); flag.obj.scale.y = Math.max(0.02, 1 - (1 - flag.up) ** 3); } wave(t, air); }
      if (statue?.up < 1) { statue.up = Math.min(1, statue.up + dt / 4); statue.obj.position.y = statue.y - 7.5 * (1 - statue.up) ** 2; }
      bolts = bolts.filter((b) => { b.t += dt; const a = b.t < 0.09 ? 1 : b.t < 0.15 ? 0.15 : Math.max(0, 1 - (b.t - 0.15) / 0.4); b.o.material.opacity = a; if (b.t < 0.55) return true; scene.remove(b.o); b.o.geometry.dispose(); b.o.material.dispose(); return false; });
      for (const h of halos) {
        h.g.visible = h.c.obj.visible && h.c.sp.ready; if (!h.g.visible) continue; if (!h.brow) { h.brow = browOf(h.c.sp.rig); h.w.scale.set(h.brow.a, (h.brow.a + h.brow.b) / 2, h.brow.b); h.w.rotation.x = -0.14; h.w.visible = true; }
        const head = h.c.sp.rig.head; h.c.body.point(head, h.brow.at, h.g.position); if (h.c.body.Q?.[head]) h.g.quaternion.copy(h.c.body.Q[head]); h.next -= dt; h.arc.visible = h.next < 0.35 && Math.floor(h.next * 24) % 3 !== 0;
        if (h.arc.visible) { const p = h.arc.geometry.attributes.position, a = Math.random() * 6.28; for (let i = 0; i < 12; i++) { const q = a + i * 0.32, r = 1.25 + 0.5 * Math.random(); p.setXYZ(i, Math.sin(q) * r * h.brow.a, (Math.random() - 0.3) * h.brow.a * 1.4, Math.cos(q) * r * h.brow.b); } p.needsUpdate = true; } if (h.next < 0) h.next = 1 + 3 * Math.random();
      }
    },
    solids(x, z, r) { const out = [], add = (p, q, h) => { if (p && Math.hypot(p.x - x, p.z - z) < r + q) out.push({ x: p.x, z: p.z, r: q, top: p.y + h }); }; add(flag?.obj.position, 0.1, HH); add(statue?.obj.position, 1.5, 7); return out; },
    carry(M, Q) { for (const o of [flag?.obj, ring, statue?.obj, ...bolts.map((b) => b.o)]) if (o) { o.position.applyMatrix4(M); o.quaternion.premultiply(Q); } if (statue) statue.y = statue.obj.position.y + 7.5 * (1 - statue.up) ** 2; },
    clear() { clearFlag(); clearRing(); clearStatue(); for (const b of bolts) { scene.remove(b.o); b.o.geometry.dispose(); b.o.material.dispose(); } bolts = []; for (const h of halos) { h.arc.geometry.dispose(); h.arc.material.dispose(); } halos.clear(); },
  };
}
