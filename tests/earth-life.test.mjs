import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inflate } from '../src/earth/data.js';
import { readWays, makeWays, along, nearest, heights, BRIDGE, ONE_WAY, forCars, forTrains } from '../src/earth/ways.js';
import { createTraffic, Route, dice } from '../src/earth/traffic.js';
import { ANIMALS, faunaAt } from '../src/earth/species.js';
import { build, bake, clipsOf } from '../src/earth/bodies.js';
import { MODELS } from '../src/earth/vehicles.js';
import { SAYS, PASTIME } from '../src/earth/chatter.js';

const raw = fs.readFileSync(new URL('../public/earth/wuerzburg/ways.bin', import.meta.url));
const load = async () => readWays(await inflate(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)));
const WATER = 171, bank = (W) => { const memo = new Map(); return (x, z) => { const k = `${Math.round(x / 15)},${Math.round(z / 15)}`; if (!memo.has(k)) { let d = 1e9; for (const r of W.river) d = Math.min(d, Math.hypot(r.x - x, r.z - z) - r.room); memo.set(k, WATER + Math.max(-3, Math.min(40, d * 0.1))); } return memo.get(k); }; };

test('the mapped streets, tracks and the river of Würzburg can be read', async () => {
  const W = await load(); assert.ok(W.edges.length > 30000 && W.river.length > 500);
  for (const e of W.edges) { assert.ok(e.len > 0 && e.a < W.nodes.length && e.b < W.nodes.length); assert.ok(W.nodes[e.a].out.includes(e) && W.nodes[e.b].out.includes(e)); }
  // the old bridge on foot stands where it stands: across the Main, west of the middle of the town
  const old = W.edges.find((e) => e.flags & BRIDGE && e.cls === 9 && e.len > 150), m = along(old, old.len / 2, {}); assert.ok(m.x > -400 && m.x < -200 && m.z > -345 && m.z < -315);
  const y = heights(W, old, bank(W), WATER); assert.ok(Math.max(...y) > WATER + 5 && y.every(Number.isFinite));
});

const cross = () => {        // two streets that cross, 400 m each way
  const edge = (id, a, b, p, flags = 0) => { const len = Math.hypot(p[2] - p[0], p[3] - p[1]); return { id, cls: 4, flags, width: 6, speed: 13.9, a, b, p: new Float32Array(p), at: new Float32Array([0, len]), len, y: null }; };
  const edges = [edge(0, 0, 1, [-400, 0, 0, 0]), edge(1, 1, 2, [0, 0, 400, 0]), edge(2, 3, 1, [0, -400, 0, 0]), edge(3, 1, 4, [0, 0, 0, 400], ONE_WAY)], nodes = Array.from({ length: 5 }, () => ({ out: [] }));
  for (const e of edges) { nodes[e.a].out.push(e); nodes[e.b].out.push(e); } return makeWays({ nodes, edges });
};
test('one drives on the right, and never against a one-way street', () => {
  const W = cross(), R = new Route(W, { ok: forCars, lane: (e) => (e.flags & ONE_WAY ? 0 : e.width / 4), high: (e) => heights(W, e, () => 5, 0), rnd: dice(3) }).add(W.edges[0], 1), p = R.at(100, {});
  assert.ok(Math.abs(p.x + 300) < 1e-3 && Math.abs(p.z - 1.5) < 1e-3, 'heading east, right is south'); assert.ok(R.grow()); assert.ok(!R.grow(), 'the end of the street');
  for (let k = 0; k < 50; k++) { const Q = new Route(W, { ok: forCars, high: () => {}, rnd: dice(k) }).add(W.edges[1], -1); Q.grow(); assert.ok(!(Q.legs[1].e.id === 3 && Q.legs[1].dir < 0)); }
  let last = null; for (let s = 380; s < 420; s += 0.25) { const q = R.at(s, {}); if (last) assert.ok(Math.hypot(q.x - last.x, q.z - last.z) < 0.6, 'no jumps at the crossing'); last = q; }
});

test('traffic in the real streets: nobody jumps, few touch, and cars stop for whoever stands in the road', async () => {
  const W = await load(), T = createTraffic({ ways: W, H: bank(W), water: WATER, cars: 60, reach: 700 }), eye = { x: 100, z: 200, dx: 0, dz: 1 }; let touching = 0, moving = 0, all = 0; const was = new Map();
  for (let i = 0; i < 600; i++) {
    T.update(0.05, eye);
    for (const o of T.cars) { assert.ok(Number.isFinite(o.x + o.y + o.z + o.yaw + o.pitch)); const l = was.get(o); if (l) assert.ok(Math.hypot(o.x - l[0], o.z - l[1]) < 2.6); was.set(o, [o.x, o.z]); all++; moving += o.v > 0.5; }
    if (i % 60 === 0) for (const a of T.cars) for (const b of T.cars) if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 1.8 && Math.abs(a.y - b.y) < 2) touching++;
  }
  assert.ok(T.cars.length > 45 && T.ships.length > 4 && T.trains.length > 3); assert.ok(moving / all > 0.75); assert.ok(touching < 6, `${touching}`);
  const own = new Set(); for (const o of T.trains.filter((t) => !t.rail)) for (const e of new Set(o.route.legs.filter((l) => l.from < o.s).map((l) => l.e))) { assert.ok(!own.has(e.id), 'no two trains on one piece of track'); own.add(e.id); }
  const o = T.cars.filter((c) => c.v > 8).sort((a, b) => b.route.end - a.route.end)[0], p = o.route.at(o.s + 45, {}), man = { x: p.x, z: p.z, r: 0.5 }; let near = 1e9;
  for (let i = 0; i < 400; i++) { T.update(0.05, eye, [man]); if (!o.gone) near = Math.min(near, Math.hypot(o.x - man.x, o.z - man.z)); } assert.ok(near > 1.6, `${near}`);
});

test('ships stay on the water', async () => {
  const W = await load(), H = bank(W), T = createTraffic({ ways: W, H, water: WATER, cars: 0 }); let dry = 0, n = 0;
  for (let i = 0; i < 4000; i++) { T.update(0.1, { x: 0, z: 0, dx: 0, dz: 1 }); if (i % 50 === 0) for (const o of T.ships) { n++; dry += H(o.x, o.z) > WATER + 0.5; } } assert.ok(n > 400 && dry / n < 0.03, `${dry} of ${n}`);
});

test('every region has animals, every animal a body, movements, facts and a joke', () => {
  for (let lat = -88; lat <= 88; lat += 8) for (let lon = -180; lon < 180; lon += 12) for (const g of ['terran', 'desert', 'ice']) for (const k of faunaAt(lat, lon, g)) assert.ok(ANIMALS[k], k);
  assert.ok(faunaAt(-2.5, 34.8).includes('elephant')); assert.deepEqual(faunaAt(-75, 0, 'ice'), ['penguin']); assert.ok(!faunaAt(49.8, 9.9).includes('lion'));
  for (const [k, a] of Object.entries(ANIMALS)) { assert.ok(a.fact && a.latin && a.massKg > 0 && PASTIME[k], k); assert.ok(clipsOf(k).clips.walk); }
  for (const l of Object.values(SAYS)) assert.ok(l.length > 0);
});
test('bodies are closed in numbers: no NaN, on the ground, as tall as they should be', () => {
  for (const [k, h] of [['woman', 1.7], ['sheep', 0.7]]) {
    const b = build(k, true), y = b.position.filter((_, i) => i % 3 === 1); assert.ok(b.position.every(Number.isFinite) && b.index.every((i) => i < b.position.length / 3)); assert.ok(Math.min(...y) > -0.06 && Math.max(...y) > h * 0.9, `${k} ${Math.min(...y)} ${Math.max(...y)}`); assert.ok(bake(k).data.every(Number.isFinite));
  }
});
test('vehicles are proper meshes, and the far ones have fewer corners', () => {
  for (const [k, make] of Object.entries(MODELS)) { const g = make(false), p = g.attributes.position.array, n = g.attributes.normal.array; assert.ok(p.every(Number.isFinite) && n.every(Number.isFinite), k); assert.ok(Math.max(...g.index.array) < p.length / 3, k); }
  assert.ok(MODELS.hatch(true).index.count < 0.6 * MODELS.hatch(false).index.count);
});

// the whole of it without a picture: people to talk to, animals that run, a laser that hurts nobody
const flat = { H: () => 180, waterAt: () => -1e9, eye: { x: 0, y: 181.7, z: 0 } };
test('in the town: people, cars, an onlooker, a chat, and nobody is hurt by the laser', async () => {
  const { createLife } = await import('../src/earth/life.js'), was = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) });
  try {
    const spec = { place: { ox: -400, oz: -1850, water: WATER, built: () => false, place: { dir: 'wuerzburg', start: { x: -400, y: 1850, lookAt: [0, 200] } } } };
    const L = createLife({ spec, low: false, site: () => ({ lat: 49.8, lon: 9.9, kind: 'terran' }), seed: 4 }); await L.ready; const me = { x: 10, y: 180, z: 5, yaw: 3 }, ship = { x: -20, y: 180, z: 0 }, notes = [];
    for (let i = 0; i < 1500; i++) { const n = L.update(0.1, me, { ...flat, ship, day: 1 }); if (n) notes.push(n); }
    assert.ok(L.people.length > 60 && L.herds[0].kind === 'sheep'); assert.ok(L.people.some((p) => p.gawk), 'the ship draws onlookers'); assert.ok(notes.some((n) => /Parking|permit|parking disc/.test(n)));
    // a few cars, no more; one that is hit leaves the street, and its driver gets out unhurt
    assert.ok(L.traffic.cars.length > 3 && L.traffic.cars.length <= 14 && L.cars.length <= 24, `${L.cars.length}`);
    const c = L.traffic.cars.filter((o) => !['bus', 'truck'].includes(o.kind) && Math.abs(Math.sin(o.yaw)) < 0.7 /* hit from the side: along its wheels it would roll out of sight */).sort((a, b) => Math.hypot(a.x - 10 + 400, a.z + 1850) - Math.hypot(b.x - 10 + 400, b.z + 1850))[0], spot = { x: c.x + 400, z: c.z + 1850 }, post = L.solids(spot.x, spot.z, 5, 180).find((s) => s.ref === c), by = { ...me, x: spot.x + 12, z: spot.z }; assert.ok(post.yields && Math.abs(post.x - spot.x) < 1e-6);
    post.yields.knock([-1, 0, 0], [spot.x + 0.9, 180.5, spot.z], 1500 * 12, 12); L.rammed(c); assert.ok(!L.traffic.cars.includes(c) && L.wrecks.list.includes(c)); let said = null; for (let i = 0; i < 300; i++) { const n = L.update(0.05, by, { ...flat, ship, day: 1 }); said ??= n; } assert.ok(SAYS.rammed.includes(said), said); assert.ok(L.people.some((q) => q.says === 'crash')); assert.ok(Math.hypot(c.x + 400 - spot.x, c.z + 1850 - spot.z) > 2 && c.body.asleep);
    // on foot: walking into a car does nothing to it, running does
    const run = (v) => { const a = c.yaw - Math.PI / 2 /* the driver stands on the other side */, ux = Math.sin(a), uz = Math.cos(a), was = [c.x, c.z], w = { x: c.x + 400 + ux * 6, y: 180, z: c.z + 1850 + uz * 6 }; for (let i = 0; i < 60; i++) { w.x -= ux * v * 0.05; w.z -= uz * v * 0.05; L.push(w); L.update(0.05, { ...w, yaw: 0 }, { ...flat, ship, day: 1 }); } return Math.hypot(c.x - was[0], c.z - was[1]); }; const r1 = run(1.4), r2 = run(4); assert.ok(r1 < 0.05 && r2 > 0.4, `${r1} ${r2}`); for (let i = 0; i < 100; i++) L.update(0.1, me, { ...flat, ship, day: 1 });
    const p = L.people.find((q) => q.says === 'wine'), at = { x: p.x + 400, y: p.y, z: p.z + 1850 }, w = L.near({ x: at.x + 0.5, y: at.y, z: at.z }); assert.equal(w.kind, 'person'); assert.match(L.talk(w), /\w/);
    const from = { x: at.x + 6, y: at.y + 1.2, z: at.z }, h = L.raycast({ origin: from, direction: { x: -1, y: 0, z: 0 } }, 100); assert.equal(h?.kind, 'person'); const n = L.people.length; assert.match(L.shot(h, at), /\w/); assert.equal(L.people.length, n); assert.equal(h.ref.mode, 'flee');
    assert.ok(L.around().length > 60 && Array.isArray(L.solids(0, 0, 500))); L.push({ x: 0, y: 180, z: 0 }); L.setDay(0); L.update(0.1, me, { ...flat, day: 0 }); L.update(0.1, me, { ...flat, home: false }); assert.equal(L.town.visible, false); L.dispose();
  } finally { globalThis.fetch = was; }
});
test('in the wild: a herd of the region, which runs when one comes too close and moves along with the ground', async () => {
  const { createLife } = await import('../src/earth/life.js'), L = createLife({ spec: {}, low: false, site: () => ({ lat: -2.5, lon: 34.8, kind: 'terran' }), seed: 9 }), me = { x: 0, y: 180, z: 0, yaw: 0 };
  L.update(0.05, me, flat); const h = L.herds[0], o = h.list[0]; assert.ok(faunaAt(-2.5, 34.8).includes(h.kind)); const spot = { x: o.x + 1, y: 180, z: o.z }, before = Math.hypot(o.x - spot.x, o.z - spot.z); assert.equal(L.near(spot).kind, 'animal'); assert.match(L.talk(L.near(spot)), new RegExp(ANIMALS[h.kind].latin));
  for (let i = 0; i < 100; i++) L.update(0.05, { ...spot, yaw: 0 }, flat); assert.ok(Math.hypot(o.x - spot.x, o.z - spot.z) > before + 5, 'it ran');
  const x = o.x; L.carry([[1, 0, 0, 1000], [0, 1, 0, 0], [0, 0, 1, 0]], 0); assert.ok(Math.abs(o.x - x - 1000) < 1e-6); L.dispose();
});
