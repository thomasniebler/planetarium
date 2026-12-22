// How a globe is turned at a date. Worked out from the date alone, so the same place has the same time of day for
// everyone who looks at it, and again tomorrow. No three.js in here.
// Where a planet's map stood at the start (J2000) is chosen, not measured: most of the maps are made up anyway. Only the
// Earth's is a real one, and it goes by sidereal time (siteOnEarth in landing.js).
const TURN = 2 * Math.PI;

// days since J2000, the clock everything runs by
export const daysAt = (ms = Date.now()) => (ms - Date.UTC(2000, 0, 1, 12)) / 86400000;

// the angle after so many days with a rotation period in days, 0 .. 2 pi
export function turnAt(days, period) {
  const t = days / period;
  return (t - Math.floor(t)) * TURN;
}

// The angle that turns the middle of the map (longitude 0, at +x of the globe) towards a direction in the globe's
// untilted axes: how a moon that is locked to its planet stands.
export const facing = (x, z) => Math.atan2(-z, x);

// from one angle towards another the short way round, by `most` at the most
export function towards(from, to, most = Infinity) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, d));
}

// The invented length of the day on a planet of another star, days (10 to 40 hours). Its period of revolution decides
// whether it has one: close in, the star's tides have stopped it, and it always shows the star the same side.
export const LOCKED = 15;
export const dayLength = (seed, orbitDays = Infinity) => (orbitDays < LOCKED ? null : (10 + 30 * (Math.abs(seed * 0.618034) % 1)) / 24);
