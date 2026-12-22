import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK, districtAt, landUse, building, parkAt, partsOf, createCity } from '../src/surface/city.js';
import { treesForPark } from '../src/surface/city-parks.js';
import { atmosphereUniforms } from '../src/surface/atmosphere.js';
import { rng } from '../src/surface/noise.js';
import { createBoroughs, WALL, QUAY } from '../src/surface/boroughs.js';
import { createFrame } from '../src/surface/frame.js';
import { placeUnder } from '../src/surface/travel.js';
import { createField } from '../src/surface/field.js';
import { rise } from '../src/surface/city-bridges.js';
import { createCarPhysics, gapTo } from '../src/surface/car-physics.js';
import * as THREE from 'three';

test('city has persistent coherent neighbourhoods, reserved plaza and multiple distinct building uses', () => {
  const seed=40307, uses=new Set(), heights=new Map();
  const quarters=new Set([[-1,-1],[-1,0],[0,-1],[0,0]].map(([i,j])=>districtAt(i,j,seed)));
  assert.equal(quarters.size,4);
  for (let i=-32;i<32;i++) for(let j=-32;j<32;j++){
    const d=districtAt(i,j,seed), z=landUse(i,j,seed);
    assert.equal(d,districtAt(Math.floor(i/5)*5,Math.floor(j/5)*5,seed));
    assert.equal(z,landUse(i,j,seed));uses.add(z);
    const b=building(i,j,seed,.8),p=parkAt(i,j,seed,.8);
    assert.ok(!(b&&p));
    if(z==='plaza')assert.ok(!b&&!p);
    if(!b)continue;
    assert.deepEqual(b,building(i,j,seed,.8));
    let hs=heights.get(b.use)||[];hs.push(b.h);heights.set(b.use,hs);
    if(b.giant){
      for(const [di,dj] of [[0,1],[1,0],[1,1]]){
        assert.equal(landUse(i+di,j+dj,seed,.8),'superblock');
        assert.equal(building(i+di,j+dj,seed,.8),null);
        assert.equal(parkAt(i+di,j+dj,seed,.8),null);
      }
    } else {
      assert.ok(Math.abs(b.x-(i+.5)*BLOCK)+b.w/2<=20.000001);
      assert.ok(Math.abs(b.z-(j+.5)*BLOCK)+b.d/2<=20.000001);
    }
    const parts=partsOf(b.w,b.d,b.h,false,rng(seed+i*11+j),b.use);
    assert.ok(parts.every(([x,z,y0,y1,w,d])=>y1>y0&&w>0&&d>0&&Math.abs(x)+w/2<=b.w/2+1e-6&&Math.abs(z)+d/2<=b.d/2+1e-6));
  }
  for(const z of ['plaza','park','commercial','residential','industrial','civic','superblock'])assert.ok(uses.has(z),z);
  assert.ok(Math.max(...heights.get('commercial'))>300&&Math.max(...heights.get('residential'))<60);
  assert.ok(Math.max(...heights.get('industrial'))<30);
});

const R = 7e6, SEED = 40307, unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const B = createBoroughs(SEED, R), START = B.where(unit([1, 0.3, 0.2])).b;
const spec = { seed: SEED, kind: 'city', g: 10, tempK: 290, pressureBar: 1, colors: { ground: [0.4, 0.4, 0.4], ground2: [0.4, 0.4, 0.5] }, life: { cityDensity: 0.85 } };
const globe = [[R, 0, 0], [0, R, 0], [0, 0, R]], FIELD = createField({ kind: 'city', seed: SEED, R });
// a city in the frame whose origin is at u
function cityAt(u) { const hf = { frame: null, field: FIELD, H: (x, z) => FIELD.height(placeUnder(hf.frame, x, z), 0) + hf.frame.sag(x, z) }; hf.frame = createFrame(globe, u); return { hf, city: createCity({ spec, hf, low: true, atmoU: atmosphereUniforms(), shadows: false }) }; }

test('boroughs: the same from everywhere, without a step at the edges of the cube, high above water', () => {
  const C = createBoroughs(SEED, R); let seed = 1; const dice = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 - 0.5; };
  for (const at of [[1, 0.3, 0.2], [1, 1, 0.2], [1, 1, 1], [-1, 1, -1]]) {
    const m = unit(at); let wet = 0;
    for (let k = 0; k < 3000; k++) {
      const u = unit(m.map((v) => v + dice() * 5000 / R)), v = unit(u.map((q) => q + dice() * 0.02 / R)), h = B.height(u, 0);
      assert.equal(h, C.height(u, 0)); assert.ok(Math.abs(h - B.height(v, 0)) < 1, `${at}: a step`); assert.ok(h > -30 && h < 260); if (h < 0) wet++;
    }
    assert.ok(wet > 100 && wet < 1200, `${wet} of 3000 in the water`);
  }
  for (const b of B.near(unit([1, 1, 1]), 7000)) {
    for (const l of B.links(b)) assert.ok(B.links(l.b).some((q) => q.b === b), 'a bridge has two ends');
    const h = B.height(b.u, 0); assert.ok(Math.abs(h - b.level) < 1 && h >= 75, 'the plaza lies at the height of its borough');
  }
});

test('the city stands where it stands, whichever frame one looks from, clear of canals, boulevards and landmark', () => {
  const a = cityAt(START.u), other = cityAt(B.spot(START, 420, -310));
  try {
    a.city.update(0, 0, true); const [ox, , oz] = other.hf.frame.at(START.u); other.city.update(ox, oz, true);
    const key = (c) => c.list.filter((b) => b.A.id === START.id && Math.hypot(b.lx, b.lz) < 500).map((b) => `${b.id} ${b.h}`).sort(); assert.ok(key(a.city).length > 30); assert.deepEqual(key(a.city), key(other.city));
    for (const b of a.city.list.slice(0, 300)) {
      const o = other.city.list.find((q) => q.id === b.id); if (!o) continue; const p = other.hf.frame.at(a.hf.frame.place(b.x, a.hf.frame.sag(b.x, b.z), b.z)); assert.ok(Math.hypot(p[0] - o.x, p[2] - o.z) < 0.05);
      assert.ok(a.city.map.where(b.x, b.z).edge > 0);
      for (const l of B.links(b.A)) if (l.dir[0] * b.lx + l.dir[1] * b.lz > 0) assert.ok(Math.abs(l.dir[0] * b.lz - l.dir[1] * b.lx) > 13, 'a house on the boulevard');
    }
    assert.ok(a.city.marks.list.some((m) => m.b.id === START.id && m.h > 300));
    // into another frame and back: nothing has moved
    const was = a.city.list.map((b) => [b.id, b.x, b.z]), f0 = a.hf.frame; a.hf.frame = createFrame(globe, B.spot(START, 300, 0)); a.city.carry(-300, 0); a.hf.frame = f0; a.city.carry(0, 0);
    const now = new Map(a.city.list.map((b) => [b.id, b])); for (const [id, x, z] of was) assert.ok(Math.hypot(now.get(id).x - x, now.get(id).z - z) < 1e-6);
    // one that falls leaves its neighbours alone, and stays down
    const b = a.city.list.find((q) => q.partCount > 0), after = b.at + b.partCount, m = new THREE.Matrix4(), old = new THREE.Matrix4(); a.city.mesh.getMatrixAt(after, old); a.city.fell(b, 1); a.city.mesh.getMatrixAt(after, m); assert.deepEqual(m.elements, old.elements);
    a.city.carry(0, 0); assert.ok(!a.city.list.some((q) => q.id === b.id));
  } finally { a.city.dispose(); other.city.dispose(); }
});

test('bridges carry from one borough to the next, the lift platform carries, and beside them it goes down to the water', () => {
  const from = B.near(START.u, 9000).find((b) => B.links(b).length), l = B.links(from)[0], { hf, city } = cityAt(from.u);
  try {
    city.update(0, 0, true); const p = (d, o = 0) => city.map.put(from, l.dir[0] * d - l.dir[1] * o, l.dir[1] * d + l.dir[0] * o);
    let y = hf.H(...p(60)), over = 0;
    for (let d = 60; d < l.len - 60; d += 1) { const [x, z] = p(d), h = Math.max(hf.H(x, z), city.deck(x, z, y)); assert.ok(Math.abs(h - y) < 0.9, `${d} m: from ${y} to ${h}`); if (h - hf.H(x, z) > 40) over++; y = h; }
    assert.ok(over > 100, `${over} m of bridge`); const mid = l.len / 2, [x, z] = p(mid, 40); assert.ok(hf.H(x, z) < 3 && city.deck(x, z, 500) < -1e8, 'beside the bridge there is the canal');
    const [bx, bz] = p(mid), top = city.deck(bx, bz, 500); assert.ok(city.deck(bx, bz, 4) < -1e8, 'one passes below it');
    const [ex, ez] = p(mid, 12.9), q = { x: ex, y: top, z: ez }; city.keep(q); assert.ok(Math.hypot(q.x - ex, q.z - ez) > 0.2 && city.deck(q.x, q.z, top) === top, 'the parapet holds');
    const m = city.marks.list.find((k) => k.b.id === from.id); assert.equal(city.deck(m.lift.x, m.lift.z, m.lift.top), m.lift.top); assert.ok(m.lift.top - m.lift.y > 250); assert.ok(city.deck(m.lift.x, m.lift.z, m.lift.y) < m.lift.top - 100);
    const [rx, rz] = city.rim(...p(l.len / 2 - l.half, 60)); assert.ok(city.map.where(rx, rz).edge > WALL); assert.ok(QUAY > 0);
  } finally { city.dispose(); }
});

test('park lawns preserve paths, trees are seeded, and streamed batches are bounded', () => {
  const { city, hf } = cityAt(START.u);
  try {
    city.update(0, 0, true); const parks = city.parks.parks, trees = city.parks.list; assert.ok(parks.length > 0 && parks.length <= 16); assert.equal(trees.length, 4 * parks.length);
    for (const p of parks) { const a = treesForPark(p, p.seed); assert.deepEqual(a, treesForPark(p, p.seed)); for (const t of a) { const dx = t.x - p.x, dz = t.z - p.z, x = p.c * dx + p.s * dz, z = p.c * dz - p.s * dx; for (const v of [x, z]) assert.ok(Math.abs(v) < 17 && Math.abs(v) > 6); } }
    for (const t of trees) assert.equal(t.y, hf.H(t.x, t.z));
    assert.deepEqual(city.parks.group.children.map((o) => (o.isInstancedMesh ? o.count : o.geometry.drawRange.count)), [parks.length * 4 * 5 * 5 * 6, trees.length, trees.length]);
    city.update(900, 700, true); assert.ok(city.parks.parks.length <= 16 && city.mesh.count <= 3500);
  } finally { city.dispose(); }
});

test('the rover stops at a turned wall, and passes under what is high enough', () => {
  const run = (o) => { const car = createCarPhysics({ g: 9.81, kind: 'city', ground: () => 0, solids: () => [o] }); car.place(0, 0, 0); let far = 0; for (let t = 0; t < 6; t += 1 / 60) { car.update(1 / 60, { throttle: 1, steer: 0 }); far = Math.max(far, -car.state.p[2]); } return far; };
  const wall = { x: 0, z: -30, hx: 3, hz: 20, c: 0, s: 1, top: 50 }; assert.ok(run(wall) < 29, 'the wall lies across'); assert.ok(run({ ...wall, low: 10 }) > 40);
});

test('a railing across the axes is near where it is near, and as high as its bridge', () => {
  const rail = { x: 0, z: 0, hx: 12, hz: 0.2, c: 0, s: 1 }; assert.equal(gapTo(rail, 0, 9), 0); assert.ok(Math.abs(gapTo(rail, 9, 0) - 8.8) < 1e-9); assert.equal(gapTo({ x: 0, z: 0, r: 2 }, 5, 0), 3);
  const b = { ya: 200, yb: 140, len: 280 }; assert.equal(rise(b, 0), 200); assert.equal(rise(b, 30), 200); assert.equal(rise(b, 140), 170); assert.equal(rise(b, 260), 140);
});
