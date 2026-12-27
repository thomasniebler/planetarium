import test from 'node:test';
import assert from 'node:assert/strict';
import { supportsWarp } from '../src/surface/slowlight.js';

test('slow light needs a renderable floating point buffer', () => {
  assert.equal(supportsWarp(new Set()), false);
  for (const suffix of ['float', 'half_float']) {
    assert.equal(supportsWarp(new Set(['EXT_color_buffer_' + suffix])), true);
  }
});
