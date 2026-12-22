import { test } from 'node:test';
import assert from 'node:assert/strict';
import { swimFloor, diveStep } from '../src/surface/dive.js';
import { createField } from '../src/surface/field.js';

const EYE = 1.7, top = -EYE + 0.25;          // calm water at height 0
const eyeAt = (ground, wave, dive) => swimFloor(top, ground, wave, dive, EYE) + EYE;

test('the swimmer rides the waves at the surface and not deep down', () => {
  assert.ok(Math.abs(eyeAt(-20, 0, 0) - 0.25) < 1e-9);
  assert.ok(Math.abs(eyeAt(-20, 0.8, 0) - 1.05) < 1e-9);
  assert.equal(eyeAt(-20, 0.8, 5), eyeAt(-20, -0.8, 5));
});

test('the eye keeps off the bottom, and wading into water makes no jump', () => {
  for (const ground of [-1.6, -2, -3, -8]) assert.ok(eyeAt(ground, -1, 30) >= ground + 0.25, `${ground}`);
  assert.ok(Math.abs(swimFloor(top, top - 1e-6, 0, 0, EYE) - top) < 1e-5);
});

test('diving: keys, looking down, and never above the water or below the bottom', () => {
  assert.ok(diveStep(0, { keys: 1, depth: 9, dt: 1 }) > 1);
  assert.equal(diveStep(1, { keys: -1, depth: 9, dt: 2 }), 0);
  assert.equal(diveStep(8, { keys: 1, depth: 9, dt: 5 }), 9);
  assert.equal(diveStep(0, { pitch: -0.3, ahead: 1, depth: 9, dt: 1 }), 0);        // a glance down is not a dive
  assert.ok(diveStep(0, { pitch: -0.8, ahead: 1, depth: 9, dt: 1 }) > 0.5);
  assert.ok(diveStep(3, { pitch: 0.5, ahead: 1, depth: 9, dt: 1 }) < 3);
  assert.equal(diveStep(3, { pitch: -0.8, ahead: 0, depth: 9, dt: 1 }), 3);
});

test('a small island slopes down to the sea floor without a step', () => {
  const R = 6e6, field = createField({ kind: 'ocean', living: true, seed: 7, R }), u = [0.6, 0, 0.8];
  let deep = 0;
  for (let k = 0; k < 400; k++) { const a = k * 2.4, n = [0.6 * Math.cos(a / 50) - 0.8 * Math.sin(a / 50), 0, 0.8 * Math.cos(a / 50) + 0.6 * Math.sin(a / 50)]; if (field.height(n) < -29) { u.splice(0, 3, ...n); deep = 1; break; } }
  assert.ok(deep);
  field.setPads([{ u: [...u], h: 4.5, r0: 46, r1: 105, island: true }]);
  const side = [u[2], 0, -u[0]], at = (r) => { const v = u.map((q, i) => q + side[i] * r / R + (i === 1 ? 0.3 * r / R : 0)), l = Math.hypot(...v); return field.height(v.map((q) => q / l)); };
  assert.ok(at(0) > 3.5);
  let last = at(0), low = 0;
  for (let r = 2; r < 320; r += 2) { const h = at(r); assert.ok(Math.abs(h - last) < 2.6, `${r} m: ${last} → ${h}`); last = h; low = Math.min(low, h); }
  assert.ok(low < -28);
});
