// Whole worlds without a page (tests/support/surface.mjs): what must be gone after leaving one, and what must come along
// when the frame changes on the way (reframe in surface.js). Low quality, nothing drawn, no flight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { surfaceForTest } from './support/surface.mjs';
import { SPECS } from '../src/surface/test-specs.js';
import { carry, frameStep, placeUnder } from '../src/surface/travel.js';

const DT = 1 / 60;
const run = (s, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += DT) { s.update(DT); each(); } };
const finite = (v) => v.toArray().every(Number.isFinite);
const sceneOf = (s) => s._debug.state.world.group.parent;

test('from world to world and back: nothing of the last one stays', async (t) => {
  const { surface: s, panels } = await surfaceForTest(t), S = s._debug.state, seen = {};
  // every kind twice, after different ones
  for (const kind of ['city', 'mars', 'city', 'exo', 'gasexo', 'earth', 'gasexo', 'mars', 'ocean', 'exo', 'lava', 'earth', 'phobos', 'ocean', 'lava', 'phobos']) {
    const spec = structuredClone(SPECS[kind]), where = `${kind} after ${Object.keys(seen).at(-1) ?? 'nothing'}`;
    s.enter(spec); if (s._debug.car.here && Object.keys(seen).length % 2) s._debug.car.board();       // (also left from the driver's seat)
    s.control({ forward: 1, turn: 20, seconds: 1 }); run(s, 1);
    assert.ok(s.active && finite(S.pos) && finite(s.camera.position), `${where}: one stands somewhere`);
    assert.ok(panels.at(-1).includes(spec.name), `${where}: the panel names this world`);
    assert.equal(Boolean(S.folk), kind === 'city', `${where}: people with a memory only in cities`);
    assert.equal(Boolean(S.mind), kind === 'city', `${where}: their attitude, too`);
    assert.equal(S.world.kind, spec.kind); assert.ok(S.world.creatures.list.every((c) => finite(c.obj.position)), `${where}: creatures stand somewhere`);
    // as many things beside the world itself as at the last visit
    const n = sceneOf(s).children.length; assert.equal(n, seen[kind] ?? n, `${where}: things left lying about`); delete seen[kind]; seen[kind] = n;
    const scene = sceneOf(s), group = S.world.group;
    s.leave(); assert.ok(!s.active && !S.world && !S.mind && !S.folk && !S.items.length, `${where}: left`); assert.ok(!scene.children.includes(group), `${where}: the world is out of the scene`);
  }
});

// What may be somewhere else after a change of frame, and why. Everything else in the scene has to stay at its place on
// the planet: whoever adds something with a position enters it in reframe, or here if it goes by the visitor.
const EXEMPT = {
  sky: 'hangs round the camera',
  terrain: 'a grid round the visitor, over the same ground', water: 'the same',
};
const PLANET = 700;      // km: small, so that a frame's end is 4 m below the next one, and what is forgotten stands out

for (const kind of ['mars', 'exo', 'earth', 'lava']) test(`${kind}: everything keeps its place when the frame changes`, async (t) => {
  const { surface: s } = await surfaceForTest(t), S = s._debug.state, D = s._debug, spec = structuredClone(SPECS[kind]);
  spec.radiusKm = PLANET; spec.pickups = ['crate']; if (kind !== 'earth') spec.life.aliens = 12; s.inventory = [];
  s.enter(spec); run(s, 0.5);
  D.car.board(); s.control({ forward: 1, seconds: 2 }); run(s, 2); D.car.getOut(); for (let k = 0; k < 60 && D.car.driving; k++) run(s, 0.25); run(s, 2.5); assert.ok(!D.car.driving, 'out of the rover again');      // (its tracks stay)
  const scene = sceneOf(s), w = S.world, sky = scene.children.find((o) => o.isGroup), ship = scene.children.filter((o) => o.isGroup)[1];
  const step = frameStep(S.hf.R), edge = Math.sqrt(step * step - S.pos.z ** 2), to = (x) => { S.pos.set(x, S.hf.H(x, S.pos.z), S.pos.z); S.vel.set(0, 0, 0); s.update(DT); };
  const above = (p) => p.y - S.hf.H(p.x, p.z);
  to(edge - 1); w.terrain.follow(S.pos.x, S.pos.z, 1e5); w.water?.follow(S.pos.x, S.pos.z, 1e5); run(s, 0.2);
  // leave traces: a scorched spot, a speed camera
  S.pitch = -1.2; D.fire(); run(s, 2.5);      // (until the dust has settled)
  D.trap.update(0, { p: [S.pos.x, S.pos.y, S.pos.z], v: [0, 0, 20] });
  const inside = (o, top) => { for (; o; o = o.parent) if (o === top) return true; return false; };
  const label = (o) => inside(o, sky) ? 'sky' : o === w.terrain.mesh ? 'terrain' : inside(o, w.water?.mesh) ? 'water' : inside(o, ship) ? 'ship' : inside(o, D.car.root) ? 'car' : o.renderOrder === 1 && o.parent === scene && !o.isInstancedMesh ? 'tracks' : o.renderOrder === 1 && o.parent === scene ? 'scorches' : inside(o, D.trap.group) ? 'trap' : inside(o, w.creatures.group) ? 'creatures'
    : S.items.some((i) => inside(o, i.mesh)) ? 'items' : w.rocks?.meshes.includes(o) ? 'rocks' : w.trees?.meshes.includes(o) ? 'trees' : w.boulders.some((b) => (b.meshes ?? []).includes(o)) ? 'boulders' : null;
  // points of each visible thing: the middle of every instance, or some corners of the shape (the same ones both times)
  const which = new Map(), look = () => {
    scene.updateMatrixWorld(true); const out = new Map(), m = new THREE.Matrix4();
    scene.traverseVisible((o) => {
      const at = o.geometry?.attributes.position; if (!at) return;
      if (!which.has(o)) {
        const all = [], n = o.isInstancedMesh ? o.count : Math.min(at.count, o.geometry.drawRange.count); for (let i = 0; i < n; i++) if (o.isInstancedMesh || at.getX(i) || at.getZ(i)) all.push(i);      // (0, 0: not in use yet)
        const every = o.isInstancedMesh ? 1 : Math.ceil(all.length / 30); which.set(o, all.filter((_, k) => k % every === 0));
      }
      const pts = which.get(o).filter((i) => !o.isInstancedMesh || i < o.count).map((i) => (o.isInstancedMesh ? (o.getMatrixAt(i, m), new THREE.Vector3().setFromMatrixPosition(m)) : new THREE.Vector3().fromBufferAttribute(at, i)).applyMatrix4(o.matrixWorld));
      if (pts.length) out.set(o, pts);
    });
    out.set('where one started', [S.spawn.clone()]); if (w.rocks) out.set('rocks one can hit', w.rocks.list.map((r) => new THREE.Vector3(r.x, r.y, r.z))); 
    return new Map([...out].map(([o, points]) => [o, points.map((p) => ({ p, above: above(p) }))]));
  };
  let now = null; const M = new THREE.Matrix4();
  // it has come along as a whole, or it stands as high as before over the same spot of the ground (squares dealt out anew: boulders, trees)
  const strayed = (was, is) => { const [x, , z] = now.at(placeUnder(from, was.p.x, was.p.z)); return Math.min(was.p.clone().applyMatrix4(M).distanceTo(is.p), Math.hypot(is.p.x - x, is.p.z - z, is.above - was.above)); };
  const from = S.hf.frame, before = look(), stood = new THREE.Vector3(S.pos.x + 2, S.hf.H(S.pos.x + 2, S.pos.z), S.pos.z); to(stood.x); now = S.hf.frame; const after = look(), checked = new Set();
  assert.notEqual(now, from, 'the frame has changed'); M.set(...carry(from, now).flat(), 0, 0, 0, 1);
  stood.applyMatrix4(M); assert.ok(Math.hypot(stood.x - S.pos.x, stood.z - S.pos.z) < 0.3, 'one stands where one stood');
  for (const [o, was] of before) {
    const name = typeof o === 'string' ? o : label(o), is = after.get(o); if (EXEMPT[name]) continue;
    const path = []; for (let q = o; q?.parent; q = q.parent) path.unshift(`${q.type} ${q.parent.children.indexOf(q)}`); const what = name ?? (path.join(' / ') || o);
    assert.ok(is && is.length === was.length, `${what}: is still there`);
    const off = Math.max(...was.map((p, i) => strayed(p, is[i])));
    assert.ok(off < 0.6, `${what} is ${off.toFixed(1)} m from its place. Enter it in reframe (surface.js), or in EXEMPT here if it goes by the visitor.`); checked.add(name);
  }
  const must = ['ship', 'car', 'tracks', 'items', 'rocks', 'scorches', 'where one started', ...(kind === 'mars' ? ['trap'] : []), ...(kind === 'earth' ? [] : ['creatures'])];
  assert.deepEqual(must.filter((x) => !checked.has(x)), [], 'all of these were there to be checked');
});
test('the rover learns of another ship at once', async (t) => {
  const { surface: s } = await surfaceForTest(t), { car } = s._debug, again = car.again; let told = 0; car.again = () => { told++; again(); };
  s.enter(structuredClone(SPECS.mars)); run(s, 0.1); told = 0; const { chooseShip } = await import('../src/surface/gliders.js'); chooseShip('halcyon'); assert.equal(told, 1); chooseShip('rocket'); assert.equal(told, 2); s.leave();
});
test('on foot: the rover is something to walk round, not into, and walkTo() finds the way past it', async (t) => {
  const { surface: s } = await surfaceForTest(t), S = s._debug.state, car = s._debug.car, spec = structuredClone(SPECS.mars); s.enter(spec); run(s, 1);
  const phys = car._debug.W.phys, c = phys.state.p, f = phys.axes().fwd, side = [-f[2], f[0]], ship = sceneOf(s).children.filter((o) => o.isGroup)[1].position;
  // side-on, between two of the circles it is kept clear by, with the ship straight behind it
  const at = (off, along) => [c[0] + off * side[0] + along * f[0], c[2] + off * side[1] + along * f[2]]; [S.pos.x, S.pos.z] = at(6, 0.6); [ship.x, ship.z] = at(-22, 0.6);
  S.pos.y = S.hf.H(S.pos.x, S.pos.z);
  assert.ok(s.walkTo('ship')); let near = Infinity; run(s, 40, () => { near = Math.min(near, car.dist(S.pos)); });
  assert.ok(near > 1.85, `${near.toFixed(2)} m from its middle: one's head would be between the bars`);
  assert.ok(Math.hypot(S.pos.x - ship.x, S.pos.z - ship.z) < 6, `still ${Math.hypot(S.pos.x - ship.x, S.pos.z - ship.z).toFixed(1)} m from the ship`);
});
test('walkTo() gives up where there is no way through', async (t) => {
  const { surface: s } = await surfaceForTest(t), S = s._debug.state; s.enter(structuredClone(SPECS.mars)); run(s, 1);
  assert.ok(s.walkTo('ship')); const { x, z } = S.pos; let took = 0; while (S.goal && took < 600) { S.pos.x = x; S.pos.z = z; run(s, 0.5); took += 0.5; }
  assert.ok(!S.goal, 'still walking on the spot after ten minutes');
});
