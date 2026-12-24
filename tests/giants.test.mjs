// The giants as Hubble saw them and the rings (public/worlds) against what is known about them
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { BODIES } from '../src/bodies.js';
import { GIANTS, giantUniforms, isGiant } from '../src/solar/giants.js';
import { madeTable, ringTable, uranusTable } from '../src/solar/rings.js';
import { hasMap } from '../src/solar/worlds.js';

const file = (name) => new URL(`../public/worlds/${name}`, import.meta.url), body = (n) => BODIES.find((b) => b.name === n);

test('all four giants have a map and are no solid ground', async () => {
  for (const n of Object.keys(GIANTS)) { assert.ok(body(n), n); assert.ok(isGiant(body(n)) && !hasMap(body(n)), n); assert.ok((await stat(file(`${n.toLowerCase()}.avif`))).size > 5000, n); assert.ok(body(n).atmo, n); }
  assert.ok((await stat(file('giants.webp'))).size > 5000); assert.ok(!isGiant(body('Earth')));
  assert.equal(giantUniforms(GIANTS.Saturn, 0.9).uFlat.value, 0.9);
});

// an RGB PNG of 8 bits, as Pillow writes it
async function png(name) {
  const b = await readFile(file(name)), w = b.readUInt32BE(16), h = b.readUInt32BE(20), parts = []; assert.equal(b[25], 2);
  for (let at = 8; at < b.length;) { const n = b.readUInt32BE(at); if (b.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + n)); at += 12 + n; }
  const raw = inflateSync(Buffer.concat(parts)), rows = [], s = 3 * w;
  for (let y = 0; y < h; y++) {
    const kind = raw[y * (s + 1)], up = rows[y - 1], r = Uint8Array.from(raw.subarray(y * (s + 1) + 1, (y + 1) * (s + 1)));
    for (let i = 0; i < s; i++) { const a = i > 2 ? r[i - 3] : 0, o = up?.[i] ?? 0, c = i > 2 ? up?.[i - 3] ?? 0 : 0, p = a + o - c, d = [Math.abs(p - a), Math.abs(p - o), Math.abs(p - c)]; r[i] += [0, a, o, (a + o) >> 1, d[0] <= d[1] && d[0] <= d[2] ? a : d[1] <= d[2] ? o : c][kind]; }
    rows.push(r);
  }
  return { w, rows };
}
test("Saturn's rings lie where they were measured", async () => {
  const { w, rows } = await png('saturn-rings.png'), at = (km) => rows[1][3 * Math.round((km / 60268 - 1.11) / 1.24 * w - 0.5)] / 255 * 2.5;
  assert.equal(at(70000), 0); assert.equal(at(139000), 0);                                   // nothing one could see inside C and outside A
  assert.ok(at(82000) > 0.02 && at(82000) < 0.2, `C ${at(82000)}`); assert.ok(at(107000) > 0.9, `B ${at(107000)}`);
  assert.ok(at(119500) < 0.25, `Cassini's division ${at(119500)}`); assert.ok(at(127000) > 0.3 && at(127000) < 1, `A ${at(127000)}`);
  assert.ok(at(133580) < 0.75 * at(131500), "Encke's gap");
});

test('tables for the other rings', () => {
  const u = uranusTable(body('Uranus').ring), n = u.map.image.width, d = u.map.image.data; let best = 0; for (let i = 0; i < n; i++) if (d[4 * (n + i)] > d[4 * (n + best)]) best = i;
  assert.ok(Math.abs((u.inner + (best + 0.5) / n * (u.outer - u.inner)) * body('Uranus').radiusKm - 51149) < 150);          // epsilon, the brightest
  const r = { inner: 1.4, outer: 2.2, style: 0 }, a = madeTable(r, 12.5, [1, 0.8, 0.6]), b = madeTable(r, 12.5, [1, 0.8, 0.6]); assert.deepEqual(a.map.image.data, b.map.image.data); assert.ok(a.map.image.data.some((v) => v > 20));
  assert.equal(ringTable({ inner: 1, outer: 2 }, () => 2.5, () => [1, 1, 1], 4).map.image.data[16], 255);
});
