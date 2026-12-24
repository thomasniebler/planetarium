import * as THREE from 'three';
import { createShip } from '../surface/ship.js';
import { HDR } from '../common/picture.js';

// A chase view composited in its own metre-sized scene. A camera-space offset
// avoids subtracting metre distances from kpc coordinates and preserves aiming.
export function createShipView() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.1, 160);
  const model = createShip(true);
  model.rotation.x = -Math.PI / 2 + 0.45;
  scene.add(model, new THREE.HemisphereLight(0xb7d8ff, 0x4d3025, 2));
  const key = new THREE.DirectionalLight(0xffe4c4, 3); key.position.set(6, 8, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x66aaff, 2); rim.position.set(-5, 0, -6); scene.add(rim);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1, 12),
    new THREE.MeshBasicMaterial({ color: 0x7affde, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(beam);
  const a = new THREE.Vector3(), b = new THREE.Vector3(0, 0, -120), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let pulse = 0, mode = false, load = null;
  return {
    fire(galaxy = false) { pulse = galaxy ? 0.45 : 0.23; mode = galaxy; },
    render(renderer, aspect, dt, show, thrust = 0, away = 0, cargo = null, expedition = false) {   // away: 0..1, out of the picture while it lands; cargo: strapped to the hull
      if (cargo !== load) { if (load) model.remove(load); if (cargo) model.add(cargo); load = cargo; }
      if (load?.userData.turn) load.userData.turn.rotation.z += 0.25 * dt;
      if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
      model.visible = show && away < 1;
      model.position.set(0, -6.1 - 16 * away, -22 - Math.max(0, 1 - aspect) * 5);
      if (expedition) model.position.set(0, aspect < .75 ? -11 : -13, -48);
      model.userData.flame.material.color.setHex(thrust ? 0xffd17a : 0xff8050).multiplyScalar(HDR.used ? (thrust ? 9 : 1.8) : 1);
      pulse = Math.max(0, pulse - dt);
      beam.visible = pulse > 0;
      if (beam.visible) {
        a.set(0, 10.8, 0).applyEuler(model.rotation).add(model.position);
        if (!show) a.set(0, -1.6, -8);
        axis.subVectors(b, a);
        beam.position.copy(a).addScaledVector(axis, 0.5);
        beam.quaternion.setFromUnitVectors(up, axis.clone().normalize());
        beam.scale.set(mode ? 4 : 1, axis.length(), mode ? 4 : 1);
        beam.material.color.setHex(mode ? 0xffa7ff : 0x7affde);
        beam.material.opacity = Math.min(1, pulse * 8);
      }
      if (!beam.visible && !model.visible) return;
      renderer.autoClear = false; renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
  };
}
