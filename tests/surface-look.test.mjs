// The parts of the detailed surfaces that can be checked without a graphics card
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eroded } from '../src/surface/noise.js';
import { weather } from '../src/surface/clouds.js';
import { atmosphereParams } from '../src/surface/atmosphere.js';
import * as THREE from 'three';
import { growing } from '../src/common/growing.js';
import { createNearMap } from '../src/surface/cover.js';
import { nearestLamps, lightLamps, lightSpots, lampUniforms } from '../src/surface/lamps.js';

test('eroded relief: repeatable, within 0..1, without jumps', () => {
  let lo = 1, hi = 0;
  for (let i = 0; i < 4000; i++) {
    const x = (i * 0.618) % 40 - 20, z = (i * 0.377) % 40 - 20, h = eroded(x, z, 5);
    assert.ok(h >= 0 && h <= 1);
    assert.equal(h, eroded(x, z, 5));
    assert.ok(Math.abs(eroded(x + 1e-5, z, 5) - h) < 1e-3);
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  assert.ok(hi - lo > 0.4, 'valleys and peaks');
});

test('weather follows the air: cumulus only where there is Earth-like air, none in a vacuum or in thick haze', () => {
  const w = (kind, pressureBar, more) => { const s = { kind, pressureBar, g: 9.8, tempK: 280, seed: 9, colors: { ground: [1, 1, 1], sky: [0.3, 0.5, 0.9], haze: [0.8, 0.8, 0.9] }, ...more }; return weather(s, atmosphereParams(s)); };
  assert.ok(w('terran', 1).cover > 0 && w('ocean', 1).cover > 0);
  assert.deepEqual([w('rock', 0).cover, w('rock', 0).veil], [0, 0]);
  const mars = w('desert', 0.006, { g: 3.7, tempK: 210 }); assert.equal(mars.cover, 0); assert.ok(mars.veil > 0);
  const titan = w('ice', 1.47, { g: 1.35, tempK: 94 }); assert.deepEqual([titan.cover, titan.veil], [0, 0]);
  // an ice cap on a living world lies under that world's sky
  assert.ok(w('ice', 1, { airKind: 'terran' }).cover > 0);
  assert.ok(w('terran', 1).top > w('terran', 1).base);
});

test('the travelling height map holds the right height everywhere around the walker, also after walking and jumping', () => {
  const H = (x, z) => 3 * x - 2 * z, ok = (x) => (x > 5 ? null : 1), map = createNearMap(H, ok), d = map.tex.image.data, n = map.tex.image.width;
  const mod = (a) => ((a % n) + n) % n;
  let x = 0, z = 0;
  for (const [dx, dz] of [[0, 0], [3, 0], [-7, 2], [0.4, -9], [13, 13], [-400, 90], [-1, 0]]) {
    x += dx; z += dz; map.update(x, z);
    for (let i = -50; i <= 50; i += 5) for (let j = -50; j <= 50; j += 5) {
      const ti = Math.round(x / 0.75) + i, tj = Math.round(z / 0.75) + j, k = 4 * (mod(tj) * n + mod(ti)), wx = (ti + 0.5) * 0.75, wz = (tj + 0.5) * 0.75;
      assert.ok(Math.abs(d[k] - H(wx, wz)) < 1e-3); assert.equal(d[k + 1], wx > 5 ? 0 : 1);
    }
  }
});

test('the nearest street lamps light the scene, and none of them jumps on or off while one walks by', () => {
  const lamps = Array.from({ length: 40 }, (_, i) => ({ x: i * 14 + 3 * Math.sin(i * 7), y: 5, z: i % 2 ? 6 : -6 })); let was = null;
  for (let x = 0; x < 400; x += 0.25) {
    const got = nearestLamps(lamps, { x, z: 0 }, 7); assert.equal(got.length, 7); assert.ok(got[0].k > 0.99);
    const now = new Map(got.map((g) => [g.lamp, g.k]));
    if (was) for (const l of lamps) assert.ok(Math.abs((now.get(l) ?? 0) - (was.get(l) ?? 0)) < 0.05, `jump at ${x}`);
    was = now;
  }
  assert.deepEqual(nearestLamps(lamps, { x: 5000, z: 0 }, 7), []);
  const space = new THREE.Object3D(), cam = new THREE.PerspectiveCamera(); space.position.set(100, 0, 0); space.updateMatrixWorld(); cam.position.set(90, 0, 0); cam.updateMatrixWorld();
  lightLamps([{ lamp: { x: -10, y: 5, z: -8 }, k: 0.5 }], space, cam, 4);
  assert.equal(lampUniforms.uLampN.value, 1); assert.deepEqual(lampUniforms.uLamps.value[0].toArray(), [0, 5, -8, 2]);
  lightLamps([{ lamp: lamps[0], k: 1 }], space, cam, 0); assert.equal(lampUniforms.uLampN.value, 0, 'off by day');
});

test('ship and helmet shine where they point, whichever way the camera is turned', () => {
  const cam = new THREE.PerspectiveCamera(), v = (...a) => new THREE.Vector3(...a); cam.position.set(5, 2, 0); cam.rotation.y = Math.PI / 2; cam.updateMatrixWorld();        // looks along -x
  lightSpots([{ at: v(5, 2, 0), dir: v(-1, 0, 0), rim: 0.8, power: 0 }, { at: v(-5, 2, 0), dir: v(-1, 0, 0), rim: 0.45, power: 14 }], cam);
  assert.equal(lampUniforms.uSpotN.value, 1, 'what is off takes no place');
  const near = (a, b) => a.toArray().forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, `${a.toArray()}`));
  near(lampUniforms.uSpot.value[0], [0, 0, -10, 14]); near(lampUniforms.uSpotDir.value[0], [0, 0, -1, 0.45]);
  lightSpots([], cam); assert.equal(lampUniforms.uSpotN.value, 0);
});

test('mown ground is marked in the height map, and the coarse one further out goes along with it', () => {
  const H = (x, z) => 0.1 * x + z, map = createNearMap(H, (x) => (x > 20 ? null : 1), undefined, undefined, (x) => x < 0), wide = map.wide(), d = wide.tex.image.data, n = wide.tex.image.width;
  assert.equal(map.wide(), wide, 'made once');
  const mod = (a) => ((a % n) + n) % n;
  let x = 0, z = 0;
  for (const [dx, dz] of [[0, 0], [31, -8], [-500, 40]]) {
    x += dx; z += dz; map.update(x, z);
    for (let i = -60; i <= 60; i += 6) for (let j = -60; j <= 60; j += 6) {
      const ti = Math.round(x / 3) + i, tj = Math.round(z / 3) + j, k = 4 * (mod(tj) * n + mod(ti)), wx = (ti + 0.5) * 3, wz = (tj + 0.5) * 3;
      assert.ok(Math.abs(d[k] - H(wx, wz)) < 1e-3); assert.equal(d[k + 1], wx > 20 ? 0 : wx < 0 ? 0.5 : 1);
    }
  }
});

test('plant green is toned down, other ground colours are left alone', async () => {
  const { natural } = await import('../src/surface/terrain.js');
  const g = [0.22, 0.42, 0.14], n = natural(g);
  assert.ok(n[1] > n[0] && n[0] > n[2], 'still green, leaning to yellow');
  assert.ok(n[1] < 0.7 * g[1] && n[0] / n[1] > g[0] / g[1]);
  assert.deepEqual(natural([0.62, 0.32, 0.17]), [0.62, 0.32, 0.17]);
});

test('a growing list of numbers holds what was pushed, also past its first size', () => {
  const g = growing(Float32Array, 4); for (let i = 0; i < 50; i++) g.push(i, -i, 0.5);
  const a = g.done(); assert.equal(g.length, 150); assert.equal(a.length, 150); assert.deepEqual([...a.slice(147)], [49, -49, 0.5]); assert.deepEqual([...a.slice(0, 3)], [0, -0, 0.5]);
});
