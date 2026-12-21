// The made-up worlds of other stars, and the scripting API's event bus
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cityWorlds, worldOf, planetName, radiusFromMass, massFromRadius } from '../src/galaxy/exoworlds.js';
import { createApi } from '../src/api.js';

const { systems } = JSON.parse(readFileSync(new URL('../public/sky/exo.json', import.meta.url)));

test('exoplanet worlds: deterministic, physically consistent, six city worlds in habitable zones', () => {
  const cities = cityWorlds(systems);
  assert.equal(cities.size, 6);
  const counts = {};
  for (const sys of systems) for (const p of sys.planets) {
    const w = worldOf(sys, p, cities);
    counts[w.kind] = (counts[w.kind] ?? 0) + 1;
    assert.deepEqual(worldOf(sys, p, cities), w, 'same planet, same world');
    assert.ok(w.g > 0 && Number.isFinite(w.g), `${w.name}: g`);
    if (w.kind !== 'gas') assert.ok(w.radiusEarth < 1.7, `${w.name}: rocky worlds are small`);
    if (w.kind === 'lava') assert.ok(w.tempK > 1000, `${w.name}: lava is hot`);
    if (w.kind === 'city') assert.ok(w.life.wise > 0 && w.tempK < 400, `${w.name}: a city has sages and is livable`);
  }
  for (const k of ['gas', 'city', 'lava', 'desert', 'terran', 'ocean', 'ice']) assert.ok(counts[k] > 0, `some ${k} worlds`);
  assert.ok(cities.has('TRAPPIST-1 e'));
  // TRAPPIST-1 e itself: about Earth's size and gravity
  const t1 = systems.find((s) => s.name === 'TRAPPIST-1'), e = t1.planets.find((p) => planetName(t1, p) === 'TRAPPIST-1 e');
  const w = worldOf(t1, e, cities);
  assert.ok(w.g > 6 && w.g < 11, `g ${w.g}`);
  // the mass–radius relation goes both ways
  for (const m of [0.5, 1, 5, 50]) assert.ok(Math.abs(massFromRadius(radiusFromMass(m)) / m - 1) < 0.25, `m ${m}`);
});

test('scripting API: events are plain JSON and reach listeners; once() resolves and times out', async () => {
  let thrust = null;
  const { api, emit } = createApi({ where: () => ({ mode: 'free' }), aim: (n) => n === 'Mars', throttle: (v) => { thrust = v; return true; }, resolve: (n) => n, say: () => {} });
  const seen = [];
  const off = api.on('*', (ev) => seen.push(ev.type));
  emit('land', { body: 'Mars' });
  assert.deepEqual(seen, ['land']);
  assert.equal(JSON.parse(JSON.stringify(api.events()[0])).body, 'Mars');
  assert.equal(api.flyTo('Venus'), false);
  assert.equal(api.flyTo('Mars'), true); assert.equal(thrust, 1);
  const landed = api.land('Mars');
  emit('land', { body: 'Venus' }); emit('land', { body: 'Mars' });
  assert.equal((await landed).body, 'Mars');
  await assert.rejects(api.once('takeoff', undefined, 20));
  await assert.rejects(api.land('Pluto'));
  off(); emit('say', { text: 'x' });
  assert.equal(seen.length, 3);
});
