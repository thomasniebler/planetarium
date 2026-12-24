import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, AU_KM } from '../src/bodies.js';
import { Sim } from '../src/physics.js';
import { compareJupiter } from '../src/solar/experiment.js';
import { snapshot, restoreSnapshot, replayScenario, scenarioLink, scenarioFromLink } from '../src/solar/scenario.js';

const mass = { day: 0, op: 'mass', body: 'Jupiter', factor: 1.01 };
const kick = { day: 2, op: 'kick', body: 'Earth', deltaKmS: [1, 0, -0.5] };
const recipe = { version: 1, epochDays: 0, days: 3, commands: [mass, kick] };
const base = 'https://example.org/app/?focus=Saturn';

test('checkpoint survives JSON, guest activation, collision and independent continuation', () => {
  const sim = new Sim(BODIES.filter((b) => !b.rock));      // (the place kept for a small body is not part of a checkpoint)
  sim.reset(9300.5);
  sim.gMult = 1.2;
  sim.summon(sim.index.get('Second Sun'), [30, 0, 0], [0, 1, 0]);
  sim.merge(0, sim.index.get('Mercury'));
  sim.updateMasses();
  sim.advance(0.125);
  const data = JSON.parse(JSON.stringify(snapshot(sim)));
  const copy = restoreSnapshot(data);
  assert.deepEqual(copy, sim);
  copy.advance(0.25);
  sim.advance(0.25);
  assert.deepEqual(copy, sim);
  copy.events.length = 0;
  assert.equal(data.events.length, 1);
  assert.equal(sim.events.length, 1);
});

test('reject invalid checkpoint topology, catalogue and values', () => {
  const sim = replayScenario(recipe, 0);
  for (const corrupt of [
    d => d.bodies.reverse(), d => d.pos.pop(), d => d.vel[3] = Infinity,
    d => d.alive[0] = 2, d => d.parent[1] = 1,
    d => { d.alive[1] = 0; d.mergedInto[1] = 1; },
    d => { d.events = [{ dead: -1, into: 0, t: 1 }]; },
  ]) {
    const data = snapshot(sim);
    corrupt(data);
    assert.throws(() => restoreSnapshot(data), RangeError);
  }
});

test('shared link agrees with the Jupiter CLI and leaves the original URL intact', () => {
  const url = new URL(base);
  const link = scenarioLink({ ...recipe, commands: [mass] }, url);
  assert.equal(url.href, base);
  assert.ok(link.startsWith('https://example.org/app/#scenario='));
  const sim = replayScenario(scenarioFromLink(link));
  const earth = sim.osculating(sim.index.get('Earth')).r.map(x => x * AU_KM);
  assert.deepEqual(earth, compareJupiter({ days: 3 }).samples.at(-1).perturbed);
});

test('rewind replays to the selected day, applying same-day commands in order', () => {
  const input = { ...recipe, commands: [mass, { ...mass, factor: 1.02 }, kick] };
  const before = replayScenario(input, 1);
  const reference = before.fork();
  for (let i = 0; i < 256; i++) reference.advance(1 / 256);
  const after = replayScenario(input, 2);
  assert.equal(after.massMult[after.index.get('Jupiter')], 1.02);
  const ix = 3 * after.index.get('Earth');
  assert.equal(after.vel[ix], reference.vel[ix] + 86400 / AU_KM);
  assert.equal(after.vel[ix + 2], reference.vel[ix + 2] - 43200 / AU_KM);
  assert.deepEqual(replayScenario(input, 1), before);
});

test('validate the full plan before partial replay and cap work and link sizes', () => {
  for (const invalid of [{ version: 2 }, { days: 366 }, { epochDays: 1.5 }, { unexpected: 1 },
    { commands: [kick, mass] }, { commands: Array(65).fill(mass) },
    ...[{ day: 4 }, { op: 'unknown' }, { factor: '2' }, { factor: -1 }, { body: 'Mars2' }].map(change =>
      ({ commands: [{ ...mass, ...change }] })), { commands: [{ ...kick, deltaKmS: [1, 2, 101] }] }]) {
    assert.throws(() => replayScenario({ ...recipe, ...invalid }, 0), RangeError);
  }
  assert.throws(() => scenarioFromLink(base), RangeError);
  assert.throws(() => scenarioFromLink(base + '#scenario=' + 'x'.repeat(8192)), RangeError);
  assert.throws(() => scenarioLink({ ...recipe, commands: Array(64).fill({ ...kick, deltaKmS: [Math.PI, Math.PI, Math.PI] }) }, base), RangeError);
  assert.throws(() => replayScenario(recipe, 4), RangeError);
});

test('the toolbar and shared recipes use the main page only', async () => {
  const { readFile } = await import('node:fs/promises');
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /id="open-experiment"[^>]+aria-controls="experiment"/);
  assert.match(index, /<dialog id="experiment"/);
  assert.match(index, /src="\/src\/solar\/experiment-panel.js"/);
  const old = 'https://example.org/app/scenario.html#scenario=' + encodeURIComponent(JSON.stringify(recipe));
  const canonical = scenarioLink(scenarioFromLink(old), old);
  assert.equal(new URL(canonical).pathname, '/app/');
  assert.deepEqual(scenarioFromLink(canonical), recipe);
});

test('the experiment worker compares both histories and reports malformed commands', async t => {
  let response;
  globalThis.self = { postMessage: value => { response = value; } };
  t.after(() => { delete globalThis.self; });
  await import('../src/solar/experiment-worker.js');
  const run = commands => {
    self.onmessage({ data: { input: { ...recipe, commands }, stop: 3 } });
    return response;
  };
  assert.equal(run([]).samples.at(-1).separationKm, 0);
  const expected = compareJupiter({ days: 3 }).samples.at(-1).separationKm;
  assert.equal(run([mass]).samples.at(-1).separationKm, expected);
  assert.match(run([{ ...mass, factor: -1 }]).error, /Mass factor/);
});

test('orbit magnification changes only the projection, including the null and merger cases', async () => {
  const { project } = await import('../src/solar/trails.js');
  const { compareScenario } = await import('../src/solar/experiment.js');
  const samples = compareScenario(recipe);
  const original = structuredClone(samples);
  const normal = project(samples, false), enlarged = project(samples, true);
  assert.equal(normal.gain, 1);
  assert.ok(enlarged.gain > 1);
  assert.deepEqual(samples, original);
  assert.equal(samples[0].separationKm, 0);
  assert.ok(samples.at(-1).separationKm > 0);
  assert.equal(project(compareScenario({ ...recipe, commands: [] }), true).gain, 1);
  assert.equal(project([{ reference: [1,0,0], perturbed: null }], true).paths[0][1], null);
});
