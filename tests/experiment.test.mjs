import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../src/bodies.js';
import { Sim } from '../src/physics.js';
import { compareJupiter } from '../src/solar/experiment.js';

test('fork preserves live state and isolates events, bodies and integration', () => {
  const original = new Sim(BODIES);
  original.reset(9000);
  original.gMult = 1.1;
  original.summon(original.index.get('Second Sun'), [40, 0, 0], [0, 0.01, 0]);
  original.merge(0, original.index.get('Mercury'));
  original.updateMasses();
  const copy = original.fork();
  assert.deepEqual(copy, original);
  copy.advance(0.1);
  original.advance(0.1);
  assert.deepEqual(copy, original);
  copy.events[0].t = -1;
  copy.massMult[0] = 2;
  copy.updateMasses();
  copy.advance(1);
  assert.equal(original.events[0].t, 9000);
  assert.equal(original.massMult[0], 1);
  assert.notDeepEqual(copy.pos, original.pos);
});

test('a null perturbation has zero effect at either resolution', () => {
  for (const sample of compareJupiter({ days: 2, factor: 1 }).samples) {
    assert.equal(sample.separationKm, 0);
    assert.equal(sample.stepSensitivityKm, 0);
  }
});

test('Jupiter comparison is deterministic with a resolved signal', () => {
  const run = compareJupiter({ days: 3 });
  assert.deepEqual(run, compareJupiter({ days: 3 }));
  assert.deepEqual(run.samples.map(s => s.day), [0, 1, 2, 3]);
  assert.equal(run.samples[0].separationKm, 0);
  const last = run.samples.at(-1);
  assert.ok(last.separationKm > last.stepSensitivityKm && last.stepSensitivityKm >= 0);
});

test('reject invalid or unbounded runs', () => {
  for (const days of [0, 1.1, 366, NaN]) assert.throws(() => compareJupiter({ days }), RangeError);
  for (const factor of [0, Infinity, NaN, 2]) assert.throws(() => compareJupiter({ factor }), RangeError);
});
