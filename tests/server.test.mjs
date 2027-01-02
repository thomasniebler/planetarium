import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createHash } from 'node:crypto';
import { WebSocket } from 'ws';
import { liveQuery } from '../server/protocol.js';
import { createLive } from '../server/index.js';
import { createRooms, NEAR, pose, roomName, rollName, ROOM_MAX } from '../server/rooms.js';

const ORIGIN = 'https://planetarium.test', AT = { u: [0, 0, 1], h: 12, yaw: 1, doing: 'walk' }, R = 3.39e6;
async function house(t, options = {}) {
  const live = createLive({ door: null, origins: [ORIGIN], tickMs: 20, ...options }), port = await live.listen(0, '127.0.0.1'), open = [];
  t.after(async () => { for (const c of open) c.ws.terminate(); await live.close(); });
  // a visitor; next(t): the next message of that kind that has not been looked at yet
  const visit = (headers = {}, origin = ORIGIN, path = '/live') => new Promise((resolve, reject) => {
    const ws = new WebSocket(liveQuery(`ws://127.0.0.1:${port}${path}`), { origin, headers }), inbox = [], waiting = [];
    const c = { ws, inbox, say: (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)), closed: new Promise((r) => ws.on('close', (code) => r(code))),
      next: (kind) => { const i = inbox.findIndex((m) => m.t === kind); if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]); return new Promise((r, no) => { const late = setTimeout(() => no(new Error(`no ${kind}`)), 2000); waiting.push({ kind, r: (m) => { clearTimeout(late); r(m); } }); }); } };
    ws.on('message', (d) => { const m = JSON.parse(d), i = waiting.findIndex((w) => w.kind === m.t); if (i >= 0) waiting.splice(i, 1)[0].r(m); else inbox.push(m); });
    ws.on('unexpected-response', (_, res) => { res.resume(); reject(new Error(String(res.statusCode))); }); ws.on('error', reject); ws.on('open', () => { open.push(c); resolve(c); });
  });
  return { live, port, visit };
}

test('poses, room names and rolled names', () => {
  assert.deepEqual(pose({ ...AT, extra: 'no' }), AT);
  assert.deepEqual(pose({ ...AT, ship: [0, 1, 0] }), { ...AT, ship: [0, 1, 0] }); for (const ship of [null, 7, [0, 1], [0, 3, 0], ['a', 0, 1]]) assert.equal(pose({ ...AT, ship }), null);
  for (const bad of [null, {}, { ...AT, u: [0, 0, 2] }, { ...AT, u: [0, 0] }, { ...AT, u: ['0', 0, 1] }, { ...AT, h: null }, { ...AT, h: 1e9 }, { ...AT, yaw: '1' }, { ...AT, doing: 'constructor' }]) assert.equal(pose(bad), null);
  for (const good of ['Sun/Mars', 'GJ 1061/GJ 1061 d', "Barnard's Star/b", 'α Centauri B/Toliman d', 'HIP 12345+1/x']) assert.equal(roomName(good), good);
  for (const bad of ['Mars', '<b>/x', 'a/b/c', '/', 'x'.repeat(90) + '/y', 7, null, 'a\n/b']) assert.equal(roomName(bad), null);
  const taken = new Set(); for (let i = 0; i < 400; i++) taken.add(rollName(taken)); assert.equal(taken.size, 400);
});

test('two on Mars see each other come, move, wave and go; someone on the Moon hears nothing of it', async (t) => {
  const { visit, live } = await house(t), [a, b, m] = [await visit(), await visit(), await visit()], ha = await a.next('hi'), hb = await b.next('hi'); assert.notEqual(ha.name, hb.name);
  a.say({ t: 'join', room: 'Sun/Mars', R, pose: AT }); assert.deepEqual(await a.next('here'), { t: 'here', room: 'Sun/Mars', players: [] }); m.say({ t: 'join', room: 'Sun/Moon', R }); await m.next('here');
  b.say({ t: 'join', room: 'Sun/Mars', R }); assert.deepEqual((await b.next('here')).players, [{ id: ha.id, name: ha.name }]); assert.deepEqual(await a.next('came'), { t: 'came', id: hb.id, name: hb.name });
  b.say({ t: 'at', ...AT, h: 3 }); assert.deepEqual(await b.next('at'), { t: 'at', players: [{ id: ha.id, ...AT }] }); assert.deepEqual(await a.next('at'), { t: 'at', players: [{ id: hb.id, ...AT, h: 3 }] });
  b.say({ t: 'emote', what: 'wave' }); assert.deepEqual(await a.next('emote'), { t: 'emote', id: hb.id, what: 'wave' });
  m.say({ t: 'who' }); assert.deepEqual(await m.next('who'), { t: 'who', online: 3, rooms: { 'Sun/Mars': 2, 'Sun/Moon': 1 } });
  b.ws.close(); assert.equal((await a.next('left')).id, hb.id); a.say({ t: 'leave' }); a.say({ t: 'at', ...AT }); a.say({ t: 'who' }); assert.deepEqual((await a.next('who')).rooms, { 'Sun/Moon': 1 });
  assert.deepEqual(m.inbox.filter((x) => x.t !== 'hi'), []); assert.equal(live.rooms.size, 2);
});

test('one message per room and beat, however often someone moves', async (t) => {
  const { visit } = await house(t, { tickMs: 150 }), a = await visit(), b = await visit(); for (const c of [a, b]) { c.say({ t: 'join', room: 'Sun/Mars', R, pose: AT }); await c.next('here'); }
  await a.next('at'); await b.next('at');
  for (let i = 1; i <= 10; i++) b.say({ t: 'at', ...AT, h: i }); await new Promise((r) => setTimeout(r, 400)); const got = a.inbox.filter((m) => m.t === 'at'); assert.ok(got.length >= 1 && got.length <= 2); assert.equal(got.at(-1).players[0].h, 10);
  assert.equal(b.inbox.filter((m) => m.t === 'at').length, 0);
});

test('nonsense, floods and long messages end the connection, and the others stay', async (t) => {
  const { visit, live } = await house(t), good = await visit(); good.say({ t: 'join', room: 'Sun/Mars', R }); await good.next('here');
  for (const bad of ['{', 'null', '7', '[]', '{"t":"say","text":"hi"}', '{"t":"emote","what":"<b>"}', '{"t":"join","room":"<script>/x","R":3e6}', '{"t":"join","room":"Sun/Mars"}', '{"t":"join","room":"Sun/Mars","R":1}', '{"t":"at","u":[1,1,1]}', '{"t":"__proto__"}']) { const c = await visit(); c.say(bad); assert.equal(await c.closed, 1008, bad); }
  const bin = await visit(); bin.ws.send(Buffer.from([1, 2, 3])); assert.equal(await bin.closed, 1008);
  const long = await visit(); long.say(JSON.stringify({ t: 'who', x: 'x'.repeat(600) })); assert.equal(await long.closed, 1009);
  const flood = await visit(); for (let i = 0; i < 200; i++) flood.say({ t: 'at', ...AT }); assert.equal(await flood.closed, 1008);
  good.say({ t: 'who' }); assert.equal((await good.next('who')).online, 1); assert.equal(live.rooms.size, 1);
});

test('only our own page gets in, and only so many of them', async (t) => {
  const { visit, port } = await house(t, { most: 3, mostPerAddress: 2 });
  await assert.rejects(visit({}, 'https://elsewhere.test'), /403/); await assert.rejects(visit({}, ORIGIN, '/other'), /404/);
  const from = (x) => ({ 'x-forwarded-for': `6.6.6.6, ${x}` }), a = await visit(from('1.1.1.1')); await visit(from('1.1.1.1')); await assert.rejects(visit(from('1.1.1.1')), /503/);
  await visit(from('2.2.2.2')); await assert.rejects(visit(from('3.3.3.3')), /503/);
  a.ws.close(); await a.closed; await new Promise((r) => setTimeout(r, 50)); await visit(from('1.1.1.1'));
  const inner = await house(t, { mostPerAddress: 1 }); for (let i = 0; i < 3; i++) await inner.visit(from('10.0.0.7'));      // a proxy behind the proxy is not one visitor
  const get = (path) => new Promise((r) => request({ port, path, host: '127.0.0.1' }, (res) => { let s = ''; res.on('data', (d) => s += d); res.on('end', () => r([res.statusCode, s])); }).end());
  assert.deepEqual(await get('/live/health'), [200, '{"ok":true,"online":3,"rooms":0,"remarks":false,"addresses":false}']); assert.equal((await get('/'))[0], 404);
});

test('a dead connection is noticed and leaves its room', async (t) => {
  const { visit } = await house(t, { pingMs: 80 }), a = await visit(), b = await visit(); for (const c of [a, b]) { c.say({ t: 'join', room: 'Sun/Mars', R }); await c.next('here'); }
  b.ws._socket.pause(); assert.ok((await a.next('left')).id);      // (it no longer answers pings)
});

test('a room has room for so many', () => {
  const rooms = createRooms(), got = []; for (let i = 0; i <= ROOM_MAX; i++) { const p = rooms.enter((m) => got[i] = m); assert.ok(rooms.hear(p, { t: 'join', room: 'Sun/Mars', R })); }
  assert.equal(got[ROOM_MAX].t, 'full'); assert.equal(got[ROOM_MAX - 1].players.length, ROOM_MAX - 1);
});

test('nobody gets in without the key from the private link, and that is how it is unless told otherwise', async (t) => {
  const key = 'a-key_for-this-test', { port, visit } = await house(t, { door: createHash('sha256').update(key).digest('hex') });
  for (const h of [{}, { 'sec-websocket-protocol': 'key.wrong-key' }, { 'sec-websocket-protocol': key }, { 'sec-websocket-protocol': 'key.' }]) await assert.rejects(visit(h), /401/);
  const knock = (live, k) => new Promise((r) => { const ws = new WebSocket(liveQuery(`ws://127.0.0.1:${live}/live`), k ? [`key.${k}`] : [], { origin: ORIGIN }); ws.on('open', () => { ws.terminate(); r('in'); }); ws.on('error', () => r('out')); });
  assert.equal(await knock(port, key), 'in'); assert.equal(await knock(port, null), 'out');
  const live = createLive({ origins: [ORIGIN] }), other = await live.listen(0, '127.0.0.1'); t.after(() => live.close()); assert.equal(await knock(other, null), 'out'); assert.equal(await knock(other, key), 'out');
});

test('optional capacity observer reports aggregate messages/bytes and tick times only', async t => {
  const values = [], {visit} = await house(t, { metric: (kind, n) => values.push([kind,n]), skyMs:50 });
  const a=await visit(), b=await visit();
  for(const c of [a,b]) {
    c.say({t:'join',room:'Sun/Mars',R,pose:AT}); await c.next('here');
    c.say({t:'where',mode:'ground',star:'Sun',near:'Mars',u:AT.u}); await c.next('sky');
  }
  a.say({t:'at',...AT,h:13});
  assert.equal((await b.next('at')).players[0].h,13);
  assert.ok(values.every(([k,n])=>typeof k==='string'&&Number.isFinite(n)&&n>=0));
  for (const key of ['connected','inBytes','outBytes','inMessages','outMessages','poseRecords','tickMs']) assert.ok(values.some(([k,v])=>k===key&&v>0),key);
});

test('protocol/world versions are required even with the open local door', async t => {
  const {port,visit}=await house(t);const good=await visit();assert.equal((await good.next('hi')).v, 3);
  const knock=path=>new Promise((resolve,reject)=>{
    const ws=new WebSocket('ws://127.0.0.1:'+port+path,{origin:ORIGIN});
    ws.on('unexpected-response',(_,res)=>{res.resume();resolve(res.statusCode);});ws.on('error',reject);ws.on('open',()=>{ws.terminate();resolve(101);});
  });
  assert.equal(await knock('/live'),426);
  assert.equal(await knock('/live?v=1&world=1'),426);
  assert.equal(await knock('/live?v=2&world=2'),426);
});

test('coarse discovery suppresses global ground motion, scopes ship precision, and locate is one-shot', () => {
  const rooms=createRooms(), inbox=[[],[],[]], [a,b,c]=inbox.map(box=>rooms.enter(m=>box.push(m)));
  const where=(p,x)=>assert.ok(rooms.hear(p,{t:'where',...x}));
  const ground={mode:'ground',star:'Sun',near:'Mars',u:[0,0,1]};
  where(a,ground);where(b,{mode:'ship',star:'Sun',near:'Moon',rel:[1,2,3]});where(c,{mode:'ground',star:'Toliman',near:'Toliman d',u:[1,0,0]});rooms.tickSky();
  const record=(i,id)=>inbox[i].filter(m=>m.t==='sky').flatMap(m=>m.at).filter(p=>p.id===id).at(-1);
  assert.equal(record(1,a.id).u,undefined);assert.equal(record(2,a.id).u,undefined);
  assert.deepEqual(record(0,b.id).rel,[1,2,3]);assert.equal(record(2,b.id).rel,undefined);
  inbox.forEach(box=>box.length=0);
  where(a,{...ground,u:[0,1,0]});rooms.tickSky();assert.deepEqual(inbox,[[],[],[]]);
  assert.ok(rooms.hear(c,{t:'locate',id:a.id,request:1}));
  assert.deepEqual(inbox[2].at(-1),{t:'located',id:a.id,request:1,at:{...ground,u:[0,1,0]}});
  assert.equal(inbox[0].length,0);assert.equal(inbox[1].length,0);
  rooms.hear(c,{t:'locate',id:a.id,request:2});assert.equal(inbox[2].at(-1).at,null,'rate limited');
  where(a,{mode:'ground',star:'Toliman',near:'Toliman d',u:[0,1,0]});rooms.tickSky();
  assert.ok(inbox[0].at(-1).all);assert.equal(record(0,b.id).rel,undefined,'scope change removes old precise offset');
  where(b,{mode:'ship',pc:[1,0,0]});rooms.tickSky();assert.equal(record(0,b.id).pc,undefined);assert.equal(record(0,b.id).interstellar,true);
  where(a,{mode:'away',star:'Sun',u:[0,0,1]});rooms.tickSky();assert.deepEqual(record(2,a.id),{id:a.id,name:a.name,mode:'away'});
  rooms.hear(b,{t:'locate',id:a.id,request:1});assert.equal(inbox[1].at(-1).at,null,'private universe not locatable');
});

// visitors on one world without a network; at(p, m, more): p says that it stands m metres from the start, along a circle through a (default: the equator)
function planet(n, { R = 3.39e6, circle = (a) => [Math.sin(a), 0, Math.cos(a)] } = {}) {
  const rooms = createRooms(), inbox = Array.from({ length: n }, () => []), people = inbox.map((box) => rooms.enter((m) => box.push(m)));
  const spot = (m) => ({ u: circle(m / R), h: 0, yaw: 0, doing: 'walk' });
  return { rooms, people, inbox, spot, ids: people.map((p) => p.id), join: (i, m, room = 'Sun/Mars', radius = R) => assert.ok(rooms.hear(people[i], { t: 'join', room, R: radius, ...(m !== undefined && { pose: spot(m) }) })),
    at: (i, m, more = {}) => assert.ok(rooms.hear(people[i], { t: 'at', ...spot(m), ...more })), wave: (i) => assert.ok(rooms.hear(people[i], { t: 'emote', what: 'wave' })),
    // the messages of one kind since the last look, after a beat
    beat(i, kind = 'at') { rooms.tick(); const got = inbox[i].filter((m) => m.t === kind); inbox[i].length = 0; return got; }, clear() { rooms.tick(); inbox.forEach((b) => b.length = 0); } };
}

test('far apart on one world: names yes, places and gestures no; near by both, also for whoever stands still', () => {
  const w = planet(3), [a, b] = w.ids; w.join(0, 0); w.join(1, 50000); w.join(2, 100);
  assert.deepEqual(w.inbox[1].find((m) => m.t === 'here').players.map((p) => Object.keys(p)), [['id', 'name']]); assert.equal(w.inbox[0].filter((m) => m.t === 'came').length, 2); assert.ok(w.inbox[0].every((m) => !m.u));
  assert.deepEqual(w.beat(1), []); assert.deepEqual(w.beat(0)[0].players.map((p) => p.id), [w.ids[2]]); w.clear();
  w.at(1, 50001); w.wave(1); assert.deepEqual(w.beat(0), []); w.wave(0); assert.equal(w.beat(2, 'emote').length, 1); assert.deepEqual(w.beat(1, 'emote'), []);
  // the one who comes hears of those who have not moved, and they of the one who comes
  w.at(1, 2000); w.rooms.tick(); assert.deepEqual(w.inbox[1].at(-1).players.map((p) => p.id), [a, w.ids[2]]); assert.deepEqual(w.beat(0).at(-1).players.map((p) => p.id), [b]);
  // and leaps away again (a flight, a new landing)
  w.clear(); w.at(1, 3e6); w.rooms.tick(); assert.deepEqual(w.inbox[1], [{ t: 'at', players: [], out: [a, w.ids[2]] }]); assert.deepEqual(w.inbox[0], [{ t: 'at', players: [], out: [b] }]);
});

test('at the edge of view nobody flickers', () => {
  const w = planet(2), [into, off] = NEAR.figure; w.join(0, 0); w.join(1, off - 50); assert.deepEqual(w.beat(0), []);
  w.at(1, into - 50); assert.equal(w.beat(0)[0].players.length, 1); for (let k = 0; k < 10; k++) { w.at(1, into + (k % 2 ? 50 : -50)); const [m] = w.beat(0); assert.equal(m.players.length, 1); assert.equal(m.out, undefined); }
  w.at(1, off + 50); assert.deepEqual(w.beat(0)[0].out, [w.ids[1]]); w.at(1, off - 50); assert.deepEqual(w.beat(0), []);
});

test('a ship is heard of from further away than its owner', () => {
  const w = planet(2), [into] = NEAR.ship; w.join(0, 0); w.join(1, 40000); w.clear(); w.at(1, 40000, { ship: w.spot(into - 100).u }); assert.equal(w.beat(0)[0].players[0].id, w.ids[1]); assert.deepEqual(w.beat(1), []); w.at(1, 40000); assert.deepEqual(w.beat(0)[0].out, [w.ids[1]]);
});

test('over the pole, across the date line, on a small moon and on a giant', () => {
  const pole = (a) => [Math.sin(a), Math.cos(a), 0], date = (a) => [-Math.cos(a), 0, Math.sin(a)];
  for (const circle of [pole, date]) { const w = planet(2, { circle }); w.join(0, -900); w.join(1, 900); assert.equal(w.beat(0)[0].players.length, 1); w.at(1, 9000); assert.equal(w.beat(0)[0].out.length, 1); }
  const phobos = planet(2, { R: 11000 }); phobos.join(0, 0); phobos.join(1, 11000 * Math.PI); assert.deepEqual(phobos.beat(0), []); const rock = planet(2, { R: 1000 }); rock.join(0, 0); rock.join(1, 1000 * Math.PI); assert.equal(rock.beat(0)[0].players.length, 1);
  // the same two directions are near on a small globe and far apart on a large one; a wrong radius spoils only one's own view
  const w = planet(2); w.join(0, 0, 'Sun/Mars', 1e8); w.join(1, 2000); w.rooms.tick(); assert.ok(!w.inbox[0].some((m) => m.t === 'at')); assert.ok(w.inbox[1].some((m) => m.t === 'at'));
});

test('another world, a new connection: everything near by is told afresh', () => {
  const w = planet(2); w.join(0, 0); w.join(1, 10); w.clear(); w.join(1, 10, 'Sun/Moon'); assert.equal(w.beat(0, 'left').length, 1); w.join(1, 10); assert.equal(w.beat(0)[0].players[0].id, w.ids[1]); assert.equal(w.beat(1).at(-1).players[0].id, w.ids[0]);
  w.rooms.exit(w.people[1]); assert.equal(w.people[0].sees.size, 0); const box = [], c = w.rooms.enter((m) => box.push(m)); w.rooms.hear(c, { t: 'join', room: 'Sun/Mars', R: 3.39e6, pose: w.spot(5) }); assert.deepEqual(w.beat(0)[0].players.map((p) => p.id), [c.id]); assert.equal(box.at(-1).players[0].id, w.ids[0]);
});
