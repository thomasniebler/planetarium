import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { mannerOf, mannerWords, roofOn, createRoofs, ROOFS } from '../src/surface/city-manner.js';
import { createCity, partsOf } from '../src/surface/city.js';
import { createField } from '../src/surface/field.js';
import { createFrame } from '../src/surface/frame.js';
import { placeUnder } from '../src/surface/travel.js';
import { atmosphereUniforms } from '../src/surface/atmosphere.js';
import { rng } from '../src/surface/noise.js';
import { cityWorlds, worldOf, planetName } from '../src/galaxy/exoworlds.js';
import { systemLayout } from '../src/galaxy/exoplanets.js';
import { SPECS } from '../src/surface/test-specs.js';

test('light worlds build high, heavy ones low, hot ones pale with domes, and a world always the same way', () => {
  let last = 9; for (const g of [3, 6, 8, 9.81, 12, 15]) { const m = mannerOf({ seed: 5, g, tempK: 285 }); assert.ok(m.tall <= last && m.tall > 0.5 && m.tall < 2); last = m.tall; assert.ok(ROOFS.includes(m.roof)); assert.equal(m.roof === 'spire', g < 9); }
  assert.equal(mannerOf({ seed: 5, g: 9.81, tempK: 288 }).tall, 1); const hot = mannerOf({ seed: 5, g: 12, tempK: 350 }); assert.deepEqual([hot.taste, hot.roof], ['chalk', 'dome']); assert.deepEqual(mannerOf({ seed: 77, g: 11 }), mannerOf({ seed: 77, g: 11 }));
  const seen = new Set(); for (let s = 0; s < 60; s++) { const m = mannerOf({ seed: s * 7919, g: 11, tempK: 285 }); seen.add(`${m.taste} ${m.roof}`); } assert.ok(seen.size > 9, `${seen.size} manners`);
});

test('a roof sits on the highest part of a house, within it, and nothing sticks through', () => {
  for (const use of ['commercial', 'residential', 'civic', 'industrial']) for (const roof of ROOFS) for (let k = 0; k < 40; k++) {
    const b = { lx: 37 * k, lz: 11 * k, w: 18 + k % 17, d: 20 + k % 13, h: 3.4 * (3 + k), use }, parts = partsOf(b.w, b.d, b.h, false, rng(k + 1), use), n = parts.length, r = roofOn(b, parts, roof);
    if (!r) { assert.equal(parts.length, n); continue; } assert.notEqual(use, 'industrial'); assert.ok(parts.length && parts.every((p) => p[2] < r.y && p[3] <= r.y + 1e-6)); assert.ok(r.h > 1 && r.h < 65);
    assert.ok(Math.abs(r.at[0]) + r.w / 2 < b.w / 2 + 0.6 && Math.abs(r.at[1]) + r.d / 2 < b.d / 2 + 0.6, `${use} ${roof}`);
  }
  assert.equal(roofOn({ lx: 0, lz: 0, w: 20, d: 20, h: 20, use: 'civic', wall: true }, [[0, 0, 0, 20, 20, 20, 1]], 'dome'), null);
  for (const roof of ROOFS) for (const low of [true, false]) { const R = createRoofs({ manner: { ...mannerOf({ seed: 1, g: 9.81 }), roof }, low, shadows: false, day: { value: 1 }, max: 2 }); R.mesh.geometry.computeBoundingBox(); const b = R.mesh.geometry.boundingBox; assert.ok(b.min.y > -0.1 && b.max.y < 1.3 && b.max.x < 0.6 && b.min.x > -0.6, roof); assert.ok(R.mesh.geometry.attributes.position.count / 3 < 900, 'light enough for thousands'); R.begin(); const m = new THREE.Matrix4(); assert.deepEqual([R.put(m, 0), R.put(m, 0.99), R.put(m, 0.5)], [0, 1, -1]); R.done(); R.dispose(); }
});

test('in the city: the same roofs after a change of frame, and a house that falls takes its roof along', () => {
  const R = 7e6, globe = [[R, 0, 0], [0, R, 0], [0, 0, R]], u = [0.94, 0.28, 0.19].map((v, _, a) => v / Math.hypot(...a)), spec = structuredClone(SPECS.city), hf = { field: createField({ kind: 'city', seed: spec.seed, R }), H: (x, z) => hf.field.height(placeUnder(hf.frame, x, z), 0) + hf.frame.sag(x, z), frame: createFrame(globe, u) };
  const city = createCity({ spec, hf, low: true, atmoU: atmosphereUniforms(), shadows: false }); city.update(0, 0, true); const roofed = city.list.filter((b) => b.roofAt >= 0); assert.ok(roofed.length > 50, `${roofed.length}`); assert.ok(roofed.every((b) => Math.abs(b.roof.y - b.h) < 4)); const was = new Map(roofed.map((b) => [b.id, { ...b.roof }]));
  hf.frame = createFrame(globe, [u[0], u[1] + 3e-5, u[2]]); city.carry(0, 0); for (const b of city.list) if (was.has(b.id)) assert.deepEqual({ ...b.roof }, was.get(b.id));
  const mesh = city.group.children.find((o) => o.geometry?.attributes.iRoof), b = city.list.find((q) => q.roofAt >= 0), m = new THREE.Matrix4(); city.fell(b, 1); mesh.getMatrixAt(b.roofAt, m); assert.ok(Math.abs(m.determinant()) < 1e-9); city.dispose();
});

test('the six city worlds of the catalogue build in six ways, wherever on them one lands', () => {
  const D = JSON.parse(readFileSync(new URL('../public/sky/exo.json', import.meta.url))), cities = cityWorlds(D.systems), T = D.methods.indexOf('Transit'), seen = new Map();
  for (const sys of D.systems) { sys.transit = sys.planets.some((p) => p[8] === T); for (const o of systemLayout({ system: sys, local: [1, 0, 0] }).orbits) { if (!cities.has(planetName(sys, o.p))) continue;
    const w = worldOf(sys, o.p, cities), seed = Math.round(((o.phase * 1000) % 97) * 1000), at = (k) => mannerOf({ seed: seed + k, species: { seed }, g: w.g, tempK: w.tempK }); assert.deepEqual(at(3), at(-41)); seen.set(w.name, at(0)); } }
  assert.equal(seen.size, 6); assert.equal(new Set([...seen.values()].map((m) => m.taste)).size, 6); assert.deepEqual(new Set([...seen.values()].map((m) => m.roof)), new Set(ROOFS));
  assert.match(mannerWords(seen.get('TRAPPIST-1 e')), /^Porcelain style: slender .* pointed roofs$/); assert.match(mannerWords(seen.get('Kepler-442 b')), /low, since/);
  assert.equal(seen.get('TRAPPIST-1 e').roof, 'spire'); assert.ok(seen.get('TRAPPIST-1 e').tall > 1.2 && seen.get('Kepler-442 b').tall < 0.75);
});
