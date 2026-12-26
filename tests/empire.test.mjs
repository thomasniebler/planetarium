// Conquering worlds and founding a dynasty (src/game/empire.js, reign.js): the rules, what may come out of the storage, and
// both on real ground, without a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURT, COURT_MOST, FOLK, GIFTS, GOD, SHAPES, WORDS, createEmpire, createSiege, godFrom, rankOf, soundEmpire } from '../src/game/empire.js';
import { createProgress } from '../src/game/progress.js';
import { PEOPLE_IDS } from '../src/surface/peoples.js';
import { SPECS } from '../src/surface/test-specs.js';
import { frameStep } from '../src/surface/travel.js';
import { surfaceForTest } from './support/surface.mjs';

const HOUR = 36e5, DT = 1 / 60, run = (s, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += DT) { s.update(DT); if (each() === true) return true; } return false; };
const child = (e, folk = 'lantern') => { e.expect(folk, 'Ada', 'Sun/Mars'); return e.wait(1e3); };

test('a world is taken once, pays by the hour, and nothing counts in another universe', () => {
  let t = 1e12, saved = 0, away = false; const e = createEmpire({ now: () => t, save: () => saved++, away: () => away });
  assert.equal(e.rank, 'Tourist'); assert.ok(e.take('Sun/Mars')); assert.ok(!e.take('Sun/Mars')); assert.equal(e.count, 1); assert.equal(saved, 1);
  t += 5.5 * HOUR; assert.equal(e.tribute('Sun/Mars'), 5); assert.equal(e.tribute('Sun/Mars'), 0, 'only once'); t += 1e4 * HOUR; assert.equal(e.tribute('Sun/Mars'), 99, 'and not without limit');
  t -= 9 * HOUR; assert.equal(e.tribute('Sun/Mars'), 0, 'a clock put back owes nothing');
  away = true; assert.ok(!e.own('Sun/Mars') && !e.take('Sun/Venus') && !e.statue('Sun/Mars') && e.shot('Sun/Mars') === null); away = false; assert.ok(e.own('Sun/Mars'));
  assert.ok(e.statue('Sun/Mars') && !e.statue('Sun/Mars')); assert.equal(rankOf(0), 'Tourist'); assert.equal(rankOf(1e4), rankOf(12));
});

test('subjects one shoots at leave at the third, unless a demigod rules them', () => {
  const e = createEmpire({ dice: () => 0.4 }); e.take('a/b', 'lantern'); assert.deepEqual([e.shot('a/b'), e.shot('a/b'), e.shot('a/b')], ['anger', 'anger', 'revolt']); assert.ok(!e.own('a/b'));
  e.take('a/b', 'lantern'); const g = child(e); assert.ok(e.appoint(g, 'a/b')); assert.deepEqual([e.shot('a/b'), e.shot('a/b'), e.shot('a/b')], ['anger', 'anger', 'held']); assert.ok(e.own('a/b'));
  e.lose('a/b'); assert.equal(g.rules, null, 'whoever ruled there comes along again');
});

test('a demigod takes a while, three come along, one rules a world', () => {
  const e = createEmpire(); assert.ok(e.expect('ikkar', 'Krr', 'x/y')); assert.ok(!e.expect('ikkar', 'Krr', 'x/y'), 'one at a time'); assert.equal(e.wait(10), null); const g = e.wait(20); assert.equal(g.parent, 'Krr'); assert.ok(Object.hasOwn(GIFTS, g.gift)); assert.equal(g.left, undefined);
  child(e); child(e); assert.equal(e.along().length, COURT_MOST); assert.ok(!e.room() && !e.expect('ool', 'Oo', 'x/y'));
  assert.ok(!e.appoint(g, 'x/y'), 'not on a world of somebody else'); e.take('x/y'); assert.ok(e.appoint(g, 'x/y')); assert.ok(!e.appoint(e.along()[0], 'x/y'), 'one throne'); child(e); assert.ok(!e.recall(g), 'the cabin is full');
});

test('what is kept survives the storage, and nonsense in there does no harm', () => {
  const box = new Map(), storage = () => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) });
  const p = createProgress({ storage }), e = createEmpire({ kept: p.empire, save: p.save }); e.take('Sun/Mars'); const g = child(e); e.appoint(g, 'Sun/Mars'); e.expect('pip', 'Pi', 'Sun/Mars'); e.refuse('a/b', 'Ada');
  const q = createEmpire({ kept: createProgress({ storage }).empire }); assert.deepEqual(q.state, e.state); assert.ok(q.refused('a/b', 'Ada') && !q.refused('a/c', 'Ada')); assert.equal(q.ruler('Sun/Mars')[0].name, g.name);
  for (const bad of [null, 3, [], { worlds: 4, gods: 'x', expecting: 7, refused: [4, null] }, { worlds: { x: 1, 'a/b': null, 'c/d': { since: 'x', got: -4, shots: 1e9 } }, gods: [null, {}, { name: 'x', folk: 'toString', gift: 'gold', seed: 1 }, { name: 'x', folk: 'pip', gift: 'constructor', seed: 1 }], expecting: { folk: 'nobody', seed: 1 } }]) {
    const s = soundEmpire(bad), r = createEmpire({ kept: s }); assert.equal(s.gods.length, 0); assert.equal(s.expecting, null); JSON.stringify(r.state); for (const w of Object.values(s.worlds)) assert.ok(Number.isFinite(w.since) && w.got === 0);
  }
  assert.equal(soundEmpire({ gods: Array.from({ length: 9 }, (_, i) => ({ name: `g${i}`, folk: 'pip', gift: 'gold', seed: i })) }).gods.length, COURT_MOST);
});

test('a siege: rocks give in quickly, people hold it up until they are won over, walking away loses it', () => {
  const go = (g, o, most = 200) => { for (let t = 0; t < most; t += 0.1) { const r = g.step(0.1, o); if (r) return [r, t]; } return [null, most]; };
  let [r, t] = go(createSiege(false), { inside: true }); assert.equal(r, 'won'); assert.ok(t > 12 && t < 14);
  assert.equal(go(createSiege(true), { inside: true, objectors: 5 })[0], null, 'five against it: never'); [r, t] = go(createSiege(true), { inside: true }); assert.equal(r, 'won'); assert.ok(t > 30);
  [r, t] = go(createSiege(true), { inside: false }); assert.equal(r, 'lost'); assert.ok(t > 9 && t < 11); const g = createSiege(true); go(g, { inside: true }, 20); const was = g.progress; g.martyr(); assert.ok(g.progress < was && g.progress >= 0);
});

test('every people has its words, every name fits, and no gap is left open', () => {
  for (const id of PEOPLE_IDS) { const w = FOLK[id]; assert.ok(w?.against.length && w.yields.length && w.treaty && w.tribute.includes('{n}'), id); for (let i = 0; i < 40; i++) { const g = godFrom(i, id); assert.ok(g.name && !g.name.includes('undefined') && GIFTS[g.gift]); } }
  const flat = (o) => (typeof o === 'string' ? [o] : Array.isArray(o) ? o.flatMap(flat) : o && typeof o === 'object' ? Object.values(o).flatMap(flat) : []); for (const t of flat([WORDS, FOLK, COURT, GOD, SHAPES])) { assert.ok(t.length < 240, t); assert.ok(!/undefined|NaN/.test(t)); }
});

test('Mars is taken with a flag; leaving in the middle of it is a hike; the flag is there the next time', async (t) => {
  const e = createEmpire(), { surface: s } = await surfaceForTest(t, { empire: e }), S = s._debug.state, R = s._debug.reign, mars = () => structuredClone({ ...SPECS.mars, name: 'Mars' });
  s.enter(mars()); run(s, 1); assert.equal(s.can.conquer, 'Conquer'); assert.equal(s.can.court, null); s.act('conquer'); assert.ok(R.siege && R.view.flag); run(s, 5); assert.ok(R.siege.progress > 0.2); s.leave(); assert.equal(e.count, 0); assert.ok(!R.siege && !R.view.flag);
  s.enter(mars()); run(s, 1); assert.ok(!R.view.flag, 'not ours yet'); s.act('conquer'); const said = []; assert.ok(run(s, 20, () => { const x = s.update(0); if (x) said.push(x); return e.count === 1; })); assert.ok(!R.siege); assert.ok(e.own('Sun/Mars')); assert.equal(s.can.conquer, 'Decree');
  run(s, 2); s.act('decree'); assert.ok(R.view.statue); assert.ok(e.world('Sun/Mars').statue); run(s, 5); s.leave(); s.enter(mars()); run(s, 1); assert.ok(R.view.flag && R.view.statue, 'flag and statue are back');
  for (const o of [R.view.flag, R.view.statue]) assert.ok(o.toArray().every(Number.isFinite)); s.leave();
  // carried off in the middle of it: lost at once, even with the flag right beside the ship
  s.enter({ ...mars(), name: 'Phobos' }); run(s, 1); s.act('conquer'); run(s, 2); assert.ok(R.siege); R.caught(); assert.ok(!R.siege && !R.view.flag); run(s, 20); assert.equal(e.count, 1); s.leave();
  s.enter(structuredClone({ ...SPECS.earth, name: 'Earth' })); run(s, 1); assert.equal(s.can.conquer, null); s.act('conquer'); assert.ok(!R.siege); s.leave();
});

test('a city: they object, are talked round, one of them says yes, and somebody steps out of the lightning', async (t) => {
  const e = createEmpire(), { surface: s } = await surfaceForTest(t, { empire: e }), S = s._debug.state, R = s._debug.reign, spec = () => ({ ...structuredClone(SPECS.city), host: 'Somewhere' });
  s.enter(spec()); run(s, 2); const key = `Somewhere/${SPECS.city.name}`, folk = S.world.creatures.list.filter((c) => c.kind === 'wise'); assert.ok(folk.length > 0);
  const next = (c) => { S.pos.set(c.obj.position.x + 1.5, S.hf.H(c.obj.position.x + 1.5, c.obj.position.z), c.obj.position.z); S.vel.set(0, 0, 0); };
  next(folk[0]); run(s, 0.3); s.act('conquer'); assert.ok(R.siege?.people); const called = folk.filter((c) => c.cause); assert.ok(called.length >= 1 && called.length <= 5);
  const far = Math.max(...called.map((c) => Math.hypot(c.obj.position.x - c.cause.x, c.obj.position.z - c.cause.z))); const flag = R.view.flag.clone(); S.pos.set(flag.x, S.pos.y, flag.z + 1.5);
  assert.ok(run(s, 150, () => { const o = called.find((c) => !c.won && Math.hypot(c.obj.position.x - flag.x, c.obj.position.z - flag.z) < 8); S.pos.x = o ? (o.obj.position.x + flag.x) / 2 : flag.x; S.pos.z = o ? (o.obj.position.z + flag.z) / 2 : flag.z + 1.5; if (o) s.act('use'); return e.count === 1; }), `won in the end (from ${far.toFixed(0)} m)`);
  if (s._debug.car.driving) { s._debug.car.getOut(); run(s, 3); }      // (E gets in, too)
  assert.ok(e.own(key)); assert.ok(folk.every((c) => !c.cause));
  // courtship: not without a greeting; a no is final
  const c = folk.find((q) => q.alive); S.folk.met.delete(`greeted ${c.name}`); if (S.mind) S.mind = { ...S.mind, stance: 'keep' }; next(c); run(s, 1.4); next(c); s.act('court'); assert.equal(e.expecting, null); assert.ok(!R.busy);
  for (const q of folk) S.folk.met.add(`greeted ${q.name}`); const dice = Math.random; let k = 0; Math.random = () => 0.9; t.after(() => { Math.random = dice; });
  run(s, 1.4); next(c); s.act('court'); assert.ok(!R.busy, 'first the disguise'); run(s, 1.4); next(c); s.act('court'); assert.ok(R.busy, 'yes'); Math.random = dice;
  run(s, 12); assert.ok(!R.busy && e.expecting); assert.ok(run(s, 90, () => e.along().length === 1), 'born'); const g = R.gods[0]; assert.ok(g.obj.visible && !g.young && g.obj.position.toArray().every(Number.isFinite));
  // whoever has said no is not asked again, on the next visit either
  const d = folk.find((q) => q.alive && q.name !== c.name); Math.random = () => 0.1; const ask = (q) => { next(q); run(s, 1.4); next(q); s.act('court'); }; ask(d); ask(d); Math.random = dice; assert.ok(e.refused(key, d.name) && !R.busy);
  // it takes over here, and comes along again; and is there on another world
  const alone = (q) => { for (let a = 0; a < 6.3; a += 0.4) { const x = flag.x + 30 * Math.sin(a), z = flag.z + 30 * Math.cos(a); if (folk.every((o) => Math.hypot(o.obj.position.x - x, o.obj.position.z - z) > 8)) { q.obj.position.set(x, S.hf.H(x, z), z); break; } } next(q); };
  alone(g); s.update(DT); assert.match(s.can.use, /Appoint/); s.act('use'); assert.equal(e.ruler(key).length, 1); assert.ok(g.post); run(s, 3); s.leave(); s.enter(spec()); run(s, 1.5); assert.equal(R.gods.length, 1); assert.ok(R.gods[0].post, 'still rules'); next(R.gods[0]); const near = S.world.creatures.list.filter((q) => q.kind === 'wise' && q.alive); for (const o of near) if (Math.hypot(o.obj.position.x - S.pos.x, o.obj.position.z - S.pos.z) < 5) o.obj.position.x += 20; s.act('use'); assert.equal(e.along().length, 1); s.leave();
  s.enter(structuredClone(SPECS.mars)); run(s, 1.5); assert.equal(R.gods.length, 1); const p = R.gods[0].obj.position; assert.ok(Math.hypot(p.x - S.pos.x, p.z - S.pos.z) < 8); s.leave(); assert.equal(R.gods.length, 0);
});

test('flag, ring, statue and demigod keep their place when the frame changes', async (t) => {
  const e = createEmpire(), { surface: s } = await surfaceForTest(t, { empire: e }), S = s._debug.state, V = s._debug.reign.view, spec = { ...structuredClone(SPECS.mars), radiusKm: 700 }; e.take('Sun/Mars'); e.statue('Sun/Mars'); child(e);
  s.enter(spec); run(s, 1.5); const g = s._debug.reign.gods[0], above = (p) => p.y - S.hf.H(p.x, p.z), was = [V.flag, V.statue].map(above), step = frameStep(S.hf.R), frame = S.hf.frame;
  const x = Math.sqrt(step * step - S.pos.z ** 2) + 2; S.pos.set(x, S.hf.H(x, S.pos.z), S.pos.z); S.vel.set(0, 0, 0); s.update(DT); assert.notEqual(S.hf.frame, frame, 'a new frame');
  [V.flag, V.statue].forEach((p, i) => assert.ok(Math.abs(above(p) - was[i]) < 0.3, `${above(p)} was ${was[i]}`)); assert.ok(Math.abs(above(g.obj.position)) < 1.5); s.leave();
});
