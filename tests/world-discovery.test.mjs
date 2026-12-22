import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { candidateFacts, discoverWorlds } from '../src/world-discovery.js';
import { worldOf, cityWorlds } from '../src/galaxy/exoworlds.js';
import { inventSystem } from '../src/galaxy/starsystems.js';

const sys = { name: 'Test', lum: 1, planets: [['b', 1, 365, 0, 1, null], ['c', 1.2, 400, 0, null, null], ['d', 1.1, 400, 0, null, 1.2]] };
test('Earth-like candidates require known/estimated size and habitable-zone orbit', () => {
  assert.equal(candidateFacts(sys, sys.planets[0]).earthLike, true);
  assert.equal(candidateFacts(sys, sys.planets[1]).earthLike, false);
  assert.equal(candidateFacts(sys, sys.planets[1]).inZone, true);
  assert.equal(candidateFacts(sys, sys.planets[2]).estimated, true);
  assert.equal(candidateFacts(sys, ['e', null, null, null, 1]).earthLike, false);
});

test('entire archive is discoverable, city classification matches actual landing model', () => {
  const { systems } = JSON.parse(readFileSync(new URL('../public/sky/exo.json', import.meta.url)));
  const hosts = systems.map((system, i) => ({ name: system.name, local: [system.dist, 0, 0], system }));
  const origin = [0, 0, 0];
  const earthlike = discoverWorlds({ filter: 'earthlike', hosts, origin });
  assert.ok(earthlike.length > 10);
  assert.ok(earthlike.every((x, i) => i === 0 || earthlike[i - 1].distPc <= x.distPc));
  const cities = discoverWorlds({ filter: 'cities', hosts, origin });
  assert.equal(cities.length, 6);
  const citySet = cityWorlds(systems);
  assert.ok(cities.every(x => worldOf(x.item.system, x.planet, citySet).kind === 'city'));
  const inhabited = discoverWorlds({ filter: 'inhabited', hosts, origin });
  assert.ok(inhabited.length > cities.length);
  console.log('Catalogue matches:', { earthlike: earthlike.length, inhabited: inhabited.length, cities: cities.length });
});

test('generated worlds use the flight seed and do not replace known stars', () => {
  const nearby = Array.from({ length: 64 }, (_, i) => ({ key: 'hip' + i, index: i, T: 5000, absMag: 5, local: [i + 1, 0, 0] }));
  const hosts = [{ name: 'Test', index: 1, local: [2,0,0], system: sys }];
  const a = discoverWorlds({ filter: 'inhabited', hosts, nearby, origin: [0,0,0] });
  assert.ok(a.some(x => x.star));
  for (const x of a.filter(x => x.star)) {
    assert.notEqual(x.star.index, 1);
    const regenerated = inventSystem({ ...x.star, name: x.item.name });
    assert.deepEqual(regenerated.planets.find(p => p[0] === x.planet[0]), x.planet);
    assert.ok(x.description.includes('fictional planet'));
  }
  assert.deepEqual(a, discoverWorlds({ filter: 'inhabited', hosts, nearby, origin: [0,0,0] }));
});
