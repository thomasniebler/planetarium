// The ships one can fly: two gliders and the old rocket (ship.js). The gliders are our own designs, built and painted in
// Blender by tools/ships (public/ships/<name>.bin: the shape, right half; <name>-*.ktx2: colour, normals, and hidden corners +
// roughness + metal). createCraft() is a group that holds whichever ship is chosen and changes with the choice.
import * as THREE from 'three';
import { createShip } from './ship.js';
import { AFTER } from './waves.js';

// All in the ship's own metres: x right, y up, the nose at -z (the rocket: at +y), the feet at y = 0.
// middle: what it turns about in flight; away(aspect), above: how far behind and above that the camera flies; high: where one sits; top: its height;
// solid: [x, z, radius] of what one cannot walk through; bells: [x, y, z, radius] of the engines it stands on in the air;
// jets: the same for those that push it, length in m; idle: how bright they stay when it is parked
const slim = (aspect) => Math.max(0, 1 - aspect);
export const SHIPS = {
  kestrel: { name: 'Kestrel', says: 'old, fast, and mostly repaired', middle: [0, 2.3, 0], above: 4.4, away: (a) => 23 + 26 * slim(a), high: 4.4, top: 3.6, idle: 0.02, reach: 11,
    solid: [[0, -6.4, 0.9], [0, -4.6, 1.2], [0, -2.6, 1.4], [0, -0.6, 1.6], [0, 1.4, 1.6], [0, 3.4, 1.6], [0, 4.7, 1.3], ...[-1, 1].flatMap((s) => [-1.2, 0.4, 2, 3.6].map((z) => [s * 2.32, z, 1.1]))],
    bells: [[-1.1, 1.15, -2.6, 0.3], [1.1, 1.15, -2.6, 0.3], [-2.32, 1.2, 1.6, 0.42], [2.32, 1.2, 1.6, 0.42]], jets: [[-2.32, 2.28, 4.0, 0.66, 9], [2.32, 2.28, 4.0, 0.66, 9]], hot: [1.7, 0.95, 0.5], tail: [1.3, 0.32, 0.08], sticker: [[0, 2.62, 5.215, 0, 0.86]] },
  halcyon: { name: 'Halcyon', says: 'one single line, and it glows', middle: [0, 2.7, 0], above: 4.4, away: (a) => 24 + 26 * slim(a), high: 4.4, top: 5.8, idle: 0.35, reach: 11,
    solid: [[0, -7.4, 0.7], [0, -5.8, 1.1], [0, -4, 1.5], [0, -2, 1.8], [0, 0, 1.9], [0, 2, 1.8], [0, 4.2, 1.2], ...[-1, 1].flatMap((s) => [-1.6, -0.4, 0.8, 2, 3.2].map((z) => [s * 2.62, z, 0.55]))],
    bells: [[0, 1.5, -1.2, 0.5], [-2.62, 1.75, 0, 0.3], [2.62, 1.75, 0, 0.3]], jets: [[0, 2.38, 5.4, 0.42, 7], [-2.62, 2.2, 4.3, 0.2, 7], [2.62, 2.2, 4.3, 0.2, 7]], hot: [0.8, 1.2, 1.7], tail: [0.12, 0.45, 1.5], sticker: [[0.125, 3.75, 3.35, Math.PI / 2, 0.8], [-0.125, 3.75, 3.35, -Math.PI / 2, 0.8]] },
  rocket: { name: 'Rocket', says: 'the one you came with', middle: [0, 5.6, 0], above: 6.1, away: (a) => 22 + 5 * slim(a), high: 8.2, top: 11, idle: 0.02, reach: 6, turn: -Math.PI / 2, solid: [[0, 0, 1.9]],
    bells: [0, 1, 2].map((i) => { const a = i * 2.094 + 0.5; return [Math.sin(a) * 0.58, 0.46, Math.cos(a) * 0.58, 0.3]; }), jets: [], hot: [0.35, 0.45, 1], tail: [1.6, 0.62, 0.2], sticker: [[1.13, 2.75, 0.93, 0.88, 0.7]] },
};
export const FIRST = 'kestrel', SHIP_KEY = 'planetarium.ship';
const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
let kind = (() => { try { const k = store()?.getItem(SHIP_KEY); return Object.hasOwn(SHIPS, k) ? k : FIRST; } catch { return FIRST; } })();
const crafts = new Set();
export const shipKind = () => kind, shipNow = () => SHIPS[kind];
// → the name of the ship that is now there, or null: no such ship
export function chooseShip(to) {
  const k = String(to).toLowerCase(); if (!Object.hasOwn(SHIPS, k)) return null;
  if (k !== kind) { kind = k; try { store()?.setItem(SHIP_KEY, k); } catch { /* (it lasts until the page is closed) */ } for (const c of crafts) c.userData.dress(); }
  return SHIPS[k].name;
}
export const nextShip = () => { const all = Object.keys(SHIPS); return chooseShip(all[(all.indexOf(kind) + 1) % all.length]); };

// How far a body of radius r at (x, z) has to be moved to stand clear of a ship at (sx, sz) whose nose is turned by yaw: [dx, dz], or null
export function pushOut(spec, sx, sz, yaw, x, z, r = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), X = x - sx, Z = z - sz; let px = X * c - Z * s, pz = X * s + Z * c, hit = false;
  for (let k = 0; k < 3; k++) for (const [a, b, q] of spec.solid) { const dx = px - a, dz = pz - b, d = Math.hypot(dx, dz), R = q + r; if (d >= R) continue; hit = true; const f = d > 1e-6 ? R / d : 0; px = f ? a + dx * f : a + R; pz = f ? b + dz * f : b; }
  // (caught between two of them, which happens when the ship changes round one: straight out)
  if (hit) { const l = Math.hypot(px, pz) || 1, ux = l > 1e-3 ? px / l : 1, uz = l > 1e-3 ? pz / l : 0; for (let k = 0; k < 60 && spec.solid.some(([a, b, q]) => Math.hypot(px - a, pz - b) < q + r - 1e-6); k++) { px += 0.2 * ux; pz += 0.2 * uz; } }
  return hit ? [px * c + pz * s - X, -px * s + pz * c - Z] : null;
}

// ---- the files ------------------------------------------------------------------------------------------------------
// one kind of part, both halves: positions and corners as three.js wants them
export function unpack(buffer, keep) {
  const v = new DataView(buffer); if (v.getUint32(0, false) !== 0x53484950) throw new Error('not a ship'); const n = v.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n))), base = 8 + n;
  const list = head.parts.filter(keep); if (!list.length) return null; let V = 0, I = 0; for (const p of list) { V += p.verts * (1 + p.twin); I += p.count * (1 + p.twin); }
  const pos = new Float32Array(3 * V), nor = new Int16Array(3 * V), uv = new Uint16Array(2 * V), idx = new Uint32Array(I); let a = 0, b = 0;
  for (const p of list) {
    const q = new Int16Array(buffer, base + p.at, 8 * p.verts), u = new Uint16Array(buffer, base + p.at, 8 * p.verts), ix = new Uint32Array(buffer, base + p.index, p.count);
    for (const side of p.twin ? [1, -1] : [1]) {
      for (let i = 0; i < p.count; i += 3) { idx[b++] = a + ix[i]; idx[b++] = a + ix[i + (side > 0 ? 1 : 2)]; idx[b++] = a + ix[i + (side > 0 ? 2 : 1)]; }
      for (let i = 0; i < p.verts; i++, a++) { const o = 8 * i; pos[3 * a] = side * q[o] / 2000; pos[3 * a + 1] = q[o + 1] / 2000; pos[3 * a + 2] = q[o + 2] / 2000; nor[3 * a] = side * q[o + 3]; nor[3 * a + 1] = q[o + 4]; nor[3 * a + 2] = q[o + 5]; uv[2 * a] = u[o + 6]; uv[2 * a + 1] = u[o + 7]; }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.colour = list[0].colour; return g;
}
const files = new Map();           // shared by all pictures of the same ship: ground, space
function load(name, renderer, low) {
  const key = name + low; if (files.has(key)) return files.get(key);
  const at = `${import.meta.env?.BASE_URL ?? '/'}ships/${name}`;
  const p = (async () => {
    const [buffer, { loadKtx }] = await Promise.all([fetch(`${at}.bin`).then((r) => { if (!r.ok) throw new Error(`${at}.bin: ${r.status}`); return r.arrayBuffer(); }), import('./ktx.js')]);
    const [map, normal, orm] = await Promise.all(['', '-n', '-orm'].map((t) => (low && t ? null : loadKtx(renderer, `${at}${t}.ktx2`))));
    for (const t of [map, normal, orm]) if (t) t.anisotropy = 8;
    const part = (test) => unpack(buffer, test), lamps = [...new Set(JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, new DataView(buffer).getUint32(4, true)))).parts.filter((q) => q.kind === 'lamp').map((q) => q.name))];
    return { map, normal, orm, body: part((q) => q.kind === 'solid' && !q.gear), gear: part((q) => q.kind === 'solid' && q.gear), glass: part((q) => q.kind === 'glass'), lamps: lamps.map((n) => [n, part((q) => q.name === n)]) };
  })();
  files.set(key, p); p.catch(() => files.delete(key)); return p;
}

// ---- fire -----------------------------------------------------------------------------------------------------------
export function flames(layer = null) {       // hot, tail: colours; the mesh's own -y is the way it blows
  const cone = new THREE.CylinderGeometry(1, 0.55, 1, 24, 14, true).translate(0, -0.5, 0), group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uHot: { value: new THREE.Vector3() }, uTail: { value: new THREE.Vector3() } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying float v; varying vec3 n, e; void main() { v = -position.y; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normalize(vec3(position.x, 0.0, position.z)); e = -p.xyz; gl_Position = projectionMatrix * p;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform float uT, uK; uniform vec3 uHot, uTail; varying float v; varying vec3 n, e;
      void main() {
        #include <logdepthbuf_fragment>
        float f = clamp(v, 0.0, 1.0), face = abs(dot(normalize(n), normalize(e))), core = pow(face, 1.8), fade = pow(1.0 - f, 1.9) * smoothstep(0.0, 0.1, f);
        float knots = 1.0 + 0.9 * max(0.0, sin(f * 38.0 - 0.6)) * (1.0 - f) * (1.0 - f), flick = 0.92 + 0.08 * sin(uT * 57.0 + f * 17.0);
        gl_FragColor = vec4(mix(uHot, uTail, smoothstep(0.0, 0.45, f)) * core * fade * knots * flick * uK, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  let list = [], back = false;
  return { group,
    place(spec, jets) { group.clear(); back = jets; list = (jets ? spec.jets : spec.bells).map(([x, y, z, r, long = 0]) => { const m = new THREE.Mesh(cone, mat); m.position.set(x, y, z); if (jets) m.rotation.x = -Math.PI / 2; m.userData = { r, long }; if (layer !== null) m.layers.set(layer); m.renderOrder = 7; m.frustumCulled = false; group.add(m); return m; }); mat.uniforms.uHot.value.fromArray(spec.hot); mat.uniforms.uTail.value.fromArray(spec.tail); },
    set(k, t, air = 1) { group.visible = k > 0.02; mat.uniforms.uT.value = t; mat.uniforms.uK.value = 1.15 * Math.min(1.6, k); const thick = Math.min(1, air / 0.6); for (const m of list) { const wide = m.userData.r * (back ? 1 : 1 + (1 - thick) * 1.5 * k); m.scale.set(wide, back ? m.userData.long * (0.25 + 0.75 * k) : (3 + 8 * k) * (1 - 0.25 * thick) * m.userData.r / 0.36, wide); } } };
}

function sticker() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#e9e4d4'; x.beginPath(); x.roundRect(2, 2, 508, 124, 16); x.fill(); x.strokeStyle = '#1d2a33'; x.lineWidth = 5; x.beginPath(); x.roundRect(10, 10, 492, 108, 11); x.stroke();
  x.fillStyle = '#1d2a33'; x.textAlign = 'center'; x.font = '700 31px Helvetica, Arial, sans-serif'; x.fillText('MY OTHER SPACESHIP', 212, 57); x.fillText('IS A TEAPOT', 212, 95);
  x.fillStyle = '#a8301f'; x.beginPath(); x.ellipse(437, 74, 30, 25, 0, 0, 7); x.fill(); x.fillRect(431, 38, 12, 12); x.fillRect(417, 47, 40, 5); x.beginPath(); x.moveTo(460, 82); x.lineTo(489, 51); x.lineTo(481, 49); x.lineTo(458, 66); x.fill(); x.strokeStyle = '#a8301f'; x.lineWidth = 7; x.beginPath(); x.arc(407, 72, 14, 1.2, 5.1); x.stroke();
  x.globalAlpha = 0.25; x.fillStyle = '#6a5a44'; for (let i = 0; i < 60; i++) x.fillRect((i * 137) % 512, (i * 71) % 128, 3 + (i % 7), 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// low: simple materials; layer: the layer the fire is drawn on; shadows: casts and catches them
// userData, for whoever flies it: spec; hull.color (darker: scorched); flame.material.color (how the engines glow, up to about 4);
// flight { turn, middle, away, above }; gear(down); jet(0..1, t); hold: a group for cargo made for the rocket
export function createCraft({ renderer, low = false, layer = null, shadows = false }) {
  const g = new THREE.Group(), u = g.userData, fire = flames(layer), glow = { material: { color: new THREE.Color(0.02, 0.008, 0.004) } }; let rocket = null, decal = null, body = null, gearDown = true, legs = null, turn = 0;
  const flight = (spec) => ({ turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), spec.turn ?? 0), middle: spec.middle, away: spec.away, above: spec.above });
  const shade = (o) => o.traverse((m) => { if (m.isMesh && !m.material.isMeshBasicMaterial) m.castShadow = m.receiveShadow = shadows; });
  function build(f, spec) {
    const o = new THREE.Group(), base = low ? new THREE.MeshPhongMaterial({ map: f.map, shininess: 30, specular: 0x333333 }) : new THREE.MeshStandardMaterial({ map: f.map, normalMap: f.normal, aoMap: f.orm, roughnessMap: f.orm, metalnessMap: f.orm, roughness: 1, metalness: 1 });
    if (!low) base.normalScale.y = -1;           // (the pictures stand on their heads, as KTX2 has them)
    o.add(new THREE.Mesh(f.body, base)); legs = new THREE.Mesh(f.gear, base); legs.visible = gearDown; o.add(legs);
    o.add(new THREE.Mesh(f.glass, low ? new THREE.MeshPhongMaterial({ color: 0x0a1016, shininess: 120, specular: 0x8899aa }) : new THREE.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.05, metalness: 0.75 })));
    for (const [name, geo] of f.lamps) {
      const c = new THREE.Color().fromArray(geo.colour), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2) })), hot = name === 'glow' ? 1.1 : name === 'core' ? 2 : 0; o.add(m);
      if (hot) m.onBeforeRender = () => { const e = glow.material.color; m.material.color.copy(c).multiplyScalar(hot * Math.max(spec.idle, Math.min(2.4, 0.6 * Math.max(e.r, e.g, e.b)))); m.material.uniformsNeedUpdate = true; };
    }
    return { o, hull: base };
  }
  function put(made) { if (body) g.remove(body); body = made.o; shade(body); g.add(body); u.hull = made.hull; for (const c of g.children) if (c.name === 'sticker') c.visible = true; }
  u.dress = (name = kind) => {
    const mine = ++turn, spec = SHIPS[name]; u.spec = spec; u.flight = flight(spec); u.flame = glow; if (body) g.remove(body); body = legs = null; u.hull = { color: new THREE.Color(1, 1, 1) }; fire.place(spec, true); u.hold.rotation.x = spec.turn ? 0 : -Math.PI / 2; u.hold.position.set(0, spec.turn ? 0 : spec.middle[1], spec.turn ? 0 : 4);
    decal ??= new THREE.MeshStandardMaterial({ map: sticker(), roughness: 0.6, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }); for (const m of g.children.filter((c) => c.name === 'sticker')) g.remove(m);
    for (const [x, y, z, a, w] of spec.sticker) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), decal); m.name = 'sticker'; m.position.set(x, y, z); m.rotation.y = a; m.receiveShadow = shadows; m.visible = false; g.add(m); }
    const old = () => { rocket ??= createShip(low); put({ o: rocket, hull: rocket.userData.hull }); rocket.userData.flame.material = Object.assign(rocket.userData.flame.material, { color: glow.material.color }); };
    u.ready = name === 'rocket' ? Promise.resolve(old()) : load(name, renderer, low).then((f) => { if (mine === turn) put(build(f, spec)); }, (e) => { console.warn('ship:', e); if (mine === turn) u.dress('rocket'); });      // (no net: better the old one than none)
    u.changed?.(spec);
  };
  u.gear = (down) => { gearDown = down; if (legs) legs.visible = down; };
  u.jet = (k, t) => fire.set(body ? k : 0, t);       // (no fire without a ship: it may still be on its way through the net)
  g.rotation.order = 'YXZ';       // (rotation.y is then the way it stands, whichever way that is)
  u.hold = new THREE.Group(); g.add(fire.group, u.hold); fire.group.visible = false; crafts.add(g); u.dress(); return g;
}
