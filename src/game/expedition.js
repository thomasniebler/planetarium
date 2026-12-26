// "Expedition into the unknown": what it costs to go somewhere, what one finds there and what it is worth. Only rules in here,
// no drawing. The worlds are as the page knows them (temperature, pressure, gravity, distance); the finds, the points and the
// amounts of oxygen and fuel are invented. Nothing of this touches anybody who has not set out.
import { rng } from '../surface/noise.js';

// ---- equipment: what each step gives, and what it costs in points -----------------------------------------------------
export const GEAR = [
  { id: 'tank', name: 'Oxygen tank', levels: [300, 420, 600, 840], cost: [40, 130, 320], tell: (v) => `${Math.round(v / 60)} minutes` },
  { id: 'fuel', name: 'Fuel tank', levels: [100, 150, 220, 320], cost: [60, 180, 420], tell: (v) => `${v} units` },
  { id: 'bag', name: 'Sample bag', levels: [3, 5, 8, 12], cost: [30, 110, 260], tell: (v) => `${v} samples` },
  { id: 'scanner', name: 'Scanner', levels: [250, 450, 800, 1300], cost: [30, 100, 240], tell: (v) => `${v} m` },
];
export const gearAt = (id, level = 0) => GEAR.find((g) => g.id === id).levels[level];

// ---- costs ------------------------------------------------------------------------------------------------------------------
// How hard a suit works, 1: like at home. Heat, cold, pressure and weight all cost air (heat most: 1.0 per 400 degrees)
export function strain({ tempK = 288, pressureBar = 0, g = 9.81 }) {
  return 1 + Math.min(1.5, Math.abs(tempK - 288) / 400) + 0.25 * Math.max(0, Math.log10(Math.max(1, pressureBar) / 2)) + 0.2 * Math.max(0, g / 9.81 - 1);
}
export const RUN_AIR = 1.7, RIDE_AIR = 0.6;       // running, and sitting in the rover
// Lifting off, from the speed one needs to get away, km/s: Moon 7, Mars 10, Venus 16. From the pad at home: nothing
export const liftCost = (escKmS) => Math.round(Math.min(45, 4 + 1.2 * Math.max(0, escKmS)));
// Between two places: { star, body, au: [x, y, z] from its star, ly: [x, y, z] of the star }
// (never more than AT_HOME round one star: a comet at 100,000 AU is dearer than Pluto, not dearer than another galaxy)
const AT_HOME = 26;
export function legCost(a, b) {
  if (a.star === b.star) return a.body === b.body ? 2 : Math.min(AT_HOME, Math.round(3 + 2.2 * Math.sqrt(Math.hypot(...a.au.map((v, k) => v - b.au[k])))));
  return Math.round(12 + 14 * Math.log10(1 + Math.hypot(...a.ly.map((v, k) => v - b.ly[k]))));
}
export const CALL_SHIP = 4;       // fetching the ship
// What a find counts for on this world: more where it is hard to be, and further from home. been: how often one has been there before
export function worth(world, ly = 0, been = 0) { return (strain(world) + (ly > 0 ? 0.6 + 0.6 * Math.log10(1 + ly) : 0)) / (1 + 0.5 * Math.min(8, been)); }

// ---- finds --------------------------------------------------------------------------------------------------------------------
// What lies about on each kind of ground: real minerals, though these pieces of them are invented. [name, points, colour]; the last is rare
export const SAMPLES = {
  rock: [['Anorthosite', 4, 0xdfe6ea], ['Olivine basalt', 5, 0x8fb04a], ['Ilmenite', 6, 0x6a7fb8], ['Spinel', 14, 0xff4d7a]],
  desert: [['Hematite spherules', 4, 0xc2543a], ['Gypsum', 5, 0xf2e3c4], ['Jarosite', 6, 0xf0b429], ['Fire opal', 14, 0xff6a2a]],
  ice: [['Salt crust', 4, 0xe9f3ff], ['Ammonia ice', 5, 0x9fe3ff], ['Tholin ice', 6, 0xc46a3c], ['Blue clathrate', 14, 0x2f8dff]],
  lava: [['Pumice', 4, 0xb9aea2], ['Sulphur crystals', 5, 0xffe23a], ['Obsidian', 6, 0x5a5f8a], ['Peridot', 14, 0x7dff5a]],
  terran: [['Agate', 4, 0xd98a5a], ['Malachite', 5, 0x1fbf7a], ['Amber', 6, 0xffa62a], ['Amber with a visitor', 14, 0xffd24a]],
  ocean: [['Manganese nodule', 4, 0x7a6a5e], ['Sea glass', 5, 0x4fe0c0], ['Coral rock', 6, 0xff8f8a], ['Black pearl', 14, 0x9a7bff]],
  city: [['A left glove, six fingers', 4, 0xd9a0ff], ['Tram ticket, unpunched', 5, 0xffe27a], ['Umbrella, still angry', 6, 0x66c8ff], ['The lost keys of the city', 14, 0xffc83a]],
  gas: [['Cloud in a jar', 5, 0xffe0b0], ['Ammonia snowflake', 6, 0xc8f0ff], ['Storm, very small', 14, 0xff7ac0]],
};
export const SPECIES = 9, WISE = 14, RUIN = 28, READ_S = 8, REACH = 3.2, RUIN_R = 9;

// Where things lie round a landing site: [{ id, what: 'sample' | 'ruin', name, points, colour, x, z }], metres from the ship. The same place has the same finds.
// spot(x, z, room) → may something stand there? R: of the world, m; deck: on a platform instead (its radius)
export function finds({ seed, kind, R = 6e6, deck = null, spot = () => true }) {
  const r = rng(Math.abs(Math.round(seed)) % 2147483647 + 4099), list = SAMPLES[kind] ?? SAMPLES.rock, out = [], most = deck ? deck - 4 : Math.min(620, 0.2 * R);
  const place = (from, to, room) => {        // (on a small island: wherever there is room, closer to the ship)
    for (let k = 0; k < 140; k++) { if (k === 60) { if (deck || room > 2) break; from = 12; to = 0.35 * most; } const a = r() * 6.2832, d = from + (to - from) * r(), x = Math.cos(a) * d, z = Math.sin(a) * d; if (spot(x, z, room) && out.every((o) => Math.hypot(o.x - x, o.z - z) > (deck ? 4 : k < 60 ? 25 : 8))) return { x, z }; }
    return null;
  };
  const n = deck ? 3 : 8;
  for (let i = 0; i < n; i++) {
    const rare = i === n - 1, [name, points, colour] = rare ? list.at(-1) : list[Math.floor(r() * (list.length - 1))], near = deck ? 6 : rare ? 0.5 * most : 28 + i * 0.07 * most;
    const p = place(near, deck || rare ? most : near + (0.03 + 0.045 * i) * most, 1.2); if (p) out.push({ id: `${seed}-${i}`, what: 'sample', name, points, colour, rare, ...p });
  }
  if (!deck && kind !== 'city') { const p = place(0.55 * most, most, RUIN_R); if (p) out.push({ id: `${seed}-ruin`, what: 'ruin', name: 'Ruin', points: RUIN, colour: 0x4fe8ff, ...p }); }
  return out;
}

// ---- assignments: three at a time, in this order --------------------------------------------------------------------------
// done(e): e is what came home: { finds, worlds: [{ name, star, tempK, g, ly }], grade, fuel (0..1), points }
const count = (e, what) => e.finds.filter((f) => f.what === what).length, been = (e, test) => e.worlds.some(test);
export const TASKS = [
  { id: 'first', text: 'Bring home three finds', pay: 20, done: (e) => e.finds.length >= 3 },
  { id: 'ruin', text: 'Read a ruin and get home with it', pay: 25, done: (e) => count(e, 'ruin') > 0 },
  { id: 'cold', text: 'Bring something from a place colder than −180 °C', pay: 30, done: (e) => e.finds.some((f) => f.tempK < 93) },
  { id: 'beings', text: 'Bring notes on two living species', pay: 35, done: (e) => count(e, 'species') >= 2 },
  { id: 'star', text: 'Bring something from another star', pay: 45, done: (e) => e.finds.some((f) => f.star !== 'Sun') },
  { id: 'hot', text: 'Bring something from a place hotter than 400 °C', pay: 45, done: (e) => e.finds.some((f) => f.tempK > 673) },
  { id: 'feather', text: 'Come home with finds and land by hand like a feather', pay: 40, done: (e) => e.finds.length > 0 && e.grade === 'feather' },
  { id: 'tour', text: 'Three worlds in one trip', pay: 60, done: (e) => new Set(e.finds.map((f) => f.world)).size >= 3 },
  { id: 'fumes', text: 'Come home with finds and less than 10 % fuel', pay: 60, done: (e) => e.finds.length > 0 && e.fuel < 0.1 },
  { id: 'folk', text: 'Interview somebody with a lantern', pay: 70, done: (e) => count(e, 'folk') > 0 },
  { id: 'heavy', text: 'Bring something from a world with more than 1.5 g', pay: 70, done: (e) => e.finds.some((f) => f.g > 14.7) },
  { id: 'far', text: 'Bring something from more than 50 light-years away', pay: 100, done: (e) => e.finds.some((f) => f.ly > 50) },
  { id: 'haul', text: 'Finds worth 400 points in one trip', pay: 150, done: (e) => e.points >= 400 },
];
export const tasksNow = (done) => TASKS.filter((t) => !done.includes(t.id)).slice(0, 3);

export const RANKS = [[0, 'Intern'], [100, 'Collector'], [300, 'Field scientist'], [700, 'Explorer'], [1500, 'Expedition leader'], [3000, 'Legend with sand in the boots']];
export const rankOf = (total) => RANKS.findLast(([from]) => total >= from)[1];

// ---- what is on show at home (trophies.js): one entry for every kind of find from every world, the best of each -----------------
export const SHELF = 60;
export function shelve(shelf, { what, name, place, points }) {
  const old = shelf.find((s) => s.what === what && s.name === name && s.place === place);
  if (old) { old.n++; old.points = Math.max(old.points, points); } else shelf.push({ what, name, place, points, n: 1 });
  if (shelf.length > SHELF) shelf.sort((a, b) => b.points - a.points).length = SHELF; return shelf;
}

// ---- one trip ------------------------------------------------------------------------------------------------------------------
export const TOW = 40;           // what is in the tank after somebody had to come
// kept: the account (progress.js): { points, total, gear, tasks, worlds, trips, trip }; save(): it has changed
export function createExpedition({ kept, save = () => {} }) {
  const tell = [];               // what has just happened, for the page: { what, … }
  let site = null, bag = [], air = 1, dry = 0;
  const note = (what, more = {}) => tell.push({ what, ...more }), cap = (id) => gearAt(id, kept.gear[id] ?? 0), trip = () => kept.trip;
  // pays for it, or somebody has to come: that costs everything aboard
  function burn(cost) {
    const t = trip(); if (t.fuel >= cost) { t.fuel -= cost; return true; }
    const lost = t.hold.length; t.hold = []; t.fuel = Math.min(TOW, cap('fuel')); note('tow', { lost }); return false;
  }
  const api = {
    get on() { return !!trip() && !trip().rest; }, get open() { return !!trip(); }, get outside() { return api.on && !!site; }, get homing() { return api.on && trip().worlds.length > 0; }, kept, cap, gearList: GEAR,
    get rest() { return !!trip()?.rest; }, get site() { return site; }, get bag() { return bag; }, get room() { return cap('bag') - bag.filter((f) => f.what === 'sample').length; },
    // home: the place to come back to; from: where one is
    start(home, from = home) {
      if (trip()) return false; kept.trip = { fuel: cap('fuel'), home, from, hold: [], worlds: [], rest: false };
      bag = []; site = null; air = 1; save(); note('start'); return true;
    },
    // off to something else: the ship flies home meanwhile, which costs what it costs. Go on: from home
    pause() { if (!api.on) return false; bag = []; site = null; trip().rest = true; save(); return true; },
    resume() { const t = trip(); if (!t?.rest) return false; t.rest = false; if (t.from.body !== t.home.body || t.from.star !== t.home.star) burn(legCost(t.from, t.home)); t.from = t.home; air = 1; save(); note('resume'); return true; },
    giveUp() { if (!trip()) return false; const lost = trip().hold.length + bag.length; kept.trip = null; bag = []; site = null; save(); note('over', { lost }); return true; },
    get from() { return trip()?.from ?? null; }, get home() { return trip()?.home ?? null; },
    get wayHome() { const t = trip(); return t ? legCost(t.from, t.home) + (site ? liftCost(site.esc) : 0) : 0; },
    // place: as in legCost; world: { name, tempK, pressureBar, g, esc (km/s), seed }. grade: of a landing by hand
    land(place, world, grade = null) {
      if (!api.on) return null; const t = trip(), home = place.star === t.home.star && place.body === t.home.body, moved = place.star !== t.from.star || place.body !== t.from.body;
      bag = []; air = 1; dry = 0; if (moved) burn(legCost(t.from, place)); else if (!home) burn(2); t.from = place; site = null;
      if (home) { if (t.worlds.length) return api.arrive(grade); save(); return null; }
      const ly = Math.hypot(...place.ly.map((v, k) => v - t.home.ly[k])), key = `${place.star}/${place.body}`;
      const old = Math.max(0, (kept.worlds[key] ?? 0) - (t.worlds.includes(key) ? 1 : 0)); site = { key, name: world.name, star: place.star, tempK: world.tempK, g: world.g, ly, esc: world.esc, strain: strain(world), worth: worth(world, ly, old), first: old === 0 };
      if (!t.worlds.includes(key)) { t.worlds.push(key); kept.worlds[key] = old + 1; }
      if (grade === 'crash') { const leak = Math.min(8, t.fuel); t.fuel -= leak; note('leak', { leak }); }
      save(); note('site', { name: world.name, first: site.first }); return site;
    },
    lift() { if (!api.outside) return; api.stow(); burn(liftCost(site.esc)); site = null; save(); },
    called() { if (api.outside) { burn(CALL_SHIP); save(); } },
    // picked up, noted or read: true, or why not ('full', 'known')
    take(find) {
      if (!api.outside) return false; if (find.what === 'sample' && api.room < 1) return 'full';
      const same = (f) => f.id === find.id && f.world === site.key; if (bag.some(same) || trip().hold.some(same)) return 'known';
      const points = Math.max(1, Math.round(find.points * site.worth * (find.what === 'species' && !kept.species.includes(find.id) ? 1.5 : 1)));
      bag.push({ id: find.id, what: find.what, name: find.name, points, world: site.key, place: site.name, star: site.star, tempK: site.tempK, g: site.g, ly: site.ly }); note('find', { name: find.name, points, kind: find.what }); return true;
    },
    has(id) { return bag.some((f) => f.id === id && f.world === site?.key) || !!trip()?.hold.some((f) => f.id === id && f.world === site?.key); },
    stow() { if (!bag.length || !trip()) return 0; const n = bag.length, points = bag.reduce((s, f) => s + f.points, 0); trip().hold.push(...bag); bag = []; save(); note('stowed', { n, points }); return n; },
    // on foot: how: { ship: next to it, run, ride, free: nothing counts just now }. Returns 'faint' when the air is gone
    breathe(dt, { ship = false, run = false, ride = false, free = false } = {}) {
      if (!api.outside) return null; if (free) return null;
      if (ship) { air = Math.min(1, air + dt * 0.35); api.stow(); return null; }
      const was = air * cap('tank'), now = was - dt * site.strain * (ride ? RIDE_AIR : run ? RUN_AIR : 1); air = Math.max(0, now / cap('tank'));
      for (const s of [60, 30, 10]) if (was / site.strain > s && now / site.strain <= s) note('air', { left: s });        // (as the gauge shows it: seconds on this world)
      if (now > 0) return null; const lost = bag.length; bag = []; air = 1; note('faint', { lost }); return 'faint';
    },
    // caught by something with teeth: the bag stays there
    dropAll() { const lost = bag.length; bag = []; air = 1; return lost; },
    get air() { return air; }, get seconds() { return air * cap('tank') / (site?.strain ?? 1); },
    arrive(grade) {
      const t = trip(), crash = grade === 'crash', all = t.hold, kept_ = crash ? all.filter((_, i) => i % 2 === 0) : all, bonus = grade === 'feather' ? 1.1 : 1;
      const points = Math.round(kept_.reduce((s, f) => s + f.points, 0) * bonus), e = { finds: kept_, grade, fuel: t.fuel / cap('fuel'), points }, done = tasksNow(kept.tasks).filter((k) => k.done(e)), pay = done.reduce((s, k) => s + k.pay, 0), was = rankOf(kept.total);
      kept.tasks.push(...done.map((k) => k.id)); kept.points += points + pay; kept.total += points + pay; kept.trips++;
      for (const f of kept_) if (f.what === 'species' && !kept.species.includes(f.id)) kept.species.push(f.id);
      for (const f of kept_) shelve(kept.shelf ??= [], f);
      kept.trip = null; site = null; bag = []; const rank = rankOf(kept.total); save();
      const out = { points, pay, finds: kept_, broken: all.length - kept_.length, tasks: done.map((k) => k.text), grade, rank, promoted: rank !== was }; note('home', out); return out;
    },
    // ---- equipment: at home only
    price(id) { const g = GEAR.find((x) => x.id === id); return g ? g.cost[kept.gear[id] ?? 0] ?? null : null; },
    buy(id) { const c = api.price(id); if (c === null || trip() || kept.points < c) return false; kept.points -= c; kept.gear[id] = (kept.gear[id] ?? 0) + 1; save(); return true; },
    next() { return tell.shift() ?? null; },
    get state() {
      const t = trip(), sum = (l) => l.reduce((s, f) => s + f.points, 0); return {
        on: api.on, paused: api.rest, points: kept.points, total: kept.total, rank: rankOf(kept.total), trips: kept.trips, tasks: tasksNow(kept.tasks).map(({ id, text, pay }) => ({ id, text, pay })),
        gear: GEAR.map((g) => ({ id: g.id, name: g.name, level: kept.gear[g.id] ?? 0, now: cap(g.id), cost: api.price(g.id) })),
        ...(t && { fuel: Math.round(t.fuel), fuelMax: cap('fuel'), homeCost: api.wayHome, aboard: { n: t.hold.length, points: sum(t.hold) }, worlds: [...t.worlds] }),
        ...(api.outside && { oxygenS: Math.round(api.seconds), oxygen: +air.toFixed(3), strain: +site.strain.toFixed(2), bag: { n: bag.length, points: sum(bag), room: api.room }, world: site.name }) };
    },
  };
  return api;
}
