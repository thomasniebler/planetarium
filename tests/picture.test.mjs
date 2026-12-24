import test from 'node:test';
import assert from 'node:assert/strict';
import { HDR, KNEE, rollOff } from '../src/common/picture.js';

test('colours up to the knee are shown exactly as they were written', () => {
  for (const x of [0, 0.01, 0.2, KNEE]) assert.equal(rollOff(x), x);
});

test('above it light rolls off: always brighter, never beyond white, without a kink', () => {
  let before = rollOff(KNEE);
  for (let x = KNEE + 0.01; x < 4; x += 0.01) { const y = rollOff(x); assert.ok(y > before && y < 1, `at ${x}`); before = y; }
  const h = 1e-5; assert.ok(Math.abs((rollOff(KNEE + h) - KNEE) / h - 1) < 1e-3);
  assert.ok(rollOff(1) > 0.8);          // what used to be white stays nearly white
});

test('nothing counts as HDR before a picture has been begun', () => { assert.equal(HDR.value, 0); assert.equal(HDR.used, false); });
