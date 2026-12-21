import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, G0 } from '../src/bodies.js';
import { Sim, EPS2 } from '../src/physics.js';
import { Diagnostics, invariants } from '../src/solar/diagnostics.js';

function setup() {
  const sim = new Sim(BODIES);
  sim.reset(0);
  return sim;
}

test('kinetic and softened pair energy, vector angular momentum and dormant bodies', () => {
  const sim = {
    n: 3, pos: [1,0,0, 0,1,0, 0,0,0], vel: [0,2,0, 0,0,3, 5,0,0],
    mass: [1,2,3], alive: [1,1,0], gMult: 2,
  };
  assert.deepEqual(invariants(sim), { energy: 11 - 4*G0 / Math.sqrt(2 + EPS2), angular: [6,0,2] });
});

test('unperturbed orbit conserves the invariants and interventions can be rebased', () => {
  const sim = setup(), d = new Diagnostics(sim);
  for (let i = 0; i < 30; i++) sim.advance(1);
  assert.ok(Math.abs(d.drift(sim).energy) < 1e-6);
  assert.ok(d.drift(sim).angular < 1e-11);
  sim.gMult = 2;
  sim.computeAcc();
  assert.ok(Math.abs(d.drift(sim).energy) > 0.1);
  d.reset(sim);
  assert.deepEqual(d.drift(sim), { energy: 0, angular: 0 });
  sim.gMult = 0;
  sim.vel.fill(0);
  d.reset(sim);
  assert.deepEqual(d.drift(sim), { energy: null, angular: null });
});

test('orbital alerts distinguish eccentricity, outward escape, guest capture and return', () => {
  const sim = setup(), earth = sim.index.get('Earth'), guest = sim.index.get('Second Sun');
  const d = new Diagnostics(sim);
  const position = (x, y) => sim.vel.set([sim.vel[0]+x, sim.vel[1]+y, sim.vel[2]], 3*earth);
  sim.pos.set([sim.pos[0]+1, sim.pos[1], sim.pos[2]], 3*earth);
  position(0, Math.sqrt(1.95 * G0));
  d.observe(sim);
  position(0.04, 0);
  d.observe(sim);
  d.observe(sim);
  sim.summon(guest, [1.1,0,0], [0.04,0,0]);
  d.observe(sim);
  position(0, Math.sqrt(G0));
  d.observe(sim);
  assert.deepEqual(d.events.filter(e => e.body === 'Earth').map(e => e.kind),
    ['high eccentricity', 'possible escape', 'possible guest capture', 'bound to Sun again']);
});

test('recording a collision leaves the scene queue intact and history stays bounded', () => {
  const sim = setup(), d = new Diagnostics(sim);
  sim.merge(0, 1);
  sim.updateMasses();
  d.collisions(sim);
  d.reset(sim);
  assert.equal(sim.events.length, 1);
  assert.deepEqual(d.events, [{ t: 0, body: 'Mercury', kind: 'merged into Sun' }]);
  for (let t = 1; t <= 64; t++) d.record({t});
  assert.equal(d.events.length, 64);
  assert.equal(d.events[0].t, 1);
});
