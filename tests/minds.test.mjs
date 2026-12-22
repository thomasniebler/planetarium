import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMinds, attitude, recall, lessons, away, REMARKS, FORGET_DAYS } from '../src/surface/minds.js';
import { createCreatures } from '../src/surface/creatures.js';

const DAY = 864e5, T0 = Date.UTC(2026, 11, 22), KEY = 'planetarium.minds';
const shelf = (m = new Map()) => ({ m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } });
const first = (a) => a[0];
const setup = (store = shelf()) => { const clock = { t: T0 }; return { store, clock, open: () => createMinds({ storage: () => store, now: () => clock.t }) }; };

test('the same deeds give the same attitude, in any order, and it survives a reload', () => {
  const run = (deeds) => { const { open } = setup(), m = open(); m.visit('a/b'); for (const d of deeds) m.deed('a/b', d, 'X'); return { m, open }; };
  const { m, open } = run(['tea', 'shot', 'greeted', 'rover']);
  assert.deepEqual(m.mood('a/b'), run(['tea', 'shot', 'greeted', 'rover']).m.mood('a/b'));
  const other = run(['rover', 'greeted', 'shot', 'tea']).m.mood('a/b'); assert.ok(Math.abs(other.trust - m.mood('a/b').trust) < 1e-12 && Math.abs(other.fear - m.mood('a/b').fear) < 1e-12);
  assert.deepEqual(open().list(), m.list()); assert.deepEqual(JSON.parse(JSON.stringify(m.list())), m.list());
});

test('a stranger changes nothing; tea brings them over, one shot turns their backs, two keep them away, and it can be made up for', () => {
  const m = setup().open(); assert.equal(m.visit('w'), null); assert.equal(m.mood('w').stance, 'calm'); assert.equal(m.mood('elsewhere').stance, 'calm');
  m.deed('w', 'tea', 'A'); m.deed('w', 'greeted', 'A'); assert.equal(m.mood('w').stance, 'come');
  const n = setup().open(); n.deed('w', 'shot', 'A'); assert.equal(n.mood('w').stance, 'away'); n.deed('w', 'shot', 'B'); assert.equal(n.mood('w').stance, 'apart');
  const k = setup().open(); k.deed('w', 'shot', 'A'); for (const who of 'ABC') { k.deed('w', 'greeted', who); k.deed('w', 'tea', who); } assert.notEqual(k.mood('w').stance, 'away');
  for (let i = 0; i < 300; i++) n.deed('w', 'shot', 'A'); const a = n.mood('w'); assert.ok(a.trust >= -1 && a.fear <= 1 && a.curiosity >= 0); assert.ok(n.list()[0].deeds.shot <= 80);
});

test('they learn that rovers do not brake, and unlearn it from one that does', () => {
  const m = setup().open(), held = () => m.mood('w').beliefs.some((b) => b.id === 'rovers');
  m.deed('w', 'rover', 'A'); assert.ok(!held()); m.deed('w', 'rover', 'B'); assert.ok(held()); assert.match(m.lessons('w').join(), /does not brake/);
  m.deed('w', 'gentle', 'C'); assert.ok(!held()); assert.match(m.lessons('w').join(), /crossed out/);
});

test('memories fade by the date and are gone after 90 days, also from the storage', () => {
  const { open, clock, store } = setup(), m = open(); m.deed('w', 'shot', 'A'); m.deed('w', 'shot', 'B'); const f0 = m.mood('w').fear;
  clock.t = T0 + 45 * DAY; assert.ok(m.mood('w').fear < f0 && m.mood('w').fear > 0); assert.equal(open().list().length, 1);
  clock.t = T0 + FORGET_DAYS * DAY; assert.deepEqual(open().list(), []); assert.equal(open().visit('w'), null); assert.doesNotMatch(store.m.get(KEY), /shot/);
});

test('forgetting deletes everything, in the storage too', () => {
  const { open, store } = setup(), m = open(); m.visit('w'); m.deed('w', 'tea', 'A'); assert.ok(store.m.has(KEY));
  assert.equal(m.forget(), true); assert.equal(store.m.size, 0); assert.deepEqual(m.list(), []); assert.equal(open().visit('w'), null);
});

test('blocked, full or broken storage: they remember until the page is closed', () => {
  const now = () => T0, blocked = createMinds({ storage: () => { throw new Error('SecurityError'); }, now }), full = createMinds({ storage: () => ({ ...shelf(), setItem() { throw new Error('QuotaExceededError'); } }), now }), none = createMinds({ now });
  for (const m of [blocked, full, none]) { m.visit('w'); m.deed('w', 'tea', 'A'); assert.equal(m.list()[0].deeds.tea, 1); assert.equal(m.kept, false); assert.equal(m.visit('w').visits, 1); m.forget(); assert.deepEqual(m.list(), []); }
  for (const junk of ['{', 'null', '7', '{"worlds":7}', '{"worlds":{"w":null}}', '{"worlds":{"w":{"last":"x"}}}', `{"worlds":{"w":{"last":${T0},"deeds":[null,{"what":"toString","t":1},{"what":"shot","t":"x"}]}}}`]) {
    const s = shelf(new Map([[KEY, junk]])), m = createMinds({ storage: () => s, now }); m.visit('w'); assert.ok(m.deed('w', 'tea', 'A')); assert.deepEqual(m.list()[0].deeds, { tea: 1 }, junk); assert.equal(m.kept, true);
  }
  assert.equal(none.deed('w', 'constructor'), false);
});

test('two pages open at once do not overwrite each other', () => {
  const { open } = setup(), a = open(), b = open(); a.deed('w', 'tea', 'A'); b.deed('w', 'shot', 'B'); a.deed('w', 'tea', 'C'); assert.deepEqual(a.list()[0].deeds, { tea: 2, shot: 1 });
});

test('the first words refer to the last visit, with no placeholder left', () => {
  const { open, clock } = setup(), m = open(); assert.equal(recall(m.visit('w'), { now: T0, pick: first }), null);
  m.deed('w', 'tower', 'Lantern Spire'); clock.t += 12.4 * DAY; const before = m.visit('w');
  assert.equal(recall(before, { now: clock.t, name: 'A', pick: first }), 'Twelve days. The Lantern Spire is standing again. We named it after you.');
  m.deed('w', 'shot', 'Aelo'); const b2 = m.visit('w'); assert.match(recall(b2, { now: clock.t, name: 'Aelo', pick: first }), /^Back so soon. You may remember me/); assert.match(recall(b2, { now: clock.t, name: 'Miso', pick: first }), /Aelo sends greetings/);
  assert.equal(away(1), 'One day.'); assert.equal(away(40), '40 days.');
  for (const what of [null, 'tea', 'rover', 'tower', 'shot']) for (const i of [0, 1]) { const q = setup(), k = q.open(); k.visit('w'); if (what) k.deed('w', what, 'Aelo'); assert.doesNotMatch(recall(k.visit('w'), { now: T0, pick: (a) => a[i] }), /[{}]|undefined/); }
  assert.ok(Object.values(REMARKS).every((r) => r.length === 2)); assert.deepEqual(lessons(null, T0), []); assert.equal(attitude(null, T0).stance, 'calm');
});

// ---- how they behave
const u = (v) => ({ value: v }), atmoU = { uSunDir: u(new THREE.Vector3(0, 1, 0)), uSunG: u(new THREE.Color(1, 1, 1)) };
const spec = { seed: 442, kind: 'city', g: 9.81, pressureBar: 1, colors: { ground: [0.3, 0.4, 0.2], ground2: [0.4, 0.35, 0.3] }, life: { aliens: 0, wise: 6 }, species: { seed: 5 } };
const people = (mind, s = spec) => createCreatures({ spec: s, H: () => 0, low: true, platformR: 20, greet: { alien: [9, 0], wise: [7, 0], floater: [14, 2] }, atmoU, mind });
const after = (mind, seconds, at = { x: 0, y: 0, z: 0 }) => { const w = people(mind), c = w.list[0], dist = () => Math.hypot(c.obj.position.x - at.x, c.obj.position.z - at.z), a0 = dist(); for (let i = 0; i < seconds * 30; i++) w.update(1 / 30, i / 30, at, 9.81); const out = { from: a0, to: dist(), yaw: c.body.yaw, c }; w.dispose(); return out; };

test('glad ones come over, frightened ones keep away, disappointed ones turn their backs', () => {
  const come = after(() => ({ stance: 'come' }), 12), apart = after(() => ({ stance: 'apart' }), 4), back = after(() => ({ stance: 'away' }), 8), calm = after(() => ({ stance: 'calm' }), 8);
  assert.ok(come.to < 4.2, `come: ${come.to}`); assert.ok(apart.to > apart.from + 1, `apart: ${apart.to}`); assert.ok(Math.abs(calm.to - calm.from) < 0.5 && Math.abs(back.to - back.from) < 0.5);
  const faces = (r) => Math.sin(r.yaw) * -r.c.obj.position.x + Math.cos(r.yaw) * -r.c.obj.position.z; assert.ok(faces(back) < 0 && faces(calm) > 0);
});

test('the names go by the planet, not by the landing site', () => {
  const names = (s) => { const w = people(() => null, s), n = w.list.map((c) => c.name); w.dispose(); return n; };
  assert.deepEqual(names(spec), names({ ...spec, seed: 9 })); assert.notDeepEqual(names(spec), names({ ...spec, species: { seed: 6 } }));
});
