// A golden crown on the pole of every world one has conquered (src/game/empire.js), and one behind its name. Not to scale, and not by accident.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const R = 0.5, SEAT = Math.sqrt(1 - R * R);      // in radii of the world: a band this wide sits at this height
let made = null;
export function crownShape() {
  if (made) return made; const parts = [], put = (g, x, y, z) => parts.push((g.index ? g.toNonIndexed() : g).translate(x, y, z));
  // the band and its nine points are one sheet of metal, seen from both sides
  const n = 72, pos = [], top = (k) => SEAT + 0.17 + 0.27 * Math.abs(((k * 9 / n + 0.5) % 1) * 2 - 1), at = (k, y, r) => { const a = k / n * 2 * Math.PI; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (let k = 0; k < n; k++) { const a = at(k, SEAT - 0.06, R), b = at(k + 1, SEAT - 0.06, R), c = at(k + 1, top(k + 1), R * 1.13), d = at(k, top(k), R * 1.13); pos.push(...a, ...d, ...b, ...b, ...d, ...c); }
  const sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); sheet.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); sheet.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(pos, (v, i) => { const j = i - i % 3, r = Math.hypot(pos[j], pos[j + 2]); return i % 3 === 1 ? -0.14 : 0.99 * v / r; }), 3)); parts.push(sheet);
  for (const y of [SEAT - 0.04, SEAT + 0.1]) put(new THREE.TorusGeometry(R * (y > SEAT ? 1.04 : 1.01), 0.022, 8, 72).rotateX(Math.PI / 2), 0, y, 0);
  const gems = []; for (let k = 0; k < 9; k++) { const a = k / 9 * 2 * Math.PI, c = Math.cos(a), z = Math.sin(a); const h = a + Math.PI / 9; put(new THREE.SphereGeometry(0.036, 12, 8), Math.cos(h) * R * 1.13, SEAT + 0.46, Math.sin(h) * R * 1.13); gems.push(new THREE.SphereGeometry(0.034, 12, 8).translate(c * R * 1.05, SEAT + 0.035, z * R * 1.05)); }
  const gold = mergeGeometries(parts), stones = mergeGeometries(gems); [...parts, ...gems].forEach((g) => g.dispose());
  return (made = { gold, stones, metal: new THREE.MeshStandardMaterial({ color: 0xffbd3a, metalness: 0.45, roughness: 0.32, emissive: 0x5a3200, emissiveIntensity: 0.7, side: THREE.DoubleSide }), ruby: new THREE.MeshStandardMaterial({ color: 0xff2d6b, roughness: 0.2, emissive: 0x7a0a30, emissiveIntensity: 0.9 }) });
}

// bodies: of a layer; star: its name in the empire; the camera sits in the middle of the layer's scene or near it
export function crownWorlds(bodies, star, empire, camera) {
  for (const b of bodies) {
    const mine = !!b.def.name && empire.count > 0 && empire.own(`${star}/${b.def.name}`);
    if (mine !== !!b.owned) { b.owned = mine; b.label?.classList.toggle('mine', mine); }
    if (mine && !b.crown) { const m = crownShape(); b.crown = new THREE.Group(); b.crown.add(new THREE.Mesh(m.gold, m.metal), new THREE.Mesh(m.stones, m.ruby)); b.tilt.add(b.crown); }
    // gone before one gets there: whoever lands at the pole shall find a pole
    if (b.crown) b.crown.visible = mine && b.group.position.distanceTo(camera.position) > 3.2 * b.group.scale.x;
  }
}
