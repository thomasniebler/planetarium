// Going round a planet on foot. Everything near by is described in a frame (frame.js) whose y is straight up at one
// place; go far enough from there and the ground tilts. So every few kilometres the frame is changed for one that hangs
// on the place where one is, and everything near by is carried over into it: a turn by a fraction of a degree about the
// planet's centre, nothing that is on the ground moves. x and z count on from the old frame to the new one, so that
// the patterns painted on the ground (they go by x and z) stay where they are. No three.js in here.
import { createFrame, FACES, onFace } from './frame.js';
import { hash } from './noise.js';

const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// how far one goes in a frame, m: as far as up stays up (on Phobos not far)
export const frameStep = (R) => Math.max(40, Math.min(2500, 0.004 * R));
// graphics cards count in 24 bits: past FAR metres x and z start again (a multiple of the 52 m between the streets of a city world)
const FAR = 32000, BACK = 64012;

export const placeUnder = (frame, x, z) => unit(frame.place(x, frame.sag(x, z), z));

// the next frame: at the place under (x, z), its axes turned as little as possible
export function nextFrame(globe, frame, x, z) {
  const c = (v) => (Math.abs(v) > FAR ? v - BACK * Math.round(v / BACK) : v);
  return createFrame(globe, placeUnder(frame, x, z), frame.X, [c(x), c(z)]);
}
// from one frame into another, as a matrix (rows of 4)
export function carry(from, to) {
  const o = to.toFrame(from.fromFrame([0, 0, 0])), rows = [to.X, to.Y, to.Z].map((a) => [from.X, from.Y, from.Z].map((b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return rows.map((r, k) => [...r, o[k]]);
}
// from place to place over the ground: metres, and the direction to set out in, as x and z of the frame
export function way(frame, u, v, R = frame.R) {
  const d = Math.min(1, Math.max(-1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])), ang = Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < 1e-3 ? Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) : Math.acos(d);
  const e = 1e-6, a = frame.at(u), b = frame.at(unit(u.map((x, k) => x + e * (v[k] - d * u[k])))), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
  return { m: ang * R, x: dx / l, z: dz / l };
}

// ---- squares all over the planet -------------------------------------------------------------------------------------
// What stands about is dealt out in squares of `size` metres on the six faces of the cube round the planet (as in
// field.js), so it is the same wherever one comes from. hf: a view of the ground (terrain.js), whose frame may change.
export function createCells(hf, size) {
  const R = hf.R, edge = Math.PI / 4 * R, st = [0, 0], u = [0, 0, 0], p = [0, 0, 0];
  const put = (f, X, Y) => {
    const F = FACES[f], a = Math.tan(X / R), b = Math.tan(Y / R), l = Math.hypot(1, a, b);
    for (let k = 0; k < 3; k++) u[k] = (F.c[k] + a * F.e[k] + b * F.n[k]) / l;
    return hf.frame.at(u, p);
  };
  return {
    size,
    // the squares whose middle is within reach of (x, z), nearest first
    near(x, z, reach) {
      const here = placeUnder(hf.frame, x, z), out = [], n = Math.ceil(reach / size / 0.62) + 1, last = Math.ceil(edge / size);
      for (let f = 0; f < 6; f++) {
        const c = FACES[f].c; if (here[0] * c[0] + here[1] * c[1] + here[2] * c[2] < 0.35) continue;
        onFace(f, here, st); const ci = Math.floor(Math.atan(st[0]) * R / size), cj = Math.floor(Math.atan(st[1]) * R / size);
        for (let i = Math.max(-last, ci - n); i <= Math.min(last - 1, ci + n); i++) for (let j = Math.max(-last, cj - n); j <= Math.min(last - 1, cj + n); j++) {
          const q = put(f, (i + 0.5) * size, (j + 0.5) * size), d = Math.hypot(q[0] - x, q[2] - z);
          if (d < reach) out.push({ id: `${f}/${i}/${j}`, f, i, j, x: q[0], z: q[2], d });
        }
      }
      return out.sort((a, b) => a.d - b.d);
    },
    // a spot in a square (a, b: 0..1): [x, z, east and south on the face], or null past the face's edge
    spot(c, a, b) {
      const X = (c.i + a) * size, Y = (c.j + b) * size; if (Math.abs(X) > edge || Math.abs(Y) > edge) return null;
      const q = put(c.f, X, Y); return [q[0], q[2], X, -Y];
    },
    // is (x, z) in this square
    holds(c, x, z) { onFace(c.f, placeUnder(hf.frame, x, z), st); return Math.floor(Math.atan(st[0]) * R / size) === c.i && Math.floor(Math.atan(st[1]) * R / size) === c.j; },
    // the squares get smaller towards a face's corners: the share of size x size that one has
    share(c) { const a = Math.tan((c.i + 0.5) * size / R) ** 2, b = Math.tan((c.j + 0.5) * size / R) ** 2; return (1 + a) * (1 + b) / (1 + a + b) ** 1.5; },
    dice: (c, k) => hash(c.i, c.j, (hf.field.p.seed | 0) % 100000 + c.f * 1009 + k * 7),
  };
}
