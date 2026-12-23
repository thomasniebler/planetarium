import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RealityRegistry, RealityNavigation, REALITY_LIMITS } from '../src/galaxy/reality.js';

const rootInput = () => ({ schemaVersion: 1, generatorVersion: 'solar-catalogue-v1', modelVersion: 'solar-scenario-v1',
  seed: 'test', scenario: { version: 1, epochDays: 0, days: 3, commands: [] } });
const mass = { body: 'Jupiter', op: 'mass', day: 1, factor: 1.01 };
const addr = (realityId, epochDays = 1) => ({ realityId, epochDays, spatial: { frame: 'solar-body-au', body: 'Earth', offsetAU: [0, 0, 0] } });

test('reality identity is canonical and immutable even across registries', async () => {
  const r = new RealityRegistry(), s = new RealityRegistry();
  const a = rootInput(), b = rootInput();
  a.scenario.commands.push(mass);
  b.scenario.commands.push({ factor: 1.01, day: 1, op: 'mass', body: 'Jupiter' });
  const first = await r.root(a), second = await s.root(b);
  assert.equal(first.id, second.id);
  a.scenario.commands.length = 0;
  assert.equal(first.recipe.events.length, 1);
  assert.ok(Object.isFrozen(first.scenario.commands[0]));
  assert.equal((await r.root(b)).id, first.id);
  assert.equal(r.size, 1);
  assert.notEqual((await r.root({ ...b, seed: 'another' })).id, first.id);
});
test('forks inherit completed prefix, replace future, preserve original and null outcome', async () => {
  const r = new RealityRegistry();
  const original = await r.root(rootInput());
  const before = r.materialize(addr(original.id, 0));
  const baseline = r.materialize(addr(original.id, 2));
  const modified = await r.fork(original.id, 1, [mass]);
  assert.deepEqual(r.materialize(addr(modified.id, 0)), before);
  assert.notDeepEqual(r.materialize(addr(modified.id, 2)), baseline);
  assert.deepEqual(r.materialize(addr(original.id, 2)), baseline);
  const control = await r.fork(original.id, 1, []);
  assert.deepEqual(r.materialize(addr(control.id, 2)), baseline);
  assert.equal((await r.fork(original.id, 1, [mass])).id, modified.id);
  const ancestorFork = await r.fork(modified.id, 0, []);
  assert.equal(ancestorFork.recipe.parent.realityId, original.id);
  const forkAtSameDay = await r.fork(modified.id, 1, [{ ...mass, factor: 1.02 }]);
  assert.deepEqual(forkAtSameDay.scenario.commands.map(c => c.factor), [1.01, 1.02]);
  const future = await r.fork(original.id, 1, [{ ...mass, day: 3 }]);
  const cutoff = await r.fork(future.id, 2, []);
  assert.deepEqual(cutoff.scenario.commands, []);
});
test('links can cycle; navigation cancels, commits only newest token and returns the original address', async () => {
  const r = new RealityRegistry();
  const a = await r.root(rootInput()), b = await r.fork(a.id, 1, [mass]);
  r.link({ chartId: 'there', from: a.id, to: b.id, mappingVersion: 1 });
  r.link({ chartId: 'back', from: b.id, to: a.id, mappingVersion: 1 });
  const n = new RealityNavigation(r, addr(a.id));
  const start = n.current;
  assert.notEqual(n.instanceId, new RealityNavigation(r, start).instanceId);
  const first = n.begin('there', 0.7);
  assert.deepEqual(n.cancel(), start);
  assert.throws(() => n.commit(first.token), /Stale/);
  const older = n.begin('there', 0.3), newer = n.begin('there', 0.8);
  assert.throws(() => n.commit(older.token), /Stale/);
  assert.equal(n.commit(newer.token).realityId, b.id);
  assert.equal(n.begin('back', 0.2).station, 0);
  n.cancel();
  assert.deepEqual(n.back(), start);
  assert.deepEqual(n.back(), start);
});
test('invalid recipes, addresses, parent IDs, links and resource overruns fail closed', async () => {
  const r = new RealityRegistry();
  await assert.rejects(() => r.root({ ...rootInput(), modelVersion: 'future' }));
  const a = await r.root(rootInput());
  await assert.rejects(() => r.fork('missing', 0, []));
  await assert.rejects(() => r.fork(a.id, 2, [mass]), /before fork/);
  await assert.rejects(() => r.fork(a.id, 0, Array(65).fill(mass)));
  assert.throws(() => r.address(addr(a.id, 4)));
  assert.throws(() => r.address({ ...addr(a.id), spatial: { frame: 'solar-ecliptic-au', xyzAU: [0, Infinity, 0] } }));
  assert.throws(() => r.link({ chartId: 'same', from: a.id, to: a.id, mappingVersion: 1 }));
  let n = a;
  for (let i = 0; i < REALITY_LIMITS.depth; i++) n = await r.fork(n.id, 1, []);
  await assert.rejects(() => r.fork(n.id, 1, []), /depth/);
  while (r.size < REALITY_LIMITS.realities) await r.root({ ...rootInput(), seed: 'seed-' + r.size });
  await assert.rejects(() => r.root({ ...rootInput(), seed: 'overflow' }), /budget/);
});
