// The line to the meeting point (server/): who else is on the same body, and where. No graphics in here.
// Nothing is sent, and nobody is connected, before the visitor has agreed.
export const CONSENT = 'See other visitors, and let them see you?\n\nWhile this is on, the page tells our server which world you are on, where you stand, which way you look and which gesture you make, '
  + 'and passes that on to others there. They see you under a rolled name. The server keeps none of it. You can switch this off at any time.';
const LATE = 200, BEAT = 100, KEY = 'planetarium.live';     // ms: others are shown this much in the past, so that there is always a next place to go to

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const near = (v) => +v.toFixed(9);        // a few millimetres on the Earth
export function between(a, b, k) { return { u: unit(a.u.map((v, i) => v + (b.u[i] - v) * k)), h: a.h + (b.h - a.h) * k, yaw: a.yaw + wrap(b.yaw - a.yaw) * k, doing: k < 0.5 ? a.doing : b.doing }; }

export function createLive({ url, Socket = globalThis.WebSocket, now = () => performance.now(), later = setTimeout, storage = () => null }) {
  const players = new Map(), listeners = new Map(), emit = (type, d) => { for (const cb of listeners.get(type) ?? []) cb(d); };
  let on = false, ws = null, me = null, room = null, pose = null, sent = '', sentAt = -Infinity, emoteAt = -Infinity, tries = 0, who = null, inside = false, full = false;     // inside: the service has let us into the room
  try { on = storage()?.getItem(KEY) === 'yes'; } catch { /* blocked: ask again next time */ }
  const say = (m) => { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; };
  function put({ id, name, ...at }) {
    const p = players.get(id) ?? { id, name, track: [], ship: null }; if (name) p.name = name; players.set(id, p);
    if (at.u) { p.track.push({ t: now(), u: at.u, h: at.h, yaw: at.yaw, doing: at.doing }); if (p.track.length > 12) p.track.shift(); p.ship = at.ship ?? null; }
    return p;
  }
  const tell = () => { if (say({ t: 'at', ...pose })) { sent = JSON.stringify(pose); sentAt = now(); } };
  const hear = {
    hi(m) { me = { id: m.id, name: m.name }; emit('status', { online: true, name: m.name }); if (room) say({ t: 'join', room, ...(pose && { pose }) }); },
    here(m) { tries = 0; players.clear(); if (m.room !== room) return; inside = true; full = false; if (pose) tell(); for (const p of m.players) put(p); emit('here', { room: m.room, players: m.players.length }); },
    full(m) { players.clear(); if (m.room !== room) return; inside = false; if (!full) emit('full', { room }); full = true; }, came(m) { if (inside) emit('came', put(m)); }, at(m) { for (const p of m.players) if (players.has(p.id)) put(p); },
    left(m) { const p = players.get(m.id); players.delete(m.id); if (p) emit('left', p); }, emote(m) { const p = players.get(m.id); if (p) { p.emote = { what: m.what, t: now() }; emit('emote', { player: p, what: m.what }); } },
    who(m) { tries = 0; who = { online: m.online, rooms: m.rooms }; if (full && room) say({ t: 'join', room, ...(pose && { pose }) }); emit('who', who); },       // (perhaps someone has left)
  };
  function connect() {
    if (!on || ws) return; let s; try { s = new Socket(url); } catch { return; } ws = s;
    s.onmessage = (e) => { if (ws !== s) return; let m = null; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m.t === 'string' && Object.hasOwn(hear, m.t)) hear[m.t](m); };
    s.onerror = () => {};
    s.onclose = () => {
      if (ws !== s) return; ws = null; inside = full = false; const was = me; me = null; players.clear(); who = null; sent = ''; if (was || !tries) emit('status', { online: false });
      if (on) later(connect, Math.min(60000, 2000 * 2 ** tries++));       // again, after a longer and longer while
    };
  }
  if (on) connect();
  return {
    players, get on() { return on; }, get me() { return me; }, get room() { return room; }, get who() { return who; },
    set on(v) {
      if (!!v === on) return; on = !!v; tries = 0; try { if (on) storage()?.setItem(KEY, 'yes'); else storage()?.removeItem(KEY); } catch { /* until the page closes */ }
      if (on) connect(); else { const s = ws; ws = null; inside = full = false; me = null; players.clear(); who = null; s?.close(); emit('status', { online: false }); }
    },
    join(name) { if (room === name) return; room = name; pose = null; sent = ''; inside = full = false; players.clear(); say({ t: 'join', room }); },
    leave() { if (!room) return; room = null; pose = null; inside = full = false; players.clear(); say({ t: 'leave' }); },
    // where I am; as often as one likes, it is sent when it has changed, ten times a second at most
    move(p) {
      if (!room || !on || now() - sentAt < BEAT) return; pose = { u: p.u.map(near), h: +p.h.toFixed(2), yaw: +p.yaw.toFixed(2), doing: p.doing, ...(p.ship && { ship: p.ship.map(near) }) };
      if (inside && JSON.stringify(pose) !== sent) tell();
    },
    emote(what) { if (!inside || now() - emoteAt < 1200 || !say({ t: 'emote', what })) return false; emoteAt = now(); return true; },
    ask() { return say({ t: 'who' }); },
    // where a player is right now, between the places heard of; null: not known yet
    at(p) {
      const t = now() - LATE, k = p.track; if (!k.length) return null; let i = k.length - 1; while (i > 0 && k[i].t > t) i--;
      // (someone who has stood still for a while sets out when the new place is heard of, not before)
      const a = k[i], b = k[i + 1]; return b ? between(a, b, Math.max(0, Math.min(1, (t - Math.max(a.t, b.t - 2 * BEAT)) / (b.t - Math.max(a.t, b.t - 2 * BEAT))))) : a;
    },
    listen(type, cb) { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(cb); return () => listeners.get(type).delete(cb); },
  };
}
