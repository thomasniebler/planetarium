// The Sun's life after a published table (sun-track.js), and what it means for the planets. Plain functions, no drawing.
//
//  - between two rows of the table everything is a straight line in age; outside the table there is no answer (RangeError)
//  - the orbits: a planet's distance grows as the Sun loses mass (a ∝ 1/M, slow loss, circular size of the orbit). That
//    is all the model says about them. The tides a planet raises on the giant pull it inwards; they are left out of the
//    orbits, and only estimated (Zahn 1977 as used by Schröder & Smith 2008) to say where leaving them out matters.
import { TRACK } from './sun-track.js';
import { BODIES } from '../bodies.js';
import { habitableZone } from '../galaxy/planetmath.js';

export const TODAY_GYR = 4.57;                 // age of the Solar system (meteorites)
export const RSUN_AU = 695700 / 149597870.7;
const n = TRACK.age.length;
export const START_GYR = TRACK.age[0], END_GYR = TRACK.age[n - 1];
const PHASE = { 0: 'Main sequence', 2: 'Red giant branch', 3: 'Helium burning', 4: 'Second giant phase (AGB)', 5: 'Second giant phase, pulsing' };

function find(age) {
  if (!(age >= START_GYR && age <= END_GYR)) throw new RangeError(`The table covers ages from ${START_GYR.toFixed(2)} to ${END_GYR.toFixed(2)} billion years`);
  let a = 0, b = n - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (TRACK.age[m] <= age) a = m; else b = m; }
  return [a, (age - TRACK.age[a]) / (TRACK.age[b] - TRACK.age[a])];
}
const mix = (k, i, f) => TRACK[k][i] + f * (TRACK[k][i + 1] - TRACK[k][i]);

// The model's Sun is a star of one solar mass, not one tuned to be ours: at 4.57 billion years it is a few per cent too
// bright. So radius and luminosity are given as multiples of the model's own Sun today, and sunlight and the habitable zone
// follow from that. Where the size itself counts (radiusAU: what it reaches), and for temperature and mass, the table is taken as it is.
const raw = (k, [i, f]) => 10 ** mix(k, i, f), NOW = find(TODAY_GYR), L0 = raw('logL', NOW), R0 = raw('logR', NOW);
export const MODEL_TODAY = { luminosity: L0, radius: R0, tempK: raw('logT', NOW) };   // in units of the real Sun
export function sunAt(age) {
  const [i, f] = find(age), L = 10 ** mix('logL', i, f) / L0, R = 10 ** mix('logR', i, f), T = 10 ** mix('logT', i, f), phase = TRACK.phase[f < 1 ? i : i + 1];
  const expanding = phase === 2 && T > 5000;   // the table counts the subgiants to the giant branch
  return { age, mass: mix('mass', i, f), radius: R / R0, radiusAU: R * RSUN_AU, luminosity: L, tempK: T, hz: habitableZone(L), phase: expanding ? 'Leaving the main sequence' : phase === 3 && R > 30 ? 'Helium ignites: the end of the first giant phase' : PHASE[phase] };
}

// --- a slider on which something happens everywhere: 9 billion quiet years and the last few million both get room ---------
const along = new Float64Array(n);
for (let i = 1; i < n; i++) {
  const d = (k) => TRACK[k][i] - TRACK[k][i - 1];
  along[i] = along[i - 1] + ({ 3: 0.6, 5: 0.22 }[TRACK.phase[i]] ?? 1) * Math.hypot(d('age') / 1.8, d('logL'), d('logR'), 4 * d('logT'));   // (the pulses repeat: less room)
}
export function ageAt(s) {                      // s: 0..1 along the track
  const x = Math.min(1, Math.max(0, s)) * along[n - 1]; let i = 0;
  while (i < n - 2 && along[i + 1] < x) i++;
  return Math.min(END_GYR, TRACK.age[i] + (x - along[i]) / (along[i + 1] - along[i]) * (TRACK.age[i + 1] - TRACK.age[i]));
}
export function placeOf(age) { const [i, f] = find(age); return (along[i] + f * (along[i + 1] - along[i])) / along[n - 1]; }

// --- the planets --------------------------------------------------------------------------------------------------------
const YEAR_S = 3.15576e7, LAMBDA = 0.038;      // Schröder & Smith 2008, for a fully convective envelope
const TF_YR = Math.cbrt(1.98847e30 * 6.957e8 ** 2 / 3.828e26) / YEAR_S;   // (M R² / L)^(1/3) today, years
// how fast tides shrink an orbit of a AU, per year (positive). Only a giant has the deep convection this needs.
export function tidalRate(sun, a, planetMass) {
  if (sun.tempK > 5000) return 0;
  const tf = TF_YR * Math.cbrt(sun.mass * (sun.radiusAU / RSUN_AU) ** 2 / (sun.luminosity * L0));
  return 12 * LAMBDA / tf * (planetMass / sun.mass) * (sun.radiusAU / a) ** 8;
}
const PLANETS = BODIES.filter((b) => b.el && !b.guest);
const M0 = sunAt(TODAY_GYR).mass;
// When each one ends inside the Sun: at (without tides), withTides (estimate); null: not before the table ends
// (worked out once, when first asked for: it takes a moment)
let fates = null;
const fate = () => (fates ??= Object.fromEntries(PLANETS.map((b) => {
  const [a0, e] = b.el; let at = null, withTides = null, lost = 1;   // lost: the orbit's size with tides / without
  for (let i = 1; i < n && at === null; i++) {
    const from = TRACK.age[i - 1], step = (TRACK.age[i] - from) / 40;
    for (let k = 0; k <= 40; k++) {
      const s = sunAt(Math.min(TRACK.age[i], from + step * k)), a = a0 * M0 / s.mass;
      if (s.radiusAU >= a * (1 - e)) { at = s.age; withTides ??= s.age; break; }
      if (withTides !== null) continue;
      if (s.radiusAU >= a * lost * (1 - e)) { withTides = s.age; continue; }
      if (k) lost *= Math.exp(-Math.min(1, tidalRate(s, a * lost, b.mass ?? b.massKg / 1.98847e30) * step * 1e9));
    }
  }
  return [b.name, { at, withTides }];
})));
export const fateOf = (name) => fate()[name] ?? null;

// The planets at an age. state: 'orbit'; 'swallowed': inside the Sun, or was before; 'unsure': still outside by this model,
// but by the estimate the tides it leaves out have already pulled it in
export function planetsAt(age) {
  const s = sunAt(age);
  return PLANETS.map((b) => {
    const [a0, e] = b.el, a = a0 * M0 / s.mass, f = fate()[b.name], state = f.at !== null && age >= f.at ? 'swallowed' : f.withTides !== null && age >= f.withTides ? 'unsure' : 'orbit';
    return { name: b.name, a, e, state, flux: s.luminosity / a ** 2, inZone: a >= s.hz[0] && a <= s.hz[1] };
  });
}

// What it means for the Earth. flux: sunlight compared with today. The limits are those of the habitable zone (Kasting et
// al. 1993); rock begins to melt near 1,400 K, where the Sun stands overhead and nothing carries the heat away.
export function earthAt(age) {
  const p = planetsAt(age).find((b) => b.name === 'Earth'), flux = p.flux, bareK = 278.3 * (flux * 0.7) ** 0.25, noonK = 393.6 * (flux * 0.9) ** 0.25;
  const stage = p.state === 'swallowed' ? 'swallowed' : noonK > 1400 ? 'molten' : flux > 1.4 ? 'dry' : flux > 1.1 ? 'steaming' : flux < 0.53 ? 'frozen' : 'mild';
  return { ...p, bareK, noonK, stage, text: {
    swallowed: 'The Earth is inside the Sun.',
    molten: `At noon the ground is about ${Math.round(noonK / 50) * 50} K hot: the rock melts.`,
    dry: `${flux < 10 ? flux.toFixed(1) : Math.round(flux)} times today’s sunlight. The seas have boiled away, the ground is bare and dry.`,
    steaming: `${Math.round((flux - 1) * 100)} % more sunlight than today. The Earth leaves the habitable zone and its seas begin to evaporate.`,
    mild: Math.abs(flux - 1) < 0.02 ? 'Sunlight as today. Seas, clouds, life.' : flux < 1 ? `${Math.round((1 - flux) * 100)} % less sunlight than today. (The continents are drawn as they are now.)` : `${Math.round((flux - 1) * 100)} % more sunlight than today. It is getting warm.`,
    frozen: 'Too little sunlight for open water.',
  }[stage] + (p.state === 'unsure' ? ' Tides, which this model leaves out, have probably already pulled it into the Sun.' : '') };
}
// Times worth stopping at
export function milestones() {
  const first = (ok) => {
    let i = 0; while (i < n && !(TRACK.age[i] > TODAY_GYR && ok(TRACK.age[i]))) i++;
    if (i === n) return null;
    let a = Math.max(TODAY_GYR, TRACK.age[i - 1]), b = TRACK.age[i];
    for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (ok(m)) b = m; else a = m; }
    return b;
  };
  const peak = (...p) => { let m = -1; for (let i = 0; i < n; i++) if (p.includes(TRACK.phase[i]) && (m < 0 || TRACK.logR[i] > TRACK.logR[m])) m = i; return m < 0 ? null : TRACK.age[m]; };
  // the calm after the helium flash: where the core burns helium and the Sun is smallest
  const quiet = () => { let m = -1; for (let i = 0; i < n; i++) if (TRACK.phase[i] === 3 && (m < 0 || TRACK.logR[i] < TRACK.logR[m])) m = i; return m < 0 ? null : TRACK.age[m]; };
  return [['Today', TODAY_GYR], ['Seas evaporate', first((t) => earthAt(t).flux > 1.1)], ['Rock melts', first((t) => earthAt(t).noonK > 1400)], ['Red giant', peak(2, 3)], ['Helium burning', quiet()], ['Second giant', peak(4, 5)]]
    .filter(([, t]) => t !== null).map(([label, age]) => ({ label, age }));
}
