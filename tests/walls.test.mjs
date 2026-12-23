// The scans on the buildings (src/surface/walltex.js, tools/surface/build-walls.py)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAYERS, wallTextures } from '../src/surface/walltex.js';
import { towerMaterial } from '../src/surface/props.js';
import { atmosphereUniforms } from '../src/surface/atmosphere.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url));
test('every set of walls is there, with a layer and a size for each material, compressed, and named in the licence', () => {
  const licence = String(read('public/surface/LICENSE.txt')), tool = String(read('tools/surface/build-walls.py'));
  for (const [set, { names, size }] of Object.entries(LAYERS)) {
    assert.equal(names.length, size.length);
    for (const [tail, side] of [['', 2048], ['-n', 1024]]) {
      const b = read(`public/surface/walls/${set}${tail}.ktx2`); assert.equal(b.toString('latin1', 1, 7), 'KTX 20');
      assert.deepEqual([b.readUInt32LE(20), b.readUInt32LE(24), b.readUInt32LE(32), b.readUInt32LE(44)], [side, side, names.length, 1], `${set}${tail}: size, layers, BasisLZ`); assert.equal(b.readUInt32LE(40), Math.log2(side) + 1, 'mipmaps');
    }
    const scans = tool.match(new RegExp(`'${set}': \\[([^\\]]*)\\]`))[1].match(/\w+/g); assert.equal(scans.length, names.length); for (const s of scans) assert.match(licence, new RegExp(`\\b${s}\\b`));
  }
});

test('until the scans are there a wall is plain, and LOW never asks for them', () => {
  const u = wallTextures(null, 'city'); assert.equal(u.tWall.value.image.depth, LAYERS.city.names.length); assert.deepEqual([...u.tWallN.value.image.data.slice(0, 4)], [128, 128, 128, 128]);
  const at = atmosphereUniforms(), c = [0.5, 0.5, 0.5]; assert.ok(!('tWall' in towerMaterial(c, c, true, at).userData.u)); assert.ok('tWall' in towerMaterial(c, c, false, at).userData.u);
});
