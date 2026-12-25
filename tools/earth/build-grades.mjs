// How high the streets and bridges of a place lie: node build-grades.mjs PLACE(folder in public/earth, after build-ways.py)
// Heights every 25 m know no embankments and no cuttings, so in them a road and the bridge over it lie at the same height.
// Here every crossing gets its headroom: the upper way is raised and the lower one sunk, the smaller one more than the
// larger, and both come back to the ground with slopes one can walk and drive. How high a real bridge is nobody asked: these
// heights are estimates, only course, length and which way passes over which come from the map.
// Writes grades.bin (read by readGrades in src/earth/data.js): the heights of all bridges, and the ways whose ground is levelled.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { CAP, makePlace, placeAt, unpack } from '../../src/earth/data.js';
import { BRIDGE, TUNNEL, GRADE_STEP, densify, readWays } from '../../src/earth/ways.js';

const DIR = process.argv[2], raw = (f) => new Uint8Array(zlib.inflateSync(fs.readFileSync(`${DIR}/${f}`))), info = JSON.parse(fs.readFileSync(`${DIR}/place.json`)), w = info.wide;
const layer = (f, n, k = 1) => unpack(raw(f), n, k), place = makePlace({ ...info }, { near: layer('height-near.bin', info.near.n)[0], far: layer('height-far.bin', info.far.n)[0], cover: layer('cover.bin', info.coverN)[0], buildings: raw('buildings.bin'),
  wide: { height: layer('wide/height.bin', w.nx)[0], cover: layer('wide/cover.bin', w.nx * w.cellM / w.coverM)[0], routes: layer('wide/routes.bin', w.routes.n, 2) } });
const at = placeAt(place, 0, 0), ways = readWays(raw('ways.bin'), raw('wide/ways.bin')), { edges, nodes, river } = ways, WATER = place.water;

//               motorway trunk primary secondary tertiary uncl. resid. living service pedest. foot cycle path steps track rail tram
const STIFF = [8, 5, 3.5, 2.5, 2, 1.5, 1.5, 1.2, 1, 1, 0.7, 0.7, 0.6, 0.6, 0.7, 14, 3];               // who gives way less
const GRADE = [0.035, 0.05, 0.06, 0.065, 0.075, 0.08, 0.09, 0.09, 0.1, 0.08, 0.12, 0.08, 0.15, 0.6, 0.12, 0.02, 0.05];
const ROOM = [4.7, 4.7, 4.6, 4.6, 4.5, 4.5, 4.4, 4.2, 4, 3, 2.6, 2.7, 2.5, 2.3, 4, 5.9, 5];             // headroom, m
const EVEN = [200, 150, 60, 40, 12, 6, 4, 4, 3, 3, 2, 3, 2, 1, 3, 60, 10];                                // how often its ground is evened out
const deckOf = (e) => (e.cls < 9 || e.cls > 14 ? 1.1 : 0.7);

// ---- points along everything; the ends of edges are shared ----
for (const e of edges) densify(e, GRADE_STEP);
let N = nodes.length; const first = new Int32Array(edges.length); edges.forEach((e, k) => { first[k] = N; N += e.at.length - 2; });
const X = new Float64Array(N), Z = new Float64Array(N), DX = new Float32Array(N), DZ = new Float32Array(N), own = new Int32Array(N).fill(-1), id = (e, i) => (i === 0 ? e.a : i === e.at.length - 1 ? e.b : first[e.id] + i - 1);
const links = Array.from({ length: N }, () => []), rank = (e) => (e.flags & BRIDGE ? 100 : 0) - e.cls;
for (const e of edges) for (let i = 0; i < e.at.length; i++) {
  const p = id(e, i), a = Math.max(0, i - 1), b = Math.min(e.at.length - 1, i + 1), l = Math.hypot(e.p[2 * b] - e.p[2 * a], e.p[2 * b + 1] - e.p[2 * a + 1]) || 1;
  X[p] = e.p[2 * i]; Z[p] = e.p[2 * i + 1]; if (own[p] < 0 || rank(e) > rank(edges[own[p]])) { own[p] = e.id; DX[p] = (e.p[2 * b] - e.p[2 * a]) / l; DZ[p] = (e.p[2 * b + 1] - e.p[2 * a + 1]) / l; }
  if (i) { const q = id(e, i - 1), d = e.at[i] - e.at[i - 1]; links[p].push([q, d, e]); links[q].push([p, d, e]); }
}
const span = new Uint8Array(N), deep = new Uint8Array(N); for (let p = 0; p < N; p++) { const l = links[p]; span[p] = l.length > 0 && l.every(([, , e]) => e.flags & BRIDGE); deep[p] = l.some(([, , e]) => e.flags & TUNNEL); }
const CELL = 12, grid = new Map(), key = (i, j) => i * 100003 + j; const put = (e, i) => { const x = e.p[2 * i], z = e.p[2 * i + 1], k = key(Math.floor(x / CELL), Math.floor(z / CELL)); (grid.get(k) ?? grid.set(k, []).get(k)).push([e, i]); };
for (const e of edges) for (let i = 0; i < e.at.length; i++) put(e, i);
function* around(x, z, r) { for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) yield* grid.get(key(a, b)) ?? []; }
// ways side by side at the same level, such as a road and its footway: they rise together. → [point, room between their edges]
function beside(p, more) {
  const out = [], e = edges[own[p]];
  for (const [f, i] of around(X[p], Z[p], e.width / 2 + more + 8)) {
    if (f === e || f.level !== e.level || !(f.flags & BRIDGE) !== !(e.flags & BRIDGE) || f.flags & TUNNEL) continue; const q = id(f, i); if (q === p || own[q] !== f.id) continue;
    const dx = X[q] - X[p], dz = Z[q] - Z[p]; if (Math.abs(dx * DX[p] + dz * DZ[p]) > GRADE_STEP * 0.6 || Math.abs(DX[p] * DX[q] + DZ[p] * DZ[q]) < 0.9) continue;
    const gap = Math.abs(dx * DZ[p] - dz * DX[p]) - (e.width + f.width) / 2; if (gap < more) out.push([q, Math.max(0, gap)]);
  }
  return out;
}

// ---- the ground along them, evened out; bridges straight from bank to bank ----
const base = new Float64Array(N); for (let p = 0; p < N; p++) base[p] = Math.max(WATER + 1, at.height(X[p], Z[p]));
{ const next = Float64Array.from(base), often = new Uint8Array(N); for (let p = 0; p < N; p++) often[p] = links[p].length ? Math.max(...links[p].map(([, , e]) => EVEN[e.cls])) : 0;
  let some = []; for (let p = 0; p < N; p++) if (!span[p]) some.push(p);
  for (let k = 0; k < 200; k++) { some = some.filter((p) => often[p] > k); for (const p of some) { let s = 0, n = 0; for (const [q] of links[p]) if (!span[q]) { s += base[q]; n++; } if (n > 1) next[p] = 0.4 * base[p] + 0.6 * s / n; } for (const p of some) base[p] = next[p]; } }
{ const list = [], of = new Map(); for (let p = 0; p < N; p++) if (span[p]) { const l = links[p].map(([q, d]) => [q, 1 / Math.max(0.5, d)]); of.set(p, l); list.push([p, l]); }
  const tied = new Set(); for (const [p] of list) for (const [q] of beside(p, 3)) { const k = Math.min(p, q) * 1e7 + Math.max(p, q); if (tied.has(k)) continue; tied.add(k); of.get(p).push([q, 0.5]); of.get(q)?.push([p, 0.5]); }      // (both ways, or it does not settle)
  for (const [p] of list) base[p] = Math.max(base[p], WATER + 6);
  for (let k = 0; k < 4000; k++) { let most = 0; for (const [p, l] of list) { let s = 0, n = 0; for (const [q, m] of l) { s += m * base[q]; n += m; } const d = 1.85 * (s / n - base[p]); base[p] += d; most = Math.max(most, Math.abs(d)); } if (most < 1e-3) { console.log('bridges at rest after', k); break; } } }

// ---- crossings: [upper point, lower point or -1, height the upper one needs over the lower one or over the sea] ----
const pairs = [], meet = (e, f) => {         // do their middles cross (tracks that part side by side do not)
  for (let i = 1; i < e.at.length; i++) for (let j = 1; j < f.at.length; j++) {
    const ax = e.p[2 * i - 2], az = e.p[2 * i - 1], ux = e.p[2 * i] - ax, uz = e.p[2 * i + 1] - az, bx = f.p[2 * j - 2] - ax, bz = f.p[2 * j - 1] - az, vx = f.p[2 * j] - f.p[2 * j - 2], vz = f.p[2 * j + 1] - f.p[2 * j - 1], k = ux * vz - uz * vx;
    if (Math.abs(k) < 1e-9) continue; const s = (bx * vz - bz * vx) / k, t = (bx * uz - bz * ux) / k; if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return true;
  } return false;
};
for (const e of edges) if (e.flags & BRIDGE) {
  const known = new Map(), crosses = (f) => { if (!known.has(f)) known.set(f, meet(e, f)); return known.get(f); };
  for (let i = 0; i < e.at.length; i++) {
    const p = id(e, i), x = X[p], z = Z[p], best = new Map();
    for (const [f, j] of around(x, z, e.width / 2 + 12)) {
      if (f === e || f.level >= e.level || f.flags & TUNNEL || [f.a, f.b].some((n) => n === e.a || n === e.b)) continue; const q = id(f, j), d = Math.hypot(X[q] - x, Z[q] - z), l = links[p].length ? Math.abs(DX[p] * DX[q] + DZ[p] * DZ[q]) : 0;
      if (d > (e.width * Math.sqrt(1 - Math.min(1, l) ** 2) + f.width) / 2 + GRADE_STEP * 0.75 || !crosses(f)) continue; if (!best.has(f) || best.get(f)[1] > d) best.set(f, [q, d]);
    }
    for (const [f, [q]] of best) pairs.push([p, q, ROOM[f.cls] + deckOf(e), e, f]);
    const g = at.height(x, z); if (g < WATER - 0.3) { let mid = 1e9; for (const r of river) if (r.room > 15) mid = Math.min(mid, Math.hypot(r.x - x, r.z - z)); pairs.push([p, -1, WATER + deckOf(e) + (mid < 30 ? 6.4 : 3), e, null]); }
  }
}
console.log(edges.filter((e) => e.flags & BRIDGE).length, 'bridges', pairs.length, 'places where something passes below', N, 'points');

// ---- who has to move by how much, and how that runs out along the ways ----
const spread = (from, bar) => {        // from: Map point → m; every way gives its slope back by and by, but not through a point that has to move the other way (bar)
  const best = new Float64Array(N), heap = []; spread.of = new Int32Array(N); const push = (p, v, o) => { if (v <= best[p] + 1e-4 || bar.has(p)) return; best[p] = v; spread.of[p] = o; let i = heap.push([v, p]) - 1; while (i) { const j = (i - 1) >> 1; if (heap[j][0] >= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  for (const [p, v] of from) push(p, v, p);
  while (heap.length) {
    const [v, p] = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1][0] > heap[j][0]) j++; if (heap[i][0] >= heap[j][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } }
    if (v < best[p] - 1e-9) continue; for (const [q, d, e] of links[p]) if (!(e.flags & TUNNEL)) push(q, v - GRADE[e.cls] * d, spread.of[p]); for (const [q, gap] of beside(p, 5)) push(q, v - 0.4 * gap, spread.of[p]);
  }
  return best;
};
const move = new Float64Array(N), rises = new Set();        // (rises: close to the ramp of another crossing nothing is sunk, the way above takes all of it)
let before = -1, wants = pairs.map(([p, q, room, e, f]) => ({ p, q, room, share: f ? STIFF[f.cls] / (STIFF[f.cls] + STIFF[e.cls]) : 1 })), up, down;
for (let round = 0; round < 14; round++) {
  const lift = new Map(), sink = new Map(), more = (m, p, v) => { if (v > (m.get(p) ?? 0)) m.set(p, v); };
  for (const c of wants) { // (three on top of each other: the one in the middle may have been lifted itself in the round before)
    const risen = c.q < 0 ? 0 : Math.max(0, move[c.q]), lack = c.room - (c.q < 0 ? base[c.p] : base[c.p] - base[c.q]) + risen; if (lack <= 0) continue; let s = c.q < 0 || risen > 0.2 || rises.has(c.q) ? 0 : lack * (1 - c.share); if (s > 0) s = Math.max(0, Math.min(s, base[c.q] - WATER - 0.9)); more(lift, c.p, lack - s); if (s > 0) more(sink, c.q, s); }
  if (!round) { const u = spread(lift, new Map()); for (const q of sink.keys()) if (u[q] > 1 && (Math.hypot(X[spread.of[q]] - X[q], Z[spread.of[q]] - Z[q]) > 25 || !wants.some((c) => c.p === spread.of[q] && c.q >= 0 && Math.hypot(X[c.q] - X[q], Z[c.q] - Z[q]) < 20 && Math.abs(DX[c.q] * DX[q] + DZ[c.q] * DZ[q]) > 0.8))) rises.add(q); }
  up = spread(lift, sink); down = spread(sink, lift); let bad = 0;
  for (let p = 0; p < N; p++) move[p] = up[p] - down[p];
  // rounded off at top and bottom, but not where the headroom is needed
  const hold = new Map(); for (const [p, v] of lift) hold.set(p, [v, Infinity]); for (const [p, v] of sink) hold.set(p, [-Infinity, -v]);
  const near = []; for (let p = 0; p < N; p++) if ((up[p] > 0 || down[p] > 0) && links[p].length > 1) near.push(p); const next = Float64Array.from(move);
  for (let k = 0; k < 12; k++) { for (const p of near) { let s = 0, n = 0; for (const [q, d] of links[p]) { const m = 1 / Math.max(1, d); s += m * move[q]; n += m; } let v = 0.4 * move[p] + 0.6 * s / n; const h = hold.get(p); if (h) v = Math.min(h[1], Math.max(h[0], v)); next[p] = v; } move.set(next); }
  // a way that is lifted here and sunk close by cannot have both: whoever got too little asks for more from the upper one
  for (const c of wants) { const have = base[c.p] + move[c.p] - (c.q < 0 ? 0 : base[c.q] + move[c.q]); c.have = have; if (have < c.room - 0.25) { bad++; c.share = Math.min(1, c.share + 0.2); } }
  console.log(`round ${round}: ${lift.size} lifted, ${sink.size} sunk, ${bad} too low`); if (!bad || (round > 5 && bad === before)) break; before = bad;
}
// where a road is asked to go up and down within a few metres, being able to drive there counts for more than headroom
{ const at_ = (p, q, d, e) => { const most = Math.max(0.3, (e.cls < 9 || e.cls > 14 ? 0.12 : 0.3) * d), k = move[p] - move[q]; if (Math.abs(k) <= most) return false; const m = (k - Math.sign(k) * most) / 2; move[p] -= m; move[q] += m; return true; };
  const steep = edges.filter((e) => !(e.flags & TUNNEL) && e.at.some((_, i) => i && Math.abs(move[id(e, i)] - move[id(e, i - 1)]) > 0.3)), all = new Set(steep); for (const e of steep) for (const n of [e.a, e.b]) for (const f of nodes[n].out) for (const m of [f.a, f.b]) for (const g of nodes[m].out) all.add(g);
  for (let k = 0; k < 400; k++) { let any = false; for (const e of all) for (let i = 1; i < e.at.length; i++) any = at_(id(e, i), id(e, i - 1), e.at[i] - e.at[i - 1], e) || any; if (!any) break; }
  for (const c of wants) c.have = base[c.p] + move[c.p] - (c.q < 0 ? 0 : base[c.q] + move[c.q]); }
if (move.some((v) => Math.abs(v) > 10)) throw new Error('ways that chase each other up or down');
const Y = new Float64Array(N); for (let p = 0; p < N; p++) Y[p] = base[p] + move[p];
const atBridge = (n) => nodes[n].out.some((f) => f.flags & BRIDGE && f.len >= 1.6);        // (there the ground must meet the deck)
// no street steeper than the steepest ones there are
{ const steep = edges.filter((e) => !(e.flags & TUNNEL) && (e.cls < 9 || e.cls > 14)), most_ = (e) => (e.cls === 15 ? 0.06 : e.cls < 2 ? 0.1 : 0.2), hot = new Set(); let busy = steep;
  for (let k = 0; k < 3000 && busy.length; k++) { const on = new Set(); for (const e of busy) for (let i = 1; i < e.at.length; i++) { const p = id(e, i), q = id(e, i - 1), D = Y[p] - Y[q], lim = most_(e) * (e.at[i] - e.at[i - 1]); if (Math.abs(D) > lim + 0.01) { const m = (D - Math.sign(D) * lim) / 2; Y[p] -= m; Y[q] += m; on.add(e); hot.add(e); } } const next = new Set(on); for (const e of on) for (const n of [e.a, e.b]) for (const f of nodes[n].out) if (steep.length && !(f.flags & TUNNEL) && (f.cls < 9 || f.cls > 14)) next.add(f); busy = [...next]; }
  console.log(hot.size, 'streets made less steep,', busy.length, 'left'); }
// decks that run into each other, where a slip road leaves or joins, share one height there; what that changes is spread along the ways
{ const joins = [], touched = new Set();
  for (const e of edges) if (e.flags & BRIDGE) for (let i = 0; i < e.at.length; i++) { const x = e.p[2 * i], z = e.p[2 * i + 1], seen = new Set();
    for (const [f] of around(x, z, e.width / 2 + 14)) { if (f === e || seen.has(f) || f.flags & TUNNEL || !(f.flags & BRIDGE || atBridge(f.a) || atBridge(f.b))) continue; seen.add(f);
      let d = 1e9, k = 0, t = 0; for (let j = 0; j + 1 < f.at.length; j++) { const ax = f.p[2 * j], az = f.p[2 * j + 1], ux = f.p[2 * j + 2] - ax, uz = f.p[2 * j + 3] - az, q = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))), D = Math.hypot(ax + ux * q - x, az + uz * q - z); if (D < d) { d = D; k = j; t = q; } }
      const p = id(e, i), a = id(f, k), b = id(f, k + 1); if (d > (e.width + f.width) / 2 + 1.5 || p === a || p === b || (t === 0 && k === 0 || t === 1 && k + 2 === f.at.length) && d > 1) continue; if (!(f.flags & BRIDGE && f.level === e.level) && Math.abs(Y[p] - Y[a] * (1 - t) - Y[b] * t) > 1.5) continue; joins.push([p, a, b, t]); touched.add(e).add(f); } }
  const all = new Set(touched); for (let k = 0; k < 3; k++) for (const e of [...all]) for (const n of [e.a, e.b]) for (const f of nodes[n].out) if (!(f.flags & TUNNEL)) all.add(f);
  const natural = new Map(); for (const e of all) natural.set(e, e.at.map((_, i) => (i ? Math.max(Math.abs(Y[id(e, i)] - Y[id(e, i - 1)]), GRADE[e.cls] * 1.3 * (e.at[i] - e.at[i - 1])) : 0)));
  let most = 0; for (let k = 0; k < 1500; k++) { most = 0; for (const [p, a, b, t] of joins) { const D = Y[p] - (Y[a] * (1 - t) + Y[b] * t), g = Math.abs(D); if (g < 0.05) continue; most = Math.max(most, g); const w = 1 + (1 - t) ** 2 + t * t, v = 0.8 * D / w; Y[p] -= v; Y[a] += v * (1 - t); Y[b] += v * t; }
    for (const [e, lim] of natural) for (let i = 1; i < e.at.length; i++) { const p = id(e, i), q = id(e, i - 1), D = Y[p] - Y[q]; if (Math.abs(D) > lim[i] + 0.005) { const m = (D - Math.sign(D) * lim[i]) / 2; Y[p] -= m; Y[q] += m; } } if (most < 0.08) break; }
  console.log(joins.length, 'places where decks meet, still', most.toFixed(2), 'm apart'); }

const short = wants.filter((c) => c.have < c.room - 0.25).map((c, i) => `${(c.room - c.have).toFixed(1)} m at ${Math.round(X[c.p])},${Math.round(Z[c.p])} cls ${edges[own[c.p]].cls} over ${c.q < 0 ? 'water' : edges[own[c.q]].cls}`); console.log('still too low:', short.length, short.slice(0, 60).join('\n'));
if (process.argv[3]) globalThis.dbg = { wants, X, Z, base, move, own, links, edges, up, down };
// ---- in a town or out in the country ----
const houses = new Map(); { const add = (b) => { const k = key(Math.floor(b.x / 60), Math.floor(b.z / 60)); houses.set(k, (houses.get(k) ?? 0) + 1); }; const { addHouses } = await import('../../src/earth/data.js');
  place.houses.forEach(add); for (const k of Object.keys(w.tiles)) addHouses(place, k, raw(`wide/${k.replace(',', '_')}.bin`)).forEach((b) => { if (Math.max(Math.abs(b.x), Math.abs(b.z)) > info.near.halfM) add(b); }); }
const built = (x, z) => { let n = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) n += houses.get(key(Math.floor(x / 60) + a, Math.floor(z / 60) + b)) ?? 0; return n; };
const town = edges.map((e) => { if (e.cls === 0 || e.speed > 17) return 0; const m = e.at.length >> 1; return +(built(e.p[2 * m], e.p[2 * m + 1]) >= 7); });

// ---- out: the lines the ground follows (kind 0), and what stays free below bridges (CAP); 2, 4: begins, ends where bridge and ground meet ----
const lines = [], thin = (pts) => { const keep = [0], go = (a, b) => { let far = 0, m = -1; const [p, q] = [pts[a], pts[b]], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6; for (let i = a + 1; i < b; i++) { const s = pts[i], t = Math.min(1, Math.max(0, ((s[0] - p[0]) * (q[0] - p[0]) + (s[1] - p[1]) * (q[1] - p[1])) / L / L)), d = Math.max(Math.hypot(p[0] + (q[0] - p[0]) * t - s[0], p[1] + (q[1] - p[1]) * t - s[1]) / 0.25, Math.abs(p[2] + (q[2] - p[2]) * t - s[2]) / 0.12); if (d > far) { far = d; m = i; } } if (far > 1) { go(a, m); keep.push(m); go(m, b); } }; go(0, pts.length - 1); keep.push(pts.length - 1); return keep.sort((a, b) => a - b).map((i) => pts[i]); };
const shore = (n) => 2 * nodes[n].out.some((f) => !(f.flags & BRIDGE));
// who gets a level bed: the main streets, whatever was moved, leads onto a bridge or would lie in the river, and the streets that meet one of these
const level = new Set(edges.filter((e) => !(e.flags & (TUNNEL | BRIDGE)) && (e.cls <= 3 || e.cls === 15 || atBridge(e.a) || atBridge(e.b) || e.at.some((_, i) => Math.abs(Y[id(e, i)] - base[id(e, i)]) > 0.12 || e.cls < 12 && at.height(e.p[2 * i], e.p[2 * i + 1]) < WATER + 1)))); for (const e of [...level]) if (e.cls !== 15) for (const n of [e.a, e.b]) for (const f of nodes[n].out) if (f.cls < 9 && !(f.flags & (TUNNEL | BRIDGE))) level.add(f);
for (const e of edges) {
  if (e.flags & TUNNEL) continue; const pts = Array.from(e.at, (_, i) => [e.p[2 * i], e.p[2 * i + 1], Y[id(e, i)]]), half = Math.max(1, e.cls === 15 ? 2.2 : e.width / 2);
  if (e.flags & BRIDGE) { if (e.len < 1.6) continue; const low = pts.map((p) => [p[0], p[1], p[2] - deckOf(e) - 0.35]); if (low.some((p) => p[2] < at.height(p[0], p[1]) + 1.2)) lines.push([thin(low), half + 0.4, CAP + shore(e.a) + 2 * shore(e.b)]); continue; }
  const open = (n) => 2 * (nodes[n].out.length > 1 && nodes[n].out.every((f) => f === e || f.flags & BRIDGE)); // (ends at a bridge: cut off straight there)
  if (level.has(e)) lines.push([thin(pts), half, open(e.a) + 2 * open(e.b)]);
}
const spans = edges.filter((e) => e.flags & BRIDGE), cm = (v) => Math.round(v * 100), total = lines.reduce((a, l) => a + l[0].length, 0), parts = [];
const u32 = (a) => parts.push(Buffer.from(Uint32Array.from(a).buffer)), i32 = (a) => parts.push(Buffer.from(Int32Array.from(a).buffer)), i16 = (a) => { const m = a.reduce((x, v) => Math.max(x, Math.abs(v)), 0); if (m > 32767) throw new Error('too far apart: ' + m); parts.push(Buffer.from(Int16Array.from(a).buffer)); }, steps = (v) => v.map((x, i) => (i ? x - v[i - 1] : 0));
u32([edges.length, lines.length, total, spans.length]);
i32(lines.flatMap(([p]) => [Math.round(p[0][0] * 4), Math.round(p[0][1] * 4), cm(p[0][2])])); i32(spans.map((e) => cm(Y[e.a])));
i16(lines.map(([p]) => p.length)); for (const c of [0, 1, 2]) i16(lines.flatMap(([p]) => steps(p.map((q) => (c < 2 ? Math.round(q[c] * 4) : cm(q[2]))))));
i16(spans.flatMap((e) => steps(Array.from(e.at, (_, i) => cm(Y[id(e, i)])))));
parts.push(Buffer.from(Uint8Array.from(lines, (l) => Math.round(l[1] * 10))), Buffer.from(Uint8Array.from(lines, (l) => l[2])), Buffer.from(Uint8Array.from(town)));
const out = zlib.deflateSync(Buffer.concat(parts), { level: 9 }); fs.writeFileSync(`${DIR}/grades.bin`, out);
console.log(lines.length, 'level pieces,', total, 'points,', spans.length, 'bridges,', out.length, 'bytes; in towns', town.reduce((a, b) => a + b, 0));
