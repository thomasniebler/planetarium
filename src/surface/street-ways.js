// Where the traffic on the streets of a city world runs. Each borough is dealt out into rectangles of a few blocks, and
// round every one of them goes a ring, always turning right. Two rings that share a street use its two sides, so no two
// ways ever cross and nobody needs a traffic light. Along the boulevards the ways lead from plaza to plaza and back.
// All of it follows from the borough's seed: everybody finds the same cars at the same time. Pure, no three.js.
import { hash } from './noise.js';
import { BLOCK, landUse } from './city.js';
import { landmarkOf } from './city-landmarks.js';
import { rise } from './city-bridges.js';
import { DECK, WALL } from './boroughs.js';

export const LANE = 2.75, HOOD = 5;               // m from the middle of a street; blocks along a neighbourhood (as in city.js)
export const FAST = 10, BOULEVARD = 16, BEND = 4.5;     // m/s: along a street, along a boulevard, round a corner
export const TICK = 0.25;                         // s between the points of a way
const ROUND = 5, OUT = 3.45, EASE = 2.2;          // m: radius of a corner, inner lane of a boulevard; m/s2
const PLAZA = 64, MARK = 88, RIM = 40;            // m: no street traffic this near the plaza, a landmark, the rim

// the rectangles [i0, j0, i1, j1] (blocks, the last ones not included) of a neighbourhood. None cuts a giant building
export function tilesOf(gi, gj, seed, dens = 0.8) {
  const x = gi * HOOD, z = gj * HOOD, giant = []; let n = 0;
  for (let i = 0; i < HOOD; i++) for (let j = 0; j < HOOD; j++) if (landUse(x + i, z + j, seed, dens) === 'superblock') giant.push([i, j]);
  const dice = () => hash(gi, gj, seed + 9001 + 13 * n++), out = [];
  const whole = (axis, at) => !giant.length || !(Math.min(...giant.map((g) => g[axis])) < at && Math.max(...giant.map((g) => g[axis])) >= at);
  (function cut(a) {
    const w = a[2] - a[0], h = a[3] - a[1], cuts = [];
    for (let k = a[0] + 1; k < a[2]; k++) if (whole(0, k) || !giant.some((g) => g[1] >= a[1] && g[1] < a[3])) cuts.push([0, k]);
    for (let k = a[1] + 1; k < a[3]; k++) if (whole(1, k) || !giant.some((g) => g[0] >= a[0] && g[0] < a[2])) cuts.push([1, k]);
    const longer = cuts.filter((c) => (w === h ? true : (c[0] === 0) === (w > h))), from = longer.length ? longer : cuts;
    if (!from.length || (w * h <= 6 && Math.max(w, h) <= 3 && dice() < 0.6) || w * h === 1) { out.push([x + a[0], z + a[1], x + a[2], z + a[3]]); return; }
    const [axis, k] = from[Math.floor(dice() * from.length)], b = [...a], c = [...a]; b[axis + 2] = k; c[axis] = k; cut(b); cut(c);
  })([0, 0, HOOD, HOOD]);
  return out;
}

// a way round corners { x, z, r } (radius of the bend), as points one TICK of driving apart: { n, T, len, x, z, s, v }
export function drive(corners, fast) {
  const line = [], n = corners.length, add = (x, z, v) => { const p = line.at(-1); if (!p || Math.hypot(p[0] - x, p[1] - z) > 0.05) line.push([x, z, v]); };
  corners.forEach((c, i) => {
    const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n], la = Math.hypot(a.x - c.x, a.z - c.z), lb = Math.hypot(b.x - c.x, b.z - c.z), p = [(a.x - c.x) / la, (a.z - c.z) / la], q = [(b.x - c.x) / lb, (b.z - c.z) / lb];
    const half = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1]))) / 2, far = c.r / Math.tan(half), mid = c.r / Math.sin(half), m = [p[0] + q[0], p[1] + q[1]], l = Math.hypot(...m), O = [c.x + m[0] / l * mid, c.z + m[1] / l * mid];
    const a0 = Math.atan2(c.z + p[1] * far - O[1], c.x + p[0] * far - O[0]), a1 = Math.atan2(c.z + q[1] * far - O[1], c.x + q[0] * far - O[0]), d = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), k = 10;
    for (let j = 0; j <= k; j++) add(O[0] + Math.cos(a0 + d * j / k) * c.r, O[1] + Math.sin(a0 + d * j / k) * c.r, BEND);
    const e = [c.x + q[0] * far, c.z + q[1] * far], f = Math.max(0, lb - far - (b.r / Math.tan(turnOf(c, b, corners[(i + 2) % n]) / 2))), steps = Math.floor(f / 2); for (let j = 1; j < steps; j++) add(e[0] + q[0] * f * j / steps, e[1] + q[1] * f * j / steps, fast);
  });
  // no faster than one can brake for the next bend, or has picked up since the last
  const m = line.length, seg = line.map((p, i) => Math.hypot(line[(i + 1) % m][0] - p[0], line[(i + 1) % m][1] - p[1])), v = line.map((p) => p[2]);
  for (let round = 0; round < 2; round++) { for (let i = 0; i < m; i++) { const j = (i + 1) % m; v[j] = Math.min(v[j], Math.sqrt(v[i] ** 2 + 2 * EASE * seg[i])); } for (let i = m; i-- > 0;) { const j = (i + 1) % m; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * EASE * seg[i])); } }
  const t = [0], s = [0]; for (let i = 0; i < m; i++) { t.push(t[i] + 2 * seg[i] / (v[i] + v[(i + 1) % m])); s.push(s[i] + seg[i]); }
  const T = t[m], N = Math.max(8, Math.round(T / TICK)), way = { n: N, T, len: s[m], x: new Float32Array(N), z: new Float32Array(N), s: new Float32Array(N + 1), v: new Float32Array(N) };
  for (let i = 0, k = 0; i < N; i++) { const at = i / N * T; while (t[k + 1] <= at) k++; const f = (at - t[k]) / (t[k + 1] - t[k]), a = line[k], b = line[(k + 1) % m]; way.x[i] = a[0] + (b[0] - a[0]) * f; way.z[i] = a[1] + (b[1] - a[1]) * f; way.s[i] = s[k] + seg[k] * f; way.v[i] = v[k] + (v[(k + 1) % m] - v[k]) * f; }
  way.s[N] = s[m]; return way;
}
function turnOf(a, c, b) { const la = Math.hypot(a.x - c.x, a.z - c.z), lb = Math.hypot(b.x - c.x, b.z - c.z); return Math.acos(Math.max(-1, Math.min(1, ((a.x - c.x) * (b.x - c.x) + (a.z - c.z) * (b.z - c.z)) / la / lb))); }

export function ringOf([i0, j0, i1, j1]) {      // clockwise seen from above: the blocks are on the right
  const a = i0 * BLOCK + LANE, b = j0 * BLOCK + LANE, c = i1 * BLOCK - LANE, d = j1 * BLOCK - LANE;
  return drive([{ x: a, z: b, r: ROUND }, { x: c, z: b, r: ROUND }, { x: c, z: d, r: ROUND }, { x: a, z: d, r: ROUND }], FAST);
}

// B: the boroughs (boroughs.js). blocked(b, x, z): is there something in the way, x, z metres from the plaza of borough b
export function createWays(B, field, dens = 0.8, blocked = () => false) {
  const look = { b: null, edge: 0 };
  function clear(A, way) {
    const m = landmarkOf(B, A), links = B.links(A);
    for (let i = 0; i < way.n; i += 3) {
      const x = way.x[i], z = way.z[i], r = Math.hypot(x, z); if (r < PLAZA || Math.hypot(x - m.x, z - m.z) < MARK || Math.hypot(x - m.lift[0], z - m.lift[1]) < 20) return false;
      for (const l of links) if (l.dir[0] * x + l.dir[1] * z > -DECK && Math.abs(l.dir[0] * z - l.dir[1] * x) < DECK + 3) return false;
      if (r > 500) { B.where(B.spot(A, x, z), look); if (look.b.id !== A.id || look.edge < RIM) return false; }
      if (blocked(A, x, z)) return false;
    }
    return true;
  }
  // y: heights above the bare globe, every fourth one asked for
  function rises(A, way, height) {
    way.y = new Float32Array(way.n); const at = []; for (let i = 0; i < way.n; i += 4) at.push(height(way.x[i], way.z[i], i));
    for (let i = 0; i < way.n; i++) { const k = Math.floor(i / 4), a = at[k], last = k + 1 === at.length, b = at[last ? 0 : k + 1], w = last ? way.n - 4 * k : 4; way.y[i] = a + (b - a) * (i - 4 * k) / w; }
    return way;
  }
  // cars: { t0: s behind the start of the way, kind, dice }, in the order they drive
  function man(A, way, id, gap, kinds) {
    const h = (k) => hash(A.seed + k, id, 4711), n = Math.min(Math.floor(way.T / 3.2), Math.max(1, Math.round(way.T / gap * (0.6 + 0.8 * h(0))))); way.id = `${A.id}/${id}`; way.A = A; way.cars = [];
    for (let k = 0; k < n; k++) { const u = h(3 * k + 1); way.cars.push({ id: `${way.id}/${k}`, way, t0: (k + 0.45 * h(3 * k + 2)) / n * way.T, late: 0, v: null, kind: kinds(u), dice: h(3 * k + 3) }); }
    let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9; for (let i = 0; i < way.n; i++) { i0 = Math.min(i0, way.x[i]); i1 = Math.max(i1, way.x[i]); j0 = Math.min(j0, way.z[i]); j1 = Math.max(j1, way.z[i]); } way.mid = [(i0 + i1) / 2, (j0 + j1) / 2]; way.reach = Math.hypot(i1 - i0, j1 - j0) / 2;
    return way;
  }
  return {
    // the rings of a neighbourhood. One that something stands in the way of falls apart into those round single blocks
    hood(A, gi, gj) {
      const out = [], ground = (x, z) => field.height(B.spot(A, x, z), 0); let k = 0;
      const put = (tile) => { const way = ringOf(tile), id = (gi + 500) * 100000 + (gj + 500) * 50 + k++; if (!clear(A, way)) return false; out.push(man(A, rises(A, way, ground), id, 12, (u) => (u < 0.86 ? 'pod' : 'cargo'))); return true; };
      for (const t of tilesOf(gi, gj, A.seed, dens)) if (!put(t) && (t[2] - t[0]) * (t[3] - t[1]) > 1) for (let i = t[0]; i < t[2]; i++) for (let j = t[1]; j < t[3]; j++) if (landUse(i, j, A.seed, dens) !== 'superblock') put([i, j, i + 1, j + 1]);
      return out;
    },
    // from this borough's plaza along one of its boulevards and over the bridge, and back; counted from A
    boulevard(A, l) {
      const from = (X, d) => { let s = 50; for (const o of B.links(X)) { const c = Math.abs(Math.atan2(o.dir[0] * d[1] - o.dir[1] * d[0], o.dir[0] * d[0] + o.dir[1] * d[1])); if (c > 1e-6 && c < 1) s = Math.max(s, (OUT + 2) / Math.sin(c / 2)); } return s; };
      const there = B.links(l.b).find((o) => o.b === A), a = from(A, l.dir), e = l.len - (there ? from(l.b, there.dir) : 50), [dx, dz] = l.dir, P = (s, o) => ({ x: dx * s - dz * o, z: dz * s + dx * o, r: OUT - 0.02 }); if (e - a < 300) return null;
      const reach = l.half + WALL + 12, b = { ya: A.level + 0.1, yb: l.b.level + 0.1, len: 2 * reach }, s0 = l.len / 2 - reach;
      const way = drive([P(a - OUT, OUT), P(e + OUT, OUT), P(e + OUT, -OUT), P(a - OUT, -OUT)], BOULEVARD); for (let i = 0; i < way.n; i += 6) if (blocked(A, way.x[i], way.z[i])) return null;
      rises(A, way, (x, z) => { const s = x * dx + z * dz - s0, g = field.height(B.spot(A, x, z), 0); return s >= 0 && s <= b.len ? Math.max(g, rise(b, s)) : g; });
      return man(A, way, 90000000 + l.b.id % 9999991, 7, (u) => (u < 0.7 ? 'pod' : u < 0.85 ? 'cargo' : 'shuttle'));
    },
  };
}
// a place on a way, `t` seconds after its start: index and fraction
export const along = (way, t) => { const f = ((t % way.T) + way.T) % way.T / way.T * way.n, i = Math.min(way.n - 1, Math.floor(f)); return [i, f - i]; };
export const metres = (way, t) => { const [i, f] = along(way, t); return way.s[i] + (way.s[i + 1] - way.s[i]) * f; };

// One picture's worth of driving on a way. clock: s, the same for everybody; blocks: [{ x, z, r, y, me }] close to it, along the
// borough's axes. Whoever has had to stop is `late` (s behind the clock), and catches up again a little faster than allowed.
export function step(way, dt, clock, blocks, sizes) {
  const cars = way.cars.filter((c) => !c.off), n = cars.length; if (!blocks.length && !cars.some((c) => c.late > 0)) return;
  for (const c of cars) c.s = metres(way, c.t0 + clock - c.late); cars.sort((a, b) => a.s - b.s); const at = cars.map((c) => c.s);
  cars.forEach((c, k) => {
    const t = c.t0 + clock - c.late, [i, f] = along(way, t), v0 = way.v[i], B = sizes[c.kind], x = way.x[i] + (way.x[(i + 1) % way.n] - way.x[i]) * f, z = way.z[i] + (way.z[(i + 1) % way.n] - way.z[i]) * f; let free = Infinity, who = null; c.v ??= v0;
    if (n > 1) { const o = cars[(k + 1) % n]; free = ((at[(k + 1) % n] - at[k]) % way.len + way.len) % way.len - (B.L + sizes[o.kind].L) / 2 - 1.6; }
    for (const b of blocks) {
      const d = Math.hypot(b.x - x, b.z - z); if (d > 26 + b.r + B.L || Math.abs((b.y ?? way.y[i]) - way.y[i]) > 4) continue;
      for (let j = 0, s = way.s[i] - at[k]; j < 40 && s < 22; j++) {       // (s: from the car itself, which is already part of the way to the next sample)
        const p = (i + j) % way.n, q = (p + 1) % way.n, dx = way.x[q] - way.x[p], dz = way.z[q] - way.z[p], l = Math.hypot(dx, dz), ex = b.x - way.x[p], ez = b.z - way.z[p], on = (ex * dx + ez * dz) / l, off = Math.abs(ex * dz - ez * dx) / l;
        if (off < b.r + B.W / 2 + 0.35 && on > 0 && on <= l + 0.01 && s + on > 0) { const room = s + on - B.L / 2 - b.r - 0.9; if (room < free) { free = room; who = b; } break; } s += l;
      }
    }
    const want = Math.min(c.late > 0 ? 1.35 * v0 : v0, free <= 0 ? 0 : Math.sqrt(9 * free)), v = c.v + Math.max(-11 * dt, Math.min(3.5 * dt, want - c.v)); c.v = free <= 0 ? 0 : v;
    c.late = Math.max(0, c.late + dt * (1 - c.v / v0)); if (c.late > way.T) c.late -= way.T; if (c.late < 0.02 && c.v > 0.9 * v0) { c.late = 0; c.v = v0; }
    c.waits = c.v < 0.3 ? (c.waits ?? 0) + dt : 0; c.held = c.v < 0.3 ? who : null;
  });
}
