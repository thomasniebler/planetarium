// Planets for every star: for the ~6,000 stars with known planets the real ones (exo.json); for every other star
// in the catalogue an invented system, made from the star's brightness and colour and seeded by the star, so the
// same star always has the same planets. Nothing about these planets is measured – they only follow what
// surveys find on average (Kepler, radial-velocity and microlensing statistics, roughly):
//  - every star gets at least one planet; small, cool stars have more of them (about 2.5 on average) than Sun-like stars (~1.8),
//    hot stars and giants fewer;
//  - small planets are the most common (rocky worlds and mini-Neptunes), giants are rare and mostly far out;
//  - neighbouring orbits keep apart (period ratios mostly 1.4–3.5), as in the multi-planet systems Kepler found;
//  - about 3 in 10 stars have a rocky planet in the habitable zone (published estimates of "eta-Earth": 0.1–0.5).
// The output has exo.json's form, so everything that draws and lands on real systems handles these as well.
const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

// visual absolute magnitude → luminosity (Suns), with a rough bolometric correction for the light outside the visual band
export function bolometricCorrection(T) {
  if (T < 3500) return -2.2;
  if (T < 4500) return lerp(-2.2, -0.6, (T - 3500) / 1000);
  if (T < 6500) return lerp(-0.6, 0, (T - 4500) / 2000);
  if (T < 10000) return lerp(0, -0.4, (T - 6500) / 3500);
  return lerp(-0.4, -2.8, (T - 10000) / 20000);
}
export const luminosity = (absMag, T) => Math.pow(10, -0.4 * (absMag + bolometricCorrection(T) - 4.74));
export const starRadiusSun = (lum, T) => Math.sqrt(lum) * (5772 / T) ** 2;
// main-sequence mass from luminosity (L ∝ M^4, and M^2.3 for red dwarfs); giants and white dwarfs get typical masses
export function starMass(lum, T) {
  const R = starRadiusSun(lum, T);
  if (R > 5) return 1.4;              // a giant: grown from a star of 1–2 Suns
  if (R < 0.03) return 0.6;           // a white dwarf
  return lum < 0.033 ? Math.pow(lum / 0.23, 1 / 2.3) : Math.pow(lum, 1 / 4);
}

const LETTERS = 'bcdefghij';
// star: { key (unique, for the seed), name, absMag, T }; returns an exo.json-like system with invented: true
export function inventSystem(star) {
  const rnd = hash(`system ${star.key}`), T = star.T ?? 5000, abs = Number.isFinite(star.absMag) ? star.absMag : 8;
  const lum = luminosity(abs, T), mass = starMass(lum, T), R = starRadiusSun(lum, T);
  const giant = R > 5, dwarf = R < 0.03;
  const meanN = dwarf ? 0.3 : giant ? 0.7 : T > 7500 ? 0.9 : T < 4000 ? 2.6 : 1.9;
  // how many: a Poisson draw (Knuth), at most 8
  // (and at least one: here every star has a planetary system – real ones without any are not known to be rare, but
  // the point of this universe is to have somewhere to land)
  let n = 0; for (let p = rnd(), L = Math.exp(-meanN); p > L && n < 8; p *= rnd()) n++;
  n = Math.max(1, n);
  // the innermost orbit: outside the star (and, for a giant, outside what it has swallowed)
  const minA = Math.max(0.012, R * 0.00465 * (giant ? 3 : 4));
  const aOf = (days) => Math.cbrt(mass * (days / 365.25) ** 2);
  const daysOf = (a) => 365.25 * Math.sqrt(a ** 3 / mass);
  let days = Math.max(daysOf(minA) * 1.3, Math.exp(Math.log(0.8) + rnd() * Math.log(40 / 0.8)));
  const planets = [];
  for (let k = 0; k < n; k++) {
    const a = aOf(days), x = rnd();
    let r = x < 0.45 ? 0.6 + rnd() * 1.0 : x < 0.8 ? 1.7 + rnd() * 1.8 : x < 0.92 ? 3.5 + rnd() * 3.5 : 8 + rnd() * 5;
    if (a > 1.5 && rnd() < 0.35) r = 8 + rnd() * 5; // far out, giants are more common
    planets.push({ a, days, r, e: (r > 8 ? 0.2 : 0.06) * Math.sqrt(-2 * Math.log(1 - rnd() * 0.999)) });
    days *= 1.4 + rnd() * 2.1 + (rnd() < 0.15 ? 4 : 0);
  }
  // a rocky planet in the habitable zone, for about 3 in 10 stars (not for giants and white dwarfs)
  const hz = lum > 0 ? [Math.sqrt(lum / 1.1), Math.sqrt(lum / 0.53)] : null;
  if (hz && !giant && !dwarf && !planets.some((p) => p.a >= hz[0] && p.a <= hz[1] && p.r < 1.7) && rnd() < 0.3) {
    const a = hz[0] + (hz[1] - hz[0]) * (0.15 + 0.7 * rnd());
    // make room: neighbours closer than a period ratio of 1.3 give way
    for (let k = planets.length - 1; k >= 0; k--) { const ratio = Math.pow(Math.max(a, planets[k].a) / Math.min(a, planets[k].a), 1.5); if (ratio < 1.3) planets.splice(k, 1); }
    planets.push({ a, days: daysOf(a), r: 0.8 + rnd() * 0.7, e: 0.03 * rnd(), hz: true });
    planets.sort((p, q) => p.a - q.a);
  }
  const massOf = (r) => (r < 1.25 ? Math.pow(r, 3.6) : r < 11 ? Math.pow(r / 0.81, 1 / 0.59) : 300) * (0.7 + 0.6 * rnd());
  return {
    name: star.name, lum, teff: T, mass, invented: true, transit: false, hz,
    // [name, a (AU), period (days), e, radius (Earths), mass (Earths), T (K), year found, method] as in exo.json, plus
    // a 10th field: 'city' for the few habitable worlds that are planet-wide cities
    planets: planets.map((p, k) => {
      const Teq = 278 * Math.pow(lum, 0.25) / Math.sqrt(p.a);
      const city = p.r < 1.7 && hz && p.a >= hz[0] && p.a <= hz[1] && Teq < 330 && rnd() < 0.08 ? 'city' : null;
      return [LETTERS[k] ?? `p${k}`, p.a, p.days, Math.min(p.e, 0.6), p.r, massOf(p.r), Math.round(Teq), null, -1, city];
    }),
  };
}
