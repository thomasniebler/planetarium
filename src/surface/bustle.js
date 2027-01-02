// The life on the streets of a city world: people of several kinds on the pavements, plazas and boulevards, markets, fountains,
// playgrounds and freight yards on the blocks without a building, shops along the walls. What is where: bustle-plan.js, the
// models: bustle-kit.js, the people: folk-crowd.js, the words: bustle-words.js. Where somebody is follows from the clock, as
// with the cars (city-streets.js): everybody meets the same people at the same corner. All of it invented.
import * as THREE from 'three';
import { hash, smooth } from './noise.js';
import { BLOCK } from './city.js';
import { createBustlePlan, tread, along, THINGS } from './bustle-plan.js';
import { createKit, CANDY, POLES } from './bustle-kit.js';
import { createFolkCrowd } from './folk-crowd.js';
import { nearestLamps } from './lamps.js';
import { raySphere } from './creatures.js';
import { SHOPS, SELLS, PASSING, PARENT, CHILD, DOCKER, FLED, marketName } from './bustle-words.js';

const PLAIN = 75, AWAY = 90;                                     // m from where one sees the plainer models; s until somebody who was shot is back
const GUESTS = ['pip', 'murrak', 'lantern', 'ool', 'myco'], PLAN = { lantern: 'person' };      // who travels; the people → its body
// what they wear: every colour there is, dark enough for the sun
const DYES = [[0.5, 0.03, 0.05], [0.62, 0.2, 0.02], [0.6, 0.42, 0.04], [0.05, 0.34, 0.12], [0.02, 0.36, 0.4], [0.04, 0.12, 0.52], [0.26, 0.05, 0.5], [0.6, 0.08, 0.32], [0.5, 0.48, 0.42], [0.05, 0.06, 0.09]];
const PAINT = CANDY.map((c) => c.map((v) => 0.02 + 0.42 * v));      // (wood and doors of the shops: deeper than their canopies)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// kin: the spec whose people live here; local: their id (peoples.js)
export function createBustle({ kin, local, city, hf, low, lean = false, shadows, atmoU, cloudU, clock = () => Date.now() / 1000 }) {
  const { map } = city, B = map.boroughs, ground = (A, x, z) => hf.field.height(B.spot(A, x, z), 0), plan = createBustlePlan({ B, city, ground }), kit = createKit({ low, shadows, names: SHOPS }), { group } = kit;
  const spare = low || lean, REACH = spare ? 75 : 150, LOTS = spare ? 150 : 260, FRONTS = spare ? 95 : 180, MAX = low ? 28 : lean ? 40 : 110, night = { value: 0 };
  const people = [local, ...GUESTS.filter((p) => p !== local).slice(0, spare ? 1 : 2)], crowds = []; let hiring = 0;
  const cells = new Map(), wides = new Map(), faces = new Map(), absent = new Map(); let at = null, work = null, ways = [], stands = [], solids = [], loads = [], lanterns = [], lamps = [], shown = [], dodged = 0;

  // ---- who there is
  function member(id, k, more) {
    const d = (n) => hash(k * 31 + n, id.length * 7 + n * 3, Math.floor(hash(k, 5, [...id].reduce((a, c) => (a * 33 + c.charCodeAt(0)) % 1e6, 7)) * 9e5)), who = d(1) < 0.72 ? 0 : 1 + Math.floor(d(2) * (people.length - 1));
    return { id: `${id}/${k}`, who: Math.min(who, people.length - 1), size: (more.sells ? 0.86 : 1) * (more.child ? 0.5 + 0.12 * d(3) : 0.92 + 0.15 * d(3)), tint: DYES[Math.floor(d(4) * DYES.length)], dice: d(5), dir: d(6) < 0.5 ? 1 : -1, s0: d(7), pace: 0.8 + 0.4 * d(8), late: 0, hold: 0, ox: 0, oz: 0, yaw: null, ...more };
  }
  const staff = (w, id) => { w.members = Array.from({ length: spare ? Math.ceil(w.folk * 0.7) : w.folk }, (_, k) => { const m = member(id, k, { child: w.child }); m.off = (w.amp ?? 0.4) * (0.25 + 0.75 * m.dice); return m; }); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of w.P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } w.mid = [(x0 + x1) / 2, (z0 + z1) / 2]; w.size = Math.hypot(x1 - x0, z1 - z0) / 2; return w; };

  // ---- what there is round about, a little at a time
  function* survey(x, z) {
    at = { x, z, version: city.version, b: null, frame: hf.frame }; const keep = new Set(), todo = [];
    for (const A of map.near(x, z, LOTS + 2200)) {
      const [cx, cz] = map.into(A, x, z), i0 = Math.floor(cx / BLOCK), j0 = Math.floor(cz / BLOCK), n = Math.ceil(LOTS / BLOCK); if (Math.hypot(cx, cz) > 2100) continue; keep.add(A.id); if (!wides.has(A.id)) todo.push([60, A, null]);
      for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { const d = Math.hypot((i + 0.5) * BLOCK - cx, (j + 0.5) * BLOCK - cz), id = `${A.id}/${i},${j}`; if (d > LOTS + 30) continue; keep.add(id); if (!cells.has(id)) todo.push([d, A, id, i, j]); }
    }
    for (const id of [...cells.keys()]) if (!keep.has(id)) cells.delete(id); for (const id of [...wides.keys()]) if (!keep.has(id)) wides.delete(id); todo.sort((a, b) => a[0] - b[0]);
    for (const [, A, id, i, j] of todo) {
      const G = (a, b) => ground(A, a, b); if (!id) { wides.set(A.id, plan.wide(A).map((w) => staff({ ...tread(w, G), A }, `${A.id}/${w.id}`))); yield; continue; }
      const lot = plan.lot(A, i, j), ring = plan.round(A, i, j), own = []; if (ring?.folk) own.push(staff({ ...tread(ring, G), A }, `${A.id}/${ring.id}`)); lot?.ways.forEach((w, k) => own.push(staff({ ...tread(w, G), A }, `${id}/w${k}`)));
      for (const [k, s] of (lot?.slots ?? []).entries()) Object.assign(s, member(`${id}/s`, k, { ...s, still: true, face: s.yaw, yaw: null, y: ground(A, s.x, s.z), A }));
      cells.set(id, { A, lot, ways: own }); yield;
    }
    faces.clear(); for (const b of city.list) if (Math.hypot(b.x - x, b.z - z) < FRONTS + 40) { faces.set(b, plan.shops(b)); yield; }
    furnish();
  }
  // puts it all down where the frame says
  function furnish() {
    at.frame = hf.frame; kit.begin(); solids = []; loads = []; lanterns = []; ways = [...wides.values()].flat(); stands = []; const turned = (v, q) => (q === 0 ? [v.c, v.s] : q === 1 ? [-v.s, v.c] : q === 2 ? [-v.c, -v.s] : [v.s, -v.c]), tone = (k) => CANDY[Math.floor(k * 7.999)];
    for (const cell of cells.values()) {
      ways.push(...cell.ways); if (!cell.lot) continue; stands.push(...cell.lot.slots); const v = map.view(cell.A);
      for (const o of cell.lot.things) {
        const [x, z] = map.put(cell.A, o.x, o.z), y = o.y + o.up + hf.frame.sag(x, z), [c, s] = turned(v, o.q), a = o.what === 'box' ? PAINT[Math.floor(o.k * 7.999)].map((v) => 1.5 * v) : tone(o.k), b = tone((o.k * 5.3 + 0.37) % 1), T = THINGS[o.what], name = o.what === 'stall' ? o.ware : o.what, far = Math.hypot(x - at.x, z - at.z) > PLAIN && o.what !== 'crane' && o.what !== 'box'; if (!kit.put(name, x, y, z, c, s, a, b, far)) continue;
        if (o.what === 'lights') for (const [u, w] of POLES) lanterns.push({ x: x + c * u - s * w, y: y + 5.4, z: z + s * u + c * w });
        if (o.what === 'basin') kit.put('jets', x, y, z, c, s, a, b, far); if (o.what === 'crane') { const hook = kit.put('load', x, y + 12.8, z, c, s, a, b), box = kit.put('box', x, y + 3.8, z, c, s, a, b); loads.push({ hook, box, x, y, z, c, s, dice: o.k }); for (const e of [-12.5, 12.5]) for (const f of [-7, 7]) solids.push({ x: x + c * e - s * f, z: z + s * e + c * f, hx: 0.7, hz: 0.5, c, s, low: y, top: y + 9, what: 'crane' }); }
        if (T.h) solids.push({ x, z, hx: T.round ?? T.w / 2, hz: T.round ?? T.d / 2, r: T.round, c, s, low: y - 0.5, top: y + T.h, what: o.what });
      }
    }
    for (const [b, list] of faces) { if (!b.alive || b.anim >= 0) continue; const v = map.view(b.A); for (const f of list) { const [x, z] = map.put(b.A, f.x, f.z), y = f.y + hf.frame.sag(x, z), [c, s] = turned(v, f.q), i = Math.floor(f.k * SHOPS.length); kit.put('shop', x, y, z, c, s, CANDY[i % 8], PAINT[(i * 3 + 2) % 8], Math.hypot(x - at.x, z - at.z) > PLAIN); kit.sign(i, x, y, z, c, s); lanterns.push({ x: x - 1.6 * s, y: y + 2.6, z: z + 1.6 * c }); } }
    kit.done(); at.standing = [...faces.keys()].filter((b) => b.alive && b.anim < 0);
  }
  function run(budget) { const t = performance.now(); while (work && performance.now() - t < budget) if (work.next().done) work = null; }
  const talker = (o) => (o.sells ? SELLS[o.sells] : o.child ? CHILD : o.role === 'docker' ? DOCKER : o.role === 'parent' ? PARENT : PASSING);

  // what the camera of the last picture sees, with something to spare for the next one and for shadows that fall into it
  const view = new THREE.Frustum(), vm = new THREE.Matrix4(), ball = new THREE.Sphere();
  function seeing(camera) {
    if (!camera) return null; vm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); view.setFromProjectionMatrix(vm); const e = camera.position;
    return (x, y, z, r) => { const d = Math.hypot(x - e.x, z - e.z); if (d < 14 + r) return true; ball.center.set(x, y, z); ball.radius = r + 3 + 0.12 * d; return view.intersectsSphere(ball); };
  }
  const P = {}, self = {
    group, kit, plan, people, get shown() { return shown; }, get solidsHere() { return solids; }, get busy() { return !!work; }, get crowds() { return crowds; }, get lamps() { return lamps; },
    // the market of the borough one is in: { name, x, y, z } or null
    get market() { const b = city.borough, m = b && city.marketOf(b); if (!m) return null; const [x, z] = map.put(b, (m[0] + 0.5) * BLOCK, (m[1] + 0.5) * BLOCK); return { name: marketName(b), x, y: hf.H(x, z), z }; },
    lay(x, z) { work = survey(x, z); run(Infinity); while (hiring < people.length) hire(); },
    // me: { x, y, z, driving, speed }; eye: where the picture is taken from; camera: if only what it sees shall be drawn
    update(dt, me, eye, light, exposure, others = [], camera = null) {
      const t = clock(); night.value = 0.1 * (1 - light); kit.light(light, exposure, t); dodged = Math.max(0, dodged - dt);
      if (!at || (!work && (Math.hypot(me.x - at.x, me.z - at.z) > 45 || at.version !== city.version))) work = survey(me.x, me.z); else if (at.frame !== hf.frame) { if (work) work = survey(me.x, me.z); furnish(); }
      if (at?.standing?.some((b) => !b.alive || b.anim >= 0)) furnish(); if (work) run(1.2); else if (hiring < people.length) hire();
      lamps = light < 0.5 ? nearestLamps(lanterns, eye, low ? 0 : lean ? 6 : 12) : [];
      for (const l of loads) { const k = 8.5 * Math.sin(t * 0.07 + 6.28 * l.dice), x = l.x + l.c * k, z = l.z + l.s * k; if (l.hook) kit.move(l.hook, x, l.y + 13.3, z, l.c, l.s); if (l.box) kit.move(l.box, x, l.y + 4.1, z, l.c, l.s); }
      const seen = seeing(camera); for (const c of crowds) c.list.length = 0; shown = []; for (const [id, until] of absent) if (until < t) absent.delete(id);
      const add = (o, x, y, z, yaw, clip, u) => {
        const C = crowds[o.who]; if (!C || absent.has(o.id)) return; const d = Math.hypot(x - eye.x, z - eye.z); if (d > REACH) return;
        // they make way for whoever comes too close, and for the rover from further off
        if (d < 40) { let px = 0, pz = 0; if (!o.still) for (const q of [me, ...others]) { const r = q.driving ? 2.4 + 0.25 * Math.abs(q.speed ?? 0) : 0.95, dx = x + o.ox - q.x, dz = z + o.oz - q.z, e = Math.hypot(dx, dz); if (e < r && Math.abs(q.y - y) < 3) { px += dx / (e || 1) * (r - e); pz += dz / (e || 1) * (r - e); if (q.driving && e < 2 && Math.abs(q.speed) > 3) dodged = 1; } } const k = Math.min(1, dt * 7); if (px || pz) { o.ox += px * k; o.oz += pz * k; } else { const back = Math.exp(-dt * 0.9); o.ox *= back; o.oz *= back; } } else o.ox = o.oz = 0;
        o.yaw = o.yaw === null || d > 60 || dt <= 0 ? yaw : o.yaw + Math.max(-5 * dt, Math.min(5 * dt, wrap(yaw - o.yaw))); o.at = { x: x + o.ox, y, z: z + o.oz }; o.h = C.height * o.size; o.far = d;
        if (!seen || seen(o.at.x, y + o.h / 2, o.at.z, o.h)) C.list.push({ x: o.at.x, y, z: o.at.z, yaw: o.yaw, size: o.size * smooth(REACH, REACH - 14, d), clip, u, tint: o.tint, d }); shown.push(o);
      };
      for (const w of ways) {
        const v = map.view(w.A), mx = v.x + v.c * w.mid[0] - v.s * w.mid[1], mz = v.z + v.s * w.mid[0] + v.c * w.mid[1]; if (Math.hypot(mx - eye.x, mz - eye.z) > REACH + w.size) continue;
        for (const o of w.members) {
          const C = crowds[o.who]; if (!C) continue; const speed = C.speed * o.pace * o.size * (o.child ? 1.7 : 1); if (o.hold > 0) { o.hold -= dt; o.late += dt; } else if (o.late > 0) o.late = Math.max(0, o.late - 0.3 * dt);
          const s = o.s0 * w.len * 2 + speed * (t - o.late); along(w, s, o.dir, o.off, P); const x = v.x + v.c * P.x - v.s * P.z, z = v.z + v.s * P.x + v.c * P.z, held = o.hold > 0, yaw = held ? Math.atan2(me.x - x, me.z - z) : Math.atan2(v.c * P.dx - v.s * P.dz, v.s * P.dx + v.c * P.dz);
          add(o, x, P.y + hf.frame.sag(x, z), z, yaw, held ? 'talk' : 'walk', held ? t / C.clips.talk.seconds + o.dice : (s / (C.stride * o.size)) % 1);
        }
      }
      for (const o of stands) {
        const C = crowds[o.who]; if (!C) continue; const [x, z] = map.put(o.A, o.x, o.z), v = map.view(o.A); if (o.hold > 0) o.hold -= dt; const held = o.hold > 0, near = o.sells && Math.hypot(me.x - x, me.z - z) < 6, front = o.face - Math.atan2(v.s, v.c), chat = held || (o.talks && Math.floor(t / 4 + 2 * o.dice) % 2 === 0), yaw = held || near ? Math.atan2(me.x - x, me.z - z) : front, clip = chat ? 'talk' : 'stand';
        if (o.sells) o.front = { x: x + 2.45 * Math.sin(front), y: o.y + hf.frame.sag(x, z), z: z + 2.45 * Math.cos(front) };      // where their customers stand
        const hop = o.hops ? 0.3 + 0.9 * Math.abs(Math.sin(t * (1.9 + 0.5 * o.dice) + 6 * o.dice)) : 0; add(o, x, o.y + hop + hf.frame.sag(x, z), z, o.hops ? t * 0.8 + 6 * o.dice : yaw, clip, (t / C.clips[clip].seconds + o.dice) % 1);
      }
      for (const c of crowds) { if (c.list.length > MAX) c.list.sort((a, b) => a.d - b.d); c.draw(eye); } kit.show(seen);
    },
    get dodged() { return dodged > 0; },
    // who or what one would speak to: a seller from a little further off, but not through the back of the stall, and before whoever is being served
    near(p) { let best = null, m = 1; for (const o of shown) if (o.far < 30 && Math.abs(o.at.y - p.y) < 2) { if (o.sells && (p.x - o.at.x) * (o.front.x - o.at.x) + (p.z - o.at.z) * (o.front.z - o.at.z) < 0) continue; const d = Math.hypot(o.at.x - p.x, o.at.z - p.z) / (o.sells ? 3.3 : 2.3), e = o.sells ? d - 1 : d; if (d < 1 && e < m) { m = e; best = o; } } return best; },
    hint(p) { const o = self.near(p); return o ? (o.sells ? 'E: look at the wares' : 'E: talk') : null; },
    talk(o) { o.hold = 5; o.said = (o.said ?? Math.floor(o.dice * 7)) + 1; const list = talker(o); return list[o.said % list.length]; },
    raycast(ray, max) { let best = null; for (const o of shown) { if (o.far > 120) continue; for (const k of [0.35, 0.75]) { const s = raySphere(ray, { x: o.at.x, y: o.at.y + o.h * k, z: o.at.z }, 0.36 * o.size + 0.05); if (s !== null && s < (best?.t ?? max)) best = { t: s, o }; } } return best; },
    shot(o, pick) { absent.set(o.id, clock() + AWAY); return pick(FLED); },
    // whoever hears a bang stops and looks
    startle(p, r) { for (const o of shown) if (!o.still && Math.hypot(o.at.x - p.x, o.at.z - p.z) < r) o.hold = Math.max(o.hold, 2.5); },
    // things as the rover meets them, and out of them on foot
    solids(x, z, reach) { return solids.filter((o) => Math.hypot(o.x - x, o.z - z) < reach + 12).map((o) => ({ ...o, hx: o.r ? o.r * 0.88 : o.hx, hz: o.r ? o.r * 0.88 : o.hz, alive: () => true })); },
    keep(p) {
      for (const o of solids) {
        const dx = p.x - o.x, dz = p.z - o.z; if (Math.abs(dx) + Math.abs(dz) > 16 || p.y > o.top - 0.05 || p.y < o.low - 1.5) continue;
        if (o.r) { const d = Math.hypot(dx, dz), r = o.r + 0.35; if (d < r) { p.x = o.x + dx / (d || 1) * r; p.z = o.z + dz / (d || 1) * r; } continue; }
        const a = o.c * dx + o.s * dz, b = -o.s * dx + o.c * dz, X = o.hx + 0.35 - Math.abs(a), Z = o.hz + 0.35 - Math.abs(b); if (X <= 0 || Z <= 0) continue; if (X < Z) { const m = X * Math.sign(a || 1); p.x += o.c * m; p.z += o.s * m; } else { const m = Z * Math.sign(b || 1); p.x -= o.s * m; p.z += o.c * m; }
      }
      for (const o of shown) if (o.far < 6 && Math.abs(o.at.y - p.y) < 2) { const dx = p.x - o.at.x, dz = p.z - o.at.z, d = Math.hypot(dx, dz), r = 0.32 + 0.3 * o.size; if (d < r) { p.x = o.at.x + dx / (d || 1) * r; p.z = o.at.z + dz / (d || 1) * r; } }
    },
    // free of things within r?
    free: (x, z, r) => !solids.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r ?? Math.hypot(o.hx, o.hz)) + r),
    hit(ray, max) { let best = null; for (const o of solids) { const X = ray.origin.x - o.x, Z = ray.origin.z - o.z, d = ray.direction; let t0 = 0, t1 = max; for (const [p, v, a, b] of [[o.c * X + o.s * Z, o.c * d.x + o.s * d.z, -o.hx, o.hx], [-o.s * X + o.c * Z, -o.s * d.x + o.c * d.z, -o.hz, o.hz], [ray.origin.y, d.y, o.low, o.top]]) { if (Math.abs(v) < 1e-9) { if (p < a || p > b) t1 = -1; continue; } const q = (a - p) / v, r = (b - p) / v; t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r)); } if (t1 > t0 && t0 > 0 && t0 < (best?.t ?? max)) best = { t: t0, o }; } return best; },
    dispose() { kit.dispose(); for (const c of crowds) c.dispose(); },
  };
  function hire() { const p = people[hiring], c = createFolkCrowd({ kin: hiring ? { ...kin, seed: kin.seed + 91 * hiring } : kin, people: PLAN[p] ?? p, max: MAX, low: spare && low, shadows, atmoU, cloudU, night, nearM: spare ? 9 : 17 }); hiring++; crowds.push(c); group.add(c.group); }
  return self;
}
