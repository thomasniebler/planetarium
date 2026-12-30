// Who can see the Earth cross the Sun (src/galaxy/antisolar.js, issue #234)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BAND, PILOT, antisolarPoint, bandStars, closestPassage, count, daysIn, ecliptic, eclDir, eclToEq, inBand, pilotSpan, turn, yearStart } from '../src/galaxy/antisolar.js';
import { RAD, dirToRaDec, eqDir, solarSystemSky } from '../src/galaxy/skymath.js';
import { createModeExits } from '../src/galaxy/mode-exits.js';

const read = (f) => readFileSync(new URL(`../public/sky/${f}`, import.meta.url)), buf = (f) => { const b = read(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const sky = JSON.parse(read('sky.json')), data = { sky, stars: buf('stars.bin'), gaiaMeta: JSON.parse(read('gaia.json')), gaia: buf('gaia.bin') }, stars = bandStars(data);

test('the edge is not decided, on both sides of the band and exactly at its limits', () => {
  for (const s of [1, -1]) {
    for (const [lat, name] of [[0, 'inside'], [0.2599999, 'inside'], [0.26, 'edge'], [0.2600001, 'edge'], [0.264, 'edge'], [0.266, 'edge'], [0.2684999, 'edge'], [0.2685, 'edge'], [0.2685001, 'outside'], [40, 'outside']])
      assert.equal(inBand(s * lat).class, name, `${s * lat}`);
    assert.equal(inBand(s * 0.264).margin, 0); assert.ok(inBand(s * 0.266).margin < 0); assert.ok(inBand(s * 0.262).margin > 0);
  }
});

test('the antisolar point is opposite the Sun of this page, and runs along the ecliptic once a year', () => {
  for (const iso of ['1950-01-01', '2026-03-20', '2026-07-30', '2100-12-31']) {
    const ms = Date.parse(iso), sun = solarSystemSky(ms)[0].dir, p = antisolarPoint(ms);
    assert.ok(Math.abs(sun.reduce((a, x, k) => a + x * p.dir[k], 0) + 1) < 1e-12); assert.ok(Math.abs(p.lat) < 0.03, `${iso}: ${p.lat}`);
  }
  assert.ok(Math.abs(turn(antisolarPoint(Date.parse('2026-03-20T14:46Z')).lon, 180)) < 0.5, 'at the March equinox');
  const e = ecliptic(eclToEq([Math.cos(1), Math.sin(1), 0])); assert.ok(Math.abs(e.lon - 1 / RAD) < 1e-9 && Math.abs(e.lat) < 1e-9);
});

test('Wolf 359 and Van Maanen’s Star are inside, Sirius is not there', () => {
  const wolf = stars.find((s) => s.name === 'Wolf 359'), maanen = stars.find((s) => s.name === "Van Maanen's Star");
  assert.equal(wolf.class, 'inside'); assert.ok(Math.abs(wolf.ly - 7.8) < 0.1); assert.equal(maanen.class, 'inside'); assert.ok(Math.abs(maanen.ly - 13.9) < 0.2);
  assert.ok(!stars.some((s) => s.name === 'Sirius'));
  const sirius = new Float32Array(data.stars, 0, 3); assert.equal(sky.names[0][1], 'Sirius'); assert.equal(inBand(ecliptic([...sirius]).lat).class, 'outside');
});

test('stars near the edge are kept on both sides, and counted apart', () => {
  const n = count(stars), edge = stars.filter((s) => s.class === 'edge');
  assert.equal(n.inside + n.edge, stars.length); assert.ok(edge.some((s) => s.margin > 0) && edge.some((s) => s.margin < 0));
  assert.ok(stars.every((s) => Math.abs(s.lat) <= BAND.outside)); assert.equal(new Set(stars.map((s) => s.id)).size, stars.length);
});

test('the closest passage is the day on which nothing else in the year is closer', () => {
  for (const year of [1950, 2026, 2028, 2100]) for (const s of [stars.find((x) => x.name === 'Wolf 359'), ...stars.filter((_, i) => i % 60 === 0)]) {
    const t = closestPassage(s.lon, year), off = (ms) => Math.abs(turn(s.lon, antisolarPoint(ms).lon)), best = off(t);
    assert.equal(new Date(t).getUTCFullYear(), year);
    for (let d = 0; d < daysIn(year); d++) assert.ok(off(yearStart(year) + d * 864e5) >= best - 1e-6, `${s.id} ${year} day ${d}`);
  }
});

test('the pilot is a span of right ascension with a null result, and names no year', () => {
  const [a, b] = pilotSpan(); assert.ok(turn(b, a) > 14 && turn(b, a) < 17);
  [a, b].forEach((lon, k) => assert.ok(Math.abs(dirToRaDec(eclDir(lon)).ra / 15 - PILOT.raHours[k]) < 1e-6));
  assert.equal(PILOT.found, false); assert.ok(!/20(23|24)/.test(JSON.stringify(PILOT))); assert.ok(eqDir(0, 0)[0] === 1);
});

test('whoever goes elsewhere leaves this view first', () => {
  let closed = 0; const nothing = () => {};
  createModeExits(() => ({ backstage: {}, photon: { end: nothing }, glass: { stop: nothing }, antisolar: { close: () => closed++ } })).outFirst(nothing)();
  assert.equal(closed, 1);
});
