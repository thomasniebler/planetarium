// The one page: Solar system axes inside the galaxy's, the S-stars' orbits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solarToScene, sceneToEq, eqDir } from '../src/galaxy/skymath.js';
import { S_STARS, sStarPosition } from '../src/galaxy/sstars.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

test('the Solar system layer is turned into the galaxy by a proper rotation', () => {
  const X = solarToScene([1, 0, 0]), Y = solarToScene([0, 1, 0]), Z = solarToScene([0, 0, 1]);
  for (const v of [X, Y, Z]) near(Math.hypot(...v), 1, 1e-9, 'unit');
  near(dot(X, Y), 0, 1e-9); near(dot(Y, Z), 0, 1e-9);
  near(dot(cross(X, Y), Z), 1, 1e-9, 'right-handed');
  // the layer's x is the vernal equinox (RA 0, Dec 0); its up is the north pole of the ecliptic (RA 18h, Dec 66.56°)
  near(dot(sceneToEq(X), [1, 0, 0]), 1, 1e-9, 'equinox');
  near(dot(sceneToEq(Y), eqDir(270, 66.5607)), 1, 1e-8, 'ecliptic pole');
  // and the Galactic north pole lies 60.2° from the ecliptic pole
  near(Math.acos(Y[1]) * 180 / Math.PI, 60.19, 0.05, 'ecliptic vs Galactic plane');
});

test('S2 goes round Sgr A* in 16 years, 120 AU from it at closest', () => {
  const s2 = S_STARS.find((s) => s[0] === 'S2');
  const peri = sStarPosition(s2, s2[6]);
  near(peri.P, 16.05, 0.15, 'period');
  near(Math.hypot(...peri.pos), peri.a * (1 - s2[2]), 0.5, 'closest approach');
  near(Math.hypot(...peri.pos), 120, 5, 'about 120 AU');
  const later = sStarPosition(s2, s2[6] + peri.P);
  peri.pos.forEach((x, k) => near(later.pos[k], x, 0.5, 'periodic'));
  // half a period on: the far end of the orbit
  near(Math.hypot(...sStarPosition(s2, s2[6] + peri.P / 2).pos), peri.a * (1 + s2[2]), 1, 'apocentre');
});

test('standing in Würzburg: the Sun is 63.6° high at noon on midsummer day and below the horizon at midnight', async () => {
  const { Sim } = await import('../src/physics.js');
  const { BODIES } = await import('../src/bodies.js');
  const { solarSpec, siteOnEarth } = await import('../src/solar/landing.js');
  const sim = new Sim(BODIES), earth = sim.index.get('Earth');
  const elev = (iso) => {
    const ms = Date.parse(iso); sim.reset((ms - Date.UTC(2000, 0, 1, 12)) / 86400000);
    const s = solarSpec(sim, earth, siteOnEarth(ms));
    return Math.asin(s.sun.dir[1]) * 180 / Math.PI;
  };
  const noon = elev('2026-06-21T11:22:00Z'); // solar noon at 9.95° E
  assert.ok(Math.abs(noon - 63.6) < 0.5, `noon elevation ${noon}`);
  assert.ok(elev('2026-06-21T23:22:00Z') < -10);
  // the Moon is in the sky list, about half a degree wide
  const ms = Date.parse('2026-06-21T11:22:00Z');
  const moon = solarSpec(sim, earth, siteOnEarth(ms)).sky.bodies.find((b) => b.name === 'Moon');
  assert.ok(moon && moon.angularDiameterDeg > 0.48 && moon.angularDiameterDeg < 0.58, `Moon ${moon?.angularDiameterDeg}°`);
});
