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
  assert.ok(sim.alive.every((a, i) => a === 1 || BODIES[i].guest))   // the guest star sleeps until it is called;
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
  assert.ok(sim.alive.every((a, i) => a === 1 || BODIES[i].guest))   // the guest star sleeps until it is called;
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

test('a second Sun sleeps until called, then pulls on the planets', () => {
  const sim = new Sim(BODIES), g = sim.index.get('Second Sun'), nep = sim.index.get('Neptune');
  sim.reset(0);
  assert.equal(sim.alive[g], 0);
  assert.equal(sim.mass[g], 0);
  sim.advance(30);                                                  // asleep it changes nothing and does not move
  assert.equal(sim.alive[g], 0);
  const calm = sim.osculating(nep).e;
  sim.summon(g, [40, 0, 0], [-30 / 1731.46, 0.002, 0]);              // 30 km/s towards the Sun, missing it by a few AU
  assert.equal(sim.mass[g], 1);
  for (let k = 0; k < 400; k++) sim.advance(10);                     // eleven years: in and out again
  assert.ok(sim.osculating(g).e > 1);                                // it is only passing through
  assert.ok(Math.abs(sim.osculating(nep).e - calm) > 0.01);          // Neptune's orbit is no longer the same
  sim.reset(0);
  assert.equal(sim.alive[g], 0);
});

test('blowing up Jupiter: its moons fly on with their speed and now go round the Sun (or leave it)', () => {
  const sim = new Sim(BODIES);
  sim.reset(9000);
  const jup = sim.index.get('Jupiter'), io = sim.index.get('Io'), ganymede = sim.index.get('Ganymede');
  const v0 = Array.from(sim.vel.slice(3 * io, 3 * io + 3));
  sim.destroy(jup);
  assert.equal(sim.alive[jup], 0);
  assert.equal(sim.mass[jup], 0);
  assert.equal(sim.parent[io], 0);
  assert.equal(sim.isMoon[ganymede], 0);
  assert.deepEqual(Array.from(sim.vel.slice(3 * io, 3 * io + 3)), v0); // nothing pushes them at the moment it goes
  run(sim, 30);
  // Jupiter's 13 km/s plus up to 17 km/s round Jupiter: those on the side moving with Jupiter beat the Sun's escape
  // speed at 5.2 AU (18.5 km/s) and leave the Solar system; the others stay on ellipses through Jupiter's old orbit
  for (const m of [io, ganymede]) {
    const el = sim.osculating(m), r = el.dist, AUd = 1731.456837; // km/s per AU/day
    const vesc = Math.sqrt(2 * 2.959122082855911e-4 / r) * AUd, v = el.speed * AUd;
    assert.equal(el.bound, v < vesc, `${BODIES[m].name}: ${v.toFixed(1)} km/s, escape ${vesc.toFixed(1)} km/s`);
    assert.ok(r > 4 && r < 7, `${BODIES[m].name} at ${r} AU`);
  }
});

test('the dwarf planets are where JPL has them, and Charon goes round Pluto in 6.4 days', () => {
  const sim = new Sim(BODIES);
  sim.reset(9497); // 2026-01-01
  const pluto = sim.index.get('Pluto'), charon = sim.index.get('Charon');
  const d = Math.hypot(sim.pos[3 * pluto] - sim.pos[0], sim.pos[3 * pluto + 1] - sim.pos[1], sim.pos[3 * pluto + 2] - sim.pos[2]);
  assert.ok(d > 34.5 && d < 36.5, `Pluto at ${d} AU from the Sun`); // JPL Horizons: about 35.6 AU at the start of 2026
  run(sim, 2, 0.01);
  const el = sim.osculating(charon);
  assert.ok(Math.abs(el.period - 6.387) < 0.1, `Charon's period ${el.period} d`);
});
