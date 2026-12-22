// Who is where, and what may be said about it. No network in here: people have a send(object) and that is all.
// There is one room per body ("Sun/Mars"), and nothing in it outlives the people in it.
import { randomInt } from 'node:crypto';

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
  const { mode, star, near, u, rel, pc } = m ?? {}; if (!MODES.includes(mode)) return null; const out = { mode };
  for (const [k, v] of [['star', star], ['near', near]]) if (v !== undefined) { if (typeof v !== 'string' || !NAME.test(v)) return null; out[k] = v; }
  if (u !== undefined) { const d = direction(u); if (!d) return null; out.u = d; }
  for (const [k, v, most] of [['rel', rel, 1e6], ['pc', pc, 1e8]]) if (v !== undefined) { if (!three(v, most)) return null; out[k] = v; }
  return out;
}

export function createRooms() {
  const people = new Map(), rooms = new Map(), gone = new Set(); let next = 1;
  const seen = (p) => ({ id: p.id, name: p.name, ...(p.pose ?? {}) });
  const tell = (room, msg, but = null) => { for (const p of rooms.get(room) ?? []) if (p !== but) p.send(msg); };
  function leave(p) {
    const at = rooms.get(p.room); if (!at) return;
    at.delete(p); if (!at.size) rooms.delete(p.room); else tell(p.room, { t: 'left', id: p.id });
    p.room = null; p.pose = null; p.moved = false;
  }
  return {
    enter(send) {
      const p = { id: next++, name: rollName(new Set([...people.values()].map((q) => q.name))), send, room: null, pose: null, moved: false, where: null, news: false };
      people.set(p.id, p); send({ t: 'hi', id: p.id, name: p.name }); return p;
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
        // to everybody, not only to the room; whoever says where they are hears where the others are
        case 'where': {
          const at = whereabouts(m); if (!at) return false;
          if (!p.where) p.send({ t: 'sky', all: true, at: [...people.values()].filter((q) => q !== p && q.where).map((q) => ({ id: q.id, name: q.name, ...q.where })) });
          p.where = at; p.news = true; return true;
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
    // about once a second: everyone who is somewhere else now, and who has left
    tickSky() {
      const news = [...people.values()].filter((p) => p.news), left = [...gone]; if (!news.length && !left.length) return; gone.clear();
      for (const p of news) p.news = false;
      for (const q of people.values()) { if (!q.where) continue; const at = news.filter((p) => p !== q); if (at.length || left.length) q.send({ t: 'sky', at: at.map((p) => ({ id: p.id, name: p.name, ...p.where })), ...(left.length && { gone: left }) }); }
    },
    get size() { return people.size; }, get rooms() { return rooms.size; },
  };
}
