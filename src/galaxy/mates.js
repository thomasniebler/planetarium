// The ships of the other visitors in flight, at their true size and place, in a pass of their own measured in metres from
// the camera (as ship-view.js does for one's own), so that a ship 11 m long can be drawn millions of kilometres from the Sun.
import * as THREE from 'three';
import { createShip } from '../surface/ship.js';

export const SEEN = 3e4;        // m: a ship is smaller than a pixel beyond some 15 km; past this only its mark is left
const MOST = 12;                // ships at once, the nearest

// is the sight from the origin to a hidden by a ball (centre c, radius r)? All in the same unit; null c: no
export function hidden(a, c, r) {
  const d = a.length(), along = a.dot(c) / d; if (along <= 0 || c.length() <= r) return false;
  const miss = Math.sqrt(Math.max(0, c.lengthSq() - along * along)); return miss < r && along - Math.sqrt(r * r - miss * miss) < d;
}

export function createMates() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.5, 2 * SEEN), sun = new THREE.DirectionalLight(0xfff4e6, 3.2), fill = new THREE.HemisphereLight(0x8fa6c8, 0x2a2622, 0.9);
  scene.add(sun, sun.target, fill);
  const ships = new Map(), nose = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), middle = new THREE.Vector3(), M = new THREE.Vector3(), S = new THREE.Vector3(); let kind = null;      // nose: the model stands upright, a ship flies along -z
  function make() {
    if (!kind) { kind = createShip(true); kind.userData.flame.name = 'flame'; kind.userData = {}; }
    const root = kind.clone(true), flame = root.getObjectByName('flame'); flame.material = flame.material.clone(); scene.add(root); return { root, flame };
  }
  const drop = (id) => { const s = ships.get(id); if (!s) return; scene.remove(s.root); s.flame.material.dispose(); ships.delete(id); };
  return {
    // list: [{ id, at, quat, burn, body: { at, r } | null, star | null }], at, body.at and star: metres from the camera in the axes
    // of view (the camera's orientation), quat in the same axes
    render(renderer, list, view, fov, aspect) {
      const near = list.map((p) => ({ ...p, d: p.at.length() })).filter((p) => p.d < SEEN && p.d > 1 && !(p.body && hidden(p.at, p.body.at, p.body.r))).sort((a, b) => a.d - b.d).slice(0, MOST), now = new Set(near.map((p) => p.id));
      for (const id of [...ships.keys()]) if (!now.has(id)) drop(id);
      if (!near.length) return 0;
      camera.quaternion.copy(view); if (camera.fov !== fov || camera.aspect !== aspect) { camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix(); }
      // one light for all: they are within a few kilometres of each other. In a planet's shadow only the fill is left
      const p0 = near[0], lit = p0.star && !(p0.body && hidden(S.subVectors(p0.star, p0.at), M.subVectors(p0.body.at, p0.at), p0.body.r));
      sun.intensity = lit ? 3.2 : 0; if (p0.star) sun.position.copy(p0.star).normalize().multiplyScalar(100);
      for (const p of near) {
        let s = ships.get(p.id); if (!s) ships.set(p.id, s = make());
        s.root.quaternion.copy(p.quat).multiply(nose); s.root.position.copy(p.at).sub(middle.set(0, 6, 0).applyQuaternion(s.root.quaternion));       // (its place is the middle, not the feet)
        s.flame.material.color.setHex(p.burn ? 0xffd17a : 0x120804);
      }
      renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, camera); renderer.autoClear = true; return near.length;
    },
    clear() { for (const id of [...ships.keys()]) drop(id); },
    get size() { return ships.size; },
  };
}
