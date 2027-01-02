// Other visitors, as the page sees it: asking first, joining the room of the world one stands on, gestures, invitations and
// the list of who is where. The line itself is live.js, the figures are src/surface/others.js.
import { createLive, CONSENT } from './live.js';
import { EMOTES, emoteOf } from './emotes.js';
import { invitation, roomOf } from './place.js';
import { newId, goodDays } from './fork.js';

// here(): { host, name, u, R, days } while standing on a world (R: the radius, m; days: its date, since J2000), with { changes } (a recipe, fork.js) in a
// universe of one's own, { why } if that one cannot be shared, null if not on foot. offer({ text, yes, act }): a question one can answer or leave, null: take it
// back. setDays(days): that date here, from now on
const SAME = 2 / 1440, HOLD = 30000;      // days: nobody sees such a difference; ms: an offer of one's own counts as open for so long
const dateText = (days) => `${new Date(Date.UTC(2000, 0, 1, 12) + days * 86400000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC`;
export function createVisitors({ url, key = null, toast, emit, here, near = () => [], offer = () => {}, setDays = async () => false, where = () => null, tellOf = () => '', ask = (text) => window.confirm(text), storage = () => window.localStorage, base = () => location.href, copy = (t) => navigator.clipboard.writeText(t), live = createLive({ url, key, storage }), every = setInterval }) {
  let full = false, told = null, changed = () => {}, world = null, offered = -Infinity, asked = null, theirs = null, calm = false;      // calm: one has come by an invitation, and with its date; world: { id, key } of one's own that others are invited to; asked: whom one has met in this room; theirs: a date one has been offered
  const count = (n) => (n === 1 ? 'one other visitor' : `${n} other visitors`);
  live.listen('status', (s) => { emit('visitors', s); changed(); if (s.online) toast(`Others can see you now, as ${s.name}. The name was rolled, complaints go to the dice.`, 6); else if (live.on) toast('The meeting point does not let us in: it is not there, or your link is no longer valid. You are alone for now; the page keeps trying.', 5); });
  live.listen('here', (m) => { full = false; emit('room', m); if (m.players) toast(`You are not alone here: ${count(m.players)} on ${m.room.split('/')[1]}.`, 6); });
  live.listen('full', (m) => { full = true; toast(`${m.room.split('/')[1]} is full. Nobody expected that. You can stay, but you will not see the others.`, 7); });
  live.listen('came', (p) => { emit('came', { name: p.name }); toast(`${p.name} has arrived on this world.`, 5); });
  live.listen('left', (p) => { emit('left', { name: p.name }); toast(`${p.name} has left.`, 4); });
  live.listen('emote', ({ player, what }) => { const e = emoteOf(what); if (!e) return; emit('emote', { name: player.name, what }); toast(`${player.name}: ${e.says}`, 4); });
  live.listen('left', (p) => { if (theirs?.id === p.id || asked?.open === p.id) drop(); });
  function drop() { theirs = null; if (asked) asked.open = null; offer(null); }
  // Two people can stand side by side at noon and at midnight. Nobody's clock is turned without a yes, and no date is sent without one
  live.listen('time', ({ player: p, days }) => {
    const at = here(); emit('time', { name: p.name, days }); if (!goodDays(days) || typeof at?.days !== 'number') return;
    if (Math.abs(days - at.days) < SAME) { toast(`${p.name} has the same time as you.`, 4); return; }
    if (performance.now() - offered < HOLD && live.me.id < p.id) return;      // both have offered: one of the two offers counts, the same one on both pages
    theirs = { id: p.id, name: p.name, days }; if (asked) asked.open = null;
    offer({ text: `${p.name} offers you their time: ${dateText(days)}. You keep your place, and the light becomes the same for both.`, yes: 'Use their time', act: () => api.takeTime() });
  });
  function met(at) {
    if (!asked || asked.room !== live.room || asked.fork !== live.fork) { if (asked?.open || theirs) drop(); asked = { room: live.room, fork: live.fork, ids: new Set(), open: null, calm }; calm = false; }
    if (typeof at.days !== 'number' || theirs || asked.open || asked.calm) return;
    for (const p of live.players.values()) if (p.track.length && !asked.ids.has(p.id)) { asked.ids.add(p.id); asked.open = p.id; offer({ text: `You have met ${p.name}. It may be another time of day where they are.`, yes: 'Offer them my time', act: () => api.offerTime() }); return; }
  }
  function look() {          // where am I, and is that a place to meet?
    if (!live.on) return; const place = where(); if (place) live.where(place);
    const at = here(), room = at?.name ? roomOf(at.host, at.name) : null;
    if (at && !at.why) {
      const key = at.changes ? JSON.stringify([at.host, at.changes]) : null;
      if (world && !key) { world = null; toast('You are back in the universe that everybody shares.', 5); }
      else if (world && world.key === null) world.key = key;       // (just arrived by an invitation)
      else if (world && world.key !== key) { world = null; toast('You have changed something again, so this is a new universe. The others are still in the last one.', 7); }
    }
    if (room && (!at.changes || world)) { told = null; live.join(room, at.R, world?.id ?? null); met(at); } else {
      if (asked) { drop(); asked = null; } if (at?.changes) at.why = 'You are in a universe of your own making now. The others are in the one where that did not happen. Invite somebody, and they come to yours.';
      live.leave(); full = false; if (at?.why && at.why !== told) { told = at.why; toast(at.why, 6); } if (!at) told = null; }
  }
  every(look, 500); every(() => { if (live.on) live.ask(); }, 15000);
  const api = {
    live, look, get on() { return live.on; }, set changed(f) { changed = f; },
    // turning it on asks first, every time
    turn(on) { if (on && !live.on && !ask(CONSENT)) return false; live.on = !!on; look(); changed(); return live.on; },
    emote(what) {
      const e = emoteOf(what); if (!e || !live.on || !live.emote(what)) return false;
      toast([...live.players.values()].some((p) => p.track.length) ? `You: ${e.says}` : `You: ${e.says} Nobody is here to see it, but it was nicely done.`, 3); emit('emote', { name: live.me?.name ?? null, what, self: true }); return true;
    },
    key(code) { const n = /^(?:Digit|Numpad)([1-9])$/.exec(code); return !!n && api.emote(EMOTES[n[1] - 1].id); },
    invite() { const at = here(), room = at?.name ? roomOf(at.host, at.name) : null; return room && at.u ? invitation(base(), room, at.u, key, { days: at.days ?? null, fork: at.changes ? { id: (world ??= { id: newId(), key: JSON.stringify([at.host, at.changes]) }).id, recipe: at.changes } : null }) : null; },
    // by an invitation into somebody else's universe: what is different there has just been made so here
    enter(id) { world = { id, key: null }; }, get world() { return world?.id ?? null; },
    arrived() { calm = true; },
    offerTime() { const at = here(); if (typeof at?.days !== 'number' || ![...live.players.values()].some((p) => p.track.length) || !live.offerTime(at.days)) { toast('To offer your time, stand on a world with somebody in view.', 4); return false; } offered = performance.now(); if (asked) asked.open = null; offer(null); toast(`Your time is offered: ${dateText(at.days)}.`, 4); return true; },
    async takeTime() { const t = theirs; if (!t) return false; drop(); const done = await setDays(t.days); if (done) { toast(`It is ${dateText(t.days)} now, as with ${t.name}. R in space leads back to today.`, 6); api.emote('thanks'); } return done; },
    async share() {
      const link = api.invite(); if (!link) { toast(here()?.why ?? 'Land somewhere first. An invitation needs a place to lead to.', 5); return null; }
      try { await copy(link); toast(here()?.changes ? 'Invitation into your universe copied. Whoever opens it lands a few steps from here, and finds everything you have changed.' : 'Invitation copied. Whoever opens it lands a few steps from here, at your time.', 6); } catch { window.prompt('The invitation:', link); } return link;
    },
    list() { const d = new Map(near().map((o) => [o.id, o.dist])); return { on: live.on, me: live.me?.name ?? null, room: live.on && live.me && !full ? live.room : null, own: !!live.fork, offer: theirs && { name: theirs.name, days: theirs.days }, online: live.who?.online ?? null, everyone: [...(live.everyone?.values() ?? [])].map((p) => ({ name: p.name, mode: p.mode, where: tellOf(p) })),
      players: [...live.players.values()].map((p) => ({ name: p.name, doing: p.track.at(-1)?.doing ?? null, distM: d.has(p.id) ? Math.round(d.get(p.id)) : null })) }; },
  };
  return api;
}
