// The rover on a surface: ties the physics (car-physics.js), the model, dust, tracks and sound to the world, and holds
// the camera and the gauge. surface.js calls enter/leave/update and asks it to board or get out.
import { DECK } from './boroughs.js';
import { rise } from './city-bridges.js';
import { SOLID } from './port-plan.js';
import * as THREE from 'three';
import { smooth, hash } from './noise.js';
import { ALBEDO } from './terrain.js';
import { gapTo, createCarPhysics, airDensity, steerTo, topSpeed, manualDrive, LIGHT_G, PRESS } from './car-physics.js';
import { createCarModel } from './car-model.js';
import { createDust, createTracks } from './car-fx.js';
import { createCarSound } from './car-sound.js';
import { createGauge } from './car-gauge.js';

const num = (x) => (Math.abs(x) >= 10 ? String(Math.round(x)) : x.toFixed(1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const KEEP = 1.9;       // m from its middle line to somebody on foot
const VIEWS = ['chase', 'cockpit', 'wheel'];
// how readily the ground gives dust, and how deep a track gets
const LOOSE = { rock: [0.9, 0.75], desert: [1, 0.85], ice: [0.55, 0.45], lava: [0.55, 0.4], terran: [0.3, 0.55], ocean: [0.45, 0.7], city: [0.02, 0] };
const PUSHED = ['leaps aside at the last moment.', 'gets out of the way, and lets you hear what it thinks of you.', 'dodges you by a hair.'];

// hooks: say(text, s), sayOnce(key, text, s, cooldown), puff(point, colours, n, speed, life, up), soundOn(), fell(tree)
export function createCar({ scene, low, camera, hooks }) {
  let model = null;
  const sound = createCarSound(), gauge = createGauge(), dust = createDust(low ? 2500 : 14000), tracks = createTracks(low ? 250 : 900);
  let W = null;                 // the world one is in: { spec, hf, world, phys, … }
  const S = { driving: false, view: 'chase', lights: null, script: null, goal: null, mem: {}, boost: 0, out: false, dirt: 0.12, best: 0, km: 0 };
  const cam = { pos: new THREE.Vector3(), yaw: 0, fov: 70, lookYaw: 0, lookPitch: 0, idle: 9, shake: 0, back: 0, sway: 0, blend: 1, off: 0, fwd: new THREE.Vector3() };
  const col = new THREE.Color(), dustC = new THREE.Color(), leafC = new THREE.Color(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), q0 = new THREE.Quaternion(), white = new THREE.Color(0.8, 0.85, 0.9), smoke = new THREE.Color(0.5, 0.5, 0.52);
  const off = { y: 0 };         // the drawn ground differs a little from the height function far from the grid's middle

  // ---- things to run into: in squares of 24 m
  const CELL = 24, key = (i, j) => i * 73856093 ^ j * 19349663;
  function addTo(grid, o, reach) {
    for (let i = Math.floor((o.x - reach) / CELL); i <= Math.floor((o.x + reach) / CELL); i++) for (let j = Math.floor((o.z - reach) / CELL); j <= Math.floor((o.z + reach) / CELL); j++) {
      const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o);
    }
  }
  const rockSolid = (r) => ({ x: r.x, z: r.z, r: r.s * 0.8, top: r.y + r.s * 0.7, s: r.s, ref: r, what: 'rock', breaks: r.s < 1 ? 11 : 0, cost: 0.05 + 0.12 * r.s, alive: () => r.alive });
  function fillGrid() {
    const g = new Map(), w = W.world, R = (o) => addTo(g, o, (o.r ?? Math.hypot(o.hx, o.hz)) + 1);
    for (const r of w.rocks?.list ?? []) if (r.s > 0.12) R(rockSolid(r));
    for (const b of w.towers?.list ?? []) if (Math.hypot(b.x - W.at[0], b.z - W.at[1]) < 1500) R({ x: b.x, z: b.z, hx: b.w / 2, hz: b.d / 2, c: b.c, s: b.s, top: b.y + b.h, ref: b, what: 'tower', alive: () => b.alive && b.anim < 0 });
    for (const m of w.towers?.marks.list ?? []) for (const o of [...m.feet, { x: m.lift.x, z: m.lift.z, r: 3 }]) if (Math.hypot(o.x - W.at[0], o.z - W.at[1]) < 1500) R({ ...o, top: m.y + (o.r > 3 ? m.h : 290), what: 'landmark', alive: () => true });
    { // the spaceport: its walls, posts and parked ships
      const q = w.towers?.port.at(w.towers.map.where(...W.at).b); if (q && Math.hypot(q.x - W.at[0], q.z - W.at[1]) < 1500) for (const o of SOLID) { if (o.y0 > 1.5) continue; const m = o.r ? [o.x, o.z] : [(o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2], [x, z] = w.towers.port.out(q, ...m); R({ x, z, ...(o.r ? { r: o.r } : { hx: (o.x1 - o.x0) / 2, hz: (o.z1 - o.z0) / 2, c: q.c, s: q.s }), top: q.y + o.y1, what: 'port', alive: () => true }); }
    }
    for (const b of w.towers?.bridges.list ?? []) if (Math.hypot(b.x + b.dx * b.len / 2 - W.at[0], b.z + b.dz * b.len / 2 - W.at[1]) < 1500) for (let k = 0, n = Math.ceil(b.len / 24); k < n; k++) for (const e of [-1, 1]) {     // parapets, piece by piece
      const t = (k + 0.5) / n, h0 = rise(b, b.len * k / n), h1 = rise(b, b.len * (k + 1) / n); R({ x: b.x + b.dx * b.len * t - b.dz * e * (DECK - 0.1), z: b.z + b.dz * b.len * t + b.dx * e * (DECK - 0.1), hx: b.len / n / 2, hz: 0.2, c: b.dx, s: b.dz, top: Math.max(h0, h1) + 1.6, low: Math.min(h0, h1) - 2, what: 'parapet', alive: () => true });
    }
    for (const t of w.towers?.parks?.list ?? []) R({ x:t.x,z:t.z,r:t.r,top:t.y+t.h,what:'park tree',alive:()=>true });
    const [hx, hz] = w.towers?.home ?? [0, 0];
    if (w.plaza) {                                               // lamps, planters and benches (createPlaza in props.js)
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; R({ x: hx + Math.cos(a) * 38, z: hz + Math.sin(a) * 38, r: 0.1, what: 'lamp', alive: () => true }); }
      for (let i = 0; i < 10; i++) for (const [a, d, r] of [[(i + 0.5) / 10, 26, 1.6], [(i + 1) / 10, 27, 0.6]]) { const t = a * Math.PI * 2, x = hx + Math.cos(t) * d, z = hz + Math.sin(t) * d; R({ x, z, r, top: W.hf.H(x, z) + 1, what: 'bench', alive: () => true }); }
    }
    { const sh = W.ship, u = sh.userData.spec, s = Math.sin(sh.rotation.y), c = Math.cos(sh.rotation.y); for (const [x, z, r] of u.solid) R({ x: sh.position.x + x * c + z * s, z: sh.position.z - x * s + z * c, r: r + (u.turn ? 0.7 : 0.1), top: sh.position.y + u.top, what: 'ship', alive: () => true }); }
    W.grid = g; W.city = w.towers?.version;
  }

  // The forest travels along, so only the trees near by are sorted in, again after every 30 m.
  // Bushes and saplings give way, trees do not.
  const TREES = 110;
  function nearTrees(x, z) {
    if (W.trees && Math.hypot(x - W.trees.x, z - W.trees.z) < 30) return;
    const g = new Map(); g.x = x; g.z = z; W.trees = g;
    for (const t of W.world.trees?.list ?? []) if (Math.abs(t.x - x) < TREES && Math.abs(t.z - z) < TREES) addTo(g, { x: t.x, z: t.z, r: t.h < 2.4 ? 0.1 : 0.16 + t.h * 0.012, top: t.y + t.h, ref: t, what: 'tree', breaks: t.h < 2.4 ? 0.1 : t.h < 6 ? 11 : 0, cost: t.h < 2.4 ? 0.02 : 0.18, alive: () => t.alive }, 1);
  }

  // the boulders along the way (boulders.js), sorted in again whenever others are there
  function nearRocks() {
    const all = W.world.boulders ?? [], v = all.reduce((a, b) => a + b.version, all.length * 1e6); if (W.boulders?.v === v) return;
    const g = W.boulders = new Map(); g.v = v; for (const b of all) for (const r of b.list) if (r.alive) addTo(g, rockSolid(r), r.s + 1);
  }

  // the few that matter in this picture
  function gather(x, z, reach) {
    W.near = []; W.bumps = []; nearTrees(x, z); nearRocks(); W.at = [x, z]; if (W.city !== W.world.towers?.version) fillGrid();
    const trap = hooks.trap?.(); if (trap && Math.hypot(trap.x - x, trap.z - z) < reach) W.near.push({ x: trap.x, z: trap.z, r: 0.1, top: trap.y + 2.8, what: 'trap', breaks: 4, cost: 0.04, alive: () => true });
    if (W.world.town || W.world.streets) W.near.push(...hooks.houses(x, z, reach, W.phys?.state.p[1]));
    const seen = new Set();
    for (const g of [W.grid, W.trees, W.boulders]) if (g) for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
      for (const o of g.get(key(i, j)) ?? []) {
        if (seen.has(o) || !o.alive()) continue; seen.add(o);
        if (gapTo(o, x, z) > reach) continue;
        (o.what === 'rock' && o.s < 0.5 ? W.bumps : W.near).push(o);
      }
    }
  }
  function ground(x, z) {                // with the stones one can drive over
    let h = W.hf.H(x, z); const city = W.world.towers; if (city) h = Math.max(h, city.deck(x, z, W.phys ? W.phys.state.p[1] : 1e9));
    const deck = W.phys && W.world.life ? hooks.deck(x, z, W.phys.state.p[1]) : null; if (deck !== null) h = Math.max(h, deck);      // (on a bridge, or under it)
    for (const o of W.bumps) { const d2 = ((x - o.x) ** 2 + (z - o.z) ** 2) / (o.s * 0.9) ** 2; if (d2 < 1) h = Math.max(h, o.ref.y + o.s * 0.8 * Math.sqrt(1 - d2)); }
    return h;
  }

  function onHit(e) {
    const p = W.phys.state.p;
    if (e.what === 'broke' && e.solid.what === 'trap') { hooks.ranOver(); cam.shake = Math.max(cam.shake, 0.4); sound.knock(0.7); return; }
    if (e.what === 'rammed') {
      const k = Math.min(1, e.speed / 18); cam.shake = Math.max(cam.shake, 0.25 + 0.6 * k); sound.knock(0.3 + 0.7 * k); if (e.speed > 4) hooks.puff(new THREE.Vector3(...e.at), [0xffcc66, 0xffffff, 0x9aa4ac], Math.round(15 + 50 * k), 3 + 5 * k, 1, 0.5);
      if (S.goal?.ram) S.goal.t = Math.min(S.goal.t, 0.6); hooks.rammed?.(e); return;
    }
    if (e.what === 'broke') {
      const o = e.solid, r = o.ref; r.alive = false;
      if (o.what === 'rock') {
        hooks.crush(r);
        hooks.puff(v3.set(o.x, o.top, o.z).clone(), [W.stoneC, W.stoneC.clone().multiplyScalar(0.6)], 50, 4 + r.s * 3, 3, 0.7);
        cam.shake = Math.max(cam.shake, 0.5); sound.knock(0.7);
        hooks.sayOnce('carrock', 'Crunch. That was a rock. It is several rocks now.', 3, 40);
      } else if (o.what === 'hedge' || o.what === 'fence') { hooks.flat(o); cam.shake = Math.max(cam.shake, 0.2); sound.knock(o.what === 'hedge' ? 0.2 : 0.5);
      } else if (o.what === 'tree') {
        hooks.fell(r); hooks.puff(new THREE.Vector3(o.x, W.hf.H(o.x, o.z) + Math.min(3, r.h * 0.5), o.z), [leafC, leafC.clone().multiplyScalar(0.6), 0x6b4a2a], r.h < 2.4 ? 35 : 90, 3, 4, 0.4);
        if (r.h >= 2.4) { cam.shake = Math.max(cam.shake, 0.6); sound.knock(0.8); }
      }
      return;
    }
    if (e.speed < 1.5) return;
    const k = Math.min(1, e.speed / 16);
    cam.shake = Math.max(cam.shake, k); sound.knock(0.2 + 0.8 * k);
    if (e.what === 'solid' && e.speed > 4) hooks.puff(new THREE.Vector3(...e.at), [0xffcc66, 0xffffff, 0xff8844], Math.round(20 + 50 * k), 3 + 5 * k, 1, 0.5);
    if (e.what === 'solid' && e.speed > 12) hooks.sayOnce('carcrash', e.solid.what === 'ship' ? 'You rammed your own ship at speed. It is still standing. It is also disappointed.'
      : `Bang! That was ${Math.round(e.speed * 3.6)} km/h worth of impact. The frame holds, your dignity does not.`, 4, 6);
  }

  // the colours of the dust and the stones on this ground
  function paint(spec) {
    const al = (ALBEDO[spec.kind] ?? 0.8) * (spec.kind === 'city' ? 0.6 : 1), g = spec.colors.ground, g2 = spec.colors.ground2, k = spec.kind === 'terran' ? 1 : 0.35;       // on green land: the soil
    dustC.setRGB(g[0] * (1 - k) + g2[0] * k, g[1] * (1 - k) + g2[1] * k, g[2] * (1 - k) + g2[2] * k).multiplyScalar(al * 1.5);            // fine dust is paler than the ground it comes from
    dustC.lerp(col.setScalar(dustC.r * 0.4 + dustC.g * 0.5 + dustC.b * 0.1), 0.12);
    leafC.fromArray(spec.kind === 'ocean' ? g2 : g); W.stoneC = new THREE.Color().fromArray(g2);
    model.setDirtColor(dustC.clone().multiplyScalar(0.62));
  }

  // ---- arriving and leaving ------------------------------------------------------------------------------------------
  function enter({ spec, hf, world, ship, x, z, yaw }) {
    leave();
    if (spec.kind === 'gas') return;     // nothing to drive on
    if (!model) { model = createCarModel(low); }
    const rho = airDensity(spec);
    W = { spec, hf, world, ship, rho, near: [], bumps: [], at: [x, z], t: 0, warn: 0 };
    W.phys = createCarPhysics({ g: spec.g, rho, kind: spec.kind, ground, water: hf.water === null ? null : hf.waterAt, solids: () => W.near, onHit });
    paint(spec);
    tracks.uniforms.uCol.value.setRGB(0.42, 0.4, 0.4);
    fillGrid();
    dust.clear(); tracks.clear();
    dust.uniforms.uG.value = Math.max(0.05, spec.g); dust.uniforms.uDrag.value = rho > 0.002 ? Math.min(9, 1.2 + 3 * Math.sqrt(rho)) : 0;
    const wa = hash(1, 2, spec.seed % 100000) * 6.28, wind = rho > 0.002 ? Math.min(2.2, 1.2 + rho) : 0; dust.uniforms.uWind.value.set(Math.cos(wa) * wind, 0, Math.sin(wa) * wind);
    gather(x, z, 8);
    W.phys.place(x, z, yaw);
    scene.add(model.root, dust.obj, tracks.mesh);
    S.driving = false; S.script = S.goal = null; S.out = false; S.lights = null; S.dirt = 0.1; S.best = 0; S.km = 0; W.trackOn = false; S.told = false; off.y = 0;
  }
  function leave() {
    if (!W) return;
    scene.remove(model.root, dust.obj, tracks.mesh);
    W = null; S.driving = false; gauge.show(false); sound.update(false, null);
  }
  const dist = (p) => (W ? Math.hypot(W.phys.state.p[0] - p.x, W.phys.state.p[2] - p.z) : 1e9);

  function board() {
    if (!W || S.driving) return false;
    S.driving = true; S.out = false; S.goal = null; S.script = null; cam.pos.copy(camera.position); cam.yaw = W.phys.yaw(); cam.blend = 0; cam.lookYaw = cam.lookPitch = 0; cam.fov = camera.fov;
    gauge.show(true);
    if (!S.told) {
      S.told = true;
      const v = Math.round(topSpeed(W.rho) * 3.6), g = W.spec.g;
      const air = W.rho > 8 ? `The air is ${num(W.rho / 1.2)} times as dense as Earth's: like driving through soup, it ends at about ${v} km/h.` : W.rho < 0.03 ? `Hardly any air to hold you back: ${v} km/h.` : `The air sets the limit: about ${v} km/h.`;
      hooks.say(`${air}${g < PRESS ? ` With ${num(g)} m/s² the tyres would hardly grip, so thrusters press the car down (an invention). They let go in the air: jumps are ${g < LIGHT_G ? 'nearly ' : ''}as long as they really would be.` : ''} WASD drives, Shift is the booster, Space brakes all four wheels. Steering stabilises and automatically reduces speed in tight turns. In the air S pushes you down, Space with WASD does flips and rolls.`, 10);
    }
    return true;
  }
  function stopScripts() { S.script = null; S.goal = null; }
  // getting out waits until the car stands; then: where the driver puts their feet, else null
  function getOut() { if (!S.driving) return false; S.out = true; stopScripts(); return true; }
  function feet() {
    const s = W.phys.state, a = W.phys.axes(), deck = (x, z) => (W.world.life ? hooks.deck(x, z, s.p[1]) : null), up = deck(s.p[0], s.p[2]) !== null;
    for (const [r, f] of [[-2, 0], [2, 0], [0, 2.9], [0, -2.9]]) {
      const x = s.p[0] + a.right[0] * r + a.fwd[0] * f, z = s.p[2] + a.right[2] * r + a.fwd[2] * f;
      if (up && deck(x, z) === null && W.hf.H(x, z) < s.p[1] - 1.5) continue;      // (not over the railing of a bridge)
      if (!W.near.some((o) => (o.hx ? Math.abs(x - o.x) < o.hx + 0.4 && Math.abs(z - o.z) < o.hz + 0.4 : Math.hypot(x - o.x, z - o.z) < o.r + 0.4))) return { x, z };
    }
    return { x: s.p[0] - a.right[0] * 2, z: s.p[2] - a.right[2] * 2 };
  }
  function reset() {
    if (!W) return false;
    const s = W.phys.state; W.phys.place(s.p[0], s.p[2], W.phys.yaw(), 0.5); return true;
  }

  // ---- per picture -----------------------------------------------------------------------------------------------------
  const has = (K, ...c) => c.some((x) => K.has(x)) ? 1 : 0;
  function controls(K, dt, player) {
    const idle = { throttle: 0, steer: 0, brake: 1, handbrake: false };
    if (S.goal) {
      const g = S.goal; if (g.follow) { g.x = player.x; g.z = player.z; }
      g.t -= dt; if (g.ram) { if (g.t < 0) { S.goal = null; return idle; } const e0 = W.phys.yaw() - Math.atan2(W.phys.state.p[0] - g.x, W.phys.state.p[2] - g.z), e = Math.atan2(Math.sin(e0), Math.cos(e0)); return { throttle: Math.abs(e) > 0.6 && W.phys.state.speed > 8 ? 0 : 1, steer: Math.max(-1, Math.min(1, e * 2.2)), brake: 0 }; }
      const c = steerTo(W.phys.state, W.phys.yaw(), g.x, g.z, g.stop, S.mem, dt);
      if (!c || g.t < 0) {                                                // there, or given up: come by the short way
        if (!c || !g.follow) { S.goal = null; return idle; }
        const a = Math.random() * 6.28; W.phys.place(g.x + Math.cos(a) * 5, g.z + Math.sin(a) * 5, a, 4); S.goal = null; return idle;
      }
      return c;
    }
    if (!S.driving) return idle;
    if (S.out) return idle;
    if (S.script) { const c = S.script; c.t -= dt; if (c.t <= 0) S.script = null; return c; }
    const cl = (v) => Math.max(-1, Math.min(1, v)), T = S.stick;   // keys and the thumb stick add up
    const f = cl(has(K, 'KeyW', 'ArrowUp') - has(K, 'KeyS', 'ArrowDown') + (T?.throttle ?? 0)), r = cl(has(K, 'KeyD', 'ArrowRight') - has(K, 'KeyA', 'ArrowLeft') + (T?.steer ?? 0)), air = !!W.phys.state.air && W.phys.state.air.t > 0.15;
    return manualDrive({ throttle: f, steer: r, brake: !!has(K, 'Space'), boost: !!has(K, 'ShiftLeft', 'ShiftRight'), air });
  }

  function throwDust(dt, s, a) {
    const [loose, deep] = LOOSE[W.spec.kind] ?? [0.6, 0.6], vac = dust.uniforms.uDrag.value === 0, v = Math.abs(s.speed), g = dust.uniforms.uG.value;
    const H = (x, z) => W.world.terrain.meshAt(x, z);
    for (let i = 0; i < 4; i++) {
      const w = s.wheels[i];
      if (!w.touch) { tracks.lift(i); continue; }
      const [x, , z] = w.at, y = H(x, z);
      const city = W.spec.kind === 'city', depth = city ? (w.slip > 0.35 ? 0.5 * w.slip : 0) : deep * (0.75 + 0.25 * w.slip), dx = Math.abs(s.speed) > 0.5 ? s.v[0] : a.fwd[0], dz = Math.abs(s.speed) > 0.5 ? s.v[2] : a.fwd[2], l = Math.hypot(dx, dz) || 1;
      if (depth > 0.02) tracks.mark(i, x, z, dx / l, dz / l, depth, H); else tracks.lift(i);
      const strength = Math.min(1, v / 22) * loose + w.slip * Math.min(1, loose + 0.25) * 0.9;
      if (strength < 0.04) continue;
      const n0 = strength * (low ? 0.15 : 1) * (vac ? 60 + v * 16 : 24 + v * 2.2) * (i > 1 ? 1.3 : 0.7) * dt; let n = Math.floor(n0) + (Math.random() < n0 % 1 ? 1 : 0);
      while (n-- > 0) {
        // grains leave the tyre a little way up, with the speed of the tread there
        const e = Math.random() ** 2, th = 0.05 + 0.85 * e, vw = Math.min(45, Math.abs(w.spin) * 0.45 + 1.5);
        const up = Math.min(vac ? 7.5 : 4, vw * Math.sin(th)) * (0.3 + 0.7 * Math.random()), along = vw * (1 - Math.cos(th)) - w.slip * vw * 0.35, wake = vac ? 0 : 0.5 * Math.random(), side = (Math.random() - 0.5) * (1 + vw * 0.09) + (i % 2 ? 0.3 : -0.3);
        const c = city ? smoke : dustC, t = Math.random() * dt, px = x - s.v[0] * t, pz = z - s.v[2] * t;
        const vx = a.fwd[0] * along + a.right[0] * side + s.v[0] * wake, vz = a.fwd[2] * along + a.right[2] * side + s.v[2] * wake;
        if (vac) {                                                    // grains, and now and then a thin veil of the finest
          const veil = Math.random() < 0.2;
          dust.add(px, y + 0.05, pz, vx, up, vz, veil ? 0.45 : 0.016 + 0.045 * Math.random() ** 3, veil ? 0.25 : 0.012, Math.min(11, 2 * up / g * 1.02 + 0.1), c, (veil ? 0.13 : 0.8) * Math.min(1, 0.45 + strength));
        }
        else dust.add(px, y + 0.15, pz, vx, up, vz, 0.4 + 0.5 * Math.random(), 1.1 + 1.3 * strength, 1.4 + 2.8 * Math.random() * (0.5 + strength), c, (city ? 0.13 : 0.4) * Math.min(1, 0.3 + strength));
      }
    }
    if (s.wet) {                                                 // bow wave and jet
      const lvl = W.hf.waterAt(s.p[0], s.p[2]), n0 = Math.min(1, v / 10) * (low ? 25 : 150) * dt; let n = Math.floor(n0) + (Math.random() < n0 % 1 ? 1 : 0);
      while (n-- > 0) {
        const sd = Math.random() < 0.5 ? -1 : 1, tail = Math.random() < 0.4, f = tail ? -1.7 : 1.2 - Math.random() * 1.5, o = tail ? 0.3 * sd * Math.random() : 0.85 * sd, u = v * (0.12 + 0.16 * Math.random());
        dust.add(s.p[0] + a.fwd[0] * f + a.right[0] * o, lvl + 0.05, s.p[2] + a.fwd[2] * f + a.right[2] * o, a.right[0] * sd * u * 0.8 + s.v[0] * (tail ? 0 : 0.5), u * 0.9 + 0.6, a.right[2] * sd * u * 0.8 + s.v[2] * (tail ? 0 : 0.5), 0.14 + 0.2 * Math.random(), 0.7, 0.7 + 0.7 * Math.random(), white, 0.5);
      }
    }
    if (S.boost > 0.3 && !low && s.touching) {                    // the jet blows the ground about
      if (Math.random() < dt * 40) dust.add(s.p[0] - a.fwd[0] * 3.4, s.p[1] - 0.3, s.p[2] - a.fwd[2] * 3.4, -a.fwd[0] * 9 + (Math.random() - 0.5) * 4, 1.2 + Math.random() * 2, -a.fwd[2] * 9 + (Math.random() - 0.5) * 4, 0.6, vac ? 0.5 : 2.2, 1.6, W.spec.kind === 'city' ? smoke : dustC, 0.3);
    }
  }

  // beings in the way hop aside; whoever is touched all the same is pushed, never harmed
  function mind(s, dt) {
    const v = Math.hypot(s.v[0], s.v[2]), cr = W.world.creatures; if (v < 2 || !cr) return;
    W.warn -= dt;
    const ahead = v3.set(s.p[0] + s.v[0] * 0.8, s.p[1], s.p[2] + s.v[2] * 0.8);
    if (W.warn <= 0) { W.warn = 0.3; cr.startle?.(ahead, 10 + v * 0.6, 3); }
    for (const c of cr.list) {
      const p = c.obj?.position; if (!c.alive || !p) continue;
      if (!cr.startle && c.flee !== undefined && c.kind !== 'wise' && p.distanceTo(ahead) < 8 + v * 0.5) c.flee = Math.max(c.flee, 2);
      const dx = p.x - s.p[0], dz = p.z - s.p[2], d = Math.hypot(dx, dz) || 1, r = 1.7 + (c.radius ?? 0.5);
      if (d >= r || Math.abs(p.y - s.p[1]) > 3) continue;
      const cross = dx * s.v[2] - dz * s.v[0] > 0 ? 1 : -1, nx = cross * s.v[2] / v, nz = -cross * s.v[0] / v, go = Math.min(r - d + 0.3, 12 * dt + v * dt);     // out of the way sideways
      p.x += nx * go + dx / d * 0.05; p.z += nz * go + dz / d * 0.05;
      if (c.flee !== undefined) c.flee = 5;
      if (v > 4 && c.kind === 'wise') hooks.pushed?.(c);
      if (v > 4) hooks.sayOnce('carpush', c.kind === 'wise' ? `${c.name ?? c.sp?.name ?? 'Somebody'} is suddenly standing a step to the side. “You are in a hurry. To where, I wonder?”` : `The ${c.sp?.name ?? 'animal'} ${pick(PUSHED)}`, 4, 5);
    }
  }

  const noise = (t, k) => Math.sin(t * 31 + k * 7) * 0.5 + Math.sin(t * 57 + k * 3) * 0.3 + Math.sin(t * 83 + k) * 0.2;
  function moveCamera(dt, s, a) {
    const v = Math.hypot(...s.v), H = (x, z) => Math.max(W.hf.H(x, z), W.world.terrain.meshAt(x, z), W.hf.waterAt(x, z));
    cam.idle += dt; if (cam.idle > 2.5) { const k = Math.exp(-dt * 2.5); cam.lookYaw *= k; cam.lookPitch *= k; }
    cam.shake *= Math.exp(-dt * 5);
    const rough = Math.min(1, v / 60) * (s.touching ? 0.35 : 0.05) + S.boost * 0.3 + cam.shake * 2.5;
    const root = model.root, shake = (k) => noise(W.t, k) * rough;
    // farther back in the air, and back again gently: a landing must not jerk the picture. For the same reason the camera
    // takes up the quick part of the car's ups and downs, as an arm with a damper would.
    cam.back += ((s.air ? Math.min(2, s.air.t * 0.6) : 0) - cam.back) * (1 - Math.exp(-dt * (s.air ? 6 : 2.5)));
    cam.sway = THREE.MathUtils.clamp((cam.sway - s.v[1] * dt) * Math.exp(-dt * 9), -0.45, 0.45);
    let fov = 70;
    if (S.view === 'cockpit') {
      v3.copy(model.eyes); root.localToWorld(v3); camera.position.copy(v3); camera.position.y += shake(1) * 0.008;
      q0.setFromEuler(new THREE.Euler(-0.05 + cam.lookPitch, cam.lookYaw - s.steer * 0.35, 0, 'YXZ')); camera.quaternion.copy(root.quaternion).multiply(q0); fov = 78 + Math.min(14, v * 0.18) + 6 * S.boost;
    } else if (S.view === 'wheel') {
      v3.set(1.95, 0.12, 1.9); root.localToWorld(v3); v3.y = Math.max(v3.y, H(v3.x, v3.z) + 0.25); camera.position.copy(v3); v4.set(0.55, -0.02, -1.9); root.localToWorld(v4);
      camera.up.set(0, 1, 0); camera.lookAt(v4); camera.rotateY(cam.lookYaw); camera.rotateX(cam.lookPitch + shake(2) * 0.01); fov = 66 + Math.min(16, v * 0.2);
    } else {
      // Keep the chase camera aligned with the nose. A velocity-following camera
      // swung sideways during a skid, hiding the direction the player was steering.
      const nose = W.phys.yaw();
      const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
      cam.yaw += turn(cam.yaw, nose) * (1 - Math.exp(-dt * (7.5 + Math.min(4, v * 0.12))));
      const yaw = cam.yaw + cam.lookYaw, pitch = THREE.MathUtils.clamp(0.2 - cam.lookPitch, -0.05, 1.3), D = 5.7 + Math.min(1.5, v * 0.02) + S.boost * 0.6 + cam.back;
      v4.set(s.p[0], s.p[1] + off.y + 0.95 + cam.sway, s.p[2]);
      v3.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(D).add(v4);
      // never inside a hill, nor behind one or a wall
      for (let k = 1; k <= 3; k++) { const f = k / 3, h = H(v4.x + (v3.x - v4.x) * f, v4.z + (v3.z - v4.z) * f) + 0.55 * f + 0.15, y = v4.y + (v3.y - v4.y) * f; if (y < h) v3.y += (h - y) / f; }
      for (const o of W.near) if (o.hx && !o.yields) { let f = 1; while (f > 0.25 && Math.abs(v4.x + (v3.x - v4.x) * f - o.x) < o.hx + 0.4 && Math.abs(v4.z + (v3.z - v4.z) * f - o.z) < o.hz + 0.4) f -= 0.08; if (f < 1) v3.lerpVectors(v4, v3.clone(), f); }
      cam.blend = Math.min(1, cam.blend + dt / 0.9);
      const e = cam.blend * cam.blend * (3 - 2 * cam.blend);
      camera.position.lerpVectors(cam.pos, v3, e);
      v4.x += a.fwd[0] * 1.5; v4.z += a.fwd[2] * 1.5; v4.y += 0.35;
      camera.up.set(0, 1, 0); camera.lookAt(v4);
      camera.rotateZ(-s.steer * Math.min(1, v / 25) * 0.045 + shake(3) * 0.008); camera.rotateX(shake(4) * 0.008);
      fov = 62 + Math.min(20, v * 0.27) + 8 * S.boost;
    }
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
    if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }

  // K: keys held; light: { sun, hemi, sunDir, day }; px: height of the picture in pixels
  function update(dt, K, player, light, px) {
    if (!W || dt <= 0) return;
    W.t += dt;
    const phys = W.phys, s = phys.state, before = s.speed, c = controls(K, dt, player);
    const asleep = !S.driving && !S.goal && !s.wet && s.touching === 4 && Math.hypot(...s.v) < 0.03 && W.t > 2;
    if (!asleep) {
      gather(s.p[0], s.p[2], 6 + Math.hypot(...s.v) * Math.min(dt, 0.12) * 1.5);
      phys.update(dt, c);
      S.km += Math.abs(s.speed) * dt / 1000;
      const [loose] = LOOSE[W.spec.kind] ?? [0.5];
      S.dirt = s.wet ? Math.max(0, S.dirt - dt * 0.4) : Math.min(0.85, S.dirt + Math.abs(s.speed) * dt * 0.00035 * loose);
    }
    const a = phys.axes(), stopping = c.brake > 0 || (c.throttle < 0 && s.speed > 1.5) || c.handbrake;
    S.boost += ((s.boosting ? 1 : 0) - S.boost) * Math.min(1, dt * 12);
    // the model, on the ground as it is drawn
    const w = W.world.terrain, far = s.touching ? (w.meshAt(s.p[0], s.p[2]) - W.hf.H(s.p[0], s.p[2])) : 0;
    off.y += (THREE.MathUtils.clamp(far, -0.6, 0.6) - off.y) * Math.min(1, dt * 14);
    model.root.position.set(s.p[0], s.p[1] + off.y, s.p[2]); model.root.quaternion.set(...s.q);
    const dark = light.day < 0.45, L = S.lights ?? (dark ? 1 : S.driving ? 0.12 : 0);
    if (!asleep || S.driving) model.pose(s, { dt, t: W.t, braking: S.driving && stopping, lights: L, spot: L > 0.5, boost: S.boost, air: W.rho, dirt: S.dirt, inside: S.driving && S.view === 'cockpit', accel: (s.speed - before) / dt });
    dust.uniforms.uT.value = W.t; dust.uniforms.uSun.value.copy(light.sun.color).multiplyScalar(light.sun.intensity); dust.uniforms.uAmb.value.copy(light.hemi.color).multiplyScalar(light.hemi.intensity / Math.PI); dust.uniforms.uSunDir.value.copy(light.sunDir);
    dust.uniforms.uPx.value = px / (2 * Math.tan(camera.fov * Math.PI / 360));
    if (!asleep) { throwDust(dt, s, a); mind(s, dt); }
    dust.flush(); tracks.flush();

    if (S.driving && s.touching && W.spec.kind === 'lava' && W.hf.aux(s.p[0], s.p[2]) > 0.6) hooks.sayOnce('carlava', 'You are driving through molten rock. The wheels are titanium mesh, which melts at 1,668 °C. Keep moving.', 5, 60);

    if (s.landed) {
      const j = s.landed; s.landed = null; cam.shake = Math.max(cam.shake, Math.min(0.8, j.top * 0.12));
      if (j.top > 0.4) sound.knock(Math.min(1, 0.3 + j.top * 0.1));
      if (S.driving && j.t > 1.3 && j.m > 12) {
        const trick = [j.flips && `${j.flips > 1 ? `${j.flips} flips` : 'a flip'}`, j.rolls && `${j.rolls > 1 ? `${j.rolls} rolls` : 'a roll'}`].filter(Boolean).join(' and '), best = j.m > S.best; S.best = Math.max(S.best, j.m);
        hooks.say(`${num(j.t)} s in the air, ${Math.round(j.m)} m far, ${num(j.top)} m high${trick ? `, with ${trick}` : ''}.${W.spec.g < 8 && W.spec.g >= LIGHT_G && !j.dived ? ` On Earth the same take-off would have given ${num(j.t * W.spec.g / 9.81)} s.` : ''}${best && S.best > 60 ? ' Your longest here.' : ''}`, 5);
        hooks.event?.({ type: 'jump', seconds: +j.t.toFixed(2), metres: Math.round(j.m), heightM: +j.top.toFixed(1), flips: j.flips, rolls: j.rolls });
      }
    }
    const ride = S.driving || !!S.goal;
    sound.update(hooks.soundOn() && ride, ride ? { speed: s.speed, throttle: c.throttle, slip: Math.max(...s.wheels.map((x) => x.slip)), touching: s.touching, boost: S.boost, air: W.rho } : null);
    if (S.driving) {
      moveCamera(dt, s, a);
      const kmh = Math.abs(s.speed) * 3.6;
      gauge.draw(dt, { kmh, top: phys.topSpeed * 3.6, fuel: s.fuel, boost: S.boost, g: s.gForce, air: s.air?.t ?? 0, height: s.air ? s.p[1] - W.hf.H(s.p[0], s.p[2]) - 0.57 : 0, far: Math.hypot(s.p[0] - W.ship.position.x, s.p[2] - W.ship.position.z), bearing: Math.atan2(-(W.ship.position.x - s.p[0]), -(W.ship.position.z - s.p[2])) - W.phys.yaw(), sound: hooks.soundOn() });
      if (S.view === 'cockpit') { W.scr = (W.scr ?? 0) - dt; if (W.scr <= 0) { W.scr = 0.12; model.drawScreen(kmh, s.fuel, W.spec.name); } }
    }
  }

  return {
    enter, leave, update, board, getOut, reset, dist,
    get here() { return !!W; }, get driving() { return S.driving; }, get air() { return W?.rho ?? 0; }, get view() { return S.view; }, get root() { return model?.root; },
    // over into another frame (carry in travel.js)
    carry(m, turn) {
      if (!W) return;
      const s = W.phys.state, go = (p) => m.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3]), to = (v) => { const p = go([v.x, v.y, v.z]); v.set(p[0], p[1], p[2]); };
      s.p = go(s.p); if (s.air) s.air.from = go(s.air.from); for (const k of ['v', 'w']) s[k] = v3.fromArray(s[k]).applyQuaternion(turn).toArray(); s.q = q0.fromArray(s.q).premultiply(turn).normalize().toArray(); W.phys.axes();
      to(cam.pos); if (S.goal && !S.goal.follow) { v3.set(S.goal.x, W.hf.H(S.goal.x, S.goal.z), S.goal.z); to(v3); S.goal.x = v3.x; S.goal.z = v3.z; }
      dust.carry(go); tracks.carry(go); W.trees = W.boulders = null; W.at = [s.p[0], s.p[2]]; fillGrid();
    },
    // the ground is of another kind from here on; and: things have been put up or taken away
    ground(spec) { if (W) { W.spec = spec; paint(spec); W.phys.setKind(spec.kind); } }, again() { if (W) { W.trees = W.boulders = null; fillGrid(); } },
    // it stands somewhere else now, dropped from `up` metres
    put(x, z, yaw, up = 0) { if (!W) return false; W.world.terrain && gather(x, z, 8); W.phys.place(x, z, yaw, up); W.trackOn = false; for (let i = 0; i < 4; i++) tracks.lift(i); return true; },
    // the driver's seat has come to rest and the driver wants out: where to stand
    done() {
      if (!S.driving || !S.out || Math.hypot(...W.phys.state.v) > 0.6 || W.phys.state.air) return null;
      const at = feet(); S.driving = false; S.out = false; gauge.show(false); camera.fov = 70; camera.updateProjectionMatrix(); camera.up.set(0, 1, 0);
      return { ...at, yaw: W.phys.yaw() };
    },
    // where to put the fine part of the ground: where the car will be when it is ready
    ahead(out) { const s = W.phys.state; out.x = s.p[0] + s.v[0] * 0.55; out.z = s.p[2] + s.v[2] * 0.55; return Math.hypot(s.v[0], s.v[2]); },
    position: (v) => v.set(...W.phys.state.p),
    velocity: (v) => v.set(...W.phys.state.v),
    motion: () => ({ p: W.phys.state.p, v: W.phys.state.v }),
    yaw: () => W.phys.yaw(),
    muzzle: (v) => model.root.localToWorld(v.set(0, 1.38, -0.1)),
    mouse(dx, dy) { cam.idle = 0; cam.lookYaw = THREE.MathUtils.clamp(cam.lookYaw - dx * 0.0025, -3.1, 3.1); cam.lookPitch = THREE.MathUtils.clamp(cam.lookPitch - dy * 0.0022, -1, S.view === 'chase' ? 0.3 : 1); },
    nextView() { S.view = VIEWS[(VIEWS.indexOf(S.view) + 1) % VIEWS.length]; cam.lookYaw = cam.lookPitch = 0; return S.view; },
    setView(v) { if (!VIEWS.includes(v)) return false; S.view = v; cam.blend = 1; return true; },
    toggleLights(day) { const now = S.lights ?? (day < 0.45 ? 1 : 0); S.lights = now > 0.5 ? 0 : 1; return S.lights; },
    // scripted driving, as if keys were held for `seconds`
    drive({ throttle = 0, steer = 0, brake = 0, handbrake = false, boost = false, pitch = 0, roll = 0, seconds = 1 } = {}) {
      if (!S.driving) return false;
      const cl = (v, a = -1) => Math.max(a, Math.min(1, +v || 0)); S.goal = null;
      S.script = { throttle: cl(throttle), steer: cl(steer), brake: cl(brake, 0), handbrake: !!handbrake, boost: !!boost, pitch: cl(pitch), roll: cl(roll), t: Math.max(0, +seconds || 0) };
      return true;
    },
    driveTo(x, z, stop = 6, follow = false) {
      if (!W) return false;
      let d = Math.hypot(x - W.phys.state.p[0], z - W.phys.state.p[2]);
      if (follow && d > 900) {             // from the other side of the planet: it appears behind the next hill
        const a = Math.random() * 6.28; for (let k = 0; k < 12; k++) { const b = a + k * 0.524, X = x + Math.cos(b) * 170, Z = z + Math.sin(b) * 170; if (W.hf.H(X, Z) > W.hf.waterAt(X, Z) || k === 11) { this.put(X, Z, Math.atan2(X - x, Z - z), 0.5); break; } }
        d = 170;
      }
      S.script = null; S.mem = {}; S.goal = { x, z, stop, follow, t: follow ? Math.min(25, 8 + d / 12) : 20 + d / 6 };
      return { distM: Math.round(d), seconds: Math.round(d / 25 + 3) };
    },
    // full throttle at something that moves: { x, z }, until it is hit or the time is up
    ram(o) { if (!W || !S.driving) return false; S.script = null; S.goal = { get x() { return o.x; }, get z() { return o.z; }, ram: true, t: 14 }; return true; },
    stick(c) { if (c.throttle || c.steer) this.keyDown(); S.stick = c; },   // { throttle, steer } from a thumb
    keyDown() { if (S.goal && S.driving) S.goal = null; S.script = null; },
    // someone on foot walks round it
    block(p) {                       // (KEEP: closer, and one's head is between the bars)
      if (!W || S.driving) return;
      const s = W.phys.state, a = W.phys.axes(); if (Math.abs(p.y - s.p[1]) > 2) return;
      for (const f of [-1.2, 0, 1.2]) { const dx = p.x - s.p[0] - a.fwd[0] * f, dz = p.z - s.p[2] - a.fwd[2] * f, d = Math.hypot(dx, dz) || 1; if (d < KEEP) { p.x += dx / d * (KEEP - d); p.z += dz / d * (KEEP - d); } }
    },
    info() {
      if (!W) return null;
      const s = W.phys.state;
      return { driving: S.driving, speedKmh: Math.round(Math.abs(s.speed) * 3.6), inAir: !!s.air, afloat: s.wet > 0, boost: +s.fuel.toFixed(2), view: S.view, distM: Math.round(Math.hypot(s.p[0] - W.ship.position.x, s.p[2] - W.ship.position.z)), longestJumpM: Math.round(S.best) };
    },
    _debug: { get W() { return W; }, S, cam },
  };
}
