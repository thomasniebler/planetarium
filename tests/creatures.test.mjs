import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { existsSync, readFileSync } from 'node:fs';
import { muscle, distance, buildSkin } from '../src/surface/creature-mesh.js';
import { genome, ecology, buildRig, sculpt, createSpecies, volume } from '../src/surface/creature-plans.js';
import { Body, bend, walkSpeed, runSpeed, dutyFactor, footfalls } from '../src/surface/creature-motion.js';
import { createCreatures, fieldNote, greeting, lastWords } from '../src/surface/creatures.js';
import { people, PEOPLE_IDS, peopleOf, nameIn } from '../src/surface/peoples.js';
import { readPets, writePets } from '../src/surface/pets.js';
import { rng } from '../src/surface/noise.js';

const spec = (o = {}) => ({ seed: 442, kind: 'terran', g: 9.81, pressureBar: 1, colors: { ground: [0.3, 0.4, 0.2], ground2: [0.4, 0.35, 0.3] }, life: { aliens: 20, wise: 0 }, ...o });
const u = (v) => ({ value: v }), atmoU = { uSunDir: u(new THREE.Vector3(0, 1, 0)), uSunG: u(new THREE.Color(1, 1, 1)) };
const world = (s, o = {}) => createCreatures({ spec: s, H: () => 0, low: true, platformR: 20, greet: { alien: [9, 0], wise: [7, 0], floater: [14, 2] }, atmoU, ...o });

test('the skin of a ball is a closed surface of the right size', () => {
  const s = buildSkin({ muscles: [muscle(0, [0, 0, 0], [0, 0, 0], 0.5, 0.5)], nBones: 1, cell: 0.04 });
  assert.ok(Math.abs(volume(s) / (4 / 3 * Math.PI * 0.125) - 1) < 0.03);
  assert.ok(Math.abs(distance(muscle(0, [0, 0, 0], [0, 0, 1], 0.2, 0.1), 0, 0.5, 0) - 0.3) < 1e-9);
});

test('every body plan gives a sound mesh: finite, weights add up to one, the same on every visit', () => {
  for (const plan of ['walker', 'strider', 'crawler', 'glider', 'person']) {
    const g = genome(spec(), 0, plan), a = sculpt(g, { low: true }), f = a.far, n = f.position.length / 3;
    assert.deepEqual(genome(spec(), 0, plan), g);
    assert.ok(n > 1500 && n < 25000, `${plan}: ${n} vertices`); assert.ok(f.position.every(Number.isFinite) && f.color.every(Number.isFinite)); assert.ok(f.index.every((i) => i < n));
    for (let v = 0; v < n; v += 7) assert.ok(Math.abs(f.skinWeight[4 * v] + f.skinWeight[4 * v + 1] + f.skinWeight[4 * v + 2] + f.skinWeight[4 * v + 3] - 1) < 1e-4);
    assert.ok(a.massKg > 5 && a.massKg < 9000, `${plan}: ${a.massKg} kg`);
  }
});

test('strong gravity makes low and stout animals, weak gravity tall and slender ones', () => {
  const heavy = genome(spec({ g: 20 }), 0, 'walker'), light = genome(spec({ g: 3 }), 0, 'walker');
  assert.ok(heavy.h < light.h && heavy.stout > light.stout);
  assert.ok(walkSpeed(3, 1) < walkSpeed(9.81, 1)); assert.ok(runSpeed(9.81, 1) > 4 && runSpeed(9.81, 1) < 7);
  assert.ok(dutyFactor(walkSpeed(9.81, 1), 9.81, 1) > 0.5 && dutyFactor(runSpeed(9.81, 1), 9.81, 1) < 0.5);     // running = moments with no foot down
});

test('a knee bends to where thigh and shin meet, also when the foot is out of reach', () => {
  const a = new THREE.Vector3(0, 1, 0), pole = new THREE.Vector3(0, 0, 1);
  for (const c of [new THREE.Vector3(0.1, 0.1, 0.2), new THREE.Vector3(0, -3, 0)]) { const k = bend(a, c, 0.6, 0.5, pole, new THREE.Vector3()); assert.ok(Math.abs(k.distanceTo(a) - 0.6) < 1e-6 && Math.abs(k.distanceTo(c) - 0.5) < 1e-6 && k.z >= 0); }
});

test('six legs walk in tripods', () => {
  const legs = [0, 1, 2].flatMap((order) => [1, -1].map((side) => ({ order, side }))), p = footfalls(legs, 0.1);
  assert.equal(p.filter((x) => x === 0).length, 3); assert.equal(p.filter((x) => x === 0.5).length, 3);
});

test('feet do not slide: on the ground they stay put while the body walks and runs over hills', () => {
  const H = (x, z) => 0.4 * Math.sin(x * 0.2) + 0.3 * Math.cos(z * 0.17);
  for (const plan of ['walker', 'strider', 'crawler', 'person']) {
    const sp = createSpecies(genome(spec(), 0, plan)), b = new Body(sp, { H, g: 9.81, R: rng(3) }); b.put(0, 0, 0.4);
    let slip = 0, off = 0, n = 0; const p = new THREE.Vector3();
    for (let i = 0; i < 900; i++) {
      const was = b.legs.map((l) => [l.swing, l.foot.x, l.foot.z]);
      b.update(1 / 60, { speed: i < 450 ? walkSpeed(9.81, b.L) : runSpeed(9.81, b.L), yaw: 0.4 + i * 0.002, head: 'level', look: null, hurry: i > 450 });
      b.legs.forEach((l, k) => { if (i && was[k][0] < 0 && l.swing < 0) { slip = Math.max(slip, Math.hypot(l.foot.x - was[k][1], l.foot.z - was[k][2])); b.toWorld(b.P[l.ball], p); off += p.distanceTo(l.foot); n++; } });
      assert.ok(b.matrices.every(Number.isFinite));
    }
    assert.ok(slip < 1e-9); assert.ok(off / n < 0.12 * b.L, `${plan}: the drawn foot is ${(off / n).toFixed(3)} m from its print (hip height ${b.L.toFixed(2)})`);
  }
});

test('herds keep clear of obstacles and water, run from a shot, and can be shot', (ctx) => {
  ctx.mock.method(Math, 'random', rng(1)); // by chance (about 1 in 240) the animal stands right at the rock when it is frightened, and runs round it
  const rock = { x: 20, z: 20, r: 3 }, w = world(spec(), { obstacles: [rock, { x: 0, z: 0, r: 3 }], ok: (x) => x < 60 }), player = { x: -8, y: 0, z: 0 }, c = w.list.filter((x) => !x.circle);
  assert.ok(w.ready && c.length > 10);
  for (let i = 0; i < 1800; i++) w.update(1 / 30, i / 30, player, 9.81);
  for (const x of c) { const p = x.obj.position; assert.ok(Number.isFinite(p.x + p.y + p.z)); assert.ok(Math.hypot(p.x - rock.x, p.z - rock.z) > rock.r * 0.9, 'inside a rock'); assert.ok(p.x < 62, 'in the water'); }
  const t = c.find((x) => !x.greeter), from = { x: t.obj.position.x + 4, y: 0, z: t.obj.position.z }; w.startle(from, 25, 6); assert.ok(t.flee > 0);
  for (let i = 0; i < 120; i++) w.update(1 / 30, 60 + i / 30, player, 9.81);
  assert.ok(Math.hypot(t.obj.position.x - from.x, t.obj.position.z - from.z) > 9);
  const o = new THREE.Vector3(t.obj.position.x, t.body.y + t.sp.rig.hipH * t.size, t.obj.position.z - 200), hit = w.raycast({ origin: o, direction: new THREE.Vector3(0, 0, 1) }, 1000); assert.ok(hit && hit.t < 260);
  w.kill(t); for (let i = 0; i < 200; i++) w.update(1 / 30, 64 + i / 30, player, 9.81);
  assert.ok(!t.alive && t.obj.visible && t.body.settled);
  assert.match(fieldNote(t, 9.81), /invented species.*kg/); w.dispose();
});

test('a slow visitor is tolerated, nobody can walk through an animal', () => {
  const w = world(spec()), g = w.list.find((x) => x.greeter), player = { x: g.obj.position.x - 9, y: 0, z: g.obj.position.z };
  for (let i = 0; i < 900; i++) w.update(1 / 30, i / 30, player, 9.81);
  const d = Math.hypot(g.obj.position.x - player.x, g.obj.position.z - player.z); assert.ok(d < 7 && d > 1, `the curious one stands ${d.toFixed(1)} m away`);
  const p = { x: g.obj.position.x + 0.01, y: 0, z: g.obj.position.z }; w.collide(p); assert.ok(Math.hypot(p.x - g.obj.position.x, p.z - g.obj.position.z) > 0.15); w.dispose();
});

test('gas giants have drifting bells and gliders, city worlds the Lanternfolk', () => {
  const gas = world(spec({ kind: 'gas', life: { aliens: 10, wise: 0 } }), { H: () => -1e9 }), city = world(spec({ kind: 'city', life: { aliens: 0, wise: 6 } }));
  for (let i = 0; i < 300; i++) { gas.update(1 / 30, i / 30, { x: 0, y: 0, z: 0 }, 20); city.update(1 / 30, i / 30, { x: 5, y: 0, z: 0 }, 9.81); }
  assert.ok(gas.list.some((c) => c.floater) && gas.list.some((c) => c.circle) && gas.list.every((c) => Number.isFinite(c.obj.position.y) && c.obj.position.y > -100));
  assert.equal(city.list.length, 6); assert.ok(city.list.every((c) => c.kind === 'wise' && c.name && c.lantern)); gas.dispose(); city.dispose();
});

test('the jokes are complete: no placeholder is left, for animals with any number of eyes and for drifters', () => {
  const all = (say, c) => { const out = []; let n = 1; for (let i = 0; i < n; i++) out.push(say(c, (a) => { n = a.length; return a[i]; })); return out; };
  const beings = [{ sp: {} }, ...[1, 2, 3, 4, 6, 8].map((eyes) => ({ sp: { genome: { eyes } } }))];
  for (const c of beings) for (const line of [...all(greeting, c), ...all(lastWords, c)]) assert.doesNotMatch(line, /[{}]|undefined/, line);
  assert.ok(all(lastWords, beings[1]).includes('Tell my 14 mothers I loved them. Most of them.'));
});

// ---- peoples, hunters, the young
const walkAbout = (s, o, seconds, each) => {
  const log = [], player = { x: 0, y: 0, z: 0 }; let safe = false;
  const w = world(s, { visitor: () => ({ safe, fx: 0, fz: 1 }), tell: (what, c) => log.push([what, c]), ...o });
  for (let t = 0; t < seconds; t += 1 / 30) { const r = each?.(player, w, t); if (r !== undefined) safe = r; w.update(1 / 30, t, player, 9.81); }
  for (const c of w.list) if (c.body) assert.ok(c.body.matrices.every(Number.isFinite), c.sp.name);
  return { w, log, said: log.map((x) => x[0]) };
};
const hunted = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((seed) => [seed, ecology(spec({ seed }), 20).hunter]), withHunter = (who) => hunted.find((x) => x[1] === who)[0];

test('every city world has a people of its own, with all its sentences', () => {
  const homes = ['GJ 1061 d', 'Kepler-442 b', 'Wolf 1069 b', 'TOI-715 b', 'TRAPPIST-1 e', 'Kepler-296 e'], found = homes.map((name) => peopleOf({ name }).id);
  assert.equal(new Set(found).size, 6); assert.deepEqual([...found].sort(), [...PEOPLE_IDS].sort()); assert.equal(peopleOf({}).id, 'lantern');
  for (const id of PEOPLE_IDS) {
    const p = people[id]; for (const k of ['hello', 'talk', 'gone', 'miss']) assert.ok(p[k].length > 1, `${id}.${k}`);
    if (id !== 'lantern') { for (const k of ['me', 'shot', 'tower', 'rover', 'tea', 'visit']) assert.equal(typeof p.remarks[k], 'string', `${id}.${k}`); for (const k of ['rovers', 'lasers', 'tea', 'unlearnt']) assert.equal(typeof p.lessons[k], 'string', `${id}.${k}`); }
    const names = Array.from({ length: 40 }, (_, i) => nameIn(p, rng(i))); assert.ok(names.every((n) => n.length > 3 && n.length < 40)); assert.ok(new Set(names).size > 15, id);
    const g = genome(spec(), 0, p.plan), s = sculpt(g, { low: true }), n = s.far.position.length / 3; assert.ok(n > 1500 && n < 45000, `${id}: ${n}`); assert.ok(s.massKg > 5 && s.massKg < 1200, `${id}: ${s.massKg} kg`);
  }
});

test('worlds differ: three different builds each, and most have something that hunts', () => {
  const seen = new Set(); let hunters = 0;
  for (let seed = 1; seed <= 300; seed++) { const e = ecology(spec({ seed })); assert.equal(new Set(e.herds).size, 3); seen.add(e.herds.join()); if (e.hunter) hunters++; }
  assert.ok(seen.size > 60); assert.ok(hunters > 180 && hunters < 250); assert.equal(ecology(spec({ seed: withHunter('spider') }), 3).hunter, null);
});

for (const who of ['stalker', 'spider', 'serpent']) test(`a ${who} catches whoever stands about, but nobody in the ship or the rover`, () => {
  const near = (p, w) => { const h = w.list.find((c) => c.hunter); if (!p.set) { p.set = true; p.x = h.obj.position.x + 9; p.z = h.obj.position.z; } };
  const s = spec({ seed: withHunter(who) });
  assert.ok(walkAbout(s, {}, 30, (p, w) => { near(p, w); }).said.includes('caught'));
  const calm = walkAbout(s, {}, 30, (p, w) => { near(p, w); return true; }).said; assert.ok(!calm.includes('charge') && !calm.includes('caught'));
});

test('a hunter that has been shot at runs, and one can outlast it', () => {
  const { said } = walkAbout(spec({ seed: withHunter('serpent') }), {}, 40, (p, w, t) => { const h = w.list.find((c) => c.hunter); if (!p.set) { p.set = true; p.x = h.obj.position.x + 14; p.z = h.obj.position.z; } p.x += 7 / 30; });
  assert.ok(!said.includes('caught'));
});

test('the Ikkar warn, then attack; a greeting in time makes peace', () => {
  const s = spec({ kind: 'city', name: 'GJ 1061 d', life: { aliens: 6, wise: 8 } });
  const { said } = walkAbout(s, {}, 30); assert.equal(said[0], 'warn'); assert.ok(said.indexOf('charge') > 0 && said.includes('caught'));
  const kind = walkAbout(s, {}, 30, (p, w, t) => { if (t > 4 && !p.done) { p.done = true; assert.equal(w.wild, true); assert.equal(w.parley(), true); assert.equal(w.wild, false); } }); assert.deepEqual(kind.said, ['warn']);
});

test('a kidnapped young one leaves the herd, which charges; it can be held, put down and follows', () => {
  const { w, said } = walkAbout(spec({ seed: 18 }), {}, 40, (p, w, t) => {
    if (!p.c) { p.c = w.list.find((c) => c.young); p.x = p.c.obj.position.x + 1; p.z = p.c.obj.position.z; assert.ok(p.c.sp.massKg < 80); assert.ok(w.kidnap(p.c)); assert.equal(w.kidnap(p.c), null); }
    if (t < 3) w.hold(p.c, new THREE.Vector3(p.x, 1.3, p.z), t); else if (p.c.held) w.hold(p.c, null, 0, p.x + 1, p.z);
    if (t > 12) p.x += 2 / 30; return t > 12;
  });
  assert.equal(said[0], 'kidnap'); assert.ok(said.includes('charge') && said.includes('caught'));
  const pet = w.list.find((c) => c.pet); assert.ok(pet.obj.position.x > 20); assert.ok(!w.list.some((c) => c.herd?.members.includes(pet)));
  const again = world(spec({ seed: 5 })).adopt(JSON.parse(JSON.stringify(pet.pet)), 2, 2); assert.equal(again.sp.name, pet.sp.name); assert.ok(again.pet && again.sp.genome.young);
});

test('pets survive the storage; what is not a pet does not', () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }, g = { plan: 'strider', young: true, h: 0.3 };
  assert.deepEqual(readPets(store), []); writePets(store, [{ genome: g, name: 'Velanax gregalis', nick: 'Kevin', size: 1, from: 'X' }]); assert.equal(readPets(store)[0].nick, 'Kevin');
  for (const bad of ['{', '5', '[null,{"nick":"x"}]']) { box.set('planetarium.pets', bad); assert.deepEqual(readPets(store), []); }
});

test('a body can also be built by a function', () => {
  const g = genome(spec(), 0, 'pip'), own = (q, R) => buildRig({ ...q, plan: 'pip' }, 1); assert.ok(sculpt({ ...g, plan: own }, { low: true }).massKg > 5);
});

test('from close by: a finer skin of the same body, sound, and every hide is there and named in the licence', () => {
  for (const plan of ['stalker', 'murrak', 'person', 'crawler']) {
    const g = genome(spec(), 0, plan), n = sculpt(g), { close, clothClose } = sculpt(g, { close: true }), box = (p, c) => { let a = 1e9, b = -1e9; for (let i = c; i < p.length; i += 3) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return [a, b]; };
    assert.ok(close.position.length > 1.4 * n.near.position.length && close.position.length < 3 * 180000, plan); assert.equal(Boolean(clothClose), Boolean(n.clothNear));
    for (const m of [n.near, close, clothClose]) if (m) for (const [k, v] of Object.entries(m)) assert.ok(v.every(Number.isFinite), `${plan} ${k}`);
    for (const c of [0, 1, 2]) box(close.position, c).forEach((v, i) => assert.ok(Math.abs(v - box(n.near.position, c)[i]) < 0.06 * g.h, `${plan} axis ${c}`));
  }
  const dir = new URL('../public/surface/', import.meta.url), text = readFileSync(new URL('LICENSE.txt', dir), 'utf8');
  for (const name of ['scales', 'leather', 'smooth', 'fur', 'cloth']) { assert.ok(existsSync(new URL(`hide-${name}.avif`, dir))); assert.ok(text.includes(`hide-${name}`), name); }
});
