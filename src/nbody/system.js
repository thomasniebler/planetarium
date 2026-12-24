// Particles that all pull on each other, stepped with the leapfrog (kick, drift, kick). Whoever computes the forces is
// handed in: this thread, or several workers (collision.worker.js).
import { G } from '../galaxy/units.js';
import { Tree } from './tree.js';
import { createPull } from './pull.js';

export class NBody {
  // pos, vel: 3 per particle (kpc, kpc/Myr); mass (solar masses); kind, gal: a number each, passed on to the nodes
  constructor({ pos, vel, mass, kind = null, gal = null }, { eps = 0.5, theta = 0.8, force = null, g = G } = {}) {
    Object.assign(this, { pos, vel, mass, kind, gal, g });
    this.n = mass.length; this.t = 0;
    this.tree = new Tree(this.n, { eps, theta });
    this.acc = new Float32Array(4 * this.n);
    this.force = force ?? (async (tree, out) => { (this.own ??= await createPull(this.n)).pull(tree, 0, tree.n, out); });
  }
  // acc[4k..] belongs to particle tree.order[k]
  async pull() { this.tree.build(this.pos, this.mass, this.kind, this.gal); await this.force(this.tree, this.acc); }
  kick(h) {
    const { vel, acc, n, g } = this, { order } = this.tree;
    for (let k = 0; k < n; k++) { const i = 3 * order[k], f = g * h; vel[i] += acc[4 * k] * f; vel[i + 1] += acc[4 * k + 1] * f; vel[i + 2] += acc[4 * k + 2] * f; }
  }
  drift(h) { const { pos, vel } = this; for (let k = 0; k < pos.length; k++) pos[k] += vel[k] * h; }
  // (pull() once before the first)
  async step(dt) { this.kick(dt / 2); this.drift(dt); await this.pull(); this.kick(dt / 2); this.t += dt; }

  // energy (Msun kpc²/Myr²), momentum and angular momentum of everything together
  sums() {
    const { pos, vel, mass, acc, n, g } = this, { order } = this.tree;
    let kin = 0, pot = 0; const p = [0, 0, 0], l = [0, 0, 0];
    for (let k = 0; k < n; k++) {
      const i = order[k], m = mass[i], x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2], u = vel[3 * i], v = vel[3 * i + 1], w = vel[3 * i + 2];
      kin += 0.5 * m * (u * u + v * v + w * w); pot += 0.5 * g * m * acc[4 * k + 3];
      p[0] += m * u; p[1] += m * v; p[2] += m * w;
      l[0] += m * (y * w - z * v); l[1] += m * (z * u - x * w); l[2] += m * (x * v - y * u);
    }
    return { kin, pot, energy: kin + pot, p, l };
  }
}
