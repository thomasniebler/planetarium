import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { registry } from '../src/commands.js';
import { distanceText, numberedStar, planetName } from '../src/catalogue-search.js';
import { createExoplanets } from '../src/galaxy/exoplanets.js';

test('catalogue index respects the spatial subset and distance scales', () => {
  const sky = { counts: { withDistance: 12 }, starItem: () => null, starInfo: () => ({ local: [3, 0, 4], absMag: 3 }) };
  assert.equal(numberedStar(sky, '#11').distPc, 5);
  assert.equal(numberedStar(sky, '#12'), undefined);
  assert.equal(distanceText(1), '1 AU');
  assert.equal(distanceText(63241.077), '1 ly');
  assert.equal(distanceText(0), '0 km');
  assert.equal(distanceText(NaN), 'unknown');
  assert.equal(planetName('GJ 411', 'HD 95735 c'), 'HD 95735 c');
  assert.equal(planetName('TOI-4527', '.01'), 'TOI-4527.01');
});

test('real archive names, aliases and moving planet coordinates match rendered labels', async t => {
  const archive = JSON.parse(readFileSync(new URL('../public/sky/exo.json', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => archive }));
  const proxima = { name: 'Proxima Centauri', kind: 'star', local: [1.3, 0, 0] };
  const sky = {
    items: [proxima], group: new THREE.Group(), find: () => ({}), setStarMag() {},
    starItem: i => i === archive.systems.find(s => s.name === 'Proxima Cen').star ? proxima : null,
    addItems(items) { this.items.push(...items); },
  };
  const exo = await createExoplanets({ scene: new THREE.Scene(), sky, rel: {}, sunPlanets: false });
  let selection;
  const search = registry(['Saturn'], { sky: () => sky, go: (...args) => { selection = args; } });
  assert.equal(search('').filter(c => c.planet).length, exo.counts.planets);
  assert.equal(search('Proxima Centauri b')[0].planet[0], 'b');
  assert.equal(search('kepler-22b')[0].name, 'Kepler-22 b');
  assert.equal(search('Proxima Cen')[0].item, proxima);
  search('trappist1e')[0].run();
  const [, host, planet] = selection;
  assert.equal(planet[0], 'e');
  const start = exo.planetLocal(host, planet);
  for (let frame = 0; frame < 60; frame++) {
    exo.advance(1 / 30);
    const labels = exo.update({ focus: host, camLocal: host.local, sunWorld: new THREE.Vector3(), fade: 1, show: true, pixelRatio: 1 });
    assert.deepEqual(exo.planetLocal(host, planet), labels.find(l => l.name === 'e').local);
  }
  assert.notDeepEqual(exo.planetLocal(host, planet), start);
});
