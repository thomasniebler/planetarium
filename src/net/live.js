import { LIVE_PROTOCOL, LIVE_WORLD, liveQuery } from '../../server/protocol.js';
// The line to the meeting point (server/): who else is on the same body, and where. No graphics in here.
// Nothing is sent, and nobody is connected, before the visitor has agreed.
export const CONSENT = 'See other visitors, and let them see you?\n\nWhile this is on, the page tells our server where you are in the universe: which world you stand on and where, where your ship flies, or what you are looking at, '
  + 'and which way you look and which gesture you make on a world. Other visitors see your rolled name and general destination; precise ground positions and gestures go to visitors within a few kilometres of you or your ship, the date in your universe goes to them too, but only when you offer it, visitors in the same star system receive ship offsets, and a visitor can ask for your current place to go there, again and again while they follow your ship between the stars. An invitation link that you copy contains your place, your date and, from a universe of your own, what you have changed there. The server keeps none of it. You can switch this off at any time.';
const LATE = 200, BEAT = 100, SKY_LATE = 1300, SKY_BEAT = 1000, KEY = 'planetarium.live.everywhere', YES = 'yes-3';     // ms: others are shown this much in the past, so that there is always a next place to go to. YES: an answer to CONSENT as it reads now; another one when that changes in substance, and everybody is asked again

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const near = (v) => +v.toFixed(9);        // a few millimetres on the Earth
export function between(a, b, k) { return { u: unit(a.u.map((v, i) => v + (b.u[i] - v) * k)), h: a.h + (b.h - a.h) * k, yaw: a.yaw + wrap(b.yaw - a.yaw) * k, doing: k < 0.5 ? a.doing : b.doing }; }

// key: from the private link; the service lets nobody in without it
export function createLive({ url, key = null, Socket = globalThis.WebSocket, now = () => performance.now(), later = setTimeout, storage = () => null }) {
  // players: in the same room; everyone: in the universe, with where they are (whereabouts.js); news: counts their changes
  const players = new Map(), everyone = new Map(), listeners = new Map(), emit = (type, d) => { for (const cb of listeners.get(type) ?? []) cb(d); };
  let on = false, ws = null, me = null, room = null, fork = null, R = 0, pose = null, sent = '', sentAt = -Infinity, emoteAt = -Infinity, tries = 0, who = null, inside = false, full = false, placeSent = '', placeAt = -Infinity, news = 0;     // inside: the service has let us into the room
  try { on = storage()?.getItem(KEY) === YES; } catch { /* blocked: ask again next time */ }
  let pending = null, request = 0;
  function finishLocate(at = null) { if (!pending) return; const p = pending; pending = null; clearTimeout(p.timer); p.resolve(at); }
  const say = (m) => { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; };
  function put({ id, name, ...at }) {
    const p = players.get(id) ?? { id, name, track: [], ship: null }; if (name) p.name = name; players.set(id, p);
    if (at.u) { p.track.push({ t: now(), u: at.u, h: at.h, yaw: at.yaw, doing: at.doing }); if (p.track.length > 12) p.track.shift(); p.ship = at.ship ?? null; }
    return p;
  }
  const tell = () => { if (say({ t: 'at', ...pose })) { sent = JSON.stringify(pose); sentAt = now(); } };
  const enter = () => say({ t: 'join', room, R, ...(fork && { fork }), ...(pose && { pose }) });
  const mine = (m) => m.room === room && (m.fork ?? null) === fork;      // (an answer may be about the world before)
  const hear = {
    hi(m) { if(m.v!==LIVE_PROTOCOL || m.world!==LIVE_WORLD){ws?.close();return;} me = { id: m.id, name: m.name }; emit('status', { online: true, name: m.name }); if (room) enter(); },
    here(m) { tries = 0; if (!mine(m)) return; players.clear(); inside = true; full = false; if (pose) tell(); for (const p of m.players) put(p); emit('here', { room: m.room, players: m.players.length }); },
    full(m) { if (!mine(m)) return; players.clear(); inside = false; if (!full) emit('full', { room }); full = true; }, came(m) { if (inside) emit('came', put(m)); }, at(m) {
      for (const p of m.players) if (players.has(p.id)) put(p);
      for (const id of m.out ?? []) { const p = players.get(id); if (p) { p.track.length = 0; p.ship = p.emote = null; } }       // still on this world, but too far away to be told where
    },
    left(m) { const p = players.get(m.id); players.delete(m.id); if (p) emit('left', p); }, emote(m) { const p = players.get(m.id); if (p) { p.emote = { what: m.what, t: now() }; emit('emote', { player: p, what: m.what }); } },
    time(m) { const p = players.get(m.id); if (p && Number.isFinite(m.days)) emit('time', { player: p, days: m.days }); },
    sky(m) {
      news++; if (m.all) everyone.clear();
      for (const { id, name, ...at } of m.at) { const old = everyone.get(id); everyone.set(id, { id, name, ...at, since: now(), wasQ: old?.q && at.q ? api.turnOf(old) : null, was: old?.rel && at.rel && old.near === at.near && old.star === at.star ? api.relOf(old) : old?.pc && at.pc ? api.relOf(old) : null }); }
      for (const id of m.gone ?? []) everyone.delete(id); emit('sky', everyone);
    },
    located(m) { if(pending && m.id===pending.id && m.request===pending.request) finishLocate(m.at ?? null); },
    who(m) { tries = 0; who = { online: m.online, rooms: m.rooms }; if (full && room) enter(); emit('who', who); },       // (perhaps someone has left)
  };
  function connect() {
    if (!on || ws) return; let s; try { s = key ? new Socket(liveQuery(url), `key.${key}`) : new Socket(liveQuery(url)); } catch { return; } ws = s;
    s.onmessage = (e) => { if (ws !== s) return; let m = null; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m.t === 'string' && Object.hasOwn(hear, m.t)) hear[m.t](m); };
    s.onerror = () => {};
    s.onclose = () => {
      if (ws !== s) return; ws = null; finishLocate(); inside = full = false; const was = me; me = null; players.clear(); everyone.clear(); news++; who = null; sent = placeSent = ''; if (was || !tries) emit('status', { online: false });
      if (on) later(connect, Math.min(60000, 2000 * 2 ** tries++));       // again, after a longer and longer while
    };
  }
  const api = {
    players, everyone, get news() { return news; }, get on() { return on; }, get me() { return me; }, get room() { return room; }, get fork() { return fork; }, get who() { return who; },
    set on(v) {
      if (!!v === on) return; on = !!v; tries = 0; try { if (on) storage()?.setItem(KEY, YES); else storage()?.removeItem(KEY); } catch { /* until the page closes */ }
      if (on) connect(); else { const s = ws; ws = null; finishLocate(); inside = full = false; me = null; players.clear(); everyone.clear(); news++; who = null; placeSent = ''; s?.close(); emit('status', { online: false }); }
    },
    // radius: of the world, m; the service passes on places only within a few kilometres
    // own: the number of a universe of one's own (fork.js); null: the one that is the same for everybody
    join(name, radius, own = null) { if (room === name && fork === own) return; room = name; fork = own; R = radius; pose = null; sent = ''; inside = full = false; players.clear(); enter(); },
    leave() { if (!room) return; room = fork = null; pose = null; inside = full = false; players.clear(); say({ t: 'leave' }); },
    // where I am; as often as one likes, it is sent when it has changed, ten times a second at most
    move(p) {
      if (!room || !on || now() - sentAt < BEAT) return; pose = { u: p.u.map(near), h: +p.h.toFixed(2), yaw: +p.yaw.toFixed(2), doing: p.doing, ...(p.ship && { ship: p.ship.map(near) }) };
      if (inside && JSON.stringify(pose) !== sent) tell();
    },
    // where in the universe I am; sent when it has changed, once a second at most
    where(p) { const place = JSON.stringify(p); if (!on || !me || place === placeSent || now() - placeAt < SKY_BEAT) return; if (say({ t: 'where', ...p })) { placeSent = place; placeAt = now(); } },
    // rel or pc of a ship right now: it glides from the last place heard of to the newest
    relOf(p) { const to = p.rel ?? p.pc, k = p.was ? Math.min(1, (now() - p.since) / SKY_LATE) : 1; return !to ? null : k >= 1 ? to : to.map((v, i) => p.was[i] + (v - p.was[i]) * k); },
    // the same for how it is turned: a unit quaternion, or null
    turnOf(p) {
      if (!p.q) return null; const k = p.wasQ ? Math.min(1, (now() - p.since) / SKY_LATE) : 1, a = p.wasQ ?? p.q, s = a.reduce((n, v, i) => n + v * p.q[i], 0) < 0 ? -1 : 1;
      return unit(p.q.map((v, i) => a[i] * s + (v - a[i] * s) * k));
    },
    emote(what) { if (!inside || now() - emoteAt < 1200 || !say({ t: 'emote', what })) return false; emoteAt = now(); return true; },
    // the date here, for those in view
    offerTime(days) { return inside && say({ t: 'time', days: +days.toFixed(5) }); },
    ask() { return say({ t: 'who' }); },
    locate(id) {
      if(!me || !everyone.has(id) || pending) return Promise.resolve(null);
      const n = ++request;
      return new Promise(resolve=>{
        pending={id,request:n,resolve,timer:setTimeout(()=>finishLocate(),3000)};
        if(!say({t:'locate',id,request:n}))finishLocate();
      });
    },
    // where a player is right now, between the places heard of; null: not known yet
    at(p) {
      const t = now() - LATE, k = p.track; if (!k.length) return null; let i = k.length - 1; while (i > 0 && k[i].t > t) i--;
      // (someone who has stood still for a while sets out when the new place is heard of, not before)
      const a = k[i], b = k[i + 1]; return b ? between(a, b, Math.max(0, Math.min(1, (t - Math.max(a.t, b.t - 2 * BEAT)) / (b.t - Math.max(a.t, b.t - 2 * BEAT))))) : a;
    },
    listen(type, cb) { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(cb); return () => listeners.get(type).delete(cb); },
  };
  if (on) connect();
  return api;
}
