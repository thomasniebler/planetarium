import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflate, unpack, GLOBE_W, GLOBE_H } from '../src/earth/data.js';
import { DEEPEST, END, factsIn, ICE, kindIn, LAYER, marsIn, NEWS, newsBetween, SHORE, WET } from '../src/solar/terraform.js';
import { kindOf } from '../src/solar/landing.js';
import { createField } from '../src/surface/field.js';
import { SPECS } from '../src/surface/test-specs.js';
import { surfaceForTest } from './support/surface.mjs';

const [raw] = unpack(await inflate(await readFile(new URL('../public/mars/height.bin', import.meta.url))), GLOBE_W, 1);
const metres = Float32Array.from(raw, (v) => v - 10000);
const at = (lat, lon) => metres[Math.floor((90 - lat) / 180 * GLOBE_H) * GLOBE_W + Math.floor((lon + 180) / 360 * GLOBE_W)];      // degrees north and east

test('the relief is that of Mars, the right way round', () => {
  assert.equal(raw.length, GLOBE_W * GLOBE_H);
  assert.ok(at(18.65, -133.8) > 19000, `Olympus Mons: ${at(18.65, -133.8)}`);
  assert.ok(at(-42.4, 70.5) < -6000, `Hellas: ${at(-42.4, 70.5)}`);
  assert.ok(at(-4.6, 137.4) < -4300, `Gale, where Curiosity landed: ${at(-4.6, 137.4)}`);
  assert.ok(at(65, -30) < -4000 && at(-60, 0) > 500, 'low in the north, high in the south');
});

test('the water is what the heights say: the known ice gives 34 m, the old shoreline takes 128 m', () => {
  const layer = (sea) => { let sum = 0, all = 0; for (let y = 0; y < GLOBE_H; y++) { const w = Math.cos((0.5 - (y + 0.5) / GLOBE_H) * Math.PI); for (let x = 0; x < GLOBE_W; x++) { sum += w * Math.max(0, sea - metres[y * GLOBE_W + x]); all += w; } } return sum / all; };
  assert.ok(Math.abs(layer(ICE) - 34) < 2, `ice: ${layer(ICE)}`);
  for (const [sea, m] of LAYER) assert.ok(Math.abs(layer(sea) - m) < 2, `${sea} m: ${layer(sea)}, table ${m}`);
  assert.equal(marsIn(END).seaM, SHORE);
});

test('the years go one way: warmer, denser, wetter, greener; and all of it says that it is invented', () => {
  assert.equal(marsIn(0), null); assert.equal(marsIn('nonsense'), null); assert.equal(marsIn(5000).year, END);
  let last = marsIn(1);
  for (let y = 2; y <= END; y++) {
    const t = marsIn(y); assert.ok(t.invented);
    for (const k of ['pressureBar', 'tempK', 'green', 'clouds', 'blue', 'iceFrom', 'waterM']) assert.ok(t[k] >= last[k] - 1e-9, `${k} in ${y}`);
    assert.equal(t.wet, y >= WET); assert.equal(t.wet, t.seaM !== null); if (last.wet) assert.ok(t.seaM >= last.seaM); if (t.wet) assert.ok(t.seaM > DEEPEST);
    last = t;
  }
  assert.ok(Math.abs(marsIn(1).pressureBar - 0.006) < 0.002, 'it starts from today’s air');
  assert.equal(factsIn(null)[0], '0.006 bar'); assert.match(factsIn(marsIn(END)).join(), /sea level −3.8 km/);
});

test('each piece of news comes once on the way, and not on the way back', () => {
  const heard = []; for (let y = 0; y < END; y += 7) { const n = newsBetween(y, Math.min(END, y + 7)); if (n) heard.push(n); }
  assert.deepEqual(heard, NEWS.map(([, text]) => text)); assert.equal(newsBetween(END, 0), null);
});

test('Mars is a desert until water stays, and a desert again without the story', () => {
  const def = { name: 'Mars' };
  assert.equal(kindOf(def), 'desert'); assert.equal(kindOf({ ...def, terra: marsIn(WET - 1) }), 'desert'); assert.equal(kindOf({ ...def, terra: marsIn(WET) }), 'terran');
  assert.equal(kindIn(null), 'desert');
});

test('plants do not move the hills: far from the poles the land has the shape it had', () => {
  const p = { seed: 5, R: 3389500 }, was = createField({ ...p, kind: 'desert', living: false }), now = createField({ ...p, kind: 'terran', living: true, shape: 'desert', snowM: 12000 });
  const h = (f, lat, lon) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return f.height([Math.cos(a) * Math.cos(o), Math.sin(a), Math.cos(a) * Math.sin(o)], 10); };
  for (let k = 0; k < 40; k++) { const lat = (k * 7) % 40 - 20, lon = k * 9; assert.ok(Math.abs(h(was, lat, lon) - h(now, lat, lon)) < 0.01, `${lat}, ${lon}: ${h(was, lat, lon)} and ${h(now, lat, lon)}`); }
});

test('on foot the air changes, and what grows afterwards ends up whole', async (t) => {
  const { surface: s } = await surfaceForTest(t), S = s._debug.state, mars = structuredClone(SPECS.mars), then = marsIn(END), run = (sec) => { for (let x = 0; x < sec; x += 1 / 30) s.update(1 / 30); };
  const later = { ...mars, kind: 'terran', shape: 'desert', pressureBar: then.pressureBar, tempK: then.tempK, colors: { ...mars.colors, ground: [0.2, 0.4, 0.13], sky: then.sky, haze: then.haze } };
  s.enter(mars); run(0.2); s.breathe(later, 0.5); assert.ok(S.spec.pressureBar > 0.4 && S.spec.pressureBar < 0.6, `half way: ${S.spec.pressureBar} bar`);
  s.breathe(later, 1); assert.equal(S.spec.pressureBar, then.pressureBar); run(0.2); s.leave();
  s.enter(later); s.sprout({ soil: [0.62, 0.36, 0.2], water: 14, seconds: 1 }); if (S.world.water) assert.ok(S.world.water.mesh.position.y < -10, 'the water has yet to come'); run(1.2);
  assert.equal(S.grow, null); if (S.world.water) assert.ok(Math.abs(S.world.water.mesh.position.y) < 0.01, 'the water is there'); s.leave();
});
