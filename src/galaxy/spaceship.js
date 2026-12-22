// Spaceship: fly anywhere. The ship always moves the way its nose points; the throttle sets how fast.
//  - sublight drive: honest special relativity. The throttle changes the rapidity, so the speed creeps towards the
//    speed of light and stops at 0.9999 c. The ship's clock runs slower than the Earth's by the Lorentz factor.
//  - 1 g drive: the same physics with a real engine. It pushes with a constant acceleration as felt on board, so
//    the rapidity grows by a·dτ/c per bit of ship time dτ. One g for a year brings the ship close to light speed;
//    kept up, the Lorentz factor grows without limit and the galaxy comes within a human lifetime (of ship time).
//  - warp drive: not physics. Speeds in multiples of c, no time dilation, no relativistic view.
// Even at light speed the stars are years apart, so a time-lapse (Earth years per second of watching) compresses
// the trip. The world itself stays as it is today.
import { flightYears } from './clocks.js';
import * as THREE from 'three';
import { BETA_MAX, LY_KPC, G_LY, rocketStep } from './skymath.js';

const PHI_MAX = Math.atanh(BETA_MAX), PHI_ENGINE = 17, WARP_MAX = 9;
// // warp: up to a billion times the speed of light
const TURN_KEYS = { ArrowLeft: [1, 0, 0], ArrowRight: [-1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], KeyQ: [0, 0, 1], KeyE: [0, 0, -1] };

export function createShip({ camera, dom, state }) {
  // state: { on, drive: 'sublight' | 'warp', lapseExp, relativity } is owned by the page (its GUI edits it)
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), fwd = new THREE.Vector3();
  const ship = { phi: 0, warp: 0, coordinateYears: 0, shipYears: 0, earthYears: 0, travelled: 0, thrust: 0, wheelThrust: 0 };
  let aim = null; // () => Vector3: a place the nose is turning towards
  const keys = new Set(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), v = new THREE.Vector3(), up = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const turn = (yaw, pitch, roll) => {
    quat.multiply(q.setFromAxisAngle(Y, yaw)).multiply(q.setFromAxisAngle(X, pitch)).multiply(q.setFromAxisAngle(Z, roll)).normalize();
  };

  addEventListener('keydown', (e) => {
    if (!state.on || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey) return;
    if (e.code in TURN_KEYS || e.code === 'KeyW' || e.code === 'KeyS') { keys.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  let drag = null;
  dom.addEventListener('pointerdown', (e) => { if (!state.on) return; drag = [e.clientX, e.clientY]; try { dom.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } });
  dom.addEventListener('pointermove', (e) => {
    if (!state.on || !drag) return;
    const k = (camera.fov * Math.PI) / 180 / dom.clientHeight; // drag the sky: it follows the pointer
    turn((e.clientX - drag[0]) * k, (e.clientY - drag[1]) * k, 0);
    drag = [e.clientX, e.clientY]; aim = null;
  });
  const release = () => { drag = null; };
  dom.addEventListener('pointerup', release); dom.addEventListener('pointercancel', release);
  dom.addEventListener('wheel', (e) => { if (!state.on) return; e.preventDefault(); throttle(-Math.max(-300, Math.min(300, e.deltaY)) * 0.0025); }, { passive: false });

  let lastNotch = 0;
  function throttle(d) {
    if (state.drive === 'engine') { // wheel: one notch at a time through braking / engine off / ahead
      const now = performance.now();
      if (now - lastNotch > 250) { lastNotch = now; ship.wheelThrust = Math.max(-1, Math.min(1, ship.wheelThrust + Math.sign(d))); }
    }
    else if (state.drive === 'warp') ship.warp = Math.max(0, Math.min(WARP_MAX, ship.warp + d));
    else ship.phi = Math.max(0, Math.min(PHI_MAX, ship.phi + d * 1.3));
  }
  // speed in units of c
  const speed = () => (state.drive === 'warp' ? Math.pow(10, ship.warp) - 1 : Math.tanh(Math.min(ship.phi, 19)));

  return {
    pos, quat, ship,
    enter(p, orientation) { pos.copy(p); quat.copy(orientation); Object.assign(ship, { phi: 0, warp: 0, coordinateYears: 0, shipYears: 0, earthYears: 0, travelled: 0, thrust: 0, wheelThrust: 0 }); aim = null; keys.clear(); },
    leave() { keys.clear(); drag = null; aim = null; },
    stop() { ship.phi = 0; ship.warp = 0; ship.thrust = 0; ship.wheelThrust = 0; },
    setDrive(d) { state.drive = d; ship.phi = 0; ship.warp = 0; ship.thrust = 0; ship.wheelThrust = 0; },
    aimAt(getter) { aim = getter; },
    get aiming() { return aim; },
    forward: (out) => out.set(0, 0, -1).applyQuaternion(quat),
    update(dt) {
      const rate = 0.9 * dt;
      for (const code of keys) {
        const t = TURN_KEYS[code];
        if (t) { turn(t[0] * rate, t[1] * rate, t[2] * rate * 1.3); if (t[0] || t[1]) aim = null; }
      }
      const years = flightYears(dt, state);
      ship.coordinateYears += years; // Includes waiting and any time left after braking to rest.
      let step = null;   // under thrust: distance and clocks integrated over the changing speed
      if (state.drive === 'engine') {
        // constant proper acceleration: dφ = a dτ / c, with dτ = dt / γ. Integrated exactly over the step:
        // sinh φ grows linearly in Earth time (the textbook "relativistic rocket").
        ship.thrust = keys.has('KeyW') ? 1 : keys.has('KeyS') ? -1 : ship.wheelThrust;
        if (ship.thrust) {
          step = rocketStep(ship.phi, ship.thrust * (state.thrustG ?? 1) * G_LY, years, PHI_ENGINE);
          ship.phi = step.phi;
          if (ship.phi === 0 && ship.thrust < 0) ship.wheelThrust = 0;
        }
      } else {
        if (keys.has('KeyW')) throttle(dt);
        if (keys.has('KeyS')) throttle(-dt);
      }
      if (aim) { // swing the nose round to the target, keeping the current "up" as far as possible
        const target = aim(v);
        if (target.distanceToSquared(pos) > 0) {
          up.set(0, 1, 0).applyQuaternion(quat);
          q.setFromRotationMatrix(m.lookAt(pos, target, up));
          quat.slerp(q, 1 - Math.exp(-4 * dt));
        }
      }
      const warp = state.drive === 'warp', beta = warp ? 0 : Math.tanh(Math.min(ship.phi, 19)), gamma = warp ? 1 : Math.cosh(ship.phi);
      const c = speed(), ly = step ? step.ly : c * years;
      fwd.set(0, 0, -1).applyQuaternion(quat);
      pos.addScaledVector(fwd, ly * LY_KPC);
      // the clocks time the journey: they only run while the ship is under way
      if (step) { ship.earthYears += step.earthYears; ship.shipYears += step.shipYears; ship.travelled += ly; }
      else if (c > 0) { ship.earthYears += years; ship.shipYears += years / gamma; ship.travelled += ly; }
      camera.position.copy(pos); camera.quaternion.copy(quat);
      camera.fov = 60; camera.near = 1e-9; camera.far = 1e8;
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      // the picture is drawn for at most 0.9999 c: beyond that 32-bit shader arithmetic cannot tell the speed from c
      return { warp, beta, gamma, c, phi: ship.phi, thrust: state.drive === 'engine' ? ship.thrust : 0, lyPerSecond: c * Math.pow(10, state.lapseExp),
        viewBeta: state.relativity && !warp ? Math.min(beta, BETA_MAX) : 0 };
    },
  };
}
