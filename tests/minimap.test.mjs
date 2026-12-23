// The map on the ground (src/surface/minimap.js): that north, east and the marks are where they belong, that it shows the
// ground one stands on, and that every world has one. Pictures are looked at in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createField } from '../src/surface/field.js';
import { siteLatLon } from '../src/solar/site.js';
import { placeAxes } from '../src/surface/localground.js';
import { bearings, markAt, nextScale, northUp, scaleBar, scalesFor, survey, touches } from '../src/surface/minimap.js';
import { SPECS } from '../src/surface/test-specs.js';
import { surfaceForTest } from './support/surface.mjs';

const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const at = (lat, lon) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return [-Math.cos(o) * Math.cos(a), Math.sin(a), Math.sin(o) * Math.cos(a)]; };
const ball = (R) => [[R, 0, 0], [0, R, 0], [0, 0, R]], near = (a, b, e, what) => assert.ok(Math.abs(a - b) < e, `${what}: ${a} instead of ${b}`);

test('a sheet has north at the top and east on the right, also with a turned globe and near a pole', () => {
  const R = 3e6, t = 0.7, turned = [[R * Math.cos(t), 0, -R * Math.sin(t)], [0, R, 0], [R * Math.sin(t), 0, R * Math.cos(t)]];
  for (const globe of [ball(R), turned]) for (const [lat, lon] of [[0, 10], [49.8, 190], [-62, 300], [89.5, 40]]) {
    const u = at(lat, lon), f = northUp(globe, u), north = f.at(at(lat + 0.01, lon)), east = f.at(at(lat, lon + 0.01)), c = Math.cos(lat * Math.PI / 180);
    near(north[2], -R * 0.01 * Math.PI / 180, 1, 'north is up'); near(north[0], 0, 1, 'straight up'); near(east[0], R * c * 0.01 * Math.PI / 180, 1, 'east is right');
    near(siteLatLon(u).lon, lon, 1e-6, 'the same degrees as the panel');
    const b = bearings(f, u, at(lat, lon + 0.001)); near(b.look, Math.PI / 2, 0.01, 'looking east'); near(b.north, 0, 0.01, 'north');
  }
  const p = placeAxes({ lat: 49.79, lon: 9.93 }), f = northUp(ball(6371000), p.c), e = f.at(unit(p.c.map((v, k) => v + p.e[k] * 1e-4)));
  near(e[0], 637.1, 0.1, 'measured country runs the same way'); near(e[2], 0, 0.1, 'and is not turned');
});

test('marks: ahead is up, left is left; the ship stays at the rim, animals do not', () => {
  const p = markAt({ what: 'animal', m: 100, left: 0 }, 200, 150); near(p.y, -75, 1e-9, 'ahead'); near(p.x, 0, 1e-9, 'ahead');
  assert.ok(markAt({ what: 'animal', m: 100, left: Math.PI / 2 }, 200, 150).x < -74);
  assert.equal(markAt({ what: 'animal', m: 201, left: 0 }, 200, 150), null);
  const s = markAt({ what: 'ship', m: 5e6, left: Math.PI }, 200, 150); assert.ok(s.out); near(s.y, 150, 1e-9, 'behind');
});

test('scales go round, and stay small on small moons', () => {
  assert.deepEqual(scalesFor(11100), [200, 800, 3000]); assert.deepEqual(scalesFor(1000), [200]); assert.equal(nextScale(6e6, 10000), 200); assert.equal(nextScale(6e6, 200), 800);
  assert.deepEqual([200, 800, 3000, 10000].map(scaleBar), [100, 500, 2000, 5000]);
});

test('the sheet is the ground itself: heights and water', () => {
  const R = 6e6, field = createField({ kind: 'terran', living: true, seed: 5, R }), u = at(20, 30), frame = northUp(ball(R), u), n = 24, half = 1200;
  field.setPads([{ u, h: -40, r0: 300, r1: 500 }]);          // a pit below sea level
  const run = survey({ field, frame, half, n, land: () => ({ terran: 1 }) }); let q, steps = 0; do { q = run.next(); steps++; } while (!q.done);
  assert.ok(steps > n, 'in small steps');
  const { heights, rgba } = q.value, mid = 4 * (n * (n / 2) + n / 2); assert.equal(heights[mid / 4], 0, 'the level of the water'); assert.ok(rgba[mid + 2] > 1.5 * rgba[mid], 'water is blue');
  const corner = field.height(unit(frame.place(0.5 * 100 - half, 0, 0.5 * 100 - half)), 50); near(heights[0], Math.max(0, corner), 0.5, 'north-west corner');
});

test('every world has a map, with the ship on it', async (t) => {
  const { surface: s } = await surfaceForTest(t), D = s._debug, S = D.state;
  for (const kind of Object.keys(SPECS)) {
    s.enter(structuredClone(SPECS[kind])); for (let k = 0; k < 400 && !(D.minimap.sheet || kind.startsWith('gas') || kind === 'jupiter'); k++) s.update(1 / 60);
    for (let k = 0; k < 5; k++) s.update(1 / 60);
    const gas = S.spec.kind === 'gas'; assert.ok(D.minimap.shown, `${kind}: there`); assert.equal(Boolean(D.minimap.sheet), !gas, `${kind}: ground on it`);
    assert.deepEqual(s.map, { radiusM: 200 }); assert.equal(s.zoomMap(), !gas); if (!gas) assert.equal(s.map.radiusM, 800); s.zoomMap(200);
    if (!gas) { s.update(1 / 60); assert.ok(!D.minimap.sheet || D.minimap.sheet.r === 200); }
    s.leave(); assert.ok(!D.minimap.shown && !D.minimap.sheet && s.map === null, `${kind}: gone`);
  }
});

test('a street that crosses the sheet is on it, also without a bend there', () => {
  assert.ok(touches([-900, 40, 900, 60], 0, 0, 320)); assert.ok(touches([5000, 5000, 0, 900, 10, -900], 0, 0, 320));
  assert.ok(!touches([-900, 400, 900, 400], 0, 0, 320)); assert.ok(!touches([400, -900, 400, 900], 0, 0, 320));
});
