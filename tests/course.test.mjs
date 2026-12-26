import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, courseOf, createTrack, createRace, along, clock, verdict, PENALTY, RING } from '../src/game/course.js';
const R = 3.39e6, from = { U: [1, 0, 0], F: [0, 1, 0] }, base = (U, h) => U.map((v) => v * (R + h));
const len = (a) => Math.hypot(...a), sub = (a, b) => a.map((v, k) => v - b[k]);

test('a step along the globe has its length, and left is left', () => {
  const a = along(from, 0, 1000, R), b = along(from, 0.5, 1000, R); assert.ok(Math.abs(Math.acos(a.U[0]) * R - 1000) < 0.1);
  assert.ok(Math.abs(a.U.reduce((s, v, k) => s + v * a.F[k], 0)) < 1e-9); assert.ok(b.U[2] > a.U[2], 'up is +x and ahead is +y: +z is to the left');
});
test('the track stays in a winding valley', () => {
  // y: along, z: across, metres; the floor of the valley swings from side to side
  const mid = (y) => 900 * Math.sin(y / 3200), probe = (U) => { const y = U[1] * R, z = U[2] * R; return { h: Math.min(1500, ((z - mid(y)) / 14) ** 2 / 4), wet: false }; };
  const c = { ...COURSES[0], follow: 'valley' }, t = createTrack({ from, R, probe, course: c, base }); let g, n = 0, was = null;
  while ((g = t.next())) { n++; const d = Math.abs(g.U[2] * R - mid(g.U[1] * R)); assert.ok(d < 420, `gate ${n} is ${Math.round(d)} m beside the middle`); assert.ok(len(g.P) - R > c.clear - 1); if (was) assert.ok(Math.abs(len(sub(g.P, was.P)) - c.step) < 0.35 * c.step); was = g; }
  assert.equal(n, c.gates); assert.equal(t.next(), null);
});
test('and on a winding river', () => {
  const mid = (y) => 260 * Math.sin(y / 900), probe = (U) => ({ h: 0, wet: Math.abs(U[2] * R - mid(U[1] * R)) < 65 }), c = courseOf('main'), t = createTrack({ from, R, probe, course: c, base }); let g, wet = 0;
  while ((g = t.next())) wet += probe(g.U).wet; assert.ok(wet >= c.gates - 1, `${wet} of ${c.gates}`);
});
test('the clock runs from the first gate to the last, a miss costs time', () => {
  const gate = (i) => ({ P: [0, 1000 * (i + 1), 0], F: [0, 1, 0], r: RING }), race = createRace({ total: 3 }), got = []; let y = 0;
  for (let i = 0; i < 400 && !race.state.done; i++) { const e = race.update([y > 1500 && y < 2500 ? 80 : 0, y, 0], gate(race.state.gate), 0.1); if (e) got.push(e); y += 13; }
  assert.deepEqual(got.map((e) => e.what), ['start', 'miss', 'end']); const t = 2000 / 130; assert.ok(Math.abs(got[2].time - t - PENALTY) < 0.11, String(got[2].time)); assert.equal(got[2].missed, 1);
  assert.equal(race.update([0, 0, 0], gate(0), 0.1), null);
});
test('the time does not depend on how many pictures a second there are', () => {
  for (const dt of [0.005, 0.033, 0.1]) {
    const race = createRace({ total: 14 }); let y = 0, end = null; for (let i = 0; i < 1e5 && !end; i++) { const e = race.update([0, y, 0], { P: [0, 1000 * (race.state.gate + 1), 0], F: [0, 1, 0], r: RING }, dt); if (e?.what === 'end') end = e; y += 137 * dt; }
    assert.ok(Math.abs(end.time - 13000 / 137) < 1e-6, `${dt}: ${end.time}`);
  }
});
test('flying backwards through a gate counts for nothing', () => {
  const race = createRace({ total: 2 }), g = { P: [0, 0, 0], F: [0, 1, 0], r: RING }; race.update([0, 10, 0], g, 0.1); assert.equal(race.update([0, -10, 0], g, 0.1), null); assert.equal(race.update([0, 5, 0], g, 0.1).what, 'start');
});
test('words and numbers', () => { assert.equal(clock(83.27), '1:23.3'); assert.match(verdict({ time: 50, missed: 0, total: 9, best: 60 }), /10\.0 s/); assert.equal(courseOf('nowhere'), null); });
