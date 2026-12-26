// Low flight (skim.js) in the scene of the ground: the keys and the stick, the ship itself with the real light on it, and
// the camera behind. descent.js says where the ground is and tells this when a picture is due; the pilot (src/solar/pilot.js)
// asks fly() for the next place instead of following the ship's nose.
import * as THREE from 'three';
import { createSkim, ceilingOf, doorOf } from './skim.js';

const KEYS = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyA: [-1, 0], KeyD: [1, 0] };
const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = (rate, dt) => 1 - Math.exp(-rate * dt);

// host: ship: the model in the scene of the ground
// wake: see wake.js; course: see course-view.js
export function createLowFlight({ ship, wake = null, course = null }) {
  let skim = null, R = 1, plan = null, t = 0, glance = 9, burn = 0;
  const keys = new Set(), stick = { x: 0, y: 0 }, pull = { x: 0, y: 0 }, eyes = { yaw: 0, pitch: 0 }, last = { x: 0, y: 0, throttle: 0, boost: false };
  const seen = new THREE.Quaternion(), goal = new THREE.Quaternion(), body = new THREE.Quaternion(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), back = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Vector3(), r = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  if (typeof addEventListener === 'function') {
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return; if (skim && (e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) skim.roll(e.code === 'KeyE' ? 1 : -1); keys.add(e.code); });
    addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  }
  // looking along (level direction F, slope, roll) as a turn of the camera
  function along(F, U, slope, roll, out) {
    f.fromArray(F); u.fromArray(U); r.crossVectors(f, u);
    m.makeBasis(r, back.copy(u).multiplyScalar(Math.cos(slope)).addScaledVector(f, -Math.sin(slope)), new THREE.Vector3().copy(f).multiplyScalar(-Math.cos(slope)).addScaledVector(u, -Math.sin(slope)));
    return out.setFromRotationMatrix(m).multiply(q.setFromAxisAngle(Z, -roll));
  }
  function controls() {
    if (plan && plan.until > t) return plan; plan = null;
    let x = stick.x + pull.x, y = stick.y + pull.y; for (const k of keys) if (KEYS[k]) { x += KEYS[k][0]; y += KEYS[k][1]; }
    return { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
  }
  const seat = (aspect = 1.6) => back.set(0, ship.userData.flight.above, ship.userData.flight.away(aspect));      // (the camera from the ship, where src/galaxy/ship-view.js shows it in space)
  const api = {
    get on() { return !!skim; }, ceilingOf, doorOf, last,
    get state() { return skim && { heightM: skim.state.alt, speedMs: skim.state.v, topMs: skim.top, followM: skim.state.hold, climb: skim.state.climb, bank: skim.lean, pullUp: skim.state.saved > 0, metres: skim.state.metres }; },
    get model() { return skim; }, wake, course,
    // pos, quat: camera (metres round the centre, the solar layer's axes); the ship comes out where one has seen it from there
    begin({ pos, quat, speed, R: radius, ground, high }) {
      R = radius; const at = seat().clone().applyQuaternion(quat), nose = new THREE.Vector3(0, 0, -1).applyQuaternion(quat); plan = null; t = 0; eyes.yaw = eyes.pitch = 0; pull.x = pull.y = 0;
      skim = createSkim({ at: pos.map((v, k) => v - at.getComponent(k)), nose: nose.toArray(), speed, R, ground, high }); seen.copy(quat); ship.visible = true; ship.userData.gear?.(false);
    },
    // and the other way round: where the camera is, for the flight in space to go on from. null if there was no low flight
    end() {
      if (!skim) return null; const s = skim.state, at = seat().clone().applyQuaternion(seen); skim = null; wake?.clear(); course?.end(); stick.x = stick.y = 0; ship.visible = false; ship.scale.setScalar(1); ship.rotation.set(0, 0, 0); ship.userData.gear?.(true); ship.userData.jet?.(0, t);      // (upright again: it lands on its legs)
      return { pos: s.P.map((v, k) => v + at.getComponent(k)), quat: seen.clone(), speed: s.v };
    },
    stick(x, y) { stick.x = x; stick.y = y; }, pull(x, y) { pull.x = clamp(x, -1, 1); pull.y = clamp(y, -1, 1); },
    // looking round while it flies on; after a moment the view swings back by itself
    look(dx, dy) { glance = 0; eyes.yaw = clamp(eyes.yaw - 0.006 * dx, -2.8, 2.8); eyes.pitch = clamp(eyes.pitch - 0.004 * dy, -0.9, 0.5); },
    follow: (h) => skim?.follow(h) ?? null, roll: (way) => skim?.roll(way) ?? false,
    // for scripts: hold this for so many seconds
    control({ x = 0, y = 0, turn = 0, seconds = 1 } = {}) { if (!skim) return false; if (turn) skim.roll(turn); plan = { x: clamp(x, -1, 1), y: clamp(y, -1, 1), until: t + clamp(seconds, 0, 120) }; return true; },
    fly(dt, throttle, boost) {
      t += dt; const c = controls(); Object.assign(last, { x: c.x, y: c.y, throttle, boost }); const s = skim.update(dt, { ...c, throttle, boost }); course?.fly(s.P, s.F, s.U, dt);
      along(s.F, s.U, s.climb + 0.05 * clamp(s.v / 60, 0, 1), skim.lean, body);
      along(s.F, s.U, 0.55 * s.climb - 0.09, 0.3 * s.bank, goal).premultiply(q.setFromAxisAngle(u.fromArray(s.U), 0.3 * s.turn)); seen.slerp(goal, soft(3.6, dt)).normalize();
      return { pos: s.P, quat: seen, speed: s.v };
    },
    // the ship in the picture and the camera behind it. frame: turns the layer's axes into the scene's; pos: the ship there; floor(x, z)
    view(camera, frame, pos, dt, floor) {
      if (!skim) return; const s = skim.state, fast = clamp(s.v / skim.top - 1, 0, 1);
      const fly = ship.userData.flight, push = 0.12 + 0.5 * clamp(last.throttle, 0, 1) + (last.boost ? 0.38 : 0); burn += (push - burn) * soft(5, dt); ship.quaternion.copy(frame).multiply(body).multiply(fly.turn);
      ship.position.fromArray(pos).sub(back.fromArray(fly.middle).applyQuaternion(ship.quaternion)); ship.visible = true;
      ship.userData.jet?.(burn, t); ship.userData.flame.material.color.setRGB(0.05 + 4 * burn, 0.02 + 2.6 * burn, 0.01 + 1.6 * burn);
      wake?.update(dt, back.fromArray(pos), s.v, burn);
      glance += dt; if (glance > 1.2) { const k = soft(2.5, dt); eyes.yaw -= eyes.yaw * k; eyes.pitch -= eyes.pitch * k; }
      camera.quaternion.copy(frame).multiply(seen); if (eyes.yaw || eyes.pitch) { camera.quaternion.multiply(q.setFromAxisAngle(Y, eyes.yaw)).multiply(q.setFromAxisAngle(X, eyes.pitch)); }
      camera.position.fromArray(pos).add(seat(camera.aspect).applyQuaternion(camera.quaternion)); camera.position.y = Math.max(camera.position.y, floor(camera.position.x, camera.position.z) + 2.5);
      camera.fov += 14 * (api.wide = (api.wide ?? 0) + (fast - (api.wide ?? 0)) * soft(2, dt)); camera.near = Math.min(camera.near, 1); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
  };
  return api;
}
