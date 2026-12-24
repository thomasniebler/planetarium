// Which point of light is under the pointer? Sources are plain arrays of places (parsecs, equatorial axes, relative to
// the Sun or to any other origin), so this works for a hundred thousand stars as well as for the galaxies of a survey.
// Offsets from the camera are taken in 64 bits before anything is projected: a star a few AU away in a galaxy a billion
// light-years off still lands on its pixel. No three.js in here.
import { EQ2SCENE, aberrateView } from './skymath.js';

// view: the camera's matrixWorldInverse and projectionMatrix as arrays (column by column, as three.js keeps them)
// Returns (dx, dy, dz, out) → true if it is in front of the camera; out = [x, y] in CSS pixels
export function projector({ view, projection: P, width, height, beta = 0 }) {
  const E = EQ2SCENE, M = [0, 1, 2].map((r) => [0, 1, 2].map((c) => view[r] * E[0][c] + view[r + 4] * E[1][c] + view[r + 8] * E[2][c]));
  const v = { x: 0, y: 0, z: 0 };
  return (dx, dy, dz, out) => {
    v.z = M[2][0] * dx + M[2][1] * dy + M[2][2] * dz;
    if (beta <= 0 && v.z >= 0) return false;
    v.x = M[0][0] * dx + M[0][1] * dy + M[0][2] * dz; v.y = M[1][0] * dx + M[1][1] * dy + M[1][2] * dz;
    if (beta > 0) { aberrateView(v, beta); if (v.z >= 0) return false; }
    const w = -v.z;
    out[0] = ((P[0] * v.x + P[8] * v.z) / w * 0.5 + 0.5) * width; out[1] = (0.5 - 0.5 * (P[5] * v.y + P[9] * v.z) / w) * height;
    return true;
  };
}

// source: { n, at(i, out): its place, origin: what that is relative to (default: the Sun), cost(i, d): how much less likely
// it is meant, in pixels (null: not visible), item(i) }. cam: the camera's place. The best over all sources, or null.
export function pickPoint({ sources, project, cam, x, y, reach = 9 }) {
  const p = [0, 0, 0], s = [0, 0];
  let best = null, least = Infinity;
  for (const src of sources) {
    const o = src.origin ?? [0, 0, 0], ox = o[0] - cam[0], oy = o[1] - cam[1], oz = o[2] - cam[2];
    for (let i = 0; i < src.n; i++) {
      src.at(i, p);
      const dx = p[0] + ox, dy = p[1] + oy, dz = p[2] + oz;
      if (!project(dx, dy, dz, s)) continue;
      const off = Math.hypot(s[0] - x, s[1] - y);
      if (off > reach || off - 6 > least) continue;
      const cost = src.cost(i, Math.hypot(dx, dy, dz));
      if (cost === null || off + cost >= least) continue;
      least = off + cost; best = { src, i, x: s[0], y: s[1] };
    }
  }
  return best;
}
// a brighter star is meant sooner: pixels off for its magnitude over the faintest that is shown; null below that
export const starCost = (mag, limit) => (mag > limit + 0.2 ? null : -Math.min(5, 0.9 * (limit - mag)));
