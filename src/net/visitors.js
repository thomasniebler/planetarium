// Other visitors, as the page sees it: asking first, joining the room of the world one stands on, gestures, invitations and
// the list of who is where. The line itself is live.js, the figures are src/surface/others.js.
import { createLive, CONSENT } from './live.js';
import { EMOTES, emoteOf } from './emotes.js';
import { invitation, roomOf } from './place.js';

// here(): { host, name, u } while standing on a world that is the same for everybody, { why } if it is not, null if not on foot
export function createVisitors({ url, toast, emit, here, near = () => [], ask = (text) => window.confirm(text), storage = () => window.localStorage, base = () => location.href, copy = (t) => navigator.clipboard.writeText(t), live = createLive({ url, storage }), every = setInterval }) {
  let full = false, told = null, changed = () => {};
  const count = (n) => (n === 1 ? 'one other visitor' : `${n} other visitors`);
  live.listen('status', (s) => { emit('visitors', s); changed(); if (s.online) toast(`Others can see you now, as ${s.name}. The name was rolled, complaints go to the dice.`, 6); else if (live.on) toast('The meeting point does not answer. You are alone for now; the page keeps trying.', 5); });
  live.listen('here', (m) => { full = false; emit('room', m); if (m.players) toast(`You are not alone here: ${count(m.players)} on ${m.room.split('/')[1]}.`, 6); });
  live.listen('full', (m) => { full = true; toast(`${m.room.split('/')[1]} is full. Nobody expected that. You can stay, but you will not see the others.`, 7); });
  live.listen('came', (p) => { emit('came', { name: p.name }); toast(`${p.name} has arrived on this world.`, 5); });
  live.listen('left', (p) => { emit('left', { name: p.name }); toast(`${p.name} has left.`, 4); });
  live.listen('emote', ({ player, what }) => { const e = emoteOf(what); if (!e) return; emit('emote', { name: player.name, what }); toast(`${player.name}: ${e.says}`, 4); });
  function look() {          // where am I, and is that a place to meet?
    if (!live.on) return; const at = here(), room = at?.name ? roomOf(at.host, at.name) : null;
    if (room) { told = null; live.join(room); } else { live.leave(); full = false; if (at?.why && at.why !== told) { told = at.why; toast(at.why, 6); } if (!at) told = null; }
  }
  every(look, 500); every(() => { if (live.on) live.ask(); }, 15000);
  const api = {
    live, look, get on() { return live.on; }, set changed(f) { changed = f; },
    // turning it on asks first, every time
    turn(on) { if (on && !live.on && !ask(CONSENT)) return false; live.on = !!on; look(); changed(); return live.on; },
    emote(what) {
      const e = emoteOf(what); if (!e || !live.on || !live.emote(what)) return false;
      toast(live.players.size ? `You: ${e.says}` : `You: ${e.says} Nobody is here to see it, but it was nicely done.`, 3); emit('emote', { name: live.me?.name ?? null, what, self: true }); return true;
    },
    key(code) { const n = /^(?:Digit|Numpad)([1-9])$/.exec(code); return !!n && api.emote(EMOTES[n[1] - 1].id); },
    invite() { const at = here(), room = at?.name ? roomOf(at.host, at.name) : null; return room && at.u ? invitation(base(), room, at.u) : null; },
    async share() {
      const link = api.invite(); if (!link) { toast(here()?.why ?? 'Land somewhere first. An invitation needs a place to lead to.', 5); return null; }
      try { await copy(link); toast('Invitation copied. Whoever opens it lands a few steps from here.', 6); } catch { window.prompt('The invitation:', link); } return link;
    },
    list() { const d = new Map(near().map((o) => [o.id, o.dist])); return { on: live.on, me: live.me?.name ?? null, room: live.on && live.me && !full ? live.room : null, online: live.who?.online ?? null, rooms: live.who?.rooms ?? null,
      players: [...live.players.values()].map((p) => ({ name: p.name, doing: p.track.at(-1)?.doing ?? null, distM: d.has(p.id) ? Math.round(d.get(p.id)) : null })) }; },
    tell() {
      const l = api.list(); if (!l.on || !l.me) { toast(l.on ? 'No connection to the meeting point.' : 'Switch on "See other visitors" first.', 5); return; }
      live.ask(); const rooms = Object.entries(l.rooms ?? {}).map(([r, n]) => `${r.split('/')[1]} (${r.split('/')[0]}): ${n}`), nearBy = l.players.map((p) => p.name + (p.distM === null ? '' : `, ${p.distM} m`));
      toast(`You are ${l.me}. ${l.online > 1 ? `${l.online} visitors in the universe.` : 'You have the universe to yourself.'}${rooms.length ? ` On foot: ${rooms.join('; ')}.` : ''}${nearBy.length ? ` Here: ${nearBy.join('; ')}.` : ''}`, 10);
    },
  };
  return api;
}
