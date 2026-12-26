// What drives, rolls and floats through a real place: cars, trams and trains on the mapped streets and tracks, ships on
// the mapped river. The network is real; which car is where, and when, is made up (no timetable is asked). No three.js.
import { along, heights, laneOf, nearest, BRIDGE, TUNNEL, ONE_WAY, forCars, forTrains, forTrams } from './ways.js';

export const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * t;

// A way through the network, edge after edge. dir 1: from a to b. ok: which edges may be used; lane(e): metres to the
// right of the middle; turns are rounded off
export class Route {
  constructor(ways, { ok, lane = () => 0, high, tight = false, rnd }) { Object.assign(this, { ways, ok, lane, high, tight, rnd, legs: [], end: 0 }); }
  add(e, dir) { this.high(e); this.legs.push({ e, dir, from: this.end, off: this.lane(e) }); this.end += e.len; return this; }
  heading(e, dir, far) { const o = along(e, (dir > 0) !== far ? Math.min(1, e.len / 2) : e.len - Math.min(1, e.len / 2)); return [o.dx * dir, o.dz * dir]; }
  // the next edge, by chance, but rather straight on and rather along the larger street. false: a dead end
  grow() {
    const l = this.legs.at(-1), k = l.dir > 0 ? l.e.b : l.e.a, [dx, dz] = this.heading(l.e, l.dir, true), list = []; let sum = 0;
    for (const e of this.ways.nodes[k].out) for (const dir of e.a === e.b ? [1] : [e.a === k ? 1 : -1]) {
      if (e === l.e || !this.ok(e) || (dir < 0 && e.flags & ONE_WAY && !this.tight)) continue;
      const [x, z] = this.heading(e, dir, false), c = dx * x + dz * z; if (c < (this.tight ? 0.75 : -0.75)) continue;
      const w = Math.exp(1.6 * c) / (1 + 0.5 * e.cls * (this.tight ? 0 : 1)); list.push([e, dir, w]); sum += w;
    }
    if (!list.length) return false; let r = this.rnd() * sum; for (const [e, dir, w] of list) if ((r -= w) <= 0) { this.add(e, dir); return true; }
    this.add(list[0][0], list[0][1]); return true;
  }
  index(s) { let i = this.legs.length - 1; while (i > 0 && this.legs[i].from > s) i--; return i; }
  forget(s) { while (this.legs.length > 1 && this.legs[1].from < s) this.legs.shift(); }
  raw(l, d, out) { along(l.e, l.dir > 0 ? d : l.e.len - d, out); out.dx *= l.dir; out.dz *= l.dir; out.x -= out.dz * l.off; out.z += out.dx * l.off; return out; }
  // the point s metres along → { x, y, z, dx, dz, e }
  at(s, out = {}) {
    const i = this.index(s), l = this.legs[i], d = Math.min(l.e.len, Math.max(0, s - l.from)), n = this.legs[i + 1], p = this.legs[i - 1], cut = (a, b) => Math.min(this.tight ? 9 : 6, a.e.len * 0.45, b.e.len * 0.45);
    let a = null, b, c, u; if (n && d > l.e.len - (c = cut(l, n))) { a = l; b = n; u = (d - l.e.len + c) / (2 * c); } else if (p && d < (c = cut(p, l))) { a = p; b = l; u = 0.5 + d / (2 * c); }
    out.e = l.e; if (!a) return this.raw(l, d, out);
    const P = this.raw(a, a.e.len - c, A), Q = this.raw(a, a.e.len, B), R = this.raw(b, 0, C), S = this.raw(b, c, D), mx = (Q.x + R.x) / 2, mz = (Q.z + R.z) / 2, my = (Q.y + R.y) / 2, v = 1 - u;
    out.x = v * v * P.x + 2 * u * v * mx + u * u * S.x; out.y = v * v * P.y + 2 * u * v * my + u * u * S.y; out.z = v * v * P.z + 2 * u * v * mz + u * u * S.z;
    const tx = v * (mx - P.x) + u * (S.x - mx), tz = v * (mz - P.z) + u * (S.z - mz), t = Math.hypot(tx, tz) || 1; out.dx = tx / t; out.dz = tz / t; return out;
  }
}
const A = {}, B = {}, C = {}, D = {}, F = {}, G = {};

export const PAINTS = [[0.5, 0.5, 0.49], [0.5, 0.5, 0.49], [0.012, 0.012, 0.014], [0.012, 0.012, 0.014], [0.09, 0.095, 0.1], [0.09, 0.095, 0.1], [0.24, 0.25, 0.26], [0.24, 0.25, 0.26], [0.02, 0.04, 0.12], [0.03, 0.08, 0.2], [0.3, 0.015, 0.012], [0.16, 0.01, 0.01], [0.02, 0.07, 0.04], [0.42, 0.33, 0.06], [0.2, 0.16, 0.11]];
const SIZE = { hatch: [4.25, 2.62], estate: [4.75, 2.86], suv: [4.5, 2.72], van: [5.4, 3.38] };      // length, wheelbase
const FLOW = [3, 3, 3, 2.6, 1.6, 0.9, 0.4, 0.15];                                                                // how busy a class of street is
const PIECE = { ice: 24.8, iceHead: 24.8, regional: 24.6, regionalHead: 24.6, tram: 9.2, tramHead: 9.2, wagon: 19.6, engine: 18 };

// sag(x, z): how much lower than here open water lies there, as the globe curves
export function createTraffic({ ways, H, water, cars = 100, reach = 1100, seed = 5, sag = () => 0 }) {
  const rnd = dice(seed), high = (e) => heights(ways, e, H, water), pick = (a) => a[Math.floor(rnd() * a.length)], list = [], trains = [], ships = [], holds = new Map(), owner = new Map();
  const lane = laneOf, drivable = (e) => forCars(e) && !(e.flags & TUNNEL && e.len > 400);
  let limit = Infinity;               // m/s, for all but the ships
  let pool = null, at = null, t = 0, room = Infinity;      // room: how many cars the streets around can take

  // ---- cars ----
  function choose(eye, first) {
    if (!pool || Math.hypot(at.x - eye.x, at.z - eye.z) > 120) {
      at = { x: eye.x, z: eye.z }; let sum = 0, m = 0; pool = [];
      for (const e of ways.near(eye.x, eye.z, reach, drivable)) { const d = Math.hypot(e.p[0] - eye.x, e.p[1] - eye.z); if (d > reach * 1.1) continue; m += e.len; pool.push([(sum += FLOW[e.cls] * e.len / (1 + (d / 240) ** 2)), e]); }
      room = m / 60;
    }
    if (!pool.length) return null; const r = rnd() * pool.at(-1)[0]; let lo = 0, hi = pool.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (pool[m][0] < r) lo = m + 1; else hi = m; }
    const e = pool[lo][1], dir = e.flags & ONE_WAY || rnd() < 0.5 ? 1 : -1, s = rnd() * e.len, p = along(e, dir > 0 ? s : e.len - s), d = Math.hypot(p.x - eye.x, p.z - eye.z);
    if (d < (first ? 25 : 380) && !(d > 130 && !first && (p.x - eye.x) * eye.dx + (p.z - eye.z) * eye.dz < 0)) return null;
    return { e, dir, s };
  }
  function spawn(eye, first) {
    const c = choose(eye, first); if (!c) return; const r = rnd(), kind = r < 0.38 ? 'hatch' : r < 0.66 ? 'estate' : r < 0.89 ? 'suv' : 'van', L = SIZE[kind][0];
    for (const o of list) if (o.leg?.e === c.e && o.leg.dir === c.dir && Math.abs(o.s - o.leg.from - c.s) < (o.L + L) / 2 + 6) return;
    const route = new Route(ways, { ok: drivable, lane, high, rnd }).add(c.e, c.dir);
    list.push({ kind, L, base: SIZE[kind][1], route, s: c.s, v: Math.max(2, c.e.speed * 0.6), eager: 0.85 + 0.25 * rnd(), paint: kind === 'van' && rnd() < 0.6 ? PAINTS[0] : pick(PAINTS), second: pick([[0.5, 0.5, 0.48], [0.1, 0.2, 0.35], [0.4, 0.08, 0.05], [0.12, 0.25, 0.14]]), waits: 0, leg: route.legs[0], x: 0, y: 0, z: 0, yaw: 0, pitch: 0, rolled: 0, id: ++count });
  }
  let count = 0;
  const LOOK = 70, lanes = new Map();
  function drive(o, dt, blocks) {
    const R = o.route; while (R.end < o.s + LOOK) if (!R.grow()) { o.over = true; break; }
    let i = R.index(o.s), gap = 1e9, ahead = 0, v0 = limit < 1e9 ? limit : 1e9, who = null; o.v = Math.min(o.v, limit); o.leg = R.legs[i]; const here = o.s;
    // whoever is in front, on this street or the next ones; and how fast one may go there
    for (let k = i; k < R.legs.length && R.legs[k].from < here + LOOK; k++) {
      const l = R.legs[k], to = Math.max(0, l.from - here), top = Math.max(2.5, l.e.speed * o.eager); v0 = Math.min(v0, Math.sqrt(top * top + 2 * 1.8 * to));
      for (const c of lanes.get(l.e.id * 2 + (l.dir > 0 ? 1 : 0)) ?? []) { if (c === o) continue; const g = l.from + (c.s - c.leg.from) - here; if (g > 0 && g - (c.L + o.L) / 2 < gap) { gap = g - (c.L + o.L) / 2; ahead = c.v; who = c; } }
      const n = R.legs[k + 1]; if (!n) continue; const node = l.dir > 0 ? l.e.b : l.e.a, d = l.from + l.e.len - here, a = R.heading(l.e, l.dir, true), b = R.heading(n.e, n.dir, false), c = a[0] * b[0] + a[1] * b[1];
      if (c < 0.93) { const slow = c < 0.4 ? 4 : 7; v0 = Math.min(v0, Math.sqrt(slow * slow + 2 * 1.8 * Math.max(0, d - 4))); }
      // junctions: one street at a time
      if (d < 0 || ways.nodes[node].out.filter(forCars).length < 3) continue; const h = holds.get(node), mine = h && (h.e === l.e || h.e === n.e);
      if (!h || mine || t > h.until) { if (d < 10 + o.v * o.v / 4) { if (!h || !mine) holds.set(node, { e: l.e, until: t + 5, since: t }); else if (t - h.since < 9) h.until = t + 1.6; } } else if (d - 5 - o.L / 2 < gap && d > 4) { gap = Math.max(0.1, d - 5 - o.L / 2); ahead = 0; who = 'junction'; }
    }
    const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
    for (const b of blocks) { if (b.own === o) continue; const dx = b.x - o.x, dz = b.z - o.z; if (Math.abs(dx) + Math.abs(dz) > 60) continue; const f = dx * fx + dz * fz, w = Math.abs(dx * fz - dz * fx); if (f > 0 && f < 45 && w < b.r + 1.15 && Math.abs((b.y ?? o.y) - o.y) < 3.5) { const g = Math.max(0.05, f - o.L / 2 - b.r - 1); if (g < gap) { gap = g; ahead = 0; who = b; } } }
    const want = 2.2 + Math.max(0, o.v * 1.15 + o.v * (o.v - ahead) / 4.5), acc = 1.9 * (1 - Math.pow(o.v / Math.max(0.5, v0), 4) - (gap < 1e8 ? (want / Math.max(0.3, gap)) ** 2 : 0));
    o.v = Math.max(0, o.v + Math.max(-8, acc) * dt); if (gap < 0.4) o.v = 0; o.s += o.v * dt; o.rolled += o.v * dt;
    o.held = o.v < 0.3 ? who : null; o.waits = o.v < 0.3 ? o.waits + dt : 0; if (o.over && o.s > R.end - 2) o.gone = true; if (o.waits > 45 && o.held?.r === undefined || o.waits > 20 && o.held?.wreck) o.stuck = true; R.forget(o.s - 40);
  }
  function pose(o, R, front, back) {
    R.at(front, F); R.at(back, G); const dx = F.x - G.x, dz = F.z - G.z, l = Math.hypot(dx, dz) || 1; o.x = (F.x + G.x) / 2; o.z = (F.z + G.z) / 2; o.y = (F.y + G.y) / 2;
    o.yaw = Math.atan2(dx, dz); o.pitch = -Math.atan2(F.y - G.y, l); o.over_ = !!(F.e.flags & (BRIDGE | TUNNEL)); o.under = !!(F.e.flags & TUNNEL && G.e.flags & TUNNEL); return o;
  }
  // on the ground itself, not on the straight line between two measured points of the street
  function settle(o, eye, base) { if (o.over_ || Math.hypot(o.x - eye.x, o.z - eye.z) > 260) return; const c = Math.sin(o.yaw) * base / 2, s = Math.cos(o.yaw) * base / 2, f = H(o.x + c, o.z + s), b = H(o.x - c, o.z - s); o.y = Math.max(water + 0.3, (f + b) / 2); o.pitch = -Math.atan2(f - b, base); }

  // ---- trams and trains: they own the piece of track they are on and the next one, so no two meet ----
  const TRAINS = {
    ice: () => ({ parts: ['iceHead', ...Array(6).fill('ice'), 'iceHead'], paint: [0.62, 0.62, 0.6], second: [0.5, 0.5, 0.49], top: 38, name: 'an express train' }),
    regional: () => { const p = [[0.36, 0.015, 0.012], [0.05, 0.2, 0.33], [0.6, 0.6, 0.58]][Math.floor(rnd() * 3)]; return { parts: ['regionalHead', ...Array(1 + Math.floor(rnd() * 3)).fill('regional'), 'regionalHead'], paint: p, second: p.map((v) => v * 0.55), top: 30, name: 'a regional train' }; },
    freight: () => ({ parts: ['engine', ...Array(12 + Math.floor(rnd() * 8)).fill('wagon')], paint: [0.3, 0.02, 0.016], second: [0.2, 0.015, 0.012], mixed: true, top: 22, name: 'a freight train' }),
    tram: () => ({ parts: ['tramHead', 'tram', 'tram', 'tramHead'], paint: [0.56, 0.56, 0.54], second: [0.36, 0.02, 0.02], top: 11, name: 'a tram', rail: 1 }),
  };
  const known = {};
  function tracks(name, ok, eye, far) {          // those not too far from here
    const k = known[name]; if (k && Math.hypot(k.x - eye.x, k.z - eye.z) < 300) return k.list;
    return (known[name] = { x: eye.x, z: eye.z, list: (ways[name] ??= ways.edges.filter(ok)).filter((e) => Math.hypot(e.p[0] - eye.x, e.p[1] - eye.z) < far + 300) }).list;
  }
  function dispatch(kind, eye, first) {
    const T = TRAINS[kind](), ok = T.rail ? forTrams : forTrains, L = T.parts.reduce((a, k) => a + PIECE[k], 0), far = T.rail ? 1300 : 2400;
    const near = tracks(T.rail ? 'trams' : 'rails', T.rail ? forTrams : forTrains, eye, far); if (!near.length) return;
    for (let tries = 0; tries < 12; tries++) {
      const e = near[Math.floor(rnd() * near.length)], d = Math.hypot(e.p[0] - eye.x, e.p[1] - eye.z); if (d > far || d < (first ? 0 : 600)) continue;
      const R = new Route(ways, { ok, high, tight: true, rnd }).add(e, rnd() < 0.5 ? 1 : -1); let good = true; while (good && R.end < L + 20) good = R.grow(); if (!good || R.legs.some((l) => owner.has(l.e.id))) continue;
      const o = { ...T, kind, route: R, s: L + 5, v: T.top * 0.4, L, waits: 0, stop: 0, next: 250 + rnd() * 300, cars: [], id: ++count }; let off = 0;
      T.parts.forEach((k, i) => { const l = PIECE[k]; o.cars.push({ kind: k, off, l, flip: i === T.parts.length - 1 && i > 0 && /Head/.test(k), paint: T.mixed && i ? pick([[0.25, 0.09, 0.03], [0.05, 0.12, 0.2], [0.16, 0.17, 0.17], [0.3, 0.22, 0.05], [0.07, 0.15, 0.08]]) : T.paint, second: T.second, rolled: 0 }); off += l + (T.rail ? 0.1 : 0.4); });
      for (const l of R.legs) owner.set(l.e.id, o); trains.push(o); return;
    }
  }
  function roll(o, dt, eye) {
    const R = o.route, brake = o.v * o.v / 1.6 + 45; let most = Math.min(o.top, limit), room = 1e9; o.v = Math.min(o.v, limit);
    while (!o.over && R.end < o.s + brake + 60) if (!R.grow()) o.over = true;
    for (let k = R.index(o.s); k < R.legs.length; k++) { const l = R.legs[k], to = l.from - o.s; if (to > brake) break; const w = owner.get(l.e.id); if (w && w !== o) { room = Math.max(0, to - 12); break; } owner.set(l.e.id, o); most = Math.min(most, Math.sqrt(Math.max(4, l.e.speed) ** 2 + 1.6 * Math.max(0, to))); }
    if (o.over) room = Math.min(room, R.end - o.s - 1);
    if (o.rail && (o.next -= o.v * dt) < 0 && o.stop <= 0) { o.stop = 12 + rnd() * 6; o.next = 380 + rnd() * 250; } if (o.stop > 0) { if (o.v < 0.05) o.stop -= dt; room = Math.min(room, o.v * o.v / 2); }
    const vm = Math.min(most, Math.sqrt(1.6 * Math.max(0, room - 0.3))); o.v = Math.max(0, o.v < vm ? Math.min(vm, o.v + 0.7 * dt) : Math.max(vm, o.v - 1.6 * dt)); o.s += o.v * dt; o.waits = o.v < 0.05 && o.stop <= 0 ? o.waits + dt : 0;
    while (R.legs.length > 1 && R.legs[1].from < o.s - o.L - 6) { const l = R.legs.shift(); if (!R.legs.some((m) => m.e === l.e)) owner.delete(l.e.id); }
    for (const c of o.cars) { const f = o.s - c.off - c.l * 0.15, b = o.s - c.off - c.l * 0.85; pose(c, R, f, b); settle(c, eye, c.l * 0.7); c.rolled += (c.flip ? -1 : 1) * o.v * dt; if (c.flip) { c.yaw += Math.PI; c.pitch *= -1; } }
    const m = o.cars[0], d = Math.hypot(m.x - eye.x, m.z - eye.z); if ((o.waits > (o.over ? 8 : 40) && d > 450) || o.waits > 240 || d > 4500) o.gone = true;
  }

  // ---- ships: up and down the reach between two locks, on the right-hand side ----
  const reaches = []; {
    const r = ways.river; let now = null; for (let i = 0; i < r.length; i++) { const wet = r[i].room > 16 && H(r[i].x, r[i].z) - sag(r[i].x, r[i].z) < water - 0.4; if (wet) { if (!now) reaches.push(now = []); const l = now.at(-1), s = l ? l.s + Math.hypot(r[i].x - l.x, r[i].z - l.z) : 0; if (l && s - l.s > 200) { reaches.push(now = []); now.push({ ...r[i], s: 0 }); } else now.push({ ...r[i], s }); } else now = null; }
    const long = reaches.filter((q) => q.at(-1)?.s > 700); reaches.length = 0; reaches.push(...long);
  }
  const flow = (q, s, out) => { let i = 0; while (i < q.length - 2 && q[i + 1].s < s) i++; const a = q[i], b = q[i + 1], u = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s))); out.x = lerp(a.x, b.x, u); out.z = lerp(a.z, b.z, u); out.room = lerp(a.room, b.room, u); return out; };
  for (const q of reaches) for (let k = 0, n = Math.min(4, Math.max(1, Math.round(q.at(-1).s / 1800))); k < n; k++) {
    const kind = k % 2 ? 'barge' : 'boat', L = kind === 'barge' ? 104 : 42, dir = rnd() < 0.5 ? 1 : -1, end = q.at(-1).s; if (end < 6 * L) continue;
    ships.push({ kind, L, q, s: L + (end - 2 * L) * (k + rnd()) / n, dir, going: 1, v: kind === 'barge' ? 2.8 : 3.4, wait: 0, turn: 0, paint: kind === 'barge' ? pick([[0.04, 0.09, 0.2], [0.25, 0.03, 0.02], [0.03, 0.12, 0.07]]) : [0.6, 0.6, 0.58], second: kind === 'barge' ? [0.3, 0.27, 0.2] : pick([[0.03, 0.07, 0.2], [0.28, 0.03, 0.03]]), x: 0, y: water, z: 0, yaw: 0, roll: 0, pitch: 0, rolled: 0, id: ++count });
  }
  // at the end of its reach a boat turns round; a barge is longer than that and goes back stern first
  function sail(o, dt) {
    const end = o.q.at(-1).s; if (o.wait > 0) { o.wait -= dt; if (o.kind === 'boat') o.turn = Math.min(1, o.turn + dt / 45); if (o.wait <= 0) { if (o.kind === 'boat') { o.dir = -o.dir; o.turn = 0; } else o.going = -o.going; } }
    else { o.s += o.v * o.dir * o.going * dt; if ((o.s > end - o.L && o.dir * o.going > 0) || (o.s < o.L && o.dir * o.going < 0)) o.wait = 60; }
    const h = o.L * 0.3 * o.dir; flow(o.q, o.s + h, F); flow(o.q, o.s - h, G); const dx = F.x - G.x, dz = F.z - G.z, l = Math.hypot(dx, dz) || 1, side = Math.min(9, 0.35 * Math.min(F.room, G.room)) * (o.kind === 'barge' ? 0.5 : 1) * Math.cos(o.turn * Math.PI), mx = (F.x + G.x) / 2, mz = (F.z + G.z) / 2, deep = (k) => [-0.45, 0, 0.45].every((f) => H(mx - dz / l * k + dx * f * 1.6, mz + dx / l * k + dz * f * 1.6) < water - 0.5), k = o.side = lerp(o.side ?? side, deep(side) ? side : 0, 0.02);
    o.x = (F.x + G.x) / 2 - dz / l * k; o.z = (F.z + G.z) / 2 + dx / l * k; o.yaw = Math.atan2(dx, dz) + o.turn * Math.PI; o.y = water + 0.03 * Math.sin(t * 0.7 + o.id); o.roll = 0.006 * Math.sin(t * 0.9 + o.id * 2);
  }

  let filled = false; const timetable = ['ice', 'regional', 'freight', 'regional', 'ice', 'regional', 'freight', 'regional'];
  return {
    cars: list, trains, ships, reaches,
    // this one drives no longer (wrecks.js)
    drop(o) { const i = list.indexOf(o); if (i >= 0) list.splice(i, 1); },
    get size() { return cars; }, set size(n) { cars = n; }, set limit(v) { limit = v; },
    // eye: { x, z, dx, dz } where one stands and looks; blocks: [{ x, z, y, r }] what stands in the way
    update(dt, eye, blocks = []) {
      dt = Math.min(dt, 0.1); t += dt; lanes.clear(); for (const o of list) { const k = o.leg.e.id * 2 + (o.leg.dir > 0 ? 1 : 0); if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push(o); }
      if (!filled) { for (let i = 0; i < 4 * cars && list.length < Math.min(cars, room); i++) spawn(eye, true); } else for (let i = 0; i < 3 && list.length < cars && (i === 0 || list.length < room); i++) spawn(eye, false);
      const all = [...blocks]; for (const T of trains) if (T.rail) for (const c of T.cars) for (const f of [-3, 3]) all.push({ x: c.x + Math.sin(c.yaw) * f, z: c.z + Math.cos(c.yaw) * f, y: c.y, r: 0.9 });
      for (const o of list) { drive(o, dt, all); const y0 = o.yaw, fresh = !o.x; pose(o, o.route, o.s + o.base / 2, o.s - o.base / 2); if (!fresh) { const dy = Math.atan2(Math.sin(o.yaw - y0), Math.cos(o.yaw - y0)), most = 2.2 * dt; o.yaw = y0 + Math.max(-most, Math.min(most, dy)); } settle(o, eye, o.base); const d = Math.hypot(o.x - eye.x, o.z - eye.z); if (d > reach + 250 || (o.stuck && d > 200)) o.gone = true; }
      for (let i = list.length; i--;) if (list[i].gone) list.splice(i, 1);
      const trams = trains.filter((o) => o.rail).length; if (cars) { if (!filled) for (let k = 0; k < 8; k++) dispatch('tram', eye, true); else if (trams < 8) dispatch('tram', eye, false); if (!filled) for (const k of timetable) dispatch(k, eye, true); else if (trains.length - trams < 8) dispatch(pick(timetable), eye, false); }
      for (const o of trains) roll(o, dt, eye); for (let i = trains.length; i--;) if (trains[i].gone) { for (const [k, v] of owner) if (v === trains[i]) owner.delete(k); trains.splice(i, 1); }
      for (const o of ships) sail(o, dt); filled = true;
    },
  };
}
export { nearest };
