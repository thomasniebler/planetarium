import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fineFor } from '../src/surface/speedtrap.js';

test('the tolerance is taken off before anyone has to pay', () => {
  assert.equal(fineFor(60), null);
  assert.equal(fineFor(103.9), null);                        // 103 - 4 (3 %, rounded up) = 99
  assert.deepEqual(fineFor(105), { measured: 105, counted: 101, over: 1, euros: 20, points: 0, months: 0 });
});

test('fines are those of the German catalogue for cars outside towns', () => {
  const over = (o) => { let v = 100; while ((fineFor(v)?.over ?? 0) < o) v++; const f = fineFor(v); return [f.euros, f.points, f.months]; };
  assert.deepEqual([10, 15, 20, 25, 30, 40, 50, 60, 70, 71].map(over),
    [[20, 0, 0], [40, 0, 0], [60, 0, 0], [100, 1, 0], [150, 1, 0], [200, 1, 0], [320, 2, 1], [480, 2, 1], [600, 2, 2], [700, 2, 3]]);
});

test('a message from Mars takes as long as the light between the planets', async () => {
  const { Sim } = await import('../src/physics.js'), { BODIES } = await import('../src/bodies.js');
  const { solarSpec } = await import('../src/solar/landing.js');
  const sim = new Sim(BODIES); sim.reset(9851);
  const at = (n) => solarSpec(sim, sim.index.get(n), [1, 0, 0]).earthLightS;
  assert.ok(at('Mars') > 180 && at('Mars') < 1350, `${at('Mars')} s`);
  assert.ok(Math.abs(at('Moon') - 1.28) < 0.12, `${at('Moon')} s`);
  assert.equal(at('Earth'), null);
  sim.alive[sim.index.get('Earth')] = 0;
  assert.equal(at('Mars'), null);
});
