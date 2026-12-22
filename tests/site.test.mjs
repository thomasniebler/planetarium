// The ground at a landing site follows the planet's map (src/solar/site.js, src/surface/terrain.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteAxes, siteLatLon, readSite, applySite } from '../src/solar/site.js';
import { readGrid } from '../src/solar/globemap.js';
import { createField } from '../src/surface/field.js';
import { createFrame } from '../src/surface/frame.js';
import { heightField, landingPad } from '../src/surface/terrain.js';

const rad = Math.PI / 180;
const upAt = (lat, lon) => [-Math.cos(lon * rad) * Math.cos(lat * rad), Math.sin(lat * rad), Math.sin(lon * rad) * Math.cos(lat * rad)];
const eastAt = (lon) => [Math.sin(lon * rad), 0, Math.cos(lon * rad)];
const base = (kind, more) => ({ kind, bodySeed: 3, radiusKm: 6371, g: 9.8, tempK: 288, pressureBar: 1, life: {}, colors: { ground: [0.2, 0.4, 0.1], ground2: [0.4, 0.4, 0.3], sky: [0.3, 0.5, 0.9], haze: [0.7, 0.8, 0.9] }, ...more });
// a stand-in for the GPU: f(east, north) in -1..1 of the square gives { rgb, relief, ground }
const fake = (f) => ({ patch: (def, at, half, n) => {
  const out = { n, half, rgb: new Float32Array(3 * n * n), relief: new Float32Array(n * n), ground: new Float32Array(4 * n * n) };
  for (let i = 0; i < n * n; i++) {
    const s = f((((i % n) + 0.5) / n) * 2 - 1, ((Math.floor(i / n) + 0.5) / n) * 2 - 1);
    out.rgb.set(s.rgb, 3 * i); out.relief[i] = s.relief; out.ground.set(s.ground, 4 * i);
  }
  return out;
} });
const at = siteAxes((v) => v, upAt(20, 50), eastAt(50));
const site = (f, spec = base('terran'), tex = 'earth') => applySite(spec, readSite(fake(f), { tex, radiusKm: spec.radiusKm }, at));
const green = { rgb: [0.2, 0.4, 0.1], relief: 0.05, ground: [0, 0, 0, 0] }, water = { rgb: [0, 0.1, 0.3], relief: -0.01, ground: [1, 0, 0, 0] };

test('site axes: latitude, longitude, and a right-handed east/north frame, also on a turned and flattened globe', () => {
  const ll = siteLatLon(at.c);
  assert.ok(Math.abs(ll.lat - 20) < 1e-9 && Math.abs(ll.lon - 50) < 1e-9);
  assert.ok(at.n[1] > 0.9, 'north points to the pole');
  // east is where the map's longitude grows
  assert.ok(siteLatLon(at.c.map((x, k) => x + 0.01 * at.e[k])).lon > 50);
  // the globe spun by 90 degrees: another longitude, the same latitude; flattened: still perpendicular
  assert.ok(Math.abs(siteLatLon(siteAxes(([x, y, z]) => [-z, y, x], upAt(20, 50), eastAt(50)).c).lat - 20) < 1e-9);
  const flat = siteAxes(([x, y, z]) => [x, y / 0.9, z], upAt(40, 10), [0.6, 0.2, 0.7]);
  for (const [a, b] of [['c', 'e'], ['c', 'n'], ['e', 'n']]) assert.ok(Math.abs(flat[a].reduce((s, x, k) => s + x * flat[b][k], 0)) < 1e-12);
});

test('the kind of ground follows the map; the air stays the planet\'s', () => {
  assert.equal(site(() => green).kind, 'terran');
  assert.equal(site(() => water).kind, 'ocean');
  const cap = site(() => ({ rgb: [0.93, 0.95, 0.98], relief: 0.1, ground: [0, 1, 0, 0] }));
  assert.equal(cap.kind, 'ice'); assert.equal(cap.airKind, 'terran'); assert.ok(cap.tempK < 273);
  assert.equal(site(() => ({ ...green, ground: [0, 0, 1, 0] })).kind, 'desert');
  const mars = site(() => ({ rgb: [0.4, 0.2, 0.1], relief: 0.5, ground: [0, 0, 1, 0] }), base('desert', { tempK: 210 }), 'mars');
  assert.equal(mars.kind, 'desert'); assert.ok(Math.abs(mars.colors.ground[0] - 0.4) < 1e-6);
  const gas = site(() => ({ rgb: [0.9, 0.8, 0.7], relief: 0.5, ground: [0, 0, 0, 0] }), base('gas'), 'jupiter');
  assert.equal(gas.kind, 'gas'); assert.ok(Math.abs(gas.colors.ground[1] - 0.8) < 1e-6);
  // nothing to go by: clouds hide the ground, and generic ground stays as it was
  assert.equal(readSite(fake(() => green), { tex: 'venus', radiusKm: 6052 }, at), null);
  const spec = base('terran'); assert.equal(applySite(spec, null), spec);
});

test('large shapes: a sea in the west lies in the west, hills in the north rise in the north, the ship stays dry', () => {
  const R = 6371000, u0 = upAt(0, 0), axes = [[R, 0, 0], [0, R, 0], [0, 0, R]];
  // the whole planet from a map that is a function of longitude and latitude (degrees)
  const world = (f, kind = 'terran') => {
    const bake = { patch: (def, at, half, n) => {
      const out = { n, half, rgb: new Float32Array(3 * n * n), relief: new Float32Array(n * n), ground: new Float32Array(4 * n * n) };
      for (let i = 0; i < n * n; i++) {
        const x = (((i % n) + 0.5) / n * 2 - 1) * half, y = ((Math.floor(i / n) + 0.5) / n * 2 - 1) * half, v = at.c.map((c, k) => c + x * at.e[k] + y * at.n[k]), l = Math.hypot(...v);
        const { lat, lon } = siteLatLon(v.map((q) => q / l)), m = f(((lon + 180) % 360) - 180, lat);
        out.relief[i] = m.relief; out.ground.set(m.ground, 4 * i);
      }
      return out;
    } };
    const field = createField({ kind, living: true, seed: 3, R });
    for (const key of ['0', '1', '2', '3', '4', '5']) field.add(key, readGrid(bake, { tex: 'earth', radiusKm: 6371 }, key, true, 70));
    field.setPads([landingPad(field, u0)]);
    return heightField({ kind, ground: { field, frame: createFrame(axes, u0, eastAt(0)) } });
  };
  const far = 900000;
  for (const [kind, ground] of [['terran', [0, 0, 0, 0]], ['desert', [0, 0, 1, 0]]]) {
    const hf = world((lon) => (lon < -2 ? { relief: -0.02, ground: [1, 0, 0, 0] } : { relief: 0.02 + 0.001 * Math.max(0, lon), ground }));
    assert.equal(hf.water, 0);
    assert.ok(hf.raw(-far, 0) < 0 && hf.raw(far, 0) > 0, kind);
    assert.ok(hf.h0 > 1, 'dry feet');
  }
  const north = world((lon, lat) => ({ relief: 0.05 + 0.003 * Math.max(-15, Math.min(15, lat)), ground: [0, 0, 0, 0] }));
  assert.ok(north.raw(0, -far) > north.raw(0, far) + 200, '-z is north');
});
