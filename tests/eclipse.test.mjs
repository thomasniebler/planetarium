import test from 'node:test';
import assert from 'node:assert/strict';
import { contacts, covered, deltaT, earthAxes, nextEclipse, placeAt, seenFrom, shadowOf, skyOf } from '../src/solar/eclipse.js';
import { eyeGain, viewFrom, DARK } from '../src/surface/eclipse-sky.js';
import { crossing, ECLIPSES, pickEclipse, verdict } from '../src/galaxy/eclipse-chase.js';
import { BODIES, AU_KM } from '../src/bodies.js';
import { Sim } from '../src/physics.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a}, expected ${b} ± ${tol}`);
const J2000 = Date.UTC(2000, 0, 1, 12), away = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));

test('eclipses against NASA: time, place and duration at greatest eclipse', () => {
  // Five Millennium Catalog of Solar Eclipses (Espenak & Meeus), terrestrial time, whole degrees
  for (const [td, lat, lon, seconds, total] of [['1973-06-30T11:38:41Z', 19, 6, 424, true], ['1999-08-11T11:04:09Z', 45, 24, 143, true], ['2017-08-21T18:26:40Z', 37, -88, 160, true],
    ['2024-04-08T18:18:29Z', 25, -104, 268, true], ['2026-08-12T17:47:06Z', 65, -25, 138, true], ['2027-08-02T10:07:50Z', 26, 33, 383, true], ['2028-01-26T15:08:59Z', 3, -52, 627, false]]) {
    const t = Date.parse(td), ms = t - 1000 * deltaT(t), e = nextEclipse(ms - 5 * 86400000), { hit } = shadowOf(skyOf(e.ms)), c = contacts(e.ms, hit.lat, hit.lon);
    near((e.ms - ms) / 1000, 0, 20, `${td} time`); near(hit.lat, lat, 0.7, `${td} latitude`); near(hit.lon, lon, 0.7, `${td} longitude`);
    near((c.to - c.from) / 1000, seconds, 1.5, `${td} duration`); assert.equal(e.total, total);
  }
});

test('the path over the ground against NASA\'s tables', () => {
  // central line: UT, latitude, longitude (degrees and minutes), with the tables' own delta T
  const rows = [['2026-08-12T17:20Z', 71.4, 79, 46.4, -26, 58.9], ['2026-08-12T17:50Z', 71.4, 63, 10.3, -24, 17.2], ['2026-08-12T18:20Z', 71.4, 48, 12.7, -13, 2.9],
    ['2027-08-02T09:00Z', 72.8, 35, 28.4, 3, 49.3], ['2027-08-02T10:00Z', 72.8, 26, 53.1, 31, 0.9], ['2027-08-02T11:00Z', 72.8, 11, 50.9, 49, 46.2]];
  for (const [ut, dt, a, am, o, om] of rows) {
    const extra = dt - deltaT(Date.parse(ut)), { hit } = shadowOf(skyOf(Date.parse(ut) + 1000 * extra));      // the same moment, the Earth turned a little less
    const off = away(placeAt(hit.lat, hit.lon + extra * 15.041 / 3600), placeAt(a + am / 60, (Math.abs(o) + om / 60) * Math.sign(o)));
    assert.ok(off < 21, `${ut}: ${off.toFixed(1)} km off`);
  }
});

test('the simulation carries the Moon through the same eclipse', () => {
  const sim = new Sim(BODIES), e = sim.index.get('Earth'), m = sim.index.get('Moon'), ms = Date.parse('2027-08-02T10:06:37Z');
  sim.reset((ms - J2000) / 86400000 - 0.125, { datedMoons: true });
  for (let k = 0; k < 30; k++) sim.advance(0.125 / 30);
  const A = earthAxes(J2000 + sim.t * 86400000), to = (j) => { const v = [0, 1, 2].map((k) => (sim.pos[3 * j + k] - sim.pos[3 * e + k]) * AU_KM); return A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); };
  const off = away(shadowOf({ sun: to(0), moon: to(m) }).hit.p, shadowOf(skyOf(ms)).hit.p);
  assert.ok(off < 10, `${off} km after three hours`);
  // recorded experiments keep the Moon they have always had
  const a = new Sim(BODIES), b = new Sim(BODIES); a.reset(0); b.reset(9000); near(away([0, 1, 2].map((k) => a.pos[3 * m + k] - a.pos[3 * e + k]), [0, 1, 2].map((k) => b.pos[3 * m + k] - b.pos[3 * e + k])), 0, 1e-12, 'undated Moon');
});

test('how much is covered, and what is left of the light', () => {
  assert.equal(covered(1, 1.05, 3), 0); assert.equal(covered(1, 1.05, 0.02), 1); near(covered(1, 0.9, 0), 0.81, 1e-12, 'ring');
  near(covered(1, 1, 1), 0.391, 0.001, 'half way'); let last = 0;
  for (let d = 2.1; d >= 0; d -= 0.05) { const c = covered(1, 1.03, d); assert.ok(c >= last - 1e-12); last = c; }
  assert.equal(eyeGain(1), 1); assert.ok(DARK * eyeGain(DARK) < 0.1 && 0.5 * eyeGain(0.5) > 0.7);
});

test('from the ground: the shadow comes, covers the Sun, and goes', () => {
  const D = Math.PI / 180;
  for (const q of ECLIPSES) {
    const e = pickEclipse(q.name), c = contacts(e.ms, q.lat, q.lon), u = [Math.cos(q.lat * D) * Math.cos(q.lon * D), Math.sin(q.lat * D), -Math.cos(q.lat * D) * Math.sin(q.lon * D)];
    assert.ok(e.total && c.from && c.to - c.from > 90000 && c.alt > 5, `${q.name} ${(c.to - c.from) / 1000} s, Sun at ${c.alt}°`);
    const at = (s) => viewFrom(skyOf(c.from + 1000 * s), u), a = at(-75), b = at(2), x = crossing(e.ms);
    near(a.lat, q.lat, 1e-9, 'latitude'); near(a.lon, q.lon, 1e-9, 'longitude');
    assert.ok(!a.total && a.share > 0.95 && a.shadow.km > b.shadow.km, q.name); assert.ok(b.total && b.light === DARK, q.name);
    assert.ok(x.from < c.from && x.to > c.to);
    const s = seenFrom(skyOf(c.from), placeAt(q.lat, q.lon)); near(s.inside, 0, 1e-7, 'second contact');
  }
});

test('which eclipse is meant, and what the race was worth', () => {
  assert.equal(pickEclipse('concorde').name, 'Concorde 1973'); assert.equal(pickEclipse().name, ECLIPSES[0].name); assert.equal(pickEclipse('no such thing'), null);
  assert.equal(new Date(pickEclipse('2045-08-12').ms).toISOString().slice(0, 10), '2045-08-12');
  assert.equal(new Date(pickEclipse('next', Date.UTC(2026, 11, 23)).ms).toISOString().slice(0, 10), '2027-02-06');
  assert.match(verdict({ mine: 125, still: 123, drove: 4000, kmS: 0.8 }), /bought you 2\.0 s/); assert.match(verdict({ mine: 120, still: 123, drove: 4000, kmS: 0.8 }), /wrong way/); assert.match(verdict({ mine: 123, still: 123, drove: 10, kmS: 0.8 }), /Try again/);
});
