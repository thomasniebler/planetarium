import test from 'node:test';
import assert from 'node:assert/strict';
import { createAsking, createPursuit } from '../src/net/pursuit.js';
import { findWay } from '../src/net/whereabouts.js';
import { canLocate, canPursue, resolveWay, wayTo } from '../src/net/whereabouts.js';

// somebody out there, asked by a page whose clock is `clock`; where(t): what the service would answer
function chase(where) {
  const o = { clock: 0, asked: [] }, live = { locate(id) { o.asked.push(o.clock); return Promise.resolve(where(o.clock)); } }; o.hunt = createPursuit({ live, id: 7, now: () => o.clock });
  o.run = async (ms, look = () => {}) => { for (const end = o.clock + ms; o.clock < end;) { o.clock += 50; o.hunt.tick(); await null; await null; await null; look(o.hunt.at); } }; return o;
}
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('a ship between the stars is asked for now and then, and guessed at in between', async () => {
  const at = (t) => [10 + 0.001 * t, 0, 5], o = chase((t) => ({ mode: 'ship', pc: at(t) })); assert.equal(o.hunt.at, null); assert.ok((await o.hunt.start()).pc); assert.deepEqual(o.hunt.at, [10, 0, 5]);
  await o.run(6000); let worst = 0, step = 0, last = o.hunt.at; await o.run(20000, (p) => { worst = Math.max(worst, far(p, at(o.clock))); step = Math.max(step, far(p, last)); last = p; });
  assert.ok(worst < 0.3, `${worst} pc off, while it flies 2.5 pc between two answers`); assert.ok(step < 0.15, `no leaps: ${step}`);
  assert.ok(o.asked.every((t, k) => !k || t - o.asked[k - 1] >= 2500), 'the service allows one a second');
});

test('it stops: the guess does not fly on for ever', async () => {
  const o = chase((t) => ({ mode: 'ship', pc: [Math.min(t, 6000), 0, 0] })); await o.hunt.start(); await o.run(16000); assert.ok(far(o.hunt.at, [6000, 0, 0]) < 1e-6);
});

test('no answer: one is forgiven, several are not; a place at a star is no place in between', async () => {
  let mute = false; const o = chase((t) => (mute ? null : { mode: 'ship', pc: [1, 2, 3] })); await o.hunt.start(); mute = true; await o.run(5000); assert.equal(o.hunt.lost, false); mute = false; await o.run(3000); mute = true; await o.run(6000); assert.equal(o.hunt.lost, false); await o.run(6000); assert.equal(o.hunt.lost, true);
  assert.equal(await chase(() => null).hunt.start(), null); const h = chase(() => ({ mode: 'ship', star: 'Toliman' })); assert.equal((await h.hunt.start()).star, 'Toliman'); assert.equal(h.hunt.at, null);
});

test('who can be followed', async () => {
  const know = { star: () => true, body: () => true, thing: () => true }, out = { id: 7, mode: 'ship', interstellar: true }; assert.equal(canPursue(out), true); assert.equal(canLocate(out, know), true); assert.equal(wayTo(out, know), null); assert.deepEqual(await resolveWay(out, know, null), { pursue: true });
  for (const p of [null, { mode: 'away', interstellar: true }, { mode: 'ship', star: 'Sun' }, { mode: 'look' }]) assert.equal(canPursue(p), false);
});

test('X or a hand on the stick calls off a flight that still waits for an answer', () => {
  const asking = createAsking(), local = { hands: 0.2 }, stars = { hands: 0 };
  let wanted = asking.ask(); asking.steered(local); local.hands += 0.1; asking.steered(local); assert.ok(wanted(), 'steered before asking: that was another matter');
  asking.steered(stars); stars.hands = 0.1; asking.steered(stars); assert.ok(wanted(), 'out of the system meanwhile, nobody steered');
  stars.hands = 0; asking.steered(stars); assert.ok(!wanted(), 'steered');
  wanted = asking.ask(); asking.drop(); assert.ok(!wanted(), 'X');
  wanted = asking.ask(); const again = asking.ask(); assert.ok(!wanted() && again(), 'only the last question counts');
});

test('whoever lands right after a question is still found: the next answer may take a second', async () => {
  const know = { star: (n) => n === 'Sun', body: (s, n) => n === 'Mars' }, there = { id: 'a', mode: 'ground', star: 'Sun', near: 'Mars' };
  const live = (nulls) => ({ asked: 0, async locate() { return this.asked++ < nulls ? null : { ...there, u: [1, 0, 0] }; } });
  let waits = 0; const pause = async () => { waits++; }, slow = live(2);
  assert.deepEqual(await findWay(() => there, know, slow, { pause }), { land: { host: 'Sun', name: 'Mars', u: [1, 0, 0] } }); assert.equal(waits, 2);
  assert.equal(await findWay(() => there, know, live(99), { pause }), null, 'not for ever');
  let wanted = true; const off = live(99); assert.equal(await findWay(() => there, know, off, { wanted: () => wanted, pause: async () => { wanted = false; } }), null); assert.equal(off.asked, 1, 'called off: no more questions');
  const none = live(0); assert.equal(await findWay(() => undefined, know, none, { pause }), null); assert.equal(none.asked, 0, 'gone');
});
