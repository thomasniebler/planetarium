// How a city world is divided up. Its whole globe is dealt out among boroughs about 2.6 km across: every place belongs to
// the nearest of many points strewn over the sphere, so there is no seam anywhere, and everybody finds the same city from
// wherever they come. Each borough is a plateau with a height, hills, a street direction and a plaza of its own. Between
// them run canals, deep down at sea level, with a quay on either side. Where two neighbours are of similar height, a
// boulevard leads from plaza to plaza, over a bridge. All of it is invented.
// No three.js in here: field.js asks for heights, in a worker as well.
import { FACES, faceOf, onFace } from './frame.js';
import { hash, noise, smooth } from './noise.js';

export const SIZE = 2600;           // m, about how far apart the plazas are
export const QUAY = 24, WALL = 16;  // m: how wide the quay is, and how deep the houses are that make up the canal's wall
export const FLAT = 240;            // m round a plaza that are level
export const DECK = 13;             // m: half the width of boulevards and bridges
export const KERB = 3;              // m: height of the quay above the water
const MEAN = 150, BED = -12;
const LOWEST = 80, STEP = 30, STEPS = 5, CLIMB = 62;    // m: heights of the plateaus, and what a bridge can make up for
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function createBoroughs(seed, R) {
  const s = Math.abs(Math.round(seed)) % 100000, n = Math.max(2, Math.round(Math.PI / 2 * R / SIZE)), size = Math.PI / 2 / n;      // squares along a face; radians
  const made = new Map(), round = new Map(), st = [0, 0];
  const onGlobe = (f, a, b) => { const F = FACES[f], x = Math.tan(a), y = Math.tan(b); return unit(F.c.map((c, k) => c + x * F.e[k] + y * F.n[k])); };
  function borough(f, i, j) {
    const id = (f * n + i) * n + j; let b = made.get(id); if (b) return b;
    const h = (k) => hash(i, j, s + f * 1009 + 7 * k), u = onGlobe(f, (i + 0.3 + 0.4 * h(1)) * size - Math.PI / 4, (j + 0.3 + 0.4 * h(2)) * size - Math.PI / 4);
    // its own x and z: any level direction, turned
    const e = unit(cross(Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u)), q = cross(e, u), a = h(3) * Math.PI * 2;
    b = { id, u, seed: Math.floor(h(4) * 90000), level: LOWEST + STEP * Math.floor(h(5) * STEPS), wide: h(6), kind: h(7),
      ax: e.map((v, k) => v * Math.cos(a) + q[k] * Math.sin(a)), az: q.map((v, k) => v * Math.cos(a) - e[k] * Math.sin(a)), at: [f, i, j], links: null };
    made.set(id, b); return b;
  }
  // the boroughs that matter anywhere in the square a place lies in
  function about(u) {
    const f = faceOf(u); onFace(f, u, st);
    const i = Math.min(n - 1, Math.max(0, Math.floor((Math.atan(st[0]) + Math.PI / 4) / size))), j = Math.min(n - 1, Math.max(0, Math.floor((Math.atan(st[1]) + Math.PI / 4) / size))), key = (f * n + i) * n + j;
    let l = round.get(key); if (l) return l;
    if (round.size > 4000) { round.clear(); made.clear(); }
    const all = new Set();
    for (let a = -2; a <= 2; a += 0.5) for (let b = -2; b <= 2; b += 0.5) {
      const v = onGlobe(f, (i + 0.5 + a) * size - Math.PI / 4, (j + 0.5 + b) * size - Math.PI / 4), g = faceOf(v); onFace(g, v, st);
      const p = Math.min(n - 1, Math.max(0, Math.floor((Math.atan(st[0]) + Math.PI / 4) / size))), q = Math.min(n - 1, Math.max(0, Math.floor((Math.atan(st[1]) + Math.PI / 4) / size)));
      all.add(borough(g, p, q));
    }
    round.set(key, l = [...all]); return l;
  }
  const far2 = (u, b) => ((u[0] - b.u[0]) ** 2 + (u[1] - b.u[1]) ** 2 + (u[2] - b.u[2]) ** 2) * R * R;
  const half = (a, b) => 85 + 35 * (a.wide + b.wide);       // half the canal between two of them, m
  // whose a place is: the borough, and how far it is from the foot of the wall (m, negative on the quay and in the water)
  const at = { b: null, edge: 0 }, D = new Float64Array(200);
  function where(u, out = at) {
    const l = about(u); let best = 0; for (let k = 0; k < l.length; k++) if ((D[k] = far2(u, l[k])) < D[best]) best = k;
    const A = l[best]; let edge = 1e9;
    for (let k = 0; k < l.length; k++) if (k !== best && D[k] - D[best] < 4 * SIZE * SIZE * 2) edge = Math.min(edge, (D[k] - D[best]) / (2 * Math.sqrt(far2(A.u, l[k]))) - half(A, l[k]));
    out.b = A; out.edge = edge; return out;
  }
  // height of a borough's ground up on the plateau, level again along its rim; x, z: metres from the plaza
  function top(b, x, z, cell, edge) {
    const r = Math.hypot(x, z), k = smooth(FLAT, 460, r) * smooth(300, 90, cell) * smooth(24, 200, edge); if (k <= 0) return b.level;
    return b.level + k * (34 * noise(x / 380, z / 380, b.seed) + (cell < 120 ? 8 * noise(x / 150, z / 150, b.seed + 5) : 0));
  }
  const inside = (b, u) => [R * dot(u, b.ax), R * dot(u, b.az)];
  function height(u, cell) {
    if (cell >= 500) return MEAN;
    const w = where(u), p = inside(w.b, u), e = w.edge, c = cell;
    // (the step is hidden behind the row of houses in city.js. In a coarse grid it leans back further, or it would come and go between the points)
    const low = BED + (KERB - BED) * smooth(-QUAY - 3 - c, -QUAY + c, e), up = smooth(11, WALL + 1 + 2 * c, e);
    const h = low + (top(w.b, p[0], p[1], cell, e) - low) * up; return cell > 150 ? h + (MEAN - h) * smooth(150, 500, cell) : h;
  }
  // the neighbours a borough has a bridge to: { b, dir: [x, z] towards it, along its own axes, len: m from plaza to plaza,
  // half: half the canal's width }
  function links(A) {
    if (A.links) return A.links; const out = [];
    for (const B of about(A.u)) {
      if (B === A || Math.abs(A.level - B.level) > CLIMB || !about(B.u).includes(A)) continue;
      const len = Math.sqrt(far2(A.u, B)); if (len > 2.2 * SIZE) continue;
      const m = unit(A.u.map((v, k) => v + B.u[k])), d = far2(m, A), hw = half(A, B);
      // nobody else near the middle of the way
      if (about(m).some((C) => C !== A && C !== B && [A, B].some((X) => (far2(m, C) - d) / (2 * Math.sqrt(far2(X.u, C))) < half(X, C) + 40))) continue;
      const p = inside(A, B.u), l = Math.hypot(...p); out.push({ b: B, dir: [p[0] / l, p[1] / l], len, half: hw });
    }
    out.sort((a, b) => a.len - b.len); return (A.links = out.slice(0, 8));
  }
  // a borough's edge as a polygon [x, z] along its own axes, anticlockwise seen from above. inset: metres from the middle of
  // the canals; without it: along the top of the walls
  function outline(A, inset = null) {
    let p = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map((q) => q.map((v) => v * 1.5 * SIZE));
    for (const B of about(A.u)) {
      if (B === A) continue; const c = inside(A, B.u), l = Math.hypot(...c), nx = c[0] / l, nz = c[1] / l, d = l / 2 - (inset ?? half(A, B)), out = [];
      p.forEach((q, i) => {
        const r = p[(i + 1) % p.length], a = q[0] * nx + q[1] * nz - d, e = r[0] * nx + r[1] * nz - d; if (a <= 0) out.push(q);
        if (a * e < 0) { const t = a / (a - e); out.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]); }
      }); p = out;
    }
    return p;
  }
  return {
    outline, R, where, height, links, inside, half,
    // a place in a borough: metres from its plaza along its own axes
    spot: (b, x, z) => unit(b.u.map((v, k) => v + (x * b.ax[k] + z * b.az[k]) / R)),
    // all boroughs with their plaza within reach (m) of a place, nearest first
    near(u, reach) {
      const out = new Map(), k = Math.ceil(reach / SIZE / 1.5), e = unit(cross(Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u)), q = cross(e, u);
      for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) for (const B of about(unit(u.map((v, m) => v + (a * e[m] + b * q[m]) * reach / k / R)))) if (!out.has(B.id)) { const d = Math.sqrt(far2(u, B)); if (d < reach) out.set(B.id, [d, B]); }
      return [...out.values()].sort((a, b) => a[0] - b[0]).map((o) => o[1]);
    },
  };
}
