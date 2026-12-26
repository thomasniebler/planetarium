import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SHIPS, FIRST, chooseShip, nextShip, shipKind, pushOut, unpack } from '../src/surface/gliders.js';

test('the gliders are what one starts with, the rocket stays', () => {
  assert.equal(shipKind(), FIRST); assert.deepEqual(Object.keys(SHIPS), ['kestrel', 'halcyon', 'rocket']);
  assert.equal(chooseShip('Halcyon'), 'Halcyon'); assert.equal(shipKind(), 'halcyon'); assert.equal(chooseShip('enterprise'), null); assert.equal(chooseShip('toString'), null); assert.equal(shipKind(), 'halcyon');
  assert.equal(nextShip(), 'Rocket'); assert.equal(nextShip(), 'Kestrel');
});

test('nobody walks through a ship, whichever way it stands', () => {
  for (const spec of Object.values(SHIPS)) for (const yaw of [0, 0.7, 2.5, -1.9]) for (let i = 0; i < 200; i++) {
    const a = i * 2.4, d = 9 * Math.sqrt(i / 200), x = 40 + d * Math.cos(a), z = -7 + d * Math.sin(a), by = pushOut(spec, 40, -7, yaw, x, z); if (!by) continue;
    const c = Math.cos(yaw), s = Math.sin(yaw), X = x + by[0] - 40, Z = z + by[1] + 7, p = [X * c - Z * s, X * s + Z * c];
    assert.ok(Math.hypot(...by) < 9, 'a push, not a throw'); assert.ok(spec.solid.every(([u, v, r]) => Math.hypot(p[0] - u, p[1] - v) > r - 1e-5), `${spec.name} ${yaw} ${i}`);
  }
  assert.equal(pushOut(SHIPS.kestrel, 0, 0, 0, 12, 0), null);
  const nose = pushOut(SHIPS.kestrel, 0, 0, Math.PI / 2, -6.4, 0.1); assert.ok(nose && nose[1] > 0, 'turned to the left its nose points to -x');
});

test('the files hold whole ships of the size the camera and the ground count on', () => {
  for (const name of ['kestrel', 'halcyon']) {
    const f = fs.readFileSync(new URL(`../public/ships/${name}.bin`, import.meta.url)), b = f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength), all = unpack(b, (p) => p.kind === 'solid'), body = unpack(b, (p) => p.kind === 'solid' && !p.gear); all.computeBoundingBox(); body.computeBoundingBox();
    const { min, max } = all.boundingBox; assert.ok(Math.abs(min.x + max.x) < 0.01, 'as wide on the left'); assert.ok(max.x > 6 && max.x < 8.5); assert.ok(Math.abs(min.y) < 0.03, 'stands on the ground'); assert.ok(body.boundingBox.min.y > 0.8, 'and not on its belly without the gear');
    assert.ok(Math.abs(max.y - SHIPS[name].top) < 1.6); assert.ok(min.z < -7.5 && max.z < 7.5, 'nose ahead'); assert.ok(all.index.count / 3 < 90000);
    // both halves are turned outwards: the shape has a volume, and the same on both sides
    const p = body.attributes.position, ix = body.index.array, vol = [0, 0]; for (let i = 0; i < ix.length; i += 3) { const [a, c, d] = [0, 1, 2].map((k) => [p.getX(ix[i + k]), p.getY(ix[i + k]), p.getZ(ix[i + k])]), v = (a[0] * (c[1] * d[2] - c[2] * d[1]) - a[1] * (c[0] * d[2] - c[2] * d[0]) + a[2] * (c[0] * d[1] - c[1] * d[0])) / 6; vol[a[0] + c[0] + d[0] > 0 ? 0 : 1] += v; }
    assert.ok(vol[0] > 1 && Math.abs(vol[0] - vol[1]) < 0.02 * vol[0], `${name}: ${vol}`);
    const u = all.attributes.uv; for (let i = 0; i < u.count; i += 97) assert.ok(u.getX(i) >= 0 && u.getX(i) <= 1);
  }
});
