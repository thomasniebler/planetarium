import test from 'node:test';
import assert from 'node:assert/strict';
import { HISTORIES, NOW_MYR, END_MYR, STEP_MYR, HistoryRegistry, openHistories, chartOf, historyAt, eventsOf, lookOf, recipeOf, epochIn, lastEpoch, firstLook, ageFor } from '../src/galaxy/histories.js';
import { genesisRecipe } from '../src/galaxy/genesis.js';

const others = HISTORIES.filter((h) => h.id !== 'home');
const all = (id) => Array.from({ length: lastEpoch(id) / STEP_MYR + 1 }, (_, i) => i * STEP_MYR);

test('up to its fork a history is our own past, event for event and look for look', () => {
  for (const h of others) for (const t of all('home').filter((t) => t <= h.fork)) {
    const a = historyAt('home', t), b = historyAt(h.id, t);
    assert.deepEqual(b.events, a.events); assert.equal(b.stage, a.stage); assert.equal(b.shared, true);
    if (t < NOW_MYR) assert.deepEqual(lookOf(h.id, t), lookOf('home', t));
  }
});
test('after the fork each of them is different from home, and from the others', () => {
  const seen = new Set();
  for (const h of others) { assert.equal(historyAt(h.id, h.fork + STEP_MYR).shared, false); seen.add(JSON.stringify([h.fork, eventsOf(h.id)])); }
  assert.equal(seen.size, others.length);
});
test('what the panel says about them is what the dice say', () => {
  assert.deepEqual(eventsOf('home').map((e) => [e.myr, e.stage]), [[500, 1], [4010, 2], [4510, 3]]);
  const now = (id) => historyAt(id, NOW_MYR).stage;
  assert.equal(now('elder'), 4); assert.equal(now('purple'), 1); assert.equal(now('snow'), 1); assert.equal(now('saur'), 4);
  assert.equal(historyAt('garden', 4700).stage, 4);
  assert.ok(historyAt('last', 4700).stage < 3 && historyAt('last', END_MYR).stage < 2);
});
test('wherever one jumps from today there is something to see', () => {
  for (const h of others) { const t = firstLook(h.id, NOW_MYR); assert.equal(historyAt(h.id, t).shared, false, h.id); assert.ok(lookOf(h.id, t).since > 0); }
  assert.equal(firstLook('garden', 4800), 4800); assert.equal(firstLook('home', END_MYR), NOW_MYR);
});
test('our own history ends today; nothing is rounded silently and bad ages are refused', () => {
  assert.throws(() => historyAt('home', NOW_MYR + STEP_MYR), RangeError);
  for (const bad of [-10, 5010, 5, NaN, Infinity, '4540']) assert.throws(() => historyAt('elder', bad), RangeError);
  assert.throws(() => historyAt('atlantis', 4540), RangeError);
  assert.equal(epochIn('home', 9999), NOW_MYR); assert.equal(epochIn('last', 9999), END_MYR); assert.equal(epochIn('last', NaN), NOW_MYR);
});
test('looks stay within bounds and change without jumps', () => {
  assert.equal(lookOf('home', NOW_MYR), null);
  for (const h of HISTORIES) {
    let last = null;
    for (const t of all(h.id)) {
      const l = lookOf(h.id, t); if (!l) continue;
      for (const [k, v] of Object.entries(l)) if (k !== 'kind') {
        assert.ok(v >= 0 && v <= 1, `${h.id} ${t} ${k} ${v}`);
        if (last) assert.ok(Math.abs(v - last[k]) < 0.45, `${h.id} ${t} ${k}: ${last[k]} to ${v}`);
      }
      last = l;
    }
  }
});
test('addresses: the same recipes give the same IDs, and lineage only points back home', async () => {
  const a = await HistoryRegistry.create(), b = await HistoryRegistry.create();
  assert.equal(a.size, HISTORIES.length);
  for (const h of HISTORIES) {
    genesisRecipe(recipeOf(h)); assert.equal(a.idOf(h.id), b.idOf(h.id));
    const n = a.get(a.idOf(h.id)); assert.ok(Object.isFrozen(n.recipe.genesis));
    assert.equal(n.recipe.parent?.realityId ?? null, h.fork === null ? null : a.idOf('home'));
    if (h.fork !== null) { assert.equal(a.resolve(n.id, h.fork).history, 'home'); assert.equal(a.resolve(n.id, h.fork + STEP_MYR).history, h.id); }
  }
});
test('there, across, and home again by the navigation of F0', async () => {
  const { registry, nav } = await openHistories(), start = nav.current;
  const stale = nav.begin(chartOf('home', 'saur'), 1); nav.cancel();
  assert.throws(() => nav.commit(stale.token), RangeError); assert.equal(nav.current, start);
  nav.commit(nav.begin(chartOf('home', 'saur'), 1).token); assert.equal(nav.current.realityId, registry.idOf('saur'));
  assert.throws(() => nav.begin(chartOf('home', 'snow'), 1), RangeError, 'a way that does not start here');
  nav.commit(nav.begin(chartOf('saur', 'snow'), 1).token);
  nav.commit(nav.begin(chartOf('snow', 'home'), 1).token); assert.deepEqual(nav.current, start);
  assert.throws(() => registry.address({ realityId: start.realityId, epochMyr: END_MYR, body: 'Earth' }), RangeError);
  assert.throws(() => registry.address({ ...start, body: 'Mars' }), RangeError);
});

test('home without an age is today, wherever one comes from', () => {
  assert.equal(ageFor('home', 'saur', 4100), NOW_MYR); assert.equal(ageFor('home', 'home', 4100), NOW_MYR);
  assert.equal(ageFor('saur', 'saur', 4700), 4700); historyAt('garden', ageFor('garden', 'saur', 4700));
});
