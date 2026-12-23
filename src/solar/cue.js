// Aiming for planet billiards: where a planet goes that is thrown now, and what it hits. No drawing and no page in here.
import { AU_KM, G0 } from '../bodies.js';
import { EPS2 } from '../physics.js';
import { speedAtContact } from './shards.js';

export const KM_S = 86400 / AU_KM;  // km/s in AU/day
export const FASTEST = 250;         // km/s
const STEPS = 1200;

// From pixels dragged to km/s: a short pull is a nudge, a long one a break shot.
export const speedOf = (px) => (px < 10 ? 0 : Math.min(FASTEST, 45 * (px / 120) ** 1.4));

// The table: how every other body moves during the next `days`, worked out once when a planet is picked up.
// reach(j): at what distance from its centre body j counts as hit, beside the planet's own size.
export function layTable(sim, i, { days = 300, reach = (j) => sim.radius[j] } = {}) {
  const ids = [];
  for (let j = 0; j < sim.n; j++) if (j !== i && sim.alive[j] && !sim.isMoon[j]) ids.push(j);
  const m = ids.length, dt = days / STEPS, G = G0 * sim.gMult, track = new Float64Array(3 * m * (STEPS + 1)), own = reach(i);
  const pos = new Float64Array(3 * m), vel = new Float64Array(3 * m), acc = new Float64Array(3 * m), mu = Float64Array.from(ids, (j) => G * sim.mass[j]);
  ids.forEach((j, q) => { for (let k = 0; k < 3; k++) { pos[3 * q + k] = sim.pos[3 * j + k]; vel[3 * q + k] = sim.vel[3 * j + k]; } });
  const pull = () => {
    acc.fill(0);
    for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) {
      const x = 3 * a, y = 3 * b, dx = pos[y] - pos[x], dy = pos[y + 1] - pos[x + 1], dz = pos[y + 2] - pos[x + 2], r2 = dx * dx + dy * dy + dz * dz + EPS2, f = 1 / (r2 * Math.sqrt(r2));
      acc[x] += dx * f * mu[b]; acc[x + 1] += dy * f * mu[b]; acc[x + 2] += dz * f * mu[b];
      acc[y] -= dx * f * mu[a]; acc[y + 1] -= dy * f * mu[a]; acc[y + 2] -= dz * f * mu[a];
    }
  };
  pull(); track.set(pos);
  for (let s = 1; s <= STEPS; s++) {
    for (let k = 0; k < 3 * m; k++) { vel[k] += acc[k] * dt / 2; pos[k] += vel[k] * dt; }
    pull();
    for (let k = 0; k < 3 * m; k++) vel[k] += acc[k] * dt / 2;
    track.set(pos, 3 * m * s);
  }
  return { sim, i, ids, m, dt, days, mu, track, own: sim.radius[i], muOwn: G * sim.mass[i], reach: Float64Array.from(ids, (j) => reach(j) + own) };
}

// The way of the thrown planet with velocity v (AU/day, relative to the Sun). It feels the others, they do not feel it.
// → { path: [x, y, z, …] (AU), steps, hit: null | { body, q, days, kmS } }
export function fly(table, v) {
  const { sim, i, m, dt, mu, track, reach, ids } = table, path = new Float64Array(3 * (STEPS + 1));
  let x = sim.pos[3 * i], y = sim.pos[3 * i + 1], z = sim.pos[3 * i + 2], vx = v[0] + sim.vel[0], vy = v[1] + sim.vel[1], vz = v[2] + sim.vel[2], ax = 0, ay = 0, az = 0;
  const pull = (s) => { ax = ay = az = 0; for (let q = 0, a = 3 * m * s; q < m; q++, a += 3) { const dx = track[a] - x, dy = track[a + 1] - y, dz = track[a + 2] - z, r2 = dx * dx + dy * dy + dz * dz + EPS2, f = mu[q] / (r2 * Math.sqrt(r2)); ax += dx * f; ay += dy * f; az += dz * f; } };
  pull(0); path[0] = x; path[1] = y; path[2] = z;
  for (let s = 1; s <= STEPS; s++) {
    const px = x, py = y, pz = z;
    vx += ax * dt / 2; vy += ay * dt / 2; vz += az * dt / 2; x += vx * dt; y += vy * dt; z += vz * dt;
    path[3 * s] = x; path[3 * s + 1] = y; path[3 * s + 2] = z;
    for (let q = 0, b = 3 * m * s, a = b - 3 * m; q < m; q++, a += 3, b += 3) { // closest during this step, both moving straight
      const dx = px - track[a], dy = py - track[a + 1], dz = pz - track[a + 2], wx = x - track[b] - dx, wy = y - track[b + 1] - dy, wz = z - track[b + 2] - dz, ww = wx * wx + wy * wy + wz * wz;
      const f = ww > 0 ? Math.min(1, Math.max(0, -(dx * wx + dy * wy + dz * wz) / ww)) : 0, near = Math.hypot(dx + wx * f, dy + wy * f, dz + wz * f);
      if (near >= reach[q] || (s === 1 && f === 0)) continue;
      return { path, steps: s, hit: { body: ids[q], q, days: (s - 1 + f) * dt, kmS: speedAtContact(Math.sqrt(ww) / dt, table.muOwn + mu[q], reach[q], table.own + sim.radius[ids[q]]) } };
    }
    pull(s); vx += ax * dt / 2; vy += ay * dt / 2; vz += az * dt / 2;
  }
  return { path, steps: STEPS, hit: null };
}

// Turns a throw until it meets body number q of the table at step s; null if something is in the way or it cannot be done.
function meet(table, shot, q, s) {
  const { track, m, dt, ids } = table, a = 3 * m * s + 3 * q;
  for (let turn = 0; turn < 8 && shot.steps >= s; turn++) {
    const u = shot.v.map((x, k) => x + (track[a + k] - shot.path[3 * s + k]) / (s * dt));
    shot = { v: u, ...fly(table, u) };
    if (shot.hit) return shot.hit.body === ids[q] && Math.hypot(...u) <= FASTEST * 1.2 * KM_S ? shot : null;
  }
  return null;
}

// The help one gets when aiming (invented): the planets do not move in one plane as balls on a table do, and they are small.
// A throw that would pass near a planet is turned a little, also up or down, until it hits it.
export function assist(table, v) {
  const shot = { v, ...fly(table, v) }, { track, m, ids } = table;
  if (shot.hit) return shot;
  let best = null;
  for (let s = 4; s <= shot.steps; s++) {
    const x = shot.path[3 * s], y = shot.path[3 * s + 1], width = Math.min(0.25, 0.04 + 0.06 * Math.hypot(x - shot.path[0], y - shot.path[1]));
    for (let q = 0, a = 3 * m * s; q < m; q++, a += 3) {
      const off = Math.hypot(track[a] - x, track[a + 1] - y) / width;
      if (ids[q] !== 0 && off < (best?.off ?? 1)) best = { off, q, s };
    }
  }
  const met = best && meet(table, shot, best.q, best.s);
  return met && Math.hypot(...met.v.map((x, k) => x - v[k])) < 0.5 * Math.hypot(...v) ? met : shot;
}

// A throw at a body with about the given speed (km/s): at where it will be by then. hit may be another body, or null.
// null: it is too far for that speed within the days of the table, or could only be met faster than anything may fly
export function shotAt(table, target, kmS) {
  const { sim, i, m, dt, track, ids } = table, q = ids.indexOf(target), V = kmS * KM_S;
  if (q < 0 || !(V > 0)) return null;
  const way = (s) => [0, 1, 2].map((k) => track[3 * m * s + 3 * q + k] - sim.pos[3 * i + k]);
  let s = 1; while (s < STEPS && Math.hypot(...way(s)) > V * s * dt) s++;
  if (Math.hypot(...way(s)) > V * s * dt) return null;
  let first = null;
  for (const f of [1, 0.9, 1.12, 0.8, 1.3, 0.65, 1.6, 0.5]) {      // something in the way: be there a little earlier or later
    const at = Math.round(s * f); if (at < 1 || at > STEPS) continue;
    const v = way(at).map((x) => x / (at * dt)); if (Math.hypot(...v) > FASTEST * KM_S) continue;
    const shot = { v, ...fly(table, v) }, met = meet(table, shot, q, at);
    if (met && Math.hypot(...met.v) <= FASTEST * KM_S) return met;
    first ??= shot;
  }
  return first;
}

// Body i gets velocity v (relative to the Sun). Its moons come along.
export function throwBody(sim, i, v) {
  const dv = [0, 1, 2].map((k) => v[k] + sim.vel[k] - sim.vel[3 * i + k]);
  for (let j = 0; j < sim.n; j++) if (sim.alive[j] && (j === i || (sim.isMoon[j] && sim.parent[j] === i))) for (let k = 0; k < 3; k++) sim.vel[3 * j + k] += dv[k];
}
