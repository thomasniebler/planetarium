import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GALAXIES } from '../src/galaxy/lgmodel.js';
import { eqDir, eqPcToPhysics, eqToScene, sceneToEq, siderealDeg, skyFrame, frameDir, frameAzAlt, solarSystemSky, dirToRaDec,
  temperatureFromBV, apparentMag, gammaOf, dopplerFactor, aberratedCos, dopplerMag, aberrateView, BETA_MAX } from '../src/galaxy/skymath.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
const sep = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;

test('catalogue coordinates land where the galaxy model puts things', () => {
  // Andromeda: RA/Dec and 770 kpc must give the Galactocentric position used by the simulation (van der Marel 2012)
  const m31 = GALAXIES.find((g) => g.key === 'M31');
  const p = eqPcToPhysics(eqDir(m31.sky.ra, m31.sky.dec).map((x) => x * 770e3));
  p.forEach((x, k) => near(x, m31.pos[k], 1.5, 'M31'));
  // Sagittarius A* at 8.2 kpc is the centre of the Milky Way model
  const c = eqPcToPhysics(eqDir(266.41684, -29.00781).map((x) => x * 8200));
  near(Math.hypot(...c), 0, 0.05, 'Sgr A*');
  // the north Galactic pole is "up" in the scene
  const up = eqToScene(eqDir(192.85948, 27.12825));
  near(up[1], 1, 1e-6, 'pole');
  sceneToEq(up).forEach((x, k) => near(x, eqDir(192.85948, 27.12825)[k], 1e-9));
});

test('sidereal time and the horizon frame', () => {
  near(siderealDeg(Date.UTC(2000, 0, 1, 12)), 280.4606, 1e-3, 'GMST at J2000');
  // Polaris stands at the latitude of the place, due north, whatever the hour
  const f = skyFrame({ lat: 49.79, lon: 9.94, ms: Date.UTC(2026, 11, 16, 21) });
  const a = frameAzAlt(f, eqDir(37.95, 89.264));
  near(a.alt, 49.79, 0.8, 'Polaris altitude');
  assert.ok(a.az < 2 || a.az > 358, `Polaris azimuth ${a.az}`);
  // east is where the sky comes up: a star on the celestial equator, six hours east of the meridian, is on the horizon
  const lst = siderealDeg(Date.UTC(2026, 11, 16, 21), 9.94), rising = frameAzAlt(f, eqDir(lst + 90, 0));
  near(rising.alt, 0, 1e-6); near(rising.az, 90, 1e-6);
  const d = frameDir(f, 123, 34), back = frameAzAlt(f, d);
  near(back.az, 123, 1e-9); near(back.alt, 34, 1e-9);
  // without a place the pole is up and azimuth runs against right ascension
  const r = dirToRaDec(frameDir(skyFrame(null), 30, 10));
  near(r.ra, 330, 1e-9); near(r.dec, 10, 1e-9);
});

test('Sun and planets from Earth', () => {
  // March equinox 2026 (20 March, 14:46 UTC): the Sun is at RA 0, Dec 0
  const eq = solarSystemSky(Date.UTC(2026, 2, 20, 14, 46))[0];
  assert.ok(sep(eq.dir, eqDir(0, 0)) < 0.5, `Sun at equinox off by ${sep(eq.dir, eqDir(0, 0))}°`);
  near(eq.dist, 0.996, 0.01);
  // Jupiter at opposition on 10 January 2026, in Gemini (RA 7h 28m, Dec +22.0°)
  const jup = solarSystemSky(Date.UTC(2026, 0, 10, 9)).find((b) => b.name === 'Jupiter');
  assert.ok(sep(jup.dir, eqDir(112.0, 22.0)) < 1.5, `Jupiter off by ${sep(jup.dir, eqDir(112.0, 22.0))}°`);
});

test('star temperatures and magnitudes', () => {
  near(temperatureFromBV(0.656), 5780, 150, 'the Sun');
  assert.ok(temperatureFromBV(-0.2) > 12000 && temperatureFromBV(1.6) < 3900);
  near(apparentMag(4.83, 10), 4.83, 1e-12);
  near(apparentMag(1.454, 2.6371), -1.44, 0.01, 'Sirius');
});

test('special relativity of the spaceship view', () => {
  near(gammaOf(BETA_MAX), 70.71, 0.01, 'Lorentz factor at 0.9999 c');
  // straight ahead and straight behind: the classic Doppler factors, and no change of direction
  near(dopplerFactor(0.6, 1), 2, 1e-12); near(dopplerFactor(0.6, -1), 0.5, 1e-12);
  near(aberratedCos(0.6, 1), 1, 1e-12); near(aberratedCos(0.6, -1), -1, 1e-12);
  // light arriving from the side at rest is seen from cos = beta ahead; half the sky fits into that cone
  near(aberratedCos(0.9, 0), 0.9, 1e-12);
  // the view-space helper agrees with the scalar formula and keeps the distance
  const v = aberrateView({ x: 3, y: 0, z: 4 }, 0.5); // a star behind and to the side (flying along -z)
  near(Math.hypot(v.x, v.y, v.z), 5, 1e-12);
  near(-v.z / 5, aberratedCos(0.5, -0.8), 1e-12);
  // at rest nothing changes; a sun-like star ahead brightens at moderate speed and fades again when its light has been
  // shifted beyond the visible; behind the ship it only gets fainter
  near(dopplerMag(1, 5800), 0, 1e-9);
  assert.ok(dopplerMag(dopplerFactor(0.3, 1), 5800) < -0.3);
  // at 0.9999c a Sun-like star ahead is shifted far into the X-rays: V band sits on the
  // Rayleigh-Jeans tail, 2784x more surface brightness but a 20000x smaller solid angle
  near(dopplerMag(dopplerFactor(BETA_MAX, 1), 5800), 2.14, 0.02);
  assert.ok(dopplerMag(dopplerFactor(0.5, -1), 5800) > 2);
});

test('the built catalogue holds the sky people look for', () => {
  const dir = new URL('../public/sky/', import.meta.url);
  const meta = JSON.parse(readFileSync(new URL('sky.json', dir)));
  const bin = readFileSync(new URL('stars.bin', dir));
  const N = meta.stars.n;
  assert.equal(bin.length, 15 * N);
  assert.equal(meta.constellations.length, 89); // 88 constellations; Serpens comes as head and tail
  const pos = new Float32Array(bin.buffer, bin.byteOffset, 3 * N);
  const star = (name) => { const s = meta.names.find((n) => n[1] === name); assert.ok(s, name); return [pos[3 * s[0]], pos[3 * s[0] + 1], pos[3 * s[0] + 2]]; };
  near(Math.hypot(...star('Alpha Centauri')) * 3.2616, 4.32, 0.1, 'Alpha Centauri, light-years');
  near(Math.hypot(...star('Proxima Centauri')) * 3.2616, 4.23, 0.05);
  // Orion's figure runs through Betelgeuse and Rigel
  const ori = meta.constellations.find((c) => c.id === 'Ori'), inOri = new Set(ori.lines.flat());
  for (const n of ['Betelgeuse', 'Rigel', 'Alnilam']) assert.ok(inOri.has(meta.names.find((s) => s[1] === n)[0]), n);
  const pillars = meta.dsos.find((o) => o.name === 'Pillars of Creation'), eagle = meta.dsos.find((o) => o.key === 'm16');
  assert.ok(sep(eqDir(pillars.ra, pillars.dec), eqDir(eagle.ra, eagle.dec)) < 0.3);
  for (const o of meta.dsos) if (o.photo) assert.ok(meta.photos.some((p) => p.key === o.photo), o.name);
  assert.ok(meta.galaxies.length > 300 && meta.globulars.length > 150);
});
