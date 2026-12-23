// The planetarium's meeting point: a small WebSocket service. It passes on who is where and keeps nothing: no database,
// no log of visitors (the only file holds what the language model cost today). See README.md in this folder for the messages and for how to run it.
import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createRooms } from './rooms.js';
import { acceptsLiveVersion } from './protocol.js';
import { createRemarks, createPurse } from './remarks.js';

// Private for now: only whoever has the link with the key gets in. This is the SHA-256 of a long random key, which does not give the key away.
// Another key: `node -e "const c=require('crypto'),k=c.randomBytes(18).toString('base64url');console.log(k,c.createHash('sha256').update(k).digest('hex'))"`
const DOOR = '9ac66f4864507435a9d6610f9aca40e2a186c70a2fb53efe4abfce69f37ec271';
const HOUSE = { door: DOOR, path: '/live', origins: ['https://planetarium.thomas-niebler.de'], most: 200, mostPerAddress: 12, bytes: 512, perSecond: 15, burst: 45, tickMs: 100, skyMs: 1000, pingMs: 30000, backlog: 65536, remarks: null };

export function createLive(options = {}) {
  const o = { ...HOUSE, ...options }, rooms = createRooms(), addresses = new Map();
  const metric = o.metric; // optional local benchmark observer; no visitor data or telemetry by default
  const http = createServer((req, res) => {
    const answer = (code, body = {}) => { if (!res.headersSent) res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body)); };
    if (req.method === 'GET' && req.url === `${o.path}/health`) return answer(200, { ok: true, online: rooms.size, rooms: rooms.rooms, remarks: !!o.remarks, addresses: !!addressOf(req) });     // addresses: does the proxy name the visitor's?
    if (req.method !== 'POST' || req.url !== `${o.path}/remark` || !o.remarks) return answer(404);
    if (!o.origins.includes(req.headers.origin)) return answer(403);
    // one of the Lanternfolk is asked for a word (remarks.js)
    let body = ''; req.setEncoding('utf8'); req.on('error', () => {});
    req.on('data', (d) => { body += d; if (body.length > 2 * o.bytes) { answer(413); req.destroy(); } });
    req.on('end', async () => {
      let m = null; try { m = JSON.parse(body); } catch { /* not ours */ }
      // (whatever goes wrong with one request must not end the service for everyone)
      try { const { text, why } = await o.remarks.remark(addressOf(req) ?? 'someone', m); answer(why === 'unknown' ? 400 : 200, text ? { text } : { text: null, why }); } catch (e) { console.error(e); answer(500); }
    });
  });
  http.requestTimeout = 10000;
  const wss = new WebSocketServer({ noServer: true, maxPayload: o.bytes, perMessageDeflate: false, clientTracking: true });
  // The proxy in front adds the visitor's address at the end of this header. Without a proxy nothing is known, and only the total counts
  // (an address from inside the house is another proxy's, not a visitor's: it would count everyone as one)
  const inside = /^(::ffff:)?(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)|^::1$|^f[cd]|^fe80:/i;
  const addressOf = (req) => { const a = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim(); return a && !inside.test(a) ? a : null; };

  // the page sends the key as `Sec-WebSocket-Protocol: key.…`, so that it stands in no address and no log. door: null lets everybody in
  const mayEnter = (req) => { if (o.door === null) return true; const key = /^key\.([\w-]{1,64})$/.exec(req.headers['sec-websocket-protocol'] ?? '')?.[1]; return !!key && timingSafeEqual(createHash('sha256').update(key).digest(), Buffer.from(o.door, 'hex')); };

  http.on('upgrade', (req, socket, head) => {
    const no = (code, why) => { metric?.('rejected', 1); socket.on('error', () => {}); socket.end(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
    const address = addressOf(req);
    if (req.url?.split('?')[0] !== o.path) return no(404, 'Not Found');
    if (!o.origins.includes(req.headers.origin)) return no(403, 'Forbidden');
    if (!mayEnter(req)) return no(401, 'Unauthorized');
    if (!acceptsLiveVersion(req.url)) return no(426, 'Upgrade Required');
    if (wss.clients.size >= o.most || address && (addresses.get(address) ?? 0) >= o.mostPerAddress) return no(503, 'Service Unavailable');
    wss.handleUpgrade(req, socket, head, (ws) => meet(ws, address));
  });

  function meet(ws, address) {
    if (address) addresses.set(address, (addresses.get(address) ?? 0) + 1);
    // whoever does not keep up with what is sent is let go, so that nothing piles up here
    const p = rooms.enter((msg) => {
      if (ws.readyState !== ws.OPEN) return;
      if (ws.bufferedAmount > o.backlog) { metric?.('slow', 1); ws.terminate(); return; }
      const payload = JSON.stringify(msg);
      if (metric) {
        metric('outBytes', Buffer.byteLength(payload)); metric('outMessages', 1);
        if (msg.t === 'at') metric('poseRecords', msg.players.length);
        if (msg.t === 'sky') metric('skyRecords', msg.at.length);
        metric('backlog', ws.bufferedAmount);
      }
      ws.send(payload);
    });
    metric?.('connected', 1);
    let left = o.burst, last = performance.now(); ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});                  // (too long, not UTF-8 …: ws closes the connection itself)
    ws.on('message', (data, binary) => {
      if (ws.readyState !== ws.OPEN) return;
      if (metric) { metric('inBytes', data.length); metric('inMessages', 1); }
      const now = performance.now(); left = Math.min(o.burst, left + (now - last) / 1000 * o.perSecond) - 1; last = now;
      if (left < 0) return ws.close(1008, 'too many messages');
      let m = null; if (!binary) try { m = JSON.parse(data); } catch { /* not ours */ }
      let ours = false; try { ours = rooms.hear(p, m); } catch (e) { console.error(e); }
      if (!ours) ws.close(1008, 'not understood');
    });
    ws.on('close', () => {
      metric?.('disconnected', 1); rooms.exit(p); if (!address) return;
      const n = addresses.get(address) - 1; if (n > 0) addresses.set(address, n); else addresses.delete(address);
    });
  }

  function measured(kind, f) {
    if (!metric) return f();
    const start = performance.now(); f(); metric(kind, performance.now() - start);
  }
  const tick = setInterval(() => measured('tickMs', rooms.tick), o.tickMs), sky = setInterval(() => measured('skyMs', rooms.tickSky), o.skyMs);
  // the proxy cuts quiet connections after a few minutes, and dead ones have to go
  const ping = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, o.pingMs);
  return {
    rooms, wss,
    listen: (port, host = '0.0.0.0') => new Promise((resolve, reject) => { http.once('error', reject); http.listen(port, host, () => resolve(http.address().port)); }),
    close: () => new Promise((resolve) => { clearInterval(tick); clearInterval(sky); clearInterval(ping); for (const ws of wss.clients) ws.close(1001, 'restarting'); setTimeout(() => { for (const ws of wss.clients) ws.terminate(); http.close(resolve); http.closeAllConnections(); }, 300); }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const origins = process.env.ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean), env = process.env;
  try { process.loadEnvFile(join(homedir(), '.planetarium-live.env')); } catch { /* no such file: no key, no remarks */ }
  // the key stays on this machine; without one the Lanternfolk keep to their fixed sentences
  let remarks = null;
  if (env.ANTHROPIC_API_KEY) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    remarks = createRemarks({ client: new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }), purse: createPurse({ limit: Math.min(1, Number(env.DAILY_USD ?? 1) || 0), file: env.SPENT_FILE ?? join(homedir(), '.planetarium-live-spent.json') }) });
  }
  const live = createLive({ ...(origins?.length && { origins }), ...(env.DOOR === 'open' && { door: null }), remarks });
  const port = await live.listen(Number(process.env.PORT) || 8765); console.log(`listening on port ${port}, remarks ${remarks ? 'on' : 'off'}`);
  for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => live.close().then(() => process.exit(0)));
}
