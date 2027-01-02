import { LIVE_PROTOCOL, LIVE_WORLD } from '../server/protocol.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createLive as createService } from '../server/index.js';
import { EMOTES as SERVED, roomName, whereabouts, ROOM_MAX } from '../server/rooms.js';
import { createLive, between } from '../src/net/live.js';
import { EMOTES } from '../src/net/emotes.js';
import { createVisitors } from '../src/net/visitors.js';
import { toGlobe, fromGlobe, invitation, readInvitation, roomOf, beside, liveKey } from '../src/net/place.js';
import { describe, wayTo, groups, canLocate, resolveWay } from '../src/net/whereabouts.js';
import { hidden } from '../src/galaxy/mates.js';
import { createPilot } from '../src/solar/pilot.js';
import { Vector3, Quaternion } from 'three';
import { write, read, tell, newId, isPlain, PLAIN } from '../src/net/fork.js';
import { createFrame } from '../src/surface/frame.js';
import { nextFrame } from '../src/surface/travel.js';

const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const until = async (f, ms = 2000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`waited in vain for ${f}`); await new Promise((r) => setTimeout(r, 5)); } };
const ORIGIN = 'https://planetarium.test', MARS = [[3.39e6, 0, 0], [0, 3.376e6, 0], [0, 0, 3.39e6]];

test('a place and a heading mean the same in every frame', () => {
  for (const u of [[1, 0, 0], unit([0.3, 0.8, -0.5]), unit([1e-7, 1, 0]), unit([0.001, -1, 0.001])]) {
    const a = createFrame(MARS, u), b = createFrame(MARS, unit(u.map((v, k) => v + [2e-4, 1e-4, -2e-4][k])), [0.3, 0.2, 0.9], [500, -80]), c = nextFrame(MARS, a, 300, -200);
    for (const [x, z, yaw] of [[0, 0, 0], [120, -40, 2], [-300, 250, -1.2]]) {
      const g = toGlobe(a, x, z, yaw), home = fromGlobe(a, g.u, g.yaw); assert.ok(Math.hypot(home.x - x, home.z - z) < 0.01); assert.ok(turn(home.yaw, yaw) < 1e-3);
      const p = fromGlobe(b, g.u, g.yaw), q = toGlobe(b, p.x, p.z, p.yaw); assert.ok(Math.hypot(...q.u.map((v, k) => v - g.u[k])) * 3.39e6 < 0.01); assert.ok(turn(q.yaw, g.yaw) < 1e-3);
      const r = fromGlobe(c, g.u, g.yaw); assert.ok(turn(r.yaw, yaw) < 0.01, 'the next frame hardly turns');
    }
  }
});

test('invitations lead to the same place, and nonsense leads nowhere', () => {
  const u = unit([0.2, -0.4, 0.9]), link = new URL(invitation('https://x.test/a/?focus=Mars#z', 'Sun/Mars', u)); assert.equal(link.pathname, '/a/'); assert.ok(link.searchParams.has('live')); assert.equal(link.searchParams.get('focus'), null);
  const to = readInvitation(link.searchParams); assert.equal(to.host, 'Sun'); assert.equal(to.name, 'Mars'); assert.ok(Math.hypot(...to.u.map((v, k) => v - u[k])) * 6.4e6 < 0.2);
  const q = (s) => readInvitation(new URLSearchParams(s)); for (const bad of ['', 'meet=Mars&at=1,0,0', 'meet=Sun/Mars', 'meet=Sun/Mars&at=1,0', 'meet=Sun/Mars&at=1,0,0,0', 'meet=Sun/Mars&at=a,b,c', 'meet=Sun/Mars&at=2,0,0', 'meet=/Mars&at=1,0,0', 'meet=Sun/&at=1,0,0', 'meet=<b>/x&at=1,0,0', 'meet=a/b/c&at=1,0,0']) assert.equal(q(bad), null, bad);
  const d = Math.hypot(...beside(u, 3.39e6).map((v, k) => v - u[k])) * 3.39e6; assert.ok(Math.abs(d - 14) < 0.01);
});

test('page and service agree on gestures and on names of worlds', () => {
  assert.deepEqual(EMOTES.map((e) => e.id), SERVED); for (const [h, n] of [['Sun', 'Mars'], ["Barnard's Star", 'b'], ['a/b', 'c'], ['x', '<b>'], ['', 'y'], ['x'.repeat(80), 'y']]) assert.equal(roomOf(h, n), roomName(`${h}/${n}`));
});

test('half way between two places, by the shorter turn', () => {
  const m = between({ u: [1, 0, 0], h: 0, yaw: 3, doing: 'walk' }, { u: [0, 1, 0], h: 2, yaw: -3, doing: 'drive' }, 0.5); assert.ok(Math.abs(m.u[0] - Math.SQRT1_2) < 1e-9); assert.equal(m.h, 1); assert.ok(turn(m.yaw, Math.PI) < 1e-9); assert.equal(m.doing, 'drive');
});

async function two(t) {
  const service = createService({ door: null, origins: [ORIGIN], tickMs: 20 }), port = await service.listen(0, '127.0.0.1'), all = [];
  t.after(async () => { for (const l of all) l.on = false; await service.close(); }); class Socket extends WebSocket { constructor(url) { super(url, { origin: ORIGIN }); } }
  return { service, port, page: () => { const l = createLive({ url: `ws://127.0.0.1:${port}/live`, Socket }); all.push(l); return l; } };
}
const AT = { u: [0, 0, 1], h: 0, yaw: 0, doing: 'walk' };

test('two pages see each other through the real service: places, ships, gestures, leaving', async (t) => {
  const { page } = await two(t), a = page(), b = page(); a.join('Sun/Mars', 3.39e6); b.join('Sun/Mars', 3.39e6); a.move(AT); assert.equal(a.players.size, 0); assert.equal(a.me, null);
  a.on = true; await until(() => a.me); a.move({ ...AT, ship: [0, 1, 0] }); b.on = true; await until(() => b.players.size === 1 && a.players.size === 1); assert.equal(a.at([...a.players.values()][0]), null); b.move(AT);
  const p = [...b.players.values()][0]; await until(() => p.track.length); assert.equal(p.name, a.me.name); assert.deepEqual(p.ship, [0, 1, 0]); assert.deepEqual(b.at(p).u, [0, 0, 1]);
  await new Promise((r) => setTimeout(r, 120)); a.move({ ...AT, h: 2 }); await until(() => p.track.at(-1).h === 2); await until(() => b.at(p).h === 2); assert.equal(p.ship, null);
  assert.equal(a.emote('wave'), true); assert.equal(a.emote('wave'), false, 'not twice at once'); await until(() => p.emote?.what === 'wave');
  a.ask(); await until(() => a.who); assert.deepEqual(a.who, { online: 2, rooms: { 'Sun/Mars': 2 } });
  a.join('Sun/Moon', 3.39e6); await until(() => b.players.size === 0); assert.equal(a.players.size, 0); a.join('Sun/Mars', 3.39e6); await until(() => b.players.size === 1); a.on = false; await until(() => b.players.size === 0); assert.equal(a.me, null);
});

test('turned away from a full world: gone from the old one, silent, and let in once there is room', async (t) => {
  const { page, service } = await two(t), a = page(), b = page(), stay = []; for (let i = 0; i < ROOM_MAX; i++) { const p = service.rooms.enter(() => {}); service.rooms.hear(p, { t: 'join', room: 'Sun/Mars', R: 3.39e6 }); stay.push(p); }
  let full = 0; a.listen('full', () => full++); for (const l of [a, b]) { l.join('Sun/Moon', 3.39e6); l.on = true; } await until(() => a.players.size === 1 && b.players.size === 1); a.move(AT); b.move(AT); await until(() => [...b.players.values()][0].track.length);
  a.join('Sun/Mars', 3.39e6); await until(() => full); assert.equal(b.players.size, 0, 'gone from the Moon'); a.move({ ...AT, h: 5 }); assert.equal(a.emote('wave'), false); a.ask(); await until(() => a.who); await new Promise((r) => setTimeout(r, 60)); assert.equal(full, 1, 'told once'); assert.equal(a.players.size, 0);
  service.rooms.exit(stay[0]); a.ask(); await until(() => a.players.size === ROOM_MAX - 1); assert.equal(a.emote('wave'), true);
});

test('no connection before a yes; afterwards it is remembered, tried again when lost, and forgotten on switching off', () => {
  const made = [], waits = [], box = new Map(); let clock = 0; class Socket { constructor() { this.readyState = 1; this.sent = []; made.push(this); } send(m) { this.sent.push(JSON.parse(m)); } close() { this.closed = true; } }
  const store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) }, make = (storage) => createLive({ url: 'x', Socket, now: () => clock, later: (f, ms) => waits.push({ f, ms }), storage });
  const l = make(() => store); l.join('Sun/Mars', 3.39e6); l.move(AT); assert.equal(made.length, 0); l.on = true; assert.equal(made.length, 1); assert.equal(box.size, 1);
  const hear = (s, m) => s.onmessage({ data: JSON.stringify(m) }); hear(made[0], { t: 'hi', v:LIVE_PROTOCOL, world:LIVE_WORLD, id: 1, name: 'Dusty Otter' }); assert.deepEqual(made[0].sent, [{ t: 'join', room: 'Sun/Mars', R: 3.39e6 }]);
  for (const m of [{ t: 'constructor' }, { t: 'at', players: [{ id: 9, ...AT }] }, null, 7, { t: 'emote', id: 9, what: 'wave' }]) hear(made[0], m); made[0].onmessage({ data: '{' }); assert.equal(l.players.size, 0);
  hear(made[0], { t: 'here', room: 'Sun/Mars', players: [{ id: 2, name: 'B', ...AT }] }); const p = l.players.get(2); clock = 5000; hear(made[0], { t: 'at', players: [{ id: 2, ...AT, h: 4 }] }); assert.ok(l.at(p).h < 1, 'whoever stood still sets out now, and was not under way all the time'); clock = 5100; assert.ok(l.at(p).h > 1 && l.at(p).h < 4); clock = 5300; assert.equal(l.at(p).h, 4);
  clock = 6000; l.move(AT); clock = 6010; l.move({ ...AT, h: 1 }); assert.equal(made[0].sent.length, 2, 'ten times a second at most'); clock = 6200; l.move({ ...AT, h: 1 }); clock = 6400; l.move({ ...AT, h: 1 }); assert.equal(made[0].sent.length, 3, 'only what has changed');
  made[0].onclose(); assert.equal(l.players.size, 0); assert.equal(waits[0].ms, 2000); waits[0].f(); made[1].onclose(); assert.equal(waits[1].ms, 4000); waits[1].f(); hear(made[2], { t: 'hi', v:LIVE_PROTOCOL, world:LIVE_WORLD, id: 3, name: 'C' }); assert.equal(made[2].sent[0].room, 'Sun/Mars'); assert.ok(made[2].sent[0].pose);
  assert.equal(make(() => store).on, true); l.on = false; assert.ok(made[2].closed); assert.equal(box.size, 0); made[2].onclose(); assert.equal(waits.length, 2); assert.doesNotThrow(() => { make(() => { throw new Error('blocked'); }).on = true; });
});

test('a place told before the service has let us in is passed on once it has', () => {
  const sent = [], l = createLive({ url: 'x', now: () => 0, Socket: class { constructor() { this.readyState = 1; l0 = this; } send(m) { sent.push(JSON.parse(m)); } close() {} } }); const hear = (m) => l0.onmessage({ data: JSON.stringify(m) });
  l.join('Sun/Mars', 3.39e6); l.on = true; hear({ t: 'hi', v:LIVE_PROTOCOL, world:LIVE_WORLD, id: 1, name: 'A' }); l.move(AT); assert.deepEqual(sent.map((m) => m.t), ['join']); hear({ t: 'here', room: 'Sun/Mars', players: [] }); assert.deepEqual(sent.at(-1), { t: 'at', ...AT }); l.on = false;
}); let l0;

test('asking first, own universes, full worlds and invitations', async () => {
  let answer = false, at = { host: 'Sun', name: 'Mars', u: [0, 0, 1] }; const said = [], asked = [], ls = new Map(), log = [], players = new Map(), copied = [];
  const live = { players, on: false, me: { name: 'A' }, room: null, who: null, listen: (k, f) => ls.set(k, f), join(r) { if (r !== this.room) log.push(r); this.room = r; }, leave() { if (this.room) log.push(null); this.room = null; }, emote: () => true, ask() {} };
  const v = createVisitors({ toast: (s) => said.push(s), emit() {}, here: () => at, ask: (q) => { asked.push(q); return answer; }, base: () => 'https://x.test/', copy: async (s) => copied.push(s), live, every() {} });
  assert.equal(v.turn(true), false); assert.equal(live.on, false); assert.match(asked[0], /server/); assert.equal(v.emote('wave'), false); answer = true; assert.equal(v.turn(true), true); assert.deepEqual(log, ['Sun/Mars']);
  at = { why: 'own universe' }; v.look(); v.look(); assert.deepEqual(log, ['Sun/Mars', null]); assert.equal(said.filter((s) => s === 'own universe').length, 1); assert.equal(v.invite(), null); at = null; v.look(); at = { host: 'a/b', name: 'x', u: [0, 0, 1] }; v.look(); assert.equal(log.length, 2);
  at = { host: 'Sun', name: 'Mars', u: [0, 0, 1] }; v.look(); assert.equal(await v.share(), copied[0]); assert.match(copied[0], /meet=Sun%2FMars&at=0,0,1$/); assert.equal(v.list().room, 'Sun/Mars'); ls.get('full')({ room: 'Sun/Mars', R: 3.39e6 }); assert.equal(v.list().room, null);
  assert.equal(v.key('Digit1'), true); assert.equal(v.key('Digit0'), false); assert.equal(v.key('KeyW'), false); assert.equal(v.emote('constructor'), false); assert.equal(v.turn(false), false); assert.equal(asked.length, 2);
});

const KNOW = { star: (n) => ['Sun', 'Toliman'].includes(n), body: (s, n) => (s === 'Sun' ? ['Sun', 'Mars'] : ['Toliman', 'Toliman d']).includes(n), thing: (n) => n === 'Mars' };
test('where somebody is, in words, and the way there; names nobody here knows are never repeated', () => {
  const u = [0, 0, 1], say = (p) => describe(p, KNOW), way = (p) => wayTo(p, KNOW);
  assert.equal(say({ mode: 'ground', star: 'Sun', near: 'Mars', u }), 'on Mars'); assert.equal(say({ mode: 'ground', star: 'Toliman', near: 'Toliman d', u }), 'on Toliman d, Toliman'); assert.equal(say({ mode: 'ship', star: 'Sun', near: 'Sun' }), 'flying near the Sun'); assert.match(say({ mode: 'ship', pc: [1, 0, 0] }), /3\.3 light-years/);
  for (const mode of ['ground', 'ship', 'look', 'x']) for (const p of [{ star: 'Buy now', near: 'Buy now' }, { star: 'Sun', near: 'Buy now' }]) assert.doesNotMatch(say({ mode, u, ...p }), /Buy/);
  assert.deepEqual(way({ mode: 'ground', star: 'Sun', near: 'Mars', u }), { land: { host: 'Sun', name: 'Mars', u } }); assert.deepEqual(way({ mode: 'ship', star: 'Sun', near: 'Mars' }), { fly: 'Mars' }); assert.deepEqual(way({ mode: 'ship', star: 'Toliman', near: 'x' }), { fly: 'Toliman' }); assert.deepEqual(way({ mode: 'look', near: 'Mars' }), { look: 'Mars' });
  for (const p of [{ mode: 'away' }, { mode: 'ship', pc: [1, 0, 0] }, { mode: 'ground', star: 'Sun', near: 'Buy now', u }, { mode: 'ground', star: 'Sun', near: 'Mars', u: [0, 0, 2] }, { mode: 'look', near: 'Buy now' }]) assert.equal(way(p), null);
  const all = [{ id: 1, mode: 'ground', star: 'Sun', near: 'Mars' }, { id: 2, mode: 'ground', star: 'Sun', near: 'Mars' }, { id: 3, mode: 'ship', star: 'Sun', near: 'Mars' }, { id: 4, mode: 'ship', star: 'Toliman' }, { id: 5, mode: 'ground', star: 'Toliman', near: 'Toliman d' }, { id: 6, mode: 'ship', pc: [1, 0, 0] }, { id: 7, mode: 'away' }];
  assert.deepEqual([...groups(all, 'Sun').values()].map((g) => g.map((p) => p.id)), [[1, 2], [3], [4, 5], [6]]); assert.deepEqual([...groups(all, null).values()].map((g) => g.map((p) => p.id)), [[1, 2, 3], [4, 5], [6]]);
});

test('the service passes on only places that make sense', () => {
  assert.deepEqual(whereabouts({ mode: 'ship', star: 'Sun', near: 'Mars', rel: [1, 2, 3], x: 1 }), { mode: 'ship', star: 'Sun', near: 'Mars', rel: [1, 2, 3] });
  for (const m of [null, {}, { mode: 'x' }, { mode: 'ship', star: '<b>' }, { mode: 'ship', star: 'a'.repeat(41) }, { mode: 'ship', star: 7 }, { mode: 'ship', rel: [1, 2] }, { mode: 'ship', pc: [1, 2, 1e9] }, { mode: 'ground', u: [0, 0, 0] }]) assert.equal(whereabouts(m), null);
});

test('everybody hears where the others are, also on other worlds, and that they have left; who says nothing hears nothing', async (t) => {
  const { page } = await two(t), a = page(), b = page(), c = page(); for (const l of [a, b, c]) l.on = true; await until(() => a.me && b.me && c.me);
  a.where({ mode: 'ground', star: 'Sun', near: 'Mars', u: [0, 0, 1] }); b.where({ mode: 'ship', star: 'Sun', near: 'Moon', rel: [0, 0, 1] });
  await until(() => a.everyone.size === 1 && b.everyone.size === 1); const p = [...a.everyone.values()][0], q = [...b.everyone.values()][0]; assert.equal(p.name, b.me.name); assert.equal(p.near, 'Moon'); assert.equal(q.near, 'Mars'); assert.equal(c.everyone.size, 0);
  b.on = false; await until(() => a.everyone.size === 0); assert.equal(b.everyone.size, 0);
});

test('a ship glides from the last place heard of to the next, and a place is sent once a second at most', () => {
  let clock = 0, sock; const sent = [], l = createLive({ url: 'x', now: () => clock, Socket: class { constructor() { this.readyState = 1; sock = this; } send(m) { sent.push(JSON.parse(m)); } close() {} } }), hear = (m) => sock.onmessage({ data: JSON.stringify(m) }), S = { id: 2, name: 'B', mode: 'ship', star: 'Sun', near: 'Mars' };
  l.where({ mode: 'away' }); l.on = true; hear({ t: 'hi', v:LIVE_PROTOCOL, world:LIVE_WORLD, id: 1, name: 'A' }); hear({ t: 'sky', all: true, at: [{ ...S, rel: [0, 0, 0] }] }); assert.deepEqual(l.relOf(l.everyone.get(2)), [0, 0, 0]);
  clock = 5000; hear({ t: 'sky', at: [{ ...S, rel: [2, 0, 0] }] }); clock = 5650; assert.ok(Math.abs(l.relOf(l.everyone.get(2))[0] - 1) < 1e-9); clock = 9000; assert.equal(l.relOf(l.everyone.get(2))[0], 2); hear({ t: 'sky', at: [{ ...S, near: 'Moon', rel: [9, 0, 0] }] }); assert.equal(l.relOf(l.everyone.get(2))[0], 9, 'measured from another body: no gliding');
  l.where({ mode: 'away' }); clock += 100; l.where({ mode: 'look' }); assert.equal(sent.length, 1); clock += 1000; l.where({ mode: 'look' }); clock += 2000; l.where({ mode: 'look' }); assert.equal(sent.length, 2); hear({ t: 'sky', at: [], gone: [2] }); assert.equal(l.everyone.size, 0); l.on = false;
});

test('the key comes from the link, is remembered, and goes on with an invitation', () => {
  const box = new Map(), store = () => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }), q = (s) => new URLSearchParams(s), shut = () => { throw new Error('blocked'); };
  assert.equal(liveKey(q(''), store), null); assert.equal(liveKey(q('live'), store), null); assert.equal(liveKey(q('live=<b>nonsense'), store), null); assert.equal(liveKey(q('live=first-key-1'), store), 'first-key-1'); assert.equal(liveKey(q('focus=Mars'), store), 'first-key-1');
  assert.equal(liveKey(q('live=second-key'), store), 'second-key'); assert.equal(liveKey(q('live'), store), 'second-key'); assert.equal(liveKey(q('live=second-key'), shut), 'second-key'); assert.equal(liveKey(q(''), shut), null);
  assert.equal(new URL(invitation('https://x.test/', 'Sun/Mars', [0, 0, 1], 'second-key')).searchParams.get('live'), 'second-key');
  let said; const l = createLive({ url: 'x', key: 'second-key', Socket: class { constructor(url, protocol) { said = [url, protocol]; } close() {} } }); l.on = true; l.on = false; assert.deepEqual(said, [`x?v=${LIVE_PROTOCOL}&world=${LIVE_WORLD}`, 'key.second-key']);
});

test('real pages can discover a distant walker and request one location without caching precision', async t => {
  const {page}=await two(t), a=page(), b=page();
  a.on=b.on=true;await until(()=>a.me&&b.me);
  a.where({mode:'ground',star:'Sun',near:'Mars',u:[0,0,1]});
  b.where({mode:'ground',star:'Toliman',near:'Toliman d',u:[1,0,0]});
  await until(()=>a.everyone.has(b.me.id)&&b.everyone.has(a.me.id));
  const other=a.everyone.get(b.me.id);
  assert.equal(other.u,undefined);
  assert.deepEqual(await a.locate(b.me.id),{mode:'ground',star:'Toliman',near:'Toliman d',u:[1,0,0]});
  assert.equal(a.everyone.get(b.me.id).u,undefined);
  assert.equal(await a.locate(b.me.id),null,'rapid repeated locate denied');
});

test('the existing Go there action resolves a coarse location only on demand', async () => {
  const p={id:7,mode:'ground',star:'Sun',near:'Mars'};
  let calls=0;
  const live={locate:async id=>{assert.equal(id,7);calls++;return {...p,u:[0,1,0]};}};
  assert.ok(canLocate(p,KNOW));
  assert.deepEqual(await resolveWay(p,KNOW,live),{land:{host:'Sun',name:'Mars',u:[0,1,0]}});
  assert.equal(calls,1);
  assert.equal(await resolveWay({id:9,mode:'away'},KNOW,live),null);assert.equal(calls,1);
  assert.equal(await resolveWay(p,KNOW,{locate:async()=>null}),null);
});

test('a stale server hello cannot enable the new client protocol', () => {
  let socket;const sent=[];
  const l=createLive({url:'x',Socket:class{constructor(){socket=this;this.readyState=1;}send(m){sent.push(m);}close(){this.closed=true;}}});
  l.on=true;socket.onmessage({data:JSON.stringify({t:'hi',id:1,name:'A',v:0,world:1})});
  assert.ok(socket.closed);assert.equal(l.me,null);assert.deepEqual(sent,[]);l.on=false;
});

test('ships in flight: how they are turned and whether they burn is passed on within a system, and nonsense is not', async (t) => {
  const S = { mode: 'ship', star: 'Sun', near: 'Mars', rel: [1e-5, 0, 0] }; assert.deepEqual(whereabouts({ ...S, q: [0, 0, 0, 1], burn: true }), { ...S, q: [0, 0, 0, 1], burn: true });
  for (const q of [[0, 0, 0], [0, 0, 0, 2], [0, 0, 0, 'x'], 'up', null]) assert.equal(whereabouts({ ...S, q }), null); assert.equal(whereabouts({ ...S, burn: 'very' }), null);
  const { page } = await two(t), a = page(), b = page(), c = page(); for (const l of [a, b, c]) l.on = true; await until(() => a.me && b.me && c.me);
  a.where({ ...S, q: [0, 0, 0, 1], burn: true }); b.where({ ...S, rel: [2e-5, 0, 0] }); c.where({ mode: 'look', near: 'Mars' }); const seen = (l) => [...l.everyone.values()].find((p) => p.name === a.me.name);
  await until(() => seen(b)?.q && seen(c)); assert.equal(seen(b).burn, true); assert.deepEqual(b.turnOf(seen(b)), [0, 0, 0, 1]); assert.equal(seen(c).q, undefined, 'not to someone who only looks'); assert.equal(c.turnOf(seen(c)), null);
});

test('between two reports a ship turns the shorter way round', () => {
  let clock = 0, sock; const l = createLive({ url: 'x', now: () => clock, Socket: class { constructor() { this.readyState = 1; sock = this; } send() {} close() {} } }), S = { id: 2, name: 'B', mode: 'ship', star: 'Sun', near: 'Mars', rel: [0, 0, 0] }, hear = (at) => sock.onmessage({ data: JSON.stringify({ t: 'sky', at: [{ ...S, ...at }] }) });
  l.on = true; hear({ q: [0, 0, 0, 1] }); clock = 5000; hear({ q: [0, -Math.SQRT1_2, 0, -Math.SQRT1_2] }); clock = 5650; const q = l.turnOf(l.everyone.get(2)); assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-9); assert.ok(Math.abs(Math.abs(q[1]) - Math.sin(Math.PI / 8)) < 1e-6); l.on = false;
});

test('a planet hides a ship behind it, not one in front of it', () => {
  const c = new Vector3(0, 0, -10); assert.equal(hidden(new Vector3(0, 0, -20), c, 3), true); assert.equal(hidden(new Vector3(0, 0, -5), c, 3), false); assert.equal(hidden(new Vector3(0, 8, -20), c, 3), false); assert.equal(hidden(new Vector3(0, 0, 20), c, 3), false);
});

test('the autopilot comes up to another ship and stops short of it, and one flies carefully next to it', () => {
  const was = globalThis.addEventListener; globalThis.addEventListener = () => {};
  try {
    const M = 1 / 1.495978707e11, sim = { n: 2, pos: new Float64Array([0, 0, 0, 1, 0, 0]), alive: [1, 1], mass: [1, 3e-6], parent: [-1, 0], defs: [{}, {}], radius: [0.00465, 4.26e-5] };
    const pilot = createPilot({ sim, bodies: [{ radiusAU: 0.00465 }, { radiusAU: 4.26e-5 }], camera: { fov: 45 }, dom: { addEventListener() {} }, landable: () => true }), ship = [1, 1e-4 + 5e5 * M, 0], far = () => { const p = pilot.position([0, 0, 0]); return Math.hypot(...p.map((v, k) => v - ship[k])) / M; };
    pilot.enter([1, 1e-4, 0], new Quaternion()); pilot.aimFar((out) => { ship.forEach((v, k) => { out[k] = v; }); return out; }, 60 * M); pilot.state.throttle = 1; let least = Infinity; for (let i = 0; i < 1500; i++) { pilot.update(1 / 60); least = Math.min(least, far()); }
    assert.ok(far() < 70, `${far()} m`); assert.ok(least > 55, `${least} m`);
    pilot.aimFar(null); pilot.others = () => [ship]; pilot.update(1 / 60); assert.ok(pilot.state.vmax < 200 * M); pilot.others = () => []; pilot.update(1 / 60); assert.ok(pilot.state.vmax > 1e5 * M);
  } finally { globalThis.addEventListener = was; }
});

test('two pages far apart on one world: the name stays, the place goes, and comes back without a long glide', async (t) => {
  const { page } = await two(t), a = page(), b = page(), east = (m) => ({ ...AT, u: unit([m / 3.39e6, 0, 1]), ship: [0, 1, 0] }), step = () => new Promise((r) => setTimeout(r, 120));
  for (const [l, p] of [[a, east(0)], [b, east(100)]]) { l.join('Sun/Mars', 3.39e6); l.on = true; await until(() => l.me); l.move(p); }
  await until(() => [...a.players.values()][0]?.track.length && [...b.players.values()][0]?.track.length); const p = [...a.players.values()][0]; assert.equal(b.emote('wave'), true); await until(() => p.emote);
  await step(); b.move(east(20000)); await until(() => !p.track.length); assert.equal(a.at(p), null); assert.equal(p.ship, null); assert.equal(p.emote, null); assert.equal(a.players.size, 1); assert.equal(p.name, b.me.name); assert.equal(a.emote('wave'), true);
  await step(); b.move(east(200)); await until(() => p.track.length); assert.equal(p.track.length, 1); assert.ok(Math.abs(a.at(p).u[0] * 3.39e6 - 200) < 0.1);
  // the line breaks: afterwards both hear of each other again without anybody moving
  a.on = false; a.on = true; await until(() => [...a.players.values()][0]?.track.length); assert.equal(b.players.size, 1); await until(() => [...b.players.values()][0].track.length);
});

const OWN = { g: 2, mass: { Jupiter: 3 }, gone: ['Venus', 'Moon'], mars: 500 };
test('an invitation carries the date and a universe of one’s own, and nonsense in it leads nowhere', () => {
  const id = newId(), u = [0, 0, 1], open = (o) => readInvitation(new URL(invitation('https://x.test/', 'Sun/Mars', u, null, o)).searchParams); assert.match(id, /^[a-z0-9]{20}$/); assert.notEqual(newId(), id);
  assert.deepEqual(open({ days: 9863.25, fork: { id, recipe: OWN } }), { host: 'Sun', name: 'Mars', u, days: 9863.25, fork: { id, recipe: OWN } }); assert.equal(open({}).days, null); assert.equal(open({}).fork, null);
  assert.equal(open({ fork: { id, recipe: { ...OWN, g: -0.5 } } }).fork.recipe.g, -0.5, 'gravity that pushes, as the control allows');
  const q = (s) => readInvitation(new URLSearchParams(`meet=Sun/Mars&at=0,0,1&${s}`)); for (const bad of ['days=', 'days=x', 'days=1e9', 'fork=abc', `fork=${id}`, `fork=${id}&g=-2`, `fork=${id}&g=x`, `fork=${id}&mass=Jupiter`, `fork=${id}&mass=Jupiter:0`, `fork=${id}&gone=<b>`, `fork=${id}&mars=5000`, `fork=${id}&gone=${Array(70).fill('x').join(',')}`]) assert.equal(q(bad), null, bad);
  assert.equal(tell(OWN), 'without Venus and Moon, with 2 times the gravity, with Jupiter at 3 times its mass, with a Mars made habitable for 500 years'); assert.ok(isPlain(PLAIN));
});

test('who is in a universe of their own meets only those who were invited there, and nobody else hears of it', async (t) => {
  const { page } = await two(t), a = page(), b = page(), c = page(), id = newId(), times = []; for (const l of [a, b, c]) { l.on = true; l.listen('time', (m) => times.push([l, m.player.name, m.days])); } await until(() => a.me && b.me && c.me);
  a.join('Sun/Mars', 3.39e6, id); b.join('Sun/Mars', 3.39e6, id); c.join('Sun/Mars', 3.39e6); for (const l of [a, b, c]) l.move(AT); await until(() => a.players.size === 1 && b.players.size === 1); await until(() => [...b.players.values()][0].track.length && [...a.players.values()][0].track.length);
  assert.equal(c.players.size, 0); c.ask(); await until(() => c.who); assert.deepEqual(c.who.rooms, { 'Sun/Mars': 1 }, 'no trace of the other one');
  assert.equal(a.offerTime(1234.5), true); await until(() => times.length); assert.deepEqual(times, [[b, a.me.name, 1234.5]]);
  b.join('Sun/Mars', 3.39e6); await until(() => a.players.size === 0 && c.players.size === 1, 'back among everybody'); assert.equal(b.fork, null);
});

test('a date is only sent when offered, only taken with a yes, and of two offers at once one counts', async () => {
  const make = (id) => {
    const ls = new Map(), other = { id: 3 - id, name: 'Other', track: [1] }, page = { cards: [], sent: [], set: [], at: { host: 'Sun', name: 'Mars', u: [0, 0, 1], days: 100 * id }, said: [] };
    page.live = { players: new Map([[other.id, other]]), on: true, me: { id, name: 'Me' }, room: null, fork: null, listen: (k, f) => ls.set(k, [...(ls.get(k) ?? []), f]), join(r, R, own) { this.room = r; this.fork = own; }, leave() { this.room = this.fork = null; }, emote: () => true, ask() {}, offerTime: (d) => { page.sent.push(d); return true; } };
    page.v = createVisitors({ toast: (s) => page.said.push(s), emit() {}, here: () => page.at, base: () => 'https://x.test/', live: page.live, every() {}, offer: (c) => page.cards.push(c), setDays: async (d) => { page.set.push(d); page.at.days = d; return true; } });
    page.hear = (days) => ls.get('time').forEach((f) => f({ player: other, days })); return page;
  };
  const a = make(1), b = make(2); a.v.look(); b.v.look(); a.v.look(); assert.equal(a.cards.length, 1, 'asked once'); assert.match(a.cards[0].yes, /Offer/); assert.equal(a.sent.length, 0);
  a.cards[0].act(); b.cards[0].act(); assert.deepEqual([a.sent, b.sent], [[100], [200]]); a.hear(200); b.hear(100);
  assert.equal(a.cards.at(-1), null, 'the one with the lower number keeps their time'); assert.match(b.cards.at(-1).yes, /Use/); assert.equal(b.set.length, 0); assert.equal(await b.v.takeTime(), true); assert.deepEqual(b.set, [100]); assert.equal(await b.v.takeTime(), false);
  b.hear(100); assert.match(b.said.at(-1), /same time/); b.hear(NaN); b.hear(1e12); assert.equal(b.cards.at(-1), null);
});

test('one’s own universe: alone until somebody is invited, left behind when it changes again', () => {
  let at = { host: 'Sun', name: 'Mars', u: [0, 0, 1], days: 5, changes: OWN }; const said = [], live = { players: new Map(), on: true, me: { id: 1 }, room: null, fork: null, listen() {}, join(r, R, own) { this.room = r; this.fork = own; }, leave() { this.room = this.fork = null; }, emote: () => true, ask() {} };
  const v = createVisitors({ toast: (s) => said.push(s), emit() {}, here: () => at && { ...at }, base: () => 'https://x.test/', live, every() {} });
  v.look(); assert.equal(live.room, null); assert.match(said[0], /your own making/); const to = readInvitation(new URL(v.invite()).searchParams); assert.deepEqual(to.fork.recipe, OWN); v.look(); assert.equal(live.fork, to.fork.id); assert.equal(live.room, 'Sun/Mars');
  assert.equal(readInvitation(new URL(v.invite()).searchParams).fork.id, to.fork.id, 'the same for everybody one invites'); at = null; v.look(); at = { host: 'Sun', name: 'Mars', u: [0, 0, 1], changes: OWN }; v.look(); assert.equal(live.fork, to.fork.id, 'a flight does not lead out of it');
  at = { ...at, changes: { ...OWN, g: 3 } }; v.look(); assert.equal(live.room, null); assert.match(said.at(-2) + said.at(-1), /new universe/); v.enter(to.fork.id); v.look(); assert.equal(live.fork, to.fork.id);
  at = { host: 'Sun', name: 'Mars', u: [0, 0, 1] }; v.look(); assert.equal(live.fork, null); assert.equal(live.room, 'Sun/Mars'); assert.match(said.at(-1), /everybody shares/);
});
