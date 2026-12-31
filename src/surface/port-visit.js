// What one can do in the spaceport, and what it answers. Where: port-plan.js, the words: port-words.js.
import * as THREE from 'three';
import { SPOTS, GUESTS, roomAt, outOfPort, DEEP, SITE } from './port-plan.js';
import { WORDS, HINTS, seen, lightYears } from './port-words.js';

// host: { S: the state of the surface, say, sayOnce, departures(): [{ name, ly }], board(): opens the list of departures, turn(dx, dz): how far to the left that is }
export function createPortVisit({ S, say, sayOnce, departures, board, changed, turn }) {
  const calm = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, said = {}, door = new THREE.Vector3(), X = new THREE.Vector3(0, 0, 1), roll = new THREE.Quaternion(); let room = null, drunk = 0, wobble = 0;
  // the visitor in the port's axes, or null
  function inside() { const city = S.world?.towers, o = city?.port.here(S.pos.x, S.pos.z); return o && { port: o.port, x: o.x, z: o.z, y: S.pos.y - o.port.y }; }
  const next = (id, list) => { const k = said[id] = (said[id] ?? -1) + 1; return list[k % list.length]; }, name = () => S.world.port.name;
  const body = (g) => S.world.port.guests.find((q) => q.x === g.x && q.z === g.z), named = (id) => S.world.port.guests.find((q) => q.id === id);
  // what is within reach: a thing or somebody who waits
  function spot() {
    const p = inside(); if (!p || S.ride) return null; let best = null, near = Infinity;
    for (const o of [...SPOTS, ...GUESTS.filter((g) => g.id !== 'keeper' && WORDS.guests[g.id] && body(g)?.sp.ready).map((g) => ({ ...g, r: 2.4, y: 0, guest: true }))]) { const d = Math.hypot(p.x - o.x, p.z - o.z); if (Math.abs(p.y - o.y) < 1.5 && d < o.r && d / o.r < near) { near = d / o.r; best = o; } }
    return best;
  }
  const self = {
    hint() { const o = spot(); return o ? HINTS[o.guest ? 'guest' : o.id] : null; },
    use() {
      const o = spot(); if (!o) return false; S.events.push({ type: 'spaceport', what: o.guest ? 'talk' : o.id, name: name() });
      const who = o.guest ? body(o) : o.id === 'passport' ? named('officer') : o.id === 'drink' ? named('keeper') : null; if (who) who.speak = 5;
      if (o.guest) say(next(o.id, WORDS.guests[o.id]), 7);
      else if (o.id === 'board') { const f = departures(); if (board() === undefined) say(f.length ? `Next: ${f.slice(0, 3).map((q) => `${q.name}, ${lightYears(q.ly)} light-years`).join('; ')}.` : 'The board says: nothing leaves today. The board has said that since it was built.', 7); }
      else if (o.id === 'telescope') say(seen(next('telescope', departures().length ? departures() : [null]), new Date().getFullYear()), 8);
      else if (o.id === 'drink') { const k = said.drink ?? 0, [drink, text, lean] = next('drink', WORDS.drinks); said.drink = k + 1; if (!calm()) drunk = Math.min(1.4, drunk + lean); say(`${drink}. ${text}${k % 3 === 2 ? ` ${next('keeper', WORDS.guests.keeper)}` : ''}`, 8); }
      else say(next(o.id, WORDS[o.id]), 8);
      changed(); return true;
    },
    // a drink makes the room tilt for a while; and who comes in is told where they are
    update(dt) {
      const p = inside(), r = p && roomAt(p.x, p.y + 0.5, p.z)?.id || null;
      if (r !== room) { room = r; if (r && WORDS[r]) sayOnce(`port-${r}`, next(r, WORDS[r]).replace('{port}', name()), 7, 150); if (r) S.events.push({ type: 'spaceport', what: 'room', room: r, name: name() }); }
      if (drunk > 0) { drunk = Math.max(0, drunk - dt / 14); wobble += dt; const k = 0.16 * Math.min(1, drunk); roll.setFromAxisAngle(X.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)), k * Math.sin(wobble * 1.3)); (S.lean ??= new THREE.Quaternion()).slerp(roll, Math.min(1, dt * 4)); }
    },
    // in front of the door
    get door() { const q = S.world?.port?.at; if (!q) return null; const [x, z] = outOfPort(q, 0, DEEP + 3.4); return door.set(x, q.y, z); },
    get state() {
      const q = S.world?.port?.at, d = self.door; if (!q) return null; const p = inside(), r = p && roomAt(p.x, p.y + 0.5, p.z)?.id || null, dx = d.x - S.pos.x, dz = d.z - S.pos.z;
      return { name: name(), room: r, onSite: !!p && Math.abs(p.x) < SITE.x && p.z > SITE.z0 && p.z < SITE.z1, distM: r ? 0 : Math.round(Math.hypot(dx, dz)), bearingDeg: Math.round(-turn(dx, dz) * 180 / Math.PI), departures: departures().slice(0, 8), can: self.hint()?.slice(3) ?? null };
    },
    // to its door, looking at it
    go() { const d = self.door, q = S.world?.port?.at; if (!d || S.ride) return false; S.pos.copy(d); S.vel.set(0, 0, 0); S.grounded = true; S.goal = null; S.yaw = Math.atan2(d.x - q.x, d.z - q.z); S.pitch = 0.1; return true; },
  };
  return self;
}
