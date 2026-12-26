// How the land round Würzburg is used (src/earth/land.js): parcels, single trees, and rows of vines
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COVER, inflate, unpack, offsetFrom, makePlace, placeAt } from '../src/earth/data.js';
import { createLand, kindOf, turnOf, unrun, LAND, PLANT } from '../src/earth/land.js';
import { yardAt } from '../src/earth/yards.js';
import { cropOf, CROP, shapes } from '../src/earth/crops.js';

const raw = (f) => inflate(readFileSync(new URL(`../public/earth/wuerzburg/${f}`, import.meta.url)));
const info = JSON.parse(readFileSync(new URL('../public/earth/wuerzburg/place.json', import.meta.url)));
const files = { near: await raw('land.bin'), wide: await raw('wide/land.bin'), plants: unpack(await raw('plants.bin'), info.land.plants, 3) }, land = createLand(info, files);
const spot = (lat, lon) => { const o = offsetFrom(info, lat, lon); return [o.x, o.z]; };

test('runs of equal cells', () => {
  assert.deepEqual([...unrun(Uint8Array.from([2, 1, 3, 0, 0, 0, 7, 0, 1, 0, 0, 1]), 6)], [7, 7, 0, 257, 257, 257]);
  assert.throws(() => unrun(Uint8Array.from([2, 0, 7, 0]), 3));
});

test('known places: vineyards, woods, and nothing beyond the map', () => {
  assert.equal(kindOf(land.at(-400, -1850)), LAND.vines, 'the Stein above the town');
  assert.equal(kindOf(land.at(...spot(49.765, 9.885))), LAND.wood, 'Guttenberg forest');
  assert.equal(land.at(0, 9000), 0); assert.equal(land.at(-40000, 0), 0);
  let vines = 0; for (let x = -33900; x < -8000; x += 50) for (let z = -26900; z < 7000; z += 50) vines += kindOf(land.at(x, z)) === LAND.vines; assert.ok(vines * 0.25 > 200, `${vines * 0.25} ha of vines in the country around`);
});

test('the rows of the Stein run down the slope and keep their distance, from one square to the next', () => {
  const t = turnOf(land.at(-400, -1850)); assert.ok(Math.abs(Math.sin(t)) > 0.7, `towards the south, not along the hill: ${t}`);
  const all = [], halves = []; const box = [-460, -1900, -340, -1780];
  land.rows(LAND.vines, ...box, 2, 4, (x, z) => all.push(`${x.toFixed(3)},${z.toFixed(3)}`));
  for (const [a, b] of [[-460, -400], [-400, -340]]) land.rows(LAND.vines, a, box[1], b, box[3], 2, 4, (x, z) => halves.push(`${x.toFixed(3)},${z.toFixed(3)}`));
  assert.ok(all.length > 1000); assert.equal(new Set(all).size, all.length); assert.deepEqual(halves.sort(), all.sort());
});

test('trees and hedges stand where they are mapped', () => {
  const l = land.plants(-300, -300, 300, 300); assert.ok(l.length > 150); for (const p of l) assert.ok(Math.abs(p.x) <= 300 && Math.abs(p.z) <= 300 && p.high < 50);
  assert.ok(land.plants(-2000, -3600, -1800, -3400).filter((p) => p.kind === PLANT.hedge).length > 200, 'allotments between hedges');
});

test('the map of the land goes into the cover, but the river stays', () => {
  const n = info.coverN, cover = new Uint16Array(n * n).fill(COVER.town), k = (x, z) => Math.floor((z + 8000) / 10) * n + Math.floor((x + 8000) / 10); cover[k(-400, -1850)] = COVER.water;
  const place = makePlace({ ...info, wide: null }, { near: new Uint16Array(info.near.n ** 2), far: new Uint16Array(info.far.n ** 2), cover, land: files }), at = placeAt(place, 0, 0);
  assert.equal(at.cover(-400, -1850), COVER.water); assert.equal(at.cover(-430, -1800), COVER.vines); assert.equal(yardAt(place, -430, -1800), null, 'green, but nobody\'s garden');
});

test('crops are read off the colours of June: gold and light green corn, dark beet, bare earth', () => {
  assert.equal(cropOf(134, 115, 77), CROP.corn, 'ripe barley'); assert.equal(cropOf(55, 70, 45), CROP.corn, 'green wheat'); assert.equal(cropOf(30, 58, 36), CROP.beet); assert.equal(cropOf(170, 140, 105), null);
  for (const l of shapes()) for (const g of l) { g.computeBoundingBox(); const b = g.boundingBox; assert.ok(b.max.y < 1.3 && b.min.y > -0.3 && [...g.attributes.position.array].every(Number.isFinite)); }
});
