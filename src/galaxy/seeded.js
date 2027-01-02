// Chance that can be repeated: the numbers behind everything that is dealt out in cells (deepfield.js, beyond.js).
// Names there are addresses into these numbers. Whoever changes one of them moves stars and breaks links.
export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const mixIn = (h, x) => { h = Math.imul(h ^ (x | 0), 0x9E3779B1); return h ^ (h >>> 15); };
export function randomFrom(seed) { // mulberry32
  let a = seed | 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// whole numbers, also negative ones, as short pieces of a name
export const code = (n) => (n >= 0 ? 2 * n : -2 * n - 1).toString(36);
export const decode = (s) => { const n = parseInt(s, 36); return n % 2 ? -(n + 1) / 2 : n / 2; };
