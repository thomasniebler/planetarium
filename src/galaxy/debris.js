// What else goes round other stars: belts of small bodies, a far cloud of comets, and moons.
// Measured for eleven stars here: the belts in MEASURED were imaged by ALMA (more are known, see Matrà et al. 2025). How they are turned in space here follows
// the planets' plane, not the measurement. No moon of a planet outside the Solar system is confirmed, so all moons and all
// other belts are invented, seeded by the star's name, and marked as such wherever they are named.
// (Proxima: the dust belts reported in 2017 were explained by a flare of the star a year later, MacGregor et al. 2018.)
const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; };

// [inner edge, outer edge] in AU
export const MEASURED = {
  Fomalhaut: { from: 136.3, to: 149.8, source: 'MacGregor et al. 2017' },
  'eps Eri': { from: 65, to: 75.4, source: 'ALMA 2026, arXiv:2610.00462' },
  'tau Cet': { from: 6.2, to: 55, source: 'MacGregor et al. 2016' },
  'HR 8799': { from: 145, to: 429, source: 'Booth et al. 2016' },
  Vega: { from: 74, to: 171, source: 'Matrà et al. 2020' },
  'bet Pic': { from: 59, to: 151, source: 'Matrà et al. 2019' }, // width at half maximum: 104.9 AU ± 1.18 σ, σ = 38.9 AU
  'AU Mic': { from: 23.2, to: 41.5, source: 'Daley et al. 2019' },
  '61 Vir': { from: 30, to: 150, source: 'Marino et al. 2017, at least this wide' },
  'HD 10647': { from: 34, to: 134, source: 'Lovell et al. 2021' },
  'HD 206893': { from: 51, to: 194, source: 'Nederlander et al. 2021, at least this wide' },
  'HD 95086': { from: 106, to: 320, source: 'Su et al. 2017' },
};

// [{ kind: 'inner' | 'outer' | 'cloud', from, to (AU), invented, source }]
export function beltsOf(sys) {
  const rnd = hash(`belts ${sys.name}`), mass = Math.max(sys.mass ?? 1, 0.05), lum = Math.max(sys.lum ?? 1, 1e-5);
  const orbits = sys.planets.map((p) => p[1]).filter(Boolean), far = Math.max(0, ...orbits), out = [];
  // rubble at the snow line, where the Sun has its asteroids – unless a planet sweeps that place
  const snow = 2.7 * Math.sqrt(lum) * (0.85 + 0.3 * rnd()), some = rnd() < 0.7;
  if (some && !orbits.some((a) => a > snow * 0.65 && a < snow * 1.5)) out.push({ kind: 'inner', from: snow * 0.82, to: snow * 1.2, invented: true });
  const m = MEASURED[sys.name];
  if (m) out.push({ kind: 'outer', from: m.from, to: m.to, invented: false, source: m.source });
  else {
    const mid = Math.max(40 * Math.sqrt(mass) * (0.7 + 0.6 * rnd()), far * 1.7), w = 0.08 + 0.17 * rnd();
    out.push({ kind: 'outer', from: mid * (1 - w), to: mid * (1 + w), invented: true });
  }
  out.push({ kind: 'cloud', from: Math.max(1500 * mass, out[out.length - 1].to * 4), to: 6e4 * Math.cbrt(mass), invented: true });
  return out;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'], ME = 3.0035e-6, RE_AU = 6371 / 149597870.7;
// planet: { a (AU), e, radiusEarth, massEarth }; returns [{ name, a (AU), days, radiusEarth, massEarth, phase }]
export function moonsOf(sys, letter, planet) {
  const rnd = hash(`moons ${sys.name} ${letter}`), star = Math.max(sys.mass ?? 1, 0.05), giant = planet.radiusEarth > 6;
  // a moon stays only well inside the planet's Hill sphere, and outside the distance where tides would tear it apart
  const hill = planet.a * (1 - (planet.e ?? 0)) * Math.cbrt((planet.massEarth * ME) / (3 * star)), max = 0.35 * hill;
  let a = planet.radiusEarth * RE_AU * (4 + 4 * rnd());
  const n = giant ? 2 + Math.floor(rnd() * 4) : planet.radiusEarth > 1.7 ? Math.floor(rnd() * 3) : rnd() < 0.5 ? 1 : 0, out = [];
  for (let k = 0; k < n && a < max; k++) {
    const r = giant ? 0.12 + 0.35 * rnd() * rnd() : planet.radiusEarth * (0.08 + 0.2 * rnd());
    out.push({ name: `${letter} ${ROMAN[k]}`, a, days: 365.25 * Math.sqrt(a ** 3 / (planet.massEarth * ME)), radiusEarth: r, massEarth: 0.6 * r ** 3, phase: rnd() * 2 * Math.PI });
    a *= 1.5 + 0.8 * rnd();
  }
  return out;
}
export const beltText = (b) => `${fmtAU(b.from)}–${fmtAU(b.to)} AU, ${b.invented ? 'invented' : `measured (${b.source})`}`;
const fmtAU = (x) => (x < 1 ? x.toFixed(2) : x < 10 ? x.toFixed(1) : Math.round(x).toLocaleString('en'));
