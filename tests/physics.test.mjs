import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../src/bodies.js';
import { Sim } from '../src/physics.js';

const run = (sim, days, dt = 0.05) => { for (let t = 0; t < days; t += dt) sim.advance(dt); };

test('nothing collides in the real solar system over two years', () => {
  const sim = new Sim(BODIES);
  sim.reset(9000);
  run(sim, 730);
  assert.equal(sim.events.length, 0);
  assert.ok(sim.alive.every((a) => a === 1));
});

test('with the Sun 9001 times heavier the inner planets fall in, and momentum is handed over', () => {
  const sim = new Sim(BODIES);
  sim.reset(9000);
  sim.massMult[0] = 9001; sim.updateMasses();
  const earth = sim.index.get('Earth'), before = sim.baseMass[0];
  run(sim, 6, 0.02);
  assert.equal(sim.alive[earth], 0, 'Earth should have hit the Sun');
  assert.equal(sim.mergedInto[earth], 0);
  assert.ok(sim.events.some((e) => e.dead === earth && e.into === 0));
  assert.ok(sim.baseMass[0] > before);
  assert.equal(sim.mass[earth], 0);
  assert.equal(sim.osculating(earth), null);
  // the Moon lost its planet and now counts as a body orbiting the Sun (or fell in as well)
  const moon = sim.index.get('Moon');
  assert.ok(!sim.alive[moon] || (sim.parent[moon] === 0 && !sim.isMoon[moon]));
  assert.ok([...sim.pos].every(Number.isFinite));
});

test('reset brings every body back', () => {
  const sim = new Sim(BODIES);
  sim.reset(9000);
  sim.massMult[0] = 9001; sim.updateMasses();
  run(sim, 6, 0.02);
  sim.massMult[0] = 1;
  sim.reset(9000);
  assert.ok(sim.alive.every((a) => a === 1));
  assert.equal(sim.baseMass[0], 1);
  assert.equal(sim.isMoon[sim.index.get('Moon')], 1);
  assert.equal(sim.events.length, 0);
});

test('a moon that outweighs and swallows its planet takes the planet\'s place', () => {
  const sim = new Sim(BODIES);
  sim.reset(9000);
  const earth = sim.index.get('Earth'), moon = sim.index.get('Moon');
  sim.massMult[moon] = 10000; sim.updateMasses();
  run(sim, 3, 0.02);
  assert.equal(sim.alive[earth], 0, 'Earth should have fallen onto the heavy Moon');
  assert.equal(sim.mergedInto[earth], moon);
  assert.equal(sim.parent[moon], 0);
  assert.equal(sim.isMoon[moon], 0);
  assert.ok(sim.osculating(moon).dist > 0.5);
});
