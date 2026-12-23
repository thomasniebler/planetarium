import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACK } from '../src/solar/sun-track.js';
import { ageAt, earthAt, END_GYR, fateOf, milestones, MODEL_TODAY, placeOf, planetsAt, RSUN_AU, START_GYR, sunAt, tidalRate, TODAY_GYR } from '../src/solar/evolution.js';

// rows of the published table (MIST 2.5, 00100M.track.eep): age in years, mass, log L, log Teff, log R
const ROWS = [
  [102111741.28, 0.999996, -0.126403, 3.756386, -0.052714], [932080600.38, 0.999973, -0.096342, 3.758734, -0.042380],
  [6180878699.74, 0.999768, 0.096088, 3.767983, 0.035337], [9887980487.28, 0.999478, 0.320324, 3.759013, 0.165395],
  [10699671912.13, 0.999361, 0.372414, 3.724991, 0.259483], [11494690985.37, 0.997704, 1.756437, 3.649286, 1.102905],
  [11539485229.80, 0.985591, 2.909668, 3.564219, 1.849656], [11543578899.15, 0.961550, 3.357547, 3.519087, 2.163857],
  [11632958895.32, 0.956146, 1.699226, 3.676958, 1.018956], [11657768048.62, 0.955644, 2.145223, 3.638881, 1.318108],
];
test('between the kept rows the Sun is what the published table says', () => {
  for (const [years, mass, logL, logT, logR] of ROWS) {
    const s = sunAt(years / 1e9), near = (a, b, tol, what) => assert.ok(Math.abs(a - b) < tol, `${what} at ${years}: ${a}, table ${b}`);
    near(s.mass, mass, 5e-4, 'mass'); near(Math.log10(s.luminosity * MODEL_TODAY.luminosity), logL, 5e-3, 'log L');
    near(Math.log10(s.tempK), logT, 1e-3, 'log T'); near(Math.log10(s.radiusAU / RSUN_AU), logR, 3e-3, 'log R');
  }
});
test('the table obeys L = 4πR²σT⁴ and its Sun of today is close to ours', () => {
  TRACK.age.forEach((age, i) => assert.ok(Math.abs(TRACK.logL[i] - 2 * TRACK.logR[i] - 4 * (TRACK.logT[i] - Math.log10(5772))) < 0.01, `row ${i}, ${age}`));
  assert.ok(Math.abs(MODEL_TODAY.luminosity - 1) < 0.08 && Math.abs(MODEL_TODAY.radius - 1) < 0.02 && Math.abs(MODEL_TODAY.tempK - 5772) < 70, JSON.stringify(MODEL_TODAY));
  const now = sunAt(TODAY_GYR); assert.equal(now.luminosity, 1); assert.equal(now.radius, 1); assert.ok(now.hz[0] < 1 && now.hz[1] > 1);
});
test('outside the table there is no answer', () => {
  for (const age of [START_GYR - 1e-6, END_GYR + 1e-6, 0, 13, NaN, undefined]) assert.throws(() => sunAt(age), RangeError);
  sunAt(START_GYR); sunAt(END_GYR);
});
test('an independent model agrees while the Sun is quiet (Schröder & Smith 2008, table 1)', () => {
  // hottest on the main sequence at 1.26 times today's light; 10 % more light in about a billion years
  let hot = START_GYR; for (let a = START_GYR; a < 10; a += 0.01) if (sunAt(a).tempK > sunAt(hot).tempK) hot = a;
  assert.ok(Math.abs(sunAt(hot).luminosity - 1.26) < 0.1, `${hot}: ${sunAt(hot).luminosity}`);
  const more = milestones().find((m) => m.label === 'Seas evaporate').age - TODAY_GYR; assert.ok(more > 0.8 && more < 1.3, String(more));
  const giant = sunAt(milestones().find((m) => m.label === 'Red giant').age); assert.ok(giant.radius > 130 && giant.radius < 260); // 256 there: it loses more mass
});
test('slider and age are the same place, both ways, and only go forward', () => {
  let last = -1;
  for (let i = 0; i <= 500; i++) { const a = ageAt(i / 500); assert.ok(a > last); last = a; assert.ok(Math.abs(placeOf(a) - i / 500) < 1e-5); }
  assert.equal(ageAt(0), START_GYR); assert.equal(ageAt(1), END_GYR);
});
test('orbits widen as the Sun loses mass, and a planet once swallowed stays so', () => {
  for (const a of [5, 11.5438, END_GYR]) { const e = earthAt(a); assert.ok(Math.abs(e.a * sunAt(a).mass / sunAt(TODAY_GYR).mass - 1.00000261) < 1e-9); }
  const seen = new Map();
  for (let i = 0; i <= 2000; i++) for (const p of planetsAt(ageAt(i / 2000))) {
    const rank = { orbit: 0, unsure: 1, swallowed: 2 }[p.state]; assert.ok(rank >= (seen.get(p.name) ?? 0), p.name); seen.set(p.name, rank);
    if (p.state !== 'swallowed') assert.ok(sunAt(ageAt(i / 2000)).radiusAU < p.a * (1 - p.e) * 1.002, `${p.name} would be inside the Sun`);
  }
  assert.ok(fateOf('Mercury').at && fateOf('Venus').at); assert.equal(fateOf('Jupiter').withTides, null);
});
test('the estimate of the tides is that of Schröder & Smith', () => {
  // their typical values near the tip of the giant branch: Γ = 3.3e26 N m on Λ = 2.67e40 kg m²/s; the orbit shrinks at 2Γ/Λ
  const sun = { mass: 0.668, luminosity: 2730 / MODEL_TODAY.luminosity, radiusAU: 256 * RSUN_AU, tempK: 2602 }, want = 2 * 3.3e26 / 2.67e40 * 3.15576e7;
  const a = 1.19 / 0.9, got = tidalRate(sun, a, 3.0035e-6); assert.ok(got / want > 0.4 && got / want < 2.5, `${got} against ${want}`);
  assert.equal(tidalRate(sunAt(TODAY_GYR), 1, 3e-6), 0);
});
