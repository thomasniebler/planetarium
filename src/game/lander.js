// Landing by hand: the last 150 metres, flown by whoever wants to. This file is only the flying and the marks for it, no
// drawing, so all of it is tested in node (tests/lander.test.mjs).
//
// Real: the gravity of the world, a longer way to brake where it is strong, drag and gusts where there is air. Invented: the
// ship with its thrust and its fuel, and thrusters that press it down where gravity alone would take minutes (Phobos).
//
// Metres and seconds. x east, y up, z south, counted from the middle of the landing pad; y is where the feet are.

export const PAD = 14;               // m: further out nothing is level
export const TOP = 150;              // m: no higher than this one gets the ship by hand
const SLOWEST = 1.3;                 // m/s²: gravity and thrusters together pull at least this much
const TILT = 0.42, TILT_RATE = 3.2;  // rad; how quickly the ship leans over (1/s)
const NUDGE = 1.6;                   // m/s²: sideways by the small thrusters, without the engine
const AIR = 1.2;                     // kg/m³ where drag and wind are as strong as at home

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const pullOf = (g) => Math.max(g, SLOWEST);
export const thrustOf = (g) => pullOf(g) * 1.75 + 2.2;       // the engine, m/s²
// Seconds of full thrust the best possible landing takes from that height (free fall, then one long burn)
export function leastBurn(h, sink, g) {
  const a = thrustOf(g) - pullOf(g), way = (sink * sink + 2 * pullOf(g) * h) / (2 * (a + pullOf(g))); return Math.sqrt(2 * way / a);
}
export const tankFor = (h, sink, g) => 6 + 3 * leastBurn(h, sink, g);

// The marks. sink, drift: m/s down and sideways; off: m from the middle; tilt: rad
export const GRADES = ['feather', 'good', 'rough', 'crash'];
export function judge({ sink, drift, off, tilt = 0, fuel = 0, bumps = 0 }) {
  const grade = sink > 5 || drift > 3.6 || tilt > 0.33 ? 'crash' : sink > 2.4 || drift > 1.8 ? 'rough' : sink > 1.1 || drift > 0.8 || off > 5 ? 'good' : 'feather';
  if (grade === 'crash') return { grade, points: 0 };
  const lost = 9 * Math.max(0, sink - 0.6) + 9 * Math.max(0, drift - 0.3) + 2.2 * Math.max(0, off - 1.5) + 15 * bumps + 10 * (1 - clamp(fuel / 0.45, 0, 1));
  return { grade, points: Math.round(clamp(100 - lost, 5, 100)) };
}

// at: { x, y, z }, v: { x, y, z }, yaw: which way the pilot looks (rad, as three.js counts it); g: m/s², air: kg/m³
export function createLander({ at, v, yaw = 0, g, air = 0, seed = 1 }) {
  const pull = pullOf(g), push = thrustOf(g), tank = tankFor(at.y, Math.max(0, -v.y), g);
  const s = { x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, yaw, lx: 0, lz: 0, thrust: 0, burn: tank, fuel: 1, bumps: 0, t: 0, wind: [0, 0], landed: null };
  const thick = Math.min(3, Math.sqrt(air / AIR)), gust = Math.min(1, air / AIR) * 5;       // m/s: a fresh breeze on the Earth, nothing on the Moon
  // stick: x to the right, y forwards (as the pilot looks), thrust 0..1, turn -1..1
  function step(dt, { x = 0, y = 0, thrust = 0, turn = 0 } = {}) {
    s.t += dt; s.yaw += turn * 1.4 * dt;
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), l = Math.max(1, Math.hypot(x, y)), wx = (x * cos - y * sin) / l, wz = (-x * sin - y * cos) / l;
    const k = 1 - Math.exp(-TILT_RATE * dt); s.lx += (wx * TILT - s.lx) * k; s.lz += (wz * TILT - s.lz) * k;       // which way the top leans
    const wants = s.burn > 0 ? clamp(thrust, 0, 1) : 0; s.thrust += (wants - s.thrust) * (1 - Math.exp(-(wants > s.thrust ? 9 : 14) * dt));
    s.burn = Math.max(0, s.burn - wants * dt); s.fuel = s.burn / tank;
    const tilt = Math.hypot(s.lx, s.lz), a = push * s.thrust, side = tilt > 1e-6 ? Math.sin(tilt) / tilt : 1;
    let ax = a * side * s.lx + NUDGE * wx, ay = a * Math.cos(tilt) - pull, az = a * side * s.lz + NUDGE * wz;
    s.wind[0] = gust * (0.6 * Math.sin(0.31 * s.t + seed) + 0.4 * Math.sin(0.83 * s.t + 2.1 * seed)); s.wind[1] = gust * (0.6 * Math.sin(0.27 * s.t + 1.7 * seed) + 0.4 * Math.sin(0.71 * s.t + 0.6 * seed));
    const near = clamp(s.y / 25, 0.15, 1), rx = s.vx - s.wind[0] * near, rz = s.vz - s.wind[1] * near, c = 0.012 * thick * thick;
    ax -= (0.11 * thick + c * Math.abs(rx)) * rx; az -= (0.11 * thick + c * Math.abs(rz)) * rz; ay -= c * Math.abs(s.vy) * s.vy;
    if (!x && !y) { ax -= 0.55 * s.vx; az -= 0.55 * s.vz; }                 // hands off: it comes to rest sideways by itself
    s.vx += ax * dt; s.vy += ay * dt; s.vz += az * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
  }
  return {
    state: s, tank,
    get tilt() { return Math.hypot(s.lx, s.lz); }, get drift() { return Math.hypot(s.vx, s.vz); }, get off() { return Math.hypot(s.x, s.z); },
    // floor(x, z): height of the ground under the feet; ok(x, z): may one stand there? Returns null, 'bump' (no place to
    // stand: the ship has pushed itself off again) or 'landed' (state.landed has the marks)
    update(dt, stick, floor, ok = () => true) {
      if (s.landed) return null;
      for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 0.02) {        // (small steps: a slow phone lands like a quick one)
        step(Math.min(left, 0.02), stick);
        const h = floor(s.x, s.z); if (s.y > h) continue;
        const d = Math.hypot(s.x, s.z); s.y = h;
        if (d > PAD || !ok(s.x, s.z)) {
          s.bumps++; s.vy = Math.sqrt(2 * pull * 16); if (d > 1) { const q = Math.min(4, 0.4 * d) / d; s.vx = -s.x * q; s.vz = -s.z * q; }
          s.burn = Math.max(s.burn, leastBurn(16, 0, g) * 1.6); s.fuel = s.burn / tank; return 'bump';
        }
        const how = { sink: -s.vy, drift: Math.hypot(s.vx, s.vz), off: d, tilt: Math.hypot(s.lx, s.lz), fuel: s.fuel, bumps: s.bumps };
        s.landed = { ...how, ...judge(how) }; s.vx = s.vy = s.vz = 0; s.thrust = 0; return 'landed';
      }
      return null;
    },
  };
}

// A pilot made of a few lines, for planetarium.lander({ auto: true }) and the tests: down along the fastest curve one can still brake from
export function copilot(s, g, floor = 0) {
  const h = Math.max(0, s.y - floor), a = thrustOf(g) - pullOf(g), want = -Math.min(0.75 + Math.sqrt(2 * 0.3 * a * Math.max(0, h - 2)), 16), sin = Math.sin(s.yaw), cos = Math.cos(s.yaw);
  const wx = clamp(-0.12 * s.x - 0.55 * s.vx, -1, 1), wz = clamp(-0.12 * s.z - 0.55 * s.vz, -1, 1);
  return { x: wx * cos - wz * sin, y: -wx * sin - wz * cos, thrust: clamp(pullOf(g) / thrustOf(g) + 1.4 * (want - s.vy) / a, 0, 1), turn: 0 };
}
