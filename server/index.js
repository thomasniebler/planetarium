// The planetarium's meeting point: a small WebSocket service. It passes on who is where and keeps nothing: no database,
// no files, no log of visitors. See README.md in this folder for the messages and for how to run it.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRooms } from './rooms.js';

const HOUSE = { path: '/live', origins: ['https://planetarium.thomas-niebler.de'], most: 200, mostPerAddress: 12, bytes: 512, perSecond: 15, burst: 45, tickMs: 100, pingMs: 30000, backlog: 65536 };

export function createLive(options = {}) {
  const o = { ...HOUSE, ...options }, rooms = createRooms(), addresses = new Map();
  const http = createServer((req, res) => {
    const ok = req.method === 'GET' && req.url === `${o.path}/health`;
    res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(ok ? JSON.stringify({ ok: true, online: rooms.size, rooms: rooms.rooms }) : '{}');
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: o.bytes, perMessageDeflate: false, clientTracking: true });
  // The proxy in front adds the visitor's address at the end of this header. Without a proxy nothing is known, and only the total counts
  // (an address from inside the house is another proxy's, not a visitor's: it would count everyone as one)
  const inside = /^(::ffff:)?(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)|^::1$|^f[cd]|^fe80:/i;
  const addressOf = (req) => { const a = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim(); return a && !inside.test(a) ? a : null; };

  http.on('upgrade', (req, socket, head) => {
    const no = (code, why) => { socket.on('error', () => {}); socket.end(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
    const address = addressOf(req);
    if (req.url?.split('?')[0] !== o.path) return no(404, 'Not Found');
    if (!o.origins.includes(req.headers.origin)) return no(403, 'Forbidden');
    if (wss.clients.size >= o.most || address && (addresses.get(address) ?? 0) >= o.mostPerAddress) return no(503, 'Service Unavailable');
    wss.handleUpgrade(req, socket, head, (ws) => meet(ws, address));
  });

  function meet(ws, address) {
    if (address) addresses.set(address, (addresses.get(address) ?? 0) + 1);
    // whoever does not keep up with what is sent is let go, so that nothing piles up here
    const p = rooms.enter((msg) => { if (ws.readyState !== ws.OPEN) return; if (ws.bufferedAmount > o.backlog) ws.terminate(); else ws.send(JSON.stringify(msg)); });
    let left = o.burst, last = performance.now(); ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});                  // (too long, not UTF-8 …: ws closes the connection itself)
    ws.on('message', (data, binary) => {
      if (ws.readyState !== ws.OPEN) return;
      const now = performance.now(); left = Math.min(o.burst, left + (now - last) / 1000 * o.perSecond) - 1; last = now;
      if (left < 0) return ws.close(1008, 'too many messages');
      let m = null; if (!binary) try { m = JSON.parse(data); } catch { /* not ours */ }
      if (!rooms.hear(p, m)) ws.close(1008, 'not understood');
    });
    ws.on('close', () => {
      rooms.exit(p); if (!address) return;
      const n = addresses.get(address) - 1; if (n > 0) addresses.set(address, n); else addresses.delete(address);
    });
  }

  const tick = setInterval(() => rooms.tick(), o.tickMs);
  // the proxy cuts quiet connections after a few minutes, and dead ones have to go
  const ping = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, o.pingMs);
  return {
    rooms, wss,
    listen: (port, host = '0.0.0.0') => new Promise((resolve, reject) => { http.once('error', reject); http.listen(port, host, () => resolve(http.address().port)); }),
    close: () => new Promise((resolve) => { clearInterval(tick); clearInterval(ping); for (const ws of wss.clients) ws.close(1001, 'restarting'); setTimeout(() => { for (const ws of wss.clients) ws.terminate(); http.close(resolve); http.closeAllConnections(); }, 300); }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const origins = process.env.ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean), live = createLive(origins?.length ? { origins } : {});
  const port = await live.listen(Number(process.env.PORT) || 8765); console.log(`listening on port ${port}`);
  for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => live.close().then(() => process.exit(0)));
}
