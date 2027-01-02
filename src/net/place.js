// Where someone is, said so that it means the same to everybody: the direction on the globe's map and a heading on it
// (0: towards the map's north, clockwise). x, z and yaw of a frame (frame.js) differ from visitor to visitor.
import { placeUnder } from '../surface/travel.js';
import { read, write, goodDays } from './fork.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
function compass(u) {
  const up = Math.abs(u[1]) < 0.99999 ? [0, 1, 0] : [1, 0, 0], d = dot(up, u), n = unit(up.map((v, k) => v - d * u[k]));
  return { n, e: [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]] };
}
const STEP = 5;       // m: how far ahead one looks to tell a heading
export function toGlobe(frame, x, z, yaw) {
  const u = placeUnder(frame, x, z), v = placeUnder(frame, x - Math.sin(yaw) * STEP, z - Math.cos(yaw) * STEP), d = v.map((a, k) => a - u[k]), { n, e } = compass(u);
  return { u, yaw: Math.atan2(dot(d, e), dot(d, n)) };
}
export function fromGlobe(frame, u, heading) {
  const { n, e } = compass(u), s = STEP / frame.R, p = frame.at(u), q = frame.at(unit(u.map((v, k) => v + s * (Math.cos(heading) * n[k] + Math.sin(heading) * e[k]))));
  return { x: p[0], z: p[2], yaw: Math.atan2(p[0] - q[0], p[2] - q[2]) };
}

// the room of a world, or null if the service would not take the name (the same rule as in server/rooms.js)
export const roomOf = (host, name) => { const r = `${host}/${name}`; return r.length <= 80 && /^[\p{L}\p{N} .+\-*'’()\[\]:]+\/[\p{L}\p{N} .+\-*'’()\[\]:]+$/u.test(r) ? r : null; };

// ---- an invitation: a link that leads to where someone stands, at their date (days since J2000), and into their universe if it is one of its own (fork.js)
export const invitation = (base, room, u, key = null, { days = null, fork = null } = {}) => { const l = new URL(base); l.search = ''; l.hash = ''; l.search = `?live${key ? `=${key}` : ''}&meet=${encodeURIComponent(room)}&at=${u.map((v) => +v.toFixed(8)).join(',')}`; if (days !== null) l.searchParams.set('days', String(+days.toFixed(5))); if (fork) write(l.searchParams, fork); return l.href; };
// ---- the key to the meeting point: from a link (?live=…), then remembered, so that one opens the link only once. Null: no key, no meeting
export function liveKey(query, storage) {
  const good = (k) => (/^[\w-]{8,64}$/.test(k ?? '') ? k : null), KEY = 'planetarium.live.key', given = good(query.get('live')); let kept = null;
  try { if (given) storage().setItem(KEY, given); kept = good(storage().getItem(KEY)); } catch { /* blocked: the link is needed every time */ }
  return given ?? kept;
}
// { host, name, u, days, fork } or null (days, fork: null if it says nothing of them). It comes from someone else, so everything in it is checked
export function readInvitation(query) {
  const room = query.get('meet'), u = (query.get('at') ?? '').split(',').map(Number), at = room?.indexOf('/') ?? -1;
  if (at < 1 || !roomOf(room.slice(0, at), room.slice(at + 1)) || u.length !== 3 || !u.every(Number.isFinite) || Math.abs(Math.hypot(...u) - 1) > 1e-3) return null;
  const days = query.has('days') ? Number(query.get('days') || NaN) : null, fork = query.has('fork') ? read(query) : null; if (days !== null && !goodDays(days) || query.has('fork') && !fork) return null;
  return { host: room.slice(0, at), name: room.slice(at + 1), u: unit(u), days, fork };
}
// a few steps beside a place, so that one does not land on anybody
export function beside(u, R, m = 14) { const { n, e } = compass(u), a = Math.random() * 6.28; return unit(u.map((v, k) => v + m / R * (Math.cos(a) * n[k] + Math.sin(a) * e[k]))); }
