// Mars, made habitable (invented). What is measured: the relief, today's air and temperature, and how much ice there is.
// Everything after today is a story told on that relief: the years, the thicker air, the water beyond the known ice, and
// every plant. By what is known, the carbon dioxide that can be got at gives about 20 mbar, not a dense atmosphere
// (Jakosky & Edwards 2018, Nature Astronomy 2, 634). No three.js and no page in here.

export const END = 1000;                 // the last year of the story
// Levels in m above the zero of the heights (MOLA). ICE: how far the known water ice fills the measured basins, a layer
// of about 34 m over the whole globe (Christensen 2006); SHORE: an old shoreline, "Deuteronilus" (Carr & Head 2003), which
// takes 128 m. Both amounts of water are summed up from the heights by tools/mars/build-globe.py.
export const ICE = -4630, SHORE = -3792, DEEPEST = -8125;
export const LAYER = [[-7000, 0], [-6000, 6], [-5500, 12], [-5000, 20], [-4750, 28], [-4500, 42], [-4250, 64], [-4000, 94], [-3792, 128]];

// year, bar, K, sea level (m; null: none), green 0..1, ice: sine of the latitude from which it stays, clouds 0..1
const STORY = [
  [0, 0.006, 210, null, 0, 0.93, 0],
  [100, 0.09, 236, null, 0, 0.955, 0.12],
  [200, 0.36, 262, DEEPEST + 300, 0, 0.965, 0.45],
  [380, 0.55, 275, ICE, 0.1, 0.978, 0.7],
  [650, 0.76, 283, -4100, 0.6, 0.983, 0.85],
  [END, 0.95, 288, SHORE, 1, 0.986, 0.9],
];
export const WET = 200;                  // from this year on water stays liquid
const mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const table = (t, x) => { let i = 1; while (i < t.length - 1 && t[i][0] < x) i++; return mix(t[i - 1][1], t[i][1], Math.min(1, Math.max(0, (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])))); };

const DUST = { sky: [0.8, 0.6, 0.45], haze: [0.85, 0.65, 0.5] }, AIR = { sky: [0.3, 0.52, 0.95], haze: [0.72, 0.82, 0.96] };

// What Mars is like in a year of the story; null for today
export function marsIn(year) {
  const y = Math.min(END, Math.max(0, Math.round(Number(year) || 0))); if (y <= 0) return null;
  let i = 1; while (STORY[i][0] < y) i++;
  const a = STORY[i - 1], b = STORY[i], k = (y - a[0]) / (b[0] - a[0]), v = (n) => mix(a[n], b[n], k), wet = y >= WET, seaM = wet ? mix(a[3], b[3], k) : null, blue = smooth(60, 520, y);
  return {
    year: y, invented: true, wet, pressureBar: v(1), tempK: v(2), seaM, green: v(4), iceFrom: v(5), clouds: v(6), blue,
    waterM: wet ? table(LAYER, seaM) : 0,                                   // as a layer over the whole globe
    warm: smooth(150, 420, y), sky: mix3(DUST.sky, AIR.sky, blue), haze: mix3(DUST.haze, AIR.haze, blue),
    glow: { color: mix3([0.95, 0.6, 0.4], [0.35, 0.62, 1], blue), strength: mix(0.35, 0.8, blue), dense: mix(0.03, 0.24, blue), haze: [1, mix(0.72, 1, blue), mix(0.48, 1, blue), mix(0.13, 0.04, blue)], ozone: blue },
  };
}
// what stands on the globe's surface from a given year on, for a page that has to know when to build the ground anew
export const kindIn = (terra) => (terra?.wet ? 'terran' : 'desert');

const degC = (K) => `${Math.round(K - 273.15)} °C`.replace('-', '−'), km = (m) => `${m < 0 ? '−' : ''}${(Math.abs(m) / 1000).toFixed(1)} km`;
export function factsIn(t) {
  if (!t) return ['0.006 bar', degC(210), 'no open water'];
  return [`${t.pressureBar.toFixed(t.pressureBar < 0.1 ? 3 : 2)} bar`, degC(t.tempK), t.wet ? `sea level ${km(t.seaM)}` : 'no open water'];
}
// the news, once each on the way. (Jokes stay.)
export const NEWS = [
  [1, 'Year 1. Somebody has left the heating on. On purpose, for once.'],
  [60, 'The dry ice at the poles goes straight to gas. By what is really known, this is where it would end: at about 20 millibars. We carry on regardless.'],
  [WET, 'The first puddle that stays. It is in Hellas, the deepest hole on Mars, and it already has a “No swimming” sign.'],
  [300, 'Moss! It is the most exciting moss in the history of moss.'],
  [380, 'All the ice we know of has melted. From here on the water is as invented as the plants. Please do not ask the comets.'],
  [470, 'Gale crater lies below the sea now. Curiosity has been reclassified as a submarine.'],
  [700, 'First complaint about mowing the lawn before 7 a.m., from a settlement of eleven people.'],
  [900, 'The Red Planet Society asks to be called something else.'],
  [END, 'Year 1,000. Blue in the north, green on the slopes, still red at heart. The deposit is not refundable.'],
];
export const newsBetween = (from, to) => (to > from ? NEWS.filter(([y]) => y > from && y <= to).at(-1)?.[1] ?? null : null);
