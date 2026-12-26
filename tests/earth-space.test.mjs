// The Earth's pictures for the view from space, and the numbers of the air of every world that has some
import test from 'node:test';
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { BODIES } from '../src/bodies.js';
import { airFrom, airUniforms } from '../src/solar/air.js';
import { marsIn } from '../src/solar/terraform.js';

test('the maps of the Earth are there', async () => {
  for (const f of ['colour.jpg', 'colour-8k.avif', 'clouds.avif', 'lights.avif', 'slopes.avif', 'slopes-8k.avif']) assert.ok((await stat(new URL(`../public/earth/${f}`, import.meta.url))).size > 100000, f);
});

test('every air has a colour, a height and lets light through', () => {
  const airy = BODIES.filter((b) => b.atmo); assert.ok(airy.length >= 7);
  for (const b of airy) {
    const u = airUniforms(b.atmo); assert.ok(u.uDense.value > 0 && u.uDense.value < 1, b.name); assert.ok(u.uAirH.value > 0.001 && u.uAirH.value < 0.03, b.name);
    assert.ok([...u.uColor.value.toArray(), ...u.uHaze.value.toArray()].every((v) => Number.isFinite(v) && v >= 0), b.name);
  }
});

test('the sky of Mars turns from dust to blue as its air grows', () => {
  const mars = BODIES.find((b) => b.name === 'Mars'), u = airUniforms(mars.atmo), red = u.uColor.value.x / u.uColor.value.z;
  airFrom({ ...mars.atmo, ...marsIn(1000).glow }, u); assert.ok(red > 1.5 && u.uColor.value.x / u.uColor.value.z < 0.6); assert.ok(u.uDense.value > 0.15);
});
