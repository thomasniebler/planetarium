// The invented galaxies beyond the surveys (src/galaxy/beyond*.js): where they may be, that a name keeps its galaxy, and
// that there is never more of them, or of the work for them, than agreed
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CLASSES, EDGE, SOUTH_OF, allowed, bubbleAt, cellGalaxies, findGalaxy, isUncharted, mayHold, nameOf, webAt } from '../src/galaxy/beyond.js';
import { BATCH, createStream } from '../src/galaxy/beyond-stream.js';
import { comoving, readSouth } from '../src/galaxy/south.js';
import { findStar, inventGalaxy, starsNear } from '../src/galaxy/deepfield.js';

const sky = (f) => readFile(new URL(`../public/sky/${f}`, import.meta.url));
const dec = ([x, y, z]) => Math.atan2(z, Math.hypot(x, y)) * 180 / Math.PI;
const places = (g) => Array.from({ length: g.n }, (_, i) => [0, 1, 2].map((k) => g.c[k] * CLASSES[g.level].cell + g.at[3 * i + k]));
const plain = (g) => ({ ...g, c: [...g.c] });

test('no galaxy or quasar of the page lies where galaxies are invented', async () => {
  const meta = JSON.parse(await sky('cosmos.json')), far = comoving(meta.cosmology);
  assert.ok(far(meta.galaxies.zMax) < EDGE, 'the edge lies beyond the surveys');
  const file = await sky('cosmos.bin'), all = meta.galaxies.n + meta.quasars.n, a = new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + 6 * all)); let inside = 0;
  for (let i = 0; i < all; i++) { const u = i < meta.galaxies.n ? meta.galaxies.unitMpc : meta.quasars.unitMpc; if (allowed(a[3 * i] * u, a[3 * i + 1] * u, a[3 * i + 2] * u)) inside++; }
  const sm = JSON.parse(await sky('south.json')), raw = await sky('south.bin'), s = readSouth(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), sm);
  for (let i = 0; i < s.n; i++) if (allowed(s.place[3 * i] * sm.unitMpc, s.place[3 * i + 1] * sm.unitMpc, s.place[3 * i + 2] * sm.unitMpc)) inside++;
  assert.equal(inside, 0);
});

test('cells across the two borders are cut galaxy by galaxy, and the Boötes void stays empty', () => {
  const at = (d, r) => [r * Math.cos(d * Math.PI / 180), 0, r * Math.sin(d * Math.PI / 180)];
  assert.equal(allowed(...at(SOUTH_OF + 1e-6, 2000)), false); assert.equal(allowed(...at(SOUTH_OF - 1e-6, 2000)), true);
  let cut = 0;
  for (const p of [at(-25, 2000), at(-60, EDGE)]) CLASSES.forEach(({ cell }, l) => {
    const g = cellGalaxies(l, p.map((x) => Math.floor(x / cell))); if (g.n) cut++;
    for (const q of places(g)) { assert.ok(dec(q) < SOUTH_OF, `declination ${dec(q)}`); assert.ok(Math.hypot(...q) > EDGE); }
  });
  assert.ok(cut >= 3, 'some of these cells hold something');
  const a = 218.5 * Math.PI / 180, d = 46 * Math.PI / 180;
  for (const r of [215, 1500, 5000]) CLASSES.forEach(({ cell }, l) => { const c = [Math.cos(a) * Math.cos(d), Math.sin(a) * Math.cos(d), Math.sin(d)].map((x) => Math.floor(x * r / cell)); assert.equal(mayHold(l, c), false); assert.equal(cellGalaxies(l, c).n, 0); });
});

test('a cell that is passed over as empty is empty', () => {
  for (let i = 0; i < 300; i++) {
    const l = i % 3, { cell } = CLASSES[l], c = [(i * 7) % 11 - 5, (i * 5) % 9 - 4, -((i * 3) % 13) - 1]; if (mayHold(l, c)) continue;
    for (let k = 0; k < 200; k++) assert.equal(allowed(...c.map((x, j) => (x + ((k * (0.618 + 0.137 * j)) % 1)) * cell)), false);
  }
});

test('the same cell is the same in any order, and a name leads back to its galaxy', () => {
  const cells = [[0, [2, -3, -15]], [1, [0, -1, -5]], [2, [0, 0, -2]]], first = cells.map(([l, c]) => plain(cellGalaxies(l, c)));
  for (const i of [2, 0, 1]) assert.deepEqual(plain(cellGalaxies(...cells[i])), first[i]);
  for (const g of first) {
    assert.ok(g.n > 50, `${g.n} galaxies`);
    for (const i of [0, g.n >> 1, g.n - 1]) {
      const name = nameOf(g.level, g.c, g.id[i]), f = findGalaxy(name.toLowerCase());
      assert.equal(f.name, name); assert.deepEqual(f.at, places(g)[i]); assert.ok(isUncharted(name));
    }
  }
  for (const none of ['Uncharted 2A6.1.r.28', 'Uncharted 1A6.1.r.zzz', 'Uncharted 1A0.0.0.1', 'Uncharted', 'Frontier', 'SDSS G5']) assert.equal(findGalaxy(none), null, none);
});

// (changing the generator moves every galaxy and breaks links: then GENERATOR has to go up, and this line with it)
test('generator 1 stays as it is', () => {
  const g = findGalaxy('Uncharted 1A6.1.r.28'); assert.ok(g, 'the galaxy the idea flies to');
  assert.deepEqual(g.at.map((x) => +x.toFixed(4)), [336.0543, -12.2319, -1271.2274]); assert.equal(bubbleAt(g.at), 'Ithaeae Void');
});

test('a star in such a galaxy is found by its name as well', () => {
  const g = findGalaxy('Uncharted 1A6.1.r.28'), isle = (key) => { const f = findGalaxy(key); return f && inventGalaxy({ key: f.name, name: f.name, centre: f.at.map((x) => x * 1e6) }); };
  const [{ star }] = starsNear(isle(g.name), [3000, 0, 0]);
  assert.equal(findGalaxy(star.name), null); assert.deepEqual(findStar(star.name, isle).at, star.at);
});

test('the walls and threads go on across every border', () => {
  for (const [l, size] of [[0, 105], [1, 400], [2, 1600]]) for (let i = 0; i < 4000; i++) {
    const a = ((i * 0.618) % 1) * 30 - 15, b = ((i * 0.755) % 1) * 30 - 15, edge = ((i % 40) - 20) / 2, p = [edge * size, a * size, b * size], e = 1e-6 * size;      // (the middle and the sides of the grid's cubes)
    assert.ok(Math.abs(webAt(l, p[0] - e, p[1], p[2]) - webAt(l, p[0] + e, p[1], p[2])) < 1e-3);
  }
});

// a worker that answers when told to
function bench() {
  const made = [];
  const spawn = () => { const w = { posted: [], dead: false, postMessage(m) { this.posted.push(m); }, terminate() { this.dead = true; }, answer() { const m = this.posted.at(-1); this.onmessage?.({ data: { job: m.job, cells: m.cells.map(([l, c]) => cellGalaxies(l, c)) } }); } }; made.push(w); return w; };
  return { made, spawn };
}
const settle = (s, w, at) => { for (let i = 0; i < 400 && s.state.waiting; i++) { w.answer(); s.update(at); } };

test('one job at a time, and never more cells than agreed, however far one flies', () => {
  const { made, spawn } = bench(), s = createStream({ reach: 1, spawn });
  for (let i = 0; i < 30; i++) { const at = [300 * i, -200 * i, -1500 - 250 * i]; s.update(at); const sent = made[0].posted.length; s.update(at); assert.equal(made[0].posted.length, sent, 'no second job while one is under way'); made[0].answer(); assert.ok(s.state.cells <= s.most); assert.ok(made[0].posted.every((m) => m.cells.length <= BATCH)); }
  assert.equal(made.length, 1); assert.equal(s.most, 27 * 3);
});

test('what one sees does not depend on the way there', () => {
  const at = [100, -300, -2400], see = (way) => { const { made, spawn } = bench(), s = createStream({ reach: 1, spawn }); for (const p of way) { s.update(p); if (p !== at) made[0].answer(); } settle(s, made[0], at); return s.sets.map((x) => Object.fromEntries([...x.cells].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, g]) => [k, g.id]))); };
  assert.deepEqual(see([at]), see([[2000, 0, -1400], [900, 200, -5000], [150, -300, -2600], at]));
});

test('an answer that comes too late changes nothing', () => {
  const { made, spawn } = bench(), s = createStream({ reach: 1, spawn }), at = [0, 0, -2000];
  s.update(at); const old = made[0], late = old.onmessage, job = old.posted[0]; s.stop();
  assert.equal(old.dead, true); assert.equal(old.onmessage, null);
  late({ data: { job: job.job, cells: job.cells.map(([l, c]) => cellGalaxies(l, c)) } }); assert.equal(s.state.cells, 0);
  s.update(at); assert.equal(made.length, 2);
  late({ data: { job: job.job, cells: job.cells.map(([l, c]) => cellGalaxies(l, c)) } }); assert.equal(s.state.cells, 0, 'not even into the next one');
  s.update([0, 0, -9000]); made[1].answer(); for (const x of s.sets) for (const k of x.cells.keys()) assert.ok(x.want.has(k), 'nothing from where one no longer is');
});

test('Low has the same galaxies as High, only fewer cells of them', () => {
  const at = [100, -300, -2400], keys = (reach) => { const s = createStream({ reach, spawn: bench().spawn }); s.update(at); return s.sets.map((x) => new Set(x.want.keys())); }, low = keys(2), high = keys(3);
  low.forEach((set, l) => { assert.ok(set.size < high[l].size); for (const k of set) assert.ok(high[l].has(k)); });
});

test('the nearest galaxy is the nearest one, and a worker that fails is reported, not asked for ever', (t) => {
  const { made, spawn } = bench(), s = createStream({ reach: 1, spawn }), at = [50, -250, -2100]; s.update(at); settle(s, made[0], at);
  const n = s.nearest(at), best = Math.min(...s.sets.flatMap((x) => [...x.cells.values()]).flatMap(places).map((p) => Math.hypot(...p.map((x, k) => x - at[k])))); assert.ok(Math.abs(n.d - best) < 1e-9);
  t.mock.method(console, 'error', () => {});
  const bad = createStream({ reach: 1, spawn() { throw new Error('no workers here'); } }); bad.update(at); bad.update(at); assert.equal(bad.state.failed, true); assert.equal(bad.state.cells, 0);
});
