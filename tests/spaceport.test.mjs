import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoroughs, DECK } from '../src/surface/boroughs.js';
import { createField } from '../src/surface/field.js';
import { createFrame } from '../src/surface/frame.js';
import { placeUnder } from '../src/surface/travel.js';
import { createCity } from '../src/surface/city.js';
import { landmarkOf, LIFT } from '../src/surface/city-landmarks.js';
import { atmosphereUniforms } from '../src/surface/atmosphere.js';
import { portOf, awayFrom, intoPort, outOfPort, floorOf, ceilingOf, stepIn, rayIn, roomAt, slope, SITE, SOLID, SPOTS, GUESTS, UP, CEIL, TOP, RAMP, PARKED } from '../src/surface/port-plan.js';
import { portName, delay, seen, WORDS, HINTS } from '../src/surface/port-words.js';
import { createWays } from '../src/surface/street-ways.js';
import { listOf } from '../src/game/departures.js';

const R = 7e6, SEED = 40307, unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, B = createBoroughs(SEED, R), HOME = B.where(unit([1, 0.3, 0.2])).b;

test('every borough gets a port beside its plaza, clear of boulevards, landmark and lift, always the same one', () => {
  const C = createBoroughs(SEED, R); let n = 0;
  for (const at of [[1, 0.3, 0.2], [-1, 1, -1], [0, 1, 0.02]]) for (const b of B.near(unit(at), 14000)) {
    const q = portOf(B, b), m = landmarkOf(B, b); assert.ok(q, b.id); n++; assert.ok(Math.hypot(q.x, q.z) < 185); assert.deepEqual(q, portOf(C, C.where(b.u).b));
    assert.ok(awayFrom(q, m.x, m.z) > 80 && awayFrom(q, ...m.lift) > LIFT.r + 5 && awayFrom(q, 0, 0) > 45);
    const [px, pz] = intoPort(q, 0, 0); assert.ok(Math.abs(px) < 1e-6 && pz > 0, 'the front door looks at the plaza');
    for (const l of B.links(b)) for (let d = 0; d < 400; d += 4) for (const e of [-DECK, 0, DECK]) assert.ok(awayFrom(q, l.dir[0] * d - l.dir[1] * e, l.dir[1] * d + l.dir[0] * e) > 0, 'on a boulevard');
  }
  assert.ok(n > 60);
});

// somebody who walks straight from point to point, in steps as long as at 10 pictures a second
function walk(p, points, step = 0.57) {
  const rooms = new Set();
  for (const [x, z] of points) for (let k = 0; ; k++) {
    const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz); if (l < 0.3) break; assert.ok(k < 400, `stuck at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)} on the way to ${x}, ${z}`);
    const ox = p.x, oz = p.z, s = Math.min(1, step / l); p.x += dx * s; p.z += dz * s; stepIn(p, ox, oz); const f = floorOf(p.x, p.z, p.y); assert.ok(f !== null && Math.abs(f - p.y) < 0.45, `a fall from ${p.y.toFixed(2)} to ${f} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    p.y = f; const r = roomAt(p.x, p.y + 0.5, p.z); if (r) rooms.add(r.id);
  }
  return rooms;
}
test('one walks through all four rooms and out onto the apron, up the ramp and down again', () => {
  for (const step of [0.05, 0.57, 0.95]) {
    const p = { x: 0, y: 0, z: 16.5 };
    const rooms = walk(p, [[0, 10], [0, 7], [-8.4, 9], [-11.5, 9.6], [-17, 0.4], [-11.5, 9.6], [-8.4, 8.5], [-8.4, 6], [-8.4, -8.5], [0, -9.5], [12, -9.5], [12.5, 7], [12.5, 11.5], [12.5, 7], [12, -9.5], [0, -9.5], [-8.4, -8.8], [-8.4, 7], [0, 7], [8.7, 8], [11.6, 9.7], [12.1, 3], [12.1, -3], [18.5, -8], [18.5, -15.5], [9, -26]], step);
    assert.deepEqual([...rooms].sort(), ['bar', 'gallery', 'hall', 'passports']); assert.ok(p.z < -25 && Math.abs(p.y) < 1e-9);
  }
});
test('nobody gets through a wall, however fast; nobody stays in one', () => {
  let s = 7; const dice = () => (s = s * 16807 % 2147483647) / 2147483647;
  const area = (x, z, y) => roomAt(x, y + 0.5, z)?.id ?? 'out', doors = [[0, 13], [-10, 9.75], [10, 9.75], [18.5, -13]];
  for (let k = 0; k < 4000; k++) {
    const p = { x: -26 + 52 * dice(), y: dice() < 0.3 ? UP : 0, z: -15 + 31 * dice() }; p.y = floorOf(p.x, p.z, p.y); stepIn(p, p.x, p.z); if (SOLID.some((o) => !o.r && p.x > o.x0 && p.x < o.x1 && p.z > o.z0 && p.z < o.z1 && p.y + 1 > o.y0 && p.y < o.y1 - 0.12)) continue;
    const from = { ...p }, a = 2 * Math.PI * dice(), l = 6 * dice(); p.x += l * Math.cos(a); p.z += l * Math.sin(a); stepIn(p, from.x, from.z);
    for (const o of SOLID) if (!o.r && p.y < o.y1 - 0.12 && p.y + 1.8 > o.y0) assert.ok(!(p.x > o.x0 + 0.02 && p.x < o.x1 - 0.02 && p.z > o.z0 + 0.02 && p.z < o.z1 - 0.02), `${o.what}: in it, from ${JSON.stringify(from)} to ${JSON.stringify(p)}`);
    const A = area(from.x, from.z, p.y), Z = area(p.x, p.z, p.y); if (A !== Z && p.y < 1 && !(from.x < RAMP.x1 + 0.2 && from.x > -10.2)) assert.ok(doors.some(([x, z]) => Math.min(Math.hypot(p.x - x, p.z - z), Math.hypot(from.x - x, from.z - z), Math.hypot((p.x + from.x) / 2 - x, (p.z + from.z) / 2 - z)) < 5.5), `${A} to ${Z}: ${JSON.stringify([from, p])}`);
  }
});
test('floors and ceilings: two storeys, one ramp', () => {
  assert.equal(floorOf(15, 5, 0), 0); assert.equal(floorOf(15, 5, UP), UP); assert.equal(floorOf(0, 0, UP), 0); assert.equal(floorOf(0, -10, UP), UP); assert.equal(slope(RAMP.z0), 0); assert.equal(slope(RAMP.z1), UP); assert.equal(floorOf(60, 0, 0), null);
  assert.equal(ceilingOf(15, 5, 0), CEIL); assert.ok(ceilingOf(0, 0, 0) > CEIL && ceilingOf(0, 0, 0) < TOP); assert.equal(ceilingOf(0, 40, 0), Infinity);
});
test('every spot can be reached and has words; the guests stand on free floor', () => {
  for (const o of SPOTS) { const p = { x: o.x, y: o.y, z: o.z }; stepIn(p, p.x, p.z); assert.ok(Math.hypot(p.x - o.x, p.z - o.z) < o.r * 0.7, o.id); assert.ok(HINTS[o.id]?.startsWith('E: ')); }
  for (const g of GUESTS) for (const o of SOLID) if (o.y0 < 1) assert.ok(o.r ? Math.hypot(g.x - o.x, g.z - o.z) > o.r : !(g.x > o.x0 && g.x < o.x1 && g.z > o.z0 && g.z < o.z1), `${g.id} in the ${o.what}`);
  for (const id of ['luggage', 'passport', 'vending', 'exhibit', 'drinks', 'hall', 'gallery']) assert.ok(WORDS[id].length);
});
test('a laser stops at the wall, and goes through the door', () => {
  const n = { x: 0, y: 0, z: -1 }; assert.ok(Math.abs(rayIn({ x: 6, y: 2, z: 30 }, n) - 16.85) < 0.01); assert.ok(rayIn({ x: 0, y: 2, z: 30 }, n) > 40); assert.equal(rayIn({ x: 0, y: 2, z: 30 }, { x: 0, y: 0, z: 1 }), null);
});

const FIELD = createField({ kind: 'city', seed: SEED, R }), globe = [[R, 0, 0], [0, R, 0], [0, 0, R]], spec = { seed: SEED, kind: 'city', g: 10, tempK: 290, pressureBar: 1, colors: { ground: [0.4, 0.4, 0.4], ground2: [0.4, 0.4, 0.5] }, life: { cityDensity: 0.85 } };
test('in the city: no house and no lawn on the port, floors and walls where the frame has them, after a change of frame too', () => {
  const hf = { frame: null, field: FIELD, H: (x, z) => FIELD.height(placeUnder(hf.frame, x, z), 0) + hf.frame.sag(x, z) }; hf.frame = createFrame(globe, HOME.u);
  const city = createCity({ spec, hf, low: true, atmoU: atmosphereUniforms(), shadows: false }); city.update(0, 0, true);
  const check = () => {
    const q = city.port.at(city.map.where(...city.home).b), out = (x, z) => outOfPort(q, x, z); assert.ok(Math.abs(q.c ** 2 + q.s ** 2 - 1) < 1e-6);
    for (const [x, z] of [[-SITE.x, SITE.z0], [SITE.x, SITE.z0], [0, 0], [-20, 5], ...PARKED.map((p) => [p.x, p.z])]) { const [X, Z] = out(x, z); assert.ok(!city.free(X, Z, 0.5) && city.list.every((b) => Math.hypot(b.x - X, b.z - Z) > Math.min(b.w, b.d) / 2), 'a house on the port'); assert.ok(q.y - hf.H(X, Z) > 0.02 && q.y - hf.H(X, Z) < 0.3, 'the ground comes through the floor'); }
    const [ux, uz] = out(16, 5); assert.ok(Math.abs(city.deck(ux, uz, q.y + 0.3) - q.y) < 1e-9); assert.ok(Math.abs(city.deck(ux, uz, q.y + UP + 0.1) - q.y - UP) < 1e-9); assert.ok(city.deck(ux, uz, 1e9) > q.y + TOP); assert.ok(city.headroom(ux, uz, q.y) < q.y + CEIL);
    const [ox, oz] = out(6, 15), [px, pz] = out(6, 11), p = { x: px, y: q.y, z: pz }; city.keep(p, ox, oz); const [, z] = intoPort(q, p.x, p.z); assert.ok(z > 13.4, 'through the glass');
    return portName(q.b);
  };
  let cars = 0; const roads = createWays(B, FIELD, 0.85, (b, x, z) => city.blocked(b, x, z, 3)), q = portOf(B, HOME); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const w of roads.hood(HOME, i, j)) { cars++; for (let k = 0; k < w.n; k++) assert.ok(awayFrom(q, w.x[k], w.z[k]) > 1.5, 'a street through the port'); } assert.ok(cars > 0);
  const name = check(); assert.ok(city.blocked(HOME, portOf(B, HOME).x, portOf(B, HOME).z) && !city.blocked(HOME, 0, 0)); hf.frame = createFrame(globe, B.spot(HOME, 900, 300)); city.carry(0, 0); assert.equal(name, check()); city.dispose();
});

test('the departures: real stars with something to land on, nearest first, the one overhead left out', () => {
  const planet = [['b', 1]], hosts = [{ name: 'Sun', isSun: true, local: [0, 0, 0], system: { planets: planet } }, { name: 'A', local: [1, 0, 0], system: { planets: planet } }, { name: 'B', local: [1, 1, 0], system: { planets: planet } }, { name: 'C', local: [2, 0, 0] }, { name: 'D', local: null, system: {} }];
  const f = listOf(hosts, hosts[1]); assert.deepEqual(f.map((q) => q.name), ['Sun', 'B'].sort((a, b) => f.find((q) => q.name === a).ly - f.find((q) => q.name === b).ly)); assert.ok(f.every((q) => Math.abs(q.ly - 3.26156) < 1e-3));
  assert.equal(delay(4.25), 'DELAYED 4.3 YEARS'); assert.match(delay(2.5e6), /MILLION/); assert.match(seen({ name: 'Sun', ly: 41.8 }, 2026), /about the year 1984/); assert.match(seen(null, 2026), /lens cap/);
});

test('on foot in the real surface: through the door, a drink, the board, up to the telescope, and off from the port', async (t) => {
  const { surfaceForTest } = await import('./support/surface.mjs'), { SPECS } = await import('../src/surface/test-specs.js'); let shown = 0; const said = [], flights = [{ name: 'Tau Ceti', ly: 11.9 }];
  const { surface: s } = await surfaceForTest(t, { hud: { say: (x) => said.push(x), setPanel() {}, departures: () => flights, board: () => { shown++; return true; } } }), S = s._debug.state, DT = 1 / 20, events = [];
  const step = (n) => { for (let k = 0; k < n; k++) { const e = s.update(DT); if (e) events.push(e); } };
  s.enter(structuredClone(SPECS.city)); step(20); const city = S.world.towers, port = () => S.world.port.at; assert.ok(s.nearby(400).some((n) => n.what === 'spaceport')); assert.equal(s.port.room, null); assert.ok(s.port.distM < 140); assert.equal(s.depart(), false, 'not from the plaza');
  assert.ok(s.toPort());
  const go = (x, z) => { for (let k = 0; k < 600; k++) { const [X, Z] = outOfPort(port(), x, z), dx = X - S.pos.x, dz = Z - S.pos.z; if (Math.hypot(dx, dz) < 0.35) return; s.look?.(0, 0); S.yaw = Math.atan2(-dx, -dz); s.control({ forward: 1, run: Math.hypot(dx, dz) > 3, seconds: DT }); step(1); } assert.fail(`stuck on the way to ${x}, ${z}: ${JSON.stringify(s.port)}`); }, rel = () => S.pos.y - port().y;
  go(0, 9); assert.equal(s.port.room, 'hall'); assert.ok(said.some((x) => /^Bing bong/.test(x))); go(-8.4, 9.6); go(-12.5, 9.6); go(-17, 1); go(-17.9, -1.3); assert.equal(s.port.room, 'bar'); step(4); assert.equal(s.can.use, 'Order'); assert.ok(s.act('use')); assert.ok(said.some((x) => /Event Horizon/.test(x))); assert.ok(!s.drunk);
  go(-17, 1); go(-12.5, 9.6); go(-8.4, 9.4); go(2, 3); go(2, -2.6); step(4); assert.equal(s.can.use, 'Read'); s.act('use'); assert.equal(shown, 1);
  go(1.5, 6); go(-8.4, 7.5); go(-8.4, -8.6); assert.ok(Math.abs(rel() - UP) < 0.05, `upstairs: ${rel()}`); go(2.5, -9.6); go(3.4, -10); step(4); assert.equal(s.port.room, 'gallery'); s.act('use'); step(1); assert.ok(said.some((x) => /You look at Tau Ceti/.test(x)));
  // up there one can jump, and does not come through the roof; whoever goes over the railing's end goes down the ramp
  s.act('jump') || s._debug.jump(); let top = 0; for (let k = 0; k < 40; k++) { step(1); top = Math.max(top, rel()); } assert.ok(top > UP + 0.1 && top < TOP); assert.ok(Math.abs(rel() - UP) < 0.05); assert.ok(events.filter((e) => e.type === 'spaceport').map((e) => e.what).includes('drink'));
  assert.ok(s.depart()); step(120); assert.ok(events.some((e) => e.type === 'takeoff')); s.leave();
});
