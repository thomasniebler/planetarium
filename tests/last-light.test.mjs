// The bench at the end of time: when which star goes out, the clock on the bench, and the switch
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANG_SECONDS, BLOWS, COOLS, FADES, LINES, SHEDS, SUN_T, T0, T_END, T_LAST, U_END, U_LAST, U_SUN, createNight, epochAt, eyes, fateOf, goesOut, lifetime, lineAt, lot, placeAt, starOf, sunThen, unborn, yearsText } from '../src/galaxy/last-light.js';
import { END_GYR, TODAY_GYR } from '../src/solar/evolution.js';

const near = (a, b, share, what) => assert.ok(Math.abs(a - b) <= share * Math.abs(b), `${what}: ${a}, expected about ${b}`);

test('masses from brightness and colour come out near the measured ones', () => {
  near(starOf(4.83, 5772).mass, 1, 0.1, 'Sun'); near(starOf(1.42, 9940).mass, 2.06, 0.2, 'Sirius A');
  near(starOf(15.53, 3000).mass, 0.122, 0.25, 'Proxima'); near(starOf(13.24, 3200).mass, 0.16, 0.25, 'Barnard’s Star');
  assert.equal(starOf(11.2, 25000).end, COOLS); assert.equal(starOf(-5.85, 3500).end, BLOWS); assert.equal(starOf(4.83, 5772).end, SHEDS); assert.equal(starOf(15.53, 3000).end, FADES);
});

test('small stars last longest, up to about ten trillion years', () => {
  assert.equal(lifetime(1), 1e10); near(lifetime(0.122), 4.5e12, 0.15, 'Proxima'); near(Math.log10(lifetime(0.08)), 13, 0.03, 'the smallest');
  let was = Infinity; for (const m of [0.08, 0.2, 0.5, 1, 2, 8, 20]) { assert.ok(lifetime(m) < was); was = lifetime(m); }
  for (let i = 0; i < 200; i++) assert.ok(goesOut(starOf(-6 + 0.11 * i, 3000 + 60 * i), lot(i)) < T_LAST);
});

test('stars that are known better do not go by the lot', () => {
  assert.equal(fateOf('Betelgeuse', -5.85, 3500, 0.9).T, 5.15);
  assert.equal(fateOf('Sirius', 1.42, 9940, 0.1).T, fateOf('Sirius', 1.42, 9940, 0.9).T);
});

test('all that is born later is gone before the last star', () => {
  for (const s of unborn(1700)) { assert.ok(s.birth > 8 && s.birth < s.T && s.T < 13.63, `${s.birth} ${s.T}`); assert.ok(Math.abs(Math.hypot(...s.dir) - 1) < 1e-9); }
});

test('time never stands still or runs back, and the slider finds every moment again', () => {
  let was = -1; for (let u = 0; u <= U_END; u += 0.05) { const T = epochAt(u); assert.ok(T >= was, `${u}`); was = T; }
  assert.equal(epochAt(0), T0); assert.equal(epochAt(U_END), T_END); assert.ok(Math.abs(epochAt(U_LAST) - T_LAST) < 1e-9);
  for (const T of [6, 9, 9.845, 11, 13.9]) assert.ok(Math.abs(epochAt(placeAt(T)) - T) < 1e-3, `${T}`);
});

test('the Sun lives as long as its model says, and is a giant at the end', () => {
  near(10 ** SUN_T, (END_GYR - TODAY_GYR) * 1e9, 1e-9, 'end');
  near(sunThen(0).radiusAU, 0.00465, 0.05, 'today'); assert.ok(Math.max(...Array.from({ length: 200 }, (_, i) => sunThen(U_SUN - 0.02 - i * 0.05).radiusAU)) > 0.5); assert.equal(sunThen(U_SUN), null);
});

test('words and numbers', () => {
  assert.equal(yearsText(5), '100 thousand'); assert.equal(yearsText(6), '1.0 million'); assert.equal(yearsText(Math.log10(7.1e9)), '7.1 billion'); assert.equal(yearsText(14), '100 trillion');
  assert.equal(lineAt(T0), 0); assert.equal(lineAt(T_END), LINES.length - 1); LINES.forEach(([T], i) => assert.equal(lineAt(T), i));
  assert.ok(eyes(13) > eyes(6));
});

test('the switch: off and on again, and after the last star a new universe', () => {
  const heard = [], n = createNight({ on: (w) => heard.push(w) });
  n.step(1); assert.equal(n.flip(), 'off'); assert.equal(n.lit, false); n.step(1); assert.equal(n.flip(), 'on'); assert.equal(n.phase, 'run'); near(n.u, 2, 1e-9, 'time went on');
  n.seek(U_LAST - 0.5); n.step(1); assert.deepEqual(heard, ['off', 'on', 'last']);
  assert.equal(n.flip(), 'off'); assert.equal(n.phase, 'dark', 'also for whoever is quick');
  assert.equal(n.flip(), 'bang'); assert.equal(n.flip(), null); assert.equal(n.seek(3), false);
  n.step(BANG_SECONDS + 0.1); assert.equal(n.phase, 'run'); assert.equal(n.u, 0); assert.equal(n.playing, false); assert.equal(heard.at(-1), 'again');
});

test('whoever leaves the light off until the end sits in the dark, not in a trap', () => {
  const n = createNight(); n.seek(U_LAST - 1); n.flip(); for (let i = 0; i < 20; i++) n.step(1);
  assert.equal(n.phase, 'dark'); assert.equal(n.flip(), 'bang');
  const m = createNight(); m.seek(U_END); assert.equal(m.phase, 'over'); m.play(true); assert.equal(m.u, 0); assert.equal(m.phase, 'run');
});
