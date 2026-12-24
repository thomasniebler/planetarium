// An expedition on the ground: brings the rules (expedition.js) and what one sees (finds-view.js) together for the world one
// stands on. surface.js asks it what E would do, tells it how one moves, and carries it along when the ground gets another frame.
import { finds, SPECIES, WISE, READ_S, REACH, RUIN_R } from './expedition.js';
import { createFindsView } from './finds-view.js';
import { RUIN_LINES, FULL, AIR, FAINT, STOWED } from './words.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];

// exp: expedition.js. host: scene, low, H(x, z), spot(x, z, room), pos, say, sfx, changed()
export function createOuting({ exp, host }) {
  const view = createFindsView(host); let t = 0, wait = 0, reading = null, told = false;
  const dist = (f) => Math.hypot(f.x - host.pos.x, f.z - host.pos.z), open = () => [...view.items.values()].filter((i) => !i.done);
  const near = () => { let best = null, d = Infinity; for (const it of open()) { const q = dist(it.f); if (q < (it.sign ? RUIN_R : REACH) && q < d) { d = q; best = it; } } return best; };
  return {
    get on() { return exp.outside; }, get reading() { return reading ? reading.read / READ_S : 0; }, view,
    // out of the ship on a world. at: where the finds are counted from; more: { seed, kind, R, deck }
    enter(at, more) {
      view.clear(); reading = null; told = false; wait = 0; if (!exp.outside) return;
      for (const f of finds({ ...more, spot: (x, z, room) => host.spot(at.x + x, at.z + z, room) })) { f.x += at.x; f.z += at.z; const it = view.add(f); if (exp.has(f.id)) { view.taken(f.id); it.done = true; } }
    },
    leave() { view.clear(); reading = null; }, carry: (M, Q) => view.carry(M, Q), solids: (x, z, r) => (exp.outside ? view.solids(x, z, r) : []),
    scan() {
      if (!exp.outside || wait > 0) return false; wait = 2.5; const reach = exp.cap('scanner'), n = open().filter((i) => dist(i.f) < reach); view.scan(host.pos.x, host.pos.z, reach); host.sfx.scan();
      if (!n.length) host.say(open().length ? `Nothing within ${reach} m. Try again further on.` : 'Nothing left here. This world has been thoroughly collected.', 4); return true;
    },
    hint(driving) {
      if (!exp.outside || driving) return null; const it = near(); if (!it) return null; if (it.sign) return reading ? 'Reading …' : 'E: read the signs';
      return exp.room > 0 ? `E: pick up the find (${it.f.name})` : 'E: the bag is full';
    },
    use() {
      const it = exp.outside && near(); if (!it) return false; if (it.sign) { if (!reading) { reading = it; host.say('You start reading. Stay close, it takes a moment.', 3); } return true; }
      const got = exp.take(it.f); if (got === 'full') { host.say(pick(FULL), 5); return true; }
      if (got === true) { view.taken(it.f.id); host.sfx.found(it.f.rare); host.burst(it.f.x, it.f.z, it.f.colour); } return true;
    },
    // field notes on somebody: true if they are new on this trip
    note(name, wise = false) { if (!exp.outside) return false; const ok = exp.take({ id: `${wise ? 'folk' : 'species'}:${name}`, what: wise ? 'folk' : 'species', name, points: wise ? WISE : SPECIES }) === true; if (ok) host.sfx.found(false); return ok; },
    // how: as for expedition.breathe. Returns 'faint' when the air is gone
    update(dt, how) {
      if (!exp.outside) { if (view.items.size) view.clear(); return null; } t += dt; wait -= dt; view.update(dt, host.pos, t);
      if (!told && !how.free) { told = true; host.say(host.keys() ? 'X scans for finds. Your air lasts a few minutes, the ship refills it.' : 'Scan looks for finds. Your air lasts a few minutes, the ship refills it.', 6); }
      if (reading) {
        if (dist(reading.f) > RUIN_R + 2) { reading.read = 0; reading = null; host.say('Too far away to read. The signs go dark again, slightly offended.', 4); }
        else if ((reading.read += dt) >= READ_S) { const f = reading.f; reading = null; if (exp.take(f) === true) { view.taken(f.id); host.sfx.found(true); host.say(`The signs say (invented): “${pick(RUIN_LINES)}” ${exp.bag.at(-1).points} points, if you get it home.`, 9); host.changed(); } }
      }
      return exp.breathe(dt, how);
    },
    // for the map and for scripts: only what the scanner has shown
    marks: () => open().filter((i) => i.seen).map((i) => ({ what: i.sign ? 'ruin' : 'find', id: i.sign ? 'ruin' : i.f.id, name: i.f.name, p: i.f })),
    // what happened, in words, or null
    words(e) {
      if (e.what === 'air') return AIR[e.left]; if (e.what === 'faint') return pick(FAINT) + (e.lost ? ` ${e.lost} ${e.lost === 1 ? 'find' : 'finds'} stayed out there.` : '');
      if (e.what === 'stowed') return `${e.n} ${e.n === 1 ? 'find' : 'finds'} stowed on board, ${e.points} points once you are home. ${pick(STOWED)}`; if (e.what === 'find' && e.kind !== 'ruin') return `${e.name}: ${e.points} points, if it gets home.`; return null;
    },
  };
}
