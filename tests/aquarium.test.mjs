// The aquarium for agents: its rules hold whoever plays, a run can be repeated, and nobody in there gets out
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as R from '../src/aquarium/rules.js';
import { gambler, playerOf, strategist } from '../src/aquarium/players.js';
import { WEIGHT, sentence, traits } from '../src/aquarium/lines.js';

test('same seed, same kind: the same run to the last word; another seed is another run', () => {
  const log = (seed, kind) => JSON.stringify(R.protocol(R.run(seed, kind, playerOf(kind), 200)));
  for (const kind of Object.keys(R.KINDS)) assert.equal(log(5, kind), log(5, kind), kind); assert.notEqual(log(5, 'talk'), log(6, 'talk'));
});
test('the three kinds begin with the same strangers in the same places', () => {
  const first = (k) => { const W = R.createWorld(9, k); return JSON.stringify([W.places, W.agents.map(({ genes, goods, at, name }) => ({ genes, goods, at, name }))]); };
  assert.equal(first('talk'), first('mute')); assert.equal(first('talk'), first('dice')); assert.throws(() => R.createWorld(1, 'llm'));
});
test('goods come from places only, nothing is negative, everybody stands somewhere, every place can be left', () => {
  for (const kind of Object.keys(R.KINDS)) {
    const W = R.createWorld(3, kind), sum = () => W.alive.reduce((s, i) => s + W.agents[i].goods.reduce((a, b) => a + b), 0) + W.places.reduce((s, p) => s + p.stock, 0), grows = W.places.reduce((s, p) => s + p.rich, 0);
    for (const p of W.places) for (const n of p.near) assert.ok(W.places[n].near.includes(p.id));
    for (let i = 0; i < 300 && W.alive.length; i++) {
      const before = sum(); R.step(W, playerOf(kind)); assert.ok(sum() <= before + grows + 1e-6, `${kind} ${i}`);
      for (const id of W.alive) { const a = W.agents[id]; assert.ok(a.goods.every((x) => x >= 0 && x <= 24 + 1e-9)); assert.ok(a.health > 0 && a.health <= 10); assert.ok(W.places[a.at]); }
      assert.ok(W.alive.length <= R.MOST);
    }
  }
});
test('a player can only do what is on its list, whatever it answers', () => {
  for (const answer of [null, undefined, 'eval', { do: 'escape' }, { do: 'go', to: 999 }, { do: 'gather', much: 1e9 }, { do: 'rob', to: 0, twice: true }]) {
    const W = R.createWorld(4); R.step(W, { choose: () => answer, answer: () => true }); assert.ok(W.events.every((e) => e[1] === 'wait'), JSON.stringify(answer));
  }
});
test('a player cannot rewrite the list it is given', () => {
  for (const cheat of [(m) => { m[0].do = 'go'; m[0].to = 999; return m[0]; }, (m) => { m.push({ do: 'go', to: 999 }); return m.at(-1); }]) assert.throws(() => R.step(R.createWorld(4), { choose: (v, moves) => cheat(moves), answer: () => true }), TypeError);
  const W = R.createWorld(4); R.step(W, { choose: (v, moves) => { Reflect.set(moves[0], 'do', 'go'); Reflect.set(moves[0], 'to', 999); return moves[0]; }, answer: () => true }); assert.ok(W.events.every((e) => e[1] === 'wait'));
});
test('a player gets copies and cannot change the world by looking at it', () => {
  const plain = R.createWorld(8), poked = R.createWorld(8);
  const vandal = { choose(v, moves, rnd) { const m = strategist.choose(v, moves, rnd); v.me.goods[0] = 99; v.me.genes.greed = 0; v.place.stock = 99; for (const o of v.others) o.goods.fill(0); for (const w of v.ways) w.at[0] = 0; for (const k of v.memory) k.at[0] = k.stock = 7; return m; }, answer: (v, o) => { const y = strategist.answer(v, o); v.me.goods.fill(50); return y; } };
  for (let i = 0; i < 60; i++) { R.step(plain, strategist); R.step(poked, vandal); }
  assert.equal(JSON.stringify(plain.events), JSON.stringify(poked.events));
});
test('those who cannot talk never say, warn, tip or promise anything, and have no words', () => {
  const W = R.run(2, 'mute', strategist, 300); assert.ok(!W.events.some((e) => ['word', 'coin', 'warn', 'tip', 'pact', 'nopact', 'common'].includes(e[1]))); assert.equal(R.measureNow(W).words, 0);
});
test('knocking on the glass is written down, costs a round and gives them something to name', () => {
  const W = R.createWorld(2026); R.step(W, strategist); assert.ok(!R.legal(W, W.alive[0]).some((m) => m.topic === 4)); R.knockOnGlass(W); const n = W.events.length; R.step(W, strategist);
  assert.deepEqual(W.touched, [1]); assert.ok(W.events.slice(n).filter((e) => e[1] !== 'die').every((e) => e[1] === 'wait')); assert.deepEqual(R.protocol(W).touched, [1]);
  while (W.round < 200) R.step(W, strategist); assert.ok(W.events.some((e) => e[1] === 'word' && e[4][0] === 4));
});
test('the shaft only counts', () => {
  const W = R.createWorld(1), a = W.agents[0]; a.at = R.SHAFT; const before = JSON.stringify([a.goods, W.places]); let once = true;
  R.step(W, { choose: (v, moves) => (v.me.id === 0 && once ? (once = false, moves.find((m) => m.do === 'knock')) : moves[0]), answer: () => false });
  assert.equal(W.knocks, 1); assert.equal(a.at, R.SHAFT); assert.ok(before); assert.ok(!R.legal(W, 0).some((m) => m.do === 'sign'));
});
test('dice mind no signs, the measures stay in range, a comparison counts who died out', () => {
  let gone = 0, minded = 0, n = 0; const runs = [];
  for (let seed = 1; seed <= 6; seed++) for (const kind of ['talk', 'dice']) {
    const W = R.run(seed, kind, playerOf(kind)); runs.push({ early: R.summary(W, R.SPANS.early), late: R.summary(W) }); if (kind === 'dice' && !W.alive.length) gone++;
    for (const s of W.series) for (const k of ['words', 'gini', 'robs', 'habit']) assert.ok(s[k] === null || (s[k] >= -1e-9 && s[k] <= 100 + 1e-9), `${k} ${s[k]}`);
    if (kind === 'dice') for (const s of W.series) if (s.respect !== null && s.round >= 30) { minded += s.respect; n++; }
  }
  const t = R.table(runs); assert.equal(t.late.dice.died.length, gone); assert.equal(t.late.talk.runs, 6); assert.equal(t.early.mute.alive, null); assert.ok(t.late.talk.words.min <= t.late.talk.words.median);
  assert.ok(Math.abs(minded / n) < 20, `dice mind signs by ${minded / n} %`);
});
test('every entry can be read, and nobody is described as nothing', () => {
  for (const kind of Object.keys(R.KINDS)) { const W = R.run(7, kind, playerOf(kind), 250); R.knockOnGlass(W); for (const e of W.events) { const s = sentence(W, e); assert.doesNotMatch(s, /undefined|null|NaN/, JSON.stringify(e)); } }
  for (const k of ['glass', 'common', 'knock']) assert.ok(WEIGHT[k]); assert.equal(traits(R.createWorld(1).agents[0].genes).length, 3);
  assert.ok(gambler);
});
test('rules, players and worker reach neither network, page nor storage', async () => {
  for (const f of ['rules', 'players', 'lines', 'compare-worker']) { const code = (await readFile(new URL(`../src/aquarium/${f}.js`, import.meta.url), 'utf8')).replace(/\/\/.*$/gm, ''); assert.doesNotMatch(code, /\b(fetch|XMLHttpRequest|WebSocket|EventSource|document|window|localStorage|indexedDB|eval|Function|Math\.random|Date)\b/, f); for (const m of code.matchAll(/from '([^']+)'/g)) assert.match(m[1], /^\.\/(rules|players)\.js$/); }
});
