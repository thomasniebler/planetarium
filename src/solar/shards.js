// What becomes of two worlds that hit each other: one bigger world, or one smaller world and pieces.
//
// Computed: how much stays together, with the scaling law of Leinhardt & Stewart 2012 (ApJ 745, 79) for worlds held together
// by their own gravity, as if every hit were head-on; masses, momentum and centre of mass, which come out as they went in;
// and the way of the pieces, which have mass, pull on every body, are pulled by it, and may fall back.
// Invented: into how many pieces and which way they fly. Pieces do not feel or hit each other.
import { AU_KM, G0, MSUN_KG } from '../bodies.js';

export const MAX_SHARDS = 32;
const G_SI = 6.6743e-11, KMS = AU_KM / 86400; // AU/day in km/s
const FAR = 1000;   // AU from the Sun: a piece that far out is no longer followed

// Mass left in the largest piece, as a share of both together (solar masses, km/s).
export function largestLeft(m1, m2, kmS) {
  const M = (m1 + m2) * MSUN_KG;
  if (!(m1 > 0 && m2 > 0) || m1 + m2 > 0.05) return 1;             // the law is for planets, not for stars
  const mu = m1 * m2 / (m1 + m2) ** 2, small = Math.min(m1, m2) / Math.max(m1, m2);
  const Q = 0.5 * mu * (kmS * 1000) ** 2;                          // J per kg of both together
  const r = Math.cbrt(3 * M / (4 * Math.PI * 1000));               // the radius they would have as water
  const need = 1.9 * 0.8 * Math.PI * 1000 * G_SI * r * r           // half the mass is lost at this energy …
    * ((small + 1) ** 2 / (4 * small)) ** (2 / (3 * 0.36) - 1);     // … or at more, if one is much smaller
  const q = Q / need;
  return q < 1.8 ? 1 - 0.5 * q : 0.1 * (q / 1.8) ** -1.5;
}

// How fast they really meet: the simulation may count them as touching while they are still apart (enlarged bodies, see
// billiards.js), so what gravity would still add on the way down is put on top. r: distance now, R: both radii (AU).
export const speedAtContact = (v, mu, r, R) => Math.sqrt(Math.max(0, v * v + (r > R && R > 0 ? 2 * mu * (1 / R - 1 / r) : 0))) * KMS;      // (less than nothing: gravity that pushes)

function empty() {
  const n = MAX_SHARDS;
  return { n, count: 0, pos: new Float64Array(3 * n), vel: new Float64Array(3 * n), acc: new Float64Array(3 * n), mass: new Float64Array(n), radius: new Float64Array(n),
    from: new Int32Array(n), hits: [] };
}

// Bodies i and j have touched. Used instead of a plain merger where sim.breakup is set.
export function collide(sim, i, j) {
  const { pos, vel, mass, radius } = sim, at = (a, k) => a[3 * j + k] - a[3 * i + k], len = (a) => Math.hypot(at(a, 0), at(a, 1), at(a, 2));
  const m1 = mass[i], m2 = mass[j], v = len(vel), volume = radius[i] ** 3 + radius[j] ** 3;
  if (!(m1 > 0 && m2 > 0)) return;                                 // the place where a deleted or exploded Sun was
  const kmS = speedAtContact(v, G0 * sim.gMult * (m1 + m2), len(pos), radius[i] + radius[j]), moons = [];
  for (let m = 0; m < sim.n; m++) if (sim.alive[m] && sim.isMoon[m] && m !== i && m !== j) moons.push([m, sim.parent[m]]);
  sim.merge(i, j);
  const e = sim.events.at(-1), { into, dead } = e, S = (sim.shards ??= empty());
  let left = sim.massMult[into] > 0 ? largestLeft(m1, m2, kmS) : 1, pieces = 0;
  if (left < 0.95) pieces = Math.min(S.n - S.count, Math.round(5 + 13 * (1 - left)));
  if (pieces < 3) { left = 1; pieces = 0; }                        // a scratch, or too many pieces about already
  const M = m1 + m2;
  if (pieces) {
    sim.baseMass[into] = (M * left) / sim.massMult[into];
    scatter(sim, S, into, { n: pieces, mass: M * (1 - left), volume: volume * (1 - left), v, energy: 0.5 * (m1 * m2 / M) * v * v });
  }
  if (into !== 0) radius[into] = Math.cbrt(volume * left);
  mass[into] = sim.baseMass[into] * sim.massMult[into]; mass[dead] = 0;
  for (const [m, was] of moons) if (was === dead && sim.isMoon[m]) { // moons that lost their planet: whoever is too fast goes round the Sun
    const el = sim.osculating(m);
    if (el && !el.bound) { sim.parent[m] = Math.max(0, sim.parent[into]); sim.isMoon[m] = 0; }
  }
  Object.assign(e, { kmS, left, pieces });
}

function scatter(sim, S, into, { n, mass, volume, v, energy }) {
  let seed = (Math.floor(Math.abs(sim.t) * 1000) * 31 + into * 977) >>> 0; // the same hit gives the same pieces
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const shards = Array.from({ length: n }, (_, k) => {
    const z = (1 - (2 * (k + 0.5)) / n) * 0.75, a = k * 2.39996 + rnd(), r = Math.sqrt(1 - z * z), s = 0.12 + 0.35 * rnd();
    return { share: 0.15 + rnd() ** 3, u: [r * Math.cos(a) * s, r * Math.sin(a) * s, z * s] };
  });
  const all = shards.reduce((q, s) => q + s.share, 0), mean = [0, 0, 0];
  for (const s of shards) { s.share /= all; for (let k = 0; k < 3; k++) mean[k] += s.share * s.u[k]; }
  let moving = 0;
  for (const s of shards) { for (let k = 0; k < 3; k++) s.u[k] -= mean[k]; moving += 0.5 * s.share * mass * (s.u[0] ** 2 + s.u[1] ** 2 + s.u[2] ** 2); }
  const speed = Math.min(v, Math.sqrt((0.4 * energy) / moving));  // the rest of the energy has gone into heat
  const out = (sim.grown?.[into] || sim.radius[into]) / 0.3;       // how far out they start, for u = 1
  let slot = 0;
  for (const s of shards) {
    while (S.mass[slot] > 0) slot++;
    for (let k = 0; k < 3; k++) { S.pos[3 * slot + k] = sim.pos[3 * into + k] + s.u[k] * out; S.vel[3 * slot + k] = sim.vel[3 * into + k] + s.u[k] * speed; }
    S.mass[slot] = s.share * mass; S.radius[slot] = Math.cbrt(volume * s.share); S.from[slot] = into; S.count++;
  }
}

// Gravity between pieces and bodies, both ways (part of Sim.computeAcc).
export function pullShards(sim) {
  const { pos, acc, mass, shards: S } = sim, G = G0 * sim.gMult;
  if (!S.count) return;
  S.acc.fill(0);
  for (let s = 0; s < S.n; s++) {
    if (!(S.mass[s] > 0)) continue;
    const a = 3 * s;
    for (let i = 0; i < sim.n; i++) {
      if (!sim.alive[i]) continue;
      const b = 3 * i, dx = pos[b] - S.pos[a], dy = pos[b + 1] - S.pos[a + 1], dz = pos[b + 2] - S.pos[a + 2], r2 = dx * dx + dy * dy + dz * dz + 1e-13;
      const g = G / (r2 * Math.sqrt(r2)), gi = g * mass[i], gs = g * S.mass[s];
      S.acc[a] += dx * gi; S.acc[a + 1] += dy * gi; S.acc[a + 2] += dz * gi;
      acc[b] -= dx * gs; acc[b + 1] -= dy * gs; acc[b + 2] -= dz * gs;
    }
  }
}

export function moveShards(S, h, dt) {
  if (!S.count) return;
  for (let k = 0; k < S.pos.length; k++) if (S.mass[(k / 3) | 0] > 0) { S.vel[k] += S.acc[k] * h; S.pos[k] += S.vel[k] * dt; }
}

// Pieces that have come down on a body during the last step become part of it. True if there were any.
export function catchShards(sim, dt) {
  const { pos, vel, mass, radius, grown, shards: S } = sim;
  let any = false;
  if (!S.count) return any;
  for (let s = 0; s < S.n; s++) {
    if (!(S.mass[s] > 0)) continue;
    const a = 3 * s;
    for (let i = 0; i < sim.n; i++) {
      if (!(mass[i] > 0)) continue;
      const b = 3 * i, R = grown && !sim.isMoon[i] ? grown[i] : radius[i];
      const dx = S.pos[a] - pos[b], dy = S.pos[a + 1] - pos[b + 1], dz = S.pos[a + 2] - pos[b + 2];
      const wx = (S.vel[a] - vel[b]) * dt, wy = (S.vel[a + 1] - vel[b + 1]) * dt, wz = (S.vel[a + 2] - vel[b + 2]) * dt, ww = wx * wx + wy * wy + wz * wz;
      const back = ww > 0 ? Math.max(0, (dx * wx + dy * wy + dz * wz) / ww) : 0;
      if (back >= 1 || Math.hypot(dx - wx * back, dy - wy * back, dz - wz * back) >= R) continue; // on its way out, or a miss
      const m = S.mass[s], M = mass[i] + m;
      for (let k = 0; k < 3; k++) { pos[b + k] = (mass[i] * pos[b + k] + m * S.pos[a + k]) / M; vel[b + k] = (mass[i] * vel[b + k] + m * S.vel[a + k]) / M; }
      if (sim.massMult[i] > 0) sim.baseMass[i] += m / sim.massMult[i];
      mass[i] = M; if (i !== 0) radius[i] = Math.cbrt(radius[i] ** 3 + S.radius[s] ** 3);
      S.mass[s] = 0; S.count--; any = true;
      if (S.hits.length < 16) S.hits.push(i);
      break;
    }
    if (S.mass[s] > 0 && Math.hypot(S.pos[a] - pos[0], S.pos[a + 1] - pos[1], S.pos[a + 2] - pos[2]) > FAR) { S.mass[s] = 0; S.count--; }
  }
  return any;
}
