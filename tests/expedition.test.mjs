// The rules of an expedition: what it costs, what counts, and that nobody gets stuck
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExpedition, finds, strain, liftCost, legCost, worth, GEAR, SAMPLES, TASKS, tasksNow, rankOf } from '../src/game/expedition.js';
import { createProgress } from '../src/game/progress.js';

const at = (star, body, au = 0, ly = 0) => ({ star, body, au: [au, 0, 0], ly: [ly, 0, 0] });
const EARTH = at('Sun', 'Earth', 1), MARS = at('Sun', 'Mars', 1.5), PROXIMA = at('Proxima Centauri', 'Proxima Centauri b', 0.05, 4.25);
const mars = { name: 'Mars', tempK: 210, pressureBar: 0.006, g: 3.72, esc: 5 }, venus = { name: 'Venus', tempK: 737, pressureBar: 92, g: 8.87, esc: 10.4 }, prox = { name: 'Proxima Centauri b', tempK: 230, pressureBar: 1, g: 10.9, esc: 12 };
const disk = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const fresh = (store = disk()) => { const p = createProgress({ storage: () => store }); return { p, x: createExpedition({ kept: p.expedition, save: p.save }), store }; };
const all = (x) => { const o = []; for (let e; (e = x.next());) o.push(e); return o; };
const stone = (id, points = 5) => ({ id, what: 'sample', name: 'Olivine basalt', points });

test('costs: Mars and back leaves room for more, Proxima and back is possible from the start, far away is not', () => {
  const trip = (to, esc) => legCost(EARTH, to) + liftCost(esc) + legCost(to, EARTH);
  assert.ok(trip(MARS, 5) < 25); assert.ok(trip(PROXIMA, 12) < 80); assert.ok(trip(at('Far', 'b', 0, 300), 12) > GEAR.find((g) => g.id === 'fuel').levels[0]);
  assert.ok(liftCost(2.4) < liftCost(5) && liftCost(1000) <= 45);
  assert.ok(strain(venus) > 2 && strain(mars) < 1.3); assert.ok(worth(venus) > worth(mars) && worth(prox, 4.25) > worth(mars) && worth(mars, 0, 2) < worth(mars));
});
test('a whole trip: only what comes home counts, and the bag is only safe at the ship', () => {
  const { x } = fresh(); assert.equal(x.start(EARTH), true); assert.equal(x.start(EARTH), false); assert.equal(x.outside, false);
  x.land(MARS, mars); assert.ok(x.outside); assert.equal(x.take(stone('a')), true); assert.equal(x.take(stone('a')), 'known'); assert.equal(x.take(stone('b')), true); assert.equal(x.take(stone('c')), true); assert.equal(x.take(stone('d')), 'full');
  assert.equal(x.state.points, 0); x.breathe(0.1, { ship: true }); assert.equal(x.bag.length, 0); assert.equal(x.state.aboard.n, 3); assert.equal(x.take(stone('a')), 'known');
  x.lift(); assert.equal(x.outside, false); const home = x.land(EARTH, {}, 'good'); assert.equal(home.finds.length, 3); assert.ok(home.tasks.length === 1 && home.pay === 20);
  assert.equal(x.open, false); assert.equal(x.state.points, home.points + 20); assert.ok(all(x).some((e) => e.what === 'home'));
});
test('air: runs out sooner where it is hot, faster when running, and takes the bag with it but not what is aboard', () => {
  const last = (world, how = {}) => { const { x } = fresh(); x.start(EARTH); x.land(MARS, world); let s = 0; while (x.breathe(0.5, how) !== 'faint') s += 0.5; return s; };
  assert.ok(last(venus) < 0.6 * last(mars)); assert.ok(last(mars, { run: true }) < 0.65 * last(mars)); assert.ok(last(mars) > 230); assert.ok(last(venus) > 100);
  const { x } = fresh(); x.start(EARTH); x.land(MARS, mars); x.take(stone('a')); x.stow(); x.take(stone('b')); all(x); while (!x.breathe(0.5));
  assert.equal(x.bag.length, 0); assert.equal(x.state.aboard.n, 1); assert.deepEqual(all(x).filter((e) => e.what === 'air').map((e) => e.left), [60, 30, 10]); assert.equal(x.air, 1);
  assert.equal(x.breathe(1000, { free: true }), null); assert.equal(x.air, 1);
});
test('out of fuel is expensive, not the end', () => {
  const { x } = fresh(); x.start(EARTH); x.land(at('Far', 'b', 0, 300), prox); x.take(stone('a')); x.lift(); assert.ok(x.state.aboard.n === 1);
  x.land(EARTH, {}); const e = all(x); assert.ok(e.some((q) => q.what === 'tow' && q.lost === 1)); assert.equal(x.open, false); assert.equal(e.find((q) => q.what === 'home').finds.length, 0);
});
test('landing: a crash at home breaks half of it, a feather is worth more', () => {
  const run = (grade) => { const { x } = fresh(); x.start(EARTH); x.land(MARS, mars); for (const i of 'abc') x.take({ ...stone(i), points: 100 }); x.lift(); return x.land(EARTH, {}, grade); };
  assert.equal(run('crash').broken, 1); assert.equal(run('good').broken, 0); assert.ok(run('feather').points > run('good').points && run('crash').points < run('good').points);
});
test('closing the page: the trip waits, and going on starts at home for the price of the way', () => {
  const { x, store } = fresh(); x.start(EARTH); x.land(MARS, mars); x.take(stone('a')); x.stow(); const fuel = x.state.fuel, again = fresh(store).x;
  assert.equal(again.on, false); assert.equal(again.rest, true); assert.equal(again.start(EARTH), false); again.resume(); assert.ok(again.on && again.state.fuel < fuel); assert.equal(again.state.aboard.n, 1);
  again.land(EARTH, {}); assert.equal(again.state.total > 0, true);
});
test('whatever is stored, the page opens', () => {
  for (const bad of ['', '[]', '{"v":1,"expedition":7}', '{"v":1,"expedition":{"points":-4,"gear":{"tank":99},"trip":{"fuel":1,"hold":[1,null]},"tasks":[{}]}}', '{"v":1,"expedition":{"trip":{"fuel":1e999,"home":{},"from":null,"hold":{}}}}']) {
    const s = disk(); s.setItem('planetarium.game', bad); const { x } = fresh(s); assert.equal(x.open, false); assert.ok(x.state.points === 0 && x.cap('tank') >= 300); assert.equal(x.start(EARTH), true);
  }
});
test('equipment: bought at home with points, and it does something', () => {
  const { p, x } = fresh(); assert.equal(x.buy('tank'), false); p.expedition.points = 1000; assert.equal(x.buy('tank'), true); assert.equal(x.cap('tank'), 420); assert.equal(x.buy('nonsense'), false);
  x.buy('tank'); x.buy('tank'); assert.equal(x.price('tank'), null); assert.equal(x.buy('tank'), false); x.start(EARTH); assert.equal(x.buy('bag'), false);
  for (const g of GEAR) { assert.equal(g.cost.length, g.levels.length - 1); assert.deepEqual([...g.levels].sort((a, b) => a - b), g.levels); }
});
test('finds: the same place has the same ones, on ground where something can stand', () => {
  const a = finds({ seed: 812345, kind: 'desert' }), b = finds({ seed: 812345, kind: 'desert' }); assert.deepEqual(a, b); assert.notDeepEqual(a, finds({ seed: 5, kind: 'desert' }));
  assert.equal(a.length, 9); assert.equal(a.filter((f) => f.what === 'ruin').length, 1); assert.equal(new Set(a.map((f) => f.id)).size, 9); assert.ok(Math.min(...a.map((f) => Math.hypot(f.x, f.z))) < 60);
  assert.ok(finds({ seed: 3, kind: 'rock', spot: (x) => x > 0 }).every((f) => f.x > 0)); assert.deepEqual(finds({ seed: 3, kind: 'rock', spot: () => false }), []);
  assert.ok(finds({ seed: 3, kind: 'rock', R: 1500 }).every((f) => Math.hypot(f.x, f.z) < 400)); assert.ok(finds({ seed: 3, kind: 'gas', deck: 22 }).every((f) => Math.hypot(f.x, f.z) <= 18 && f.what === 'sample'));
  for (const k in SAMPLES) assert.ok(SAMPLES[k].length >= 3);
});
test('assignments: three at a time, every one of them once', () => {
  const done = []; for (let t; (t = tasksNow(done)).length;) { assert.ok(t.length <= 3); done.push(t[0].id); } assert.equal(done.length, TASKS.length); assert.equal(new Set(done).size, done.length);
  assert.equal(rankOf(0), 'Intern'); assert.notEqual(rankOf(5000), 'Intern');
});
test('air: a warning means real seconds, also where the suit has to work hard', () => {
  const { x } = fresh(); x.start(EARTH); x.land(MARS, venus); all(x); const told = {}; let s = 0;
  while (x.breathe(0.1) !== 'faint') { s += 0.1; for (const e of all(x)) if (e.what === 'air') told[e.left] = s; }
  for (const left of [60, 30, 10]) assert.ok(Math.abs(s - told[left] - left) < 0.5, `${left}: ${s - told[left]}`);
});
test('finds: on a gas platform the ship is off centre, and still everything lies on the platform', () => {
  for (let seed = 1; seed < 300; seed++) {
    const on = (x, z) => Math.hypot(x, z + 15) < 18 && Math.hypot(x, z) > 4.2, list = finds({ seed, kind: 'gas', deck: 20, spot: on });
    assert.equal(list.length, 3, `seed ${seed}`); assert.ok(list.every((f) => on(f.x, f.z)));
  }
});
