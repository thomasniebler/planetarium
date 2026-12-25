// What houses look like and what lies between them (src/earth/facade.js, yards.js, town.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { sortOf, findCores, SHED, OLD, HOME, HALL, CHURCH } from '../src/earth/facade.js';
import { layYards, yardAt, moreYards, NONE } from '../src/earth/yards.js';
import { createTown } from '../src/earth/town.js';
import { wallTextures } from '../src/surface/walltex.js';

const house = (o) => ({ x: 3000, z: 3000, l: 14, w: 10, h: 9, a: 0.3, kind: 0, ...o });
test('the sort of a house follows from its size, its height and the old centre', () => {
  assert.equal(sortOf(house({})), HOME); assert.equal(sortOf(house({ core: true })), OLD); assert.equal(sortOf(house({ l: 6, w: 4, h: 3 })), SHED);
  assert.equal(sortOf(house({ l: 60, w: 40, h: 8, kind: 1 })), HALL); assert.equal(sortOf(house({ kind: 2 })), CHURCH);
  const dense = [], loose = []; for (let i = 0; i < 100; i++) { dense.push(house({ x: 16 * (i % 10), z: 16 * Math.floor(i / 10) })); loose.push(house({ x: 30 * (i % 10), z: 30 * Math.floor(i / 10) })); }
  findCores(dense); findCores(loose); assert.ok(dense[55].core); assert.ok(loose.every((b) => !b.core));
});

test('gardens round houses, paving in the old centre, nothing in the fields; later squares are added', () => {
  const map = () => ({ x0: -8000, z0: -8000, cell: 10, nx: 1600, a: new Uint8Array(1600 * 1600) }), wide = { x0: -34000, z0: -27000, cell: 20, nx: 1550, a: new Uint8Array(1550 * 1700) };
  const place = { near: { half: 8000 }, built: map(), wide: { built: wide }, tiles: new Map(), houses: [house({ core: false }), house({ x: 0, z: -420, core: true }), house({ x: 5000, z: 0, l: 5, w: 4, h: 3 })] };
  assert.equal(yardAt(place, 3014, 3000), 'garden'); assert.equal(yardAt(place, 10, -440), 'paved'); assert.equal(yardAt(place, 5000, 4), null); assert.equal(yardAt(place, 3200, 3000), null);
  assert.equal(yardAt(place, -20000, 0), null); place.tiles.set('-5,0', [house({ x: -20000, z: 0 })]); moreYards(place); assert.equal(yardAt(place, -20000, 0), 'garden'); assert.equal(yardAt(place, -90000, 0), null);
  const m = map(); m.a.fill(NONE); layYards(m, [house({ x: 7999, z: -7999 })]); assert.ok(m.a.some((v) => v === 0), 'at the edge of the map');
});

test('roofs, chimneys and dormers stay on their houses when the ground gets a new frame', () => {
  const list = []; for (let i = 0; i < 60; i++) list.push(house({ x: 100 + 25 * (i % 8), z: -300 - 25 * Math.floor(i / 8), l: 16 + (i % 5), w: 11, h: 13 }));
  const at = { ox: 0, oz: 0, water: null, place: { houses: list, tiles: new Map() } }, town = createTown({ at, H: () => 50, low: false, walls: wallTextures(null, 'town'), x: 150, z: -350 });
  const box = () => new THREE.Box3().setFromObject(town.group), a = box(); assert.ok(town.list.some((o) => o.hip) && town.list.some((o) => !o.hip)); assert.equal(town.group.children.length, 2, 'the houses, and what sits on their roofs');
  assert.ok(a.max.y < 50 + 13 + 1.5 && a.max.y > 63, `chimneys end at ${a.max.y}`); assert.ok(a.min.y > 49);
  town.carry(new THREE.Matrix4().makeTranslation(0, 7, 0), new THREE.Quaternion(), [[1, 0, 0, 0], [0, 1, 0, 7], [0, 0, 1, 0]]); const b = box(); assert.ok(Math.abs(b.max.y - a.max.y - 7) < 1e-3 && Math.abs(b.min.y - a.min.y - 7) < 1e-3);
  town.dispose();
});
