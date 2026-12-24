import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { registry } from '../src/commands.js';
import { cameraPause, orbitOwner, novaYears } from '../src/galaxy/clocks.js';
import { createShip } from '../src/galaxy/spaceship.js';
import { evidence } from '../src/galaxy/evidence.js';

test('search separates destinations, viewpoints and labs', () => {
  const calls = [];
  const find = registry(['Saturn', 'Saturn', 'Earth', 'Jupiter'], {
    mode: id => calls.push(['view', id]), go: id => calls.push(['go', id]), experiment: id => calls.push(['lab', id]),
  });
  assert.equal(find('saturn').length, 1);
  for (const q of ['SATurn', 'earth view', 'jupiter exp']) find(q)[0].run();
  assert.deepEqual(calls, [['go', 'Saturn'], ['view', 'earth'], ['lab', 'orbits']]);
  assert.deepEqual(find('nothing here'), []);
});

test('flight coordinate time includes stops and the remainder of a braking frame', t => {
  const state = { drive: 'engine', lapseExp: 0, on: true };
  const camera = new THREE.PerspectiveCamera();
  const previous = globalThis.addEventListener;
  globalThis.addEventListener = () => {};
  t.after(() => { if (previous) globalThis.addEventListener = previous; else delete globalThis.addEventListener; });
  const craft = createShip({ state, camera, dom: new EventTarget() });
  const s = craft.ship;
  craft.update(1);
  assert.equal(s.coordinateYears, novaYears(1, state, {}, 4));
  assert.equal(s.earthYears, 0);
  s.wheelThrust = 1;
  craft.update(1);
  assert.ok(s.shipYears > 0 && s.shipYears < s.earthYears);
  s.wheelThrust = -1;
  craft.update(2);
  assert.equal(s.coordinateYears, 4);
  assert.ok(Math.abs(s.earthYears - 2) < 1e-10);
  craft.enter(camera.position, camera.quaternion);
  assert.equal(s.coordinateYears, 0);
});

test('solar handoff resumes only automatic pauses', () => {
  const p = { paused: false }, token = cameraPause(p);
  const owner = (solar, earth = false, craft = {}) => orbitOwner(solar, p.paused, earth, craft);
  assert.equal(owner(true), 'solar');
  assert.equal(token.release(), true);
  assert.equal(owner(false), 'stopped');
  token.resume();
  assert.equal(owner(false), 'galaxy');
  assert.equal(owner(false, true), 'stopped');
  token.release();
  token.manual();
  token.resume();
  assert.equal(owner(true), 'stopped');
  assert.equal(token.release(), false);
  assert.equal(owner(true, false, { on: true, local: 'sun' }), 'cruise');
});

test('nova catch-up is limited to free playback', () => {
  const nova = { t: 1, seen: -100 };
  assert.equal(novaYears(1, {}, nova, 0), 50);
  assert.equal(novaYears(1, { on: true, lapseExp: 1 }, nova, 0), 10);
  assert.equal(novaYears(1, { on: true, local: 'exo', lapseExp: 1 }, nova, 0), 1 / 31557600);
});

test('provenance distinguishes assumptions, missing data and generated planets', () => {
  const system = { planets: [['b', 1, null]] };
  assert.match(evidence({ system })[0][1], /orientation/);
  assert.equal(evidence({ system })[1][0], 'Unknown');
  assert.equal(system.planets[0][2], null);
  assert.equal(evidence({ system: { invented: true } })[0][0], 'Fictional');
  assert.equal(evidence({ type: 'Open star cluster' })[0][0], 'Inferred');
  assert.equal(evidence({ kind: 'glob' })[0][0], 'Simulated');
  assert.deepEqual(evidence(null, true).map(r => r[0]), ['Measured', 'Unknown']);
});

test('after the galaxies have run by hand, the planets run on for whoever comes home', () => {
  const p = { paused: false }, token = cameraPause(p);
  token.release(); p.paused = false; token.manual();        // out to the galaxies, and the collision starts their clock
  assert.equal(token.release(), true);                      // back to today: held by the page
  token.release();                                          // (asked for more than once on the way)
  token.resume();
  assert.equal(p.paused, false);
});
