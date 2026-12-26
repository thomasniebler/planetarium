// The universe in a glass of wine: one zoom from above Würzburg into a glass on the old bridge, down through drops,
// molecules and atoms, and out at the other end, where the largest things there are lie inside the smallest, and on
// down to the same glass. Only numbers here, no pictures: where the camera is, how fast it goes and what is said.
//
// x counts powers of ten since the clouds over the town. Until FAR the camera is 10^(HIGH - x) m from one point in the
// wine. From FAR on it is a camera in the universe, 10^(EDGE - (x - FAR)) m from the Earth; the two overlap for a moment.
export const HIGH = 2.95, WINE = 4.42, FAR = 17.95, EDGE = 28.55, END = FAR + EDGE - 7.12, NO_WAY_BACK = 16.6;
export const near = (x) => HIGH - x, far = (x) => EDGE - (x - FAR);       // log10 of the distance in metres
const GONE = 19.3;                                                         // the last of the proton
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// how much one sees of the inside of the wine, and what else is drawn: the bridge, the wine alone, or the universe
export const inside = (x) => smooth(WINE, WINE + 0.22, x) * (1 - smooth(FAR + 0.05, GONE, x));
export const realm = (x) => (x < WINE + 0.22 ? 'bridge' : x < FAR ? 'wine' : 'universe');
// clouds: at the end over the Earth, at the beginning over the town
export const cloud = (x) => Math.max(1 - smooth(0.02, 0.4, x), smooth(END - 0.42, END - 0.04, x));

// powers of ten per second: slow where there is something to see, fast where there is nothing
const PACE = [[0, 0.16], [0.4, 0.42], [2.3, 0.42], [3.1, 0.2], [4.2, 0.2], [4.8, 0.32], [6.6, 0.3], [7.2, 0.24], [8.0, 0.24], [8.8, 0.36], [9.7, 0.26], [10.4, 0.3], [11.3, 0.19], [12.7, 0.19], [13.2, 0.35], [13.8, 0.75], [15.9, 0.75], [16.5, 0.26], [17.2, 0.2], [18.4, 0.24], [19.6, 0.5], [21.6, 0.55], [23.6, 0.6], [24.6, 0.45], [25.6, 0.5], [27, 0.95], [31.4, 0.95], [32.6, 0.6], [34.4, 0.7], [37.4, 0.7], [38.6, 0.4], [END, 0.22]];
export function pace(x) {
  let i = 1; while (i < PACE.length - 1 && PACE[i][0] < x) i++;
  const [a, u] = PACE[i - 1], [b, v] = PACE[i], k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u + (v - u) * k;
}
// one step of dt seconds. push: 1 is the pace of its own, 0 stands still, below 0 it goes back. Back goes to `least` only
export function step(x, dt, push = 1, least = 0) { return Math.max(least, Math.min(END, x + pace(x) * push * dt)); }
export function seconds(from = 0, to = END) { let t = 0; for (let x = from; x < to; t += 0.02) x = step(x, 0.02); return t; }

const say = (v) => (v >= 99.5 ? Math.round(v).toLocaleString('en') : String(Number(v.toPrecision(v < 9.95 ? 1 : 2))));
const LY = 9.4607e15, AU = 1.495978707e11;
// a length in words, m
export function length(m) {
  for (const [unit, size, most] of [['fm', 1e-15, 1e-12], ['pm', 1e-12, 1e-9], ['nm', 1e-9, 1e-6], ['µm', 1e-6, 1e-3], ['mm', 1e-3, 1e-2], ['cm', 1e-2, 1], ['m', 1, 1e3], ['km', 1e3, 1e9], ['million km', 1e9, 0.5 * AU], ['AU', AU, 0.1 * LY], ['light-years', LY, 1e6 * LY], ['million light-years', 1e6 * LY, 1e9 * LY]]) if (m < most * 0.9999) return `${say(m / size)} ${unit}`;
  return `${say(m / (1e9 * LY))} billion light-years`;
}
export const scale = (x) => length(10 ** (x < FAR + 0.6 ? near(x) : far(x)));

// what one is looking at from x on. kind: how much of it is true
export const SIGHTS = [
  [0, 'Würzburg', 'Somewhere down there, somebody has left a full glass unattended.', 'measured town'],
  [2.5, 'The Old Main Bridge', 'People have stood here with a glass since the bottle was invented. Before that, with a jug.', 'real bridge, invented people'],
  [3.35, 'A glass of Silvaner', 'Dry, a little earthy, with notes of everything there is.', 'invented glass'],
  [4.45, 'In the wine', 'Hold your breath. Or don’t.', 'drawn to scale'],
  [5.15, 'Bubbles', 'Carbon dioxide, left over from the fermentation. It is trying to leave, too.', 'drawn to scale'],
  [6.05, 'Wine diamonds', 'Crystals of tartar. Harmless, and the only diamonds that come free with the bottle.', 'drawn to scale'],
  [7.05, 'Yeast', 'It turned the sugar into alcohol and then forgot to go home. The filter would like a word.', 'drawn to scale'],
  [9.1, 'A tangle of sugar and protein', 'Mannoprotein, from the walls of the yeast. This is what “round on the palate” looks like.', 'simplified'],
  [10.75, 'Molecules', 'Out of 25, 24 are water. The one with the tail is alcohol and does all the talking.', 'true proportions, slowed down about a trillion times'],
  [12.25, 'An oxygen atom', 'Every dot is a place where an electron might be. It has not decided.', 'computed orbitals'],
  [13.55, 'Nothing', 'More than 99.99999999999 % of your wine is empty. You paid for the glass.', 'true, sadly'],
  [15.9, 'The nucleus', 'Eight protons, eight neutrons, and almost all of the weight of the wine.', 'true sizes, false colours'],
  [17.05, 'A proton', 'Three quarks on an elastic band. In between: a light?', 'sketch, nobody has a photo'],
  [18.45, 'Wait a moment', 'That ball is everything we can see. The spots are the oldest light there is, the sparks inside are galaxies.', 'measured sky; the shortcut to it is invented'],
  [20.0, 'The cosmic web', 'All of it was in the glass. Please do not shake.', 'measured galaxies and quasars'],
  [23.1, 'The Local Group', 'Two large galaxies and their crumbs. It looks familiar.', 'measured'],
  [24.6, 'The Milky Way', 'A few hundred billion stars, one of them with a wine region.', 'measured and modelled'],
  [27.3, 'The stars next door', 'Mostly nothing again. The universe repeats its best ideas.', 'measured stars'],
  [32.3, 'The Solar system', 'Eight planets. One of them has corkscrews.', 'computed for today'],
  [36.2, 'The Earth', 'Follow the river, old bridge, mind the statues.', 'satellite pictures'],
  [END - 0.55, 'Clouds over Franconia', 'Of course.', 'invented weather'],
];
export function sight(x) { let s = SIGHTS[0]; for (const k of SIGHTS) if (k[0] <= x) s = k; const [from, title, text, kind] = s; return { from, title, text, kind }; }

// every time round, somebody has had a sip
const SIPS = ['The same glass. Nearly.', 'The same glass. Somebody has been at it.', 'The same glass, somewhat lower.', 'The same glass. Nobody saw anything.', 'Last sip. The bridge denies everything.'];
export const fill = (round) => 1 - 0.17 * (round % 5);
export const again = (round) => (round < 1 ? null : round % 5 === 0 ? 'A full glass! The universe has ordered another round.' : SIPS[round % 5 - 1]);
