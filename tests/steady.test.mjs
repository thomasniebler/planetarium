import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLACES, placeIn, backThen } from '../src/surface/steady.js';

test('the places within a pixel are all different, stay inside it and lie round its middle', () => {
  const all = Array.from({ length: PLACES }, (_, n) => placeIn(n));
  assert.equal(new Set(all.map(String)).size, PLACES);
  for (const p of all) for (const x of p) assert.ok(Math.abs(x) <= 0.5);
  for (const k of [0, 1]) assert.ok(Math.abs(all.reduce((s, p) => s + p[k], 0) / PLACES) < 0.07);
  assert.deepEqual(placeIn(PLACES + 3), placeIn(3));
});

test('a place on the ground is found again in the picture before, however far from the middle of the frame', () => {
  const look = (x, y, z, yaw, pitch) => { const c = new THREE.PerspectiveCamera(60, 1.6, 0.5, 4e5); c.position.set(x, y, z); c.rotation.set(pitch, yaw, 0, 'YXZ'); c.updateMatrixWorld(); return c; };
  const state = (c) => ({ eye: c.position.clone(), turn: new THREE.Matrix4().extractRotation(c.matrixWorld), projection: c.projectionMatrix.clone() });
  const was = look(90000, 1500, -70000, 0.4, -1), is = look(90004, 1480, -70003, 0.41, -0.98), place = new THREE.Vector3(90300, 100, -70900);
  const m = backThen(new THREE.Matrix4(), state(was), is.position), way = place.clone().sub(is.position);
  const got = new THREE.Vector4(way.x, way.y, way.z, 1).applyMatrix4(m), want = place.clone().project(was);
  assert.ok(Math.abs(got.x / got.w - want.x) < 1e-9 && Math.abs(got.y / got.w - want.y) < 1e-9);
  // the sky is too far away to move with the eye: only the turn counts (w = 0)
  const sky = new THREE.Vector4(0.1, -0.2, -1, 0).applyMatrix4(m), far = new THREE.Vector3(0.1, -0.2, -1).multiplyScalar(1e12).add(was.position).project(was);
  assert.ok(Math.abs(sky.x / sky.w - far.x) < 1e-6 && Math.abs(sky.y / sky.w - far.y) < 1e-6);
});
