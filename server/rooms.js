// Who is where, and what may be said about it. No network in here: people have a send(object) and that is all.
// There is one room per body ("Sun/Mars"), and nothing in it outlives the people in it.
import { randomInt } from 'node:crypto';
import { LIVE_PROTOCOL, LIVE_WORLD } from './protocol.js';

export const ROOM_MAX = 24;
export const DOING = ['walk', 'drive', 'fly'];
export const EMOTES = ['wave', 'hello', 'follow', 'look', 'tea', 'thanks', 'sorry', 'oops', 'bye'];

// Names are rolled, never typed: nobody can write anything to anybody
const FIRST = ['Brave', 'Sleepy', 'Polite', 'Dusty', 'Curious', 'Hasty', 'Quiet', 'Lucky', 'Weightless', 'Punctual', 'Hungry', 'Cosmic', 'Modest', 'Wobbly', 'Patient', 'Confident'];
const SECOND = ['Walrus', 'Teapot', 'Comet', 'Marmot', 'Badger', 'Pancake', 'Noodle', 'Beetle', 'Pretzel', 'Penguin', 'Lantern', 'Turnip', 'Otter', 'Dumpling', 'Hedgehog', 'Biscuit'];
export const rollName = (taken = new Set(), dice = randomInt) => {
  for (let k = 0; k < 40; k++) { const n = `${FIRST[dice(FIRST.length)]} ${SECOND[dice(SECOND.length)]}`; if (!taken.has(n)) return n; }
  for (let k = 2; ; k++) { const n = `${FIRST[dice(FIRST.length)]} ${SECOND[dice(SECOND.length)]} ${k}`; if (!taken.has(n)) return n; }
};

// "star/planet", as in the catalogues: letters, digits and the few signs that occur in names of stars
export const roomName = (v) => (typeof v === 'string' && v.length <= 80 && /^[\p{L}\p{N} .+\-*'’()\[\]:]+\/[\p{L}\p{N} .+\-*'’()\[\]:]+$/u.test(v) ? v : null);

// where someone is: u the direction on the globe, h the height above the ground there (m), yaw the heading
// (radians, 0 is the map's north), ship where their ship stands, if they have one. Null: nonsense
const direction = (u) => {
  if (!Array.isArray(u) || u.length !== 3 || !u.every(Number.isFinite)) return null;
  const l = Math.hypot(...u); return Math.abs(l - 1) > 1e-3 ? null : u.map((v) => +(v / l).toFixed(9));
};
export function pose(m) {
  const { h, yaw, doing } = m ?? {}, u = direction(m?.u), ship = m?.ship === undefined ? undefined : direction(m.ship);
  if (!u || ship === null || !Number.isFinite(h) || !Number.isFinite(yaw) || !DOING.includes(doing) || Math.abs(h) > 1e7 || Math.abs(yaw) > 1e3) return null;
  return { u, h, yaw, doing, ...(ship && { ship }) };
}

// where somebody is in the universe (src/net/whereabouts.js says what the fields mean). Null: nonsense
const MODES = ['ground', 'ship', 'look', 'away'], NAME = /^[\p{L}\p{N} .+\-*'’()\[\]:]{1,40}$/u;
const three = (v, most) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x) && Math.abs(x) <= most);
export function whereabouts(m) {
  const { mode, star, near, u, rel, pc, q, burn } = m ?? {}; if (!MODES.includes(mode)) return null; const out = { mode };
  for (const [k, v] of [['star', star], ['near', near]]) if (v !== undefined) { if (typeof v !== 'string' || !NAME.test(v)) return null; out[k] = v; }
  if (u !== undefined) { const d = direction(u); if (!d) return null; out.u = d; }
  for (const [k, v, most] of [['rel', rel, 1e6], ['pc', pc, 1e8]]) if (v !== undefined) { if (!three(v, most)) return null; out[k] = v; }
  // how a ship is turned, and whether its engines run
  if (q !== undefined) { if (!Array.isArray(q) || q.length !== 4 || !q.every(Number.isFinite) || Math.abs(Math.hypot(...q) - 1) > 0.02) return null; out.q = q; }
  if (burn !== undefined) { if (burn !== true) return null; out.burn = true; }
  return out;
}

// Discovery never contains ground coordinates or interstellar positions. Ship
// offsets are relevant only within the same named system. A one-shot locate
// response is separate from cached discovery, even for the requesting visitor.
export function coarsePlace(at) {
  if (at.mode === 'away') return { mode: 'away' };
  const out = { mode: at.mode };
  if (at.mode === 'look') { if (at.near) out.near = at.near; return out; }
  if (at.mode === 'ship' && at.pc) return { mode: 'ship', interstellar: true };
  if (at.star) out.star = at.star;
  if (at.near) out.near = at.near;
  return out;
}
const scope = at => at?.mode === 'ground' || at?.mode === 'ship' && !at.pc ? at.star ?? null : null;
const precisePlace = at => ({ ...coarsePlace(at),
  ...(at.mode === 'ground' && at.u && { u: at.u }),
  ...(at.mode === 'ship' && !at.pc && at.rel && { rel: at.rel }),
  ...(at.mode === 'ship' && at.pc && { pc: at.pc }) });
const systemPlace = (at, receiver) => ({ ...coarsePlace(at),
  ...(scope(receiver) && at.mode === 'ship' && scope(at) === scope(receiver) && at.rel && { rel: at.rel, ...(at.q && { q: at.q }), ...(at.burn && { burn: true }) }) });

export function createRooms() {
  const people = new Map(), rooms = new Map(), gone = new Set(); let next = 1;
  const skyRecord = (p, q) => ({ id:p.id, name:p.name, ...systemPlace(p.where, q.where) });
  const skySnapshot = q => [...people.values()].filter(p=>p!==q&&p.where).map(p=>skyRecord(p,q));
  const seen = (p) => ({ id: p.id, name: p.name, ...(p.pose ?? {}) });
  const tell = (room, msg, but = null) => { for (const p of rooms.get(room) ?? []) if (p !== but) p.send(msg); };
  function leave(p) {
    const at = rooms.get(p.room); if (!at) return;
    at.delete(p); if (!at.size) rooms.delete(p.room); else tell(p.room, { t: 'left', id: p.id });
    p.room = null; p.pose = null; p.moved = false;
  }
  return {
    enter(send) {
      const p = { id: next++, name: rollName(new Set([...people.values()].map((q) => q.name))), send, room: null, pose: null, moved: false, where: null, news: false, coarseNews: false, scopeNews: false, locateAt: -Infinity };
      people.set(p.id, p); send({ t: 'hi', id: p.id, name: p.name, v: LIVE_PROTOCOL, world: LIVE_WORLD }); return p;
    },
    exit(p) { leave(p); people.delete(p.id); if (p.where) gone.add(p.id); },
    // one message from someone; false: not a message of ours
    hear(p, m) {
      switch (m?.t) {
        case 'join': {
          const room = roomName(m.room), at = m.pose === undefined ? null : pose(m.pose); if (!room || m.pose !== undefined && !at) return false;
          if (p.room === room) return true;
          leave(p);        // (in any case: whoever is turned away is nowhere, not still in the old room)
          if ((rooms.get(room)?.size ?? 0) >= ROOM_MAX) { p.send({ t: 'full', room }); return true; }
          p.room = room; p.pose = at; (rooms.get(room) ?? rooms.set(room, new Set()).get(room)).add(p);
          p.send({ t: 'here', room, players: [...rooms.get(room)].filter((q) => q !== p).map(seen) }); tell(room, { t: 'came', ...seen(p) }, p); return true;
        }
        case 'leave': leave(p); return true;
        case 'at': { const at = pose(m); if (!at) return false; if (p.room) { p.pose = at; p.moved = true; } return true; }      // (one may still be on its way after a leave)
        case 'emote': if (!EMOTES.includes(m.what)) return false; if (p.room) tell(p.room, { t: 'emote', id: p.id, what: m.what }, p); return true;
        // Low-rate discovery and scoped ship motion; position reports remain claims.
        case 'where': {
          const at = whereabouts(m); if (!at) return false;
          const old = p.where;
          if (old && JSON.stringify(old) === JSON.stringify(at)) return true;
          p.where = at; p.news = true;
          if (!old || JSON.stringify(coarsePlace(old)) !== JSON.stringify(coarsePlace(at))) p.coarseNews = true;
          if (!old) p.send({ t: 'sky', all: true, at: skySnapshot(p) });
          else if (scope(old) !== scope(at)) p.scopeNews = true;
          return true;
        }
        case 'locate': {
          if (!Number.isSafeInteger(m.id) || m.id < 1 || !Number.isSafeInteger(m.request) || m.request < 1) return false;
          const target = people.get(m.id), now = performance.now(), limited = now - p.locateAt < 1000;
          if (!limited) p.locateAt = now;
          const at = !limited && p.where && p.where.mode !== 'away' && target?.where && target.where.mode !== 'away' && target !== p ? precisePlace(target.where) : null;
          p.send({ t: 'located', id:m.id, request:m.request, at }); return true;
        }
        case 'who': p.send({ t: 'who', online: people.size, rooms: Object.fromEntries([...rooms].map(([k, v]) => [k, v.size])) }); return true;
        default: return false;
      }
    },
    // a few times a second: everyone who moved, in one message per room
    tick() {
      for (const [room, at] of rooms) {
        const moved = [...at].filter((p) => p.moved); if (!moved.length) continue;
        for (const p of moved) p.moved = false;
        for (const q of at) { const others = moved.filter((p) => p !== q); if (others.length) q.send({ t: 'at', players: others.map((p) => ({ id: p.id, ...p.pose })) }); }
      }
    },
    // No all-to-all precise ground movement. Only coarse changes, same-system
    // ships, and scope transitions produce sky records; snapshots clear stale precision.
    tickSky() {
      const all = [...people.values()], coarse = all.filter(p=>p.coarseNews), ships = all.filter(p=>p.news && p.where?.mode==='ship' && scope(p.where) && !p.coarseNews), left = [...gone];
      if (!coarse.length && !ships.length && !left.length && !all.some(p=>p.scopeNews)) { for(const p of all) p.news=false; return; }
      gone.clear();
      for (const q of all) {
        if (!q.where) continue;
        if(q.scopeNews){ q.send({ t:'sky', all:true, at:skySnapshot(q) }); continue; }
        const at = coarse.filter(p=>p!==q).map(p=>skyRecord(p,q));
        const star = scope(q.where);
        if(star) for(const p of ships) if(p!==q && scope(p.where)===star) at.push(skyRecord(p,q));
        if(at.length || left.length) q.send({ t:'sky', at, ...(left.length && { gone:left }) });
      }
      for(const p of all){p.news=false;p.coarseNews=false;p.scopeNews=false;}
    },
    get size() { return people.size; }, get rooms() { return rooms.size; },
  };
}
