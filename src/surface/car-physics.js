// How the car moves: a rigid body on four sprung wheels over the ground's height function, with the world's real
// gravity and air. No three.js and no page in here, so that it can be tested (and later run elsewhere) on its own.
// Axes as in the surface view: y up; the car's nose points to its own -z, its right side to +x.
//
// Real: gravity, free flight, air drag (density from the ideal gas law), grip = friction x load, buoyancy.
// Invented: the car, and its thrusters. On light worlds they press it to the ground, for with the Moon's gravity alone no
// tyre can push harder than 1.3 m/s². They only work at the ground, so a jump is as long as it really would be –
// except on worlds so light that one would not come down for minutes. After a landing they keep it from bouncing. On the ground, the invented thrusters also
// stabilise yaw and lateral slip for predictable game controls. Explicit handbrake deliberately disables this aid.

export const MASS = 950;                  // kg
export const WHEEL_R = 0.45;              // m
export const HARD = [[-0.98, 0.25, -1.32], [0.98, 0.25, -1.32], [-0.98, 0.25, 1.22], [0.98, 0.25, 1.22]];   // where the springs start: FL, FR, RL, RR
export const REACH = 0.55, SAG = 0.18;    // m: spring length when hanging free, how far it gives at rest
export const PRESS = 7.5;                 // m/s²: the thrusters make up what gravity lacks to this
export const LIGHT_G = 1.0;               // m/s²: below this the thrusters also help one come down
const POWER = 420e3, V_MAX = 95, BOOST = 11, CDA = 0.95, HUG = 6, DIVE = 9;
export const RAM = 4;                      // invented: against a car that can be pushed away the rover counts as so many times its weight
const BUMP = 0.38, REBOUND = 1.0;           // dampers, as a share of the critical value: soft going in, firm coming out, so that a landing does not throw it up again
const HOLD_H = 0.6, HOLD_T = 0.45;          // m, s: so far off the ground, and so long, the thrusters still pull it back down
const SETTLE = 0.6;                        // s after a landing in which the thrusters stop it from bouncing off
const INERTIA = [820, 1080, 420];         // kg m², about x (pitch), y (yaw), z (roll)
const HULL = [[-0.8, -0.2, -1.75], [0.8, -0.2, -1.75], [-0.8, -0.2, 1.65], [0.8, -0.2, 1.65], [-0.5, 1.15, -0.1], [0.5, 1.15, -0.1], [-0.5, 1.15, 0.8], [0.5, 1.15, 0.8]];
export const GRIP = { rock: 0.95, desert: 0.85, ice: 0.5, lava: 1, terran: 0.95, ocean: 0.85, city: 1.15 };
const ROLLING = { rock: 0.03, desert: 0.045, ice: 0.012, lava: 0.025, terran: 0.035, ocean: 0.045, city: 0.012 };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// kg/m³ of the air: ideal gas; carbon dioxide on Venus and Mars, else about nitrogen
export const airDensity = (spec) => (spec.pressureBar || 0) * 1e5 * (spec.kind === 'desert' ? 0.044 : 0.029) / (8.314 * Math.max(30, spec.tempK || 280));
// speed at which the motor can only just keep up with the air, m/s
export const topSpeed = (rho) => Math.min(V_MAX, rho > 0 ? Math.cbrt(2 * POWER * 0.85 / (rho * CDA)) : V_MAX);

// Keyboard and touch use the same service brake. Air tricks keep their brake
// modifier; a rear-wheel lock is now only an explicit scripted handbrake.
export function manualDrive({ throttle = 0, steer = 0, brake = false, boost = false, air = false } = {}) {
  const f = clamp(throttle, -1, 1), r = clamp(steer, -1, 1);
  return { throttle: f, steer: r, brake: brake && !air ? 1 : 0,
    handbrake: false, boost: !!boost && !brake, ...(air && brake && { pitch: f, roll: r }) };
}

// how far (x, z) is from something one can hit, m; 0 inside
export function gapTo(o, x, z) {
  const ux = x - o.x, uz = z - o.z; if (o.hx === undefined) return Math.max(0, Math.hypot(ux, uz) - o.r); const c = o.c ?? 1, e = o.s ?? 0;
  return Math.hypot(Math.max(0, Math.abs(c * ux + e * uz) - o.hx), Math.max(0, Math.abs(c * uz - e * ux) - o.hz));
}

// ground(x, z): height; water: null, a level (falling away as the world curves, planetR in m), or a function of the place
// solids(x, z, r): the things near by that one can hit: { x, z, r } posts and rocks, { x, z, hx, hz } boxes (c, s: the direction of their x, if they are turned); top: their height,
// low: what is below that passes under them; yields: it is free to move, and is pushed away (wrecks.js)
export function createCarPhysics({ g, rho = 0, kind = 'rock', ground, water = null, planetR = 1e9, solids = () => [], onHit = () => {} }) {
  const press = Math.max(0, PRESS - g), load = Math.max(g, PRESS), K = MASS * load / (4 * SAG), C = 2 * Math.sqrt(K * MASS / 4), Cin = BUMP * C, Cout = REBOUND * C;
  let mu0 = GRIP[kind] ?? 0.9, crr = ROLLING[kind] ?? 0.03; const fallG = Math.max(g, LIGHT_G);
  const s = {
    p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], q: [0, 0, 0, 1],
    wheels: HARD.map(() => ({ comp: SAG, load: 0, touch: false, steer: 0, spin: 0, turn: 0, slip: 0, at: [0, 0, 0], n: [0, 1, 0] })),
    touching: 4, wet: 0, steer: 0, fuel: 1, boosting: false, air: null, landed: null, flipT: 0, settle: 0, scrape: 0, speed: 0, gForce: 1,
  };
  const M = [1, 0, 0, 0, 1, 0, 0, 0, 1];         // rotation, row by row
  function matrix() {
    const [x, y, z, w] = s.q;
    M[0] = 1 - 2 * (y * y + z * z); M[1] = 2 * (x * y - z * w); M[2] = 2 * (x * z + y * w);
    M[3] = 2 * (x * y + z * w); M[4] = 1 - 2 * (x * x + z * z); M[5] = 2 * (y * z - x * w);
    M[6] = 2 * (x * z - y * w); M[7] = 2 * (y * z + x * w); M[8] = 1 - 2 * (x * x + y * y);
  }
  const out = (a) => [M[0] * a[0] + M[1] * a[1] + M[2] * a[2], M[3] * a[0] + M[4] * a[1] + M[5] * a[2], M[6] * a[0] + M[7] * a[1] + M[8] * a[2]];
  const into = (a) => [M[0] * a[0] + M[3] * a[1] + M[6] * a[2], M[1] * a[0] + M[4] * a[1] + M[7] * a[2], M[2] * a[0] + M[5] * a[1] + M[8] * a[2]];
  const F = [0, 0, 0], T = [0, 0, 0];
  function push(f, r) {                          // force f at r from the centre of mass
    F[0] += f[0]; F[1] += f[1]; F[2] += f[2];
    T[0] += r[1] * f[2] - r[2] * f[1]; T[1] += r[2] * f[0] - r[0] * f[2]; T[2] += r[0] * f[1] - r[1] * f[0];
  }
  const velAt = (r) => { const c = cross(s.w, r); return [s.v[0] + c[0], s.v[1] + c[1], s.v[2] + c[2]]; };
  function normal(x, z, h, e = 0.4) {
    const nx = h - ground(x + e, z), nz = h - ground(x, z + e), l = Math.hypot(nx, e, nz);
    return [nx / l, e / l, nz / l];
  }
  const sea = typeof water === 'function' ? water : (x, z) => (water === null ? -1e9 : water - (x * x + z * z) / (2 * planetR));

  // an impulse j along the unit vector n at r from the centre of mass
  function knock(n, r, j) {
    for (let k = 0; k < 3; k++) s.v[k] += n[k] * j / MASS;
    const t = into(cross(r, n)).map((x, k) => x * j / INERTIA[k]), tw = out(t);
    for (let k = 0; k < 3; k++) s.w[k] += tw[k];
  }
  const give = (n, r) => { const t = into(cross(r, n)); return 1 / MASS + t[0] * t[0] / INERTIA[0] + t[1] * t[1] / INERTIA[1] + t[2] * t[2] / INERTIA[2]; };

  // c: { throttle -1..1, steer -1..1 (right), brake 0..1, handbrake, boost, pitch -1..1, roll -1..1 }
  function step(dt, c) {
    matrix();
    const up = [M[1], M[4], M[7]], fwd = [-M[2], -M[5], -M[8]], right = [M[0], M[3], M[6]];
    const vf = dot(s.v, fwd), sp = Math.hypot(...s.v);
    F.fill(0); T.fill(0);

    // Use total speed in the ground plane, rather than only forward speed: when
    // sliding sideways the old limit increased steering lock, amplifying a spin.
    const sideSpeed = dot(s.v, right), planarSpeed = Math.hypot(vf, sideSpeed);
    const input = clamp(c.steer || 0, -1, 1), assisted = !c.handbrake;
    const most = Math.min(0.60, Math.atan(2.54 * mu0 * load * 0.92 / Math.max(1, planarSpeed ** 2)));
    const want = input * most;
    s.steer += clamp(want - s.steer, -5.0 * dt, 5.0 * dt);

    // Full steering at racing speed should slow the car progressively, not
    // demand more lateral grip than the ground can supply. Straight-line top
    // speed and braking on different surfaces still use the real tyre model.
    let touching = 0; const lie = [0, 0, 0];
    const thr = clamp(c.throttle, -1, 1), reverse = thr < 0 && vf < 1.5;
    const bend = assisted && vf > 0 && s.touching > 1 ? Math.abs(input) : 0;
    const tightSpeed = 7 + 7 * Math.sqrt(mu0 * load / 9.81);
    const cornerSpeed = V_MAX - (V_MAX - Math.min(V_MAX, tightSpeed)) * Math.sqrt(bend);
    const cornerBrake = bend > 0 ? clamp((planarSpeed - cornerSpeed) / 9, 0, 0.85) : 0;
    const braking = Math.max(clamp(c.brake || 0, 0, 1), thr < 0 && !reverse ? -thr : 0, cornerBrake);
    const top = Math.min(1, Math.max(0, (cornerSpeed - planarSpeed) / 6));
    const drive = braking ? 0 : (reverse ? (vf > -12 ? thr * 0.6 : 0) : thr * top) * Math.min(MASS * load * 1.05, POWER / Math.max(4, Math.abs(vf)));
    for (let i = 0; i < 4; i++) {
      const W = s.wheels[i], hp = out(HARD[i]), front = i < 2;
      W.steer = front ? s.steer : -s.steer * 0.22 * clamp(1 - Math.abs(vf) / 14, 0, 1);         // all four steer when slow
      const cx = s.p[0] + hp[0] - up[0] * REACH, cy = s.p[1] + hp[1] - up[1] * REACH, cz = s.p[2] + hp[2] - up[2] * REACH;
      const h = ground(cx, cz), old = W.comp;
      W.touch = false; W.load = 0; W.slip = 0;
      let comp = 0;
      if (cy - h < WHEEL_R * 1.6 && up[1] > 0.15) {
        const n = normal(cx, cz, h), gap = (cy - h) * n[1] - WHEEL_R;
        comp = clamp(-gap / Math.max(0.35, dot(up, n)), 0, REACH + 0.25);
        if (comp > 0) {
          W.touch = true; W.n = n; touching++; lie[0] += n[0]; lie[1] += n[1]; lie[2] += n[2];
          const vel = (comp - old) / dt;
          let N = K * comp + (vel > 0 ? Cin : Cout) * clamp(vel, -4, 6);
          if (comp > 0.42) N += K * (vel > 0 ? 5 : 1) * (comp - 0.42);                    // bump stop: rubber, it gives little back
          N = clamp(N, 0, MASS * load * 9);
          W.load = N;
          const r = [cx + up[0] * comp - n[0] * WHEEL_R - s.p[0], cy + up[1] * comp - n[1] * WHEEL_R - s.p[1], cz + up[2] * comp - n[2] * WHEEL_R - s.p[2]];
          W.at = [r[0] + s.p[0], r[1] + s.p[1], r[2] + s.p[2]];
          push([n[0] * N, n[1] * N, n[2] * N], r);
          // tyre: along and across the wheel, in the plane of the ground
          const cs = Math.cos(W.steer), sn = Math.sin(W.steer);
          let a = [fwd[0] * cs + right[0] * sn, fwd[1] * cs + right[1] * sn, fwd[2] * cs + right[2] * sn];
          const an = dot(a, n); a = a.map((x, k) => x - an * n[k]); const al = Math.hypot(...a) || 1; a = a.map((x) => x / al);
          const b = cross(a, n), vc = velAt(r), vl = dot(vc, a), vs = dot(vc, b);
          const lock = c.handbrake && !front, mu = mu0 * (lock ? 0.7 : front ? 1.03 : 1), limit = mu * N;
          let fs = -limit * Math.tanh(7.5 * vs / (Math.abs(vl) + 1.2));
          const most1 = Math.abs(vs) * MASS * 0.09 / dt; fs = clamp(fs, -most1, most1);
          let fl = lock ? 0 : drive / 4 * (N / (MASS * load / 4) * 0.5 + 0.5);
          const slow = (lock ? 0.75 * limit : braking * 1.1 * limit) + (crr * N) + (thr === 0 ? 0.05 * N : 0);
          fl -= Math.sign(vl) * Math.min(slow, Math.abs(vl) * MASS * 0.22 / dt);
          const all = Math.hypot(fl, fs), over = all / Math.max(1, limit);
          if (over > 1) {                                    // steering first, then what grip is left for the motor
            fs = clamp(fs, -0.85 * limit, 0.85 * limit); const rest = Math.sqrt(limit * limit - fs * fs); fl = clamp(fl, -rest, rest);
          }
          W.slip = clamp(Math.max(Math.abs(vs) / 5, (over - 1) * 1.4, lock ? Math.abs(vl) / 6 : 0), 0, 1) * Math.min(1, sp / 3 + Math.abs(thr) * 0.4);
          W.spin = lock ? 0 : (vl + (over > 1 && drive ? Math.sign(drive) * 6 * Math.min(2, over - 1) : 0)) / WHEEL_R;
          // (applied nearer to the centre of mass than the ground is: the car leans, but does not trip over its tyres)
          const lift = [r[0] + n[0] * 0.44, r[1] + n[1] * 0.44, r[2] + n[2] * 0.44];
          push([a[0] * fl + b[0] * fs, a[1] * fl + b[1] * fs, a[2] * fl + b[2] * fs], lift);
        }
      }
      if (!W.touch) W.spin += (drive ? Math.sign(drive) * 60 * dt : -W.spin * 0.5 * dt);
      W.spin = clamp(W.spin, -260, 260);
      W.comp = W.touch ? Math.min(comp, 0.5) : Math.max(0, old - 3 * dt);
      W.turn = (W.turn + W.spin * dt) % (Math.PI * 2);
    }

    // --- water: it floats, driven by a jet
    let wet = 0;
    if (water !== null) {
      const lvl = sea(s.p[0], s.p[2]);
      if (s.p[1] - lvl < 3) {
        for (let i = 0; i < 4; i++) {
          const r = out(HULL[i]), d = clamp(lvl - (s.p[1] + r[1]), 0, 0.9);
          if (!d) continue;
          wet += 0.25; const vy = velAt(r)[1], k = MASS * g / (4 * 0.32);
          push([0, k * d - 1.5 * Math.sqrt(k * MASS / 4) * vy, 0], r);
        }
        if (wet) {
          const side = dot(s.v, right), m = MASS * wet;
          for (let k = 0; k < 3; k += 2) F[k] += fwd[k] * m * (thr * 7 - vf * 0.08 - vf * Math.abs(vf) * 0.012) - right[k] * m * side * 1.6;
          const wy = dot(s.w, up);
          for (let k = 0; k < 3; k++) T[k] += up[k] * wet * INERTIA[1] * (-c.steer * (0.5 + Math.min(1, sp / 6)) * 1.5 - wy * 2) - (s.w[k] - up[k] * wy) * wet * 900;
        }
      }
    }
    s.wet = wet;

    // --- hull against the ground
    s.scrape = 0;
    for (const pt of HULL) {
      const r = out(pt), x = s.p[0] + r[0], y = s.p[1] + r[1], z = s.p[2] + r[2], deep = ground(x, z) - y;
      if (deep <= 0) continue;
      const v = velAt(r), n = normal(x, z, y + deep), vn = dot(v, n), N = clamp(K * (vn < 0 ? 1.6 : 0.6) * deep - 0.42 * C * 1.6 * vn, 0, MASS * load * 12);
      const t = v.map((q, k) => q - vn * n[k]), tl = Math.hypot(...t) || 1, f = Math.min(0.45 * N, tl * MASS * 0.1 / dt);
      push([n[0] * N - t[0] / tl * f, n[1] * N - t[1] / tl * f, n[2] * N - t[2] / tl * f], r);
      s.scrape = Math.max(s.scrape, Math.min(1, tl / 15));
      if (vn < -5) onHit({ what: 'ground', speed: -vn });
    }

    // --- free forces
    const flying = !touching && !wet && !s.scrape;
    const dive = flying && c.throttle < 0 && !c.pitch;                                  // the thrusters shorten a jump on request
    F[1] -= MASS * (flying ? fallG + (dive ? DIVE : 0) : g);
    // the thrusters hold on a little longer than the wheels do, and press harder the faster it goes: else every ripple would be a jump
    const over = touching ? 0 : s.p[1] - ground(s.p[0], s.p[2]) - 0.57;
    if (!wet && up[1] > 0.4 && (touching || (over < HOLD_H && !(s.air?.t > HOLD_T)))) { const h = (press + Math.min(HUG, sp * 0.12)) * (touching ? 0.4 + 0.15 * touching : 1); for (let k = 0; k < 3; k++) F[k] -= up[k] * MASS * h; }
    if (s.settle > 0) {
      s.settle -= dt;
      if (!wet && up[1] > 0.4 && over < 0.6 && !c.pitch && !c.roll) {
        const n = normal(s.p[0], s.p[2], ground(s.p[0], s.p[2]), 1.2), off = dot(s.v, n);
        if (off > 0) for (let k = 0; k < 3; k++) F[k] -= n[k] * MASS * Math.min(30, 14 * off);
      }
    }
    const drag = 0.5 * rho * CDA * sp;
    for (let k = 0; k < 3; k++) F[k] -= drag * s.v[k];
    s.boosting = !!c.boost && !braking && !(bend > 0 && planarSpeed >= cornerSpeed - 4) && s.fuel > 0.02 && !(s.empty && s.fuel < 0.25);
    s.empty = s.boosting ? false : s.empty || s.fuel <= 0.02;
    if (s.boosting && vf < V_MAX * 1.15) for (let k = 0; k < 3; k++) F[k] += fwd[k] * MASS * BOOST;
    s.fuel = clamp(s.fuel + (s.boosting ? -dt / 4.5 : dt / 9), 0, 1);

    // --- ground stability: bounded fictional thruster forces, separate from the
    // tyre forces. Keep the nose and direction of travel together, and stop
    // rotation when the player centres the wheel. No aid for intentional drift,
    // free flight, or floating; ordinary brakes still depend on surface grip.
    if (touching && up[1] > 0.2) {
      const e = cross(up, lie.map((x) => x / touching)), wy = dot(s.w, up);
      for (let k = 0; k < 3; k++) T[k] += INERTIA[1] * (9 * e[k] - 1.2 * (s.w[k] - up[k] * wy));
      if (assisted && touching >= 2 && !wet) {
        const nl = Math.hypot(...lie) || 1, n = lie.map(x => x / nl);
        const b0 = cross(fwd, n), bl = Math.hypot(...b0) || 1, b = b0.map(x => x / bl);
        const lateral = dot(s.v, b), speed = dot(s.v, fwd);
        const yawTarget = -speed * Math.tan(s.steer) * (1 + 0.22 * clamp(1 - Math.abs(speed) / 14, 0, 1)) / 2.54;
        const contact = Math.min(1, touching / 3);
        const correction = clamp(-lateral * 5.5, -2.2 * mu0 * load, 2.2 * mu0 * load) * MASS * contact;
        const yawCorrection = clamp((yawTarget - dot(s.w, n)) * 18, -8, 8) * INERTIA[1] * contact;
        for (let k = 0; k < 3; k++) { F[k] += b[k] * correction; T[k] += n[k] * yawCorrection; }
      }
    }

    // --- in the air: gyros turn the car, and right it for the landing when left alone
    if (flying) {
      const a = [-(c.pitch || 0) * 5.5, -(c.steer || 0) * (c.roll ? 0 : 2.2), -(c.roll || 0) * 6], b = out(a);
      const x = s.p[0] + s.v[0] * 0.4, z = s.p[2] + s.v[2] * 0.4, n = normal(x, z, ground(x, z), 2), fix = c.pitch || c.roll ? 0 : 1;
      const e = cross(up, n), w = s.w;
      const flat = fix * (dot(up, n) < -0.95 ? 1 : 0);                                  // upside down: any way round will do
      for (let k = 0; k < 3; k++) T[k] += INERTIA[1] * 0.75 * (b[k] + fix * 9 * e[k] + flat * 5 * fwd[k] - (fix ? 3.6 : 1.3) * w[k]);
    } else if (touching < 2 && up[1] < 0.5) {                                           // lying on its side or roof
      const e = cross(up, [0, 1, 0]);
      if (sp < 3) s.flipT += dt;
      if (s.flipT > 0.9) for (let k = 0; k < 3; k++) T[k] += INERTIA[1] * (14 * e[k] + (up[1] < -0.9 ? 9 * fwd[k] : 0) - 2.5 * s.w[k]);
      if (s.flipT > 0.9 && s.flipT < 1.15) F[1] += MASS * (load + g);
      if (s.flipT > 3.5) s.flipT = 0;
    } else s.flipT = 0;

    // --- move on
    for (let k = 0; k < 3; k++) s.v[k] += F[k] / MASS * dt;
    const wl = into(s.w), tl = into(T), L = wl.map((x, k) => x * INERTIA[k]), gy = cross(wl, L);
    for (let k = 0; k < 3; k++) wl[k] = clamp(wl[k] + (tl[k] - gy[k]) / INERTIA[k] * dt, -9, 9);
    s.w = out(wl);
    for (let k = 0; k < 3; k++) s.p[k] += s.v[k] * dt;
    const [x, y, z, w] = s.q, [a, b, d] = s.w, hd = dt / 2;
    const q = [x + hd * (a * w + b * z - d * y), y + hd * (b * w + d * x - a * z), z + hd * (d * w + a * y - b * x), w - hd * (a * x + b * y + d * z)], ql = Math.hypot(...q);
    s.q = q.map((t) => t / ql);
    s.gForce += ((Math.hypot(F[0], F[1] + MASS * g, F[2]) / MASS / 9.81) - s.gForce) * Math.min(1, dt * 12);

    // --- never below the ground, whatever happened
    const gh = ground(s.p[0], s.p[2]);
    if (s.p[1] < gh + 0.12) { s.p[1] = gh + 0.12; if (s.v[1] < 0) s.v[1] *= -0.1; }

    // --- a jump: from the last wheel leaving the ground to the first one back
    if (flying) {
      const A = s.air ??= { t: 0, from: [...s.p], top: 0, turn: 0, pitch: 0, roll: 0 };
      if (dive) A.dived = true;
      A.t += dt; A.top = Math.max(A.top, s.p[1] - gh); A.pitch += wl[0] * dt; A.roll += wl[2] * dt;
    } else if (s.air) {
      if (s.air.t > 0.35) s.landed = { t: s.air.t, m: Math.hypot(s.p[0] - s.air.from[0], s.p[2] - s.air.from[2]), top: s.air.top, flips: Math.round(Math.abs(s.air.pitch) / 6.283), rolls: Math.round(Math.abs(s.air.roll) / 6.283), dived: !!s.air.dived, wheels: touching, wet: wet > 0 };
      if (s.air.t > 0.12) s.settle = SETTLE;
      s.air = null;
    }
    s.touching = touching;
    s.speed = vf;
  }

  // Things in the way: two circles, one under the nose and one under the tail
  function bump() {
    matrix();
    for (const o of solids(s.p[0], s.p[2], 4.5)) {
      if ((o.top !== undefined && s.p[1] - 0.35 > o.top) || s.p[1] < o.low) continue;
      for (const zz of [-0.95, 0.85]) {
        const r = out([0, 0, zz]), x = s.p[0] + r[0], z = s.p[2] + r[2], R = 1.02;
        let nx, nz, deep;
        if (o.hx !== undefined) {
          const c = o.c ?? 1, e = o.s ?? 0, ux = x - o.x, uz = z - o.z, dx = c * ux + e * uz, dz = c * uz - e * ux, qx = clamp(dx, -o.hx, o.hx), qz = clamp(dz, -o.hz, o.hz), d = Math.hypot(dx - qx, dz - qz);      // (c, s: which way its x points)
          if (d > 0) { if (d >= R) continue; nx = (dx - qx) / d; nz = (dz - qz) / d; deep = R - d; } else {
            const ex = o.hx - Math.abs(dx), ez = o.hz - Math.abs(dz);
            nx = ex < ez ? Math.sign(dx) || 1 : 0; nz = ex < ez ? 0 : Math.sign(dz) || 1; deep = Math.min(ex, ez) + R;
          }
          [nx, nz] = [c * nx - e * nz, e * nx + c * nz];
        } else {
          const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || 1e-6;
          if (d >= R + o.r) continue;
          nx = dx / d; nz = dz / d; deep = R + o.r - d;
        }
        const n = [nx, 0, nz], at = [r[0] - nx * R, r[1], r[2] - nz * R], vn = dot(velAt(at), n);
        if (o.yields) {                                          // a car: both get their share of the push
          const Y = o.yields, p = [s.p[0] + at[0], s.p[1] + at[1] - 0.1, s.p[2] + at[2]], close = Y.speed(n, p) - vn, back = [-nx, 0, -nz];
          if (close > 0) { const j = 1.25 * close / (give(n, at) / RAM + Y.give(back, p)); knock(n, at, j / RAM); Y.knock(back, p, j, close); if (close > 1.5) onHit({ what: 'rammed', speed: close, solid: o, at: p }); }
          s.p[0] += nx * deep * 0.25; s.p[2] += nz * deep * 0.25; Y.move(back, deep * 0.75); continue;
        }
        if (vn < -1 && o.breaks && -vn > o.breaks) {             // it gives way, and takes some speed with it
          const k = o.cost ?? 0.12; for (let i = 0; i < 3; i++) s.v[i] *= 1 - k;
          onHit({ what: 'broke', speed: -vn, solid: o }); break;
        }
        s.p[0] += nx * deep; s.p[2] += nz * deep;
        if (vn < 0) { knock(n, at, -(1 + (vn < -3 ? 0.28 : 0)) * vn / give(n, at)); if (vn < -2) onHit({ what: 'solid', speed: -vn, solid: o, n, at: [x - nx * R, s.p[1], z - nz * R] }); }
      }
    }
  }

  return {
    state: s, load, press, out, topSpeed: topSpeed(rho),
    // from here on the ground is of another kind
    setKind(k) { mu0 = GRIP[k] ?? 0.9; crr = ROLLING[k] ?? 0.03; },
    // yaw: 0 looks to -z, turning left; stands still on its wheels
    place(x, z, yaw = 0, height = 0) {
      const h = Math.max(ground(x, z), sea(x, z) - 0.2);
      s.p = [x, h + WHEEL_R + REACH - SAG - HARD[0][1] + height, z]; s.v = [0, 0, 0]; s.w = [0, 0, 0];
      // stand it along the slope
      const n = normal(x, z, ground(x, z), 1.2), f = [-Math.sin(yaw), 0, -Math.cos(yaw)], fn = dot(f, n), a = f.map((t, k) => t - fn * n[k]), al = Math.hypot(...a) || 1;
      const F1 = a.map((t) => t / al), Rt = cross(F1, n);
      const m = [Rt[0], n[0], -F1[0], Rt[1], n[1], -F1[1], Rt[2], n[2], -F1[2]], tr = m[0] + m[4] + m[8];
      let q;
      if (tr > 0) { const k = Math.sqrt(tr + 1) * 2; q = [(m[7] - m[5]) / k, (m[2] - m[6]) / k, (m[3] - m[1]) / k, k / 4]; }
      else if (m[0] > m[4] && m[0] > m[8]) { const k = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [k / 4, (m[1] + m[3]) / k, (m[2] + m[6]) / k, (m[7] - m[5]) / k]; }
      else if (m[4] > m[8]) { const k = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / k, k / 4, (m[5] + m[7]) / k, (m[2] - m[6]) / k]; }
      else { const k = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / k, (m[5] + m[7]) / k, k / 4, (m[3] - m[1]) / k]; }
      s.q = q; s.steer = 0; s.air = s.landed = null; s.flipT = s.settle = 0; s.fuel = 1;
      for (const W of s.wheels) { W.comp = SAG; W.spin = 0; }
      matrix();
    },
    yaw() { matrix(); return Math.atan2(M[2], M[8]); },
    axes() { matrix(); return { up: [M[1], M[4], M[7]], fwd: [-M[2], -M[5], -M[8]], right: [M[0], M[3], M[6]] }; },
    update(dt, controls) {
      // short steps: a wheel must not jump over a boulder's edge between two of them
      const n = clamp(Math.ceil(dt * 200), 1, 24), h = Math.min(dt, 0.12) / n;
      for (let i = 0; i < n; i++) { step(h, controls); if (i % 2 || n === 1) bump(); }
    },
  };
}

// Drives the car to a point: what to do with the wheel and the pedals right now. mem: kept between calls.
export function steerTo(state, yaw, x, z, stop, mem, dt) {
  const dx = x - state.p[0], dz = z - state.p[2], d = Math.hypot(dx, dz);
  if (d < stop) return Math.abs(state.speed) < 0.6 ? null : { throttle: 0, brake: 1, steer: 0 };
  let e = yaw - Math.atan2(-dx, -dz); e = Math.atan2(Math.sin(e), Math.cos(e));           // > 0: it lies to the right
  // stuck? back off for a moment, turning the other way
  mem.still = Math.abs(state.speed) < 0.7 && !state.air ? (mem.still ?? 0) + dt : 0;
  if (mem.still > 1.4) { mem.back = 1.3; mem.side = Math.random() < 0.5 ? -1 : 1; mem.still = 0; }
  if (mem.back > 0) { mem.back -= dt; mem.off = 1.2; return { throttle: -1, steer: -mem.side }; }
  if (mem.off > 0) { mem.off -= dt; return { throttle: 0.7, steer: mem.side * 0.6 }; }
  const v = Math.min(38, 3 + (d - stop) * 0.45) * (Math.abs(e) > 0.5 ? 0.3 : 1), more = v - state.speed;
  return { throttle: clamp(more * 0.4, 0, 1), brake: more < -2 ? clamp(-more * 0.15, 0, 1) : 0, steer: clamp(e * 2.2, -1, 1) };
}
