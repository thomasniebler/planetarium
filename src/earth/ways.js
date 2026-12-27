// The streets, tracks and the river of a real place, as a network: who may go where, how wide it is, and what lies under
// (x, z). Made by tools/earth/build-ways.py from Overture Maps / OpenStreetMap. No three.js in here.
import { inflate, loadGrades } from './data.js';

export const CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian', 'footway', 'cycleway', 'path', 'steps', 'track', 'rail', 'tram'];
export const BRIDGE = 1, TUNNEL = 2, ONE_WAY = 4, STONES = 8, LOOSE = 16, LINK = 32;      // LINK: a slip road
export const GRADE_STEP = 6;
export const forCars = (e) => e.cls < 8, forFeet = (e) => e.cls >= 4 && e.cls < 15, forTrains = (e) => e.cls === 15, forTrams = (e) => e.cls === 16;

const loaded = new Map();
// wide: is there more of it, for the country around
export function loadWays(dir, wide = false) {
  if (!loaded.has(dir)) loaded.set(dir, (async () => {
    const file = async (f) => { const r = await fetch(`${import.meta.env?.BASE_URL ?? '/'}earth/${dir}/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return inflate(await r.arrayBuffer()); };
    const [near, more = null, grades] = await Promise.all([file('ways.bin'), wide ? file('wide/ways.bin').catch((e) => { console.warn('Streets of the country around not available:', e); return null; }) : null, loadGrades(dir).catch((e) => { console.warn('Heights of the bridges not available:', e); return null; })]);
    return raise(readWays(near, more), grades);
  })().catch((e) => { loaded.delete(dir); throw e; }));
  return loaded.get(dir);
}

// more: a second file that goes on from the first one (its streets may begin at the first one's junctions)
export function readWays(bytes, more = null) {
  const nodes = [], edges = [], river = [], spots = [];
  for (const b of more ? [bytes, more] : [bytes]) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), [nN, nE, , nR, nS] = [0, 4, 8, 12, 16].map((o) => v.getUint32(o, true)), many = (n, f) => Array.from({ length: n }, f);
    let o = 20; const u32 = () => { const x = v.getUint32(o, true); o += 4; return x; }, i32 = () => { const x = v.getInt32(o, true); o += 4; return x; }, i16 = () => { const x = v.getInt16(o, true); o += 2; return x; }, byte = () => v.getUint8(o++);
    const A = many(nE, u32), B = many(nE, u32), first = many(2 * nE, i32), bends = many(nR, () => ({ x: i32() / 4, z: i32() / 4, room: 0 })), own = many(nS, () => ({ x: i32() / 4, z: i32() / 4, kind: 0 })), count = many(nE, i16);
    const lines = count.map((n, e) => { const p = new Float32Array(2 * n); let x = first[2 * e], z = first[2 * e + 1]; p[0] = x / 4; p[1] = z / 4; for (let i = 1; i < n; i++) { x += i16(); z += i16(); p[2 * i] = x / 4; p[2 * i + 1] = z / 4; } return p; });
    for (const q of bends) q.room = i16() / 4;
    const cls = many(nE, byte), flags = many(nE, byte), width = many(nE, byte), speed = many(nE, byte); for (const s of own) s.kind = byte();
    // which layer (0: the ground) and which number (B 27); older files end here
    const more_ = b.byteLength - o >= 2 * nE, level = more_ ? many(nE, () => byte() - 8) : flags.map((f) => (f & BRIDGE) - (f & TUNNEL) / TUNNEL), ref = more_ ? many(nE, byte) : [], refs = more_ ? JSON.parse(new TextDecoder().decode(b.subarray(o))) : [];
    for (let i = 0; i < nN; i++) nodes.push({ out: [] });
    lines.forEach((p, e) => {
      const at = new Float32Array(p.length / 2); for (let i = 1; i < at.length; i++) at[i] = at[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
      const E = { id: edges.length, cls: cls[e], flags: flags[e], width: width[e] / 10, speed: speed[e] / 3.6, a: A[e], b: B[e], p, at, len: at.at(-1), y: null, level: level[e], ref: refs[ref[e] - 1] ?? null, town: false, h: null };
      edges.push(E); nodes[E.a].out.push(E); if (E.b !== E.a) nodes[E.b].out.push(E);
    });
    river.push(...bends); spots.push(...own);
  }
  return makeWays({ nodes, edges, river, lamps: spots.filter((s) => s.kind === 0), benches: spots.filter((s) => s.kind === 1) });
}

// What tools/earth/build-grades.mjs has worked out: how high the bridges are, m above the sea, and which streets are in a town
export function raise(ways, grades) {
  if (!grades || grades.edges !== ways.edges.length) { if (grades) console.warn('The heights of the bridges belong to other streets'); return ways; }
  let k = 0, o = 0; for (const e of ways.edges) { e.town = !!grades.town[e.id]; if (!(e.flags & BRIDGE)) continue; densify(e, GRADE_STEP); e.h = new Float32Array(e.at.length); for (let i = 0, v = grades.first[k++]; i < e.h.length; i++) e.h[i] = (v += grades.steps[o++]) / 100; }
  return ways;
}

const CELL = 50, key = (i, j) => i * 100003 + j;
export function makeWays({ nodes, edges, river = [], lamps = [], benches = [] }) {
  const grid = new Map();
  for (const e of edges) {
    const seen = new Set();
    for (let i = 0; i + 1 < e.at.length; i++) {
      const L = e.at[i + 1] - e.at[i], n = Math.max(1, Math.ceil(L / 20)), r = e.width / 2 + 3, X = (t) => e.p[2 * i] + (e.p[2 * i + 2] - e.p[2 * i]) * t, Z = (t) => e.p[2 * i + 1] + (e.p[2 * i + 3] - e.p[2 * i + 1]) * t;
      for (let k = 0; k < n; k++) {      // (the box round each piece: round its ends alone, a corner of a cell can stay out in between)
        const x0 = X(k / n), x1 = X((k + 1) / n), z0 = Z(k / n), z1 = Z((k + 1) / n);
        for (let a = Math.floor((Math.min(x0, x1) - r) / CELL); a <= Math.floor((Math.max(x0, x1) + r) / CELL); a++) for (let b = Math.floor((Math.min(z0, z1) - r) / CELL); b <= Math.floor((Math.max(z0, z1) + r) / CELL); b++) { const c = key(a, b); if (!seen.has(c)) { seen.add(c); (grid.get(c) ?? grid.set(c, []).get(c)).push(e); } }
      }
    }
  }
  // the edges that come within r metres of a point (roughly: by cells)
  function near(x, z, r, ok = null) {
    const out = new Set();
    for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const e of grid.get(key(a, b)) ?? []) if (!ok || ok(e)) out.add(e);
    return [...out];
  }
  const cellAt = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  // the way under (x, z), widened by some metres, or null
  function at(x, z, more = 0, ok = null) {
    for (const e of cellAt(x, z)) if (!(e.flags & (TUNNEL | BRIDGE)) && (!ok || ok(e)) && nearest(e, x, z).d < e.width / 2 + more) return e;
    return null;
  }
  // lamps that hang over the middle of a street have a mast here, so they stand at its edge
  for (const l of lamps) { const e = at(l.x, l.z, 0.4, forCars); if (!e) continue; const o = along(e, nearest(e, l.x, l.z).s), k = (l.x - o.x) * -o.dz + (l.z - o.z) * o.dx < 0 ? -1 : 1, w = k * (e.width / 2 + 0.7); l.x = o.x - o.dz * w; l.z = o.z + o.dx * w; }
  return { nodes, edges, river, lamps, benches, near, at, cellAt, sag: null };
}

// the point s metres along an edge → out { x, z, dx, dz }: place and direction
export function along(e, s, out = {}) {
  const n = e.at.length; let i = 0; if (s >= e.len) i = n - 2; else { let hi = n - 1; while (hi - i > 1) { const m = (i + hi) >> 1; if (e.at[m] <= s) i = m; else hi = m; } }
  const L = Math.max(1e-6, e.at[i + 1] - e.at[i]), t = Math.min(1, Math.max(0, (s - e.at[i]) / L)), x = e.p[2 * i], z = e.p[2 * i + 1], X = e.p[2 * i + 2], Z = e.p[2 * i + 3];
  out.x = x + (X - x) * t; out.z = z + (Z - z) * t; out.dx = (X - x) / L; out.dz = (Z - z) / L; if (e.y) out.y = e.y[i] + (e.y[i + 1] - e.y[i]) * t; return out;
}
// how far (x, z) is from an edge, and where along it
export function nearest(e, x, z) {
  let d = Infinity, s = 0;
  for (let i = 0; i + 1 < e.at.length; i++) {
    const ax = e.p[2 * i], az = e.p[2 * i + 1], bx = e.p[2 * i + 2] - ax, bz = e.p[2 * i + 3] - az, l = bx * bx + bz * bz, t = l > 0 ? Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / l)) : 0, q = Math.hypot(ax + bx * t - x, az + bz * t - z);
    if (q < d) { d = q; s = e.at[i] + t * (e.at[i + 1] - e.at[i]); }
  }
  return { d, s };
}

// How far to the right of the middle a car drives, m. A motorway has its hard shoulder on the right, so that the middle of
// the right-hand lane is not far from the middle of the whole; other two-lane carriageways are divided in two.
export const laneOf = (e) => (e.flags & ONE_WAY ? (e.cls < 2 && e.width >= 7 ? lanesOf(e).right : 0) : e.width < 3.6 ? 0 : e.width / 4);
// carriageways of one direction: lines between the lanes, metres right of the middle, the hard shoulder, and the right-hand lane
export function lanesOf(e) {
  const w = e.width, hard = e.cls === 0 && w > 9 ? 2.6 : 0.5, n = w > 14 ? 3 : 2, from = -w / 2 + 0.6, lane = (w / 2 - hard - from) / n;
  return { n, hard, lane, lines: Array.from({ length: n - 1 }, (_, i) => from + lane * (i + 1)), left: from, end: w / 2 - hard, right: w / 2 - hard - lane / 2 };
}

// Heights along an edge: the ground at a point every few metres; a bridge goes from bank to bank instead, high enough over
// the water for a ship, and a tunnel from mouth to mouth. H(x, z): the ground, water: its level, clear: headroom over it
export function heights(ways, e, H, water, clear = 7.5) {
  if (e.y) return e.y;
  if (e.h) return (e.y = e.h.map((h, i) => h + (ways.sag?.(e.p[2 * i], e.p[2 * i + 1]) ?? 0)));        // (sag: how much lower than here the sea lies there, as the globe curves)
  densify(e, e.flags & (BRIDGE | TUNNEL) ? 6 : 12);
  const n = e.at.length, y = new Float32Array(n), g = (i) => H(e.p[2 * i], e.p[2 * i + 1]);
  if (!(e.flags & (BRIDGE | TUNNEL))) { for (let i = 0; i < n; i++) y[i] = Math.max(water + 0.6, g(i)); return (e.y = y); }
  const a = deckAt(ways, e.a, H, water, clear), b = deckAt(ways, e.b, H, water, clear); let lift = 0;
  for (let i = 1; i + 1 < n; i++) if (e.flags & BRIDGE && g(i) < water) { const t = e.at[i] / e.len; lift = Math.max(lift, (water + clear - (a + (b - a) * t)) / Math.max(0.35, 4 * t * (1 - t))); }
  for (let i = 0; i < n; i++) { const t = e.at[i] / e.len; y[i] = a + (b - a) * t + lift * 4 * t * (1 - t); }
  return (e.y = y);
}
// The heights that have been worked out so far are right for one frame of the ground. In another one (surface.js, reframe)
// they are off by d(x, z); without d they are forgotten.
export function lift(ways, d = null) {
  for (const n of ways.nodes) if (n.y !== undefined) { if (!d) n.y = undefined; else { const e = n.out[0], q = ways.nodes[e.a] === n ? 0 : e.at.length - 1; n.y += d(e.p[2 * q], e.p[2 * q + 1]); } }
  for (const e of ways.edges) if (e.y) { e.rows = null;      // (bridges.js)
    if (!d) e.y = null; else for (let i = 0; i < e.y.length; i++) e.y[i] += d(e.p[2 * i], e.p[2 * i + 1]); }
}
// a junction in the middle of a bridge or tunnel hangs between the ends: by distance along the way
function deckAt(ways, k, H, water, clear) {
  const N = ways.nodes[k]; if (N.y !== undefined) return N.y;
  const span = (e) => e.flags & (BRIDGE | TUNNEL), xz = (i) => { const e = ways.nodes[i].out[0], q = e.a === i ? 0 : e.at.length - 1; return [e.p[2 * q], e.p[2 * q + 1]]; };
  const firm = (i) => ways.nodes[i].out.some((e) => !span(e)) || ways.nodes[i].out.length < 2, ground = (i) => H(...xz(i));
  if (firm(k)) return (N.y = Math.max(water + 0.6, ground(k)));
  const dist = new Map([[k, 0]]), queue = [k]; let sum = 0, w = 0;
  for (let i = 0; i < queue.length && queue.length < 300; i++) { const c = queue[i]; for (const e of ways.nodes[c].out) { if (!span(e)) continue; const o = e.a === c ? e.b : e.a, d = dist.get(c) + e.len; if (dist.has(o)) continue; dist.set(o, d); if (firm(o)) { const q = 1 / Math.max(1, d); sum += q * Math.max(water + 0.6, ground(o)); w += q; } else queue.push(o); } }
  const y = w ? sum / w : ground(k); return (N.y = N.out.some((e) => e.flags & BRIDGE) && ground(k) < water ? Math.max(y, water + clear) : y);
}
export function densify(e, step) {
  const p = [], at = [];
  for (let i = 0; i + 1 < e.at.length; i++) { const L = e.at[i + 1] - e.at[i], n = Math.max(1, Math.ceil(L / step)); for (let k = 0; k < n; k++) { const t = k / n; p.push(e.p[2 * i] + (e.p[2 * i + 2] - e.p[2 * i]) * t, e.p[2 * i + 1] + (e.p[2 * i + 3] - e.p[2 * i + 1]) * t); at.push(e.at[i] + L * t); } }
  p.push(e.p.at(-2), e.p.at(-1)); at.push(e.len); e.p = new Float32Array(p); e.at = new Float32Array(at);
}
