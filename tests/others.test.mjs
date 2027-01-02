// The other visitors on the ground: who is drawn in full, who as a simple shape, and what that costs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera } from 'three';
import { choose, lens, BUDGET, KEEP } from '../src/surface/others-far.js';
import { createFrame } from '../src/surface/frame.js';
import { toGlobe, beside } from '../src/net/place.js';
import { raftAt, berth } from '../src/surface/raft.js';

const MARS = [[3.39e6, 0, 0], [0, 3.39e6, 0], [0, 0, 3.39e6]], frame = createFrame(MARS, [1, 0, 0]);

test('the nearest get the good figure, up to the budget, and nobody changes places for a step', () => {
  const at = (dist, id, had = false) => ({ id, dist, had }), most = { most: 2, within: 70 };
  assert.deepEqual([...choose([at(50, 'a'), at(10, 'b'), at(30, 'c'), at(90, 'd')], most)], ['b', 'c']);
  assert.deepEqual([...choose([at(30, 'a', true), at(28, 'b'), at(5, 'c')], most)], ['c', 'a'], 'who has it keeps it');
  assert.deepEqual([...choose([at(30 * KEEP + 1, 'a', true), at(28, 'b'), at(5, 'c')], most)], ['c', 'b'], 'but not for ever');
  assert.equal(choose([at(71, 'a')], most).size, 0); assert.equal(choose([at(71, 'a', true)], most).size, 1);
  assert.ok(choose([at(1, 'a'), at(2, 'b'), { ...at(60, 'c'), first: true }], most).has('c'), 'who says something comes first');
  assert.equal(lens(60), 1); assert.equal(lens(100), 1); assert.ok(lens(10) < 0.2, 'through a telescope they are near');
});

function page(t) {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document'), g = new Proxy({}, { get: (_, k) => (k === 'getImageData' || k === 'createImageData' ? (a, b, w = a, h = b) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }) : () => ({ addColorStop() {} })), set: () => true });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ getContext: () => g }) } }); t.after(() => { delete globalThis.document; if (had) Object.defineProperty(globalThis, 'document', had); });
}
const draws = (scene) => { let n = 0; scene.traverseVisible((o) => { if (o.isMesh || o.isSprite) n++; }); return n; };

test('a full world of visitors: few whole figures, a handful of draw calls for the rest, and all gone afterwards', async (t) => {
  page(t); const { createOthers } = await import('../src/surface/others.js'), scene = new Scene(), camera = new PerspectiveCamera(60, 1, 0.1, 1e4), players = new Map(), places = new Map();
  camera.position.set(-5, 1.7, 0); camera.lookAt(100, 1.7, 0);
  const put = (id, x, z, doing = 'walk', ship = null) => { players.set(id, { id, name: `N${id}`, ship: ship && toGlobe(frame, ...ship, 0).u }); places.set(id, { ...toGlobe(frame, x, z, 0), h: 0, doing }); };
  const others = createOthers({ scene, low: true, net: { players, at: (p) => places.get(p.id) }, H: () => 0 }), step = (dt = 0.1) => others.update(dt, { frame, g: 3.7, camera, mine: { u: [1, 0, 0], ship: null } });
  for (let i = 1; i <= 23; i++) put(i, 10 * i, 0, i % 3 ? 'walk' : 'drive', [60 * i, 100]); step(); let c = others.cost;
  assert.equal(c.man + c.car, BUDGET.figure.most); assert.equal(c.ship, BUDGET.ship.most); assert.equal(c.label, BUDGET.name.most);
  assert.equal(c.far.body + c.far.rover, 23 - BUDGET.figure.most); assert.equal(c.far.leg, 2 * c.far.body); assert.equal(c.far.ship, 23 - BUDGET.ship.most); const crowded = draws(scene); assert.ok(crowded < 250, `${crowded} draw calls`);
  assert.equal(others.list().length, 23, 'everybody can still be walked to');
  // the whole crowd walks away: nothing but simple shapes is left, and nothing new is made when it comes back
  for (let i = 1; i <= 23; i++) put(i, 400 + 10 * i, 0); step(); c = others.cost; assert.equal(c.man + c.car + c.label, 0); assert.equal(c.far.body, 23); assert.ok(draws(scene) <= 4, `${draws(scene)} draw calls`);
  camera.lookAt(-100, 1.7, 0); step(); assert.equal(others.cost.far.body, 0, 'nothing is drawn behind one’s back'); camera.lookAt(100, 1.7, 0);
  for (let i = 1; i <= 23; i++) put(i, 3000, 0); step(); assert.equal(others.cost.far.body, 0); assert.equal(draws(scene), 0); assert.equal(others.list().length, 0);
  for (let i = 1; i <= 23; i++) put(i, 10 * i, 0); step(); assert.equal(others.cost.man, BUDGET.figure.most);
  places.delete(1); step(); assert.equal(others.size, 22, 'out of view: no longer drawn'); players.clear(); step(); assert.equal(draws(scene), 0); others.dispose(); assert.equal(scene.children.length, 0);
});

test('over a gas giant whoever comes down near by stands on the same platform, and berths are the same or well apart', () => {
  const R = 7e7, unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, m = (a, b, r = R) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * r;
  for (const r of [R, 2.4e7]) for (const u of [[1, 0, 0], [-1, 1e-9, 0], [-1, -1e-9, -1e-9], [0, 1, 0], [0, -1, 0], [0.3, -0.7, 0.2], [0.001, 0.999, 0.002]].map(unit)) {
    const c = raftAt(u, r); assert.ok(Math.abs(Math.hypot(...c) - 1) < 1e-12); assert.ok(m(c, u, r) < 900, `${u}: ${m(c, u, r)} m`);
    for (let k = 0; k < 20; k++) assert.ok(m(raftAt(beside(c, r, 34), r), c, r) < 1e-3, 'an invitation leads to the same one');
  }
  const at = [0, 1, 2, 3, 4, 5].map((k) => berth(k * Math.PI / 3 + 0.2)); assert.equal(new Set(at.map((a) => (Math.cos(a)).toFixed(3) + Math.sin(a).toFixed(3))).size, 6);
  for (let a = -4; a < 4; a += 0.1) { const b = berth(a); assert.ok(Math.cos(a - b) > 0.86); assert.ok(Math.hypot(Math.cos(b), Math.sin(b) + 1) * 15 > 7, 'not in the gate'); }
});
