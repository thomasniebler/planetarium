// What a ship that flies low leaves behind: dust over land, spray over water, and the noise of the wind.
import * as THREE from 'three';
import { createDust } from './hand.js';

export const TRAIL = 45;             // m above the ground, from where the ship stirs it up
// 0..1: how much of the ground comes up behind a ship at this height and speed
export const stir = (heightM, speedMs) => { const k = Math.max(0, 1 - Math.max(0, heightM) / TRAIL); return k ** 1.4 * Math.min(1, speedMs / 90); };

// host: as for createHand (ground, day, pixels, floor, sfx, low, scene), and wet(x, z): is there water?
export function createWake(host) {
  let dust = null, spray = null; const last = new THREE.Vector3(NaN), at = new THREE.Vector3(), side = new THREE.Vector3(), step = new THREE.Vector3(), pull = new THREE.Vector3();
  function make() { const n = host.low ? 200 : 900; dust = createDust(host.low, n); spray = createDust(host.low, n, true); spray.obj.renderOrder = 6; host.scene.add(dust.obj, spray.obj); }
  const paint = (o, c, l) => o.mat.uniforms.uC.value.setRGB(c[0] * l, c[1] * l, c[2] * l);
  return {
    get alive() { return !!(dust?.obj.visible || spray?.obj.visible); }, get parts() { return [dust, spray]; },
    // p: the ship in the scene; speed: m/s
    update(dt, p, speed, engine) {
      const w = host.ground(), day = 0.06 + 1.5 * host.day(), h = p.y - host.floor(p.x, p.z), k = w.colour ? stir(h, speed) : 0; if (!dust) { if (k <= 0) { host.sfx.flight(engine, speed, w.air); last.copy(p); return; } make(); }
      step.subVectors(p, last); const far = step.length(); if (!(far < 200)) { dust.clear(); spray.clear(); } else if (k > 0.004 && far > 0.01) {
        side.set(step.z, 0, -step.x).normalize(); pull.copy(step).normalize().multiplyScalar(speed);     // (the air pushes it up ahead of the ship and tears it along, or it would be behind the camera at once)
        for (let i = 0; i < 6; i++) {      // along the way since the last picture, under both wings
          at.copy(last).addScaledVector(step, (i + Math.random()) / 6).addScaledVector(side, (i % 2 ? 1 : -1) * (2.5 + 3.5 * Math.random())).addScaledVector(pull, (6 + 1.1 * Math.max(0, h) + 14 * Math.random()) / speed); at.y = host.floor(at.x, at.z);
          (host.wet(at.x, at.z) ? spray : dust).blow(at, k, dt / 2, w.air, pull);
        }
      }
      last.copy(p); host.sfx.flight(engine, speed, w.air);
      if (w.colour) { const c = w.colour, pale = (c[0] + c[1] + c[2]) / 3; paint(dust, c.map((v, i) => 0.5 * v + 0.65 * pale * [1.12, 1, 0.86][i]), day); } paint(spray, [0.62, 0.68, 0.72], day);
      dust.update(dt, w.g, w.air, host.pixels()); spray.update(dt, w.g, w.air, host.pixels());
    },
    clear() { dust?.clear(); spray?.clear(); last.set(NaN, NaN, NaN); host.sfx.quiet(); },
  };
}
