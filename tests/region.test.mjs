// The country between Würzburg, Karlstadt, Lohr, Marktheidenfeld and Wertheim: measured ground, roads, houses, signs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { addHouses, COVER, inflate, unpack, makePlace, offsetFrom, placeAt, placeNear, placeStart, pointAt } from '../src/earth/data.js';
import { localGround } from '../src/surface/localground.js';
import { BRIDGE, TUNNEL, forCars, heights, lift, makeWays, readWays } from '../src/earth/ways.js';
import { signpost, townAt } from '../src/earth/towns.js';
import { createTown } from '../src/earth/town.js';

const file = (f) => readFileSync(new URL(`../public/earth/wuerzburg/${f}`, import.meta.url));
const info = JSON.parse(file('place.json')), w = info.wide;
const layer = async (f, n, k = 1) => unpack(await inflate(file(f)), n, k);
const place = makePlace(info, { near: (await layer('height-near.bin', info.near.n))[0], far: (await layer('height-far.bin', info.far.n))[0], cover: (await layer('cover.bin', info.coverN))[0], buildings: await inflate(file('buildings.bin')),
  wide: { height: (await layer('wide/height.bin', w.nx))[0], cover: (await layer('wide/cover.bin', w.nx * w.cellM / w.coverM))[0], routes: await layer('wide/routes.bin', w.routes.n, 2) } });
const at = placeAt(place, 0, 0), town = (name) => { const [, x, y] = w.towns.find((t) => t[0] === name); return [x, -y]; };
const GOALS = ['Lohr am Main', 'Marktheidenfeld', 'Wertheim'];
const ways = makeWays(readWays(await inflate(file('ways.bin')), await inflate(file('wide/ways.bin'))));

test('the towns are where the real ones are, on measured ground beside the river', () => {
  for (const [name, lat, lon] of [['Lohr am Main', 49.994, 9.575], ['Marktheidenfeld', 49.845, 9.601], ['Wertheim', 49.76, 9.517], ['Karlstadt', 49.96, 9.766]]) {
    const o = offsetFrom(place, lat, lon), [x, z] = town(name); assert.ok(Math.hypot(o.x - x, o.z - z) < 1500, `${name} is ${Math.round(Math.hypot(o.x - x, o.z - z))} m off`);
    assert.equal(placeNear(lat, lon)?.dir, 'wuerzburg'); assert.ok(at.mapped(x, z) && at.holds(x, z));
    let wet = 0, low = Infinity; for (let i = -60; i <= 60; i++) for (let j = -60; j <= 60; j++) { const X = x + 25 * i, Z = z + 25 * j; if (at.cover(X, Z) === COVER.water) { wet++; low = Math.min(low, at.height(X, Z)); } }
    assert.ok(wet > 100 && low < place.water, `${name}: the Main`);
  }
  assert.equal(placeNear(50.1, 9.0), null, 'beyond the measured country');
});

test('a ship that comes down near a town lands above it, on dry and open ground', () => {
  for (const s of w.starts) {
    const [x, z] = town(s.name), p = pointAt(place, x + 300, z - 200), q = placeStart(place, p.lat, p.lon), o = offsetFrom(place, q.lat, q.lon);
    assert.equal(q.name, s.name); assert.ok(at.height(o.x, o.z) > place.water + 5); assert.ok(![COVER.water, COVER.trees].includes(at.cover(o.x, o.z)));
  }
  assert.equal(placeStart(place, 49.79, 9.93).name, 'Würzburg');
});

test('no steps in the ground where the maps meet', () => {
  const step = (x, z, dx, dz) => Math.abs(at.height(x + dx, z + dz) - at.height(x, z));
  for (const z of [-5000, 0, 3000]) for (let x = -9500; x < -6500; x += 10) assert.ok(step(x, z, 10, 0) < 9, `near ${x}, ${z}`);
  for (const x of [-30000, -20000, -9000]) for (let z = 6000; z < 7600; z += 10) assert.ok(step(x, z, 0, 10) < 9, `edge ${x}, ${z}`);
});

test('the roads between the towns are level across, and never under water', () => {
  const g = localGround(place, 6371000), R = 6371000, { c, e, s } = g.axes, H = (x, z) => { const d = Math.hypot(x, z) / R, k = d ? Math.sin(d) / d / R : 0; return g.height(c.map((v, i) => v * Math.cos(d) + (e[i] * x + s[i] * z) * k), 5); };
  let n = 0;
  for (const l of place.routes) for (let i = 40; i + 40 < l.length; i += 97) {
    const a = l[i], b = l[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), px = -(b.z - a.z) / L, pz = (b.x - a.x) / L, q = 0.7 * l.half;
    const [u, v, m] = [H(a.x + px * q, a.z + pz * q), H(a.x - px * q, a.z - pz * q), H(a.x, a.z)]; n++;
    assert.ok(Math.abs(u - v) < 0.6, `tilted by ${Math.abs(u - v).toFixed(2)} m at ${Math.round(a.x)}, ${Math.round(a.z)}`); assert.ok(m > place.water, `wet at ${Math.round(a.x)}, ${Math.round(a.z)}`);
  }
  assert.ok(n > 150, `${n} places looked at`);
});

test('one can drive from Würzburg to every town on the network, and it takes the bridges', () => {
  const near = ([x, z]) => { let best = null, d = Infinity; ways.edges.forEach((e) => { if (!forCars(e) || e.cls > 6) return; const q = Math.hypot(e.p[0] - x, e.p[1] - z); if (q < d) { d = q; best = e.a; } }); return best; };
  const from = near(town('Würzburg')), dist = new Map([[from, 0]]), heap = [[0, from]]; let bridges = 0;
  while (heap.length) {      // (coarse buckets do for a queue here)
    let m = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i; const [d, k] = heap[m]; heap[m] = heap.at(-1); heap.pop(); if (d > dist.get(k)) continue;
    for (const e of ways.nodes[k].out) { if (!forCars(e)) continue; const o = e.a === k ? e.b : e.a, t = d + e.len; if (t < (dist.get(o) ?? Infinity)) { dist.set(o, t); heap.push([t, o]); if (e.flags & BRIDGE) bridges++; } }
  }
  for (const [name, km] of [['Lohr am Main', 43], ['Marktheidenfeld', 30], ['Wertheim', 42], ['Karlstadt', 25]]) { const d = dist.get(near(town(name))) / 1000; assert.ok(d > 0.75 * km && d < 1.25 * km, `${name}: ${d?.toFixed(1)} km`); }
  assert.ok(bridges > 50);
});

test('buildings: every square that is listed is there, small, and holds what it says', async () => {
  let n = 0;
  for (const [k, count] of Object.entries(w.tiles)) {
    const f = `wide/${k.replace(',', '_')}.bin`; assert.ok(existsSync(new URL(`../public/earth/wuerzburg/${f}`, import.meta.url)), f); assert.ok(statSync(new URL(`../public/earth/wuerzburg/${f}`, import.meta.url)).size < 120000, f);
    const list = addHouses(place, k, await inflate(file(f))), [i, j] = k.split(',').map(Number); assert.equal(list.length, count);
    assert.ok(list.every((b) => b.x >= 4000 * i - 1 && b.x <= 4000 * i + 4001 && b.z >= 4000 * j - 1 && b.z <= 4000 * j + 4001)); n += count;
  }
  assert.ok(n > 80000);
  for (const name of GOALS) { const [x, z] = town(name); let c = 0; for (const l of place.tiles.values()) for (const b of l) c += Math.hypot(b.x - x, b.z - z) < 1000; assert.ok(c > 400, `${name}: ${c}`); }
});

test('houses go up around whoever drives there, and come down again behind them', () => {
  const [x, z] = town('Lohr am Main'), here = placeAt(place, x, z), t = createTown({ at: here, H: () => 0, low: true }), all = () => { for (let i = 0; i < 400; i++) t.update(all.x, 0, 1000); return t.list.length; };
  all.x = 0; const a = all(); assert.ok(a > 1000, `${a} in Lohr`); assert.ok(t.list.every((b) => Math.hypot(b.x, b.z) < 6000));
  all.x = 9000; all(); assert.ok(t.list.every((b) => Math.hypot(b.x - 9000, b.z) < 6000), 'Lohr has been taken down');
});

test('in another frame of the ground the heights of streets move along', () => {
  const e = ways.edges.find((q) => forCars(q) && !(q.flags & (BRIDGE | TUNNEL)) && q.at.length > 3), H = (x, z) => 100 + 0.01 * x, y = [...heights(ways, e, H, -1e9)];
  lift(ways, (x) => 5 + 0 * x); e.y.forEach((v, i) => assert.ok(Math.abs(v - y[i] - 5) < 1e-3)); lift(ways); assert.equal(e.y, null);
});

test('signs: the town one is in, and the way to the others', () => {
  const [x, z] = town('Lohr am Main'); assert.equal(townAt(place, x, z), 'Lohr am Main'); assert.equal(townAt(place, -20000, -12000), null);
  const s = signpost(place, x, z); assert.deepEqual(new Set(s.map((q) => q.name)), new Set(['Würzburg', 'Marktheidenfeld', 'Wertheim']));
  const h = s.find((q) => q.name === 'Würzburg'); assert.ok(h.x > 20000 && h.z > 20000, 'south-east'); assert.ok(Math.abs(h.distM - 34000) < 1500);
  assert.deepEqual(signpost({ name: 'the Grossglockner', wide: null }, 0, 0), []);
});
