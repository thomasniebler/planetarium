// High mountains: made-up ranges (src/surface/mountains.js), their summits (summits.js) and the measured ground round the
// Grossglockner with its road (src/earth/data.js, localground.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mountains, rangesOf, snowLine, SNOW } from '../src/surface/mountains.js';
import { createField } from '../src/surface/field.js';
import { createFrame } from '../src/surface/frame.js';
import { findMountain, squaresNear, summitIn, summitText } from '../src/surface/summits.js';
import { ROAD, inflate, makePlace, offsetFrom, placeAt, placeInReach, placeNear, placeStart, roadFinder, unpack } from '../src/earth/data.js';
import { daylightAt, siteOnEarth } from '../src/solar/landing.js';
import { localGround, plainPlace } from '../src/surface/localground.js';

const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m ?? ''} ${a}, expected ${b} ± ${d}`);
const world = (kind, seed, R, more = {}) => createField({ kind, living: kind === 'terran' || kind === 'ocean', seed, R, ...more });
const angle = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));

test('a made-up range: high, steep in places, without holes or steps, and the same every time', () => {
  const o = { size: 6800, high: 3400, snow: 1600, old: 0 }; let lo = Infinity, hi = -Infinity, steep = 0, n = 0, steps = 0;
  for (let x = -60000; x < 60000; x += 1370) for (let z = -60000; z < 60000; z += 1370) {
    const h = mountains(x, z, 5, 0, o), q = mountains(x + 10, z, 5, 0, o); assert.ok(Number.isFinite(h)); assert.equal(mountains(x, z, 5, 0, o), h);
    const step = Math.abs(mountains(x + 0.05, z, 5, 0, o) - h); assert.ok(step < 8, `a step at ${x}, ${z}`); if (step > 0.5) steps++;
    lo = Math.min(lo, h); hi = Math.max(hi, h); n++; if (Math.abs(q - h) > 7) steep++;
  }
  assert.ok(steps / n < 0.002, `${steps} small cliffs in ${n} places`);
  assert.ok(hi - lo > 2000 && hi < 4500 && lo > -1500, `${lo} to ${hi}`);
  assert.ok(steep / n > 0.03 && steep / n < 0.5, `share steeper than 35°: ${steep / n}`);
});

test('ice fills hollows and never lowers the ground', () => {
  const o = { size: 6800, high: 3400, old: 0, snow: null }, cold = { ...o, snow: 900 }, out = { ice: 0 }; let iced = 0;
  for (let i = 0; i < 1500; i++) { const x = i * 137.7, z = i * 71.3, rock = mountains(x, z, 5, 0, o), h = mountains(x, z, 5, 0, cold, out); assert.ok(h >= rock - 1e-6); if (out.ice > 0) iced++; }
  assert.ok(iced > 50 && iced < 1450, `ice in ${iced} of 1500 places`);
});

test('the snow line: high in the tropics, in the Alps where it is, low at the poles', () => {
  near(snowLine(0, SNOW.real), 5300, 1); near(snowLine(Math.sin(47 * Math.PI / 180), SNOW.real), 2800, 300); assert.ok(snowLine(1, SNOW.real) <= 60);
});

test('ranges: some, but not everywhere; none on potatoes, gas giants and city worlds', () => {
  for (const [kind, R] of [['rock', 1.7e6], ['desert', 3.4e6], ['ice', 1.2e6], ['lava', 1.8e6], ['terran', 7e6]]) {
    const f = world(kind, 12, R); let inside = 0; for (let i = 0; i < 1500; i++) { const y = 1 - 2 * (i + 0.5) / 1500, r = Math.sqrt(1 - y * y), g = f.range([r * Math.cos(i * 2.39996), y, r * Math.sin(i * 2.39996)]); assert.ok(g >= 0 && g <= 1); if (g > 0.5) inside++; }
    assert.ok(inside > 100 && inside < 900, `${kind}: ${inside} of 1500`);
  }
  for (const p of [{ kind: 'rock', R: 13000 }, { kind: 'gas', R: 7e7 }, { kind: 'city', R: 6e6 }]) assert.equal(rangesOf(p), null);
});

test('the highest mountain near by: the same for everyone, truly the top, and one stands at its foot', () => {
  for (const [kind, R] of [['desert', 3.39e6], ['ice', 1.19e6], ['terran', 7e6]]) {
    const u = unit([0.4, 0.3, 0.8]), m = findMountain(world(kind, 9, R), u), again = findMountain(world(kind, 9, R), u); assert.ok(m, kind); assert.deepEqual(m, again);
    const f = world(kind, 9, R), top = m.summit, d = angle(m.u, top.u) * R, foot = f.height(m.u); near(f.height(top.u), top.m, 0.01);
    assert.ok(d > 2300 && d < 6700, `${kind}: ${d} m away`); assert.ok(top.m - foot > 500, `${kind}: ${top.m - foot} m above`); assert.ok((f.water(m.u) ?? -1e9) < foot, 'dry feet');
    const fr = createFrame([[R, 0, 0], [0, R, 0], [0, 0, R]], top.u); for (let k = 0; k < 12; k++) { const x = 30 * Math.cos(k), z = 30 * Math.sin(k); assert.ok(f.height(unit(fr.place(x, 0, z))) < top.m + 1.5, `${kind}: higher next to it`); }
    // whoever comes from another side finds the same summit in the same square
    const [face, i, j] = top.id.split('/').map(Number), from = unit(top.u.map((v, k) => v + [0.0006, -0.0004, 0.0003][k])); assert.ok(squaresNear(from, R, 6000).some((q) => q[0] === face && q[1] === i && q[2] === j)); assert.deepEqual(summitIn(f, face, i, j), top);
    assert.match(summitText({ pressureBar: 1, tempK: 280, g: 9.8 }, top), /\(invented\)/);
  }
});

// ---- the Grossglockner --------------------------------------------------------------------------------------------------------
const file = (f) => readFileSync(new URL(`../public/earth/glockner/${f}`, import.meta.url)), layer = async (f, n) => unpack(await inflate(file(`${f}.bin`)), n, 1)[0];
const info = JSON.parse(file('place.json')), place = makePlace(info, { near: await layer('height-near', info.near.n), far: await layer('height-far', info.far.n), cover: await layer('cover', info.coverN), roads: unpack(await inflate(file('roads.bin')), info.roads.n, 2) });
const at = placeAt(place, 0, 0);

test('the Grossglockner: measured heights are where they belong', () => {
  const h = (lat, lon) => { const o = offsetFrom(place, lat, lon); return at.height(o.x, o.z); };
  let top = 0; const o = offsetFrom(place, 47.0742, 12.6939); for (let x = -150; x <= 150; x += 10) for (let z = -150; z <= 150; z += 10) top = Math.max(top, at.height(o.x + x, o.z + z));
  near(top, 3798, 40, 'summit'); near(h(47.0398, 12.8440), 1290, 100, 'Heiligenblut');
  const s = info.start; near(at.height(s.x, -s.y), 2369, 25, 'Kaiser-Franz-Josefs-Höhe');
  // nothing in the way of the view from there
  const g = info.peaks[0], y0 = at.height(s.x, -s.y) + 2; for (let t = 0.02; t < 0.95; t += 0.01) assert.ok(at.height(s.x + (g.x - s.x) * t, -s.y + (s.y - g.y) * t) < y0 + (g.m - y0) * t, `hidden at ${t}`);
  assert.equal(place.water, null); assert.equal(place.houses?.length ?? 0, 0);
});

test('two measured places: each lands and is steered to on its own', () => {
  const s = placeStart(place); assert.equal(placeNear(s.lat, s.lon).dir, 'glockner'); assert.equal(placeInReach(47.3, 12.9).dir, 'glockner'); assert.equal(placeInReach(49.9, 9.9).dir, 'wuerzburg'); assert.equal(placeInReach(52.5, 13.4), null);
});

test('the road: level across, passable, and the ground follows it in a worker as well', () => {
  const lines = place.roads, all = lines.flat(); assert.equal(all.length, info.roads.n);
  const find = roadFinder(lines), g = localGround(place, 6371000), w = localGround(plainPlace(place), 6371000), frame = createFrame([[6371000, 0, 0], [0, 6371000, 0], [0, 0, 6371000]], g.axes.c, g.axes.e);
  const grades = [], long = lines.filter((l) => l.length > 50);
  for (const l of long) for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z); if (d > 3) grades.push(Math.abs(l[i].h - l[i - 1].h) / d); }
  grades.sort((a, b) => a - b); assert.ok(grades[grades.length >> 1] < 0.12 && grades[Math.floor(grades.length * 0.9)] < 0.18, `grades ${grades[grades.length >> 1]}, ${grades[Math.floor(grades.length * 0.9)]}`);
  for (let i = 5; i < all.length; i += 97) {
    const p = all[i]; if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 6500) continue; assert.ok(find(p.x, p.z).d < 0.01);
    const u = unit(frame.place(p.x, 0, p.z)), h = g.height(u, 0); near(h, find(p.x, p.z).h, 0.8, 'ground on the road'); assert.equal(w.height(u, 0), h);
  }
  assert.equal(find(-5756, 606), null, 'no road to the summit'); assert.ok(ROAD.bank > ROAD.half);
});

test('the trip to the Alps does not end at night', () => {
  for (const [day, l] of [[Date.UTC(2026, 5, 21), Math.PI / 2], [Date.UTC(2026, 11, 22), -Math.PI / 2]]) for (let h = 0; h < 24; h += 3) {
    const ms = day + h * 3600000, sun = [Math.cos(l), 0, -Math.sin(l)], t = daylightAt(ms, 47.07, 12.75, sun), u = siteOnEarth(t, 47.07, 12.75), up = Math.asin(u[0] * sun[0] + u[1] * sun[1] + u[2] * sun[2]) / Math.PI * 180;
    assert.ok(t >= ms && t - ms <= 86400000); assert.ok(up > 18 && up < 67, `${up}° at ${new Date(t).toISOString()}`);
    if (h === 12) near(up, l > 0 ? 65 : 19, 4, 'the Sun about noon');
  }
  near(daylightAt(0, 89, 0, [Math.cos(-Math.PI / 2), 0, 1]), 0, 0, 'polar night');
});
