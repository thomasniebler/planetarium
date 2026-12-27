// What the late review of the pull requests 161 to 174 found, so that it stays mended
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { heights, lift, makeWays, BRIDGE } from '../src/earth/ways.js';
import { createBridges } from '../src/earth/bridges.js';
import { createTown } from '../src/earth/town.js';
import { wallTextures } from '../src/surface/walltex.js';
import { createGiants } from '../src/solar/giants.js';

test('a map of a giant that does not come is marked as failed, so that nobody waits for it', async (t) => {
  const { fetch, createImageBitmap } = globalThis, warn = console.warn; t.after(() => { Object.assign(globalThis, { fetch, createImageBitmap }); console.warn = warn; }); console.warn = () => {};
  globalThis.fetch = async (url) => ({ ok: /webp/.test(url), status: 404, blob: async () => ({}) }); globalThis.createImageBitmap = async () => ({ width: 512, height: 256 });
  const G = createGiants({ renderer: { capabilities: { getMaxAnisotropy: () => 1 } } }); await G.preview; const e = G.near('Saturn'); assert.equal(e.failed, false); await e.done; assert.equal(e.failed, true); assert.equal(e.map, null);
});

// two decks side by side that meet at one end: the side between them is open, whichever comes first in the list
const pair = () => { const edge = (id, x, a, b) => ({ id, cls: 5, flags: BRIDGE, width: 8, a, b, p: new Float32Array([x, 0, x, 60]), at: new Float32Array([0, 60]), len: 60 });
  const nodes = Array.from({ length: 4 }, () => ({ out: [] })), edges = [edge(0, 0, 0, 1), edge(1, 9.5, 2, 3)]; for (const e of edges) for (const k of [e.a, e.b]) nodes[k].out.push(e); return makeWays({ nodes, edges }); };
test('the side of a bridge does not depend on the order of the list, and goes along when the ground is counted anew', () => {
  const ways = pair(), H = (x, z) => (z < 3 || z > 57 ? 10 : 1), sides = () => ways.edges.map((e) => e.rows.map((r) => r.side.map((s) => s < 0))); createBridges({ ways, H, water: 0, low: true }).dispose();
  const [a, b] = sides(); assert.ok(a.some((r) => !r[1] || !r[0]), 'the first one is open towards the second'); assert.deepEqual(a.map((r) => [...r].reverse()), b);
  const before = ways.edges[0].rows[3].y; lift(ways, () => 25); assert.equal(ways.edges[0].rows, null); createBridges({ ways, H: (x, z) => H(x, z) + 25, water: 25, low: true }).dispose(); assert.ok(Math.abs(ways.edges[0].rows[3].y - before - 25) < 0.01); assert.ok(heights(ways, ways.edges[0], H, 0)[0] > 30);
});

test('squares of houses that go do not take along the places and normals that the others still use', () => {
  const house = (x, z) => ({ x, z, l: 12, w: 9, h: 9, a: 0, kind: 0 }), list = []; for (let i = 0; i < 40; i++) list.push(house(100 + 30 * (i % 8), -300 - 30 * Math.floor(i / 8)), house(5000 + 30 * (i % 8), -300 - 30 * Math.floor(i / 8)));
  const town = createTown({ at: { ox: 0, oz: 0, water: null, place: { houses: list, tiles: new Map() } }, H: () => 50, low: false, walls: wallTextures(null, 'town'), x: 150, z: -350 });
  const all = () => { const l = []; town.group.traverse((m) => m.isInstancedMesh && l.push(m)); return l; }, before = all(), gone = new Map(); assert.ok(before.length > 3);
  // what three.js does with it: the buffers of every attribute that a geometry still has when it is disposed of are deleted
  for (const m of before) { assert.ok(m.geometry.attributes.position); m.geometry.addEventListener('dispose', () => gone.set(m, new Set(Object.values(m.geometry.attributes)))); }
  for (let i = 0; i < 3000; i++) town.update(12000, -350, 50); const left = all(), lost = [...gone.keys()].filter((m) => !left.includes(m)); assert.ok(lost.length > 0, 'nothing has gone');
  const dead = new Set([...gone.values()].flatMap((s) => [...s])); for (const m of left) for (const k of ['position', 'normal']) assert.ok(m.geometry.attributes[k] && !dead.has(m.geometry.attributes[k]), k);
  town.dispose(); assert.equal(all().filter((m) => !gone.has(m) && before.includes(m)).length, 0);
});
