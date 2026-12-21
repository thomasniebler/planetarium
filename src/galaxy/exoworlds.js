// What the planets of other stars might be like to stand on. Measured, for most of them: the orbit, and the size or
// the mass; for some the temperature they would have (equilibrium temperature, as if they had no air). Nothing at
// all is known about their surfaces, air or life, so all of that is made up here, though in keeping with what is known:
//  - size: below ~1.6 Earth radii planets are rocky; above it most have thick gas envelopes (mini-Neptunes, giants).
//  - temperature: from the star's luminosity and the orbit, T ≈ 278 K · L^¼ / √a (Earth-like reflectivity).
//  - rocky and hotter than ~1000 K: lava worlds; 400–1000 K: scorched deserts; in the habitable zone: oceans, land
//    with plants (coloured by the star's light: green under a Sun-like star, dark and purple under a red dwarf), and
//    a few cities that cover the whole planet; colder: ice.
// Every choice is drawn from a random number seeded by the planet's name, so a planet is the same every visit.
import { habitableZone } from './planetmath.js';

const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; };
const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
export const planetName = (sys, p) => `${sys.name} ${p[0]}`;

// radius from mass and back (Earth units), roughly after Chen & Kipping 2017
export const radiusFromMass = (m) => (m < 2 ? Math.pow(m, 0.28) : m < 130 ? 0.81 * Math.pow(m, 0.59) : 11);
export const massFromRadius = (r) => (r < 1.25 ? Math.pow(r, 3.6) : r < 11 ? Math.pow(r / 0.81, 1 / 0.59) : 300);

export function equilibriumK(sys, p) {
  if (p[6]) return p[6];
  if (!p[1] || !(sys.lum > 0)) return null;
  return 278 * Math.pow(sys.lum, 0.25) / Math.sqrt(p[1]);
}

// The planets that are whole-planet cities: among the rocky ones in a habitable zone, the six with the lowest hash
// (so the choice is arbitrary but fixed). An invention, like everything else about their surfaces.
export function cityWorlds(systems) {
  const cand = [];
  for (const sys of systems) {
    const hz = habitableZone(sys.lum);
    for (const p of sys.planets) {
      const r = p[4] ?? (p[5] ? radiusFromMass(p[5]) : null), T = equilibriumK(sys, p);
      if (!r || r > 1.7 || !hz || !p[1] || p[1] < hz[0] * 0.9 || p[1] > hz[1] * 1.1 || !T || T > 360) continue;
      cand.push([hash(`city ${planetName(sys, p)}`)(), planetName(sys, p)]);
    }
  }
  return new Set(cand.sort((a, b) => a[0] - b[0]).slice(0, 6).map((c) => c[1]));
}

// the colour plants would take under a star of this temperature (they use the light there is the most of)
function plantTint(teff, rnd) {
  if (teff > 5300) return mix([0.16, 0.42, 0.12], [0.3, 0.45, 0.1], rnd());
  if (teff > 3900) return mix([0.5, 0.42, 0.1], [0.62, 0.3, 0.08], rnd());
  return mix([0.32, 0.08, 0.38], [0.12, 0.05, 0.12], rnd());
}

// sys: an exo.json system; p: one of its planets; cities: from cityWorlds
export function worldOf(sys, p, cities) {
  const name = planetName(sys, p), rnd = hash(name);
  const r = p[4] ?? (p[5] ? radiusFromMass(p[5]) : 1), m = p[5] ?? massFromRadius(r);
  const T = equilibriumK(sys, p) ?? 250, teff = sys.teff ?? 5000, hz = habitableZone(sys.lum);
  const inHz = hz && p[1] && p[1] >= hz[0] && p[1] <= hz[1];
  const g = 9.81 * m / (r * r);
  const w = { name, radiusEarth: r, massEarth: m, g, tempK: T, pressureBar: 0, life: { aliens: 0, wise: 0, cityDensity: 0 }, clouds: false, lights: false, ring: null };
  const tint = (base, spread = 0.25) => base.map((x) => Math.max(0, Math.min(1, x + (rnd() - 0.5) * spread)));
  if (r >= 1.7) { // a thick gas envelope: no ground at all
    w.kind = 'gas'; w.pressureBar = 1;
    w.tex = T > 900 ? 'exo_hotgas' : r < 6 ? 'exo_icegiant' : 'exo_gas';
    w.tint = T > 900 ? tint([0.45, 0.12, 0.08]) : r < 6 ? tint([0.4, 0.6, 0.85], 0.35) : tint([0.75, 0.6, 0.42], 0.4);
    w.colors = { ground: w.tint, ground2: w.tint.map((x) => x * 0.75), sky: T > 900 ? [0.6, 0.25, 0.1] : mix(w.tint, [0.5, 0.65, 0.9], 0.5), haze: w.tint };
    if (r > 6 && rnd() < 0.3) w.ring = { inner: 1.3 + 0.3 * rnd(), outer: 2.0 + 0.6 * rnd(), style: rnd() < 0.5 ? 0 : 1 };
    // hot gas giants are hot at the 1-bar level as well; cold ones somewhat warmer than T (they glow from inside)
    w.tempK = T > 900 ? T : T * 1.2;
  } else if (cities.has(name) || p[9] === 'city') {
    w.kind = 'city'; w.tex = 'exo_city'; w.tint = tint([0.5, 0.52, 0.56], 0.1); w.lights = true; w.pressureBar = 1; w.tempK = Math.max(T, 270) + 15;
    w.colors = { ground: [0.42, 0.43, 0.46], ground2: [0.3, 0.31, 0.34], sky: mix([0.4, 0.55, 0.85], starColour(teff), 0.3), haze: [0.6, 0.65, 0.75] };
    w.life = { aliens: 0, wise: 8 + Math.floor(rnd() * 5), cityDensity: 0.7 + 0.3 * rnd() };
  } else if (T > 1000) {
    w.kind = 'lava'; w.tex = 'exo_lava'; w.tint = tint([0.2, 0.17, 0.15], 0.1); w.pressureBar = rnd() < 0.5 ? 0 : 0.01;
    w.colors = { ground: [0.15, 0.13, 0.12], ground2: [0.9, 0.35, 0.05], sky: w.pressureBar ? [0.35, 0.12, 0.05] : null, haze: [0.8, 0.3, 0.1] };
  } else if (T > 400 || (T > 320 && !(inHz && T < 350))) {
    w.kind = 'desert'; w.tex = 'exo_desert'; w.tint = tint([0.7, 0.45, 0.28], 0.35); w.pressureBar = rnd() < 0.5 ? 0 : 0.05 + rnd() * 3;
    w.colors = { ground: w.tint, ground2: w.tint.map((x) => x * 0.7), sky: w.pressureBar ? mix(w.tint, [0.9, 0.8, 0.6], 0.4) : null, haze: w.tint };
  } else if (inHz ? T > 170 : T > 200) {
    const ocean = rnd() < 0.3;
    w.kind = ocean ? 'ocean' : 'terran'; w.tex = ocean ? 'exo_ocean' : 'exo_terran'; w.clouds = true;
    w.tint = plantTint(teff, rnd); w.pressureBar = 0.5 + rnd() * (ocean ? 4 : 2.5); w.tempK = T + 15 + 20 * w.pressureBar; // a greenhouse
    w.colors = { ground: w.tint, ground2: mix(w.tint, [0.45, 0.38, 0.28], 0.6), sky: mix([0.35, 0.55, 0.9], starColour(teff), 0.35), haze: [0.7, 0.78, 0.9] };
    w.life = { aliens: ocean ? 6 + Math.floor(rnd() * 6) : 15 + Math.floor(rnd() * 20), wise: 0, cityDensity: 0 };
  } else {
    w.kind = 'ice'; w.tex = 'exo_ice'; w.tint = tint([0.8, 0.85, 0.92], 0.15); w.pressureBar = rnd() < 0.3 ? 0.01 + rnd() * 0.5 : 0;
    w.colors = { ground: w.tint, ground2: w.tint.map((x) => x * 0.75), sky: w.pressureBar ? [0.4, 0.5, 0.7] : null, haze: [0.6, 0.7, 0.85] };
    if (T > 150 && rnd() < 0.25) w.life = { aliens: 3 + Math.floor(rnd() * 5), wise: 0, cityDensity: 0 }; // hardy things under the ice
  }
  return w;
}

// a star's colour, roughly (enough for the tint of the sky)
export function starColour(teff) {
  const t = Math.max(2000, Math.min(12000, teff));
  if (t < 6600) return [1, Math.min(1, 0.39 * Math.log(t / 100) - 0.63), t < 2000 ? 0 : Math.max(0, Math.min(1, 0.54 * Math.log(t / 100 - 10) - 1.2))];
  return [Math.min(1, 1.29 * Math.pow(t / 100 - 60, -0.133)), Math.min(1, 1.13 * Math.pow(t / 100 - 60, -0.0755)), 1];
}
