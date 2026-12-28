// A civilization falls silent: the same events as the command line, and nothing about a star before its signal is here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { observe } from '../src/galaxy/civilizations.js';
import { localSites } from '../src/galaxy/local-signals.js';
import { LAST_YEAR, OPENS_AT, SEED, eventText, pictureAt, sentence, silenceStory } from '../src/galaxy/silence.js';
import { createModeExits } from '../src/galaxy/mode-exits.js';

const read = (file) => readFileSync(new URL('../public/sky/' + file, import.meta.url));
const meta = JSON.parse(read('sky.json')), bytes = read('stars.bin');
const sites = localSites(meta, new Float32Array(bytes.buffer, bytes.byteOffset, 3 * meta.stars.n));
const story = silenceStory(sites), names = sites.map((s) => s.id);
// all that a view can draw, write or tell in this year
const everything = (year, view) => { const p = pictureAt(story, year, view); return JSON.stringify(p) + sentence(story, p) + p.events.map((e) => eventText(e, view)).join(); };

test('the view and the command line give the same events', () => {
  const cli = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('../tools/civilizations.mjs', import.meta.url)), String(SEED)], { encoding: 'utf8', maxBuffer: 1e8 }));
  assert.equal(cli.seed, SEED); assert.deepEqual(story.history, cli.history);
  assert.deepEqual(pictureAt(story, 50, 'earth').events, cli.earth);
  const { events } = pictureAt(story, LAST_YEAR);
  assert.deepEqual(events.filter((e) => e.event === 'signal').map((e) => [e.id, e.at, e.from ?? null]), cli.history.map((h) => [h.id, h.born, h.from]));
  assert.deepEqual(events.filter((e) => e.event === 'silence').map((e) => [e.id, e.at]), cli.history.map((h) => [h.id, h.died]));
});

test('it opens in the year in which Wolf 359 is silent and still unknown here', () => {
  const p = pictureAt(story, OPENS_AT), wolf = p.settlements.find((s) => s.id === 'Wolf 359');
  assert.equal(wolf.silent.toFixed(2), '9.31'); assert.ok(wolf.lead < Math.hypot(...wolf.xyz)); assert.deepEqual(p.hearing, []);
  assert.match(sentence(story, p), /Wolf 359 has been silent since year 9\.31, but on Earth it is still unknown.*arrives in year 15\.10/);
});

test('seen from Earth nothing is known before the exact moment, and again after rewinding', () => {
  const at = observe(story.history, LAST_YEAR).find((e) => e.event === 'signal'), before = at.at - 1e-9;
  assert.equal(at.id, 'Wolf 359'); assert.equal(at.at.toFixed(2), '15.10');
  for (let round = 0; round < 2; round++) {
    const early = pictureAt(story, before, 'earth');
    assert.deepEqual([early.settlements, early.probes, early.hearing, early.events], [[], [], [], []]);
    for (const n of names) assert.ok(!everything(before, 'earth').includes(n), n);
    const now = pictureAt(story, at.at, 'earth');
    assert.deepEqual(now.events, [at]); assert.deepEqual(now.settlements.map((s) => s.id), ['Wolf 359']); assert.deepEqual(now.hearing, ['Wolf 359']);
    assert.ok(Math.abs(now.settlements[0].lead - Math.hypot(...now.settlements[0].xyz)) < 1e-9, 'the front stands at the Earth');
  }
});

test('in every year the Earth names only whom it has heard, and never a probe', () => {
  for (let y = 0; y <= LAST_YEAR; y += 0.25) {
    const heard = new Set(observe(story.history, y).map((e) => e.id)), all = everything(y, 'earth');
    for (const n of names) if (!heard.has(n)) assert.ok(!all.includes(n), `${n} in ${y}`);
    assert.ok(!/probe from|sends out/.test(all)); assert.deepEqual(pictureAt(story, y, 'earth').probes, []);
  }
});

test('the probe is where a tenth of the speed of light has brought it, and its goal is told on arrival', () => {
  const [p] = pictureAt(story, 30).probes, flown = Math.hypot(...p.b.map((x, k) => x - p.a[k]));
  assert.ok(Math.abs(flown - 0.1 * (30 - p.since)) < 1e-9); assert.equal(p.to, null); assert.ok(!everything(30, 'source').includes('Lalande'));
  assert.equal(pictureAt(story, 48).probes[0].to, 'Lalande 21185'); assert.deepEqual(pictureAt(story, 7).probes, []);
});

test('years and views that do not exist are refused; other modes end it', () => {
  for (const y of [-1, 61, NaN, '12']) assert.throws(() => pictureAt(story, y), RangeError);
  assert.throws(() => pictureAt(story, 12, 'toString'), RangeError);
  let closed = 0; const nothing = () => {};
  createModeExits(() => ({ backstage: {}, photon: { end: nothing }, glass: { stop: nothing }, silence: { close: () => closed++ } })).outFirst(nothing)();
  assert.equal(closed, 1);
});
