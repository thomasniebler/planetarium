// What the finds of an expedition look like on the ground: crystals on a lump of rock, a ruin that lights up while one reads it,
// the pulse of the scanner that runs over the hills, and a shaft of light over everything it has found. Few triangles and few
// draw calls: it has to run on a phone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AFTER } from '../surface/waves.js';
import { rng } from '../surface/noise.js';
import { RUIN_R, READ_S } from './expedition.js';

const UP = new THREE.Vector3(0, 1, 0), RAYS = 96;
const bare = (g) => { const o = g.index ? g.toNonIndexed() : g; if (o !== g) g.dispose(); for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; };

// six-sided crystals with a point, leaning away from the middle
export function crystals(r) {
  const parts = [], n = 6 + Math.floor(4 * r());
  for (let i = 0; i < n; i++) {
    const h = (i ? 0.25 + 0.45 * r() : 0.85), w = h * (0.13 + 0.08 * r()), g = new THREE.LatheGeometry([[w * 0.8, -0.1], [w, h * 0.12], [w * 0.93, h * 0.74], [w * 0.3, h * 0.95], [0.0001, h]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
    const a = i * 2.4 + r(), tilt = i ? 0.25 + 0.65 * r() : 0.1; g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(a) * tilt, r() * 3, -Math.cos(a) * tilt))); g.translate(i ? Math.cos(a) * 0.16 : 0, 0.1, i ? Math.sin(a) * 0.16 : 0); parts.push(bare(g));
  }
  const out = mergeGeometries(parts); parts.forEach((g) => g.dispose()); out.computeVertexNormals(); return out;       // (not indexed: every face stays flat)
}
export function lump(r) {
  const g = new THREE.IcosahedronGeometry(0.42, 1), p = g.attributes.position; const at = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, f = at.get(k) ?? at.set(k, 0.75 + 0.5 * r()).get(k); p.setXYZ(i, p.getX(i) * f * 1.2, p.getY(i) * f * 0.55, p.getZ(i) * f); }
  g.computeVertexNormals(); return g;
}

// stone with cracks, and the same sheet for its glowing signs
let sheets = null;
export function stoneSheets() {
  if (sheets) return sheets; const N = 512, r = rng(77), make = () => { const c = document.createElement('canvas'); c.width = c.height = N; return [c, c.getContext('2d')]; }, [a, x] = make(), [b, y] = make();
  x.fillStyle = '#77787a'; x.fillRect(0, 0, N, N); for (let i = 0; i < 5200; i++) { const v = 90 + 90 * r(); x.fillStyle = `rgba(${v},${v * 0.98},${v * 0.93},${0.1 + 0.25 * r()})`; const s = 1 + 14 * r() ** 3; x.fillRect(r() * N, r() * N, s, s * (0.4 + r())); }
  x.strokeStyle = 'rgba(38,36,34,.6)'; for (let i = 0; i < 16; i++) { x.lineWidth = 0.4 + 0.9 * r(); x.beginPath(); let u = r() * N, v = r() * N; x.moveTo(u, v); for (let k = 0; k < 9; k++) x.lineTo(u += (r() - 0.5) * 60, v += (r() - 0.35) * 60); x.stroke(); }
  y.fillStyle = '#000'; y.fillRect(0, 0, N, N); const sign = (c, colour) => {        // signs nobody can read, in four columns
    const q = rng(4711); c.strokeStyle = colour; c.lineWidth = 5; c.lineCap = 'round'; for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const u = 64 + i * 128, v = 44 + j * 85, s = 24, P = () => [u + (Math.floor(q() * 3) - 1) * s, v + (Math.floor(q() * 3) - 1) * s]; c.beginPath(); c.moveTo(...P()); for (let k = 0; k < 3; k++) c.lineTo(...P()); if (q() < 0.4) { c.moveTo(u + 9, v); c.arc(u, v, 9, 0, 7); } c.stroke(); }
  };
  sign(x, 'rgba(30,30,32,.9)'); sign(y, '#fff'); const tex = (c, col) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (col) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return (sheets = { stone: tex(a, true), signs: tex(b, true) });
}
// one block, a little crooked. uv: how much of the sheet it shows
function block(w, h, d, r, wild = 0.06) {
  const g = new THREE.BoxGeometry(w, h, d, 1, 2, 1), p = g.attributes.position, uv = g.attributes.uv, u = r(), v = r(), at = new Map();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(2)).join(), o = at.get(k) ?? at.set(k, [r(), r(), r()].map((q) => (q - 0.5) * wild * 2)).get(k); p.setXYZ(i, p.getX(i) + o[0] * w, p.getY(i) + o[1] * d, p.getZ(i) + o[2] * d); uv.setXY(i, u + uv.getX(i) * w / 5, v + uv.getY(i) * h / 5); }
  const o = bare(g); o.computeVertexNormals(); return o;
}
// A ring of stones stood on its edge, half of it gone, with an obelisk before it. ground(x, z): height there, relative
function ruin(r, ground) {
  const stones = [], sign = [], put = (list, g, x, y, z, rot) => { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rot)); g.translate(x, y, z); list.push(g); }, R = 5.6, n = 18;
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * Math.PI * 2, y = R * 0.62 + Math.sin(a) * R, gone = i === 3 || i === 4 || i === 6; if (y < -1.2) continue;
    if (gone) { const x = (i === 3 ? 3.4 : i === 4 ? -1.8 : -5) + r(), z = 2 + 2.6 * r(); put(stones, block(1.7, 1.75, 1.5, r), x, ground(x, z) + 0.5, z - 2.5, new THREE.Euler(r() * 0.8, r() * 3, 0.3 + r())); continue; }
    put(sign, block(1.75, 1.95, 1.4, r, 0.05), Math.cos(a) * R, y + ground(0, -2.5), -2.5 + 0.12 * (r() - 0.5), new THREE.Euler(0, 0, a - Math.PI / 2 + Math.PI / 2));
  }
  const y0 = ground(0, 2.2); put(stones, block(2.6, 1, 2.6, r), 0, y0 + 0.1, 2.2, new THREE.Euler(0, 0.2, 0)); put(sign, block(1, 3.6, 0.9, r, 0.04), 0, y0 + 2.2, 2.2, new THREE.Euler(0.04, 0.2, 0.05));
  for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = 5.5 + 3 * r(), x = Math.cos(a) * d, z = Math.sin(a) * d; put(stones, block(0.7 + r(), 0.5 + 1.5 * r(), 0.7 + 0.5 * r(), r, 0.12), x, ground(x, z) + 0.2, z, new THREE.Euler(r() * 0.5, r() * 3, r() * 0.5)); }
  const join = (l) => { const g = mergeGeometries(l); l.forEach((q) => q.dispose()); return g; }; return { stones: join(stones), sign: join(sign) };
}

// a tube of light, fading upwards; drawn from both sides, so that its middle is brightest
function shaftGeometry() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 12, 5, true).translate(0, 0.5, 0), p = g.attributes.position, c = new Float32Array(4 * p.count).fill(1); for (let i = 0; i < p.count; i++) c[4 * i + 3] = (1 - p.getY(i)) ** 1.6; g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g;
}

// H(x, z): height of the ground (or the water on it)
export function createFindsView({ scene, low, H }) {
  const group = new THREE.Group(), items = new Map(), own = [], shaft = shaftGeometry(); let pulse = null; scene.add(group);
  const glow = (colour, opacity) => { const m = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, fog: false }); own.push(m); return m; };
  function add(f) {
    const r = rng(Math.round(Math.abs(f.x * 91 + f.z * 57)) + 3), obj = new THREE.Group(), y = H(f.x, f.z), it = { f, obj, seen: 0, light: 0, done: false, read: 0 }; obj.position.set(f.x, y, f.z);
    const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = !low; obj.add(o); own.push(g, m); return o; };
    if (f.what === 'ruin') {
      const turned = r() * 6.28, c = Math.cos(turned), s = Math.sin(turned), g = ruin(r, (x, z) => H(f.x + c * x + s * z, f.z - s * x + c * z) - y), t = stoneSheets(); obj.rotation.y = turned;
      mesh(g.stones, new THREE.MeshStandardMaterial({ map: t.stone, roughness: 0.95, metalness: 0 })); it.sign = mesh(g.sign, new THREE.MeshStandardMaterial({ map: t.stone, emissiveMap: t.signs, emissive: new THREE.Color(f.colour), emissiveIntensity: 0.25, roughness: 0.9, metalness: 0 })).material;
    } else {
      mesh(lump(r), new THREE.MeshStandardMaterial({ color: 0x4c4844, roughness: 0.95, flatShading: true }));
      it.gem = mesh(crystals(r), new THREE.MeshStandardMaterial({ color: f.colour, emissive: f.colour, emissiveIntensity: 0.18, roughness: 0.16, metalness: 0.05 })); obj.scale.setScalar(f.rare ? 1.15 : 0.8);
    }
    const tall = f.what === 'ruin' ? 130 : 55, beam = new THREE.Mesh(shaft, glow(f.colour, 0)); beam.scale.set(f.what === 'ruin' ? 0.9 : 0.4, tall, f.what === 'ruin' ? 0.9 : 0.4); beam.position.copy(obj.position); beam.layers.set(AFTER); beam.renderOrder = 6; beam.visible = false; it.beam = beam;
    group.add(obj, beam); items.set(f.id, it); return it;
  }
  const view = {
    group, items, add,
    // the pulse from (x, z) out to reach
    scan(x, z, reach) {
      if (!pulse) {
        const pos = new Float32Array(3 * 3 * (RAYS + 1)), col = new Float32Array(4 * 3 * (RAYS + 1)), index = []; for (let i = 0; i <= RAYS; i++) for (let k = 0; k < 3; k++) col.set([0.1, 0.75, 1, [0, 1, 0][k]], 4 * (3 * i + k));
        for (let i = 0; i < RAYS; i++) for (let k = 0; k < 2; k++) { const a = 3 * i + k, b = a + 3; index.push(a, b, a + 1, a + 1, b, b + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(index); pulse = { mesh: new THREE.Mesh(g, glow(0xffffff, 1)), t: 9 }; pulse.mesh.frustumCulled = false; pulse.mesh.layers.set(AFTER); pulse.mesh.renderOrder = 6; group.add(pulse.mesh);
      }
      Object.assign(pulse, { t: 0, x, z, reach });
    },
    get scanning() { return !!pulse && pulse.t < 1; },
    show(id, s = 45) { const it = items.get(id); if (it) { it.seen = 1; it.light = s; } },
    taken(id) { const it = items.get(id); if (!it) return; it.done = true; it.light = 0; if (it.gem) it.obj.visible = false; },
    // eye: where one is
    update(dt, eye, t) {
      if (pulse) {
        pulse.t += dt / 1.8; const k = pulse.t, m = pulse.mesh; m.visible = k < 1;
        if (m.visible) {
          const p = m.geometry.attributes.position, r = pulse.reach * (1 - (1 - k) ** 2), wide = 1.6 + 0.1 * r; m.material.opacity = Math.min(1, 1.8 * (1 - k));
          for (let i = 0; i <= RAYS; i++) { const a = i / RAYS * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), h = H(pulse.x + c * r, pulse.z + s * r) + 0.4 + 0.02 * r; for (let j = 0; j < 3; j++) { const q = Math.max(0.1, r + (j - 1.7) * wide); p.setXYZ(3 * i + j, pulse.x + c * q, h, pulse.z + s * q); } } p.needsUpdate = true;
          for (const it of items.values()) if (!it.done && Math.hypot(it.f.x - pulse.x, it.f.z - pulse.z) < r) { if (!it.fresh) { it.fresh = true; view.show(it.f.id); } } else it.fresh = false;
        }
      }
      for (const it of items.values()) {
        const d = Math.hypot(it.f.x - eye.x, it.f.z - eye.z); it.light = Math.max(0, it.light - dt); it.obj.visible = !(it.gem && it.done) && d < (it.gem ? 400 : 4000);
        const o = Math.min(1, it.light / 6) * Math.min(1, Math.max(0, (d - 3) / 14)) * 0.75; it.beam.visible = o > 0.01; it.beam.material.opacity = o * (0.9 + 0.1 * Math.sin(t * 3 + it.f.x)); it.beam.scale.x = it.beam.scale.z = (it.gem ? 0.25 : 0.7) + d * 0.0032;
        if (it.gem) it.gem.material.emissiveIntensity = 0.18 + (it.light > 0 ? 0.25 + 0.15 * Math.sin(t * 4) : 0);
        if (it.sign) it.sign.emissiveIntensity += ((it.done ? 2.4 : 0.25 + 3 * it.read / READ_S * (0.85 + 0.15 * Math.sin(t * 9))) - it.sign.emissiveIntensity) * Math.min(1, 4 * dt);
      }
    },
    // the ground has another frame
    carry(M, Q) { const v = new THREE.Vector3(); if (pulse) pulse.t = 9; for (const it of items.values()) { it.obj.position.applyMatrix4(M); it.obj.quaternion.premultiply(Q); it.beam.position.copy(it.obj.position); v.copy(it.obj.position); it.f.x = v.x; it.f.z = v.z; } },
    // what the rover can hit and one cannot walk through
    solids(x, z, reach) {
      const out = []; for (const it of items.values()) if (it.sign && Math.hypot(it.f.x - x, it.f.z - z) < reach + RUIN_R) { it.obj.updateMatrixWorld(); for (const [a, b, r] of [[-5.6, -2.5, 1.1], [5.6, -2.5, 1.1], [-4.4, -2.5, 1], [4.4, -2.5, 1], [0, 2.2, 1.35]]) { const p = new THREE.Vector3(a, 0, b).applyMatrix4(it.obj.matrixWorld); out.push({ x: p.x, z: p.z, r, top: p.y + 4 }); } } return out;
    },
    clear() { for (const o of own) o.dispose?.(); own.length = 0; if (pulse) pulse.mesh.geometry.dispose(); pulse = null; items.clear(); group.clear(); },
  };
  return view;
}
