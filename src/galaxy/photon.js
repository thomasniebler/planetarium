// You are a particle of light: from the middle of the Sun into somebody's eye. The model, without anything drawn.
//  1. a random walk out of the Sun's inner part, where something is in the way every millimetre
//  2. with the boiling gas to the surface
//  3. straight to the Earth, 8 minutes and 19 seconds
// Computed: the walk (each one different), its time, the temperatures on the way, the way to the Earth. Not true to nature: that
// it is the same particle all the way. Every collision in there swallows one and hands out another, so it is a line of heirs.
export const R_SUN_KM = 695700, C_KMS = 299792.458, LIGHT_RADIUS_S = R_SUN_KM / C_KMS;

// Inside the Sun: radius (of the Sun's), million kelvin, g/cm³. Turck-Chièze et al. 1988, table 7, as in sunpy.sun.models
export const INSIDE = [[0, 15.513, 147.74], [0.01, 15.48, 146.66], [0.022, 15.36, 142.73], [0.061, 14.404, 116.1], [0.09, 13.37, 93.35], [0.12, 12.25, 72.73], [0.166, 10.53, 48.19], [0.202, 9.3, 34.28], [0.246, 8.035, 21.958],
  [0.281, 7.214, 15.157], [0.317, 6.461, 10.157], [0.37, 5.531, 5.566], [0.453, 4.426, 2.259], [0.611, 2.981, 0.4483], [0.7304, 2.035, 0.1528], [0.862, 0.884, 0.042], [0.965, 0.1818, 0.00361], [1, 0.00577, 1.99e-7]];
// → { kelvin, density (g/cm³), nm: the commonest wavelength there (Wien) }
export function inside(r) {
  const x = Math.min(1, Math.max(0, r)); let i = 1; while (i < INSIDE.length - 1 && INSIDE[i][0] < x) i++;
  const [a, b] = [INSIDE[i - 1], INSIDE[i]], k = (x - a[0]) / (b[0] - a[0]), kelvin = 1e6 * (a[1] + (b[1] - a[1]) * k);
  return { kelvin, density: Math.exp(Math.log(a[2]) + (Math.log(b[2]) - Math.log(a[2])) * k), nm: 2.898e6 / kelvin };
}
export const kindOfLight = (nm) => (nm < 0.01 ? 'gamma ray' : nm < 10 ? 'X-ray' : nm < 380 ? 'ultraviolet' : nm < 750 ? 'visible light' : 'infrared');

// Where the gas begins to boil, in radii of the Sun; how far light gets between two collisions, m, and how long it takes to
// get out on average, years (both: Mitalas & Sills 1992). From there the gas carries it up, in very roughly a month.
export const BOIL = 0.713, FREE_M = 0.0009, MEAN_YEARS = 170000, BOIL_YEARS = 1 / 12;
const LY_M = 9.4607e15, STEPS = 600, SPREAD = BOIL / Math.sqrt(3 * STEPS), START = 0.08;
export const collisions = (years) => years * LY_M / FREE_M;

function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// One way out: { at: [[x, y, z], …] in radii of the Sun, years }. Each step here stands for some 10²¹ real ones; many small
// steps in all directions add up to this whatever they look like one by one. The mean over many walks is MEAN_YEARS.
export function walkOut(seed) {
  const rnd = dice(seed), bell = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const z = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), q = Math.sqrt(1 - z * z); let p = [START * q * Math.cos(a), START * q * Math.sin(a), START * z]; const at = [p];
  while (Math.hypot(...p) < BOIL && at.length < 20 * STEPS) { p = p.map((v) => v + SPREAD * bell()); at.push(p); }
  const l = Math.hypot(...p); at[at.length - 1] = p.map((v) => v * BOIL / l);
  return { at, years: (at.length - 1) * MEAN_YEARS / (STEPS * (1 - (START / BOIL) ** 2)) };
}

// The way to the Earth. total: light seconds from the Sun's surface to where one gets off. The watching is slow at both ends,
// where there is something to see, and quick in the middle: u (0..1) → light seconds behind one, along a logistic curve.
const FIRST = 0.35, LAST = 0.011;
export function flown(u, total) {
  const a = Math.log(FIRST / total), b = Math.log(total / LAST), x = a + (b - a) * Math.min(1, Math.max(0, u)), g = (v) => 1 / (1 + Math.exp(-v)), lo = g(a), hi = g(b);
  return u <= 0 ? 0 : u >= 1 ? total : total * (g(x) - lo) / (hi - lo);
}
// and back: at which u so many light seconds are behind one
export function watched(s, total) { let a = 0, b = 1; for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if (flown(m, total) < s) a = m; else b = m; } return (a + b) / 2; }

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const years = (y) => (y < 0.1 ? `${Math.round(y * 365)} days` : y < 1000 ? `${Math.round(y)} years` : `${(Math.round(y / 10) * 10).toLocaleString('en')} years`);
export function big(n) { if (n < 1e6) return Math.round(n).toLocaleString('en'); const e = Math.floor(Math.log10(n)), up = [...String(e)].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join(''); return `${(n / 10 ** e).toFixed(1)} × 10${up}`; }

// The end of it. closing: s the lid takes to come down
export const LID_S = 0.1, lidKm = Math.round(LID_S * C_KMS / 1000) * 1000;
export function epitaph({ years: y, seconds, pushes = 0, turn = 0 }) {
  const end = ['A blink.', 'A blink. Again.', 'A blink. It is nothing personal.'][Math.min(turn, 2)];
  return { title: end, text: `${years(y)} through the Sun, ${clock(seconds)} minutes through space, and you end on an eyelid. When it began to fall, you were still ${lidKm.toLocaleString('en')} km out, up among the television satellites.`,
    pushes: pushes ? `You pushed outwards ${pushes === 1 ? 'once' : `${pushes} times`}. It made no difference.` : 'You never tried to push. Very wise: it makes no difference.' };
}
