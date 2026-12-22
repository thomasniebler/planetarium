// A loose flock of birds that circles somewhere above, and flaps in the vertex shader.
import * as THREE from 'three';
import { patchMaterial } from '../surface/noise.js';

export function createBirds({ n = 16, polar = false }) {
  // body along z, wings to the sides: x says how far out on the wing
  const P = [], tri = (...a) => P.push(...a.flat()), g = new THREE.BufferGeometry(), S = 0.62;
  for (const s of [1, -1]) { tri([0, 0, 0.09], [s * 0.3, 0, 0.12], [0, 0, -0.08]); tri([s * 0.3, 0, 0.12], [s * 0.27, 0, -0.05], [0, 0, -0.08]); tri([s * 0.3, 0, 0.12], [s * S, 0, -0.06], [s * 0.27, 0, -0.05]); tri([0, 0.03, 0.05], [s * 0.035, 0, 0.0], [0, 0, 0.24]); tri([0, 0.03, 0.05], [0, 0, -0.2], [s * 0.035, 0, 0.0]); tri([0, 0, -0.12], [s * 0.06, 0, -0.27], [0, 0, -0.25]); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const ph = new Float32Array(n).map((_, i) => (i * 0.618) % 1); g.setAttribute('iPhase', new THREE.InstancedBufferAttribute(ph, 1));
  const u = { uT: { value: 0 } }, mat = new THREE.MeshLambertMaterial({ color: polar ? 0xb8b4aa : 0x16161a, side: THREE.DoubleSide });
  patchMaterial(mat, 'birds', { uniforms: u, vertexPars: 'attribute float iPhase; uniform float uT;', vertexBegin: 'float glide = smoothstep(0.1, 0.5, sin(uT * 0.5 + iPhase * 40.0)), beat = sin(uT * (9.0 + 3.0 * iPhase) + iPhase * 50.0) * (1.0 - 0.9 * glide), out_ = abs(position.x); transformed.y += out_ * (0.12 + 0.75 * beat) - out_ * out_ * 0.7 * beat * 0.6; transformed.x *= 1.0 - 0.18 * abs(beat);' });
  const mesh = new THREE.InstancedMesh(g, mat, n), group = new THREE.Group(); mesh.frustumCulled = false; group.add(mesh); let t = 0, c = null; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return {
    group,
    update(dt, me, H, day) {
      t += dt; u.uT.value = t; group.visible = day > 0.15; if (!c || Math.hypot(c.x - me.x, c.z - me.z) > 260) { const a = Math.atan2(-Math.sin(me.yaw), -Math.cos(me.yaw)) + 0.5; c = { x: me.x + Math.sin(a) * 90, z: me.z + Math.cos(a) * 90, y: H(me.x, me.z) + 22 }; }
      for (let i = 0; i < n; i++) { const w = 0.13 + 0.03 * ph[i], a = t * w + i * 0.21 + 0.5 * Math.sin(t * 0.21 + i), r = 34 + 13 * Math.sin(i * 2.4 + t * 0.09), x = c.x + Math.cos(a) * r + 12 * Math.sin(t * 0.05), z = c.z + Math.sin(a) * r, y = c.y + 5 * Math.sin(i * 1.7 + t * 0.17) + i % 5; mesh.setMatrixAt(i, m4.compose(p.set(x, y, z), q.setFromEuler(e.set(0, Math.atan2(-Math.sin(a), Math.cos(a)), 0.35)), one)); }
      mesh.instanceMatrix.needsUpdate = true;
    },
    carry() { c = null; },
    dispose() { g.dispose(); mat.dispose(); mesh.dispose(); },
  };
}
