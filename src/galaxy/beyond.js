// Galaxies where neither survey of the page has any. All of them are INVENTED, their places too.
//
// Where: south of declination −25° (the Sloan survey never looked there, #110) AND further away than EDGE, where the
// southern survey ends. Both are tested for every single galaxy, round the Sun, never round the camera.
//
// Space is cut into cubes (cells) of three sizes: the brighter a galaxy, the rarer it is and the further it is seen. What
// a cell holds follows from its place alone, so it does not matter when, in what order or from where one comes by.
// "Uncharted 1A3k.1f.2c.7k" is generator 1, class A, cell, number: the name is the address, findGalaxy() turns it back.
//
// The galaxies stand in walls and threads round empty bubbles, as the real ones do. The middles of the bubbles are dealt
// out in a grid of their own, and each place looks at those all around it, across every border: so there are no seams.
//
// Mpc, equatorial axes, comoving, relative to the Sun, in 64 bits. No three.js in here: a worker runs it too.
import { code, decode, hashStr, mixIn, randomFrom } from './seeded.js';

export const GENERATOR = 1;            // part of every name. Another rule needs another number, or old names lead elsewhere
export const SOUTH_OF = -25, EDGE = 1050, END = 13000;       // degrees; Mpc (redshift 0.25 is at 1,040); just inside the microwave background
// cell: its edge in Mpc; tries: places dealt out in each, of which the walls and threads keep about one in eight
export const CLASSES = [{ cell: 96, tries: 3600 }, { cell: 384, tries: 1900 }, { cell: 1536, tries: 1900 }];
// how large the empty bubbles are (Mpc): about as in the real sky for the small class, larger for the others, whose few galaxies would not show any
const BUBBLES = [105, 400, 1600], LETTERS = 'ABC', SEED = hashStr(`uncharted ${GENERATOR}`), TAN = Math.tan(-SOUTH_OF * Math.PI / 180);

// strictly south of the line and beyond the edge
export const allowed = (x, y, z) => { const d = x * x + y * y + z * z; return d > EDGE * EDGE && d < END * END && z < -TAN * Math.sqrt(x * x + y * y); };
// can a cell hold anything at all? (c: its place in whole cells)
export function mayHold(level, c) {
  const { cell } = CLASSES[level], lo = c.map((i) => i * cell), hi = lo.map((x) => x + cell);
  const near = lo.map((a, k) => (a > 0 ? a : hi[k] < 0 ? -hi[k] : 0)), far = lo.map((a, k) => Math.max(Math.abs(a), Math.abs(hi[k])));
  return Math.hypot(...far) > EDGE && Math.hypot(...near) < END && lo[2] < -TAN * Math.hypot(near[0], near[1]);
}

// the middle of a bubble: one in each cube of the grid, never close to its border
const bubbles = new Map();
function bubble(l, i, j, k) {
  const key = (((l * 512 + i + 256) * 512) + j + 256) * 512 + k + 256; let b = bubbles.get(key);
  if (!b) {
    const rnd = randomFrom(mixIn(mixIn(mixIn(l ? mixIn(SEED, 40 + l) : SEED, i), j), k)), B = BUBBLES[l];
    b = [(i + 0.1 + 0.8 * rnd()) * B, (j + 0.1 + 0.8 * rnd()) * B, (k + 0.1 + 0.8 * rnd()) * B, i, j, k];
    if (bubbles.size > 20000) bubbles.clear();      // (only to save time: they come out the same again)
    bubbles.set(key, b);
  }
  return b;
}
const four = [0, 0, 0, 0]; let inside = null;
function around(l, x, y, z) { // the distances of the four nearest middles
  const B = BUBBLES[l], a = Math.round(x / B), b = Math.round(y / B), c = Math.round(z / B); four.fill(Infinity);
  // (at least one and a half cubes to every side: with fewer the fourth is missed now and then, and a seam shows)
  for (let i = -2; i <= 1; i++) for (let j = -2; j <= 1; j++) for (let k = -2; k <= 1; k++) {
    const m = bubble(l, a + i, b + j, c + k), d = (m[0] - x) ** 2 + (m[1] - y) ** 2 + (m[2] - z) ** 2;
    if (d >= four[3]) continue;
    let n = 3; while (n > 0 && four[n - 1] > d) { four[n] = four[n - 1]; n--; } four[n] = d; if (!n) inside = m;
  }
  for (let n = 0; n < 4; n++) four[n] = Math.sqrt(four[n]);
  return four;
}
// how likely a place keeps its galaxy, 0 … 1: between two bubbles a wall, between three a thread, between four a cluster
export function webAt(l, x, y, z) {
  const [a, b, c, d] = around(l, x, y, z), w = BUBBLES[l];
  return Math.min(1, 0.006 + 0.1 * Math.exp(-(((b - a) / (0.07 * w)) ** 2)) + 0.8 * Math.exp(-(((c - a) / (0.1 * w)) ** 2)) + Math.exp(-(((d - a) / (0.16 * w)) ** 2)));
}
const SOUNDS = ['or', 'um', 'vel', 'sa', 'ith', 'qua', 'nor', 'el', 'dra', 'my', 'lun', 'te', 'osk', 'ri', 'ban', 'ae'];
// the bubble a place lies in, by its invented name
export function bubbleAt([x, y, z]) {
  around(0, x, y, z); const rnd = randomFrom(mixIn(mixIn(mixIn(mixIn(SEED, 5), inside[3]), inside[4]), inside[5])), s = Array.from({ length: 3 }, () => SOUNDS[Math.floor(16 * rnd())]).join('');
  return `${s[0].toUpperCase()}${s.slice(1)} Void`;
}

// Everything in one cell: { level, c, n, id: the numbers, at: places within the cell, tint 0 … 1 }. only: this number alone.
// A place that is turned away keeps its number, so no border moves a name
export function cellGalaxies(level, c, only = -1) {
  const { cell, tries } = CLASSES[level], rnd = randomFrom(mixIn(mixIn(mixIn(mixIn(SEED, level + 1), c[0]), c[1]), c[2]));
  const id = [], at = [], tint = [];
  if (mayHold(level, c)) for (let k = 0; k < tries; k++) {
    const u = rnd() * cell, v = rnd() * cell, w = rnd() * cell, keep = rnd(), t = rnd(); if (only >= 0 && k !== only) continue;
    const x = c[0] * cell + u, y = c[1] * cell + v, z = c[2] * cell + w;
    if (allowed(x, y, z) && keep < webAt(level, x, y, z)) { id.push(k); at.push(u, v, w); tint.push(t); }
  }
  return { level, c, n: id.length, id, at, tint };
}
export const nameOf = (level, c, k) => `Uncharted ${GENERATOR}${LETTERS[level]}${c.map(code).join('.')}.${k.toString(36)}`;
export const isUncharted = (name) => /^uncharted\s+\d+[a-c]/i.test(String(name).trim());
// a galaxy by its name: { name, level, c, k, at: Mpc from the Sun }, or null
export function findGalaxy(name) {
  const m = /^uncharted\s+(\d+)([a-c])([0-9a-z]{1,4})\.([0-9a-z]{1,4})\.([0-9a-z]{1,4})\.([0-9a-z]{1,3})$/i.exec(String(name).trim());
  if (!m || Number(m[1]) !== GENERATOR) return null;
  const level = LETTERS.indexOf(m[2].toUpperCase()), c = [m[3], m[4], m[5]].map((s) => decode(s.toLowerCase())), k = parseInt(m[6], 36);
  const g = k < CLASSES[level].tries ? cellGalaxies(level, c, k) : null;
  return g?.n ? { name: nameOf(level, c, k), level, c, k, at: g.at.map((x, i) => x + c[i] * CLASSES[level].cell) } : null;
}
