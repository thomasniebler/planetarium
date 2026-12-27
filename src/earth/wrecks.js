// Cars that have been rammed: from the first knock on a car of the street is a body of its own, which slides, tumbles,
// bumps into walls and other cars, floats for a while and comes to rest. No three.js, so that it can be tested on its own.
// Real: gravity, momentum, friction. Invented: that nobody is hurt, and how fond the cars are of flying.
import { SHAPES } from './shapes.js';

export const BUILT = Object.fromEntries(Object.entries({ hatch: 1250, estate: 1500, suv: 1700, van: 2100 }).map(([k, m]) => { const S = SHAPES[k]; return [k, { m, L: S.L, W: S.W, H: Math.max(...S.top.map((p) => p[1])), axles: S.axles }]; }));
Object.assign(BUILT, { bus: { m: 11000, L: 12, W: 2.52, H: 3.02, axles: [-3.1, 3.3] }, truck: { m: 13000, L: 11.8, W: 2.48, H: 3.75, axles: [-3.8, 4.6] } });
const G = 9.81, STEP = 1 / 120, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// a car as a rigid body. o: { kind, x, y, z, yaw, pitch, roll }: where it stands; its nose points to its own +z
class Body {
  constructor(o, speed) {
    const B = this.B = BUILT[o.kind] ?? BUILT.hatch, h = this.h = B.H * 0.34, i = B.m / 12; this.o = o; this.m = B.m;
    this.I = [i * (B.L ** 2 + B.H ** 2), i * (B.L ** 2 + B.W ** 2), i * (B.W ** 2 + B.H ** 2) * 1.2];
    const [a, b, c] = [o.yaw / 2, (o.pitch || 0) / 2, (o.roll || 0) / 2], [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
    this.q = [ca * sb * cc + sa * cb * sc, sa * cb * cc - ca * sb * sc, ca * cb * sc - sa * sb * cc, ca * cb * cc + sa * sb * sc]; this.turn();
    const up = this.out([0, h, 0]), f = this.out([0, 0, speed]); this.p = [o.x + up[0], o.y + up[1], o.z + up[2]]; this.v = f; this.w = [0, 0, 0]; this.still = 0; this.wet = 0; this.asleep = false;
    const x = B.W / 2, l = B.L / 2; this.feet = B.axles.flatMap((z) => [[x - 0.12, -h, z], [0.12 - x, -h, z]]); this.hull = [];
    for (const s of [1, -1]) for (const e of [1, -1]) this.hull.push([s * x * 0.93, 0.32 - h, e * l * 0.96], [s * x * 0.93, B.H * 0.6 - h, e * l * 0.96], [s * x * 0.76, B.H - h, e > 0 ? l * 0.12 : -l * 0.7]);
    const n = Math.max(2, Math.ceil(B.L / 2.2)); this.balls = Array.from({ length: n }, (_, k) => [0, 0, (l - x) * (2 * k / (n - 1) - 1)]); this.r = x;
  }
  turn() { const [x, y, z, w] = this.q; this.M = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; }
  out(a) { const M = this.M; return [M[0] * a[0] + M[1] * a[1] + M[2] * a[2], M[3] * a[0] + M[4] * a[1] + M[5] * a[2], M[6] * a[0] + M[7] * a[1] + M[8] * a[2]]; }
  into(a) { const M = this.M; return [M[0] * a[0] + M[3] * a[1] + M[6] * a[2], M[1] * a[0] + M[4] * a[1] + M[7] * a[2], M[2] * a[0] + M[5] * a[1] + M[8] * a[2]]; }
  at(r) { const c = cross(this.w, r); return [this.v[0] + c[0], this.v[1] + c[1], this.v[2] + c[2]]; }                    // how fast the point r from the middle moves
  give(n, r) { const t = this.into(cross(r, n)); return 1 / this.m + t[0] ** 2 / this.I[0] + t[1] ** 2 / this.I[1] + t[2] ** 2 / this.I[2]; }
  knock(n, r, j) { const t = this.out(this.into(cross(r, n)).map((x, k) => x * j / this.I[k])); for (let k = 0; k < 3; k++) { this.v[k] += n[k] * j / this.m; this.w[k] += t[k]; } }
  wake() { this.asleep = false; this.still = 0; }
  // dents: the deepest one is what one sees
  dent(r, speed) { const depth = clamp((speed - 1.5) * 0.028, 0, 0.5), o = this.o; if (depth < 0.03 || depth < (o.dent?.[3] ?? 0)) return; const l = this.into(r), B = this.B; o.dent = [clamp(l[0], -B.W / 2, B.W / 2), clamp(l[1] + this.h, 0.3, B.H), clamp(l[2], -B.L / 2, B.L / 2), depth]; }
  pose() { const o = this.o, M = this.M, d = this.out([0, -this.h, 0]); o.x = this.p[0] + d[0]; o.y = this.p[1] + d[1]; o.z = this.p[2] + d[2]; o.pitch = Math.asin(clamp(-M[5], -1, 1)); o.yaw = Math.atan2(M[2], M[8]); o.roll = Math.atan2(M[3], M[4]); }
}

// ground(x, z, y): height of what is under a car at height y; water: level of the river; walls(p, r): pushes a point out of
// the houses; posts(x, z, y): parapets close by, as { x, z, r }; others(): what else is about: { x, y, z, yaw, kind } and
// for what does not give way L, W, vx, vz, firm; freed(o): this one is no longer driving or parked
export function createWrecks({ ground, water = -1e9, walls = () => {}, posts = () => [], others = () => [], freed = () => {}, event = () => {}, most = 12 }) {
  const list = [], still = new WeakMap(); let left = 0;
  const bodyOf = (o) => { if (o.body) return o.body; let b = still.get(o); if (!b || b.x !== o.x || b.y !== o.y || b.z !== o.z) { b = new Body(o, o.v || 0); b.x = o.x; b.y = o.y; b.z = o.z; still.set(o, b); } return b; };
  function free(o, by) { if (o.body) return o.body; const b = bodyOf(o); o.body = b; o.wreck = true; o.roll ??= 0; o.by = by; list.push(o); still.delete(o); freed(o); return b; }

  // where a point is inside the ground: up it goes; tyres slip lengthways more easily than sideways
  function land(b, plane) {
    const { n } = plane, up = [b.M[1], b.M[4], b.M[7]], fwd = [b.M[2], b.M[5], b.M[8]], upright = dot(up, n) > 0.6;
    for (const [set, tyre] of [[b.feet, true], [b.hull, false]]) for (const l of set) {
      const r = b.out(l), deep = (plane.y - b.p[1] - r[1] - ((b.p[0] + r[0] - plane.x) * n[0] + (b.p[2] + r[2] - plane.z) * n[2]) / n[1]) * n[1]; if (deep < -0.005) continue;
      const v = b.at(r), vn = dot(v, n), j = Math.max(0, (-vn * (vn < -2 ? 1.18 : 1) + clamp(deep - 0.01, 0, 0.25) * 9) / b.give(n, r) * 0.5); if (!j) continue; b.knock(n, r, j); if (vn < -5 && !tyre) b.dent(r, -vn);
      const u = b.at(r), un = dot(u, n), t = u.map((x, k) => x - un * n[k]), rub = (dir, mu) => { const s = dot(t, dir), g = b.give(dir, r); b.knock(dir, r, -clamp(s / g * 0.5, -mu * j, mu * j)); };
      if (tyre && upright) { const a = fwd.map((x, k) => x - dot(fwd, n) * n[k]), q = Math.hypot(...a) || 1, A = a.map((x) => x / q); rub(A, 0.22); rub(cross(n, A), 0.75); } else { const q = Math.hypot(...t); if (q > 1e-3) rub(t.map((x) => x / q), 0.42); }
    }
  }

  // two cars, as rows of discs seen from above: where they are deepest in each other, or nothing
  function overlap(a, o) {
    const b = o.firm ? null : bodyOf(o), W = o.firm ? o.W / 2 : b.r, L = o.firm ? o.L : b.B.L; if (Math.hypot(a.p[0] - o.x, a.p[2] - o.z) > (a.B.L + L) / 2 + 1 || Math.abs(a.p[1] - a.h - o.y) > 1.7) return;
    const mine = a.balls.map((l) => a.out(l)), its = b ? b.balls.map((l) => b.out(l)) : Array.from({ length: Math.ceil(L / 2) }, (_, k, n = Math.ceil(L / 2)) => { const s = (L / 2 - W) * (2 * k / (n - 1) - 1); return [Math.sin(o.yaw) * s, 0, Math.cos(o.yaw) * s]; }), c = b ? b.p : [o.x, o.y + 0.6, o.z]; let best = null;
    for (const r of mine) for (const q of its) { const dx = a.p[0] + r[0] - c[0] - q[0], dz = a.p[2] + r[2] - c[2] - q[2], d = Math.hypot(dx, dz), deep = a.r + W - d; if (deep > 0 && deep > (best?.deep ?? 0)) best = { deep, n: d > 1e-4 ? [dx / d, 0, dz / d] : [1, 0, 0], r, q }; }
    return best && { ...best, b, W };
  }
  function meet(a, o) {
    const best = overlap(a, o); if (!best) return; const { n, deep, b, W } = best, r = best.r.map((x, k) => x - n[k] * a.r), q = best.q.map((x, k) => x + n[k] * W); if (b) { r[1] = q[1] = 0; } const u = b ? b.at(q) : [o.vx, 0, o.vz], v = a.at(r), close = -dot(n, [v[0] - u[0], 0, v[2] - u[2]]);
    const loose = b && (o.body || close > 0.4), share = loose ? b.m / (a.m + b.m) : 1; for (const k of [0, 2]) { a.p[k] += n[k] * deep * share; if (loose) b.p[k] -= n[k] * deep * (1 - share); }
    if (close <= 0) return; const j = 1.2 * close / (a.give(n, r) + (loose ? b.give(n, q) : 0)); a.knock(n, r, j); if (loose) { free(o, 'car').wake(); b.knock([-n[0], 0, -n[2]], q, j); b.dent(q, close); } if (o.firm && close > 3) a.knock([0, 1, 0], r, j * 0.15); a.dent(r, close); if (close > 2) event({ what: 'pile', speed: close, x: a.p[0] + r[0], y: a.p[1], z: a.p[2] + r[2], o: a.o });
  }

  function step(b, h, plane, rails) {
    b.v[1] -= G * h; const lvl = water - b.p[1] + b.h * 0.5;
    if (lvl > 0 && plane.y < water) { if (!b.wet) event({ what: 'splash', speed: Math.hypot(...b.v), x: b.p[0], y: water, z: b.p[2], o: b.o }); b.wet += h; const k = Math.min(1, lvl / 1.1), lift = b.wet < 9 ? 1.7 : 0.75; b.v[1] += G * lift * k * h; for (let i = 0; i < 3; i++) { b.v[i] *= 1 - 1.4 * k * h; b.w[i] *= 1 - 1.8 * k * h; } const up = [b.M[1], b.M[4], b.M[7]], e = cross(up, [0, 1, 0]); for (let i = 0; i < 3; i++) b.w[i] += e[i] * 3 * k * h; }
    land(b, plane);
    for (let i = 0; i < 3; i++) { b.p[i] += b.v[i] * h; b.w[i] = clamp(b.w[i] * (1 - 0.25 * h), -9, 9); }
    const [x, y, z, w] = b.q, [p, q, r] = b.w, d = h / 2, n = [x + d * (p * w + q * z - r * y), y + d * (q * w + r * x - p * z), z + d * (r * w + p * y - q * x), w - d * (p * x + q * y + r * z)], l = Math.hypot(...n); b.q = n.map((t) => t / l); b.turn();
    for (const ball of b.balls) {
      const c = b.out(ball), P = { x: b.p[0] + c[0], y: b.p[1] + c[1], z: b.p[2] + c[2] }, x0 = P.x, z0 = P.z; walls(P, b.r); for (const s of rails) { const dx = P.x - s.x, dz = P.z - s.z, e = Math.hypot(dx, dz), room = s.r + b.r; if (e < room && e > 1e-4) { P.x += dx / e * (room - e); P.z += dz / e * (room - e); } }
      const mx = P.x - x0, mz = P.z - z0, m = Math.hypot(mx, mz); if (m < 1e-4) continue; const N = [mx / m, 0, mz / m], far = Math.min(m, 0.25); b.p[0] += N[0] * far; b.p[2] += N[2] * far;
      const R = [c[0] - N[0] * b.r, c[1], c[2] - N[2] * b.r], v = b.at(R), vn = dot(v, N); if (vn >= 0) continue; const j = -(vn < -2 ? 1.25 : 1) * vn / b.give(N, R); b.knock(N, R, j); const T = [-N[2], 0, N[0]], s = dot(b.at(R), T); b.knock(T, R, -clamp(s / b.give(T, R), -0.3 * j, 0.3 * j)); if (vn < -3) { b.dent(R, -vn); event({ what: 'wall', speed: -vn, x: b.p[0] + R[0], y: b.p[1], z: b.p[2] + R[2], o: b.o }); }
    }
  }
  return {
    list, free,
    // a knock from outside: n: which way, at: where (both in the metres of the town), speed: how fast it should then go there
    hit(o, n, at, speed, by) { const b = free(o, by), r = [at[0] - b.p[0], clamp(at[1] - b.p[1], -b.h * 0.6, b.h), at[2] - b.p[2]]; b.wake(); b.knock(n, r, speed / b.give(n, r)); b.dent(r, speed); return b; },
    // as something that the rover runs into (yields in car-physics.js): how it moves, how easily it gives way, and what is done to it
    yields(o, by = 'rover') {
      const rel = (b, at) => [at[0] - b.p[0], clamp(at[1] - b.p[1], -b.h * 0.7, b.h), at[2] - b.p[2]];
      return { speed(n, at) { const b = bodyOf(o); return dot(b.at(rel(b, at)), n); }, give(n, at) { const b = bodyOf(o); return b.give(n, rel(b, at)); }, move(n, d) { if (o.body) for (const k of [0, 2]) o.body.p[k] += n[k] * d; o.body?.pose(); },
        // hit fast, it is lifted, too: the rover's nose is low
        knock(n, at, j, fast) { const b = free(o, by), r = rel(b, at); b.wake(); b.knock(n, r, j); if (fast > 7) b.knock([0, 1, 0], r, j * Math.min(0.34, (fast - 7) * 0.02)); b.dent(r, fast); } };
    },
    update(dt, eye) {
      left = Math.min(0.1, left + dt); const n = Math.floor(left / STEP); left -= n * STEP;
      // a train does not stop for what lies on its tracks: that wakes even who has come to rest
      const about = n && list.length ? others() : []; for (const p of about) if (p.firm && Math.hypot(p.vx, p.vz) > 0.3) for (const { body: b } of list) if (b.asleep && overlap(b, p)) b.wake();
      const awake = list.filter((o) => !o.body.asleep); if (n && awake.length) {
        const planes = awake.map(({ body: b }) => { const e = 1.1, y = b.p[1], [x, , z] = b.p, h = ground(x, z, y), nx = ground(x - e, z, y) - ground(x + e, z, y), nz = ground(x, z - e, y) - ground(x, z + e, y), l = Math.hypot(nx, 2 * e, nz); return { x, z, y: h, n: [nx / l, 2 * e / l, nz / l] }; }), rails = awake.map(({ body: b }) => posts(b.p[0], b.p[2], b.p[1] - b.h));
        for (let i = 0; i < n; i++) awake.forEach((o, k) => { step(o.body, STEP, planes[k], rails[k]); if (i % 3 === 0) { for (const p of about) if (p !== o && !p.body) meet(o.body, p); for (const p of list) if (p !== o) meet(o.body, p); } });
      }
      for (const o of list) { const b = o.body, was = [o.x, o.z]; if (!b.asleep) { b.pose(); const dx = o.x - was[0], dz = o.z - was[1]; if (b.M[4] > 0.6) o.rolled = (o.rolled ?? 0) + dx * b.M[2] + dz * b.M[8]; const s = Math.hypot(...b.v) + Math.hypot(...b.w); b.still = s < 0.35 && (!b.wet || b.wet > 14) ? b.still + dt : 0; if (b.still > 0.5) { b.asleep = true; b.v = [0, 0, 0]; b.w = [0, 0, 0]; if (!o.rests) { o.rests = true; event({ what: 'rest', o, over: b.M[4] < 0.5, wet: b.wet > 0 }); } } } if (b.wet && b.asleep) b.wet += dt; if (b.wet > 30 || Math.hypot(o.x - eye.x, o.z - eye.z) > 420 || o.y < -1e4 || !Number.isFinite(o.x)) o.gone = true; }
      while (list.filter((o) => !o.gone).length > most) { const o = list.filter((k) => !k.gone).sort((a, b) => Math.hypot(b.x - eye.x, b.z - eye.z) - Math.hypot(a.x - eye.x, a.z - eye.z))[0]; o.gone = true; }
      for (let i = list.length; i--;) if (list[i].gone) list.splice(i, 1);
    },
    // the heights are counted anew (level in life.js)
    level(D) { for (const o of list) { const d = D(o.x, o.z); o.body.p[1] += d; o.y += d; } },
  };
}
