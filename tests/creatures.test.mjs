import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { muscle, distance, buildSkin } from '../src/surface/creature-mesh.js';
import { genome, sculpt, createSpecies, volume } from '../src/surface/creature-plans.js';
import { Body, bend, walkSpeed, runSpeed, dutyFactor, footfalls } from '../src/surface/creature-motion.js';
import { createCreatures, fieldNote, greeting, lastWords } from '../src/surface/creatures.js';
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

test('herds keep clear of obstacles and water, run from a shot, and can be shot', () => {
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
