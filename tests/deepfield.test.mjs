import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, assumeDistance, bestWorld, cellStars, createIsland, findStar, galaxyCloud, gateStar, inventCluster, inventGalaxy, starAt, starsNear } from '../src/galaxy/deepfield.js';
import { inventSystem } from '../src/galaxy/starsystems.js';
import { pickPoint, projector } from '../src/galaxy/picking.js';
import { EQ2SCENE } from '../src/galaxy/skymath.js';

const apart = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));
const galaxies = Array.from({ length: 40 }, (_, i) => inventGalaxy({ key: `SDSS G${i * 997}`, name: `SDSS G${i * 997}`, centre: [1e8 + i * 3e6, -4e8, 2.5e8] }));
const byKey = new Map(galaxies.map((o) => [o.key.toLowerCase(), o])), islandOf = (k) => byKey.get(String(k).toLowerCase()) ?? null;

test('every invented galaxy has a star with a planet to stand on, the same one each time', () => {
  for (const o of galaxies) {
    const a = gateStar(o), b = gateStar(inventGalaxy({ key: o.key, name: o.name, centre: o.centre }));
    assert.equal(a.name, b.name); assert.deepEqual(a.at, b.at);
    const world = bestWorld(inventSystem({ key: a.key, name: a.name, absMag: a.absMag, T: a.T }), new Set());
    assert.ok(world, `${o.key}: nothing to land on`);
  }
});
test('the name of an invented star is its address', () => {
  for (const o of galaxies.slice(0, 12)) {
    const s = gateStar(o), found = findStar(s.name, islandOf);
    assert.equal(found?.name, s.name); assert.deepEqual(found.at, s.at); assert.equal(found.absMag, s.absMag);
    assert.ok(apart(s.local, o.centre) < o.reach);
  }
  assert.equal(findStar('Sirius', islandOf), null);
  assert.equal(findStar('SDSS G997 Zzz.!', islandOf), null);
});
test('the stars of a cell lie in it and do not depend on who asks, or when', () => {
  const o = createIsland({ key: 'T', name: 'T', centre: [0, 0, 0], shape: 'disc', scale: 3000, height: 300, normal: [0, 0, 1] });
  LEVELS.forEach(({ cell }, l) => {
    for (const c of [[1, 0, 0], [-1, 2, 0], [0, 0, -1]]) {
      const a = cellStars(o, l, c); assert.deepEqual(a.map((s) => [s.name, ...s.at]), cellStars(o, l, c).map((s) => [s.name, ...s.at]));
      for (const s of a) s.at.forEach((x, k) => assert.ok(x >= c[k] * cell && x <= (c[k] + 1) * cell));
    }
  });
});
test('there is a star at any place that is asked for, even far outside the disc', () => {
  const o = galaxies[3];
  for (const p of [[0, 0, 0], [5000, 200, -100], [0, 3e5, 4e5]]) {
    const s = starAt(o, p); assert.ok(s?.name); assert.equal(findStar(s.name, islandOf)?.name, s.name);
    assert.ok(inventSystem({ key: s.key, name: s.name, absMag: s.absMag, T: s.T }).planets.length > 0);
  }
  assert.ok(starsNear(o, [0, 0, 0], 3).length > 0);
});
test('clouds, clusters and assumed distances stay within bounds', () => {
  const c = galaxyCloud(galaxies[0], 2000);
  assert.ok(c.pos.every(Number.isFinite)); assert.ok(c.dust <= c.n);
  assert.equal(inventCluster({ key: 'Fornax', name: 'Fornax Cluster', centre: [1e7, 0, 0] }).length, 40);
  for (const [m, T] of [[2, 3000], [9, 6000], [12, 20000]]) { const d = assumeDistance(m, T, 7); assert.ok(d >= 400 && d <= 6000); assert.equal(d, assumeDistance(m, T, 7)); }
});

// a camera that looks along -z of the scene, 90° high and wide
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], P = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0];
const view = (beta = 0) => projector({ view: I, projection: P, width: 800, height: 800, beta });
const eq = (v) => [0, 1, 2].map((k) => EQ2SCENE[0][k] * v[0] + EQ2SCENE[1][k] * v[1] + EQ2SCENE[2][k] * v[2]);
const list = (pts, cost = () => 1) => ({ n: pts.length, at: (i, q) => { const e = eq(pts[i]); q[0] = e[0]; q[1] = e[1]; q[2] = e[2]; }, cost });
test('picking finds the dot under the pointer, not one behind the camera or one that is too faint', () => {
  const src = list([[0, 0, -10], [5, 0, -10], [0, 0, 10]]), ask = (x, y, s = src) => pickPoint({ sources: [s], project: view(), cam: [0, 0, 0], x, y });
  assert.equal(ask(402, 401).i, 0); assert.equal(ask(600, 400).i, 1); assert.equal(ask(500, 400), null);
  assert.equal(ask(400, 400, list([[0, 0, -10]], () => null)), null);
});
test('picking keeps its aim a billion light-years from home', () => {
  const far = [3e8, -1e8, 2e8], p = eq([1e-4, 0, -1e-3]);
  const src = { n: 1, origin: far, at: (i, q) => { q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; }, cost: () => 0 };
  const hit = pickPoint({ sources: [src], project: view(), cam: far, x: 440, y: 400 });
  assert.ok(hit && Math.abs(hit.x - 440) < 0.1 && Math.abs(hit.y - 400) < 0.1);
});
