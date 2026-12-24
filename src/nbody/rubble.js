// A moon as a heap of boulders: they pull on each other, touch, rub, and Mars pulls on all of them. Close enough to Mars
// its pull differs more from one side of the heap to the other than the heap holds itself together (the Roche limit).
// What holds the boulders in place besides, bonds between neighbours that tear when they are pulled too hard, is a guess: nobody
// knows how strong Phobos is. STRENGTH is chosen so that it gives way at about 1.7 radii of Mars, as weak rock would
// (Black & Mittal 2015, Nature Geoscience 8, 913).
// Units: km, s, 1e12 kg. Positions are relative to Mars, x and y in the plane of the orbit.
import { Tree } from './tree.js';
import { createPull } from './pull.js';
import { rng } from '../galaxy/units.js';

export const MARS = { gm: 42828.37, radius: 3389.5 };          // km³/s², km
export const PHOBOS = { mass: 10660, radius: 11.08 };          // 1e12 kg, km
export const G = 6.6743e-8;                                    // km³ / (1e12 kg s²)
const STIFF = 0.05, DAMP = 0.5, RUB = 0.6;                     // contacts: how stiff (1/s), how much bounces off, friction (as of rock on rock)
export const STRENGTH = 0.03;                                   // km a bond can be stretched, on average, with 2000 boulders
export const DT = 5;                                           // s
const SELF = 4;                                                // the boulders' own pull changes slowly: calculated anew every fourth step

export class Rubble {
  constructor({ n = 3000, seed = 5, plain = false, strength = STRENGTH } = {}) {
    this.n = n; this.plain = plain; this.strength = strength * Math.cbrt(n / 2000);
    const r = rng(seed);       // strength: the same per area, however fine the heap
    this.size = new Float32Array(n); let vol = 0;
    for (let i = 0; i < n; i++) { const s = 0.72 / Math.cbrt(0.12 + r()); this.size[i] = s; vol += s ** 3; }      // more small ones than large ones
    // the heap has gaps: two thirds of it are rock
    const k = PHOBOS.radius * Math.cbrt(0.66 / vol); this.mass = new Float32Array(n); this.largest = 0;
    for (let i = 0; i < n; i++) { this.mass[i] = PHOBOS.mass * this.size[i] ** 3 / vol; this.size[i] *= k; this.largest = Math.max(this.largest, this.size[i]); }
    this.pos = new Float64Array(3 * n); this.vel = new Float64Array(3 * n); this.near = new Float32Array(3 * n); this.self = new Float32Array(3 * n); this.acc = new Float64Array(3 * n);
    this.zero = new Float32Array(n); this.tree = new Tree(n, { eps: 0.15, theta: 0.9 }); this.raw = new Float32Array(4 * n);
    const bits = Math.ceil(Math.log2(2 * n)); this.heads = new Int32Array(1 << bits); this.next = new Int32Array(n); this.cell = new Int32Array(3 * n); this.shift = 32 - bits;
    for (let i = 0; i < n; i++) { let x, y, z; do { x = 2 * r() - 1; y = 2 * r() - 1; z = 2 * r() - 1; } while (x * x + y * y + z * z > 1); this.pos.set([x * 14, y * 14, z * 14], 3 * i); }
    this.t = 0; this.steps = 0; this.shrink = 0; this.mars = 0;
  }
  centre(out = [0, 0, 0], of = this.pos) {
    out[0] = out[1] = out[2] = 0; const { mass, n } = this;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[k] += mass[i] * of[3 * i + k] / PHOBOS.mass;
    return out;
  }
  async begin() {
    this.pull = await createPull(this.n, { plain: this.plain });
    // the heap falls together, faster than it would by itself, and calms down
    // (pulled together harder at first, then let go slowly, or it would spring apart)
    for (let k = 0; k < 520; k++) { this.step(k < 220 ? 12 : Math.max(1, 12 * 0.975 ** (k - 220))); for (let i = 0; i < this.vel.length; i++) this.vel[i] *= 0.96; }
    this.vel.fill(0); const c = this.centre(); for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) this.pos[3 * i + k] -= c[k];
    this.t = this.steps = 0; this.bind(rng(9));
  }
  // bonds between everybody and their neighbours, some strong, some weak
  bind(r) {
    const { n, pos, size } = this, a = [], b = [], rest = [], hold = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      const l = Math.hypot(pos[3 * i] - pos[3 * j], pos[3 * i + 1] - pos[3 * j + 1], pos[3 * i + 2] - pos[3 * j + 2]);
      if (l < 1.12 * (size[i] + size[j])) { a.push(i); b.push(j); rest.push(l); hold.push(this.strength * (0.3 + 1.4 * r() ** 2)); }
    }
    this.bonds = { a: Int32Array.from(a), b: Int32Array.from(b), rest: Float32Array.from(rest), hold: Float32Array.from(hold), n: a.length, all: a.length };
  }
  tension() {
    const { bonds: B, pos, vel, acc, mass } = this; if (!B) return;
    for (let k = 0; k < B.n; k++) {
      const p = 3 * B.a[k], q = 3 * B.b[k], ex = pos[p] - pos[q], ey = pos[p + 1] - pos[q + 1], ez = pos[p + 2] - pos[q + 2], l = Math.sqrt(ex * ex + ey * ey + ez * ez), far = l - B.rest[k];
      if (far > B.hold[k]) { const e = --B.n; B.a[k] = B.a[e]; B.b[k] = B.b[e]; B.rest[k] = B.rest[e]; B.hold[k] = B.hold[e]; k--; continue; }
      const mi = mass[B.a[k]], mj = mass[B.b[k]], m = mi * mj / (mi + mj), vn = ((vel[p] - vel[q]) * ex + (vel[p + 1] - vel[q + 1]) * ey + (vel[p + 2] - vel[q + 2]) * ez) / l;
      const f = -m * (STIFF * STIFF * far + DAMP * STIFF * vn) / l;
      acc[p] += f * ex / mi; acc[p + 1] += f * ey / mi; acc[p + 2] += f * ez / mi; acc[q] -= f * ex / mj; acc[q + 1] -= f * ey / mj; acc[q + 2] -= f * ez / mj;
    }
  }
  // onto a circle around Mars, a km from its centre, always the same face towards it, as Phobos does
  launch(a) {
    const w = Math.sqrt(MARS.gm / a ** 3); this.mars = MARS.gm; this.a = a;
    for (let i = 0; i < this.n; i++) { const p = 3 * i; this.pos[p] += a; this.vel[p] = -w * this.pos[p + 1]; this.vel[p + 1] = w * this.pos[p]; this.vel[p + 2] = 0; }
  }
  gravity(boost = 1) {
    const { n, pos, near, self, raw, tree } = this, c = this.centre();
    for (let i = 0; i < 3 * n; i++) near[i] = pos[i] - c[i % 3];
    tree.build(near, this.mass, this.zero, this.zero); this.pull.pull(tree, 0, tree.n, raw);
    const f = G * boost; for (let k = 0; k < n; k++) { const i = 3 * tree.order[k]; self[i] = raw[4 * k] * f; self[i + 1] = raw[4 * k + 1] * f; self[i + 2] = raw[4 * k + 2] * f; }
    // (the tree is not exact: what is left over when all pulls are added up would push the whole heap about)
    const left = this.centre([0, 0, 0], self); for (let i = 0; i < 3 * n; i++) self[i] -= left[i % 3];
  }
  contacts() {
    const { n, near, pos, vel, size, mass, acc, heads, next, cell, shift } = this, w = 1 / (2 * this.largest), c = this.centre();
    for (let i = 0; i < 3 * n; i++) near[i] = pos[i] - c[i % 3];
    heads.fill(-1); const hash = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) * 2654435769 >>> shift;
    let touching = 0;
    for (let i = 0; i < n; i++) {
      const p = 3 * i, x = near[p], y = near[p + 1], z = near[p + 2], cx = Math.floor(x * w), cy = Math.floor(y * w), cz = Math.floor(z * w);
      cell[p] = cx; cell[p + 1] = cy; cell[p + 2] = cz;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) {
        for (let j = heads[hash(cx + a, cy + b, cz + d)]; j >= 0; j = next[j]) {
          const q = 3 * j; if (cell[q] !== cx + a || cell[q + 1] !== cy + b || cell[q + 2] !== cz + d) continue;
          const ex = x - near[q], ey = y - near[q + 1], ez = z - near[q + 2], sum = size[i] + size[j], d2 = ex * ex + ey * ey + ez * ez; if (d2 >= sum * sum || d2 === 0) continue;
          const l = Math.sqrt(d2), nx = ex / l, ny = ey / l, nz = ez / l, vx = vel[p] - vel[q], vy = vel[p + 1] - vel[q + 1], vz = vel[p + 2] - vel[q + 2], vn = vx * nx + vy * ny + vz * nz;
          const f = Math.max(0, STIFF * STIFF * (sum - l) - 2 * DAMP * STIFF * vn), tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz, vt = Math.hypot(tx, ty, tz), g = vt > 0 ? Math.min(STIFF, RUB * f / vt) : 0;
          const m = mass[i] * mass[j] / (mass[i] + mass[j]), fx = m * (f * nx - g * tx), fy = m * (f * ny - g * ty), fz = m * (f * nz - g * tz), mi = 1 / mass[i], mj = 1 / mass[j];
          acc[p] += fx * mi; acc[p + 1] += fy * mi; acc[p + 2] += fz * mi; acc[q] -= fx * mj; acc[q + 1] -= fy * mj; acc[q + 2] -= fz * mj; touching++;
        }
      }
      const h = hash(cx, cy, cz); next[i] = heads[h]; heads[h] = i;
    }
    this.touching = touching;
  }
  step(boost = 1, dt = DT) {
    const { n, pos, vel, acc, self, mars, shrink } = this;
    if (this.steps % SELF === 0) this.gravity(boost);
    acc.set(self); this.contacts(); this.tension();
    for (let i = 0; i < n; i++) {
      const p = 3 * i;
      if (mars) {
        const x = pos[p], y = pos[p + 1], z = pos[p + 2], r2 = x * x + y * y + z * z, f = -mars / (r2 * Math.sqrt(r2)), b = -0.5 * shrink / Math.sqrt(r2);
        acc[p] += f * x + b * vel[p]; acc[p + 1] += f * y + b * vel[p + 1]; acc[p + 2] += f * z;
      }
      vel[p] += acc[p] * dt; vel[p + 1] += acc[p + 1] * dt; vel[p + 2] += acc[p + 2] * dt;
      pos[p] += vel[p] * dt; pos[p + 1] += vel[p + 1] * dt; pos[p + 2] += vel[p + 2] * dt;
    }
    this.t += dt; this.steps++;
  }
  // how far the heap has come apart: the share of its mass that is further than two old radii from the middle
  loose() { const c = this.centre(), { pos, mass, n } = this; let out = 0; for (let i = 0; i < n; i++) { const p = 3 * i; if (Math.hypot(pos[p] - c[0], pos[p + 1] - c[1], pos[p + 2] - c[2]) > 2 * PHOBOS.radius) out += mass[i]; } return out / PHOBOS.mass; }
  // half-mass radius and the rms radii along (radial, orbit, up)
  shape() { const c = this.centre(), a = Math.atan2(c[1], c[0]), { pos, mass, n } = this, s = [0, 0, 0]; for (let i = 0; i < n; i++) { const p = 3 * i, x = pos[p] - c[0], y = pos[p + 1] - c[1], z = pos[p + 2] - c[2], u = x * Math.cos(a) + y * Math.sin(a), v = y * Math.cos(a) - x * Math.sin(a); s[0] += mass[i] * u * u; s[1] += mass[i] * v * v; s[2] += mass[i] * z * z; } return s.map((q) => Math.sqrt(5 * q / PHOBOS.mass)); }
}
// The orbits of all boulders, six numbers each: a km, e, inclination, node, angle from the node to the lowest point, mean anomaly
export function elements({ pos, vel, n }) {
  const out = new Float32Array(6 * n), mu = MARS.gm;
  for (let i = 0; i < n; i++) {
    const p = 3 * i, x = pos[p], y = pos[p + 1], z = pos[p + 2], u = vel[p], v = vel[p + 1], w = vel[p + 2], r = Math.hypot(x, y, z), v2 = u * u + v * v + w * w, rv = x * u + y * v + z * w;
    const hx = y * w - z * v, hy = z * u - x * w, hz = x * v - y * u, h = Math.hypot(hx, hy, hz), a = 1 / (2 / r - v2 / mu);
    const inc = Math.acos(Math.min(1, hz / h)), node = Math.atan2(hx, -hy);
    const ex = (v2 / mu - 1 / r) * x - rv / mu * u, ey = (v2 / mu - 1 / r) * y - rv / mu * v, ez = (v2 / mu - 1 / r) * z - rv / mu * w, e = Math.hypot(ex, ey, ez);
    // angles in the plane of the orbit, from the node
    const cn = Math.cos(node), sn = Math.sin(node), up = (X, Y, Z) => Math.atan2((Y * cn - X * sn) * Math.cos(inc) + Z * Math.sin(inc), X * cn + Y * sn);
    const peri = up(ex, ey, ez), nu = up(x, y, z) - peri, E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
    out.set([a, e, inc, node, peri, E - e * Math.sin(E)], 6 * i);
  }
  return out;
}
// where such an orbit is after t seconds, in the short form the graphics card uses (good for e below 0.1)
export function place(el, i, t = 0) {
  const [a, e, inc, node, peri, m0] = el.subarray(6 * i, 6 * i + 6), M = m0 + t * Math.sqrt(MARS.gm / a ** 3), nu = M + 2 * e * Math.sin(M) + 1.25 * e * e * Math.sin(2 * M);
  const r = a * (1 - e * e) / (1 + e * Math.cos(nu)), f = peri + nu, c = Math.cos(f), s = Math.sin(f), cn = Math.cos(node), sn = Math.sin(node);
  return [r * (c * cn - s * Math.cos(inc) * sn), r * (c * sn + s * Math.cos(inc) * cn), r * s * Math.sin(inc)];
}
