// The cruise drive's one rule, the same at every scale: the ship flies as many kilometres per second as there are
// kilometres to the nearest thing (or, on course for a target, to whichever is closer: where it set out or where it is
// going). Leaving a planet it speeds up exponentially, arriving it slows down the same way, so there is no seam between
// an orbit, a planetary system and the space between the stars. Not physics: most of the way it is far faster than light.
//
// All lengths in one unit (any); returns that unit per second.
export const CRUISE_RATE = 1;   // distances per second at full throttle
export const CRUISE_BOOST = 8;

// near: distance to the nearest star or black hole; from: distance flown since setting out; target: distance to the
// target (null: none), hold: how far from it to stop; floor: the least speed (so that a last bit can be crossed)
export function cruiseLimit({ near, from = 0, target = null, hold = 0, boost = false, floor = 0 }) {
  const rate = CRUISE_RATE * (boost ? CRUISE_BOOST : 1);
  if (target === null) return Math.max(near * rate, floor);
  const left = Math.max(0, target - hold); // stars passed on the way do not slow the ship down
  return Math.max(Math.min(Math.max(near, from), left) * rate, Math.min(floor, left));
}

// One frame of the drive: the speed follows the throttle with a little inertia, never above the limit.
export function cruiseSpeed(speed, throttle, limit, dt) {
  const v = speed + (throttle * limit - speed) * (1 - Math.exp(-3 * dt));
  return Math.max(-limit, Math.min(limit, v));
}

// Where on the way from p to q (arrays) a sphere is first entered: 0..1, or null. At a time-lapse of years per second
// a ship crosses a whole planetary system between two frames; this is how it still notices.
export function sweep(p, q, centre, radius) {
  const d = q.map((x, k) => x - p[k]), f = p.map((x, k) => x - centre[k]);
  const a = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, b = f[0] * d[0] + f[1] * d[1] + f[2] * d[2], c = f[0] ** 2 + f[1] ** 2 + f[2] ** 2 - radius ** 2;
  if (c <= 0) return 0;
  const disc = b * b - a * c;
  if (a === 0 || disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : null;
}

// The free camera's flight to a new focus: the part of the way that is left, covered this frame. It sets out as gently
// as it arrives, so that the place it leaves is seen shrinking instead of being gone in one frame.
export function glideStep(left, gone, orbit, dt, rate) {
  return Math.min(left * (1 - Math.exp(-rate * dt)), (gone + orbit) * (Math.exp(rate * dt) - 1));
}
