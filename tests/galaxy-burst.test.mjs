import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { aimGalaxy, burstPhase, BURST_SECONDS, createGalaxyBursts } from '../src/galaxy/galaxy-burst.js';
const target = (name, x, y, z, radius = 1) => ({ name, radius, position: () => new THREE.Vector3(x, y, z) });
test('pulse targets a galaxy in front of the ship, not one containing the ship', () => {
  const targets = [target('behind', 0, 0, 30), target('inside', 0, 0, -0.5), target('off', 20, 0, -80), target('hit', 0, 0, -100)];
  assert.equal(aimGalaxy(targets, new THREE.Vector3(), new THREE.Vector3(0,0,-1)).name, 'hit');
  assert.equal(aimGalaxy(targets, new THREE.Vector3(), new THREE.Vector3(0,1,0)), null);
});
test('dust expands, then reforms without persistent changes', () => {
  assert.equal(burstPhase(0).visibility, 1);
  assert.equal(burstPhase(3).visibility, 0);
  assert.ok(burstPhase(4).scale > burstPhase(1).scale);
  assert.ok(burstPhase(8).visibility > burstPhase(5).visibility);
  assert.equal(burstPhase(BURST_SECONDS).visibility, 1);
  assert.equal(burstPhase(BURST_SECONDS).cloud, 0);
  const scene = new THREE.Scene(), fx = createGalaxyBursts(scene, new THREE.Texture(), true);
  const hit = target('Andromeda', 0, 0, -100);
  assert.ok(fx.start(hit));
  assert.equal(fx.start(hit), false);
  fx.update(2, new THREE.PerspectiveCamera());
  assert.equal(fx.visibility('Andromeda'), 0);
  assert.equal(fx.visibility('Milky Way'), 1);
  fx.update(BURST_SECONDS, new THREE.PerspectiveCamera());
  assert.equal(fx.active, 0);
  assert.equal(fx.visibility('Andromeda'), 1);
  assert.equal(scene.children.length, 0);
});
