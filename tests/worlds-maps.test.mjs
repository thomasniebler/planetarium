// The maps of the solid worlds (public/worlds) against what is known about them
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { BODIES } from '../src/bodies.js';
import { inflate, unpack } from '../src/earth/data.js';
import { hasMap, WORLDS } from '../src/solar/worlds.js';

const file = (name) => new URL(`../public/worlds/${name}`, import.meta.url), W = 2048, H = 1024;
async function heights(name) {
  const [raw] = unpack(await inflate(await readFile(file(`${name.toLowerCase()}.bin`))), W, 1), [lo, step] = WORLDS[name].heights;
  assert.equal(raw.length, W * H);
  return (lat, lon) => lo + step * raw[Math.floor((90 - lat) / 180 * H) * W + Math.floor((lon + 180) / 360 * W)];      // degrees north and east
}

test('every mapped world is a body of the page and has its files', async () => {
  for (const [name, w] of Object.entries(WORLDS)) {
    const f = name.toLowerCase(); assert.ok(BODIES.some((b) => b.name === name), name);
    const want = [...(w.slopesOnly ? [`${f}-n`] : [f]), ...(w.heights ? [`${f}-n`] : []), ...(w.big ?? []).map((k) => (k === 'c' ? `${f}-8k` : `${f}-n-8k`))];
    for (const n of want) assert.ok((await stat(file(`${n}.avif`))).size > 50000, n);
    assert.equal(hasMap({ name }), !w.slopesOnly);
  }
  assert.ok(!hasMap({ name: 'Earth' }));
});

test('the scale of the heights is the one they were packed with', async () => {
  const packed = JSON.parse(await readFile(file('heights.json')));
  assert.deepEqual(Object.keys(packed).sort(), Object.keys(WORLDS).filter((n) => WORLDS[n].heights).map((n) => n.toLowerCase()).sort());
  for (const [n, w] of Object.entries(WORLDS)) if (w.heights) assert.deepEqual(w.heights, [packed[n.toLowerCase()].lo, packed[n.toLowerCase()].step], n);
});

test('places are where they belong, the right way round', async () => {
  const moon = await heights('Moon'), mercury = await heights('Mercury'), pluto = await heights('Pluto');
  assert.ok(moon(-43.3, -11.2) < moon(-43.3, -9.4) - 2000, `Tycho is a hole: ${moon(-43.3, -11.2)}, its rim ${moon(-43.3, -9.4)}`);
  assert.ok(moon(-53, -169) < -5000, `the South Pole-Aitken basin, far side: ${moon(-53, -169)}`);
  assert.ok(moon(5.4, -158.6) > 9000, `the highest place, far side: ${moon(5.4, -158.6)}`);
  assert.ok(mercury(30.5, 170.2) < 0, `Caloris: ${mercury(30.5, 170.2)}`);
  assert.ok(pluto(20, 175) < pluto(20, 140), `Sputnik Planitia lies below the land west of it: ${pluto(20, 175)}, ${pluto(20, 140)}`);
});
