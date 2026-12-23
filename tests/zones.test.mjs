import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { coverIndex, unpack } from '../src/earth/data.js';
import { COVER_KINDS, HUES, ZONES, zoneOf } from '../src/surface/zones.js';
import { DETAIL, detailOf, terrainMaterial, zoneTo } from '../src/surface/terrain.js';

const [cover] = unpack(new Uint8Array(inflateSync(readFileSync(new URL('../public/earth/cover.bin', import.meta.url)))), 1024, 1);
const at = (lat, lon) => COVER_KINDS[coverIndex(cover, lat, lon)] || null;

test('the land-cover map has the right things in the right places', () => {
  assert.equal(cover.length, 1024 * 512);
  for (const [lat, lon, kind] of [[-4, -62, 'trees'], [0, 22, 'trees'], [64, 27, 'trees'], [23, 10, 'bare'], [53, -8, 'grass'], [49, 68, 'grass'], [70, 100, 'moss'], [-80, 0, null], [30, -40, null]]) assert.equal(at(lat, lon), kind, `${lat}, ${lon}`);
  assert.equal(at(65, 180), at(65, -180));                 // the seam, and both poles, are on the map
  for (const lat of [90, -90]) assert.ok(coverIndex(cover, lat, 0) !== undefined);
});

test('zones of the Earth follow what grows there and its colour', () => {
  const GREEN = [0.12, 0.17, 0.06], STRAW = [0.41, 0.33, 0.22], SAND = [0.79, 0.66, 0.48], z = (lat, lon, colour, kind = 'terran') => zoneOf({ kind, lat, lon, cover: at(lat, lon), colour, real: true });
  assert.equal(z(-4, -62, GREEN), 'jungle'); assert.equal(z(-2.5, 35, STRAW), 'savanna'); assert.equal(z(49, 68, STRAW), 'steppe');
  assert.equal(z(64, 27, GREEN), 'taiga'); assert.equal(z(70, 100, GREEN), 'tundra'); assert.equal(z(53, -8, GREEN), null);
  assert.equal(z(23, 10, SAND, 'desert'), 'erg'); assert.equal(z(-23, -69, STRAW, 'desert'), null);
  assert.equal(z(23, 10, SAND, 'ice'), null);
});

test('zones of made-up worlds move towards the equator when it is cold', () => {
  const z = (lat, tempK, colour = [0.2, 0.4, 0.1]) => zoneOf({ kind: 'terran', lat, tempK, colour });
  assert.deepEqual([5, 40, -60, 75].map((l) => z(l, 288)), ['jungle', null, 'taiga', 'tundra']);
  assert.equal(z(45, 270), 'taiga'); assert.equal(z(60, 310), null); assert.equal(z(20, 288, [0.5, 0.4, 0.2]), 'savanna');
  assert.equal(zoneOf({ kind: 'terran', lat: 5, colour: null }), 'jungle');
});

const env = () => { const u = {}; return { u, tex: { use: (n) => (u[n] ??= { value: n }) }, relief: { value: 1 }, cloudU: {} }; };
const spec = (zone, kind = 'terran') => ({ kind, tempK: 288, pressureBar: 1, colors: { ground: [0.3, 0.4, 0.2], ground2: [0.4, 0.4, 0.3] }, site: { zone } });

test('each zone names scans whose hue is known, and one program serves them all', () => {
  const keys = new Set();
  for (const [name, z] of Object.entries(ZONES)) {
    const kind = name === 'erg' ? 'desert' : 'terran', d = detailOf(spec(name, kind)); assert.ok(HUES[d.a] && HUES[d.b], name);
    const m = terrainMaterial(spec(name, kind), false, env()); if (kind === 'terran') keys.add(m.customProgramCacheKey()); assert.equal(m.userData.u.tGA.value, d.a); m.dispose();
    assert.ok(z.ground);
  }
  assert.equal(keys.size, 1); assert.equal(detailOf(spec(undefined)).a, DETAIL.terran.a);
});

test('from one zone into another: the pictures change while they do not show', () => {
  const e = env(), a = spec(null), b = spec('steppe'), m = terrainMaterial(a, false, e), u = m.userData.u, w = u.uGW.value.x;
  zoneTo(u, e, a, b, 0.49); assert.equal(u.tGA.value, 'turf'); assert.ok(u.uGW.value.x < 0.03 && u.uGHue.value < 0.02);
  zoneTo(u, e, a, b, 0.51); assert.equal(u.tGA.value, 'straw'); assert.ok(u.uGW.value.x < 0.03);
  zoneTo(u, e, a, b, 1); assert.ok(Math.abs(u.uGW.value.x - ZONES.steppe.ground.w[0]) < 1e-9); assert.deepEqual(u.uTuft.value.toArray(), ZONES.steppe.grass);
  zoneTo(u, e, b, a, 1); assert.equal(u.tGA.value, 'turf'); assert.equal(u.uGW.value.x, w); assert.deepEqual(u.uTuft.value.toArray(), [1, 1]);
  m.dispose();
});

test('every number a ground hands to its shader is a number', () => {
  const kinds = Object.keys(DETAIL).filter((k) => k !== 'hazy').map((k) => spec(null, k)), zones = Object.keys(ZONES).map((z) => spec(z, z === 'erg' ? 'desert' : 'terran'));
  const check = (u, what) => { for (const [k, { value: v }] of Object.entries(u)) { const list = typeof v === 'number' ? [v] : v?.isVector2 || v?.isVector3 || v?.isVector4 || v?.isColor ? v.toArray() : []; for (const x of list) assert.ok(typeof x === 'number' && Number.isFinite(x), `${what}: ${k} is ${x}`); } };
  for (const s of [...kinds, ...zones]) {
    const e = env(), m = terrainMaterial(s, false, e), u = m.userData.u; check(u, `${s.kind} ${s.site.zone}`);
    if (['terran', 'desert'].includes(s.kind)) for (const k of [0, 0.3, 0.5, 1]) { zoneTo(u, e, s, spec(null, s.kind), k); check(u, `${s.site.zone} at ${k}`); }
    m.dispose();
  }
  assert.equal(detailOf(spec('erg', 'desert')).maskK, 0); assert.equal(detailOf(spec(null, 'desert')).maskK, 1);
});
