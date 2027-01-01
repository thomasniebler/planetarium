// The ship's controls, shared by its two pilots (pilot.js among planets, ../galaxy/spaceship.js between the stars), so that
// a stick held over keeps steering when one hands over to the other. Keys, an analogue stick (../gamepad.js) and a script's
// plan (planetarium.steer) add up.
const TURN_KEYS = { ArrowLeft: [1, 0, 0], ArrowRight: [-1, 0, 0], KeyA: [1, 0, 0], KeyD: [-1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], KeyQ: [0, 0, 1], KeyE: [0, 0, -1] };
const SIDEWAYS = new Set(['KeyA', 'KeyD']);
export const SHIP_KEYS = new Set([...Object.keys(TURN_KEYS), 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight']);
const TURN = 0.9, ROLL = 1.3;      // rad/s with a key held, and how much faster it rolls
const clamp = (v) => Math.max(-1, Math.min(1, v));

export function createHelm() {
  const stick = { x: 0, y: 0, throttle: 0 };
  let plan = null;
  return {
    // does something else have A and D just now (a slider, the landing by hand)?
    taken: () => false,
    // x: to the right, y: nose up, throttle: faster or slower; all -1 to 1
    stick(x = 0, y = 0, throttle = 0) { stick.x = clamp(x); stick.y = clamp(y); stick.throttle = clamp(throttle); },
    // for scripts: hold this for so many seconds. turn: 1 rolls to the right
    control({ x = 0, y = 0, turn = 0, seconds = 1 } = {}) { plan = { x: clamp(x), y: clamp(y), turn: clamp(turn), left: Math.max(0, Math.min(120, seconds)) }; return true; },
    clear() { plan = null; },
    // what the hands want in these dt seconds: [yaw, pitch, roll] in radians, or null if nobody steers
    turn(keys, dt) {
      const v = [-stick.x, stick.y, 0], taken = this.taken();
      for (const code of keys) { const t = TURN_KEYS[code]; if (t && !(taken && SIDEWAYS.has(code))) for (let k = 0; k < 3; k++) v[k] += t[k]; }
      let time = dt; const by = [0, 0, 0];
      if (plan) { time = Math.min(dt, plan.left); by[0] = -plan.x * time; by[1] = plan.y * time; by[2] = -plan.turn * time; plan.left -= dt; if (plan.left <= 0) plan = null; }
      for (let k = 0; k < 3; k++) by[k] = (by[k] + clamp(v[k]) * dt) * TURN * (k === 2 ? ROLL : 1);
      return by.some((a) => a !== 0) ? by : null;
    },
    // -1 to 1: W, S and the triggers
    throttle: (keys) => clamp((keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) + stick.throttle),
  };
}
export const helm = createHelm();
