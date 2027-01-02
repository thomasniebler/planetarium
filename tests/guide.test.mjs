import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDES, arrowAt, createSteps, farText } from '../src/guide.js';
import { IDEAS } from '../src/ideas.js';

test('every idea leads on: first hint, small goal, last words', () => {
  for (const { id } of IDEAS) if (!['frontier', 'bench', 'aquarium', 'glass', 'photon', 'antisolar'].includes(id)) assert.ok(GUIDES[id], `${id} needs its first steps in src/guide.js`);      // (these are views of their own and say themselves what to do)
  for (const [id, g] of Object.entries(GUIDES)) {
    assert.ok(g.steps.length >= 2, id); if (id !== 'expedition') assert.ok(g.end, id);
    for (const s of g.steps) for (const touch of [true, false]) {
      const say = s.say(touch); assert.ok(say.length > 10 && say.length < 125, `${id}: ${say}`);
      if (touch) assert.doesNotMatch(say, /W A S D|\b[Pp]ress [A-Z]\b|\bT takes/, id);
    }
  }
});

const mars = (more = {}) => ({ onSurface: 'Mars', rover: { driving: false, distM: 8 }, nearby: [{ what: 'rover', distM: 8, bearingDeg: 90 }], ...more });
test('the steps follow what really happens', () => {
  const g = createSteps(); assert.equal(g.step(mars(), 1), null); assert.equal(g.start('nonsense'), false);
  assert.ok(g.start('mars')); assert.equal(g.step({ onSurface: null }, 30), null, 'still loading');
  let n = g.step(mars(), 0.3); assert.equal(n.step, 1); assert.equal(n.way.distM, 8); assert.match(n.text, /press E/);
  g.event({ type: 'jump' });                                          // too early: counts only in its own step
  n = g.step(mars({ rover: { driving: true, distM: 20 } }), 0.3); assert.equal(n.step, 2); assert.equal(n.way, null);
  n = g.step(mars({ rover: { driving: true, distM: 320 } }), 0.3); assert.equal(n.step, 3);
  n = g.step(mars({ rover: { driving: true, distM: 330 } }), 0.3); assert.equal(n.step, 3);
  g.event({ type: 'jump' }); n = g.step(mars({ rover: { driving: true, distM: 340 } }), 0.3); assert.ok(n.end); assert.equal(n.text, GUIDES.mars.end);
  assert.ok(g.step(mars(), 5).end); assert.equal(g.step(mars(), 10), null); assert.equal(g.id, null, 'over');
});
test('whoever goes elsewhere is left alone, and what never loads gives up', () => {
  const g = createSteps({ touch: () => true }); g.start('mars'); assert.match(g.step(mars(), 0.3).text, /tap Drive/);
  assert.ok(g.step({ onSurface: null }, 2)); assert.ok(g.step(mars(), 1), 'back in time'); g.step({ onSurface: null }, 3); assert.equal(g.step({ onSurface: null }, 2), null); assert.equal(g.id, null);
  g.start('mars'); assert.equal(g.step({ onSurface: null }, 91), null); assert.equal(g.id, null);
});
test('no guide trips over an empty state', () => {
  for (const id of Object.keys(GUIDES)) { const g = createSteps(); g.start(id); for (let i = 0; i < 40; i++) g.step({}, 1); }
  assert.equal(arrowAt(0), '↑'); assert.equal(arrowAt(90), '→'); assert.equal(arrowAt(-90), '←'); assert.equal(arrowAt(180), '↓');
  assert.equal(farText(7.4), '7 m'); assert.equal(farText(347), '350 m'); assert.equal(farText(1551), '1.6 km');
});
test('an expedition given up in the middle takes its guide along', () => {
  const on = (more) => ({ onSurface: 'Mars', expedition: { on: true, bag: { n: 0 }, aboard: { n: 0 } }, nearby: [{ what: 'find', distM: 30 }], ...more });
  for (const bag of [0, 1]) {
    const g = createSteps(); g.start('expedition'); let n; for (let i = 0; i < 6; i++) n = g.step(on({ expedition: { on: true, bag: { n: bag }, aboard: { n: 0 } } }), 0.3); assert.equal(n.step, bag ? 5 : 4);
    for (let i = 0; i < 6; i++) n = g.step(on({ expedition: null }), 1); assert.equal(n, null); assert.equal(g.id, null);
  }
});
test('the expedition offers to turn to the world whose name it asks for, but only on board', () => {
  const g = createSteps(); g.start('expedition'); const on = { expedition: { on: true, bag: { n: 0 }, aboard: { n: 0 } }, near: 'Earth' };
  assert.deepEqual(g.step({ ...on, mode: 'ship-local', onSurface: null, altKm: 25000 }, 0.3).go, ['Turn to Mars', 'aim:Mars']);
  assert.equal(g.step({ ...on, mode: 'ship-interstellar', onSurface: null, altKm: null }, 0.3).go, null);
});

test('the page passes on every event that a step waits for', async () => {
  const { readFile } = await import('node:fs/promises'), read = (f) => readFile(new URL(`../src/${f}`, import.meta.url), 'utf8');
  const passed = new Set((await read('galaxy/universe.js')).match(/for \(const type of \[([^\]]+)\]\) api\.on\(type, \(e\) => guide\.event\(e\)\)/)[1].match(/[\w-]+/g));
  for (const [, type] of (await read('guide.js')).matchAll(/s\.had\('([\w-]+)'/g)) assert.ok(passed.has(type), `${type} never reaches the guide`);
});
