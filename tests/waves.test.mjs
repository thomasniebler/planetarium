import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SWELL, sampleSwell, WAVE_GLSL } from '../src/surface/waves.js';

test('wave slope is the derivative of the height, including sharpened crests', () => {
  for (const [x,z,t,g] of [[0,0,0,9.81],[19,-22,4,1.62],[-9,12,70,23]]) {
    for (const count of [3,SWELL.length]) {
      const w=sampleSwell(x,z,t,g,1,count), e=1e-4;
      const dx=(sampleSwell(x+e,z,t,g,1,count).h-sampleSwell(x-e,z,t,g,1,count).h)/(2*e);
      const dz=(sampleSwell(x,z+e,t,g,1,count).h-sampleSwell(x,z-e,t,g,1,count).h)/(2*e);
      assert.ok(Math.abs(w.dx-dx)<1e-7);
      assert.ok(Math.abs(w.dz-dz)<1e-7);
    }
  }
});
test('swell responds to local gravity and calm lake amplitude', () => {
  const a=sampleSwell(7,15,2,9.81), b=sampleSwell(7,15,2,1.62);
  assert.notEqual(a.h,b.h);
  const c=sampleSwell(7,15,2,9.81,0.16);
  assert.ok(Math.abs(c.h-0.16*a.h)<1e-12);
  for (let i=0;i<500;i++) {
    const {h,dx,dz}=sampleSwell(i*0.77,-i*0.31,i*.03);
    assert.ok(Math.abs(h)<1.5 && Math.hypot(dx,dz)<0.7);
  }
  assert.match(WAVE_GLSL, /#ifndef WATER_LOW/);
});

test('travelling water mesh and floating origin preserve the wave phase at a fixed point', async () => {
  const THREE = await import('three');
  const {createWater} = await import('../src/surface/terrain.js');
  const hf = {frame:{x0:0,z0:0},waterAt:()=>0,H:()=>-4};
  const water = createWater({kind:'ocean',g:8.9},hf,1000,true,
    {water:new THREE.Color(0.01,0.05,0.08),shallow:new THREE.Color(0.04,0.12,0.1)}, {}, {}, true);
  try {
    const {mesh}=water, u=mesh.material.userData.u;
    assert.equal(u.uGravity.value,8.9);
    const at = (x,z) => sampleSwell(x+u.uWaveOrigin.value.x,z+u.uWaveOrigin.value.y,3,8.9);
    const before = at(12,21);
    water.follow(500,-300,100);
    assert.deepEqual(mesh.position.toArray(),[500,0,-300]);
    assert.deepEqual(at(12,21),before);
    water.carry([[1,0,0,-500],[0,1,0,0],[0,0,1,300]]);
    assert.deepEqual(at(-488,321),before);
    assert.match(mesh.material.vertexShader,/modelMatrix \* vec4\(p, 1\.0\)/);
    assert.match(mesh.material.fragmentShader,/q = vWave/);
  } finally { water.dispose(); }
});

test('water is level at the place its frame hangs on, however far one has come', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('../src/surface/terrain.js', import.meta.url), 'utf8');
  const { createFrame } = await import('../src/surface/frame.js');
  const R = 1e6, f = createFrame([[R, 0, 0], [0, R, 0], [0, 0, R]], [0, 1, 0], null, [31000, -20000]);
  const slope = (x) => (f.sag(x + 1, -20000) - f.sag(x - 1, -20000)) / 2;
  assert.ok(Math.abs(slope(31000)) < 1e-9);
  assert.ok(Math.abs(slope(31500) + 500 / R) < 1e-6);   // what the shader's normal has to follow
  assert.match(src, /\(vWP\.xz - uFrameO\) \/ max\(uRp, 1\.0\)/);
});
