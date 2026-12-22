import * as THREE from 'three';

export const BURST_SECONDS = 12;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Presentation-only time. The gravity integrators and catalogue positions are untouched.
export function burstPhase(t) {
  const disperse = smooth(0, 0.9, t), reform = smooth(5, BURST_SECONDS, t);
  return {
    visibility: 1 - disperse * (1 - reform),
    cloud: disperse * (1 - reform),
    scale: 1 + 2.4 * smooth(0, 4.5, t) * (1 - reform),
    flash: Math.max(0, 1 - t / 0.9),
    done: t >= BURST_SECONDS,
  };
}

// A pulse hits a galaxy's apparent disc (with a small aim assist for point-sized galaxies).
export function aimGalaxy(targets, origin, direction) {
  const v = new THREE.Vector3();
  let hit = null, best = Infinity;
  for (const target of targets) {
    v.copy(target.position()).sub(origin);
    const d = v.length(), r = target.radius;
    if (d <= r * 1.15 || v.dot(direction) <= 0) continue;
    const angle = Math.acos(Math.max(-1, Math.min(1, v.dot(direction) / d)));
    const tolerance = Math.max(0.012, Math.asin(Math.min(1, r / d)));
    if (angle > tolerance) continue;
    const score = angle / tolerance;
    if (score < best) { hit = target; best = score; }
  }
  return hit;
}

export function createGalaxyBursts(scene, texture, low = false) {
  const effects = new Map(), pos = new THREE.Vector3();
  let seed = 41;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  function start(target) {
    if (effects.has(target.name) || effects.size >= 8) return false;
    const n = low ? 900 : 3200, xyz = new Float32Array(n * 3), colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.pow(rand(), 0.66), a = rand() * 2 * Math.PI, z = (rand() - 0.5) * 0.65;
      xyz.set([r * Math.cos(a), z, r * Math.sin(a)], 3 * i);
      const warm = rand();
      colors.set([1, 0.45 + 0.45 * warm, 0.25 + 0.75 * warm], 3 * i);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const cloud = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 1, map: texture, vertexColors: true,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: 0xffeac4,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    cloud.frustumCulled = false; cloud.renderOrder = flash.renderOrder = 8;
    scene.add(cloud, flash);
    effects.set(target.name, { target, cloud, flash, t: 0 });
    return true;
  }
  return {
    start,
    visibility: name => effects.has(name) ? burstPhase(effects.get(name).t).visibility : 1,
    get active() { return effects.size; },
    update(dt, camera) {
      for (const [name, e] of effects) {
        e.t += dt;
        const phase = burstPhase(e.t);
        if (phase.done) {
          scene.remove(e.cloud, e.flash); e.cloud.geometry.dispose(); e.cloud.material.dispose(); e.flash.material.dispose();
          effects.delete(name);
          continue;
        }
        pos.copy(e.target.position());
        const d = pos.distanceTo(camera.position), r = e.target.radius;
        e.cloud.position.copy(pos); e.flash.position.copy(pos);
        e.cloud.scale.setScalar(r * phase.scale);
        e.cloud.rotation.set(0.45, e.t * 0.19, 0.25);
        e.cloud.material.size = Math.max(r * 0.045, d * 0.0016);
        e.cloud.material.opacity = 0.65 * phase.cloud;
        e.flash.scale.setScalar(Math.max(r * (2 + 3 * e.t), d * 0.022));
        e.flash.material.opacity = phase.flash;
      }
    },
  };
}
