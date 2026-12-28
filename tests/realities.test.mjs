// Two realities in one sky: both histories from one day, the same numbers as the command line, and a worker that can be stopped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AU_KM } from '../src/bodies.js';
import { MAX_BYTES, MAX_DAYS, TRACKED, jupiterRecipe, makeTracks, placeOn, separationKm, usefulGain } from '../src/solar/realities.js';
import { createTrackRunner } from '../src/solar/realities-client.js';

const T = 9858.4, recipe = jupiterRecipe(T), tracks = makeTracks(recipe), CLI = new URL('../tools/scenario.mjs', import.meta.url).pathname;

// what `node tools/scenario.mjs file --day N` says about the distance between the two
async function direct(input, day, names) {
  const dir = await mkdtemp(join(tmpdir(), 'realities-'));
  try {
    const [a, b] = await Promise.all([{ ...input, commands: [] }, input].map(async (r, k) => {
      const file = join(dir, `${k}.json`); await writeFile(file, JSON.stringify(r));
      return JSON.parse((await promisify(execFile)(process.execPath, [CLI, file, '--day', String(day)], { maxBuffer: 1e8 })).stdout);
    }));
    assert.equal(a.t, b.t, 'the same instant');
    return names.map((name) => { const i = 3 * a.bodies.indexOf(name), from = (s, k) => s.pos[i + k] - s.pos[k]; return Math.hypot(...[0, 1, 2].map((k) => (from(b, k) - from(a, k)) * AU_KM)); });
  } finally { await rm(dir, { recursive: true }); }
}

test('both begin at the same places on the same whole day, and only Jupiter is another one', () => {
  assert.deepEqual(recipe, { version: 1, epochDays: 9858, days: 365, commands: [{ day: 0, body: 'Jupiter', op: 'mass', factor: 3 }] });
  for (const name of TRACKED) assert.equal(separationKm(tracks, name, 0), 0);
  assert.ok(separationKm(tracks, 'Earth', 200) > 1e4 && separationKm(tracks, 'Earth', 200) < 1e5);
  assert.equal(separationKm(tracks, 'Moon', 3), null);
});

test('back from day 365 to day 30: the same distances as the command line', async () => {
  assert.ok(separationKm(tracks, 'Earth', 365) > 0);
  assert.deepEqual(TRACKED.map((name) => separationKm(tracks, name, 30)), await direct(recipe, 30, TRACKED));
});

test('Jupiter as it is: nothing moves apart', () => {
  const same = makeTracks(jupiterRecipe(T, { factor: 1, days: 60 }));
  for (let day = 0; day <= 60; day++) for (const name of TRACKED) assert.equal(separationKm(same, name, day), 0);
  assert.equal(usefulGain(same), 1); assert.deepEqual(same.fell, []);
});

test('the size has a limit, and more than a year is refused', () => {
  assert.equal(tracks.here.byteLength + tracks.there.byteLength, MAX_BYTES);
  assert.ok(MAX_BYTES < 300 * 1024, `${MAX_BYTES} bytes`); assert.equal(MAX_DAYS, 365);
  for (const bad of [{ days: 366 }, { days: 0 }, { days: 1.5 }, { factor: 101 }]) assert.throws(() => jupiterRecipe(T, bad), RangeError);
  assert.throws(() => jupiterRecipe(40000), RangeError); assert.throws(() => makeTracks({ ...recipe, days: 366 }), RangeError);
});

test('magnifying stretches the way between the two and nothing else', () => {
  const e = TRACKED.indexOf('Earth'), a = placeOn(tracks, 'here', e, 200), b = placeOn(tracks, 'there', e, 200), far = placeOn(tracks, 'there', e, 200, 1000);
  far.forEach((x, k) => assert.ok(Math.abs(x - a[k] - 1000 * (b[k] - a[k])) < 1e-12));
  assert.deepEqual(placeOn(tracks, 'here', e, 200, 1000), a); assert.equal(usefulGain(tracks), 1000);
});

// a worker that answers when it is told to, as a real one may after it has been ended
function fakes() {
  const made = [];
  return { made, make() { const w = { ended: 0, sent: null, postMessage(x) { this.sent = x; }, terminate() { this.ended++; } }; made.push(w); return w; } };
}
test('cancelling ends the worker, a late answer changes nothing, and the next run is right', async () => {
  const { made, make } = fakes(), runner = createTrackRunner(make), seen = [];
  const first = runner.run(recipe, (p) => seen.push(p)), hear = made[0].onmessage;
  hear({ data: { progress: 0.1 } }); assert.ok(runner.cancel()); await assert.rejects(first, /cancelled/);
  assert.equal(made[0].ended, 1); assert.equal(runner.busy, false); assert.equal(made[0].onmessage, null);
  const second = runner.run(recipe, (p) => seen.push(p)); let done = null; second.then((t) => { done = t; });
  hear({ data: { progress: 0.9 } }); hear({ data: { tracks: 'old' } }); await Promise.resolve();
  assert.equal(done, null); assert.deepEqual(seen, [0.1]); assert.ok(runner.busy);
  made[1].onmessage({ data: { tracks: makeTracks(made[1].sent) } });
  const got = await second; assert.equal(made[1].ended, 1); assert.equal(runner.cancel(), false);
  assert.deepEqual([separationKm(got, 'Earth', 30)], await direct(recipe, 30, ['Earth']));
});
test('another request ends the one before; a failure ends the worker as well', async () => {
  const { made, make } = fakes(), runner = createTrackRunner(make), a = runner.run(recipe), b = runner.run(recipe);
  await assert.rejects(a, /cancelled/); assert.equal(made[0].ended, 1);
  made[1].onerror({ message: 'broken' }); await assert.rejects(b, /broken/); assert.equal(made[1].ended, 1);
  const c = runner.run(recipe); made[2].onmessage({ data: { error: 'no' } }); await assert.rejects(c, /no/); assert.equal(runner.busy, false);
  const thrown = createTrackRunner(() => ({ postMessage() { throw new Error('will not send'); }, terminate() { this.ended = true; } }));
  await assert.rejects(thrown.run(recipe), /will not send/); assert.equal(thrown.busy, false);
  await assert.rejects(createTrackRunner(() => { throw new Error('none'); }).run(recipe), /none/);
});

test('the worker sends its progress, then the tracks, or what is wrong', async (t) => {
  const out = []; globalThis.self = { postMessage: (m) => out.push(m) }; t.after(() => { delete globalThis.self; });
  await import('../src/solar/realities-worker.js');
  const short = jupiterRecipe(T, { days: 40 }); self.onmessage({ data: short });
  assert.ok(out.length > 5 && out.length < 25); const { tracks: got } = out.at(-1);
  assert.equal(separationKm(got, 'Earth', 30), separationKm(tracks, 'Earth', 30));
  self.onmessage({ data: { ...short, days: 900 } }); assert.match(out.at(-1).error, /365/);
});
