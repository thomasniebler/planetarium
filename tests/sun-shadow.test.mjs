import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { createSun, nearOnly, sliceSphere } from '../src/surface/sun-shadow.js';
import { sunTimes } from '../src/surface/noise.js';

test('the sphere round a slice of the view holds its corners', () => {
  for (const [a, b, t2] of [[0, 28, 2], [24, 260, 2], [100, 110, 0.05]]) {
    const [m, r] = sliceSphere(a, b, t2);
    for (const z of [a, b]) assert.ok(Math.hypot(z - m, z * Math.sqrt(t2)) <= r + 1e-9, `${a}..${b}`);
  }
});

test('both steps of the shadow cover what the camera sees, whichever way it looks', () => {
  const sun = createSun({ size: 2048, near: 28, far: 260 }), view = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 4e5), p = new THREE.Vector4();
  for (const [x, y, z] of [[0, 1, 0], [0.9, 0.3, 0.3], [-0.7, 0.05, 0.7]]) for (const yaw of [0, 1.3, 4]) {
    sun.position.set(x, y, z).normalize(); sun.updateMatrixWorld();
    view.position.set(1200, 90, -3400); view.rotation.set(-0.2, yaw, 0, 'YXZ'); view.updateMatrixWorld();
    sun.shadow.updateMatrices(sun, view);
    for (const [i, d] of [[0, 1], [0, 27], [1, 30], [1, 255]]) for (const sx of [-1, 0, 1]) for (const sy of [-1, 1]) {
      const q = new THREE.Vector3(sx, sy, 0.5).unproject(view).sub(view.position); q.multiplyScalar(d / -q.clone().applyQuaternion(view.quaternion.clone().invert()).z).add(view.position);
      p.set(q.x, q.y, q.z, 1).applyMatrix4(sun.shadow.getMatrix(i));
      assert.ok(p.x > i / 2 && p.x < (i + 1) / 2 && p.y > 0 && p.y < 1 && p.z > 0 && p.z < 1, `step ${i}, ${d} m: ${p.toArray()}`);
    }
  }
});

test('grass goes into the sharp step only, and is whole again afterwards', () => {
  const m = nearOnly(new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.Material(), 9)), cam = (far) => ({ userData: { far } });
  m.onBeforeShadow(null, m, null, cam(false)); assert.equal(m.count, 9); m.onAfterShadow();
  m.onBeforeShadow(null, m, null, cam(true)); assert.equal(m.count, 0); m.onAfterShadow(); assert.equal(m.count, 9);
});

test('three still has the lines the ground hooks into', () => assert.equal(sunTimes('0.5').split('*= 0.5;').length, 3));
