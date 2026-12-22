import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DETAIL, terrainMaterial } from '../src/surface/terrain.js';
import { rockUniforms } from '../src/surface/props.js';

const used = [...new Set(Object.values(DETAIL).flatMap((d) => [d.a, d.b, d.r ?? 'rock']))];

test('every scan a ground asks for is there, with its colours, and named in the licence', () => {
  const licence = readFileSync(new URL('../public/surface/LICENSE.txt', import.meta.url), 'utf8');
  for (const name of used) {
    for (const file of [name, `${name}-c`]) assert.ok(existsSync(new URL(`../public/surface/${file}.avif`, import.meta.url)), file);
    assert.match(licence, new RegExp(`\\b${name}\\b`));
  }
});

test('LOW asks for no scans, and a world only for its own', () => {
  const asked = [], env = { tex: { use: (n) => { asked.push(n); return { value: null }; } }, relief: { value: 1 }, cloudU: {} };
  const spec = (kind, more) => ({ kind, tempK: 200, pressureBar: 0, colors: { ground: [0.5, 0.4, 0.3], ground2: [0.3, 0.3, 0.3] }, ...more });
  for (const kind of ['rock', 'desert', 'ice', 'lava', 'ocean', 'terran', 'city']) terrainMaterial(spec(kind), true, null).dispose();
  assert.equal(asked.length, 0);
  terrainMaterial(spec('ice', { tempK: 40 }), false, env).dispose();
  assert.deepEqual(asked.sort(), ['granite', 'granite-c', 'rock', 'rock-c', 'snow', 'snow-c']);
  asked.length = 0;
  const titan = spec('ice', { tempK: 94, pressureBar: 1.47 });
  terrainMaterial(titan, false, env).dispose(); rockUniforms(titan, env);
  assert.deepEqual([...new Set(asked)].sort(), ['rock', 'rock-c', 'sand', 'sand-c', 'scree', 'scree-c']);
});
