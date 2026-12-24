// The collision of two galaxies as the worker runs it: every particle with mass pulls on every other one. Pure model;
// how the force is shared out is handed in (collision.worker.js), so that a test can run the same thing.
import { NBody } from './system.js';
import { approach, makePair, BULGE, DISC, HALO } from './galaxies.js';
import { GALAXIES } from '../galaxy/lgmodel.js';

export const DT = 1;            // million years per step
export const EPS = 0.4;         // kpc: closer than this gravity is softened, one particle stands for thousands of stars
export const THETA = 0.9;
const R_SUN = 8.2;

// ways to begin. m31Radial: straight at us at this speed (km/s, negative: approaching)
export const WAYS = {
  measured: { title: 'As measured', apart: 200 },
  headon: { title: 'Head-on (invented)', apart: 200, m31Radial: -110 },            // today's speed, without the part that goes sideways
  fast: { title: 'Far too fast (invented)', apart: 200, m31Radial: -500 },
};

export class Pair {
  constructor({ way = 'measured', n, stars, seed = 1, m31Tangential = null, force = null }) {
    const { apart, m31Radial = null } = WAYS[way], from = approach({ apart, m31Radial, m31Tangential });
    this.missed = !from;           // too much sideways speed: they never meet
    if (!from) return;
    const all = makePair({ n, stars, seed, eps: EPS, from });
    this.stars = all.stars;
    this.sys = new NBody(all, { eps: EPS, theta: THETA, force });
    this.sys.t = all.t;
    this.weight = Float64Array.from(all.mass); this.dark = true;
    this.at = [from.pos.slice(0, 3), from.pos.slice(3, 6)]; this.go = [from.vel.slice(0, 3), from.vel.slice(3, 6)]; this.seen = all.t;
    // one particle of the Milky Way's disc that starts where the Sun is from the centre
    let best = Infinity; this.sun = -1;
    for (let i = 0; i < all.mass.length; i++) if (all.gal[i] === 0 && all.kind[i] === DISC) {
      const d = Math.abs(Math.hypot(...[0, 1, 2].map((q) => all.pos[3 * i + q] - this.at[0][q])) - R_SUN); if (d < best) { best = d; this.sun = i; }
    }
  }
  async begin() { await this.sys.pull(); this.first = this.sys.sums(); }
  async step() { await this.sys.step(DT); }

  // without its dark matter a galaxy cannot hold its stars: they keep their speeds and fly off
  async setDark(on) {
    if (on === this.dark) return;
    this.dark = on;
    const { mass, kind } = this.sys;
    for (let i = 0; i < mass.length; i++) if (kind[i] === HALO) mass[i] = on ? this.weight[i] : 0;
    await this.begin();
  }

  // where the two are (the middle of their bulges, without what has been torn off), how they move, and the book-keeping
  state(sums = false) {
    const { pos, vel, gal, kind, t } = this.sys, where = [], going = [];
    for (let g = 0; g < 2; g++) {
      let v = this.go[g], c = this.at[g].map((x, q) => x + v[q] * (t - this.seen));      // where it should be by now
      for (const R of [12, 6, 3, 1.5]) {
        const s = [0, 0, 0], w = [0, 0, 0]; let n = 0;
        for (let i = 0; i < gal.length; i++) if (gal[i] === g && kind[i] === BULGE && (pos[3 * i] - c[0]) ** 2 + (pos[3 * i + 1] - c[1]) ** 2 + (pos[3 * i + 2] - c[2]) ** 2 < R * R) {
          n++; for (let q = 0; q < 3; q++) { s[q] += pos[3 * i + q]; w[q] += vel[3 * i + q]; }
        }
        if (n < 20) break;
        c = s.map((x) => x / n); v = w.map((x) => x / n);
      }
      this.at[g] = c; this.go[g] = v; where.push(...c); going.push(...v);
    }
    this.seen = t;
    const i = 3 * this.sun, out = { t, where, going, sun: [pos[i], pos[i + 1], pos[i + 2]] };
    if (sums) {
      const a = this.first, b = this.sys.sums(), M = this.sys.mass.reduce((x, y) => x + y, 0);
      out.books = { energy: (b.energy - a.energy) / Math.abs(a.pot), drift: Math.hypot(...b.p.map((x, q) => x - a.p[q])) / M, spin: Math.hypot(...b.l.map((x, q) => x - a.l[q])) / Math.hypot(...a.l) };
    }
    return out;
  }
}
export const NAMES = [GALAXIES[0].name, GALAXIES[1].name];
