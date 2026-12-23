import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RECIPE, RULES, encounter, intact, judge, reconcile, seal, sharedPast, starsOf } from '../src/galaxy/lineages.js';
import { localSites } from '../src/galaxy/local-signals.js';

const read = (file) => readFileSync(new URL('../public/sky/' + file, import.meta.url));
const meta = JSON.parse(read('sky.json')), bytes = read('stars.bin');
const all = localSites(meta, new Float32Array(bytes.buffer, bytes.byteOffset, 3 * meta.stars.n));
const sites = Object.fromEntries(all.map((s) => [s.id, s.xyz]));
const run = (rule, e = encounter(sites)) => reconcile(e.carried.ember, e.carried.tide, rule);

test('the encounter is fixed, on real stars, and nobody is faster than the recipe allows', () => {
  const e = encounter(sites);
  assert.deepEqual(encounter(sites), e);
  assert.equal(e.star, 'Ross 248');
  for (const star of starsOf()) assert.ok(sites[star], star);
  for (const leg of Object.values(e.legs).flat()) assert.ok(Math.abs(Math.hypot(...leg.a.map((x, k) => x - leg.b[k])) / (leg.end - leg.start) - RECIPE.speed) < 1e-9);
  assert.ok(e.year > RECIPE.silent, 'they meet after the Earth has gone silent');
  for (const f of Object.values(e.carried)) assert.ok(f.log.every((x, i) => !i || x.year >= f.log[i - 1].year), `${f.name}: the log is in order`);
});

test('the shared ancestor is the last entry both logs agree on, and a changed log is no kin', () => {
  const { carried: { ember, tide }, ancestor } = encounter(sites), n = sharedPast(ember.log, tide.log);
  assert.equal(n, 3); assert.deepEqual(ember.log[n - 1], ancestor); assert.equal(ancestor.event, 'copy');
  const forged = { ...tide, log: tide.log.map((x, i) => (i === 1 ? { ...x, year: 1 } : x)) };
  assert.equal(intact(forged.log), false);
  assert.equal(reconcile(ember, forged, 'evidence').kin, false);
  const stranger = { ...tide, log: seal([], { year: 0, star: 'Elsewhere', event: 'launch', text: 'Launched.' }) };
  assert.equal(intact(stranger.log), true); assert.equal(reconcile(ember, stranger, 'newest').kin, false);
});

test('all four memories contradict each other, and the two rules make different things of them', () => {
  const e = encounter(sites), { ember, tide } = e.carried;
  ember.memories.forEach((m, i) => assert.notEqual(m.value, tide.memories[i].value, m.subject));
  const newest = judge(run('newest'), e.observer), evidence = judge(run('evidence'), e.observer);
  assert.deepEqual([newest.right, newest.wrong, newest.open], [1, 3, 0]);
  assert.deepEqual([evidence.right, evidence.wrong, evidence.open], [3, 0, 1]);
  assert.equal(run('evidence').results.find((r) => r.subject === 'message').value, 'Please turn off the stove.');
  assert.equal(run('newest').winner, 'Ember');       // encounter-view.js draws Ember swallowing Tide
  assert.notEqual(run('newest').policy, run('evidence').policy);
});

test('nobody missed what they could have heard: the original was still transmitting as long as Ember listened', () => {
  const { legs } = encounter(sites), a = sites[RECIPE.root.star], b = sites['Struve 2398 A'];
  assert.ok(legs.ember[1].start < RECIPE.mother.silent + Math.hypot(...a.map((x, k) => x - b[k])));
});

test('what only the reader knows never reaches the probes', () => {
  const e = encounter(sites);
  assert.ok(!JSON.stringify(e.carried).includes(`"${e.observer.message.value}"`));
  assert.ok(!Object.values(e.carried).some((f) => f.memories.some((m) => m.value === RECIPE.silent)));
  for (const rule of Object.keys(RULES)) {
    const before = run(rule, e);
    const locked = new Proxy({}, { get() { throw new Error('a probe looked at the truth'); } });
    assert.deepEqual(run(rule, { ...e, observer: locked }), before);
  }
  assert.throws(() => run('guess'), RangeError);
});

test('no order of arguments decides, and evidence that does not fit stays open', () => {
  const { carried: { ember, tide } } = encounter(sites);
  for (const rule of Object.keys(RULES)) {
    const values = (r) => r.results.map((x) => [x.subject, x.value, x.open]);
    assert.deepEqual(values(reconcile(tide, ember, rule)), values(reconcile(ember, tide, rule)));
  }
  const off = { ...tide, memories: tide.memories.map((m) => (m.subject === 'silence' ? { ...m, evidence: { ...m.evidence, received: m.evidence.received + 5 } } : m)) };
  assert.equal(reconcile(ember, off, 'evidence').results[0].open, true);
});
