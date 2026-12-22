// High mountains: ranges of several thousand metres with peaks, ridges that branch into spurs, gullies between them,
// valleys ground wide by ice and, where it is cold enough, glaciers lying in them.
//
// Every point is worked out on its own, without its neighbours, so the same mountain stands there for everyone and from
// everywhere (field.js). Instead of letting water run, gullies are drawn along the fall line of what is there already,
// large ones first and smaller ones into their flanks: stripes whose direction follows the slope, laid from cell to
// cell so that they fork (an idea of Clay John, Felix Westin and Rune Skovbo Johansen, written anew here).
// No three.js in here: it runs in a worker as well.
import { hash, noise, smooth } from './noise.js';

const TAU = 2 * Math.PI, D = [0, 0, 0], C = [0, 0];

// value noise in -1..1 with its slope: [value, d/dx, d/dz]
function noiseD(x, z, s, out) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10), du = 30 * fx * fx * (fx - 1) * (fx - 1), dv = 30 * fz * fz * (fz - 1) * (fz - 1);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s) - a, c = hash(xi, zi + 1, s) - a, d = hash(xi + 1, zi + 1, s) - a - b - c;
  out[0] = 2 * (a + b * u + c * v + d * u * v) - 1; out[1] = 2 * du * (b + d * v); out[2] = 2 * dv * (c + d * u);
}

// Stripes one unit apart, running along the slope: (sx, sz) is the level direction across it. Writes the wave and the
// same a quarter of a wave on; near a fork, where neighbouring stripes do not agree, both are small.
function stripes(x, z, sx, sz, s, out) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi; let c = 0, q = 0, w = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const dx = fx - i - 0.15 - 0.7 * hash(xi + i, zi + j, s), dz = fz - j - 0.15 - 0.7 * hash(xi + i, zi + j, s + 1), r = dx * dx + dz * dz;
    if (r > 1.32) continue;
    const k = (1.32 - r) ** 3, p = (dx * sx + dz * sz) * TAU; c += k * Math.cos(p); q += k * Math.sin(p); w += k;
  }
  const m = Math.hypot(c, q) || 1, f = Math.min(1, 2.2 * m / w) / m; out[0] = c * f; out[1] = q * f;
}

const STEEP = [0.8, 0.55, 0.42, 0.34, 0.3, 0.26, 0.24];   // how steep the flanks of each size are
const N = (x, z, s) => noise(x, z, s);

// Height (m) of the mountains at a place in flat metres, from about 0 on the valley floors. s: seed; cell: spacing of
// the grid it is for, m; o: { size: metres from side valley to side valley, high: height of the highest, snow: height in
// the same metres above which ice fills the hollows, or null, old: 0..1, worn round by impacts instead of cut by water
// and ice }; out.ice: how deep the ice is there, m
export function mountains(x, z, s, cell, o, out = null) {
  const L = o.size, H = o.high, f = 1 / (2.9 * L), old = o.old ?? 0, a = x / L, b = z / L; let gx, gz, y;
  // everything a little bent, or the crests would be drawn with a ruler
  x += L * (0.2 * N(a * 0.8, b * 0.8, s + 5) + 0.07 * N(a * 2.3, b * 2.3, s + 6) + 0.022 * N(a * 6.1, b * 6.1, s + 7));
  z += L * (0.2 * N(a * 0.8 + 40, b * 0.8, s + 8) + 0.07 * N(a * 2.3 + 40, b * 2.3, s + 9) + 0.022 * N(a * 6.1 + 40, b * 6.1, s + 10));
  // the main crests: one large shape, its slope says which way everything runs down
  noiseD(x * f, z * f, s, D); y = D[0]; gx = D[1]; gz = D[2];
  noiseD(x * f * 2.1 + 7.7, z * f * 2.1 - 3.1, s + 73, D); y += 0.35 * D[0]; gx += 0.73 * D[1]; gz += 0.73 * D[2];
  y = 0.42 * H * (0.5 + 0.45 * y); gx *= 0.19 * H * f; gz *= 0.19 * H * f;
  let w = L, top = y;                                    // top: the surface of the ice, if there is any
  const most = old > 0.5 ? 4 : STEEP.length;
  for (let i = 0; i < most; i++, w *= 0.43) {
    if (w < 3 * cell) break;
    const g = Math.hypot(gx, gz) + 1e-9, sx = -gz / g, sz = gx / g;
    let on = smooth(0.02, i ? 0.4 : 0.07, g); if (on < 0.004) { if (i) continue; break; }
    on *= (i ? 0.35 + 0.65 * smooth(-0.5, 0.5, N(x / w * 0.31, z / w * 0.31, s + 90 + i)) : 0.8 + 0.35 * N(a * 0.9 + 9, b * 0.9, s + 89)) * (1 - 0.45 * old);
    stripes(x / w, z / w, sx, sz, s + 211 + i * 17, C);
    // from the wave to a roof: even flanks, a sharp crest, and a bottom that is rounder the larger the valley
    const c = Math.hypot(C[0], C[1]), p = Math.atan2(C[1], C[0]) / Math.PI, e = 0.03 + 0.25 * old, l = Math.sqrt(p * p + e * e), A = STEEP[i] * w * 0.25 * on * c, m = i < 2 ? 0.35 : 0.12;
    let v = 1 - 2 * l, dv = -2 * p / l; const u = v + 1 - m, r = Math.sqrt(u * u + m * m * 0.6); dv *= 0.5 * (1 + u / r); v = 0.5 * (u + r) - 1 + m;
    if (i < 2) { const q = v + 0.25; top += A * (0.5 * (q + Math.sqrt(q * q + 0.1)) - 0.25); }      // the hollows filled up
    y += A * v; const d = A * dv * 2 / w; gx += d * sx; gz += d * sz;
  }
  if (cell < 60 && !old) y += smooth(0.15, 0.6, Math.hypot(gx, gz)) * (14 * N(x / 90, z / 90, s + 31) + (cell < 20 ? 5 * N(x / 31, z / 31, s + 32) : 0) + (cell < 8 ? 1.6 * N(x / 11, z / 11, s + 33) : 0));   // crags
  if (out) out.ice = 0;
  if (o.snow !== null && o.snow !== undefined) {
    const lie = smooth(o.snow + 60, o.snow + 0.12 * H, top); top -= (1 - lie) * 0.09 * L;
    if (top > y - 40) { const d = top - y, k = 0.5 * (d + Math.sqrt(d * d + 60)); y += k; if (out) out.ice = Math.max(0, d); }
  }
  return y;
}

// Snow lies all year above this height (m), roughly: 5.3 km up in the Earth's tropics, 2.9 km in the Alps, at sea level
// near the poles. up: the place's direction from the planet's centre along its axis (sine of the latitude)
export const snowLine = (up, tropics = 5300) => Math.max(60, tropics * (1 - Math.min(1, Math.max(0, (Math.abs(Math.asin(Math.max(-1, Math.min(1, up)))) * 57.2958 - 30) / 45))) ** 1.5);
export const SNOW = { real: 5300, made: 4300 };

// Where the ranges of a world run, and how high they get. p: as in field.js
export function rangesOf(p) {
  if (p.R < 60000 || !['rock', 'desert', 'ice', 'lava', 'ocean', 'terran'].includes(p.kind)) return null;
  const small = Math.min(1, p.R / 1.5e6), size = 6800 * small ** 0.6, wide = 95000 * small, few = { rock: 0.16, desert: 0.1, ice: 0.12, lava: 0.2 }[p.kind] ?? 0;
  return {
    size, high: size * 0.5, old: p.kind === 'rock' ? (p.real ? 0.85 : 0.2) : 0,
    // 0..1: how much of a mountain range there is. rugged: what the planet's map says about it, null where it says nothing
    share(x, z, s, rugged) {
      const n = noise(x / wide, z / wide, s + 401) + 0.35 * noise(x / wide * 2.7, z / wide * 2.7, s + 402);
      return rugged === null ? smooth(few, few + 0.3, n) : smooth(0.12, 0.6, rugged * (1 + 0.35 * n));
    },
  };
}
