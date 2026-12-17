// The expanding universe in numbers (flat ΛCDM with the Planck 2018 values, rounded). Plain functions, tested in node.
export const COSMO = { H0: 67.7, Om: 0.31, Or: 9.1e-5, T0: 2.7255 };
const OL = 1 - COSMO.Om - COSMO.Or;
const HUBBLE_GYR = 977.8 / COSMO.H0;           // 1/H0 in billions of years
const E = (a) => Math.sqrt(COSMO.Om / (a * a * a) + COSMO.Or / (a * a * a * a) + OL);

// Age of the universe when everything was `a` times as far apart as today (a = 1/(1+z)), in billions of years:
// t = ∫ da / (a H(a)), integrated in ln a.
export function ageGyr(a) {
  const n = 400, lo = Math.log(1e-9), hi = Math.log(a), h = (hi - lo) / n;
  let s = 0;
  for (let k = 0; k <= n; k++) s += (k === 0 || k === n ? 0.5 : 1) / E(Math.exp(lo + k * h));
  return s * h * HUBBLE_GYR;
}
// Distance today to something whose light we see with redshift z (comoving distance), in megaparsecs.
export function comovingMpc(z) {
  const n = 600, hi = Math.log(1 + z), h = hi / n;
  let s = 0;
  for (let k = 0; k <= n; k++) { const zz = Math.exp(k * h) - 1; s += (k === 0 || k === n ? 0.5 : 1) * (1 + zz) / E(1 / (1 + zz)); }
  return (s * h * 299792.458) / COSMO.H0;
}
export const temperatureK = (z) => COSMO.T0 * (1 + z);
// What the universe is like at redshift z, in a sentence.
export function epoch(z) {
  if (z < 0.02) return 'Today.';
  if (z < 0.6) return 'Galaxies are closer together than today. Somewhere in a spiral arm the Sun and the Earth are about to form (9.2 billion years after the Big Bang).';
  if (z < 4) return 'Cosmic noon: galaxies collide often and make stars ten times faster than today.';
  if (z < 15) return 'The first galaxies and quasars light up. Their light clears the fog of hydrogen between them.';
  if (z < 300) return 'The dark ages. No stars yet, only hydrogen and helium gas slowly falling together. The afterglow of the Big Bang has faded into the infrared.';
  if (z < 1000) return 'The afterglow of the Big Bang is visible light now: the whole sky glows red like a stove, then orange.';
  if (z < 1200) return 'The fog lifts: atoms form, and light can travel freely for the first time. We see this moment today as the microwave background.';
  return 'Everything is glowing gas as hot as the surface of a star, and opaque. No light from before this moment can ever reach us: this is as far as seeing goes.';
}
// Colour of a glowing black body (brightest channel 1), the same fit as in the shaders (relativity.js).
export function blackBodyRGB(T) {
  const t = Math.max(800, Math.min(60000, T)) / 100, cl = (x) => Math.max(0, Math.min(1, x));
  const r = t <= 66 ? 1 : cl(1.2929362 * Math.pow(t - 60, -0.1332047592));
  const g = t <= 66 ? cl(0.3900816 * Math.log(t) - 0.6318414) : cl(1.1298909 * Math.pow(t - 60, -0.0755148492));
  const b = t >= 66 ? 1 : t <= 19 ? 0 : cl(0.5432068 * Math.log(t - 10) - 1.1962541);
  const m = Math.max(r, g, b);
  return [r / m, g / m, b / m];
}
