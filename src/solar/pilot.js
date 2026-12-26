// Flying the ship among the planets and moons, at their true size.
//
// The cruise drive (not physics): the fastest the ship may go is proportional to its height above the nearest
// surface, about one height per second. Leaving a planet it speeds up exponentially, arriving it slows down the same
// way, so any trip in the Solar system takes about half a minute and a landing is gentle. Real rockets take months
// to Mars and years to Pluto.
//
// The ship moves with the body it is closest to in the sense of gravity (the one whose sphere of influence it is in:
// a moon before its planet before the Sun), so hovering above the Earth keeps up with the Earth's 30 km/s.
// Positions are kept in AU (doubles) in the layer's axes: physics (x, y, z) -> (x, z, -y).
import * as THREE from 'three';
import { AU_KM } from '../bodies.js';
import { CRUISE_RATE, CRUISE_BOOST } from '../galaxy/journey.js';

const KM = 1 / AU_KM;
const TURN_KEYS = { ArrowLeft: [1, 0, 0], ArrowRight: [-1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], KeyQ: [0, 0, 1], KeyE: [0, 0, -1] };
const COMPANY = 2000 * KM;     // this close to one of the extras the ship moves along with it
const SHIPS = 5 * KM;          // this close to another ship one flies carefully
const MIN_SPEED = 0.03 * KM;   // AU/s: 30 m/s, the final touch-down

export function createPilot({ sim, bodies, camera, dom, landable, signal, extras = { n: 0 }, solid = () => true }) {
  // api.others: () => places of other ships near by (AU, layer axes); next to them one flies as carefully as next to the extras
  // extras: small things to fly to that are not in the physics, counted on from the last body (n, on(k), radius(k),
  // position(k, out)). The ship can keep them company, but not land on them.
  // solid(i): false for a body that is in the physics but not there to be hit or flown into (the Sun, deleted)
  // signal: an AbortSignal that takes the listeners away again (other stars' systems come and go)
  const n = sim.n;
  const quat = new THREE.Quaternion(), q = new THREE.Quaternion(), m = new THREE.Matrix4();
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), up = new THREE.Vector3();
  const st = { on: false, ref: 0, rel: [0, 0, 0], throttle: 0, speed: 0, vmax: 0, alt: Infinity, nearest: 0, aim: -1, boost: false, events: [],
    far: null,   // course for something that is no body: (out) => its place (AU, layer axes); outside this system, or another ship
    gap: 0,      // stop this far from it (AU; 0: do not stop)
    hands: 9,    // seconds since somebody steered
    hold: 0 };   // on course for a body: stop this far from its centre (AU; 0: fly right down)
  const keys = new Set();
  const alive = (i) => (i < n ? !!sim.alive[i] : extras.on(i - n));
  const radius = (i) => (i < n ? bodies[i].radiusAU : extras.radius(i - n));
  const bodyPos = (i, out) => { if (i >= n) return extras.position(i - n, out); const p = sim.pos; out[0] = p[3 * i]; out[1] = p[3 * i + 2]; out[2] = -p[3 * i + 1]; return out; };
  const B = [0, 0, 0], R0 = [0, 0, 0];
  const abs = (out) => { bodyPos(st.ref, out); for (let k = 0; k < 3; k++) out[k] += st.rel[k]; return out; };
  const turn = (yaw, pitch, roll) => {
    quat.multiply(q.setFromAxisAngle(Y, yaw)).multiply(q.setFromAxisAngle(X, pitch)).multiply(q.setFromAxisAngle(Z, roll)).normalize();
  };

  addEventListener('keydown', (e) => {
    if (!st.on || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey) return;
    if (e.code in TURN_KEYS || e.code === 'KeyW' || e.code === 'KeyS' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') { keys.add(e.code); e.preventDefault(); }
  }, { signal });
  addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  addEventListener('blur', () => keys.clear(), { signal });
  let drag = null;
  dom.addEventListener('pointerdown', (e) => { if (!st.on || drag) return; drag = [e.clientX, e.clientY, e.pointerId]; }, { signal });
  dom.addEventListener('pointermove', (e) => {
    if (!st.on || drag?.[2] !== e.pointerId) return;
    const k = (camera.fov * Math.PI) / 180 / dom.clientHeight;
    if (surf?.low?.on) { if (e.pointerType === 'mouse') surf.low.pull((e.clientX - drag[0]) / 150, (drag[1] - e.clientY) / 150); return; }      // (fingers have a stick)
    turn((e.clientX - drag[0]) * k, (e.clientY - drag[1]) * k, 0);
    drag = [e.clientX, e.clientY, e.pointerId]; st.aim = -1; st.far = null; st.hold = 0; st.hands = 0;
  }, { signal });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (drag?.[2] === e.pointerId) { drag = null; surf?.low?.pull(0, 0); } }, { signal });
  dom.addEventListener('wheel', (e) => { if (!st.on) return; e.preventDefault(); st.throttle = Math.max(-0.3, Math.min(1, st.throttle - Math.sign(e.deltaY) * 0.1)); }, { passive: false, signal });

  // the body whose gravity rules here: the smallest sphere of influence (a (m/M)^0.4) that contains the ship
  function dominant(p) {
    let best = 0, bestSoi = Infinity;
    for (let k = 0; k < extras.n; k++) if (extras.on(k)) { extras.position(k, B); if (Math.hypot(p[0] - B[0], p[1] - B[1], p[2] - B[2]) < COMPANY) return n + k; }
    for (let i = 1; i < n; i++) {
      if (!sim.alive[i] || sim.defs[i].guest) continue;
      const j = sim.parent[i] >= 0 ? sim.parent[i] : 0;
      bodyPos(i, B); bodyPos(j, R0);
      const a = Math.hypot(B[0] - R0[0], B[1] - R0[1], B[2] - R0[2]);
      const soi = Math.max(a * Math.pow(sim.mass[i] / Math.max(sim.mass[j], 1e-30), 0.4), 3 * radius(i), sim.defs[i].rock ? COMPANY : 0);     // (a small body pulls on nobody, but one keeps up with it)
      const d = Math.hypot(p[0] - B[0], p[1] - B[1], p[2] - B[2]);
      if (d < soi && soi < bestSoi) { best = i; bestSoi = soi; }
    }
    return best;
  }
  function rebase(p) {
    const r = dominant(p);
    if (r === st.ref && alive(r)) return;
    st.ref = r; bodyPos(r, B);
    for (let k = 0; k < 3; k++) st.rel[k] = p[k] - B[k];
  }
  // height above the nearest surface (AU), and which body that is
  function altitude(p) {
    let best = Infinity, who = 0;
    for (let i = 0; i < n; i++) {
      if (!sim.alive[i] || !solid(i)) continue;
      bodyPos(i, B);
      const h = surf?.body === i ? surf.height([p[0] - B[0], p[1] - B[1], p[2] - B[2]]) : Math.hypot(p[0] - B[0], p[1] - B[1], p[2] - B[2]) - radius(i);
      if (h < best) { best = h; who = i; }
    }
    st.alt = best; st.nearest = who;
    return best;
  }

  // Close to a body its real ground counts, and the last leg is flown by whoever draws it (src/surface/descent.js):
  // { body, height(rel) -> AU above the ground, floor: AU, no lower until the ground is there, least: AU/s, the slowest,
  //   low: flying close above the ground like an aeroplane (src/game/lowflight.js): { on, pull(x, y), fly(dt, throttle, boost) -> { rel, quat, speed } }
  //   guide({ rel, quat }, dt, speed) -> { rel, quat, speed, landed } or null }
  let surf = null;
  const P = [0, 0, 0];
  const api = {
    state: st, quat,
    // p: absolute position (AU, layer axes), orientation: layer axes; carry: throttle and speed (AU/s) it arrives with
    enter(p, orientation, { throttle = 0, speed = 0 } = {}) {
      st.on = true; quat.copy(orientation); st.throttle = throttle; st.speed = speed; st.aim = -1; st.far = null; st.hold = 0; if (!throttle) keys.clear();
      st.ref = -1; rebase(p); if (st.ref < 0) st.ref = 0;
      altitude(p);
    },
    get surf() { return surf; }, set surf(v) { surf = v; },
    // to a place next to body i (rel: AU from its centre, layer axes), at that speed
    place(i, rel, orientation, { throttle = 0, speed = 0 } = {}) {
      st.on = true; st.ref = i; st.rel = [...rel]; quat.copy(orientation); st.throttle = throttle; st.speed = speed; st.aim = -1; st.far = null; st.hold = 0; keys.clear(); altitude(abs(P));
    },
    leave() { st.on = false; keys.clear(); drag = null; },
    // straight up from a surface: body i, unit vector `upv` (layer axes) from its centre, `km` above the ground
    takeoff(i, upv, km = 2) {
      st.on = true; st.ref = i;
      const r = radius(i) + Math.max(km * KM, 0.012 * radius(i)); // well above the touchdown height (0.4 % of the radius)
      for (let k = 0; k < 3; k++) st.rel[k] = upv[k] * r;
      up.fromArray(upv);
      // nose up, with "up" on screen along any horizontal direction
      const side = Math.abs(up.y) < 0.9 ? Y : X;
      quat.setFromRotationMatrix(m.lookAt(new THREE.Vector3(), up, tmp.copy(side).cross(up).cross(up).negate()));
      st.throttle = 0.25; st.speed = MIN_SPEED; st.aim = -1; st.far = null; st.hold = 0;
    },
    stop() { st.throttle = 0; st.speed = 0; },
    aimAt(i, hold = 0) { st.aim = i; st.far = null; st.hold = hold; },
    aimFar(getter, gap = 0) { st.aim = -1; st.far = getter; st.hold = 0; st.gap = gap; },
    others: () => [],
    // still held down when the ship changes hands: W and Shift keep working across the border
    keys,
    position: (out) => abs(out),
    forward: (out) => out.set(0, 0, -1).applyQuaternion(quat),
    // a laser shot along the nose: the body hit (its disc, or at least 0.25° round its centre), or -1
    fire() {
      abs(P); api.forward(fwd);
      let hit = -1, bestD = Infinity;
      for (let i = 0; i < n; i++) {
        if (!sim.alive[i] || !solid(i) || sim.defs[i].guest) continue;
        bodyPos(i, B);
        tmp.set(B[0] - P[0], B[1] - P[1], B[2] - P[2]);
        const d = tmp.length(), along = tmp.dot(fwd);
        if (along <= 0) continue;
        const ang = Math.acos(Math.min(1, along / d)), size = Math.max(Math.asin(Math.min(1, radius(i) / d)), 0.0044);
        if (ang < size && d < bestD) { hit = i; bestD = d; }
      }
      for (let k = 0; k < extras.n; k++) if (extras.on(k)) { // these have to be aimed at from close by
        extras.position(k, B);
        tmp.set(B[0] - P[0], B[1] - P[1], B[2] - P[2]);
        const d = tmp.length();
        if (d < COMPANY && d < bestD && tmp.dot(fwd) > d * 0.985) { hit = n + k; bestD = d; }
      }
      return { body: hit, dist: bestD };
    },
    update(dt) {
      if (!st.on) return null;
      const swing = 0.9 * dt, low = surf?.low?.on && st.nearest === surf.body && st.ref === surf.body && alive(st.ref); st.hands += dt;
      if (!low) for (const code of keys) {
        const t = TURN_KEYS[code];
        if (t) { st.hands = 0; turn(t[0] * swing, t[1] * swing, t[2] * swing * 1.3); if (t[0] || t[1]) { st.aim = -1; st.far = null; st.hold = 0; } }
      }
      if (keys.has('KeyW')) st.throttle = Math.min(1, st.throttle + 0.8 * dt);
      if (keys.has('KeyS')) st.throttle = Math.max(-0.3, st.throttle - 0.8 * dt);
      st.boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
      if (low) { const to = surf.low.fly(dt, Math.max(0, st.throttle), st.boost); for (let k = 0; k < 3; k++) st.rel[k] = to.rel[k]; quat.copy(to.quat); st.speed = to.speed; altitude(abs(P)); return null; }
      if (!alive(st.ref)) { abs(P); st.ref = -1; rebase(P); } // the body we moved with is gone (-1: rebase must not return early)
      abs(P);
      if (st.far || (st.aim >= 0 && alive(st.aim))) { // swing the nose round to the target
        if (st.far) st.far(B); else { bodyPos(st.aim, B); api.bend?.(st.aim, P, B); }      // (bend: round to another side of it, approach.js)
        tmp.set(B[0] - P[0], B[1] - P[1], B[2] - P[2]);
        // the body we are close to is in the way (the target is below its horizon): climb at 45° towards the target first
        const nb = st.nearest;
        if (nb >= 0 && nb !== st.aim && sim.alive[nb]) {
          bodyPos(nb, R0);
          const c = new THREE.Vector3(R0[0] - P[0], R0[1] - P[1], R0[2] - P[2]), dist = tmp.length(), d = tmp.clone().divideScalar(dist);
          const along = c.dot(d), miss = Math.sqrt(Math.max(0, c.lengthSq() - along * along));
          if (along > 0 && along < dist && miss < 1.1 * radius(nb)) {
            const out = c.clone().normalize().negate(); // straight up
            d.addScaledVector(out, -d.dot(out)); if (d.lengthSq() < 1e-8) d.copy(Math.abs(out.y) < 0.9 ? Y : X).cross(out);
            tmp.copy(d.normalize()).add(out).multiplyScalar(dist);
          }
        }
        tmp.x += P[0]; tmp.y += P[1]; tmp.z += P[2];
        up.set(0, 1, 0).applyQuaternion(quat);
        q.setFromRotationMatrix(m.lookAt(new THREE.Vector3(...P), tmp, up));
        quat.slerp(q, 1 - Math.exp(-4 * dt));
      }
      const h = altitude(P);
      const near = surf && st.nearest === surf.body ? surf : null;
      st.vmax = Math.max(near ? near.least : MIN_SPEED, Math.max(h - (near?.floor ?? 0), 0) * CRUISE_RATE * (st.boost ? CRUISE_BOOST : 1));
      if (st.hold && st.aim >= 0 && alive(st.aim)) {
        bodyPos(st.aim, B);
        st.vmax = Math.min(st.vmax, Math.max(0, Math.hypot(B[0] - P[0], B[1] - P[1], B[2] - P[2]) - st.hold) * CRUISE_RATE * (st.boost ? CRUISE_BOOST : 1));
      }
      const rate = CRUISE_RATE * (st.boost ? CRUISE_BOOST : 1);
      if (st.far && st.gap) { st.far(B); st.vmax = Math.min(st.vmax, Math.max(0, Math.hypot(B[0] - P[0], B[1] - P[1], B[2] - P[2]) - st.gap) * rate); }
      else for (const o of api.others()) { const d = Math.hypot(P[0] - o[0], P[1] - o[1], P[2] - o[2]); if (d < SHIPS) st.vmax = Math.min(st.vmax, Math.max(d, 20e-3 * KM) * rate); }
      // next to one of the small things: as careful as over a planet's ground, or it would be out of sight at once
      for (let k = 0; k < extras.n; k++) if (st.aim !== n + k && extras.on(k)) {
        extras.position(k, B);
        const d = Math.hypot(P[0] - B[0], P[1] - B[1], P[2] - B[2]);
        if (d < COMPANY) st.vmax = Math.min(st.vmax, Math.max(d, 10 * extras.radius(k)) * CRUISE_RATE * (st.boost ? CRUISE_BOOST : 1));
      }
      const target = st.throttle * st.vmax;
      st.speed += (target - st.speed) * (1 - Math.exp(-3 * dt));
      st.speed = Math.max(-st.vmax, Math.min(st.vmax, st.speed));
      api.forward(fwd);
      for (let k = 0; k < 3; k++) st.rel[k] += fwd.getComponent(k) * st.speed * dt;
      if (near && st.ref === near.body) {
        const to = near.guide({ rel: st.rel, quat }, dt, st.speed);
        if (to) {
          for (let k = 0; k < 3; k++) st.rel[k] = to.rel[k];
          quat.copy(to.quat); st.speed = to.speed; if (to.steers) st.aim = -1;
          if (to.landed) { st.speed = 0; st.throttle = 0; altitude(abs(P)); return { type: 'land', body: near.body, stands: true, up: st.rel.map((v) => v / Math.hypot(...st.rel)) }; }
        }
        altitude(abs(P)); return null;
      }
      abs(P);
      rebase(P);
      // touching a surface: land (or burn up in a star)
      // (without a ground to fly down to yet: it goes no lower than 0.4 % of the radius, at least 2 km)
      const h2 = altitude(P), touch = Math.max(0.004 * radius(st.nearest), 2 * KM);
      let ev = null;
      if (h2 <= touch && st.nearest > 0 ? true : h2 <= 0) {
        const i = st.nearest; bodyPos(i, B);
        const d = Math.hypot(P[0] - B[0], P[1] - B[1], P[2] - B[2]) || 1, u = [(P[0] - B[0]) / d, (P[1] - B[1]) / d, (P[2] - B[2]) / d];
        if (landable(i)) ev = { type: 'land', body: i, up: u };
        else ev = { type: 'burn', body: i, up: u };
        // back to just above the surface, stopped
        st.ref = i; const r = radius(i) + touch * 1.05;
        for (let k = 0; k < 3; k++) st.rel[k] = u[k] * r;
        st.speed = 0; st.throttle = 0;
      }
      return ev;
    },
  };
  return api;
}
