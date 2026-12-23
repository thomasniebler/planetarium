// The real Earth: maps for the globe, and the measured ground round Würzburg (src/earth)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { natural } from '../src/surface/terrain.js';
import { COVER, GLOBE_W, GLOBE_H, inflate, unpack, makePlace, offsetFrom, placeAt, placeInReach, placeNear, placeStart, pointAt } from '../src/earth/data.js';
import { createTown } from '../src/earth/town.js';
import { heightField } from '../src/surface/terrain.js';
import { applySite, readSite, siteAxes, siteLatLon } from '../src/solar/site.js';
import { siteOnEarth } from '../src/solar/landing.js';
import { earthAxes } from '../src/solar/eclipse.js';

const file = (f) => readFileSync(new URL(`../public/earth/${f}`, import.meta.url));
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a}, expected ${b} ± ${tol}`);
const layer = async (f, n) => unpack(await inflate(file(`wuerzburg/${f}.bin`)), n, 1)[0];
const info = JSON.parse(file('wuerzburg/place.json'));
const place = makePlace(info, { near: await layer('height-near', info.near.n), far: await layer('height-far', info.far.n), cover: await layer('cover', info.coverN), buildings: await inflate(file('wuerzburg/buildings.bin')) });
const metres = (at, lat, lon) => { const o = offsetFrom(place, lat, lon); return at.height(o.x - at.ox, o.z - at.oz); };
const spec = (at) => ({ kind: 'terran', seed: 3, radiusKm: 6371, place: at });

test('the globe: known heights, seas and coasts are where they belong', async () => {
  const [h, land] = unpack(await inflate(file('height.bin')), GLOBE_W, 2);
  assert.equal(h.length, GLOBE_W * GLOBE_H);
  const at = (lat, lon) => { const i = Math.floor((90 - lat) / 180 * GLOBE_H) * GLOBE_W + Math.floor((lon + 180) / 360 * GLOBE_W); return { m: h[i] - 12000, land: land[i] / 255 }; };
  for (const [name, lat, lon, m, tol] of [['Tibet', 33, 88, 5000, 400], ['Würzburg', 49.79, 9.93, 260, 120], ['Mariana Trench', 11.35, 142.2, -10000, 2500], ['Siberia', 68, 100, 600, 400], ['Antarctica', -80, 50, 3500, 700]]) {
    const p = at(lat, lon); near(p.m, m, tol, name); assert.equal(p.land, m > 0 ? 1 : 0, name);
  }
  assert.equal(at(65, -30).land, 0); assert.equal(at(70, -170).land, 0);   // no stripes from rings across the date line
});

test('differences pack and unpack, also downwards and across bytes', () => {
  const a = [5, 700, 3, 3, 60000, 0], width = 3, d = a.map((v, i) => v - (i % width ? a[i - 1] : 0)).map((x) => (x < 0 ? -2 * x - 1 : 2 * x));
  // (60000 as a first difference would not fit: the packing script checks that)
  a[4] = 30000; d[4] = 2 * (30000 - 3); d[5] = 2 * 30000 - 1;
  assert.deepEqual([...unpack(Uint8Array.from([...d.map((x) => x & 255), ...d.map((x) => x >> 8)]), width, 1)[0]], a);
});

test('places: metres to degrees and back, and which landing is on measured ground', () => {
  const p = pointAt(place, -400, -1850), o = offsetFrom(place, p.lat, p.lon);
  near(o.x, -400, 0.01, 'east'); near(o.z, -1850, 0.01, 'south'); near(p.lat, 49.8066, 0.0002, 'latitude');
  assert.equal(placeNear(p.lat, p.lon).dir, 'wuerzburg');
  assert.equal(placeNear(48.137, 11.575), null);
  assert.equal(placeNear(49.98, 10), null);
  assert.equal(placeInReach(49.98, 10).dir, 'wuerzburg', 'a ship 20 km away steers to the town');
  assert.equal(placeInReach(48.137, 11.575), null, 'Munich is too far');
  const s = placeStart(place); assert.equal(placeNear(s.lat, s.lon).dir, 'wuerzburg');
});

test('Würzburg: river, fortress hill and woods', () => {
  const at = placeAt(place, 0, 0), river = offsetFrom(place, 49.7930, 9.9262);   // the Old Main Bridge
  let low = Infinity, wet = 0;
  for (let x = -120; x <= 120; x += 10) { low = Math.min(low, at.height(river.x + x, river.z)); wet += at.cover(river.x + x, river.z) === COVER.water; }
  assert.ok(low < place.water && wet >= 3, 'the Main flows under the bridge');
  near(metres(at, 49.7897, 9.9213) - place.water, 95, 25, 'Marienberg above the river');
  assert.equal(at.cover(...Object.values(offsetFrom(place, 49.765, 9.885))), COVER.trees, 'Guttenberg forest');
  // the fine and the coarse map meet without a step
  for (const z of [-3000, 0, 4000]) for (let x = 6700; x < 7900; x += 10) assert.ok(Math.abs(at.height(x + 10, z) - at.height(x, z)) < 9, `step at ${x}`);
});

test('the landing site: a view over the town, open ground, and a river that is not flooding it', () => {
  const s = info.start, at = placeAt(place, s.x, -s.y), hf = heightField(spec(at));
  assert.equal(hf.water, place.water); assert.ok(hf.H(0, 0) > hf.water + 80);
  assert.ok(!place.houses.some((b) => Math.hypot(b.x - s.x, b.z + s.y) < 40));
  const { town } = { town: createTown({ at, H: hf.H, low: false }) };
  const drowned = town.list.filter((o) => o.eaves < hf.water).length;
  assert.ok(town.list.length > 30000 && drowned === 0, `${drowned} of ${town.list.length} under water`);
  // walls: nobody walks through, a ray stops at them, and the rover finds them
  const o = town.list.find((b) => b.l > 20 && b.w > 10 && b.kind === 0), v = { x: o.x + 1, y: o.y + 1, z: o.z + 1 };
  town.collide(v);
  const a = (v.x - o.x) * o.c + (v.z - o.z) * o.s, b = -(v.x - o.x) * o.s + (v.z - o.z) * o.c;
  assert.ok(Math.abs(a) > o.l / 2 || Math.abs(b) > o.w / 2);
  const t = town.raycast({ x: o.x - 0.01, y: o.top + 50, z: o.z + 0.01 }, { x: 0.0001, y: -1, z: 0.0001 }, 200);
  assert.ok(t > 49 && t < 50 + o.rise, `ray: ${t}`);
  assert.ok(town.solids(o.x, o.z, 5).length > 0);
  town.dispose();
});

test('the globe at a date: Würzburg lies under the point that the sky says', () => {
  // the Earth turned as in system.js: 0° N 0° E of the map comes to where siteOnEarth puts it
  const ms = Date.UTC(2026, 11, 22, 12), n = earthAxes(ms)[2], pole = [n[0], n[2], -n[1]];
  const zero = siteOnEarth(ms, 0, 0), y = pole, x = zero, z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], back = (v) => [dot(v, x), dot(v, y), dot(v, z)];
  const ll = siteLatLon(back(siteOnEarth(ms, 49.79, 9.93)));
  near(ll.lat, 49.79, 0.01, 'latitude'); near(ll.lon - 180, 9.93, 0.01, 'longitude');
});

test('landing on the real map elsewhere: true heights, snow line by latitude', () => {
  const rad = Math.PI / 180, base = { kind: 'terran', bodySeed: 3, radiusKm: 6371, g: 9.8, tempK: 288, pressureBar: 1, life: {}, colors: { ground: [0.25, 0.45, 0.18], ground2: [0.45, 0.4, 0.3], sky: [0.3, 0.5, 0.9], haze: [0.7, 0.8, 0.9] } };
  const at = (lat, lon) => siteAxes((v) => v, [-Math.cos(lon * rad) * Math.cos(lat * rad), Math.sin(lat * rad), Math.sin(lon * rad) * Math.cos(lat * rad)], [Math.sin(lon * rad), 0, Math.cos(lon * rad)]);
  const flat = (m, rgb = [0.2, 0.25, 0.1], ground = [0, 0, 0, 0]) => ({ patch: (d, a, half, n) => ({ n, half, real: true, rgb: Float32Array.from({ length: 3 * n * n }, (_, i) => rgb[i % 3]), relief: new Float32Array(n * n).fill(m / 20000), ground: Float32Array.from({ length: 4 * n * n }, (_, i) => ground[i % 4]) }) });
  const land = (lat, lon, ...f) => applySite(base, readSite(flat(...f), { tex: 'earth', radiusKm: 6371 }, at(lat, lon + 180)));
  const alps = land(46, 8, 1800);
  assert.equal(alps.kind, 'terran'); near(alps.site.map.height[0], 1800, 1, 'height'); near(alps.site.snowM, 2800, 300, 'snow line above the sea');
  assert.equal(land(46, 8, 4000).site.what, 'snow');
  assert.equal(land(28, 87, 4500).kind, 'terran');
  assert.equal(land(68, 100, 600, [0.9, 0.9, 0.9], [0, 1, 0, 0]).site.what, 'snow');
  assert.equal(land(-80, 50, 3500, [0.9, 0.9, 0.9], [0, 1, 0, 0]).site.what, 'ice cap');
});

test('the tone of real plants is for green ground only, not for ice that is greenish by a hair', () => {
  const ice = natural([0.951, 0.958, 0.955]);
  assert.ok(Math.min(...ice) > 0.9, String(ice));
  assert.ok(natural([0.28, 0.4, 0.2])[1] < 0.3);
});
