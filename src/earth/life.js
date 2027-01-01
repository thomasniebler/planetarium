// What lives on the Earth's ground while one is there. In a mapped place (Würzburg): traffic, trains, ships and people on
// the real streets, tracks and paths; anywhere else herds of the animals that really live in the region. Which individual
// is where, and whatever anyone says, is made up.
import { nearestLamps } from '../surface/lamps.js';
import { HIGH, LEAN } from '../common/gfx.js';
import * as THREE from 'three';
import { loadWays, along, nearest, heights, lift, forFeet, BRIDGE, TUNNEL } from './ways.js';
import { createTraffic, Route, dice, PAINTS } from './traffic.js';
import { createFleet } from './vehicles.js';
import { SHAPES } from './shapes.js';
import { createWrecks, BUILT } from './wrecks.js';
import { createBridges, deckHalf } from './bridges.js';
import { createPaving } from './roadpaint.js';
import { driveAt, drivesIn } from './gardens.js';
import { createRoadside } from './roadside.js';
import { createCrowd } from './crowd.js';
import { createPeople } from './people.js';
import { createBirds } from './birds.js';
import { ANIMALS, faunaAt } from './species.js';
import { SAYS, ZAPPED, ZAPPED_CAR, ZAPPED_ANIMAL, TICKET, PASTIME } from './chatter.js';

export const MAPPED = ['wuerzburg'];          // places with a ways.bin
export const waysFor = (spec) => { const p = spec.place?.place, d = p?.dir; return MAPPED.includes(d) ? loadWays(d, !!p.wide).catch((e) => { console.warn('Streets not available:', e); return null; }) : null; };
const SKINS = [[0.56, 0.37, 0.28], [0.6, 0.42, 0.33], [0.5, 0.32, 0.23], [0.62, 0.45, 0.36], [0.3, 0.17, 0.1], [0.14, 0.075, 0.045], [0.42, 0.27, 0.17]], HAIRS = [[0.05, 0.03, 0.02], [0.012, 0.01, 0.009], [0.16, 0.085, 0.04], [0.33, 0.21, 0.09], [0.36, 0.35, 0.33], [0.2, 0.06, 0.02]];
const TOPS = [[0.03, 0.045, 0.09], [0.35, 0.04, 0.03], [0.05, 0.12, 0.07], [0.5, 0.48, 0.44], [0.02, 0.02, 0.022], [0.12, 0.2, 0.34], [0.42, 0.28, 0.06], [0.2, 0.21, 0.22], [0.25, 0.07, 0.14], [0.3, 0.38, 0.42]], LOWS = [[0.035, 0.05, 0.1], [0.02, 0.022, 0.03], [0.17, 0.14, 0.1], [0.08, 0.08, 0.085], [0.05, 0.075, 0.14]];
const FEW = [5, 14], PARKED = 10;      // cars on the move (low, else) and parked ones around a visitor: a few, on request
const CARS = new Set(Object.keys(SHAPES)), STATUE = [0.4, 0.31, 0.23], DARK = [-1, 0, 0], angle = (a) => Math.atan2(Math.sin(a), Math.cos(a)), turnTo = (o, yaw, dt, k = 5) => { o.yaw += angle(yaw - o.yaw) * Math.min(1, dt * k); };
const SHY = { cow: 5, sheep: 6, elephant: 7, indian: 7, lion: 9, bison: 9, penguin: 2.5, bear: 8, camel: 6, horse: 18, giraffe: 14, roe: 26 };       // how near one may come, m

export function createLife({ spec, low = false, cloudU = {}, shadows = false, site = () => null, collide = null, seed = 11 }) {
  const rnd = dice(seed), pick = (a) => a[Math.floor(rnd() * a.length)], group = new THREE.Group(), town = new THREE.Group(), at = spec.place, ox = at?.ox ?? 0, oz = at?.oz ?? 0, water = at?.water ?? null;
  const crowds = new Map(); let gone = false, W = null, traffic = null, fleet = null, bridges = null, paving = null, roadside = null, birds = null, t = 0, day = 1, H = null, wet = () => -1e9, busy = 0, density = 1, stride = { x: 0, z: 0 }, checked = 0;
  town.position.set(-ox, 0, -oz); group.add(town);
  const crowd = (name, max, parent) => { if (!crowds.has(name)) { const c = (!low && (name === 'man' || name === 'woman') ? createPeople : createCrowd)({ name, max, low, cloudU, shadows, nearM: 17 }); c.home = parent === town; crowds.set(name, c); parent.add(c.group); } return crowds.get(name); };
  const said = {}, line = (kind) => { const l = SAYS[kind], k = said[kind] ??= Math.floor(rnd() * l.length); said[kind] = k + 1; return l[k % l.length]; };

  // ---- people ----
  const people = [], HW = (x, z) => H(x - ox, z - oz), floor = (x, z) => Math.max(HW(x, z), water ?? -1e9);
  function person(o) {
    const c = rnd() < 0.5 ? crowd('man', low ? 40 : 110, town) : crowd('woman', low ? 40 : 110, town);
    const p = { crowd: c, clip: 'stand', u: rnd(), was: null, fade: 0, size: 0.94 + rnd() * 0.11, yaw: rnd() * 6.28, top: pick(TOPS), low: pick(LOWS), skin: pick(SKINS), hair: pick(HAIRS), x: 0, y: 0, z: 0, v: 0, wait: 0, says: 'walk', mode: 'stay', pace: 1.05 + rnd() * 0.5, ...o };
    c.join?.(p); c.list.push(p); people.push(p); return p;
  }
  const dismiss = (p) => { people.splice(people.indexOf(p), 1); p.crowd.list.splice(p.crowd.list.indexOf(p), 1); };
  // someone who stands about and does one thing after the other
  const stander = (x, z, yaw, clips, o = {}) => person({ x, z, yaw, face: yaw, clips, clip: pick(clips), wait: rnd() * 8, y: o.y ?? null, ...o });
  function circle(x, z, r, n, clips, o) { const a0 = rnd() * 6.28; for (let i = 0; i < n; i++) { const a = a0 + (i + 0.25 * rnd()) / n * 6.28; stander(x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI + (rnd() - 0.5) * 0.5, clips, o); } }
  const walkable = (e) => forFeet(e) && !(e.flags & TUNNEL);
  let paths = null, pathsAt = null;
  function stroller(q, first) {
    if (!paths || Math.hypot(q.x - pathsAt.x, q.z - pathsAt.z) > 40) { pathsAt = { x: q.x, z: q.z }; let sum = 0; paths = []; for (const e of W.near(q.x, q.z, 260, walkable)) paths.push([(sum += e.len * (e.cls === 9 ? 4 : e.cls === 10 ? 1.6 : e.cls === 12 || e.cls === 14 ? 0.8 : 1) / (1 + (nearest(e, q.x, q.z).d / 80) ** 2)), e]); }
    if (!paths.length) return; const r = rnd() * paths.at(-1)[0], e = paths.find((k) => k[0] >= r)[1], s = rnd() * e.len, p = along(e, s, {}), d = Math.hypot(p.x - q.x, p.z - q.z);
    if (d > 300 || d < 12 || (!first && d < 150 && (p.x - q.x) * q.dx + (p.z - q.z) * q.dz > 0)) return;
    const bike = !low && rnd() < 0.13 && e.cls !== 13 && e.cls !== 9, side = (rnd() < 0.5 ? -1 : 1) * (0.5 + 0.5 * rnd()), ok = bike ? (k) => walkable(k) && k.cls !== 13 : walkable;
    const lane = (k) => (bike ? Math.min(1.2, k.width / 3) : k.cls < 8 ? side * (k.width / 2 + 0.7) : side * Math.min(k.width / 3, 1.6)), route = new Route(W, { ok, lane, high: (k) => heights(W, k, HW, water), rnd }).add(e, rnd() < 0.5 ? 1 : -1);
    const o = person({ mode: 'walk', route, s: route.legs[0].dir > 0 ? s : e.len - s, clip: bike ? 'pedal' : 'walk', bike, pace: bike ? 4 + rnd() * 2 : 1.05 + rnd() * 0.5, says: bike ? 'ride' : 'walk', x: p.x, z: p.z });
    if (!bike && rnd() < 0.35) person({ mode: 'walk', route, s: o.s, clip: 'walk', pace: o.pace, mate: o, beside: side > 0 ? -0.75 : 0.75, x: p.x, z: p.z });         // two of them
  }
  const F = {};
  function live(p, dt, q) {
    const c = p.crowd, far = Math.hypot(p.x - q.x, p.z - q.z); if (p.fade > 0) p.fade = Math.max(0, p.fade - dt * 3.5);
    if (p.mode === 'walk') {
      const lead = p.mate; if (lead && !people.includes(lead)) p.mate = null;
      if (p.pause > 0) { p.pause -= dt; p.v = 0; turnTo(p, Math.atan2(q.x - p.x, q.z - p.z), dt); if (p.pause <= 0) c.play(p, 'walk'); }
      else {
        // not through the visitor, and not under a car
        let slow = 1; if (far < 3 && !p.bike) { const f = (q.x - p.x) * Math.sin(p.yaw) + (q.z - p.z) * Math.cos(p.yaw); if (f > 0) { p.dodge = Math.min(1.1, (p.dodge ?? 0) + dt * 1.6); slow = far < 1 ? 0 : 0.7; } } else p.dodge = Math.max(0, (p.dodge ?? 0) - dt * 0.5);
        const R = p.route, want = p.mate ? p.mate.v * (1 + Math.max(-0.3, Math.min(0.3, p.mate.s - p.s))) : p.pace * slow; p.v += (want - p.v) * Math.min(1, dt * 3); p.s += p.v * dt;
        if (!p.mate) { while (R.end < p.s + 8) if (!R.grow()) { const l = R.legs.at(-1); if (R.end - p.s < 0.6) { p.route = new Route(W, { ok: R.ok, lane: R.lane, high: R.high, rnd }).add(l.e, -l.dir); p.s = 0; for (const m of people) if (m.mate === p) { m.route = p.route; m.s = 0; } } break; } p.route.forget(p.s - 10); }
        p.route.at(p.s, F); const side = (p.beside ?? 0) + (p.dodge ?? 0), k = Math.min(1, dt * 4), x = F.x - F.dz * side, z = F.z + F.dx * side; if (Math.hypot(x - p.x, z - p.z) > 5) { p.x = x; p.z = z; } else { p.x += (x - p.x) * k + F.dx * p.v * dt * (1 - k); p.z += (z - p.z) * k + F.dz * p.v * dt * (1 - k); }
        turnTo(p, Math.atan2(F.dx, F.dz), dt, 4); p.y = F.e.flags & BRIDGE ? F.y : far < 140 ? floor(p.x, p.z) : F.y;
        if (p.bike) p.pitch = -Math.atan2(HW(p.x + F.dx * 0.5, p.z + F.dz * 0.5) - HW(p.x - F.dx * 0.5, p.z - F.dz * 0.5), 1);
        if (far < 6 && !p.greeted && !p.bike && !q.driving) { p.greeted = true; if (rnd() < 0.5) { p.pause = 2.4; c.play(p, 'wave'); } }
      }
      p.u += p.clip === 'walk' ? p.v * dt / ((p.stride ?? c.stride) * p.size) : p.clip === 'pedal' ? p.v * dt / 4.6 : dt / c.seconds(p.clip); p.rolled = (p.rolled ?? 0) + p.v * dt; if (far > 330) p.over = true; return;
    }
    if (p.mode === 'go' || p.mode === 'flee') {        // straight across, to p.to
      const dx = p.to.x - p.x, dz = p.to.z - p.z, d = Math.hypot(dx, dz), run = p.mode === 'flee'; p.wait -= dt;
      if (d < 0.35 || (run && p.wait < 0)) { p.v = 0; if (run) { p.mode = 'stay'; p.clips = ['stand', 'chat', 'photo']; p.face = Math.atan2(q.x - p.x, q.z - p.z); p.leaves = 14; p.wait = 0; } else p.then(p); return; }
      const v = run ? 4.4 : p.pace; p.v += (v - p.v) * Math.min(1, dt * 4); p.x += dx / d * p.v * dt; p.z += dz / d * p.v * dt; if (collide) { const w = { x: p.x - ox, y: p.y, z: p.z - oz }; collide(w); p.x = w.x + ox; p.z = w.z + oz; }
      turnTo(p, Math.atan2(dx, dz), dt, 6); c.play(p, run ? 'run' : 'walk', p.u); p.u += p.v * dt / ((p.stride ?? c.stride) * (run ? c.runStride / c.stride : 1) * p.size); if (p.deck === undefined) p.y = floor(p.x, p.z); else p.y = p.deck; return;
    }
    // standing or sitting
    p.u += dt / c.seconds(p.clip); p.wait -= dt; if (p.wait < 0 && !p.stone) { p.wait = 4 + rnd() * 9; c.play(p, pick(p.clips), rnd()); }
    if (p.heed > 0) { p.heed -= dt; if (p.clip !== 'sit') turnTo(p, Math.atan2(q.x - p.x, q.z - p.z), dt); } else if (p.face !== undefined) turnTo(p, p.face, dt, 2);
    if (p.y === null) p.y = floor(p.x, p.z); if (p.leaves !== undefined && (p.leaves -= dt) < 0) home(p);
  }
  // back to the nearest path, and on along it
  function home(p) {
    delete p.leaves; const list = W.near(p.x, p.z, 120, walkable).filter((e) => !(e.flags & BRIDGE)).map((e) => ({ e, ...nearest(e, p.x, p.z) })).sort((a, b) => a.d - b.d); if (!list.length || p.deck !== undefined) { p.over = true; return; }
    const { e, s } = list[0], a = along(e, s, {}); p.mode = 'go'; p.to = { x: a.x, z: a.z }; p.mate = null; p.then = () => { const lane = () => 0.5; p.route = new Route(W, { ok: walkable, lane, high: (k) => heights(W, k, HW, water), rnd }).add(e, 1); p.s = s; p.mode = 'walk'; p.says = 'walk'; p.crowd.play(p, 'walk', p.u); };
  }
  function flee(p, x, z) {
    if (p.stone || p.mode === 'flee') return; if (p.bike) { p.pace = 8; return; } const a = Math.atan2(p.x - x, p.z - z) + (rnd() - 0.5) * 0.9, d = 22 + rnd() * 14; if (p.deck !== undefined) { p.heed = 4; p.crowd.play(p, 'wave'); return; }
    p.glass = false; p.mode = 'flee'; p.mate = null; p.pause = 0; p.wait = 8; p.to = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }; if (p.clip === 'sit') p.y = floor(p.x, p.z);
  }

  // ---- scenes: where something is always going on ----
  const things = [];                                  // what stands there: [kind, x, y, z, yaw, paint]
  function settle() {
    const s = at.place.start, here = Math.hypot(q.x - s.x, q.z + s.y) < 60, sx = here ? q.x : s.x, sz = here ? q.z : -s.y, a = here ? q.yaw : Math.atan2(s.lookAt[0] - sx, -s.lookAt[1] - sz), P = (f, r) => [sx + Math.sin(a) * f - Math.cos(a) * r, sz + Math.cos(a) * f + Math.sin(a) * r];
    // a wine tasting in the vineyard where one arrives
    for (const [f, r, n] of low ? [[11, -1, 3]] : [[10.5, -1.2, 4], [14, 2.6, 3], [15.5, -4.6, 5]]) { const [x, z] = P(f, r); things.push(['barrel', x, null, z, rnd() * 6, [0.02, 0.06, 0.025]]); circle(x, z, 0.95, n, ['drink', 'chat', 'drink', 'stand'], { glass: true, says: 'wine' }); }
    if (!low) { const [x, z] = P(13, 7.5); bench(x, z, a, true); for (const [f, r] of [[12.4, 1.2], [15.4, -2.4]]) { const [u, v] = P(f, r); things.push(['lamp', u, null, v, 0]); } }
    // a glass of wine on the old bridge
    const o = bridges.old; if (o && !low) for (let k = 0; k < 13; k++) { const m = along(o, o.len * (0.12 + 0.76 * (k + rnd() * 0.5) / 13), {}), side = (k % 2 ? 1 : -1) * (1.2 + rnd() * 0.4), x = m.x - m.dz * side, z = m.z + m.dx * side; circle(x, z, 0.65, 2 + Math.floor(rnd() * 3), ['drink', 'chat', 'stand'], { glass: true, says: 'bridge', y: m.y, deck: m.y }); }
    for (const s of bridges.statues) things.push(['saint', s.x, s.y + 1.5, s.z, s.yaw, STATUE]);
  }
  function bench(x, z, yaw, taken) { things.push(['bench', x, null, z, yaw]); if (taken) for (const s of rnd() < 0.5 ? [0] : [-0.42, 0.42]) stander(x + Math.cos(yaw) * s, z - Math.sin(yaw) * s, yaw, ['sit'], { says: 'sit' }); }

  // ---- curious people around the ship ----
  let gazer = null, landed = 0, ticket = 40 + rnd() * 40, notes = [];
  function gather(dt, ship) {
    if (!ship) { landed = 0; return; } landed += dt; const here = people.filter((p) => p.gawk), most = low ? 2 : 6;
    if (landed > 6 && here.length < most && busy <= 0) {
      busy = here.length < 3 ? 2 : 14; const a = rnd() * 6.28, d = 42 + rnd() * 14, b = a + (rnd() - 0.5) * 0.8, r = 7.5 + rnd() * 3.5, p = person({ x: ship.x + Math.sin(a) * d, z: ship.z + Math.cos(a) * d, gawk: true, says: 'gawk', mode: 'go', clip: 'walk', to: { x: ship.x + Math.sin(b) * r, z: ship.z + Math.cos(b) * r } });
      p.then = () => { p.mode = 'stay'; p.clips = ['photo', 'chat', 'stand', 'photo']; p.face = Math.atan2(ship.x - p.x, ship.z - p.z); p.wait = 0; p.leaves = 60 + rnd() * 90; };
    } else busy -= dt;
    if (landed > ticket) { ticket = 1e9; notes.push(pick(TICKET)); }
  }

  // ---- animals ----
  const herds = []; const herdMax = low ? 1 : at ? 1 : 2;
  const dry = (x, z) => { const h = H(x, z); return h > wet(x, z) + 0.4 && Math.hypot(H(x + 3, z) - h, H(x, z + 3) - h) < 1.5 ? h : null; };
  function herd(q, first) {
    const g = site(); if (!g) return; const list = faunaAt(g.lat, g.lon, g.kind), kind = ready ? 'sheep' : list.find((k) => !herds.some((h) => h.kind === k) && rnd() < 0.6) ?? pick(list), A = ANIMALS[kind], big = A.h > 1.7;
    for (let i = 0; i < 24; i++) {
      const a = q.yaw + (first ? (i % 2 ? -1 : 1) * (0.3 + 0.05 * i) : (rnd() - 0.5) * 1.6), d = first ? (at ? 38 : big ? 30 : (SHY[kind] ?? 12) + 11) + i * 2 : 130 + rnd() * 120, x = q.sx + Math.sin(a) * d, z = q.sz + Math.cos(a) * d; if (dry(x, z) === null || (at && paved(x + ox, z + oz, 2))) continue;
      const n = Math.max(1, Math.round((A.herd[0] + rnd() * (A.herd[1] - A.herd[0])) * (low ? 0.5 : 1))), c = crowd(kind, 60, group), R = (1.3 + A.h) * Math.sqrt(n) * 1.1, h = { kind, A, crowd: c, x, z, R, aim: rnd() * 6.28, list: [], alarm: 0 };
      for (let k = 0; k < n; k++) { const b = rnd() * 6.28, r = R * Math.sqrt(rnd()), px = x + Math.sin(b) * r, pz = z + Math.cos(b) * r, y = dry(px, pz); if (y === null) continue; const s = 0.86 + rnd() * 0.2, tone = 0.82 + rnd() * 0.3, o = { herd: h, crowd: c, x: px, y, z: pz, yaw: rnd() * 6.28, pitch: 0, size: n > 3 && rnd() < 0.18 ? s * 0.62 : s, clip: rnd() < 0.7 ? 'graze' : 'stand', u: rnd(), was: null, fade: 0, v: 0, wait: rnd() * 12, top: [tone, tone * (0.96 + rnd() * 0.06), tone * (0.92 + rnd() * 0.1)], skin: [rnd(), 0, 0] }; h.list.push(o); c.list.push(o); }
      if (h.list.length) herds.push(h); return;
    }
  }
  function roam(h, dt, q) {
    h.alarm -= dt; const A = h.A, shy = (SHY[h.kind] ?? 12) * (q.fast > 6 ? 2.6 : 1); let close = 1e9;
    for (const o of h.list) {
      const c = o.crowd, dx = o.x - q.sx, dz = o.z - q.sz, d = Math.hypot(dx, dz); close = Math.min(close, d); if (o.fade > 0) o.fade = Math.max(0, o.fade - dt * 3); if (d < shy && h.alarm <= 0) { h.alarm = 5 + rnd() * 3; h.from = { x: q.sx, z: q.sz }; }
      if (h.alarm > 0) { if (o.mode !== 'run') { o.mode = 'run'; o.wait = 0.35 * rnd(); o.aim = Math.atan2(o.x - h.from.x, o.z - h.from.z) + (rnd() - 0.5) * 0.5; } } else if (o.mode === 'run') { o.mode = null; o.wait = 1 + rnd() * 3; o.v = 0; c.play(o, 'stand', rnd()); }
      let v = 0; o.wait -= dt;
      if (o.mode === 'run') { if (o.wait < 0) { v = Math.min(11, A.runKmh / 3.6 * 0.75) * (h.kind === 'penguin' ? 1 : 0.9); c.play(o, c.clips.run && h.kind !== 'penguin' ? 'run' : 'walk', o.u); turnTo(o, o.aim, dt, 3.5); } }
      else if (o.mode === 'walk') { v = 0.75 * Math.sqrt(A.h * o.size); turnTo(o, Math.atan2(o.to.x - o.x, o.to.z - o.z), dt, 1.4); if (Math.hypot(o.to.x - o.x, o.to.z - o.z) < 0.8 || o.wait < 0) { o.mode = null; o.wait = 6 + rnd() * 16; c.play(o, rnd() < 0.75 ? 'graze' : 'stand', 0); } }
      else if (o.wait < 0) { if (rnd() < 0.55) { o.mode = 'walk'; const b = rnd() * 6.28, r = h.R * Math.sqrt(rnd()); o.to = { x: h.x + Math.sin(b) * r, z: h.z + Math.cos(b) * r }; o.wait = 14; c.play(o, 'walk', rnd()); } else { o.wait = 5 + rnd() * 12; c.play(o, o.clip === 'graze' ? 'stand' : 'graze', 0); } }
      o.v += (v - o.v) * Math.min(1, dt * 2.5); if (o.v > 0.02) { const nx = o.x + Math.sin(o.yaw) * o.v * dt, nz = o.z + Math.cos(o.yaw) * o.v * dt; if (dry(nx, nz) !== null) { o.x = nx; o.z = nz; } else { o.aim = (o.aim ?? o.yaw) + 1.2; if (o.mode === 'walk') o.wait = 0; } }
      for (const m of h.list) if (m !== o) { const ex = o.x - m.x, ez = o.z - m.z, e = Math.hypot(ex, ez), room = A.h * 0.85; if (e < room && e > 0.01) { o.x += ex / e * (room - e) * dt; o.z += ez / e * (room - e) * dt; } }
      o.u += o.clip === 'walk' ? o.v * dt / (c.stride * o.size) : o.clip === 'run' ? o.v * dt / (c.runStride * o.size) : dt / c.seconds(o.clip);
      const l = A.h * 0.4, sx = Math.sin(o.yaw) * l, sz = Math.cos(o.yaw) * l; o.y = H(o.x, o.z); if (d < 200) { const f = H(o.x + sx, o.z + sz), b = H(o.x - sx, o.z - sz); o.y = (f + b) / 2; o.pitch = h.kind === 'penguin' ? 0 : -Math.atan2(f - b, 2 * l); }
    }
    if (h.alarm > 0 && h.list.length) { h.x = h.list.reduce((a, o) => a + o.x, 0) / h.list.length; h.z = h.list.reduce((a, o) => a + o.z, 0) / h.list.length; } else { h.x += Math.sin(h.aim) * 0.12 * dt; h.z += Math.cos(h.aim) * 0.12 * dt; }
    if (close > 700) h.over = true;
  }
  const drop = (h) => { for (const o of h.list) h.crowd.list.splice(h.crowd.list.indexOf(o), 1); herds.splice(herds.indexOf(h), 1); };
  const paved = (x, z, more = 0.4) => !!W && !!W.at(x, z, more, (e) => e.cls !== 16);

  const ready = waysFor(spec)?.then((w) => { if (gone || !w) return; lift(w); W = w; W.sag = (x, z) => wet(x - ox, z - oz) - water; }) ?? null;
  let props = [], propsAt = null, parked = [], wrecks = null, rammedAt = -1e9, was = null, q = null, homeNow = true, first = true, herdless = true; const moved = new Set(), crashed = [], lit = [];
  const site3 = (p) => ({ x: p.x - ox, y: p.y, z: p.z - oz });
  const live3 = () => (homeNow ? people.filter((p) => !p.stone) : []);
  function build() {
    fleet = createFleet({ low, cloudU, shadows }); bridge(); if (typeof document !== 'undefined') { paving = createPaving(W, low ? 1024 : 2048, low ? null : (x, z, r) => drivesIn(at.place, x, z, r)); roadside = createRoadside({ ways: W, H: HW, place: at.place, low, cloudU, shadows }); town.add(roadside.group); }
    traffic = createTraffic({ ways: W, H: HW, water, cars: FEW[low ? 0 : 1], reach: 600, seed, sag: (x, z) => wet(x - ox, z - oz) - water }); town.add(fleet.group);
    wrecks = createWrecks({ ground: (x, z, y) => { const d = bridges.deck(x, z, y); return typeof d === 'number' ? Math.max(d, HW(x, z)) : HW(x, z); }, water, walls: collide ? (p, r) => { const w = { x: p.x - ox, y: p.y, z: p.z - oz }; collide(w, r); p.x = w.x + ox; p.z = w.z + oz; } : () => {},
      posts: (x, z, y) => [...(bridges.deck(x, z, y) === null ? [] : bridges.rails(x, z, 5, y)), ...(roadside?.rails(x, z, 5, y) ?? [])], others: () => [...traffic.cars, ...parked, ...traffic.trains.flatMap((T) => T.cars.map((c) => ({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, L: c.l, W: 2.6, firm: true, vx: Math.sin(c.yaw) * T.v * (c.flip ? -1 : 1), vz: Math.cos(c.yaw) * T.v * (c.flip ? -1 : 1) })))],
      freed(o) { traffic.drop(o); const i = parked.indexOf(o); if (i >= 0) { parked.splice(i, 1); moved.add(o.spot); o.was = 'parked'; } }, event: (e) => crashed.push(e) });
  }
  // after a crash: whoever drove gets out unhurt and has something to say
  function aftermath() {
    for (const e of crashed.splice(0)) {
      if (e.what === 'splash') notes.push(line('splash')); if (e.what !== 'rest' || e.o.was === 'parked' || e.wet) continue; const o = e.o, a = o.yaw + Math.PI / 2, d = BUILT[o.kind].W / 2 + 0.9, x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d;
      if (Math.hypot(x - q.x, z - q.z) < 90) stander(x, z, a + Math.PI, ['chat', 'stand', 'photo'], { says: 'crash', leaves: 50 + rnd() * 40, y: null, heed: 5 });
    }
  }
  function bridge() { bridges?.mesh.removeFromParent(); bridges?.dispose(); bridges = createBridges({ ways: W, H: HW, water, low, cloudU, shadows, x: q.x, z: q.z }); bridgesAt = { x: q.x, z: q.z }; town.add(bridges.mesh); }
  let bridgesAt = null, settled = false;
  return {
    group, town, ready, get paving() { return paving; }, get traffic() { return traffic; }, get lamps() { return homeNow ? lit : []; }, people, herds, get bridges() { return bridges; }, get ways() { return W; },
    // me: { x, y, z, yaw } in the site's metres; ship: where it stands or null; speed: of the rover, m/s; home: is the mapped
    // place around; light: its speed, where it is slow (nothing goes faster, and a runner sees what is behind). Returns a message or null
    update(dt, me, { H: ground, waterAt, eye, gaze = null, ship = null, speed = 0, home: isHome = true, day: d = 1, light = 0 }) {
      dt = Math.min(dt, 0.1); t += dt; H = ground; wet = waterAt; homeNow = isHome && !!W; town.visible = homeNow; const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
      q = { x: me.x + ox, z: me.z + oz, y: me.y, sx: me.x, sz: me.z, dx: fx, dz: fz, yaw: Math.atan2(fx, fz), driving: speed > 0 || me.driving, fast: Math.abs(speed) };
      if (homeNow) {
        if (!traffic) build(); if (Math.hypot(q.x - bridgesAt.x, q.z - bridgesAt.z) > (LEAN ? 1200 : 2500)) bridge(); if (!settled && Math.hypot(q.x - at.place.start.x, q.z + at.place.start.y) < 4000) { settled = true; settle(); }
        const look = { x: eye.x + ox, y: eye.y, z: eye.z + oz, dx: gaze?.x ?? fx, dz: gaze?.z ?? fz };
        const blocks = [{ x: q.x, z: q.z, y: q.y, r: me.driving ? 1.6 : 0.5, me: true }]; if (ship) blocks.push({ x: ship.x + ox, z: ship.z + oz, y: ship.y, r: 3 }); for (const o of wrecks.list) blocks.push({ x: o.x, z: o.z, y: o.y, r: BUILT[o.kind].L * 0.35, wreck: true });
        const quick = was ? Math.hypot(q.x - was.x, q.z - was.z) / Math.max(dt, 1e-3) : 0; stride = quick < 12 && !me.driving ? { x: (q.x - was?.x) / dt || 0, z: (q.z - was?.z) / dt || 0 } : { x: 0, z: 0 }; was = { x: q.x, z: q.z };
        roadside?.update(q.x, q.z); traffic.limit = light ? 0.8 * light : Infinity; traffic.update(dt, q, blocks); wrecks.update(dt, q); aftermath(); for (const o of traffic.cars) if (o.held?.me && o.waits > 1.5 && !(o.honked > t)) { o.honked = t + 14; notes.push(line('car')); }
        const want = Math.round((low ? 8 : 80) * density); for (let i = first ? 200 : 2, n; i-- > 0 && (n = people.reduce((a, p) => a + (p.mode === 'walk'), 0)) < want;) stroller(q, first);
        gather(dt, ship && { x: ship.x + ox, z: ship.z + oz }); if (q.fast > 5) for (const p of people) if (Math.hypot(p.x - q.x, p.z - q.z) < 7) flee(p, q.x, q.z);
        for (const p of [...people]) { live(p, dt, q); if (p.over) dismiss(p); }
        // only what can be seen (or throws a shadow into the picture); far cars with fewer corners
        const L = Math.hypot(look.dx, look.dz) || 1, seen = (x, z, r = 0) => { const ex = x - look.x, ez = z - look.z, e = Math.hypot(ex, ez); return e < (light ? 420 : 45) + r || (ex * look.dx + ez * look.dz) / L > 0.25 * e - r; };
        const car = (k, ...a) => { if (seen(a[0], a[2])) fleet.put(CARS.has(k) && Math.hypot(a[0] - look.x, a[2] - look.z) > 60 ? `${k}:far` : k, ...a); };
        fleet.begin(); for (const o of traffic.cars) if (!o.under) car(o.kind, o.x, o.y, o.z, o.yaw, o.pitch, 0, o.paint, o.second, o.rolled); for (const o of parked) car(o.kind, o.x, o.y, o.z, o.yaw, o.pitch, 0, o.paint, o.second, 0); for (const o of wrecks.list) car(o.kind, o.x, o.y, o.z, o.yaw, o.pitch, o.roll, o.paint, CARS.has(o.kind) ? DARK : o.second, o.rolled, o.dent); for (const T of traffic.trains) for (const c of T.cars) if (!c.under && seen(c.x, c.z, 15)) fleet.put(c.kind, c.x, c.y + (T.rail ? 0.02 : 0.15), c.z, c.yaw, c.pitch, 0, c.paint, c.second, c.rolled); for (const o of traffic.ships) if (seen(o.x, o.z, 60)) fleet.put(o.kind, o.x, o.y, o.z, o.yaw, 0, o.roll, o.paint, o.second);
        for (const p of people) if (p.bike) fleet.put('bike', p.x, p.y, p.z, p.yaw, p.pitch ?? 0, 0, p.top, p.low, p.rolled);
        if (!low) { furnish(); for (const s of props) { car(...s); } pools(); } if (day < 0.5) for (const o of traffic.cars) if (Math.hypot(o.x - look.x, o.z - look.z) < 350 && seen(o.x, o.z, 20)) fleet.put('beam', o.x + Math.sin(o.yaw) * o.L * 0.5, o.y + 0.14, o.z + Math.cos(o.yaw) * o.L * 0.5, o.yaw, o.pitch); for (const s of things) { s[2] ??= HW(s[1], s[3]); if (Math.hypot(s[1] - q.x, s[3] - q.z) < 400) fleet.put(s[0], s[1], s[2], s[3], s[4], 0, 0, s[5]); } fleet.end();
        for (const c of crowds.values()) if (c.home) c.draw(look, 420);
      }
      if (site() && herds.length < herdMax && (herdless || rnd() < dt * 0.5)) { herd(q, herdless); herdless = false; }
      for (const h of [...herds]) { roam(h, dt, q); if (h.over) drop(h); } for (const c of crowds.values()) if (!c.home) c.draw(eye, 900);
      if (!low) { birds ??= createBirds({ cloudU, n: 16, polar: Math.abs(site()?.lat ?? 0) > 60 }); if (!birds.group.parent) group.add(birds.group); birds.update(dt, me, H, day); }
      if (homeNow) first = false; return notes.shift() ?? null;
    },
    // the ground's picture of the streets, centred on where one is. → has it changed?
    pave(renderer) { return !!paving && homeNow && paving.follow(renderer, q.x, q.z); },
    // drives: do those of the gardens count, too?
    paved: (x, z, more, drives = true) => paved(x + ox, z + oz, more) || (drives && !low && !!at && driveAt(at.place, x + ox, z + oz, more)),
    deck: (x, z, y) => (homeNow && bridges ? bridges.deck(x + ox, z + oz, y) : null),
    setDay(d) { day = d; fleet?.setDay(d); for (const c of crowds.values()) if (c.home) c.setDay(d); },
    setDensity(k) { density = k; if (traffic) traffic.size = Math.round(FEW[low ? 0 : 1] * k); },
    // Somebody on the old bridge who looks at the Sun (sun: the way there), for the light that arrives (galaxy/photon-view.js). → where the right eye is and the ground
    // under it, or null as long as they are not drawn yet; late: rather roughly than not at all
    tourist(sun, late = false) {
      if (!homeNow || !W || !bridges?.old) return null; const yaw = Math.atan2(sun[0], sun[2]);
      if (!gazer || !people.includes(gazer)) { const o = bridges.old, l = Math.hypot(sun[0], sun[2]) || 1, X = sun[0] / l, Z = sun[2] / l, stands = [...bridges.statues, ...W.lamps, ...people.filter((q) => q.deck !== undefined)];
        const room = (v) => { const k = along(o, o.len * v, {}); let free = 2.5; for (const q of stands) { const a = q.x - k.x, b = q.z - k.z, f = a * X + b * Z; if (f > -1.5 && f < 10) free = Math.min(free, Math.abs(a * Z - b * X)); } return free - 2 * Math.abs(v - 0.5); };      // not behind a saint or a lamp
        let best = 0.5; for (let v = 0.25; v < 0.75; v += 0.01) if (room(v) > room(best)) best = v; const k = along(o, o.len * best, {}), s = k.dx * sun[2] - k.dz * sun[0] > 0 ? 1.7 : -1.7; gazer = stander(k.x - k.dz * s, k.z + k.dx * s, yaw, ['stand'], { y: k.y, deck: k.y, says: 'sun' }); }
      gazer.yaw = gazer.face = yaw; if (gazer.clip === 'stand') gazer.u = 0.015 * (1 + Math.sin(t)); const e = gazer.crowd.eye?.(gazer) ?? null; if (!e && !low && !late) return null;
      const [x, y, z] = e?.at ?? [0.032, 1.63, 0.1], c = Math.cos(yaw), n = Math.sin(yaw), k = gazer.size; return { dark: !!e?.dark, eye: [gazer.x - ox + k * (x * c + z * n), gazer.y + k * y, gazer.z - oz + k * (z * c - x * n)], feet: [gazer.x - ox, gazer.y, gazer.z - oz] };
    },
    // who one could talk to or look at from p, within r metres
    near(p, r = 3.2) {
      let best = null, bd = r; for (const o of live3()) { const d = Math.hypot(o.x - ox - p.x, o.z - oz - p.z); if (d < bd && Math.abs(o.y - p.y) < 2.2) { bd = d; best = { kind: 'person', o, ...site3(o) }; } }
      bd = Math.max(bd, 0); if (best) return best; let bh = r + 5; for (const h of herds) for (const o of h.list) { const d = Math.hypot(o.x - p.x, o.z - p.z) - h.A.h; if (d < bh) { bh = d; best = { kind: 'animal', o, h, x: o.x, y: o.y, z: o.z }; } } return best;
    },
    talk(w) {
      const o = w.o; if (w.kind === 'animal') { const A = w.h.A; return `${A.label} (${A.latin}): about ${A.massKg.toLocaleString('en')} kg, up to ${A.runKmh} km/h. It ${A.fact}. ${PASTIME[w.h.kind] ?? ''}`; }
      o.heed = 6; if (o.mode === 'walk' && !o.bike) { o.pause = 4.5; o.greeted = true; o.crowd.play(o, 'chat'); } return line(o.mode === 'flee' ? 'flee' : o.says);
    },
    // the first person, animal or vehicle that a ray meets before best: { t, kind, ref }
    raycast(ray, best) {
      let out = null; const O = ray.origin, D = ray.direction, ball = (x, y, z, r, hit) => { const ex = x - O.x, ey = y - O.y, ez = z - O.z, b = ex * D.x + ey * D.y + ez * D.z, c = ex * ex + ey * ey + ez * ez - b * b; if (b > 0 && c < r * r) { const k = b - Math.sqrt(r * r - c); if (k < best && k > 0) { best = k; out = { t: k, ...hit }; } } };
      for (const o of live3()) for (const y of [0.45, 1.0, 1.55]) ball(o.x - ox, o.y + y, o.z - oz, 0.34, { kind: 'person', ref: o }); for (const h of herds) for (const o of h.list) for (const s of [-0.35, 0, 0.35]) ball(o.x + Math.sin(o.yaw) * h.A.h * s, o.y + h.A.h * 0.7 * o.size, o.z + Math.cos(o.yaw) * h.A.h * s, h.A.h * 0.36 * o.size, { kind: 'animal', ref: o });
      if (homeNow && traffic) { const all = allCars().map((o) => [o, o.L]).concat(traffic.trains.flatMap((T) => T.cars.map((c) => [c, c.l]))); for (const [o, L] of all) { const n = Math.ceil(L / 2.4); for (let k = 0; k < n; k++) { const s = (k + 0.5 - n / 2) * 2.2; ball(o.x - ox + Math.sin(o.yaw) * s, o.y + (L > 6 ? 1.7 : 0.8), o.z - oz + Math.cos(o.yaw) * s, L > 6 ? 1.6 : 0.95, { kind: 'vehicle', ref: o }); } } }
      return out;
    },
    // nobody is hurt on Earth: what happens instead
    shot(hit, p) { this.scare(p, 30); if (hit.kind === 'vehicle' && hit.ref.kind in BUILT) { const o = hit.ref, a = Math.atan2(o.x - q.x, o.z - q.z); wrecks.hit(o, [Math.sin(a), 0.3, Math.cos(a)], [p.x + ox, p.y, p.z + oz], 3 * Math.min(1, 1500 / BUILT[o.kind].m), 'laser'); } return hit.kind === 'vehicle' ? pick(ZAPPED_CAR) : hit.kind === 'person' ? pick(ZAPPED) : pick(ZAPPED_ANIMAL).replace('{a}', hit.ref.herd.A.label.toLowerCase()); },
    scare(p, r) { for (const o of live3()) if (Math.hypot(o.x - ox - p.x, o.z - oz - p.z) < r) flee(o, p.x + ox, p.z + oz); for (const h of herds) if (Math.hypot(h.x - p.x, h.z - p.z) < r + h.R + 25) { h.alarm = 7; h.from = { x: p.x, z: p.z }; } },
    // the cars near by: the rover knocks them away (yields in car-physics.js)
    // y: how high the rover is; on a bridge its parapets count, too
    solids(x, z, reach, y = -1e9) {
      if (!homeNow || !traffic) return []; const out = [], here = (p) => [p[0] + ox, p[1], p[2] + oz];
      for (const o of allCars()) if (Math.hypot(o.x - ox - x, o.z - oz - z) < reach + 8) { const B = BUILT[o.kind], Y = wrecks.yields(o); out.push({ get x() { return o.x - ox; }, get z() { return o.z - oz; }, hx: B.L / 2, hz: B.W / 2, get c() { return Math.sin(o.yaw); }, get s() { return Math.cos(o.yaw); }, get top() { return o.y + (o.body ? Math.max(1, B.H * Math.abs(o.body.M[4])) : B.H); }, get low() { return o.y - 0.6; }, what: 'car', ref: o, alive: () => !o.gone, yields: { speed: (n, p) => Y.speed(n, here(p)), give: (n, p) => Y.give(n, here(p)), move: Y.move, knock: (n, p, j, v) => Y.knock(n, here(p), j, v) } }); }
      out.push(...[...(bridges?.rails(x + ox, z + oz, reach, y) ?? []), ...(roadside?.rails(x + ox, z + oz, reach, y) ?? [])].map((r) => ({ ...r, x: r.x - ox, z: r.z - oz }))); return out; },
    // one cannot walk through a car, or through a cow
    push(p) {
      if (homeNow && traffic) for (const o of allCars()) {
        const dx = p.x - o.x + ox, dz = p.z - o.z + oz, C = BUILT[o.kind]; if (Math.abs(dx) + Math.abs(dz) > 14 || p.y > o.y + 3) continue; const s = Math.sin(o.yaw), c = Math.cos(o.yaw), f = dx * s + dz * c, r = dx * c - dz * s, A = C.L / 2 + 0.3, B = C.W / 2 + 0.3; if (Math.abs(f) >= A || Math.abs(r) >= B) continue;
        const side = B - Math.abs(r) < A - Math.abs(f), nx = side ? c * Math.sign(r || 1) : s * Math.sign(f || 1), nz = side ? -s * Math.sign(r || 1) : c * Math.sign(f || 1), m = side ? B - Math.abs(r) : A - Math.abs(f), into = -(stride.x * nx + stride.z * nz); p.x += nx * m; p.z += nz * m;
        // run into one, and the suit's joints (invented) do the rest: a body check
        if (into > 2.4 && t > checked) { checked = t + 0.7; wrecks.hit(o, [-nx, 0.12, -nz], [p.x + ox, p.y + 0.8, p.z + oz], Math.min(7, 1.5 * into) * Math.min(1, 2400 / C.m), 'shoulder'); bang(o, 'check'); }
      }
      for (const o of live3()) if (Math.abs(o.x - ox - p.x) < 0.5 && Math.abs(o.y - p.y) < 1.5) { const dx = p.x - o.x + ox, dz = p.z - o.z + oz, d = Math.hypot(dx, dz); if (d < 0.42 && d > 0.001) { p.x += dx / d * (0.42 - d); p.z += dz / d * (0.42 - d); } }
      for (const h of herds) for (const o of h.list) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), r = h.A.h * 0.32 + 0.3; if (d < r && d > 0.001) { p.x += dx / d * (r - d); p.z += dz / d * (r - d); } }
    },
    // the ground's frame has been hung up anew in this place: x and z stay what they are, heights change by d(x, z)
    level(d) {
      town.position.set(-ox, 0, -oz); town.quaternion.identity(); town.updateMatrixWorld(true); if (!traffic) return; const D = (x, z) => d(x - ox, z - oz);
      lift(W, D); roadside?.renew(); bridge(); propsAt = null; for (const s of things) if (s[2] !== null) s[2] += D(s[1], s[3]); for (const p of people) { const e = D(p.x, p.z); if (p.y !== null) p.y += e; if (p.deck !== undefined) p.deck += e; }
      for (const o of [...traffic.cars, ...traffic.trains.flatMap((T) => T.cars)]) o.y += D(o.x, o.z);
      wrecks.level(D);
    },
    // other ground coordinates (surface.js, reframe): m: rows of the matrix, turned: by how much
    carry(m, turned) { for (const h of herds) { const go = (o) => { const x = o.x, y = o.y ?? 0, z = o.z; o.x = m[0][0] * x + m[0][1] * y + m[0][2] * z + m[0][3]; o.z = m[2][0] * x + m[2][1] * y + m[2][2] * z + m[2][3]; }; go(h); if (h.from) go(h.from); h.aim += turned; for (const o of h.list) { go(o); o.yaw += turned; if (o.to) go(o.to); if (o.aim !== undefined) o.aim += turned; } } birds?.carry(m); },
    around() { const out = live3().map((o, i) => ({ what: 'person', id: `person-${i}`, p: site3(o) })); for (const h of herds) h.list.forEach((o, i) => out.push({ what: 'animal', id: `${h.kind}-${i}`, name: h.A.label, p: o })); if (homeNow) allCars().filter((o) => Math.hypot(o.x - q.x, o.z - q.z) < 300).forEach((o) => out.push({ what: 'car', id: `car-${o.id}`, name: o.kind, p: site3(o) })); return out; },
    // the rover has hit one: what somebody says about it
    rammed(o) { bang(o); },
    get cars() { return allCars(); }, get wrecks() { return wrecks; },
    dispose() { gone = true; for (const c of crowds.values()) c.dispose(); fleet?.dispose(); bridges?.dispose(); paving?.dispose(); roadside?.dispose(); birds?.dispose(); },
  };

  function allCars() { return traffic ? [...traffic.cars, ...parked, ...wrecks.list] : []; }
  function bang(o, how) { if (t - rammedAt < 5) return; rammedAt = t; notes.length = 0; notes.push(line(how ?? (o.was === 'parked' ? 'parked' : 'rammed'))); }
  // the lamps that are on: the nearest light their surroundings (lamps.js), of the others one sees only the patch on the ground
  function pools() {
    lit.length = 0; if (day >= 0.5) return; const on = []; for (const s of [...props, ...things]) if (s[0] === 'lamp' && Math.hypot(s[1] - q.x, s[3] - q.z) < 400) { s[2] ??= HW(s[1], s[3]); on.push({ x: s[1], y: s[2] + 4.8, z: s[3] }); }
    lit.push(...nearestLamps(on, { x: q.x + 12 * q.dx, z: q.z + 12 * q.dz }, low || LEAN ? 0 : (HIGH ? 12 : 7) >> (density > 0.7 ? 0 : 1))); const by = new Map(lit.map((l) => [l.lamp, l.k]));
    for (const l of on) { const k = LEAN ? 3 : 1 - (by.get(l) ?? 0); if (k > 0) fleet.put('pool', l.x, l.y - 4.68, l.z, 0, 0, 0, [k, k, k]); }
  }
  // a lamp of the map beside or on a bridge, with no street under it, stands on the bridge, just inside the parapet
  function onBridge(l) {
    if (W.at(l.x, l.z, 1.5)) return null; const g = floor(l.x, l.z), o = {};
    for (const e of W.near(l.x, l.z, 16, (k) => k.flags & BRIDGE && k.y)) {
      const n = nearest(e, l.x, l.z), half = deckHalf(e); if (n.d > half + 3) continue; along(e, n.s, o); if (o.y < g + 0.8) continue;
      const k = (l.x - o.x) * -o.dz + (l.z - o.z) * o.dx < 0 ? -1 : 1, w = k * Math.max(0.3, half - 0.3); return [o.x - o.dz * w, o.y, o.z + o.dx * w];
    }
    return null;
  }
  // lamps and benches of the map, close by
  function furnish() {
    if (propsAt && Math.hypot(propsAt.x - q.x, propsAt.z - q.z) < 60) return; propsAt = { x: q.x, z: q.z }; props = []; parked = []; const near = (s) => Math.hypot(s.x - q.x, s.z - q.z) < 320;
    for (const s of W.lamps) if (near(s)) props.push(['lamp', ...(onBridge(s) ?? [s.x, floor(s.x, s.z), s.z]), 0]);
    // a few parked cars, along streets where people live (made up, but always the same ones). One that has been knocked away does not come back
    const o = {}, spots = []; for (const e of W.near(q.x, q.z, 260, (k) => k.cls >= 3 && k.cls < 8 && !(k.flags & (BRIDGE | TUNNEL)) && k.len > 25)) for (const side of [-1, 1]) for (let s = 9, k = 0; s < e.len - 9; s += 6.3, k++) {
      const h = Math.abs(Math.sin(e.id * 12.9 + k * 78.2 + side * 3.7) * 43758.5) % 1; if (h > 0.012 || moved.has(`${e.id}:${side}:${k}`)) continue; along(e, s, o); const off = side * (e.width / 2 + 0.95), x = o.x - o.dz * off, z = o.z + o.dx * off; if (Math.hypot(x - q.x, z - q.z) > 280 || at.built(x - ox, z - oz) || W.at(x, z, 0.6, (g) => g !== e && g.cls < 11)) continue; spots.push({ h, spot: `${e.id}:${side}:${k}`, x, z, dx: o.dx, dz: o.dz, side });
    }
    for (const { h, spot, x, z, dx, dz, side } of spots.sort((a, b) => a.h - b.h).slice(0, PARKED)) {
      const u = (h * 9973) % 1, kind = u < 0.4 ? 'hatch' : u < 0.65 ? 'estate' : u < 0.92 ? 'suv' : 'van', f = HW(x + dx * 1.3, z + dz * 1.3), b = HW(x - dx * 1.3, z - dz * 1.3);
      parked.push({ kind, spot, x, z, y: (f + b) / 2, yaw: Math.atan2(dx, dz) + (side > 0 ? 0 : Math.PI), pitch: Math.atan2(b - f, 2.6) * (side > 0 ? 1 : -1), roll: 0, L: SHAPES[kind].L, v: 0, paint: PAINTS[Math.floor(u * 997) % PAINTS.length], second: DARK, id: spot });
    }
    for (const s of W.benches) if (near(s)) { const e = W.near(s.x, s.z, 12, (k) => k.cls < 15).map((k) => ({ k, ...nearest(k, s.x, s.z) })).sort((a, b) => a.d - b.d)[0], a = e ? along(e.k, e.s, {}) : null, yaw = a ? Math.atan2(a.x - s.x, a.z - s.z) : 0; props.push(['bench', s.x, floor(s.x, s.z), s.z, yaw]); if (!s.asked) { s.asked = true; if (rnd() < 0.3) stander(s.x, s.z, yaw, ['sit'], { says: 'sit' }); } }
  }
}
