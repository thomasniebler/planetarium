import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { lightCrossings, emissionTime, createLightClock } from '../src/galaxy/lightcone.js';
import { createEarthBeacon } from '../src/galaxy/earth-beacon.js';
import { LY_KPC } from '../src/galaxy/skymath.js';
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-9, `${a} vs ${b}`);

test('stationary and moving observers intercept the same null front', () => {
  const stationary = lightCrossings([4,0,0],[4,0,0],0,6);
  near(stationary[0].time,4);
  assert.equal(stationary[0].kind,'receive');
  const retreat = lightCrossings([4,0,0],[9,0,0],0,10);
  near(retreat[0].time,8);
  const approach = lightCrossings([4,0,0],[1,0,0],0,6);
  near(approach[0].time,8/3);
  near(emissionTime(approach[0].time,approach[0].distanceLy),0);
  assert.deepEqual(lightCrossings([4,0,0],[6,0,0],0,2),[]);
});

test('fictional warp can cross twice in one frame; boundaries are not double counted', () => {
  const hits = lightCrossings([-4,0,0],[4,0,0],0,2);
  assert.deepEqual(hits.map(x=>x.kind),['receive','overtake']);
  hits.forEach(x=>near(x.time,x.distanceLy));
  const clock=createLightClock([2,0,0]);
  assert.equal(clock.advance([2,0,0],2).length,1);
  assert.equal(clock.advance([2,0,0],1).length,0);
  assert.equal(clock.events.length,1);
});

test('beacon scene scales in kpc and stops outside its declared model', () => {
  const scene=new THREE.Scene(), beacon=createEarthBeacon(scene), sun=new THREE.Vector3(), observer=new THREE.Vector3(4*LY_KPC,0,0);
  beacon.launch(new THREE.Vector3(),sun,observer,'2026-12-22');
  const state=beacon.update(sun,observer,4,'coordinate');
  assert.equal(state.count,1);
  near(state.last.time,4);
  near(scene.children[0].scale.x,4*LY_KPC);
  assert.equal(scene.children[0].visible,true);
  assert.equal(beacon.update(sun,new THREE.Vector3(1001*LY_KPC,0,0),1,'fiction').expired,true);
  assert.equal(scene.children[0].visible,false);
  beacon.reset();
  assert.equal(beacon.active,false);
});
