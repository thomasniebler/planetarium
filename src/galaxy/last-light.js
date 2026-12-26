// The bench at the end of time, without drawing: which star of the real sky goes out when, how the hundred trillion years are
// shared out over two minutes, what is said on the way, and what the light switch does. The page: bench-view.js.
//
// Measured: where the stars stand, how bright and what colour they are (the catalogue). Estimated from that: mass and
// lifetime. Drawn by lot: how old a star is today, for nobody knows that of most of them. The Sun follows its published
// model (src/solar/evolution.js). Invented: every star born after today, and the switch.
//
// Time is counted as T, the decimal logarithm of the years from today (Adams and Laughlin 1997 call it a cosmological decade,
// https://arxiv.org/abs/astro-ph/9701131, and count from the Big Bang).
import { END_GYR, TODAY_GYR, ageAt, placeOf, sunAt } from '../solar/evolution.js';

export const T0 = 5, T_LAST = 14, T_END = 14.6;
export const SUN_T = Math.log10((END_GYR - TODAY_GYR) * 1e9);
const PACE = 0.11;                       // decades per second
const LONELY = 13.62;                    // from here on there is only the last star, and time runs slower

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// always the same number for the same star, 0..1
export const lot = (i) => { let h = Math.imul(i + 1, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---- a star's mass and what it has left
// from visual to total brightness. Red dwarfs shine mostly in the infrared, the faintest most of all (Proxima: 15.5 → 12.1)
function bolometric(absMag, T) {
  if (T < 4300 && absMag > 7.5) return -Math.min(4.2, 0.75 + 0.33 * (absMag - 7.5));
  if (T < 4500) return -2.2 + 1.6 * clamp((T - 3300) / 1200);
  if (T < 6500) return -0.6 + 0.6 * clamp((T - 4500) / 2000);
  return T < 10000 ? -0.4 * (T - 6500) / 3500 : -0.4 - 2.4 * clamp((T - 10000) / 20000);
}
// years on the main sequence: 10 billion for the Sun, 5 trillion for Proxima, about 15 trillion for the smallest there can be
export const lifetime = (mass) => 1e10 * Math.pow(mass, mass > 1 ? -2.5 : -2.9);
export const SMALLEST = 0.08;            // solar masses: below it is a brown dwarf, not a star

export const BLOWS = 0, SHEDS = 1, FADES = 2, COOLS = 3;     // supernova; planetary nebula; a red dwarf, quietly; a white dwarf, dead already
export function starOf(absMag, T) {
  const lum = Math.pow(10, -0.4 * (absMag + bolometric(absMag, T) - 4.74)), radius = Math.sqrt(lum) * (5772 / T) ** 2;
  if (radius < 0.03 && T > 4500) return { lum, radius, mass: 0.6, end: COOLS };
  if (radius > 5) {                      // a giant: the last tenth of its life
    const mass = lum > 8000 ? Math.min(40, Math.pow(lum / 1.4, 1 / 3.5)) : 1 + 1.2 * clamp(Math.log10(lum) / 3);
    return { lum, radius, mass: lum > 8000 ? Math.max(8.5, mass) : mass, giant: true, end: lum > 8000 ? BLOWS : SHEDS };
  }
  const mass = Math.max(SMALLEST, Math.min(60, lum < 0.033 ? Math.pow(lum / 0.23, 1 / 2.3) : Math.pow(lum, lum > 1e3 ? 1 / 3.5 : 1 / 4)));
  return { lum, radius, mass, end: mass > 8 ? BLOWS : mass > 0.35 ? SHEDS : FADES };
}
// T at which it goes out; dice: 0..1, how much of its life is over
export function goesOut(star, dice) {
  if (star.end === COOLS) return 9.6 + 0.9 * dice;           // until nobody sees the ember any more
  const tau = lifetime(star.mass);
  if (star.giant) return Math.log10(Math.max(1.2e5, tau * 0.1 * (0.04 + 0.96 * dice)));
  const age = Math.min(tau * (0.1 + 0.8 * dice), 1e10 * dice);       // nothing here is older than the Milky Way
  return Math.log10(Math.max(2e5, tau - age));
}
// what is known better than that: absolute T, or the mass
const KNOWN = {
  Betelgeuse: { T: 5.15, end: BLOWS },   // about 100,000 years (Joyce et al. 2020)
  Antares: { T: 5.75, end: BLOWS },
  Sirius: { mass: 2.06, age: 2.4e8 }, Vega: { mass: 2.1, age: 4.5e8 }, 'Alpha Centauri': { mass: 1.08, age: 5e9 },
  'Proxima Centauri': { mass: 0.122, age: 5e9 }, "Barnard's Star": { mass: 0.16, age: 1e10 }, 'Barnard’s Star': { mass: 0.16, age: 1e10 },
};
export function fateOf(name, absMag, T, dice) {
  const k = KNOWN[name], s = starOf(absMag, T);
  if (k?.T) return { ...s, end: k.end, T: k.T };
  if (k) return { ...s, mass: k.mass, end: k.mass > 0.35 ? SHEDS : FADES, T: Math.log10(lifetime(k.mass) - k.age) };
  return { ...s, T: goesOut(s, dice) };
}

// Stars that do not exist yet. New ones are made until the gas runs out, somewhere between one and a hundred trillion years
// from now; most are red dwarfs, so the last lights are theirs. dir: around the middle of the merged galaxy, [x, y, z] with z along it
export function unborn(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = lot(7 * i + 900001), b = lot(7 * i + 900002), c = lot(7 * i + 900003), d = lot(7 * i + 900004), e = lot(7 * i + 900005);
    const birth = 8.2 + 5.1 * Math.pow(a, 0.8), mass = Math.min(3, SMALLEST * Math.pow(1 - 0.985 * b, -1 / 1.35));
    const T = Math.min(LONELY - 0.22 * e, Math.log10(10 ** birth + lifetime(mass)));
    const spread = 0.55 * Math.sqrt(-2 * Math.log(1 - 0.995 * c)), z = d < 0.35 ? 2 * c - 1 : Math.cos(Math.min(Math.PI, spread)), q = Math.sqrt(1 - z * z), t = 2 * Math.PI * e * 7.3;
    out.push({ birth, mass, T, end: mass > 0.35 ? SHEDS : FADES, tempK: mass < 0.5 ? 2700 + 2200 * mass : 5772 * Math.pow(mass, 0.55), faint: 3.4 * Math.pow(lot(7 * i + 900006), 0.45), dist: 10 ** (1.5 + 2.5 * lot(7 * i + 900007)), dir: [q * Math.cos(t), q * Math.sin(t), z] });
  }
  return out;
}

// ---- the clock on the bench: u, seconds from sitting down, to T
const sunFrom = placeOf(TODAY_GYR + 10 ** (9.8 - 9)), SUN_SECONDS = 11, U_SUN0 = (9.8 - T0) / PACE;
export const U_SUN = U_SUN0 + SUN_SECONDS;                   // the Sun's last picture; after it the nebula has the sky to itself
const NEBULA = 7, U_GO = U_SUN + NEBULA, T_GO = SUN_T + 0.004;
const U_LONELY = U_GO + (LONELY - T_GO) / PACE;
export const U_LAST = U_LONELY + 9, U_END = U_LAST + 5;
export const sunAge = (u) => (u < U_SUN0 ? TODAY_GYR + 10 ** (epochAt(u) - 9) : ageAt(sunFrom + (1 - sunFrom) * clamp((u - U_SUN0) / SUN_SECONDS)));
export function epochAt(u) {
  if (u <= 0) return T0;
  if (u < U_SUN0) return T0 + PACE * u;
  if (u < U_SUN) return Math.log10((sunAge(u) - TODAY_GYR) * 1e9);
  if (u < U_GO) return SUN_T + (T_GO - SUN_T) * (u - U_SUN) / NEBULA;
  if (u < U_LONELY) return T_GO + PACE * (u - U_GO);
  if (u < U_LAST) return LONELY + (T_LAST - LONELY) * (u - U_LONELY) / (U_LAST - U_LONELY);
  return Math.min(T_END, T_LAST + (T_END - T_LAST) * (u - U_LAST) / (U_END - U_LAST));
}
export function placeAt(T) { let a = 0, b = U_END; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (epochAt(m) < T) a = m; else b = m; } return b; }
// the Sun at u: null once it is a nebula. In the table's own units: radiusAU, tempK, luminosity
export const sunThen = (u) => (u >= U_SUN ? null : sunAt(sunAge(u)));

const units = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']];
export function yearsText(T) {
  const y = 10 ** T, [k, name] = units.find(([k]) => y >= 0.9995 * k) ?? [1e3, 'thousand'], v = y / k;
  return `${v < 9.95 ? v.toFixed(1) : Math.round(v).toLocaleString('en')} ${name}`;
}
// how faint a star one still sees. The longer the night, the wider the eyes: at the end they see 400 times fainter than today
const EYES = [[5, 6.3], [9.3, 6.4], [10.2, 7.6], [11, 9.6], [12, 11.6], [12.8, 12.8], [14.6, 12.8]];
export function eyes(T) {
  let i = 1; while (i < EYES.length - 1 && T > EYES[i][0]) i++;
  const [a, m] = EYES[i - 1], [b, n] = EYES[i]; return m + (n - m) * clamp((T - a) / (b - a));
}

// ---- what is said when. Each line stays until the next one
export const LINES = [
  [T0, 'The sky of today, star by star from the catalogue. Lean back. Every nine seconds ten times as many years go by.'],
  [6.35, 'The big blue ones go first. They burn at both ends.'],
  [7.7, 'The sky you know is coming apart. New stars are born meanwhile, but nobody has given them names.'],
  [9.05, 'Andromeda is coming closer. Whether it hits us is a coin toss, says a study of 2025. This bench has bet on yes.'],
  [9.62, 'Two galaxies become one. Hardly any stars collide. There is just so much room.'],
  [9.8, 'That one there is the Sun. It has seen better billions.'],
  [SUN_T, 'So long, and thanks for all the light.'],
  [SUN_T + 0.35, 'The gas is running out. Fewer stars are born than die.'],
  [11.15, 'Space has carried every other galaxy out of sight. Astronomers, if any, now think that there is only this one.'],
  [12, 'Only red dwarfs are left, too faint for the eyes of today. Yours have had time to get used to it.'],
  [12.9, 'Nearly everything the universe ever does is behind you. The bench is holding up well.'],
  [LONELY, 'That is the last one.'],
  [T_LAST, 'And that was that.'],
];
export const lineAt = (T) => { let k = 0; while (k + 1 < LINES.length && LINES[k + 1][0] <= T + 1e-9) k++; return k; };

// ---- the switch, and what is after the end
export const DARK_SECONDS = 3.5, BANG_SECONDS = 15;
// phase: 'run' (time goes on, or is held), 'over' (nothing more to come, the lamp still burns), 'dark' (switched off after the last star), 'bang'
export function createNight({ on = () => {} } = {}) {
  let u = 0, phase = 'run', lit = true, playing = true, clock = 0;
  const go = (p) => { phase = p; clock = 0; };
  return {
    get u() { return u; }, get T() { return epochAt(u); }, get phase() { return phase; }, get lit() { return lit; }, get playing() { return playing; }, get clock() { return clock; },
    step(dt) {
      clock += dt;
      if (phase === 'run' && playing) { const before = u; u = Math.min(U_END, u + dt); if (before < U_LAST && u >= U_LAST) on('last'); if (u >= U_END) go(lit ? 'over' : 'dark'); }
      else if (phase === 'bang' && clock >= BANG_SECONDS) { go('run'); u = 0; playing = false; on('again'); }
    },
    play(p = !playing) { if (phase === 'bang') return; if (p && u >= U_END) { u = 0; lit = true; go('run'); } playing = !!p; },
    seek(to) { if (phase === 'bang' || !Number.isFinite(to)) return false; u = clamp(to, 0, U_END); lit = true; go(u >= U_END ? 'over' : 'run'); return true; },
    // the switch does what it says: everything that is lit goes out, and comes back. Only after the end is there nothing left to come back
    flip() {
      if (phase === 'bang') return null;
      if (phase === 'dark') { lit = true; go('bang'); on('bang'); return 'bang'; }
      lit = !lit;
      if (!lit && u >= U_LAST) go('dark'); else clock = 0;
      on(lit ? 'on' : 'off'); return lit ? 'on' : 'off';
    },
  };
}
