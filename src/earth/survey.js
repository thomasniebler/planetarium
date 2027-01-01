// The houses round Würzburg as surveyed: outlines, walls and roofs from Bavaria's official 3D buildings (LoD2), which know where
// the eaves and the ridge are and how the roof slopes, but no windows, doors, dormers, chimneys or colours: those are invented.
// tools/earth/build-houses.py makes the files. Here they become walls and roofs to look at, and outlines to run into.
import * as THREE from 'three';
import { growing } from '../common/growing.js';

export const USE = { other: 0, home: 1, trade: 2, garage: 3, public: 4, church: 5, canopy: 6, stone: 7, palace: 8 };
const ROOF = 0, HOLE = 1, WALL = 2;

// one square of the map → { n, x, z: metres from the place's middle, … }; `first` and `ring0`: where a house's corners and rings begin
export function readShapes(bytes, midX = 0, midZ = 0) {
  const head = new Uint32Array(bytes.slice(0, 16).buffer), [n, corners, rings, refs] = head; let at = 16;
  const col = (T, len) => { const a = new T(bytes.slice(at, at += len * T.BYTES_PER_ELEMENT).buffer); return a; };
  const hx = col(Int16Array, n), hz = col(Int16Array, n), nc = col(Uint16Array, n), nr = col(Uint16Array, n), s = { n, X: col(Int16Array, corners), Z: col(Int16Array, corners), Y: col(Uint16Array, corners), len: col(Uint16Array, rings), ref: col(Uint16Array, refs), use: col(Uint8Array, n), roof: col(Uint8Array, n), what: col(Uint8Array, rings), cover: col(Uint8Array, rings) };
  s.x = Float32Array.from(hx, (v) => midX + v / 20); s.z = Float32Array.from(hz, (v) => midZ + v / 20);
  const sum = (a) => { const o = new Uint32Array(a.length + 1); for (let i = 0; i < a.length; i++) o[i + 1] = o[i] + a[i]; return o; };
  s.first = sum(nc); s.ring0 = sum(nr); s.ref0 = sum(s.len); return s;
}
// the corners of house i as [x, y, z] in metres from its middle and its ground, and its rings: { what, cover (m), at: [corner, …] }
export function houseOf(s, i) {
  const p = [], rings = [];
  for (let k = s.first[i]; k < s.first[i + 1]; k++) p.push([s.X[k] / 50, s.Y[k] / 50, s.Z[k] / 50]);
  for (let r = s.ring0[i]; r < s.ring0[i + 1]; r++) rings.push({ what: s.what[r], cover: s.cover[r] === 255 ? Infinity : s.cover[r] / 4, at: Array.from(s.ref.subarray(s.ref0[r], s.ref0[r + 1])) });
  return { p, rings };
}
// the direction a ring of corners faces, and how large it is
export function facing(p, at) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < at.length; i++) { const a = p[at[i]], b = p[at[(i + 1) % at.length]]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  const l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l, area: l / 2 };
}
// The outline on the ground: [x0, z0, x1, z1, …] one edge after the other, metres from the house's middle
export function outline({ p, rings }) {
  const out = [];
  for (const r of rings) if (r.what === WALL) for (let i = 0; i < r.at.length; i++) { const a = p[r.at[i]], b = p[r.at[(i + 1) % r.at.length]]; if (a[1] < 0.05 && b[1] < 0.05) out.push(a[0], a[2], b[0], b[2]); }
  return out;
}

// A wall unrolled: across from its left end as seen from outside, how high it begins (base), where its eaves are (tall) and what
// stands on them: the gable's tip at `peak`, `rise` above the eaves (0: nothing that a window would fit into)
export function unroll(p, at, n) {
  const l = Math.hypot(n.x, n.z) || 1, tx = n.z / l, tz = -n.x / l, s = at.map((k) => p[k][0] * tx + p[k][2] * tz), lo = Math.min(...s), len = Math.max(...s) - lo, base = Math.min(...at.map((k) => p[k][1]));
  const tops = new Map(); at.forEach((k, i) => { const a = Math.round((s[i] - lo) * 20) / 20; tops.set(a, Math.max(tops.get(a) ?? -Infinity, p[k][1])); });
  const line = [...tops].sort((a, b) => a[0] - b[0]), tall = Math.min(...line.map((q) => q[1])), top = line.reduce((a, b) => (b[1] > a[1] ? b : a)), peak = top[0], rise = top[1] - tall;
  const tent = (a) => rise * (a <= peak ? (peak > 0.01 ? a / peak : 1) : (len - a) / Math.max(0.01, len - peak)), fits = rise > 0.3 && line.every(([a, y]) => y - tall > tent(a) - 0.25);
  return { across: s.map((v) => v - lo), len, base, tall, peak, rise: fits ? rise : 0 };
}

// A roof's outline, moved outwards by out[i] metres (in plan) along the edge from corner i to the next one, still in the roof's plane
export function widen(ring, out, n) {
  const m = ring.length; let turn = 0; for (let i = 0; i < m; i++) { const a = ring[i], b = ring[(i + 1) % m]; turn += a[0] * b[2] - b[0] * a[2]; }
  const side = Math.sign(turn) || 1, edge = ring.map((a, i) => { const b = ring[(i + 1) % m], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l, side * dz / l, -side * dx / l]; });
  return ring.map((q, i) => {
    const e = edge[(i + m - 1) % m], f = edge[i], a = out[(i + m - 1) % m], b = out[i]; if (!a && !b) return q;
    // where the two moved edges meet: q + d with d·normal(e) = a and d·normal(f) = b
    const det = e[2] * f[3] - e[3] * f[2]; let dx, dz;
    if (Math.abs(det) < 0.08) { const d = Math.max(a, b); dx = f[2] * d; dz = f[3] * d; } else { dx = (a * f[3] - b * e[3]) / det; dz = (b * e[2] - a * f[2]) / det; }
    const l = Math.hypot(dx, dz), most = 2.5 * Math.max(a, b); if (l > most) { dx *= most / l; dz *= most / l; }
    return [q[0] + dx, q[1] - (n.x * dx + n.z * dz) / n.y, q[2] + dz];
  });
}

const V2 = (x, y) => new THREE.Vector2(x, y);
// What the shaders of facade.js want to know, corner by corner, for many houses in one mesh
export class Shell {
  constructor() { const f = () => growing(Float32Array), n = () => growing(Int8Array), i = () => growing(Uint32Array); this.wall = { at: f(), n: n(), a: f(), b: f(), c: f(), i: i() }; this.roof = { at: f(), n: n(), a: f(), i: i() }; }
  // o: { x, y, z: where the house's middle and ground are, id, sort, low: how deep its walls reach down }; h: from houseOf; H: height of the ground
  add(o, h, H, bare = false) {
    const { p, rings } = h, W = this.wall, R = this.roof, key = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a), eaves = new Map(), shared = new Map();
    let door = 0; const walls = [];
    for (const r of rings) {
      if (r.what === WALL) {
        const n = facing(p, r.at), u = unroll(p, r.at, n); walls.push({ r, n, u }); if (u.base < 0.05 && r.cover < 2.5) door = Math.max(door, u.len);
        r.at.forEach((a, i) => { const b = r.at[(i + 1) % r.at.length], y = Math.min(p[a][1], p[b][1]); if (y > u.base + 0.3) eaves.set(key(a, b), r.cover); });
      } else r.at.forEach((a, i) => { const k = key(a, r.at[(i + 1) % r.at.length]); shared.set(k, (shared.get(k) ?? 0) + 1); });
    }
    if (!bare) for (const { r, n, u } of walls) {
      if (u.len < 0.05 || Math.abs(n.y) > 0.3) continue;
      const ends = [u.across.indexOf(Math.min(...u.across)), u.across.indexOf(Math.max(...u.across))].map((k) => p[r.at[k]]), raised = u.base > 0.05;
      const floor = raised ? o.y + u.base : Math.min(o.y + u.tall - 2, (H(o.x + ends[0][0], o.z + ends[0][2]) + H(o.x + ends[1][0], o.z + ends[1][2])) / 2), k0 = W.at.length / 3, tall = o.y + u.tall - floor;
      const code = o.sort + (u.len >= 0.6 * door ? 0 : 10) + (raised ? 20 : 0), cover = Math.min(999, r.cover === Infinity ? 999 : r.cover ? o.y + r.cover - floor : 0);
      r.at.forEach((k, i) => {
        const q = p[k], y = q[1] < 0.05 && !raised ? o.low : o.y + q[1];
        W.at.push(o.x + q[0], y, o.z + q[2]); W.n.push(n.x * 127, n.y * 127, n.z * 127, 0); W.a.push(u.across[i], y - floor); W.b.push(o.id, code, tall, u.len); W.c.push(u.peak, u.rise, cover);
      });
      if (r.at.length === 4) W.i.push(k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3);
      else for (const t of THREE.ShapeUtils.triangulateShape(r.at.map((k, i) => V2(u.across[i], p[k][1])), [])) turned(W.i, k0, t, (k) => [u.across[k], p[r.at[k]][1]], 1);
    }
    for (let k = 0; k < rings.length; k++) {
      const r = rings[k]; if (r.what !== ROOF) continue; const n = facing(p, r.at); if (n.y < 0.05) continue;
      const flat = n.y > 0.985, holes = []; while (rings[k + 1]?.what === HOLE) holes.push(rings[++k].at.map((j) => p[j]));
      const old = o.sort === 1, out = r.at.map((a, i) => {      // eaves stick out, the roof's edge at a gable less so, and nothing where the house next door begins or a wall goes on upwards
        const b = r.at[(i + 1) % r.at.length], e = key(a, b), c = eaves.get(e); if (!(shared.get(e) < 2) || c === undefined || c > p[a][1] - 0.4) return 0;
        return flat ? 0.08 : (Math.abs(p[a][1] - p[b][1]) < 0.15 * Math.hypot(p[a][0] - p[b][0], p[a][2] - p[b][2]) ? (o.sort === 0 ? 0.25 : 0.45) : old ? 0.12 : 0.22) * Math.min(1, 1.3 * n.y);
      });
      const ring = widen(r.at.map((j) => p[j]), out, n), all = [ring, ...holes].flat(), l = Math.hypot(n.x, n.z), tx = l > 1e-3 ? n.z / l : 1, tz = l > 1e-3 ? -n.x / l : 0, top = Math.max(...ring.map((q) => q[1])), k0 = R.at.length / 3;
      const put = (q, kind, fall) => { R.at.push(o.x + q[0], o.y + q[1] + 0.02, o.z + q[2]); R.a.push(flat ? q[0] : q[0] * tx + q[2] * tz, flat ? q[2] : (q[1] - top) / Math.max(0.1, l), kind + o.id * 0.999, fall); };
      for (const q of all) { put(q, flat ? 1 : n.y > 0.965 ? 3 : 0, flat ? 9 : (top - q[1]) / Math.max(0.1, l)); R.n.push(n.x * 127, n.y * 127, n.z * 127, 0); }
      for (const t of THREE.ShapeUtils.triangulateShape(ring.map((q) => V2(q[0], q[2])), holes.map((g) => g.map((q) => V2(q[0], q[2]))))) turned(R.i, k0, t, (j) => [all[j][0], all[j][2]], -1);
      // the edge of it: gutter, bargeboard, or the metal on top of a flat roof's wall
      const deep = flat ? 0.22 : 0.16;
      ring.forEach((a, i) => {
        if (!out[i]) return; const b = ring[(i + 1) % ring.length], j = R.at.length / 3, dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1;
        for (const [q, y] of [[a, 0], [b, 0], [b, -deep], [a, -deep]]) { put([q[0], q[1] + y, q[2]], 2, y); R.n.push(-dz / d * 127, 0, dx / d * 127, 0); }
        R.i.push(j, j + 2, j + 1, j, j + 3, j + 2);
      });
    }
  }
  // → [walls, roofs] as geometry, null where there is none
  build() {
    const make = ({ at, n, a, b, c, i }, names) => {
      if (!i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n.done(), 4, true));
      for (const [name, v, size] of names) g.setAttribute(name, new THREE.BufferAttribute(v.done(), size)); g.setIndex(new THREE.BufferAttribute(at.length / 3 > 65535 ? i.done() : Uint16Array.from(i.done()), 1)); g.computeBoundingSphere(); return g;
    };
    return [make(this.wall, [['aAt', this.wall.a, 2], ['aWall', this.wall.b, 4], ['aGable', this.wall.c, 3]]), make(this.roof, [['aRoof', this.roof.a, 4]])];
  }
}
// a triangle [a, b, c] of corners at(k) → into the index, turned so that its front is where the ring's is (way: 1 or -1)
function turned(to, k0, [a, b, c], at, way) {
  const p = at(a), q = at(b), r = at(c), area = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
  if (area * way > 0) to.push(k0 + a, k0 + b, k0 + c); else to.push(k0 + a, k0 + c, k0 + b);
}

// Dormer windows and chimneys on the roofs as they are. o: as in Shell.add; r(k): a number of the house's own between 0 and 1
export function furniture(o, { p, rings }, r, { stacks, dormers }) {
  const faces = []; let ridge = 0;
  for (const q of rings) if (q.what === ROOF) { const n = facing(p, q.at); if (n.y > 0.45 && n.y < 0.93 && n.area > 12) { faces.push({ q, n }); ridge = Math.max(ridge, ...q.at.map((k) => p[k][1])); } }
  faces.sort((a, b) => b.n.area - a.n.area); let first = true;
  for (const { q, n } of faces.slice(0, 6)) {
    const l = Math.hypot(n.x, n.z), dx = n.x / l, dz = n.z / l, c = dz, s = -dx, steep = l / n.y, ring = q.at.map((k) => [p[k][0] * c + p[k][2] * s, p[k][0] * dx + p[k][2] * dz, p[k][1]]);      // along the eaves, outwards, up
    const top = Math.max(...ring.map((v) => v[2])), low = Math.min(...ring.map((v) => v[2])), out = Math.max(...ring.map((v) => v[1])), u0 = Math.min(...ring.map((v) => v[0])), u1 = Math.max(...ring.map((v) => v[0])), yAt = (v) => low + (out - v) * steep;
    const inside = (u, v) => { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a[1] > v !== b[1] > v && u < (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
    const base = { ...o, c, s, rise: top - low };
    if (first && r(1) < 0.8) { const v = out - (top - low) / steep + 0.55; for (let k = 0; k < (u1 - u0 > 16 ? 2 : 1); k++) { const u = u0 + (u1 - u0) * (0.15 + 0.7 * r(2 + k)); if (inside(u, v)) { first = false; stacks.push({ ...base, u, v, a: 0.45 + 0.25 * r(6), from: o.y + yAt(v) - 0.6, to: o.y + ridge + 0.75 }); } } }
    const front = 0.9, high = 1.35, room = top - low - front - high - 0.5; if (room < 0 || steep < 0.65 || r(7) > (o.sort === 1 ? 0.6 : 0.3)) continue;
    const wide = 1.25 + 0.4 * r(10), deep = (high + 0.5) / steep, v = out - front / steep, n_ = Math.min(8, Math.floor((u1 - u0 - 1.6) / (o.sort === 1 ? 3.4 : 4.6)));
    for (let k = 0; k < Math.max(1, n_); k++) { const u = u0 + 0.8 + (u1 - u0 - 1.6) * (k + 0.5) / Math.max(1, n_), w = wide / 2 + 0.4; if ([[u - w, v], [u + w, v], [u - w, v - deep], [u + w, v - deep]].every((q) => inside(...q))) dormers.push({ ...base, u, e: 1, front, high, deep, out: v, wide, eaves: o.y + low }); }
  }
}
