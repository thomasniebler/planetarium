import { ageGyr, comovingMpc, temperatureK } from '../src/galaxy/cosmology.js';
import { test } from 'node:test';
import { bend, hoverDilation, shadowAngle, SGR_A } from '../src/galaxy/blackhole.js';
import { planetClass, habitableZone, ellipsePoint } from '../src/galaxy/planetmath.js';
import { lookback, travelYears, supernovaMag, brightnessWords } from '../src/galaxy/timetravel.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GALAXIES } from '../src/galaxy/lgmodel.js';
import { eqDir, eqPcToPhysics, eqToScene, sceneToEq, siderealDeg, skyFrame, frameDir, frameAzAlt, solarSystemSky, dirToRaDec,
  temperatureFromBV, apparentMag, gammaOf, dopplerFactor, aberratedCos, dopplerMag, aberrateView, BETA_MAX, G_LY, rocketPhi, rocketStep, solarSystemOrbits } from '../src/galaxy/skymath.js';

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

test('the relativistic rocket: one g of thrust', () => {
  near(G_LY, 9.80665 * 3.15576e7 / 299792458, 1e-3);
  // fly 10 Earth years at 1 g in small steps, the way the ship does, and compare with the textbook closed forms
  let phi = 0, ship = 0, ly = 0;
  const dt = 1e-3;
  for (let k = 0; k < 10000; k++) { phi = rocketPhi(phi, G_LY, dt); ship += dt / Math.cosh(phi); ly += Math.tanh(phi) * dt; }
  near(Math.cosh(phi), Math.hypot(1, G_LY * 10), 1e-6);        // Lorentz factor 10.37
  near(ship, Math.asinh(G_LY * 10) / G_LY, 2e-3);              // 2.94 years on board
  near(ly, (Math.hypot(1, G_LY * 10) - 1) / G_LY, 2e-3);       // 9.08 light-years
  near(rocketPhi(rocketPhi(0, G_LY, 3), -G_LY, 3), 0, 1e-9);   // braking as long as pushing brings it to rest
});

test('light travel time: looking back, and a supernova light curve', () => {
  assert.equal(lookback(57, 2026).when, 'the year 1969');
  assert.match(lookback(57, 2026).what, /Moon/);
  assert.equal(lookback(2600, 2026).when, '575 BC');
  assert.match(lookback(6.6e7).what, /dinosaurs/);
  assert.match(lookback(2.5e6).when, /2\.5 million years ago/);
  assert.equal(supernovaMag(-1), Infinity);                       // nothing before the flash
  near(supernovaMag(20), -17.4, 0.2);                             // plateau of a type II-P
  near(supernovaMag(225) - supernovaMag(125), 0.98, 1e-9);        // cobalt-56: 0.98 mag per 100 days
  // Betelgeuse (168 pc) on the plateau: about magnitude −11, between Venus and the full Moon
  const m = supernovaMag(20) + 5 * Math.log10(168 / 10);
  near(m, -11.3, 0.3);
  assert.match(brightnessWords(m), /Venus/);
});

test('black hole: light bending, shadow and clocks', () => {
  near(SGR_A.rsKm, 1.27e7, 1e5);                                   // 12.7 million km for 4.3 million solar masses
  // far from the hole light is bent by 4GM/(c² b) = 2 r_s / b (Einstein 1915), slightly more closer in
  near(bend(300) * 300 / 2, 1, 0.02);
  near(bend(50) * 50 / 2, 1.03, 0.03);
  // light aimed closer than (3√3/2) r_s = 2.598 r_s is caught: that is the edge of the shadow
  assert.equal(bend(2.55, 0.01), null);
  assert.notEqual(bend(2.65, 0.01), null);                         // just outside it swings round the hole and escapes
  near(shadowAngle(1000) * 1000, 2.598, 0.005);                    // seen from afar: 2.6 r_s in radius
  near(shadowAngle(1.5), Math.PI / 2, 1e-9);                       // at the photon sphere: exactly half the sky
  assert.ok(shadowAngle(1.05) > 2.5);                              // just above the horizon: almost all of it
  near(hoverDilation(4 / 3), 2, 1e-9);                             // hovering at 4/3 r_s, clocks run at half speed
});

test('planets: orbits, habitable zone, kinds', () => {
  const hz = habitableZone(1);
  assert.ok(hz[0] < 1 && hz[1] > 1 && hz[0] > 0.72 && hz[1] < 1.52);   // Earth inside; Venus and Mars outside
  const trappist = habitableZone(0.000553);                            // TRAPPIST-1: planet e (0.029 AU) is inside
  assert.ok(trappist[0] < 0.029 && trappist[1] > 0.029 && trappist[0] > 0.016);
  assert.equal(planetClass(1, null).label, 'rocky planet');
  assert.equal(planetClass(11.2, null).label, 'gas giant');
  assert.equal(planetClass(null, 318).label, 'gas giant');             // Jupiter by mass
  // a Kepler ellipse: nearest and farthest point, and the star in the focus
  const peri = ellipsePoint(2, 0.5, 0), apo = ellipsePoint(2, 0.5, Math.PI);
  near(peri[0], 1, 1e-9); near(apo[0], -3, 1e-9);
  // the Sun's planets today: Earth one AU out, and every orbit closes on itself
  const sol = solarSystemOrbits(Date.UTC(2026, 11, 16));
  const earth = sol.find((p) => p.name === 'Earth');
  near(Math.hypot(...earth.pos), 0.984, 0.003);                        // mid-December: close to perihelion
  for (const p of sol) assert.ok(Math.abs(Math.hypot(...p.orbit[0]) - Math.hypot(...p.orbit[95])) < 0.2 * p.a);
  assert.equal(sol.length, 8);
});

test('cosmology: age, distances and temperature of the expanding universe', () => {
  near(ageGyr(1), 13.79, 0.1);                                         // today
  near(ageGyr(1 / 1091) * 1e6, 372, 15);                               // the microwave background: about 370,000 years
  near(comovingMpc(1090), 13890, 150);                                 // … which is 45 billion light-years away by now
  near(comovingMpc(0.1), 432, 6);
  near(temperatureK(1090), 2974, 5);                                   // as hot as a glowing ember
  assert.ok(ageGyr(0.5) < ageGyr(0.9));
});

test('VR: the eyes sit in the scene where the headset says, scaled', async () => {
  const THREE = await import('three');
  const { eyeMatrix } = await import('../src/galaxy/vr.js');
  const camPos = new THREE.Vector3(10, 20, 30), camQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const eye = { position: { x: 0.032, y: 0, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } };
  const m = eyeMatrix(new THREE.Matrix4(), camPos, camQuat, eye, 100);
  const p = new THREE.Vector3().setFromMatrixPosition(m);
  near(p.x, 10, 1e-9); near(p.y, 20, 1e-9); near(p.z, 30 - 3.2, 1e-9);   // the camera looks along -x after the turn: its right is -z
  near(m.determinant(), 1, 1e-9);                                       // rigid: no scaling sneaks into the view
  const mono = new THREE.Vector3().setFromMatrixPosition(eyeMatrix(new THREE.Matrix4(), camPos, camQuat, eye, 0));
  near(mono.distanceTo(camPos), 0, 1e-12);                              // scale 0: both eyes in one place, only turning is left
});

test('rocket step: distance and clocks are exact however long the step', () => {
  // one 100-year step at 1 g from rest: 5.16 years pass on board (not the 0.97 the final speed alone would give)
  const big = rocketStep(0, G_LY, 100);
  near(big.shipYears, Math.asinh(100 * G_LY) / G_LY, 1e-9); near(big.shipYears, 5.16, 0.01);
  near(big.ly, (Math.sqrt(1 + (100 * G_LY) ** 2) - 1) / G_LY, 1e-9);
  // the same journey in a thousand small steps arrives at the same numbers
  let phi = 0, ly = 0, ship = 0;
  for (let k = 0; k < 1000; k++) { const s = rocketStep(phi, G_LY, 0.1); phi = s.phi; ly += s.ly; ship += s.shipYears; }
  near(phi, big.phi, 1e-9); near(ly, big.ly, 1e-6); near(ship, big.shipYears, 1e-9);
  // braking for longer than it takes: the ship stops, and the clocks stop with it
  const stop = rocketStep(big.phi, -G_LY, 500);
  assert.equal(stop.phi, 0); near(stop.earthYears, 100, 1e-9); near(stop.ly, big.ly, 1e-9); near(stop.shipYears, big.shipYears, 1e-9);
  // at the engine's limit it coasts
  const capped = rocketStep(0, G_LY, 10, 1);
  assert.equal(capped.phi, 1); near(capped.earthYears, 10, 1e-12);
  near(capped.ly, (Math.cosh(1) - 1) / G_LY + Math.tanh(1) * (10 - Math.sinh(1) / G_LY), 1e-9);
});

test('lookback: round millions keep their zeros', () => {
  assert.equal(lookback(100e6).when, '100 million years ago');
  assert.equal(lookback(200e6).when, '200 million years ago');
  assert.equal(lookback(2.5e6).when, '2.5 million years ago');
  assert.equal(lookback(65.04e6).when, '65 million years ago');
});

test('light from very far away is younger than the distance of today, and never older than the universe', () => {
  assert.equal(travelYears(2.5e6), 2.5e6);                          // near by nothing changes
  near(travelYears(1e8) / 1e8, 1, 0.005);                           // and there is no step where the correction begins
  near(travelYears(2.62e10) / 1e9, 12.6, 0.1);                      // redshift 5: 26 billion light-years today, 12.6 billion years on the way
  let before = 0; for (let d = 1e8; d < 4.6e10; d *= 1.1) { const t = travelYears(d); assert.ok(t > before && t < 13.8e9, `${d}`); before = t; }
  assert.equal(travelYears(6e10), Infinity);                        // nothing from there has arrived yet
  assert.doesNotMatch(lookback(travelYears(6e10)).when, /Infinity|NaN/);
});
