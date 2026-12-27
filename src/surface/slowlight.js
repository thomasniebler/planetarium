// Würzburg with light at 30 km/h. The limit is invented, what follows from it is computed: special relativity for one
// observer who moves through a town at rest. Nothing in here draws or needs a page (tests/slowlight.test.mjs).
//
// What one calls speed on foot is metres of town per second of one's own watch (the celerity u). It knows no limit, and all
// of the walking and colliding goes on as ever. The town measures v = u / sqrt(1 + u²/c²), always below c. The two agree
// because the street gets shorter for whoever runs, or because one's watch goes slow: that depends on whom one asks.
//
// The picture: at one moment all that light which is here just now comes from the same places, whether one stands or runs.
// It only comes in from other directions (aberration) and with other wavelengths (Doppler). So a picture taken at rest, bent
// and recoloured, is exact for everything that stands still. What moves by itself is drawn where it is now, not where it
// was when its light set out: that part is left out.

export const KMH = 30, C = KMH / 3.6;           // m/s
export const TOP = 2.6 * C;                     // the fastest celerity on foot (invented): v = 0.93 c

export const gammaOf = (u, c = C) => Math.sqrt(1 + (u / c) ** 2);
export const betaOf = (u, c = C) => u / c / gammaOf(u, c);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// D: what is seen in direction n (unit vector, as the runner sees it) has its frequencies times D. b: velocity / c
export function dopplerAt(n, b) { const b2 = dot(b, b); return Math.sqrt(1 - b2) / (1 - dot(n, b)); }
// The direction in the town that the runner sees in direction n, and the other way round
export function townwards(n, b) {
  const b2 = dot(b, b); if (b2 < 1e-12) return [...n]; const g = 1 / Math.sqrt(1 - b2), along = dot(n, b), k = (g - 1) / b2 * along - g, q = g * (1 - along);
  return n.map((v, i) => (v + k * b[i]) / q);
}
export const runnerwards = (n, b) => townwards(n, b.map((v) => -v));

// ---- colours --------------------------------------------------------------------------------------------------------------
// Sunlight is close to the glow of a body at 5800 K, and such a glow stays one when it is shifted, only D times as hot. So
// what a sunlit thing looks like is its colour at the wavelength the light had before, times the ratio of two Planck curves.
// A screen's colours say nothing about ultraviolet and infrared: there each colour goes on as it was heading, and what is
// green counts as leaves, which are bright beyond 700 nm (measured on every plant, guessed for every green car).
// The brightness really goes up by 43 times straight ahead at 0.9 c; the eye's adaptation (DIM) leaves 1.7 of it.
// The tint is drawn stronger than it is (VIVID), or the way ahead would only be a cold grey.
export const DIM = 0.14, VIVID = 1.5;
const EYE = [610, 550, 465], T = 5800, HCK = 1.4388e7;       // nm; nm K
export function planck(D) { return EYE.map((l) => Math.expm1(HCK / (l * T)) / Math.expm1(HCK / (l * T * Math.max(0.12, D)))); }
export const COLOUR_GLSL = /* glsl */`
  vec3 shifted(vec3 c, float D) {
    D = max(D, 0.12); float g = max(c.g, 1e-4), leaf = smoothstep(0.07, 0.28, (c.g - max(c.r, c.b)) / g);
    vec3 l = vec3(610.0, 550.0, 465.0) * D;
    vec3 ir = c.r * pow(vec3(clamp(c.r / g, 0.4, 2.5)), min((l - 610.0) / 170.0, 4.0)), uv = c.b * pow(vec3(clamp(c.b / g, 0.3, 2.5)), min((465.0 - l) / 240.0, 1.0));
    vec3 s = mix(c.b + (c.g - c.b) * clamp((l - 465.0) / 85.0, 0.0, 1.0), vec3(c.r), clamp((l - 550.0) / 60.0, 0.0, 1.0));
    s = mix(s, uv, step(l, vec3(465.0))); s = mix(s, ir, step(vec3(610.0), l)); s = mix(s, vec3(4.0 * c.g), leaf * smoothstep(660.0, 760.0, l));
    vec3 a = vec3(4.0667, 4.5103, 5.3348), w = (exp(a) - 1.0) / (exp(a / D) - 1.0); float y = dot(w, vec3(0.2126, 0.7152, 0.0722));
    return s * pow(w / y, vec3(${VIVID.toFixed(2)})) * pow(y, ${DIM.toFixed(2)});
  }`;
// the same in JavaScript, for the tests
export function shifted([r, g0, b], D) {
  D = Math.max(D, 0.12); const cl = (v, a, z) => Math.min(z, Math.max(a, v)), st = (a, z, v) => { const k = cl((v - a) / (z - a), 0, 1); return k * k * (3 - 2 * k); }, mix = (a, z, k) => a + (z - a) * k;
  const g = Math.max(g0, 1e-4), leaf = st(0.07, 0.28, (g0 - Math.max(r, b)) / g), w = planck(D), y = 0.2126 * w[0] + 0.7152 * w[1] + 0.0722 * w[2];
  return EYE.map((e, i) => {
    const l = e * D; let s = l < 465 ? b * cl(b / g, 0.3, 2.5) ** Math.min((465 - l) / 240, 1) : l < 550 ? mix(b, g0, (l - 465) / 85) : l < 610 ? mix(g0, r, (l - 550) / 60) : r * cl(r / g, 0.4, 2.5) ** Math.min((l - 610) / 170, 4);
    s = mix(s, 4 * g0, leaf * st(660, 760, l)); return s * (w[i] / y) ** VIVID * y ** DIM;
  });
}

// ---- which pictures to take -------------------------------------------------------------------------------------------------
// The runner's view, brought back into the town, can be wider than any flat picture. So it is put together from up to six.
// right, up, back: the camera's axes; tx, ty: tangents of half its angles; b: velocity / c.
// → [{ r, u, f, tx, ty }]: axes and half angles of the pictures that cover all of it
const GRID = []; for (let j = 0; j <= 16; j++) for (let i = 0; i <= 24; i++) GRID.push([i / 12 - 1, j / 8 - 1]);
const EDGE = 1.06, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function views({ right, up, back, tx, ty }, b) {
  const seen = GRID.map(([x, y]) => townwards(norm(right.map((v, i) => v * x * tx + up[i] * y * ty - back[i])), b));
  const around = (f, hint) => { const r = norm(cross(f, hint)); return { r, u: cross(r, f), f }; };
  const extent = (o, list) => { o.tx = o.ty = 0; for (const d of list) { const z = dot(d, o.f); if (z < 0.05) { o.tx = o.ty = 1e9; return o; } o.tx = Math.max(o.tx, Math.abs(dot(d, o.r) / z)); o.ty = Math.max(o.ty, Math.abs(dot(d, o.u) / z)); } o.tx *= EDGE; o.ty *= EDGE; return o; };
  // one picture, as long as it does not get too coarse in the middle
  const one = extent(around(norm(seen.reduce((a, d) => a.map((v, i) => v + d[i]), [0, 0, 0])), up), seen);
  if (Math.hypot(one.tx, one.ty) < 1.7 * Math.hypot(tx, ty)) return [one];
  // two or three side by side, upright
  const mid = Math.atan2(one.f[0], -one.f[2]), az = seen.map((d) => { const a = Math.atan2(d[0], -d[2]) - mid; return Math.atan2(Math.sin(a), Math.cos(a)); }), lo = Math.min(...az), hi = Math.max(...az), n = Math.max(2, Math.ceil((hi - lo) / 1.5));
  if (n <= 3 && hi - lo < 4.2) {
    const w = (hi - lo) / n, out = []; for (let k = 0; k < n; k++) { const a = mid + lo + (k + 0.5) * w, o = around([Math.sin(a), 0, -Math.cos(a)], [0, 1, 0]); extent(o, seen.filter((d, i) => az[i] >= lo + k * w - 0.15 && az[i] <= lo + (k + 1) * w + 0.15)); o.tx = Math.tan(w / 2) * EDGE; out.push(o); }
    if (out.every((o) => o.ty < 2.4)) return out;
  }
  // the sides of a cube that stands along the way
  const l = Math.hypot(b[0], b[2]) || 1, f = [b[0] / l, 0, b[2] / l], s = [-f[2], 0, f[0]], neg = (v) => v.map((q) => -q), Y = [0, 1, 0];
  const sides = [around(f, Y), around(s, Y), around(neg(s), Y), around(Y, neg(f)), around([0, -1, 0], f), around(neg(f), Y)];
  return sides.filter((o) => seen.some((d) => { const z = dot(d, o.f); return z > 0 && Math.abs(dot(d, o.r)) < z * 1.12 && Math.abs(dot(d, o.u)) < z * 1.12; })).map((o) => ({ ...o, tx: EDGE, ty: EDGE }));
}

export function supportsWarp(extensions) {
  return extensions.has('EXT_color_buffer_float') || extensions.has('EXT_color_buffer_half_float');
}
