// The workshop behind the scenery (invented): everything about it that can be worked out without a picture. Where the tear
// in the canvas is and what counts as going through it, the notches of the gravity lever, and how loose things fall, float
// and pile up on the ceiling. Metres, seconds, y up; the canvas is the plane z = 0, the universe is on the side z > 0.

// ---- the canvas in the universe ----
// It hangs a little inside the farthest thing one can see, the afterglow of the Big Bang (1.39e7 kpc), in the plane of the
// Milky Way, where the dust hides whatever is behind it from every survey. A metre in the workshop is 200,000 kpc outside.
export const CANVAS = { kpc: 1.3e7, kpcPerM: 2e5, width: 40, height: 26, eye: 1.65 };

// the tear: half its width at the height y (m), left and right. It starts on the floor and closes at 3.45 m.
const LEFT = [[0, 0.5], [0.18, 0.62], [0.42, 0.55], [0.7, 0.78], [1.05, 0.7], [1.4, 0.93], [1.7, 0.8], [2.05, 0.86], [2.35, 0.6], [2.7, 0.52], [3.0, 0.27], [3.25, 0.2], [3.45, 0]];
const RIGHT = [[0, 0.56], [0.25, 0.5], [0.5, 0.72], [0.85, 0.66], [1.2, 0.9], [1.5, 0.78], [1.9, 0.95], [2.2, 0.68], [2.5, 0.66], [2.8, 0.38], [3.1, 0.33], [3.45, 0]];
export const TEAR = { left: LEFT, right: RIGHT, top: 3.45, widest: 0.95 };
const along = (list, y) => { for (let i = 1; i < list.length; i++) if (y <= list[i][0]) { const [a, u] = list[i - 1], [b, v] = list[i]; return u + (v - u) * (y - a) / (b - a); } return 0; };
export const inTear = (x, y, margin = 0) => y >= 0 && y <= TEAR.top && x > -along(LEFT, y) + margin && x < along(RIGHT, y) - margin;

// Did the way from a to b ([x, y, z], metres) lead through the tear? 1: into the workshop, -1: out of it, 0: neither
export function through(a, b, margin = 0) {
  if ((a[2] > 0) === (b[2] > 0)) return 0;
  const k = a[2] / (a[2] - b[2]);
  return inTear(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, margin) ? (a[2] > 0 ? 1 : -1) : 0;
}

// ---- the lever ----
export const NOTCHES = [
  { g: -1, name: 'Up is down', says: 'Everything falls to the ceiling.' },
  { g: 0, name: 'Off', says: 'Everything floats. So do you.' },
  { g: 0.17, name: 'Moon', says: 'A sixth of normal, as on the Moon.' },
  { g: 1, name: 'Normal', says: 'As the client ordered it.' },
  { g: 2.5, name: 'Jupiter', says: 'Two and a half times normal. Bend your knees.' },
];
export const G_MIN = -1, G_MAX = 3, G0 = 9.81;
export const notchOf = (g) => NOTCHES.reduce((b, n, i) => (Math.abs(n.g - g) < Math.abs(NOTCHES[b].g - g) ? i : b), 0);
export const nextNotch = (g) => NOTCHES[(notchOf(g) + 1) % NOTCHES.length].g;
export const clampG = (g) => (Number.isFinite(g) ? Math.max(G_MIN, Math.min(G_MAX, g)) : 1);
// where the handle stands (radians from upright; the notches at equal steps, anything in between in between)
export function leverAngle(g) {
  const step = 0.42, last = NOTCHES.length - 1;
  if (g >= NOTCHES[last].g) return (last - 2) * step + Math.min(0.12, 0.2 * (g - NOTCHES[last].g));
  for (let i = 1; i <= last; i++) if (g <= NOTCHES[i].g) return (i - 1 - 2 + (g - NOTCHES[i - 1].g) / (NOTCHES[i].g - NOTCHES[i - 1].g)) * step;
  return 0;
}

// ---- loose things: balls that fall, bounce, roll, float and push each other ----
// solids: boxes { min, max } and upright cylinders { x, z, r, y0, y1 }; room: { min, max }, from the inside
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// pushes a ball out of a solid: the way out as [nx, ny, nz, depth], or null if it does not touch
export function touch(p, r, s) {
  if (s.r !== undefined) {
    if (p[1] < s.y0 - r || p[1] > s.y1 + r) return null;
    const dx = p[0] - s.x, dz = p[2] - s.z, d = Math.hypot(dx, dz), side = d - s.r;
    if (side >= r) return null;
    const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
    if (side <= 0) {      // above, below, or inside: the nearest way out
      const up = s.y1 + r - p[1], down = p[1] - (s.y0 - r), out = r - side;
      return up <= down && up <= out ? [0, 1, 0, up] : down <= out ? [0, -1, 0, down] : [nx, 0, nz, out];
    }
    const y = clamp(p[1], s.y0, s.y1), dy = p[1] - y, l = Math.hypot(side, dy);
    return l >= r ? null : l < 1e-6 ? [nx, 0, nz, r] : [nx * side / l, dy / l, nz * side / l, r - l];
  }
  const q = [0, 1, 2].map((k) => clamp(p[k], s.min[k], s.max[k])), d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = Math.hypot(...d);
  if (l >= r) return null;
  if (l > 1e-6) return [d[0] / l, d[1] / l, d[2] / l, r - l];
  let best = null;
  for (let k = 0; k < 3; k++) for (const s1 of [-1, 1]) { const out = s1 > 0 ? s.max[k] + r - p[k] : p[k] - s.min[k] + r; if (!best || out < best[3]) { best = [0, 0, 0, out]; best[k] = s1; } }
  return best;
}

export function createLoose({ items, solids = [], room, random = Math.random }) {
  const list = items.map((it) => ({ e: 0.35, mass: 1, v: [0, 0, 0], w: [0, 0, 0], still: 0, asleep: false, down: [0, 1, 0], onto: false, ...it, p: [...it.p] }));
  let g = G0, left = 0;
  const wake = (it) => { it.asleep = false; it.still = 0; };
  function setG(to) {
    if (to === g) return;
    for (const it of list) {
      wake(it);
      // whatever lay still gets a little of what the floor was holding back
      if (Math.abs(to) < 0.05) { it.v[1] += (0.12 + 0.4 * random()) * (g < 0 ? -1 : 1); it.v[0] += 0.3 * (random() - 0.5); it.v[2] += 0.3 * (random() - 0.5); for (let k = 0; k < 3; k++) it.w[k] += 1.4 * (random() - 0.5); }
    }
    g = to;
  }
  function meet(it, n, dt) {      // n: way out and depth
    for (let k = 0; k < 3; k++) it.p[k] += n[k] * n[3];
    const vn = it.v[0] * n[0] + it.v[1] * n[1] + it.v[2] * n[2];
    if (vn < 0) {
      const back = -vn > 0.35 ? it.e : 0;
      for (let k = 0; k < 3; k++) it.v[k] -= (1 + back) * vn * n[k];
    }
    if (Math.abs(g) > 0.05 && n[1] * g > 0.5 * Math.abs(g)) {
      it.onto = true; it.down = [0, Math.sign(g), 0];
      const drag = Math.exp(-(it.rolls ? 0.45 : 5) * dt); it.v[0] *= drag; it.v[2] *= drag;
      if (it.rolls) { const s = Math.sign(g); it.w = [s * it.v[2] / it.r, it.w[1] * drag, -s * it.v[0] / it.r]; }
      else for (let k = 0; k < 3; k++) it.w[k] *= Math.exp(-9 * dt);
    }
  }
  function step(dt) {
    for (const it of list) {
      if (it.asleep) continue;
      it.onto = false;
      it.v[1] -= g * dt;
      const air = Math.exp(-(Math.abs(g) < 0.05 ? 0.03 : 0.12) * dt);
      for (let k = 0; k < 3; k++) { it.v[k] = clamp(it.v[k] * air, -14, 14); it.p[k] += it.v[k] * dt; }
      for (const s of solids) { const n = touch(it.p, it.r, s); if (n) meet(it, n, dt); }
      for (let k = 0; k < 3; k++) {
        const lo = room.min[k] + it.r - it.p[k], hi = it.p[k] - (room.max[k] - it.r), n = [0, 0, 0, 0];
        if (lo > 0) { n[k] = 1; n[3] = lo; meet(it, n, dt); } else if (hi > 0) { n[k] = -1; n[3] = hi; meet(it, n, dt); }
      }
    }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; if (a.asleep && b.asleep) continue;
      const d = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], R = a.r + b.r, l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; if (l2 >= R * R || l2 < 1e-12) continue;
      const l = Math.sqrt(l2), n = d.map((x) => x / l), M = a.mass + b.mass, deep = R - l, vn = (b.v[0] - a.v[0]) * n[0] + (b.v[1] - a.v[1]) * n[1] + (b.v[2] - a.v[2]) * n[2];
      for (let k = 0; k < 3; k++) { a.p[k] -= n[k] * deep * b.mass / M; b.p[k] += n[k] * deep * a.mass / M; }
      if (vn < 0) { const J = -(1 + (-vn > 0.35 ? Math.min(a.e, b.e) : 0)) * vn / M; for (let k = 0; k < 3; k++) { a.v[k] -= J * b.mass * n[k]; b.v[k] += J * a.mass * n[k]; } }
      if (-vn > 0.25) { wake(a); wake(b); }
    }
    for (const it of list) {
      if (it.asleep) continue;
      it.still = it.onto && Math.hypot(...it.v) < 0.12 ? it.still + dt : 0;
      if (it.still > 0.6) { it.asleep = true; it.v.fill(0); it.w.fill(0); }
    }
  }
  return {
    list, setG, wake,
    get g() { return g; },
    get awake() { return list.reduce((n, it) => n + !it.asleep, 0); },
    // somebody walks into things: a ball at p with radius r and speed v
    kick(p, r, v) {
      for (const it of list) {
        const d = [it.p[0] - p[0], it.p[1] - p[1], it.p[2] - p[2]], l = Math.hypot(...d); if (l >= r + it.r || l < 1e-6) continue;
        const n = d.map((x) => x / l), vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2] - (it.v[0] * n[0] + it.v[1] * n[1] + it.v[2] * n[2]);
        for (let k = 0; k < 3; k++) { it.p[k] += n[k] * (r + it.r - l); if (vn > 0) it.v[k] += 1.35 * vn * n[k]; } wake(it);
      }
    },
    update(dt) { left = Math.min(left + dt, 0.1); for (; left >= 1 / 120; left -= 1 / 120) step(1 / 120); },
  };
}

// ---- a lamp on its cord: the angle from hanging straight down. The ceiling stops it when down is up
export function swing(l, g, length, dt) {
  const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  for (let i = 0; i < n; i++) {
    l.v += (-(g / length) * Math.sin(l.a) - 0.35 * l.v) * h; l.a += l.v * h;
    if (Math.abs(l.a) > 1.42) { l.a = 1.42 * Math.sign(l.a); if (l.v * l.a > 0) l.v *= -0.35; }
  }
  return l;
}
