// The other visitors, as seen on the ground: an astronaut on foot or a rover, their ship, and a name over their heads.
// Their places come from src/net/live.js as places on the globe and are turned into x and z of the frame of the moment
// in every picture, so nothing in here has to be carried from frame to frame.
import * as THREE from 'three';
import { createCarModel } from './car-model.js';
import { createShip } from './ship.js';
import { fromGlobe } from '../net/place.js';
import { emoteOf } from '../net/emotes.js';
import { createFar, choose, lens, BUDGET } from './others-far.js';

export const HULL = 0.57;                               // m: the middle of a rover over the ground
const SEEN = 2500, SAYS = 5;      // m, s
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// walk: { phase, gait } of somebody's legs, a moment later at speed v
function stride(walk, dt, v) { walk.gait += (Math.min(1, v / 1.2) - walk.gait) * Math.min(1, dt * 8); walk.phase += dt * Math.min(9, 2.2 + v * 2.4) * (v > 0.05 ? 1 : 0); }

// A figure in a spacesuit, 1.8 m, looking along -z, with joints at hips, knees, shoulders and elbows
export function createAstronaut(low, hue) {
  const Std = low ? ({ roughness, metalness, ...o }) => new THREE.MeshPhongMaterial({ ...o, shininess: 80 * (1 - roughness), specular: 0x555555 }) : (o) => new THREE.MeshStandardMaterial(o);
  const M = { suit: Std({ color: 0xdadcdc, roughness: 0.9, metalness: 0 }), dark: Std({ color: 0x4a4e55, roughness: 0.85, metalness: 0.1 }), gold: Std({ color: low ? 0xc8862a : 0xffb648, roughness: 0.08, metalness: 1 }), mark: Std({ color: new THREE.Color().setHSL(hue, 0.8, 0.45), roughness: 0.6, metalness: 0 }) };
  const root = new THREE.Group(), n = low ? 10 : 20, geos = [];
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { geos.push(geo); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = !low; parent.add(m); return m; };
  const joint = (parent, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const limb = (parent, r, len, mat = M.suit) => add(parent, new THREE.CapsuleGeometry(r, len - r, 4, n), mat, 0, -len / 2, 0);
  const body = joint(root, 0, 0.92);
  add(body, new THREE.CapsuleGeometry(0.17, 0.12, 5, n), M.suit, 0, 0.06, 0, 1.05, 1, 0.85); add(body, new THREE.CapsuleGeometry(0.2, 0.2, 5, n), M.suit, 0, 0.36, 0, 1.08, 1, 0.82);
  add(body, new THREE.TorusGeometry(0.175, 0.02, 6, n), M.mark, 0, 0.13, 0, 1.05, 0.85, 1).rotation.x = Math.PI / 2;
  add(body, new THREE.BoxGeometry(0.4, 0.58, 0.2), M.suit, 0, 0.36, 0.25); add(body, new THREE.BoxGeometry(0.3, 0.08, 0.21), M.mark, 0, 0.56, 0.252); add(body, new THREE.BoxGeometry(0.22, 0.15, 0.07), M.dark, 0, 0.33, -0.185);
  const head = joint(body, 0, 0.72); add(head, new THREE.TorusGeometry(0.125, 0.025, 6, n), M.dark, 0, -0.09, 0).rotation.x = Math.PI / 2; add(head, new THREE.SphereGeometry(0.17, n, n), M.suit, 0, 0.02, 0);
  const visor = new THREE.SphereGeometry(0.177, n, n, Math.PI * 1.5 - 1.05, 2.1, 1, 1); add(head, visor, M.gold, 0, 0.02, 0);
  const arms = [-1, 1].map((s) => { const a = joint(body, s * 0.26, 0.5); add(a, new THREE.SphereGeometry(0.092, n, n), M.suit); limb(a, 0.07, 0.29); add(a, new THREE.TorusGeometry(0.07, 0.013, 6, n), M.mark, 0, -0.17, 0).rotation.x = Math.PI / 2; const b = joint(a, 0, -0.29); limb(b, 0.06, 0.25); add(b, new THREE.SphereGeometry(0.066, n, n), M.dark, 0, -0.29, 0, 0.9, 1.15, 1); return { a, b, s }; });
  const legs = [-1, 1].map((s) => { const a = joint(root, s * 0.105, 0.9); limb(a, 0.095, 0.42); const b = joint(a, 0, -0.42); add(b, new THREE.SphereGeometry(0.088, n, n), M.dark, 0, 0, -0.012); limb(b, 0.08, 0.4); add(b, new THREE.BoxGeometry(0.14, 0.11, 0.3), M.dark, 0, -0.425, -0.05); return { a, b, s }; });
  const own = { phase: 0, gait: 0 };
  return {
    root,
    wear(h) { M.mark.color.setHSL(h, 0.8, 0.45); },
    // v: speed, m/s; up: height over the ground, m; g: gravity; emote: a gesture and its age in s
    pose(dt, v, up, g, emote = null, age = 0, walk = own) {
      stride(walk, dt, v); const { phase, gait } = walk, w = up > 0.25 ? 0.25 : gait, swing = 0.55 + 0.1 * Math.min(4, v);
      for (const { a, b, s } of legs) { const q = phase + (s > 0 ? Math.PI : 0); a.rotation.x = Math.sin(q) * swing * w + (up > 0.25 ? 0.35 : 0); b.rotation.x = -(0.08 + Math.max(0, Math.cos(q)) * 0.9 * w + (up > 0.25 ? 0.6 : 0)); }
      for (const { a, b, s } of arms) { const q = phase + (s > 0 ? 0 : Math.PI); a.rotation.set(Math.sin(q) * 0.45 * w, 0, s * (0.16 + (up > 0.25 ? 0.5 : 0))); b.rotation.set(0.35 + 0.4 * w, 0, 0); }
      body.position.y = 0.92 + 0.03 * w * Math.cos(2 * phase); head.rotation.set(0, 0, 0); const k = Math.min(1, age * 4, (SAYS - 1.5 - age) * 3); if (!emote || k <= 0) return;
      const { a, b } = arms[1], t = age * 7, to = (o, x, y, z) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };
      if (emote === 'wave' || emote === 'hello' || emote === 'bye') { to(a, 0.2, 0, 2.5); to(b, 0, 0, 0.35 * Math.sin(t)); } else if (emote === 'look') { to(a, 1.55, 0, 0.1); to(b, 0, 0, 0); } else if (emote === 'follow') { to(a, 1.3, 0, 0.5); to(b, 0.8 + 0.7 * Math.sin(t), 0, 0); }
      else if (emote === 'tea') { to(a, 0.9, 0, 0); to(b, 0.7, 0, 0); } else if (emote === 'thanks') { to(a, 0.7, 0, -0.35); to(b, 1.6, 0, 0); } else { to(a, 0.9, 0, -0.1); to(b, 2, 0, 0); head.rotation.x = -0.45 * k; }
    },
    dispose() { geos.forEach((q) => q.dispose()); Object.values(M).forEach((m) => m.dispose()); },
  };
}

function createLabel() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, alphaTest: 0.3, toneMapped: false, fog: false })); sprite.center.set(0.5, 0); let was = '';
  return {
    sprite,
    write(name, says) {
      if (`${name}|${says}` === was) return; was = `${name}|${says}`; x.clearRect(0, 0, 512, 128); x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = '#000';
      const line = (t, font, y, fill) => { x.font = font; x.strokeText(t, 256, y, 500); x.fillStyle = fill; x.fillText(t, 256, y, 500); };
      if (says) line(says, '600 40px system-ui, sans-serif', 46, '#ffe9b0'); line(name, '34px system-ui, sans-serif', 108, '#ffffff'); map.needsUpdate = true;
    },
    dispose() { map.dispose(); sprite.material.dispose(); },
  };
}

// Rovers and ships are copies of one of each: shapes and paint are shared
function roverCopy(kind) {
  const root = kind.clone(true); const off = []; root.traverse((o) => { if (o.isLight || o.isSprite) off.push(o); }); off.forEach((o) => o.removeFromParent());
  const wheels = []; root.traverse((o) => { if (o.userData.wheel) wheels.push({ o, at: [0, 1, 2, 3].map((i) => { const m = new THREE.Matrix4(); o.getMatrixAt(i, m); return m; }) }); });
  const roll = new THREE.Matrix4(), m = new THREE.Matrix4(); let turn = 0;
  return { root, roll(d) { turn = (turn + d / 0.45) % (2 * Math.PI); roll.makeRotationX(-turn); for (const w of wheels) { w.at.forEach((at, i) => w.o.setMatrixAt(i, m.multiplyMatrices(at, roll))); w.o.instanceMatrix.needsUpdate = true; } }, dispose() { root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); } };
}

// H: the bare ground, from which everybody's height counts; deck(x, z, y): a bridge or platform under height y.
// within(x, z): is that a place one can see from here? (On the next platform over a gas giant somebody would stand on nothing.)
// Near ones are drawn in full, within a budget for each picture; everybody else is a simple shape (others-far.js)
export function createOthers({ scene, low, net, H, deck = () => -Infinity, within = () => true }) {
  const people = new Map(), spare = { man: [], car: [], ship: [], label: [] }; let kinds = {};
  const kindOfRover = () => { if (!kinds.rover) { const m = createCarModel(low); m.pose({ steer: 0, speed: 0, wheels: [0, 1, 2, 3].map(() => ({ comp: 0.18, turn: 0, steer: 0 })) }, { dt: 0, t: 0, air: 0 }); m.root.removeFromParent(); kinds.rover = m.root; } return kinds.rover; };
  const kindOfShip = () => { if (!kinds.ship) { const m = kinds.ship = createShip(low); m.userData.flame?.material.color.setRGB(0.02, 0.008, 0.004); m.userData = {}; m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = !low; }); } return kinds.ship; };
  const far = createFar({ scene, low, rover: kindOfRover, ship: () => (low ? kindOfShip() : (kinds.plainShip ??= createShip(true))) });      // (the far ones come from the simple model, whatever the quality)
  const MAKE = { man: () => createAstronaut(low, 0), car: () => roverCopy(kindOfRover()), ship: () => { const root = kindOfShip().clone(true); root.visible = true; return { root, dispose() {} }; }, label: createLabel };
  const rootOf = (o) => o.root ?? o.sprite;
  // whoever comes near takes a figure that somebody else no longer needs
  function give(q, what) { if (q[what]) return q[what]; const o = q[what] = spare[what].pop() ?? MAKE[what](); scene.add(rootOf(o)); return o; }
  function take(q, what) { const o = q[what]; if (!o) return; q[what] = null; scene.remove(rootOf(o)); spare[what].push(o); }
  function gone(q) { for (const what in spare) take(q, what); }
  const n = V(0, 0, 0), q0 = new THREE.Quaternion(), UP = V(0, 1, 0), ONE = V(1, 1, 1), at3 = V(0, 0, 0), turned = new THREE.Quaternion(), M4 = new THREE.Matrix4();
  return {
    // frame: where one is; mine: { u, ship }, my place and my ship's
    update(dt, { frame, g, camera, mine, headset = false }) {
      const now = performance.now(), zoom = lens(camera.fov ?? 60), shown = [], ships = [];
      for (const [id, q] of people) if (!net.players.has(id)) { gone(q); people.delete(id); }
      for (const p of net.players.values()) {
        let q = people.get(p.id); const at = net.at(p); if (!at) { if (q) { gone(q); people.delete(p.id); } continue; }      // (too far away: the service no longer says where)
        if (!q) { q = { man: null, label: null, car: null, ship: null, x: null, v: 0, walk: { phase: p.id, gait: 0 } }; people.set(p.id, q); }
        // (a frame reaches only so far: past that x and z mean nothing)
        q.here = mine.u; const away = (u) => Math.hypot(u[0] - q.here[0], u[1] - q.here[1], u[2] - q.here[2]) * frame.R;
        const sees = (u) => { const a = frame.at(u); return within(a[0], a[2]); };
        q.dist = away(at.u); if (q.dist < SEEN && !sees(at.u)) q.dist = Infinity;
        q.age = p.emote ? (now - p.emote.t) / 1000 : 99; q.says = q.age < SAYS ? emoteOf(p.emote.what)?.says ?? '' : '';
        if (q.dist < SEEN) shown.push({ id: p.id, p, q, at, dist: q.dist * zoom, had: !!(q.man || q.car), first: false });
        // their ship, unless it stands where mine does (everyone who starts on foot in Würzburg starts at the same place)
        let d = p.ship ? away(p.ship) : Infinity; if (d < 3 * SEEN && !sees(p.ship)) d = Infinity;
        if (d < 3 * SEEN && (!mine.ship || Math.hypot(...p.ship.map((v, k) => v - mine.ship[k])) * frame.R > 8)) ships.push({ id: p.id, p, q, dist: d * zoom, had: !!q.ship }); else take(q, 'ship');
      }
      const full = choose(shown, BUDGET.figure), fine = choose(ships, BUDGET.ship), named = choose(shown.map((o) => ({ ...o, had: !!o.q.label, first: !!o.q.says })), BUDGET.name);
      for (const q of people.values()) if (q.dist >= SEEN) { take(q, 'man'); take(q, 'car'); take(q, 'label'); }
      // first everybody who gives something back, then whoever needs it
      for (const { id, q, at } of shown) { const driving = at.doing === 'drive'; if (!full.has(id) || driving) take(q, 'man'); if (!full.has(id) || !driving) take(q, 'car'); if (!named.has(id)) take(q, 'label'); }
      for (const { id, q } of ships) if (!fine.has(id)) take(q, 'ship');
      far.begin(headset ? null : camera);
      for (const { id, p, q, at } of shown) {
        const w = fromGlobe(frame, at.u, at.yaw), g0 = H(w.x, w.z), y = g0 + at.h, over = y - Math.max(g0, deck(w.x, w.z, y)), moved = q.u ? Math.hypot(at.u[0] - q.u[0], at.u[1] - q.u[1], at.u[2] - q.u[2]) * frame.R : 0, driving = at.doing === 'drive', hue = (id * 0.381966) % 1, near = full.has(id), there = q.dist > 0.6;
        if (dt > 0) q.v += ((moved < 50 ? moved / dt : 0) - q.v) * Math.min(1, dt * 10); q.u = at.u; q.x = w.x; q.y = y; q.z = w.z;
        if (driving) {
          const e = 1; n.set(H(w.x - e, w.z) - H(w.x + e, w.z), 2 * e, H(w.x, w.z - e) - H(w.x, w.z + e)).normalize();
          at3.set(w.x, y + HULL, w.z); turned.setFromUnitVectors(UP, over < 1.5 ? n : UP).multiply(q0.setFromAxisAngle(UP, w.yaw));
          if (near) { const c = give(q, 'car'); c.root.position.copy(at3); c.root.quaternion.copy(turned); if (moved < 50) c.roll(moved); } else far.thing('rover', M4.compose(at3, turned, ONE));
        } else if (near) {
          if (!q.man) give(q, 'man').wear(hue); const m = q.man.root; m.visible = there; m.position.set(w.x, y, w.z); m.rotation.y = w.yaw; q.man.pose(dt, q.v, over, g, q.says ? p.emote.what : null, q.age, q.walk);
        } else { stride(q.walk, dt, q.v); far.person(w.x, y, w.z, w.yaw, q.walk, !!q.says, hue); }
        if (named.has(id)) { const l = give(q, 'label'), s = l.sprite; l.write(p.name, q.says); s.visible = there; s.position.set(w.x, y + (driving ? 2.1 : 2.0), w.z); const k = Math.max(1, camera.position.distanceTo(s.position) / 7); s.scale.set(2.4 * k, 0.6 * k, 1); }
      }
      for (const { id, p, q } of ships) { const a = frame.at(p.ship); at3.set(a[0], H(a[0], a[2]) - 0.05, a[2]); if (fine.has(id)) give(q, 'ship').root.position.copy(at3); else far.thing('ship', M4.makeTranslation(at3)); }
      far.end();
    },
    // who is near, for lists and labels: { id, name, x, z, dist }
    list: () => [...people].filter(([, q]) => q.x !== null && q.dist < SEEN).map(([id, q]) => ({ id, name: net.players.get(id)?.name, p: V(q.x, q.y, q.z), dist: q.dist })).filter((o) => o.name),
    get size() { return people.size; },
    // what is drawn in full right now, and how many simple shapes of each kind
    get cost() { const c = { man: 0, car: 0, ship: 0, label: 0, far: {} }; for (const q of people.values()) for (const k in spare) if (q[k]) c[k]++; for (const [k, s] of far.sets) c.far[k] = s.count; return c; },
    clear() { for (const q of people.values()) gone(q); people.clear(); far.clear(); },
    dispose() { this.clear(); for (const k in spare) { for (const o of spare[k]) o.dispose(); spare[k].length = 0; } far.dispose(); for (const k of Object.values(kinds)) k.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); }); kinds = {}; },
  };
}
