import { G0 } from '../bodies.js';
import { EPS2 } from '../physics.js';

// Inertial-frame totals in the solver's units (solar masses, AU, days).
export function invariants(sim) {
  const { pos: r, vel: v, mass, alive, gMult } = sim;
  let energy = 0;
  const angular = [0, 0, 0];
  for (let i = 0; i < sim.n; i++) {
    if (!alive[i]) continue;
    const k = 3 * i, m = mass[i];
    energy += 0.5 * m * (v[k] ** 2 + v[k+1] ** 2 + v[k+2] ** 2);
    for (let d = 0; d < 3; d++) {
      const a = k + (d+1)%3, b = k + (d+2)%3;
      angular[d] += m * (r[a]*v[b] - r[b]*v[a]);
    }
    for (let j = 0; j < i; j++) {
      if (!alive[j]) continue;
      const l = 3 * j;
      const squared = (r[k]-r[l]) ** 2 + (r[k+1]-r[l+1]) ** 2 + (r[k+2]-r[l+2]) ** 2;
      energy -= G0 * gMult * m * mass[j] / Math.sqrt(squared + EPS2);
    }
  }
  const S = sim.shards; // pieces of broken worlds (shards.js): they and the bodies feel each other
  if (S?.count) for (let s = 0; s < S.n; s++) {
    if (!(S.mass[s] > 0)) continue;
    const k = 3 * s, m = S.mass[s], p = S.pos, u = S.vel;
    energy += 0.5 * m * (u[k] ** 2 + u[k+1] ** 2 + u[k+2] ** 2);
    for (let d = 0; d < 3; d++) { const a = k + (d+1)%3, b = k + (d+2)%3; angular[d] += m * (p[a]*u[b] - p[b]*u[a]); }
    for (let j = 0; j < sim.n; j++) if (alive[j]) energy -= G0 * gMult * m * mass[j] / Math.sqrt((p[k]-r[3*j]) ** 2 + (p[k+1]-r[3*j+1]) ** 2 + (p[k+2]-r[3*j+2]) ** 2 + EPS2);
  }
  return { energy, angular };
}

// Two-body diagnostic only. Energy can change sign repeatedly during a flyby.
function binding(sim, i, star) {
  if (star == null || !sim.alive[star] || sim.gMult <= 0 || !sim.mass[star]) return null;
  let r2 = 0, v2 = 0, rv = 0;
  for (let d = 0; d < 3; d++) {
    const r = sim.pos[3*i+d] - sim.pos[3*star+d];
    const v = sim.vel[3*i+d] - sim.vel[3*star+d];
    r2 += r*r;
    v2 += v*v;
    rv += r*v;
  }
  const mu = G0 * sim.gMult * (sim.mass[i] + sim.mass[star]);
  const e = v2/2 - mu/Math.sqrt(r2 + EPS2);
  return { bound: e < 0, outward: rv > 0 };
}

export class Diagnostics {
  constructor(sim) {
    this.events = [];
    this.reset(sim);
  }

  reset(sim) {
    this.initial = invariants(sim);
    this.previous = new Map();
    this.observe(sim);
  }

  record(event) {
    this.events.push(event);
    if (this.events.length > 64) this.events.shift();
  }

  // The scene retains ownership of sim.events and drains it after this call.
  collisions(sim) {
    for (const { t, dead, into } of sim.events) {
      this.record({ t, body: sim.defs[dead].name, kind: 'merged into ' + sim.defs[into].name });
    }
  }

  observe(sim) {
    const guest = sim.index.get('Second Sun');
    for (let i = 1; i < sim.n; i++) {
      if (!sim.alive[i] || sim.isMoon[i] || i === guest) continue;
      const sun = binding(sim, i, 0), other = binding(sim, i, guest);
      const old = this.previous.get(i);
      const e = sim.osculating(i)?.e;
      const high = e != null && e >= (old?.high ? 0.85 : 0.9);
      const escaping = sun?.bound === false && sun.outward;
      const captured = sun?.bound === false && !!other?.bound;
      const add = kind => this.record({ t: sim.t, body: sim.defs[i].name, kind });
      if (old) {
        if (high && !old.high && sun?.bound) add('high eccentricity');
        if (escaping && !old.escaping && !captured) add('possible escape');
        if (captured && !old.captured) add('possible guest capture');
        if (old.sun?.bound === false && sun?.bound) add('bound to Sun again');
      }
      this.previous.set(i, { sun, high, escaping, captured });
    }
  }

  drift(sim) {
    const { energy, angular } = invariants(sim);
    const ref = this.initial, length = Math.hypot(...ref.angular);
    return {
      energy: ref.energy ? (energy - ref.energy) / Math.abs(ref.energy) : null,
      angular: length ? Math.hypot(...angular.map((x, i) => x - ref.angular[i])) / length : null,
    };
  }
}
