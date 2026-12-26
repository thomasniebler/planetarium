// Stars where no catalogue has any: in the far parts of the Milky Way, in other galaxies, in every single dot of the
// Sloan survey. All of them are INVENTED. Where a galaxy is stays as measured; what is in it is dealt out here.
//
// Space inside a galaxy is cut into cubes (cells), four sizes for four classes of brightness: the brighter a star, the
// rarer it is and the further it is seen. What a cell holds follows from the galaxy's key and the cell's place alone, so
// it does not matter who comes by, when, or from where: "M31 C3.0.1f.2" is the same star with the same planets for
// everybody. The name is the address (galaxy, class, cell, number), and find() turns it back into the star.
//
// Everything in parsecs, equatorial axes, relative to the Sun (as in realsky.js), in 64 bits. No three.js in here.
import { inventSystem } from './starsystems.js';
import { worldOf } from './exoworlds.js';

// cell: its edge in parsecs; mean: stars per cell where a galaxy is as dense as round the Sun (far fewer than there
// really are: these are the ones that get drawn); mags: absolute magnitudes, from the faint to the bright end
export const LEVELS = [
  { cell: 8, mean: 4, mags: [11, 5.5] },
  { cell: 32, mean: 4, mags: [5.5, 2.5] },
  { cell: 128, mean: 4, mags: [2.5, -0.5] },
  { cell: 512, mean: 4, mags: [-0.5, -4.5] },
];
const LETTERS = 'ABCD';     // of the four classes; X: a star that is there because somebody pointed at the place
const X_CELL = 128, MOST = 6;     // MOST: no place is drawn more than this many times as dense as round the Sun

const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mixIn = (h, x) => { h = Math.imul(h ^ (x | 0), 0x9E3779B1); return h ^ (h >>> 15); };
function randomFrom(seed) { // mulberry32
  let a = seed | 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// An island of stars: { key, name, centre, shape: 'disc' | 'ball', scale (pc: a disc's scale length, a ball's half-light
// radius), height, normal, keepOut }. keepOut: { at, from, to }: real stars are known there, so none are invented.
export function createIsland(def) {
  const normal = unit(def.normal ?? [0, 0, 1]), ex = unit(cross(normal, Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const o = { shape: 'disc', ...def, normal, ex, ey: cross(normal, ex), seed: hashStr(`island ${def.key}`) };
  o.height ??= 0.1 * o.scale;
  o.reach = o.shape === 'disc' ? 6 * o.scale : 8 * o.scale;       // beyond this it has no stars of its own
  return o;
}

// How dense it is at a place (pc from the island's centre), in units of the Sun's surroundings, 0 … MOST
export function densityAt(o, p) {
  const r = Math.hypot(...p);
  if (r > o.reach) return 0;
  let f;
  if (o.shape === 'disc') {
    const z = dot(p, o.normal), R = Math.sqrt(Math.max(0, r * r - z * z));
    f = Math.exp(3 - R / o.scale - Math.abs(z) / o.height) + 40 * Math.exp(-r / (0.12 * o.scale)) + 0.004;     // the disc, the bulge, a thin halo
  } else f = 12 * (1 + (r / o.scale) ** 2) ** -2.5;
  if (o.keepOut) f *= smooth(o.keepOut.from, o.keepOut.to, Math.hypot(p[0] + o.centre[0] - o.keepOut.at[0], p[1] + o.centre[1] - o.keepOut.at[1], p[2] + o.centre[2] - o.keepOut.at[2]));
  return Math.min(MOST, f);
}

// the usual distance between two neighbouring stars there (pc): how fast one may fly without missing them
export const spacingAt = (o, p) => { const f = densityAt(o, p); return f > 0 ? 0.55 * Math.cbrt(LEVELS[0].cell ** 3 / (LEVELS[0].mean * f)) : Infinity; };

// a surface temperature that goes with a brightness: the main sequence, and among the bright ones many giants
function temperature(mag, rnd, old) {
  if (mag < 2.5 && rnd() < (old ? 0.92 : 0.4)) return 3500 + 1500 * rnd();
  const t = mag > 5 ? 5600 - 420 * (mag - 5) : mag > 0 ? 5600 + 900 * (5 - mag) : 10500 + 3500 * -mag;
  return Math.max(2700, Math.min(28000, t * (0.94 + 0.12 * rnd())));
}
const code = (n) => (n >= 0 ? 2 * n : -2 * n - 1).toString(36);
const decode = (s) => { const n = parseInt(s, 36); return n % 2 ? -(n + 1) / 2 : n / 2; };

function make(o, letter, c, k, at, absMag, T) {
  const name = `${o.key} ${letter}${code(c[0])}.${code(c[1])}.${code(c[2])}.${k}`;
  return { key: name, name, field: true, island: o, at, absMag, T, get local() { return at.map((x, j) => x + o.centre[j]); } };
}
// all stars of one cell: c = its place [i, j, k], counted from the island's centre
export function cellStars(o, level, c) {
  const { cell, mean, mags } = LEVELS[level], f = densityAt(o, c.map((i) => (i + 0.5) * cell));
  if (f <= 0) return [];
  const rnd = randomFrom(mixIn(mixIn(mixIn(mixIn(o.seed, level + 1), c[0]), c[1]), c[2]));
  let n = 0; for (let p = rnd(), L = Math.exp(-mean * f); p > L && n < 60; p *= rnd()) n++;      // a Poisson draw
  const out = [];
  for (let k = 0; k < n; k++) {
    const at = c.map((i) => (i + rnd()) * cell), mag = mags[0] + (mags[1] - mags[0]) * rnd() ** 1.7;
    out.push(make(o, LETTERS[level], c, k, at, mag, temperature(mag, rnd, o.shape === 'ball')));
  }
  return out;
}
// the star that stands in for a dot at a place where the field has none: one per cube, always there when asked for
function askedStar(o, c) {
  const rnd = randomFrom(mixIn(mixIn(mixIn(mixIn(o.seed, 99), c[0]), c[1]), c[2])), mag = 3.5 + 2.5 * rnd();
  return make(o, 'X', c, 0, c.map((i) => (i + rnd()) * X_CELL), mag, temperature(mag, rnd, o.shape === 'ball'));
}

// a star by its name; islandOf(key) → the island, or null
export function findStar(name, islandOf) {
  const m = /^(.+) ([A-DX])([0-9a-z]{1,9})\.([0-9a-z]{1,9})\.([0-9a-z]{1,9})\.(\d{1,2})$/i.exec(String(name).trim());
  const o = m && islandOf(m[1]);
  if (!o) return null;
  const c = [m[3], m[4], m[5]].map((s) => decode(s.toLowerCase())), letter = m[2].toUpperCase();
  if (letter === 'X') return m[6] === '0' && Math.hypot(...c) * X_CELL < Math.max(2 * o.reach, 3e6) ? askedStar(o, c) : null;
  return cellStars(o, LETTERS.indexOf(letter), c)[Number(m[6])] ?? null;
}

// the k stars nearest to a place (pc from the island's centre), nearest first: [{ star, d }]
export function starsNear(o, p, k = 1, levels = [0, 1]) {
  const found = [];
  for (const l of levels) {
    const { cell } = LEVELS[l], m = p.map((x) => Math.floor(x / cell)), n = k > 8 ? 2 : 1;
    for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++)
      for (const star of cellStars(o, l, [m[0] + x, m[1] + y, m[2] + z])) found.push({ star, d: Math.hypot(star.at[0] - p[0], star.at[1] - p[1], star.at[2] - p[2]) });
  }
  return found.sort((a, b) => a.d - b.d).slice(0, k);
}
// one star for a dot that was pointed at, whatever is there
export const starAt = (o, p) => starsNear(o, p, 1)[0]?.star ?? askedStar(o, p.map((x) => Math.floor(x / X_CELL)));

// How much there is to land on a world, for choosing one: solid ground, air and life first, gas only if there is nothing else
const RANK = { city: 7, terran: 6, ocean: 4, desert: 3, ice: 2.5, lava: 2, gas: 0 };
export const landingRank = (w) => (RANK[w.kind] ?? 1) + (w.life?.aliens ? 0.5 : 0);
const NONE = new Set();
// the planet to land on: { name, rank, kind } or null (only planets whose orbit is known can be flown to)
export function bestWorld(sys, cities = NONE) {
  let best = null;
  for (const p of sys?.planets ?? []) { if (!p[1]) continue; const w = worldOf(sys, p, cities), rank = landingRank(w); if (!best || rank > best.rank) best = { name: w.name, rank, kind: w.kind }; }
  return best;
}

// Where one arrives in a galaxy: a star with something to land on, in the outer disc, where the sky is full but not blinding
export function gateStar(o) {
  if (o.gate) return o.gate;
  const rnd = randomFrom(mixIn(o.seed, 7)), a = 2 * Math.PI * rnd(), R = (o.shape === 'disc' ? 2.2 : 0.8) * o.scale;
  const p = o.ex.map((x, k) => R * (Math.cos(a) * x + Math.sin(a) * o.ey[k]));
  let best = null;
  for (const { star } of starsNear(o, p, 60)) {
    const w = bestWorld(inventSystem(star));
    if (w && (!best || w.rank > best.rank)) best = { star, rank: w.rank };
    if (best?.rank >= 6) break;
  }
  return (o.gate = best?.star ?? starAt(o, p));
}

// A dot of a survey as an island: only its place is measured. Everything else is drawn from its key.
export function inventGalaxy({ key, name, centre, quasar = false }) {
  const rnd = randomFrom(hashStr(`galaxy ${key}`)), kind = rnd() < 0.62 ? 'spiral' : rnd() < 0.75 ? 'elliptical' : 'irregular';
  const z = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), s = Math.sqrt(1 - z * z);
  const scale = kind === 'elliptical' ? 3000 + 5000 * rnd() : kind === 'spiral' ? 2200 + 2800 * rnd() : 1200 + 1000 * rnd();
  return createIsland({ key, name, centre, shape: kind === 'elliptical' ? 'ball' : 'disc', scale, height: kind === 'irregular' ? 0.3 * scale : 0.09 * scale, normal: [s * Math.cos(a), s * Math.sin(a), z],
    invented: true, kind, quasar, arms: 2 + (rnd() < 0.35 ? 2 : 0), wind: 2.6 + 2 * rnd(), twist: rnd() < 0.5 ? 1 : -1 });
}

// The light of such a galaxy from outside: n points for the picture. type 0: disc, 1: old stars (bulge, ball),
// 2: young stars in the arms, 3: glowing gas, 4: dust (from index `dust` on). Positions in kpc from the centre.
export function galaxyCloud(o, n) {
  const rnd = randomFrom(mixIn(o.seed, 11)), spiral = o.kind === 'spiral', ball = o.shape === 'ball';
  const nDust = spiral ? Math.round(0.12 * n) : 0, pos = new Float32Array(3 * n), type = new Float32Array(n), seed = new Float32Array(n), val = new Float32Array(n);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const lumps = Array.from({ length: 9 }, () => [gauss() * 1.1, gauss() * 1.1]);      // where an irregular galaxy makes its stars
  for (let i = 0; i < n; i++) {
    const dust = i >= n - nDust, x = rnd(), t = dust ? 4 : ball ? 1 : spiral ? (x < 0.5 ? 0 : x < 0.68 ? 1 : x < 0.93 ? 2 : 3) : x < 0.55 ? 0 : x < 0.9 ? 2 : 3;
    let u, v, w;
    if (t === 1) {
      const r = ball ? o.scale / Math.sqrt(Math.max(rnd(), 1e-3) ** (-2 / 3) - 1 + 1e-3) : -0.16 * o.scale * Math.log((1 - rnd()) * (1 - rnd())), c = 2 * rnd() - 1, f = 2 * Math.PI * rnd(), q = Math.sqrt(1 - c * c), R = Math.min(r, 6 * o.scale);
      u = R * q * Math.cos(f); v = R * q * Math.sin(f); w = R * c * (ball ? 0.75 : 0.6);
    } else {
      let R = -o.scale * Math.log((1 - rnd()) * (1 - rnd())), f = 2 * Math.PI * rnd();
      if (t > 1 && !spiral) { const l = lumps[Math.floor(rnd() * 9)]; u = (l[0] + 0.25 * gauss()) * o.scale; v = (l[1] + 0.25 * gauss()) * o.scale; } else {
        if (spiral && (t > 1 || rnd() < 0.45)) {      // along the arms (the dust on their inner edge)
          R = Math.max(R, (dust ? 0.9 + 0.3 * rnd() : 0.6) * o.scale); const arm = Math.floor(rnd() * o.arms);
          f = (2 * Math.PI * arm) / o.arms + o.twist * (o.wind * Math.log(R / (0.6 * o.scale)) - (dust ? 0.16 : 0)) + gauss() * (t > 1 ? 0.1 : 0.28);
        }
        if (R > 5.5 * o.scale) R *= rnd(); u = R * Math.cos(f); v = R * Math.sin(f);
      }
      w = gauss() * o.height * (t > 1 ? 0.35 : 0.8);
    }
    for (let k = 0; k < 3; k++) pos[3 * i + k] = (u * o.ex[k] + v * o.ey[k] + w * o.normal[k]) / 1000;
    type[i] = t; seed[i] = rnd(); val[i] = 0.4 + 0.9 * rnd() ** 2;
    if (i % 10 === 0 && t < 3) val[i] = -o.scale / 3000;      // (one in ten stands for the haze of all the stars too faint to tell apart)
  }
  return { n, pos, type, seed, val, dust: n - nDust };
}

// Clusters of galaxies in directions where the survey has none (Fornax, Shapley): a few dozen invented ones round the middle
export function inventCluster({ key, name, centre, n = 40, radius = 1.2e6 }) {
  const rnd = randomFrom(hashStr(`cluster ${key}`)), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  return Array.from({ length: n }, (_, k) => inventGalaxy({ key: `${key} G${k + 1}`, name: `${name}, galaxy ${k + 1}`, centre: centre.map((x) => x + (k ? gauss() * radius : 0)) }));
}

// Stars that only have a direction (their parallax is too small to measure): a distance that goes with colour and brightness
export function assumeDistance(mag, T, index) {
  const rnd = randomFrom(mixIn(hashStr('assumed'), index)), abs = (T < 5200 ? 0.3 : T < 7000 ? 1 : -1.8) + (rnd() - 0.5);
  return Math.max(400, Math.min(6000, 10 ** ((mag - abs + 5) / 5)));
}
