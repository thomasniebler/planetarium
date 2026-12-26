// Würzburg in the tube: does the piece of the map close, do the lines for the screen and those for the laser agree?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { COVER, inflate, makePlace, placeAt, unpack } from '../src/earth/data.js';
import { bend, bendFragment, bendVertex, DIR, fromSheet, inPiece, PIECE, RADIUS, ROUND, spread, toSheet, unbend, createTube } from '../src/surface/tube.js';

const near = (a, b, e, m) => assert.ok(Math.abs(a - b) < e, `${m ?? ''} ${a} is not ${b}`);

test('flat it is the map, and closed it comes round to where it began', () => {
  for (const da of [-2000, -3, 0, 1, 700]) for (const y of [171, 260]) { const [a, u] = bend(da, y, 171, 0); near(a, da, 1e-9); near(u, y, 1e-9); }
  for (const y of [171, 260]) { const a = bend(-ROUND / 2, y, 171, 1), b = bend(ROUND / 2, y, 171, 1); near(a[0], b[0], 1e-6); near(a[1], b[1], 1e-6); near(a[1], 171 + 2 * RADIUS - (y - 171), 1e-6, 'overhead'); }
  for (const k of [0, 0.3, 1]) { const [a, u] = bend(0, 200, 171, k); near(a, 0, 1e-9); near(u, 200, 1e-9); }      // whoever looks stands where they stand
});

test('it never overlaps itself on the way', () => { for (let k = 0.005; k <= 1; k += 0.005) assert.ok(spread(k) * k <= 1 + 1e-9, `at ${k}`); assert.equal(spread(1), 1); });

test('back from the picture to the map', () => {
  for (const da of [-2300, -900, 10, 1500]) for (const y of [165, 180, 300]) { const [a, u] = bend(da, y, 171, 1), [s, h] = unbend(a, u, 171); near(s, da, 1e-6); near(h, y, 1e-6); }
});

test('the river runs over the seam, both ends are at the same place across, and the hills are close', async () => {
  const file = (f) => readFileSync(new URL(`../public/earth/wuerzburg/${f}`, import.meta.url)), info = JSON.parse(file('place.json')), layer = async (f, n) => unpack(await inflate(file(f)), n, 1)[0], w = info.wide;
  const at = placeAt(makePlace(info, { near: await layer('height-near.bin', info.near.n), far: await layer('height-far.bin', info.far.n), cover: await layer('cover.bin', info.coverN), buildings: await inflate(file('buildings.bin')) }), 0, 0);
  for (const s of [-ROUND / 2, ROUND / 2]) { const [x, z] = fromSheet(s, 0); assert.equal(at.cover(x, z), COVER.water); near(toSheet(x, z)[0], s, 1e-6); }
  let off = 0, n = 0; for (let t = -2500; t <= 2500; t += 50, n++) off += Math.abs(at.height(...fromSheet(-ROUND / 2, t)) - at.height(...fromSheet(ROUND / 2, t))); assert.ok(off / n < 30, `${off / n} m apart`);
  assert.ok(inPiece(...PIECE.stand, 100) && inPiece(...PIECE.fortress, 100) && inPiece(-269, -328)); assert.ok(at.height(...PIECE.stand) > at.water + 1);
  const [s, t] = toSheet(...PIECE.stand), [f, g] = toSheet(...PIECE.fortress); assert.ok(Math.abs(Math.abs(s - f) - ROUND / 2) < 250 && Math.abs(t - g) < 300, 'the fortress hangs overhead');
});

test('every shader keeps its own lines, and one without a main is left alone', () => {
  const v = bendVertex('varying float vDepth, vW;\nvoid main() {\n vW = -mvPosition.z; gl_Position = x;\n #include <logdepthbuf_vertex>\n}'), f = bendFragment('uniform vec3 uDeep, uShallow; void main() { }');
  assert.ok(v.includes('void flatMain()') && v.includes('vFragDepth') && v.includes('vTubeUp') && v.match(/void main\(\)/g).length === 1); assert.ok(f.includes('discard') && f.includes('vTubeUp'));
  assert.ok(!bendVertex('void main() { gl_Position = x; }').includes('vTubeUp')); assert.equal(bendVertex('float a;'), null);
});

test('the lines that change the water are still there to be changed', () => {
  const src = readFileSync(new URL('../src/surface/terrain.js', import.meta.url), 'utf8');
  for (const line of ['float nv = clamp(dot(n, V), 0.0, 1.0);', 'if (uScene > 0.5 && fres > 0.03)', 'vW = -mvPosition.z', 'uniform vec3 uDeep, uShallow', 'col = mix(col, (uSunG']) assert.ok(src.includes(line), line);
});

test('once round, off the end, the short way, and the laser to the other side', async () => {
  const camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene(), hf = { H: () => 180, waterAt: () => 171, frame: { sag: () => 0 } }, w = { place: { ox: 0, oz: 0, water: 171, place: { dir: 'wuerzburg' } }, group: new THREE.Group(), terrain: { mesh: new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), shadeAt: () => 1 } };
  const S = { active: true, world: w, hf, pos: new THREE.Vector3(PIECE.stand[0], 180, PIECE.stand[1]) }; globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) };
  const tube = createTube({ renderer: { compileAsync: async () => {} }, scene, camera, sun: {}, S }); assert.ok(tube.possible && !tube.on); assert.equal(tube.keep(1e5, 0), null);
  // called off and begun again before the first one has noticed: the second one counts, and called off for good nothing rolls
  const first = tube.roll(true); tube.roll(false, true); const second = tube.roll(true); assert.deepEqual(await Promise.all([first, second]), [false, true]); assert.ok(tube.on && !tube.busy); tube.roll(false, true);
  tube.forget(); const off = tube.roll(true); assert.ok(tube.busy); tube.roll(false, true); assert.equal(await off, false); assert.ok(!tube.on && !tube.busy && !tube.wait);
  assert.equal(await tube.roll(true), true); let news = null; for (let i = 0; i < 400 && !news; i++) news = tube.update(0.05); assert.equal(news, 'closed'); tube.prepare();
  const [x, z] = fromSheet(ROUND / 2 + 5, 300), e = tube.keep(x, z); assert.ok(e[2] && !e[3]); const [s, t] = toSheet(x + e[0], z + e[1]); near(s, -ROUND / 2 + 5, 1e-6); near(t, 300, 1e-6);
  const [X, Z] = fromSheet(0, PIECE.half + 40), q = tube.keep(X, Z); assert.ok(!q[2] && q[3]); assert.equal(tube.keep(...PIECE.stand), null);
  near(tube.far(...fromSheet(ROUND / 2 - 10, 0), ...fromSheet(-ROUND / 2 + 10, 0)), 20, 1e-6);
  const g = tube.look(new THREE.Vector3(S.pos.x, 182, S.pos.z), { x: 0, y: 1, z: 0 }, () => 180, 60); near(g.m, 2 * RADIUS - 9 - 11, 0.1); near(Math.abs(toSheet(g.flat.x, g.flat.z)[0] - toSheet(S.pos.x, S.pos.z)[0]), ROUND / 2, 1);
  S.pos.set(20000, 180, 0); assert.ok(!tube.possible); await tube.roll(false, true); assert.ok(!tube.on); assert.equal(DIR.length, 2); tube.forget();
});
