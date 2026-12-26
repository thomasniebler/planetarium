// Which side of a world the autopilot comes down on. Left alone it lands wherever it happens to arrive, at night on a small
// island as often as not. With a place to make for it flies round first, in a spiral that never comes nearer than NEAR radii.
const NEAR = 2, FROM = 30, DIRECT = 0.35, STEP = 0.9, LOW = 1.2;     // radii, radii, rad, rad, radii

const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
// rel: the ship as seen from the body's centre; to: direction from there to the place; R: the body's radius.
// Returns the point to steer at, from the body's centre, or null: straight on
export function roundTo(rel, to, R) {
  const d = Math.hypot(...rel); if (!(d > R) || d > FROM * R) return null;
  const s = unit(rel), w = unit(to), cos = Math.max(-1, Math.min(1, s[0] * w[0] + s[1] * w[1] + s[2] * w[2])), angle = Math.acos(cos);
  if (angle < DIRECT) return w.map((x) => x * R);
  if (d < LOW * R) return null;                                       // (too low to go round: here, then)
  let side = w.map((x, k) => x - cos * s[k]); if (Math.hypot(...side) < 1e-6) side = Math.abs(s[1]) < 0.9 ? [-s[0] * s[1], 1 - s[1] * s[1], -s[2] * s[1]] : [1 - s[0] * s[0], -s[0] * s[1], -s[0] * s[2]]; // (right behind it: any way round)
  side = unit(side); const a = Math.min(angle, STEP), far = Math.max(NEAR * R, 0.7 * d);
  return s.map((x, k) => far * (x * Math.cos(a) + side[k] * Math.sin(a)));
}
// the same for "somewhere in daylight": sun is the direction to the star
export function roundToDay(rel, sun, R) {
  const s = unit(rel), n = unit(sun); return s[0] * n[0] + s[1] * n[1] + s[2] * n[2] > 0.5 ? null : roundTo(rel, sun, R);
}
