// The other visitors from further away. Close by, a visitor is a figure with joints or a whole rover: 27 and 37 draw calls, each of them.
// Only a few people get that, the nearest. Everybody else comes out of one box: simple shapes, a handful of draw calls for all of them together.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// What one picture may spend, and up to which distance (m) it is worth it. Who has it keeps it a little longer (KEEP), or two people
// side by side would change places in every picture
export const BUDGET = { figure: { most: 5, within: 70 }, ship: { most: 6, within: 400 }, name: { most: 12, within: 300 } }, KEEP = 1.2;

// list: [{ id, dist, had, first? }] -> the ids of those who get the good one. first: before all others (somebody who is saying something)
export function choose(list, { most, within }) {
  const d = (o) => (o.had ? o.dist / KEEP : o.dist);
  return new Set(list.filter((o) => d(o) < within).sort((a, b) => !!b.first - !!a.first || d(a) - d(b)).slice(0, most).map((o) => o.id));
}

// How much nearer everything looks through a narrow lens: distances count as at 60 degrees
export const lens = (fov) => Math.min(1, Math.tan(fov * Math.PI / 360) / Math.tan(Math.PI / 6));

// the colour of a painted material at a place of its picture, for one that is a canvas; otherwise null
function painted(map) {
  const cv = map?.image, d = cv?.getContext?.('2d')?.getImageData(0, 0, cv.width, cv.height)?.data; if (!d) return null;
  return (u, v, c) => { const x = Math.min(cv.width - 1, Math.floor((u - Math.floor(u)) * cv.width)), y = Math.min(cv.height - 1, Math.floor((map.flipY ? 1 - (v - Math.floor(v)) : v - Math.floor(v)) * cv.height)), i = 4 * (y * cv.width + x); return c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); };
}
// Everything under `root` in one piece, in the colours of its materials
export function bake(root, { least = 0, skip = () => false } = {}) {
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), parts = [], c = new THREE.Color(), c2 = new THREE.Color();
  root.traverse((o) => {
    if (!o.isMesh || skip(o) || o.material.transparent || !o.visible) return; o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < least) return;
    const from = painted(o.material.map), at = (m) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), uv = g.attributes.uv, n = g.attributes.position.count, v = new Float32Array(3 * n);
      for (let i = 0; i < n; i++) { const k = i - i % 3; c.copy(o.material.color); if (from && uv) c.multiply(from((uv.getX(k) + uv.getX(k + 1) + uv.getX(k + 2)) / 3, (uv.getY(k) + uv.getY(k + 1) + uv.getY(k + 2)) / 3, c2)); c.toArray(v, 3 * i); }       // (one colour to a face)
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.morphAttributes = {}; g.applyMatrix4(m); g.setAttribute('color', new THREE.BufferAttribute(v, 3)); parts.push(g);
    };
    const m = new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld); if (!o.isInstancedMesh) { at(m); return; }
    for (let i = 0, x = new THREE.Matrix4(); i < o.count; i++) { o.getMatrixAt(i, x); at(x.premultiply(m)); }
  });
  const out = mergeGeometries(parts); parts.forEach((g) => g.dispose()); return out;
}

// The same with fewer corners: they move to the nearest point of a grid of `step` m, and what has no area left, or is there twice, goes
export function coarse(g, step) {
  const p = g.attributes.position, keep = [], seen = new Set(), at = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v / step));
  for (let i = 0; i < p.count; i += 3) {
    const k = [at(i), at(i + 1), at(i + 2)], key = k.map(String), all = [...key].sort().join('|'); if (new Set(key).size < 3 || seen.has(all)) continue; seen.add(all);
    k.forEach((v, j) => { p.setXYZ(i + j, v[0] * step, v[1] * step, v[2] * step); keep.push(i + j); });
  }
  const out = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) { const v = new Float32Array(3 * keep.length); keep.forEach((i, j) => v.set(a.array.subarray(3 * i, 3 * i + 3), 3 * j)); out.setAttribute(name, new THREE.BufferAttribute(v, 3)); }
  g.dispose(); return out;
}

const col = (g, hex) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); const n = q.attributes.position.count, c = new THREE.Color(hex), v = new Float32Array(3 * n); for (let i = 0; i < n; i++) c.toArray(v, 3 * i); q.setAttribute('color', new THREE.BufferAttribute(v, 3)); return q; };
const SUIT = 0xdadcdc, DARK = 0x4a4e55, GOLD = 0xc8862a;
// the same astronaut as in others.js, in the same places, out of few pieces: body, one arm, one leg, and what is in their own colour
function figure() {
  const cap = (r, l, y, c, sx = 1, sz = 1, z = 0) => col(new THREE.CapsuleGeometry(r, l, 2, 7).scale(sx, 1, sz).translate(0, y, z), c), box = (x, y, z, at, c) => col(new THREE.BoxGeometry(x, y, z).translate(...at), c);
  return {
    body: mergeGeometries([cap(0.17, 0.12, 0.98, SUIT, 1.05, 0.85), cap(0.2, 0.2, 1.28, SUIT, 1.08, 0.82), box(0.4, 0.58, 0.2, [0, 1.28, 0.25], SUIT), box(0.22, 0.15, 0.07, [0, 1.25, -0.185], DARK),
      col(new THREE.SphereGeometry(0.175, 8, 6).translate(0, 1.66, 0), SUIT), col(new THREE.SphereGeometry(0.15, 8, 6).translate(0, 1.66, -0.04), GOLD)]),
    own: mergeGeometries([col(new THREE.TorusGeometry(0.18, 0.025, 4, 9).rotateX(Math.PI / 2).translate(0, 1.05, 0), 0xffffff), box(0.3, 0.09, 0.22, [0, 1.48, 0.252], 0xffffff)]),
    arm: mergeGeometries([cap(0.072, 0.42, -0.24, SUIT), col(new THREE.SphereGeometry(0.068, 6, 5).translate(0, -0.56, 0), DARK)]),
    leg: mergeGeometries([cap(0.092, 0.66, -0.4, SUIT), box(0.14, 0.11, 0.3, [0, -0.845, -0.05], DARK)]),
  };
}

// most: as many as can be on one world (ROOM_MAX in server/rooms.js); a few more do no harm. rover, ship: () -> the whole model, to make a simple one from
export function createFar({ scene, low, most = 32, rover, ship }) {
  const M = low ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 10 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 }), sets = new Map();
  const shapes = () => (shapes.made ??= figure()), m = new THREE.Matrix4(), part = new THREE.Matrix4(), e = new THREE.Euler(), c = new THREE.Color();
  const SHAPES = {
    body: () => shapes().body, own: () => shapes().own, arm: () => shapes().arm, leg: () => shapes().leg,
    rover: () => {
      const car = rover(), wheels = []; car.traverse((o) => { if (o.userData.wheel && !wheels.length) for (let i = 0; i < o.count; i++) { const at = new THREE.Matrix4(); o.getMatrixAt(i, at); wheels.push(col(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12).rotateZ(Math.PI / 2).applyMatrix4(at), 0x2f3134)); } });
      return mergeGeometries([coarse(bake(car, { least: 0.3, skip: (o) => o.isInstancedMesh }), 0.1), ...wheels]);
    },
    ship: () => coarse(bake(ship()), 0.22),
  };
  const view = new THREE.Frustum(), look = new THREE.Matrix4(), ball = new THREE.Sphere(), BALL = { rover: [0, 2.5], ship: [5.5, 7] };       // (middle over the ground and radius, m)
  let all = true; const inSight = (x, y, z, r) => all || view.intersectsSphere(ball.set(ball.center.set(x, y, z), r));
  function put(kind, at, colour = null) {
    let s = sets.get(kind); if (!s) { const room = kind === 'arm' || kind === 'leg' ? 2 * most : most; s = new THREE.InstancedMesh(SHAPES[kind](), M, room); s.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.frustumCulled = false; s.receiveShadow = !low; s.count = 0; if (kind === 'own') s.setColorAt(0, c.set(1, 1, 1)); sets.set(kind, s); scene.add(s); }
    if (s.count >= s.instanceMatrix.count) return; s.setMatrixAt(s.count, at); if (colour) s.setColorAt(s.count, colour); s.count++;
  }
  return {
    // camera: what is outside its view is left out; null: nothing is (a headset has two of its own)
    begin(camera) { for (const s of sets.values()) s.count = 0; all = !camera; if (camera) { camera.updateMatrixWorld(); view.setFromProjectionMatrix(look.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); } },
    // walk: { phase, gait } of this person; raised: an arm is up (any gesture: more cannot be made out from here)
    person(x, y, z, yaw, walk, raised, hue) {
      if (!inSight(x, y + 1, z, 1.4)) return;
      m.makeRotationY(yaw).setPosition(x, y, z); put('body', m); put('own', m, c.setHSL(hue, 0.8, 0.45));
      for (const s of [-1, 1]) {
        const q = Math.sin(walk.phase + (s > 0 ? Math.PI : 0)) * walk.gait;
        put('leg', part.makeRotationX(0.6 * q).setPosition(s * 0.105, 0.9, 0).premultiply(m)); put('arm', part.makeRotationFromEuler(e.set(-0.45 * q + 0.15, 0, raised && s > 0 ? 2.5 : s * 0.16)).setPosition(s * 0.26, 1.42, 0).premultiply(m));
      }
    },
    thing(kind, matrix) { const [, , , , , , , , , , , , x, y, z] = matrix.elements; if (inSight(x, y + BALL[kind][0], z, BALL[kind][1])) put(kind, matrix); },
    end() { for (const s of sets.values()) { s.visible = s.count > 0; s.instanceMatrix.needsUpdate = true; if (s.instanceColor) s.instanceColor.needsUpdate = true; } },
    get sets() { return sets; },
    clear() { this.begin(); this.end(); },
    dispose() { for (const s of sets.values()) { scene.remove(s); s.geometry.dispose(); s.dispose(); } sets.clear(); M.dispose(); shapes.made = null; },
  };
}
