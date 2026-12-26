// Low flight: how the ship flies close above a planet, like an aeroplane rather than like a cursor. Only the flying, no
// drawing, so all of it is tested in node (tests/skim.test.mjs).
//
// Real: curves by banking, with a radius that grows with the square of the speed. Invented: the drive, which holds the
// ship up at any speed and stands 9 g, and the way it never hits the ground: it looks ahead and pulls up by itself.
//
// Places are metres round the planet's centre (three doubles), so nothing has to be changed when the ground's frame
// does. U: straight up; F: the level direction the ship flies in, carried along over the globe.

export const LOWEST = 9;             // m: closer to the ground (or a roof) it does not go
export const ceilingOf = (R) => Math.min(4000, 0.1 * R);     // m: above that it is flight in space again
export const doorOf = (R) => 0.35 * ceilingOf(R);            // m: and it begins below this
export const fastest = (R) => Math.min(320, 0.012 * R);      // m/s at full throttle. On a small moon one would be round it in no time
export const BOOST = 2;
const G = 88, TURN = 0.95, BANK = 1.12, CLIMB = 0.85, DIVE = 0.6, STEEPEST = 1.25;     // m/s²; rad/s; rad
const AHEAD = [0.12, 0.3, 0.55, 0.85, 1.2, 1.7, 2.3, 3, 4, 5.5];                          // s: where it looks at the ground
const HOLD = [LOWEST + 3, 1500];     // m: heights it can keep above the ground

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, ka, b, kb) => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];

// at: place, nose: direction (both any length); speed: m/s; R: the planet's radius
// ground(u): height of what lies below that direction, high(p): height of a place, both m above the same level
export function createSkim({ at, nose, speed = 0, R, ground, high }) {
  const U0 = unit(at), up = clamp(dot(unit(nose), U0), -1, 1); let flat = mix(nose, 1, U0, -dot(nose, U0));
  if (Math.hypot(...flat) < 1e-3 * Math.hypot(...nose)) flat = cross(U0, Math.abs(U0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  const top = fastest(R), s = { P: [...at], U: U0, F: unit(flat), v: clamp(speed, 0, top * BOOST), climb: clamp(Math.asin(up), -DIVE, CLIMB), bank: 0, turn: 0, spin: 0, hold: null, alt: 0, saved: 0, metres: 0, t: 0 };
  const below = () => ground(s.U); s.alt = high(s.P) - below();

  function step(dt, { x = 0, y = 0, throttle = 0, boost = false }) {
    s.t += dt; x = clamp(x, -1, 1); y = clamp(y, -1, 1);
    const { U, F } = s, y0 = high(s.P);
    // the slope that clears what lies ahead at height h, seen from here: the steepest of all those needed
    const slope = (h, from = 0) => { let k = -9; for (const t of AHEAD) { if (t < from) continue; const d = t * Math.max(s.v, 22), g = ground(mix(U, Math.cos(d / R), F, Math.sin(d / R))); k = Math.max(k, (g + h - y0) / d); } return Math.atan(k); };
    const least = slope(LOWEST), here = below();
    let want;
    if (s.hold !== null) { s.hold = clamp(s.hold * Math.exp(1.1 * y * dt), ...HOLD); want = clamp(slope(s.hold), -0.4, 1); }
    else want = y >= 0 ? y * CLIMB : y * DIVE;
    s.saved = Math.max(0, s.saved - dt); if (least > want + 0.02) { if (s.hold === null && s.climb < least) s.saved = 0.6; want = Math.min(STEEPEST, least); }
    const quick = Math.min(1.9, G / Math.max(s.v, 1));
    s.climb += clamp((want - s.climb) * (least >= want ? 9 : 3.2), -quick, quick * (least >= want ? 1.8 : 1)) * dt;
    // speed: a wall ahead costs some of it
    const goal = clamp(throttle, 0, 1) * top * (boost ? BOOST : 1) * (1 - 0.75 * clamp((least - 0.7) / 0.5, 0, 1));
    s.v += (goal - s.v) * (1 - Math.exp(-(goal < s.v ? 1.1 : 0.75) * dt)); if (goal === 0 && s.v < 0.3) s.v = 0;
    // round the curve; standing still it just turns
    const bends = x * Math.min(TURN, G / Math.max(s.v, 1)); s.turn += (bends - s.turn) * (1 - Math.exp(-4.5 * dt));
    const lean = x * BANK * clamp(s.v / (0.3 * top), 0.12, 1); s.bank += (lean - s.bank) * (1 - Math.exp(-4 * dt));
    if (s.spin) { const w = s.spin - Math.sign(s.spin) * Math.min(Math.abs(s.spin), 6.2 * dt); s.spin = w; }
    const right = cross(F, U); let f = mix(F, Math.cos(s.turn * dt), right, Math.sin(s.turn * dt));
    // along the globe, and up
    const d = s.v * Math.cos(s.climb) * dt, a = d / R, r = Math.hypot(...s.P) + s.v * Math.sin(s.climb) * dt, u = unit(mix(U, Math.cos(a), f, Math.sin(a)));
    f = mix(f, Math.cos(a), U, -Math.sin(a)); s.F = unit(mix(f, 1, u, -dot(f, u))); s.U = u; s.P = u.map((q) => q * r); s.metres += s.v * dt;
    // whatever has not been seen coming (or if it hangs too low while it stands): up, quickly but not at once
    const h = high(s.P) - below(), lack = LOWEST - h;
    if (lack > 0) { const lift = Math.min(lack, Math.max(lack - 4, (6 + 5 * lack) * dt)); s.P = u.map((q) => q * (r + lift)); s.climb = Math.max(s.climb, 0); }
    else if (s.hold !== null && s.v < 20) { const k = (s.hold - h) * (1 - s.v / 20); s.P = u.map((q) => q * (r + clamp(k, -14, 22) * Math.min(1, 1.5 * dt))); }
    else if (s.v < 20 && y) s.P = u.map((q) => q * (r + y * 14 * (1 - s.v / 20) * dt));                 // hovering: straight up and down
    s.alt = high(s.P) - below();
  }
  return {
    state: s, top,
    get speed() { return s.v; },
    // keep this height above the ground (null: none, true: the present one)
    follow(h) { s.hold = h === null || h === false ? null : clamp(h === true ? s.alt : h, ...HOLD); return s.hold; },
    roll(way) { if (s.spin || !way) return false; s.spin = 2 * Math.PI * Math.sign(way); return true; },
    // how far over it lies, the stunt included
    get lean() { return s.bank + (s.spin ? Math.sign(s.spin) * (2 * Math.PI - Math.abs(s.spin)) : 0); },
    update(dt, stick = {}) { for (let left = Math.min(dt, 0.25); left > 1e-6; left -= 0.025) step(Math.min(left, 0.025), stick); return s; },
  };
}
