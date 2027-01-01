// The spaceport of a borough on a city world: where it stands, and its floor plan as plain data. The model (port.js), the
// walls one runs into, the floors one stands on and the tests all read the same boxes. All of it invented.
// The port's own axes: x to the right, y up from its floor, z towards the plaza (the front door is at +z), metres.
// Nothing in here draws anything.
import { DECK } from './boroughs.js';
import { landmarkOf, LIFT } from './city-landmarks.js';

export const UP = 5.2, SLAB = 0.3, CEIL = UP - SLAB, TOP = 10, FLOOR = 0.12;      // the upper floor, how thick it is, the ceiling below it, the roof; how far the port's floor is above the plaza
export const HALF = 24, DEEP = 13;                                                 // half the building's width and depth
export const SITE = { x: 27, z0: -50, z1: 17 };                                   // the paved ground: the building, and the apron behind it
export const RAMP = { x0: -9.85, x1: -7, z0: 6, z1: -7 };
export const TALL = 40;                                                            // the control tower
const R = 0.35, HEAD = 1.85, CHAMFER = 0.6;

const box = (what, x0, x1, z0, z1, y0, y1) => ({ what, x0, x1, z0, z1, y0, y1 });
const T = 0.15;                                 // half a wall
// a wall along x or along z with openings [from, to, height]
function along(axis, what, at, from, to, y0, y1, gaps = []) {
  const out = [], put = (a, b, lo, hi) => { if (b - a > 0.01 && hi - lo > 0.01) out.push(axis === 'x' ? box(what, a, b, at - T, at + T, lo, hi) : box(what, at - T, at + T, a, b, lo, hi)); }; let a = from;
  for (const [g0, g1, h] of gaps) { put(a, g0, y0, y1); put(g0, g1, y0 + h, y1); a = g1; } put(a, to, y0, y1); return out;
}
export const DOORS = { front: [-3, 3, 4], side: [8, 11.5, 3.2], back: [16.6, 20.4, 3.2] };
export const WALLS = [
  // the front, towards the plaza
  ...along('x', 'glass', DEEP, -HALF, -10, 0, CEIL), ...along('x', 'glass', DEEP, -10, 10, 0, TOP, [DOORS.front]), ...along('x', 'wall', DEEP, 10, HALF, 0, UP), ...along('x', 'glass', DEEP, 10, HALF, UP, TOP),
  // the sides
  ...along('z', 'glass', -HALF, -6, DEEP, 0, CEIL), ...along('z', 'wall', HALF, -DEEP, DEEP, 0, UP), ...along('z', 'glass', HALF, -DEEP, DEEP, UP, TOP),
  // the back, towards the apron
  ...along('x', 'wall', -DEEP, -10, HALF, 0, UP, [DOORS.back]), ...along('x', 'glass', -DEEP, -10, HALF, UP, TOP),
  // staff only: the foot of the tower
  box('block', -HALF, -10, -DEEP, -6, 0, UP),
  // between hall and bar, and between hall and passports
  ...along('z', 'wall', -10, -6, DEEP, 0, UP, [DOORS.side]), ...along('z', 'glass', -10, -DEEP, DEEP, UP, TOP),
  ...along('z', 'wall', 10, -DEEP, DEEP, 0, CEIL, [DOORS.side]), ...along('z', 'glass', 10, -7, DEEP, UP, TOP),
  // the ramp: solid below, a parapet beside it; and the gallery's railing
  ...Array.from({ length: 13 }, (_, k) => box('parapet', RAMP.x1, RAMP.x1 + T, 5 - k, 6 - k, 0, (k + 1) * UP / 13 + 0.95)),
  box('wall', RAMP.x0, RAMP.x1 + T, RAMP.z1 - 0.15, RAMP.z1, 0, CEIL), box('railing', RAMP.x1, 10, -7, -6.88, CEIL, UP + 1.05),
];
// what stands about; what: which thing (port.js). Round ones have a radius r
const round = (what, x, z, r, y0, y1) => ({ what, x, z, r, y0, y1 });
export const THINGS = [
  box('desk', 0.6, 3.4, -4.3, -3.5, 0, 1.25), box('belt', 0.5, 9, -11.6, -8.6, 0, 0.55),
  ...[[5.2, 1.5], [5.2, 4.5], [-7, 12]].map(([x, z]) => box('bench', x, x + 3, z - 0.35, z + 0.35, 0, 0.48)),
  round('tree', 6.7, 9.8, 1.15, 0, 1), round('tree', -4.4, -1.5, 1.15, 0, 1),
  // passports: a counter with a way through beside it, and a rail to queue along
  box('counter', 14.2, HALF - T, -0.5, 0.3, 0, 1.12), box('rail', 13.6, 21, 4.3, 4.4, 0, 1), box('vending', 10.2, 11.2, -6.2, -4.2, 0, 2.1),
  box('gate', 10.4, 10.75, -0.7, 0.5, 0, 2.6), box('gate', 13.5, 13.85, -0.7, 0.5, 0, 2.6),
  // the bar
  box('bar', -22.4, -12, -3.2, -2.5, 0, 1.12), box('shelf', -23, -11.4, -5.9, -5.45, 0, 3.2),
  ...[[-20.6, 3.6], [-14.6, 5], [-20.2, 9.2]].map(([x, z]) => round('table', x, z, 0.55, 0, 1.08)), ...[-21, -19, -17, -15, -13].map((x) => round('stool', x, -1.75, 0.24, 0, 0.76)),
  // upstairs
  round('telescope', 4, -11.2, 0.42, UP, UP + 1.5), box('sofa', 14, 18, 8.6, 9.6, UP, UP + 0.8), box('sofa', 21.6, 22.6, 1, 5, UP, UP + 0.8), ...[[13.2, 0.5], [17, -2], [17, 3.4]].map(([x, z]) => round('plinth', x, z, 0.45, UP, UP + 1)),
  // outside: posts that keep the rovers out of the doors
  ...[-2.4, -0.8, 0.8, 2.4].map((x) => round('post', x, 14.4, 0.13, 0, 0.95)), ...[17.6, 19.4].map((x) => round('post', x, -14.4, 0.13, 0, 0.95)),
];
// the ships on the apron: the ground they take
export const PARKED = [{ kind: 'saucer', x: -14, z: -32, r: 6.2 }, { kind: 'rocket', x: 3, z: -38, r: 3.2 }, { kind: 'hauler', x: 17, z: -31, r: 5.4 }];
const PADS = PARKED.map((p) => round('ship', p.x, p.z, p.r * 0.62, 0, 9));
export const SOLID = [...WALLS, ...THINGS, ...PADS];

export const ROOMS = [
  { id: 'gallery', name: 'the gallery', test: (x, y, z) => y > UP - 0.8 && (z < -7 ? x > -10 : x > 10) }, { id: 'hall', name: 'the hall', test: (x) => x > -10 && x < 10 },
  { id: 'passports', name: 'passport control', test: (x) => x >= 10 }, { id: 'bar', name: 'the bar', test: (x, y, z) => x <= -10 && z > -6 },
];
const within = (x, z) => Math.abs(x) < HALF && Math.abs(z) < DEEP;
export const roomAt = (x, y, z) => (within(x, z) && y > -1 && y < TOP + 1 ? ROOMS.find((r) => r.test(x, y, z)) ?? null : null);

// where one can stop and do something: r: from how near; on the upper floor or not. The words are in port-words.js
export const SPOTS = [
  { id: 'board', x: 2, z: -2.9, r: 2.1, y: 0 }, { id: 'luggage', x: 4.8, z: -7.9, r: 2, y: 0 }, { id: 'passport', x: 18, z: 1.2, r: 2.1, y: 0 }, { id: 'vending', x: 11.8, z: -5.2, r: 1.6, y: 0 },
  { id: 'drink', x: -17, z: -1.6, r: 2.2, y: 0 }, { id: 'telescope', x: 4, z: -10.3, r: 1.7, y: UP }, { id: 'exhibit', x: 15.8, z: 0.7, r: 2.9, y: UP },
];
// who is in there all day: which people, where, which way they look (radians, 0: towards the plaza)
export const GUESTS = [
  { id: 'officer', people: 'murrak', x: 18, z: -1.7, yaw: 0 }, { id: 'keeper', people: 'ool', x: -17, z: -4.2, yaw: 0 },
  { id: 'pip', people: 'pip', x: -19.3, z: 3.2, yaw: 0.9 }, { id: 'myco', people: 'myco', x: -13.2, z: 5.3, yaw: -1.6 }, { id: 'pip', people: 'pip', x: 7.4, z: -7.6, yaw: 2.6 }, { id: 'murrak', people: 'murrak', x: -19.9, z: 10.6, yaw: Math.PI + 0.2 },
];

// ---- floors and walls ----------------------------------------------------------------------------------------------------
export const slope = (z) => UP * Math.min(1, Math.max(0, (RAMP.z0 - z) / (RAMP.z0 - RAMP.z1)));
const upstairs = (x, z) => x > -10 && x < HALF && Math.abs(z) < DEEP && (z < RAMP.z1 || x > 10);
// the floor under somebody at (x, z) whose feet are at height y, or null where the port has none
export function floorOf(x, z, y) {
  if (Math.abs(x) > SITE.x || z < SITE.z0 || z > SITE.z1) return null;
  if (y > UP - 0.9 && upstairs(x, z)) return UP;
  if (x > RAMP.x0 - 0.2 && x < RAMP.x1 + 0.1 && z <= RAMP.z0 && z >= RAMP.z1) return slope(z);
  const rim = Math.min(SITE.x - Math.abs(x), z - SITE.z0, SITE.z1 - z);
  return rim < CHAMFER ? -FLOOR * (1 - rim / CHAMFER) : 0;
}
export const ceilingOf = (x, z, y) => (!within(x, z) ? Infinity : y < UP - 0.9 && (upstairs(x, z) || x < -10) ? CEIL : y < TOP ? TOP - 0.2 : Infinity);
// out of a box or a post again, if somebody at height y is in it: moves p
function push(o, p) {
  if (p.y > o.y1 - 0.12 || p.y + HEAD < o.y0) return false;
  if (o.r) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + R; if (d >= m) return false; p.x = o.x + (d ? dx / d : 1) * m; p.z = o.z + (d ? dz / d : 0) * m; return true; }
  const qx = Math.min(o.x1, Math.max(o.x0, p.x)), qz = Math.min(o.z1, Math.max(o.z0, p.z)), dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
  if (d >= R) return false;
  if (d > 1e-9) { p.x = qx + dx / d * R; p.z = qz + dz / d * R; return true; }
  const w = [p.x - o.x0, o.x1 - p.x, p.z - o.z0, o.z1 - p.z], k = w.indexOf(Math.min(...w));
  if (k === 0) p.x = o.x0 - R; else if (k === 1) p.x = o.x1 + R; else if (k === 2) p.z = o.z0 - R; else p.z = o.z1 + R; return true;
}
// a step from (ox, oz) to p = { x, y, z }, all in the port's axes: in small pieces, for nobody runs through a wall
export function stepIn(p, ox, oz) {
  const X = p.x, Z = p.z, l = Math.hypot(X - ox, Z - oz), n = Math.min(80, Math.max(1, Math.ceil(l / 0.12))), dx = (X - ox) / n, dz = (Z - oz) / n; let hit = false; p.x = ox; p.z = oz;
  for (let k = 0; k < n; k++) { p.x += dx; p.z += dz; for (let j = 0; j < 2; j++) for (const o of SOLID) if (push(o, p)) hit = true; }
  return hit;
}
// how far along a ray (in the port's axes) the first wall is, or null
export function rayIn(o, d, far = Infinity) {
  let best = null;
  for (const b of [...WALLS, box('tower', -20, -15, -12, -7, 0, TALL), box('roof', -10, HALF, -DEEP, DEEP, TOP, TOP + 1.5)]) {
    let t0 = 0, t1 = best ?? far; for (const [p, q, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) { if (Math.abs(q) < 1e-9) { if (p < lo || p > hi) t1 = -1; continue; } const a = (lo - p) / q, c = (hi - p) / q; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); }
    if (t0 < t1) best = t0;
  }
  return best;
}

// ---- where it stands -------------------------------------------------------------------------------------------------------
// the ground from the port's axes to the borough's
const ground = (q, x, z) => [q.x + q.c * x - q.s * z, q.z + q.s * x + q.c * z];
export const intoPort = (q, x, z) => { const dx = x - q.x, dz = z - q.z; return [q.c * dx + q.s * dz, -q.s * dx + q.c * dz]; };
export const outOfPort = ground;
// how far a place in the borough is from the paved ground, m (0: on it)
export function awayFrom(q, x, z) { const [a, b] = intoPort(q, x, z); return Math.hypot(Math.max(0, Math.abs(a) - SITE.x), Math.max(0, SITE.z0 - b, b - SITE.z1)); }
const NEAREST = 90, FURTHEST = 182;
// { x, z: metres from the plaza along the borough's axes, c, s: the way its own x runs }: at the edge of the plaza, its front
// door towards it, clear of the boulevards, the landmark and the lift
export function portOf(boroughs, b) {
  if (b.port !== undefined) return b.port;
  const ways = boroughs.links(b), m = landmarkOf(boroughs, b), lane = DECK + 5, rim = []; for (let k = 0; k <= 8; k++) for (const x of [-SITE.x, SITE.x]) rim.push([x, SITE.z0 + (SITE.z1 - SITE.z0) * k / 8]);
  for (let far = NEAREST; far <= FURTHEST; far += 4) {
    let best = null, room = 0;
    for (let k = 0; k < 120; k++) {
      const a = m.a + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 60, dx = Math.cos(a), dz = Math.sin(a), q = { x: dx * far, z: dz * far, c: -dz, s: dx };      // its z runs back to the plaza
      let free = Math.min(awayFrom(q, m.x, m.z) - 82, awayFrom(q, ...m.lift) - LIFT.r - 6);
      for (const l of ways) {
        if (free <= 0) break; let least = Infinity, sides = 0; for (const [x, z] of rim) { const [p, r] = ground(q, x, z); if (p * l.dir[0] + r * l.dir[1] < -10) { sides |= 4; continue; } const e = l.dir[0] * r - l.dir[1] * p; sides |= e > 0 ? 1 : 2; least = Math.min(least, Math.abs(e)); }
        free = Math.min(free, (sides & 3) === 3 ? 0 : least - lane);
      }
      if (free > room + 0.5) { room = free; best = q; }
    }
    if (best) return (b.port = best);
  }
  return (b.port = null);
}
