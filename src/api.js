// window.planetarium: a small control API for scripts, tests and (later) agents or other players.
// Everything going in and out is plain JSON – names, numbers, strings – so the same calls and the
// same events can later travel over a network unchanged (multiplayer: one player's events are
// another player's commands).
//
//   planetarium.where()            → { mode, system, near, altKm, speedKmS, onSurface, nearby, carrying, tally, missions }
//   planetarium.goTo('Vega')       → the camera flies to a star, galaxy or body (as the "Go to" list)
//   planetarium.ship(true)         → board the ship (in a star system: its local drive)
//   planetarium.aim('Mars')        → in a star system: turn the nose towards a body
//   planetarium.flyTo('Mars')      → aim and full throttle; the drive slows down near the ground
//   planetarium.land('Mars')       → the same, and the promise resolves on landing ({ body })
//   planetarium.travel('Proxima Centauri') → from anywhere to anywhere, without a cut; resolves on arrival ({ name })
//   planetarium.gravity()          → { ms2, g, sources: [{ name, ms2, share }], tidalMs2 }: the gravity acting here
//   planetarium.stop()             → engines off
//   planetarium.fire()             → the laser, straight ahead
//   planetarium.walk({ forward, right, turn, jump, seconds }) → on a surface: walk for a while
//   planetarium.walkTo('ship')     → on a surface: walk to a thing from where().nearby (an id or a kind: ship, crate, sage, alien)
//   planetarium.act('shoot' | 'use' | 'takeoff') → on a surface: the same as the keys
//   planetarium.findLife()         → the camera flies to the nearest star with aliens or a city world: { star, distLy, worlds }
//   planetarium.say('hello')       → a line on the screen
//   planetarium.on('land', cb)     → events: land, takeoff, arrive, destroyed, supernova, mission, system, say
export function createApi(adapter) {
  const listeners = new Map();
  const log = [];
  const emit = (type, data = {}) => {
    const ev = { type, t: Date.now(), ...data };
    log.push(ev); if (log.length > 200) log.shift();
    for (const cb of listeners.get(type) ?? []) try { cb(ev); } catch (e) { console.error(e); }
    for (const cb of listeners.get('*') ?? []) try { cb(ev); } catch (e) { console.error(e); }
  };
  const once = (type, test = () => true, timeoutMs = 120000) => new Promise((resolve, reject) => {
    const cb = (ev) => { if (!test(ev)) return; off(); resolve(ev); };
    const timer = setTimeout(() => { off(); reject(new Error(`no ${type} within ${timeoutMs / 1000} s`)); }, timeoutMs);
    const off = () => { clearTimeout(timer); listeners.get(type)?.delete(cb); };
    (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(cb);
  });
  const api = {
    version: 1,
    where: () => adapter.where(),
    goTo: (name) => adapter.goTo(String(name)),
    ship: (on = true) => adapter.ship(!!on),
    aim: (name) => adapter.aim(String(name)),
    flyTo(name) { const ok = adapter.aim(String(name)); if (ok) adapter.throttle(1); return ok; },
    async land(name, timeoutMs = 180000) {
      if (!api.flyTo(name)) throw new Error(`${name}: not a body in this star system (or not on board)`);
      return once('land', (ev) => ev.body === adapter.resolve(String(name)), timeoutMs);
    },
    async travel(name, timeoutMs = 600000) {
      if (!adapter.travel(String(name))) throw new Error(`${name}: nothing to fly to`);
      return once('arrive', () => true, timeoutMs);
    },
    gravity: () => adapter.gravity(),
    throttle: (v) => adapter.throttle(Number(v)),
    stop: () => adapter.throttle(0),
    fire: () => adapter.fire(),
    walk: (move = {}) => adapter.walk(move),
    act: (what) => adapter.act(String(what)),
    walkTo: (what) => adapter.walkTo(String(what)),
    findLife: () => adapter.findLife(),
    say(text) { adapter.say(String(text)); emit('say', { text: String(text) }); },
    on(type, cb) { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(cb); return () => listeners.get(type)?.delete(cb); },
    once,
    events: () => log.slice(),
  };
  return { api, emit };
}
