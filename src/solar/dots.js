// Planets too small to see as discs, as points of light: they come out one by one as the camera gets close enough to
// tell them from their star, and step aside once the real sphere is a few pixels wide.
import * as THREE from 'three';

export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createDots(scene, colors) {
  const n = colors.length, g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(3 * n), 3), col = new THREE.BufferAttribute(new Float32Array(3 * n), 3);
  g.setAttribute('position', pos); g.setAttribute('color', col);
  const mat = new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false; points.renderOrder = 4; scene.add(points);
  return {
    // orbit: the size of its orbit, radius: its own, dist: from the camera (all in one unit); pxPerRad: the view's scale
    set(i, p, { orbit, radius, dist, pxPerRad, on = true }) {
      const f = on ? smooth(0.006, 0.04, orbit / dist) * (1 - smooth(1, 2.5, (radius / dist) * pxPerRad)) : 0, c = colors[i];
      pos.setXYZ(i, p.x, p.y, p.z); col.setXYZ(i, c.r * f, c.g * f, c.b * f);
    },
    commit(pixelRatio = 1) { pos.needsUpdate = col.needsUpdate = true; mat.size = 3 * pixelRatio; },
    set visible(v) { points.visible = v; },
    dispose() { scene.remove(points); g.dispose(); mat.dispose(); },
  };
}
