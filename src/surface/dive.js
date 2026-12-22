// Swimming and diving on foot, as plain numbers (tests/dive.test.mjs).

const RATE = 1.5;                  // m/s up or down
const CLEAR = 0.5;                 // m the eye keeps from the bottom
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The height of the swimmer's feet. top: where they are while the eye is just above calm water; ground: the bottom;
// wave: how far the water is lifted here; dive: metres below that. The deeper, the less the waves carry.
export function swimFloor(top, ground, wave, dive, eye) {
  const y = top + wave * (1 - smooth(0, 2, dive)) - dive;
  return Math.max(y, Math.min(top, ground - eye + Math.max(CLEAR, eye - (top - ground))));      // (never above calm water because of the bottom)
}

// How deep after dt seconds. keys: 1 down, -1 up; pitch: where one looks (rad, below the horizon is negative); ahead: speed
// forward in m/s. Looking steeply down while swimming goes under; once under, one goes where one looks.
export function diveStep(dive, { keys = 0, pitch = 0, ahead = 0, depth = 0, dt = 0 }) {
  const steer = dive > 0.3 || pitch < -0.6 ? -Math.sin(pitch) * Math.max(-1, Math.min(1, ahead)) : 0;
  return Math.max(0, Math.min(dive + (keys + steer) * RATE * dt, Math.max(0, depth)));
}
