// What fills the gaps of a city world and who walks there, as plain data: markets, fountains, playgrounds and freight yards
// on the blocks without a building, shops along the walls, and the ways of everybody on foot. All of it follows from the
// borough's seed and is counted along its own axes, so every visitor finds the same. Invented. Nothing in here draws anything.
import { hash } from './noise.js';
import { BLOCK } from './city.js';
import { landmarkOf } from './city-landmarks.js';
import { DECK, WALL } from './boroughs.js';

export const WARES = ['fruit', 'planets', 'jars', 'carpets', 'soup', 'hats', 'plants'];
// the ground each thing takes (w along its own x, d along its z), its height, and how much the ground may slope under it, m
export const THINGS = {
  stall: { w: 3.5, d: 3.1, h: 3, slope: 0.5 }, lights: { w: 38, d: 36, h: 0, slope: 3 }, basin: { w: 19, d: 19, h: 0.75, slope: 0.6, round: 9.2 }, bench: { w: 2.2, d: 0.7, h: 0.5, slope: 0.4 },
  bed: { w: 5, d: 2, h: 0.55, slope: 0.5 }, dome: { w: 9, d: 9, h: 0, slope: 0.7 }, slide: { w: 3, d: 9, h: 2.6, slope: 0.6 }, hopper: { w: 3.4, d: 3.4, h: 0.4, slope: 0.4, round: 1.6 }, box: { w: 6.1, d: 2.5, h: 2.6, slope: 0.6 }, crane: { w: 26, d: 15, h: 0, slope: 1 },
};
const KINDS = { commercial: ['market', 'fountain', 'market', 'playground'], residential: ['playground', 'fountain', 'playground', 'market'], civic: ['fountain', 'fountain', 'market'], garden: ['fountain', 'playground'], industrial: ['freight'] };
const KERB = 6, turn = (q, x, z) => (q === 0 ? [x, z] : q === 1 ? [-z, x] : q === 2 ? [-x, -z] : [z, -x]);      // q quarter turns

// city: what city.js says about its blocks (lot, room, get); ground(A, x, z): height above the bare globe
export function createBustlePlan({ B, city, ground }) {
  const look = { b: null, edge: 0 };
  // an empty block and everything on it, or null. Things: { what, x, z, q: quarter turns, y, up: m above the ground, k: 0..1, ware }; slots: where somebody stands, { x, z, yaw, talks, sells }
  function lot(A, i, j) {
    const use = city.lot(A, i, j); if (use !== 'market' && !KINDS[use]) return null;
    const dice = (k) => hash(i, j, A.seed + 7001 + 17 * k), kind = use === 'market' ? 'market' : KINDS[use][Math.floor(dice(0) * KINDS[use].length)], q = Math.floor(dice(1) * 4), cx = (i + 0.5) * BLOCK, cz = (j + 0.5) * BLOCK;
    const out = { id: `${A.id}/${i},${j}`, A, i, j, kind, x: cx, z: cz, things: [], slots: [], ways: [] }; let n = 10;
    const put = (what, u, v, r = 0, more = {}) => {
      const T = THINGS[what], [a, b] = turn(q, u, v), t = (r + q) % 4, w = t % 2 ? T.d : T.w, d = t % 2 ? T.w : T.d, x = cx + a, z = cz + b; n++; if (!city.room(A, x, z, w, d)) return null;
      const hs = [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, e]) => ground(A, x + s * w / 2, z + e * d / 2)); if (Math.max(...hs) - Math.min(...hs) > T.slope) return null;
      const o = { what, x, z, q: t, y: hs[0], up: 0, k: dice(n), ...more }; out.things.push(o); return o;
    };
    // somebody at (u, v) before the lot is turned, looking along (du, dv)
    const stand = (u, v, du, dv, more = {}) => { const [a, b] = turn(q, u, v), [c, d] = turn(q, du, dv); out.slots.push({ x: cx + a, z: cz + b, yaw: Math.atan2(c, d), k: dice(++n), ...more }); };
    const way = (pts, more) => out.ways.push({ pts: pts.map(([u, v]) => { const [a, b] = turn(q, u, v); return [cx + a, cz + b]; }), closed: true, ...more });
    if (kind === 'market') {
      put('lights', 0, 0); let stalls = 0;
      for (const [v, r] of [[-14.9, 0], [-4.3, 2], [4.3, 0], [14.9, 2]]) for (const u of [-14.5, -10.3, -6.1, 6.1, 10.3, 14.5]) {
        if (dice(++n) < 0.08) continue; const ware = WARES[Math.floor(dice(++n) * WARES.length)], s = put('stall', u, v, r, { ware }); if (!s) continue; stalls++; const e = r ? -1 : 1;
        stand(u, v - 0.3 * e, 0, e, { sells: ware }); if (dice(++n) < 0.6) stand(u + 1.6 * (dice(++n) - 0.5), v + 2.5 * e, 0, -e, { shops: true });
      }
      put('bench', -2, 0, 1); put('bench', 2, 0, 1);
      if (stalls > 4) for (const s of [-1, 1]) way([[-17.5, 9.6 * s - 1.5], [17.5, 9.6 * s - 1.5], [17.5, 9.6 * s + 1.5], [-17.5, 9.6 * s + 1.5]], { folk: 11, amp: 0.5 });
      if (!stalls) return null;
    } else if (kind === 'fountain') {
      const basin = put('basin', 0, 0); if (!basin) return null; for (let k = 0; k < 4; k++) { const [u, v] = turn(k, 15.5, 0), [a, b] = turn(k, 15.5, 15.5); put('bench', u, v, k % 2 ? 0 : 1); put('bed', a, b, k); }
      for (let k = 0; k < 3; k++) { const a = dice(++n) * 6.28, [u, v] = [12 * Math.cos(a), 12 * Math.sin(a)], c = Math.cos(a + 1.57), s = Math.sin(a + 1.57); stand(u - 0.65 * c, v - 0.65 * s, c, s, { talks: true }); stand(u + 0.65 * c, v + 0.65 * s, -c, -s, { talks: true }); }
      way(Array.from({ length: 24 }, (_, k) => [13.6 * Math.cos(k / 24 * 6.2832), 13.6 * Math.sin(k / 24 * 6.2832)]), { folk: 5, amp: 0.5 });
    } else if (kind === 'playground') {
      put('dome', -9, -9); put('slide', 11, -7); for (const [u, v] of [[-13, 11], [-8, 13], [-5, 8.5], [6, 12]]) put('hopper', u, v, 0, {}); put('bench', 13, 14, 2); put('bench', 0, -16, 0); if (!out.things.length) return null;
      for (const t of out.things.filter((o) => o.what === 'hopper')) out.slots.push({ x: t.x, z: t.z, yaw: 6.28 * dice(++n), k: dice(++n), child: true, hops: true });
      way(Array.from({ length: 16 }, (_, k) => [4.2 * Math.cos(k / 16 * 6.2832) + 1, 3.6 * Math.sin(k / 16 * 6.2832) + 1]), { folk: 4, child: true, amp: 0.4 }); stand(12, 12.4, -1, -0.3, { talks: true, role: 'parent' }); stand(13.4, 12.2, -1, -0.5, { role: 'parent' });
    } else {
      put('crane', 0, 9.5); for (let row = 0; row < 3; row++) for (const u of [-13.2, -6.6, 0, 6.6, 13.2]) {
        const v = -14 + row * 4.6, high = Math.floor(dice(++n) * 4.4); let y = null; for (let k = 0; k < high; k++) { const c = put('box', u, v, 0, { up: 2.6 * k }); if (!c) break; c.y = y ?? c.y; y = c.y; }
      }
      if (!out.things.length) return null; for (const e of [-1, 1]) stand(-9.4 + 0.65 * e, 1.6, -e, 0, { talks: true, role: 'docker' });
    }
    return out;
  }

  // is there pavement at (x, z)? Not on a boulevard, the plaza, the landmark's ground, a port, the rim
  function paved(A, x, z) {
    const r = Math.hypot(x, z); if (r < 62) return false; const m = landmarkOf(B, A); if (Math.hypot(x - m.lift[0], z - m.lift[1]) < 8 || Math.hypot(x - m.x, z - m.z) < 66 || city.blocked(A, x, z, 2)) return false;
    for (const [dx, dz] of B.links(A).map((l) => l.dir)) if (dx * x + dz * z > 0 && Math.abs(dx * z - dz * x) < DECK + 1) return false;
    if (r < 0.3 * 2600) return true; B.where(B.spot(A, x, z), look); return look.b === A && look.edge > WALL + 22;
  }
  // round the block: on whatever pavement the building leaves, else on the kerb. { pts, closed, folk, amp: how far to either side }
  function round(A, i, j) {
    const use = city.lot(A, i, j); if (use === 'plaza' || use === 'rubble') return null; const b = city.get(A, i, j), giant = use === 'giant'; if (giant && !b) return null;      // (its first block speaks for all four)
    const x0 = i * BLOCK, z0 = j * BLOCK, size = giant ? 2 * BLOCK : BLOCK, side = (gap) => KERB + Math.min(2.2, Math.max(-0.5, (gap - KERB) / 2 - 0.25)), W = b ? [b.lx - b.w / 2 - x0, x0 + size - b.lx - b.w / 2, b.lz - b.d / 2 - z0, z0 + size - b.lz - b.d / 2] : [99, 99, 99, 99];
    const [l, r, t, u] = W.map(side), amp = Math.max(0.15, Math.min(0.9, (Math.min(...W) - KERB) / 2 - 0.4)), a = x0 + l, c = x0 + size - r, d = z0 + t, e = z0 + size - u, pts = [], line = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3); for (let k = 0; k <= n; k++) pts.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); };
    const f = 0.5; line([a + f, d], [c - f, d]); line([c, d + f], [c, e - f]); line([c - f, e], [a + f, e]); line([a, e - f], [a, d + f]);
    const near = 1 + 0.8 * Math.exp(-((Math.hypot(a, d) / 260) ** 2)), folk = { built: 5, giant: 11, park: 5, market: 9 }[use] ?? 4, busy = { commercial: 1.3, residential: 0.9, industrial: 0.35, civic: 1 }[b?.use] ?? 1;
    return stretch(A, pts, { id: `r${i},${j}`, folk: Math.round(folk * busy * near * (0.7 + 0.6 * hash(i, j, A.seed + 611))), amp });
  }
  // the longest piece of a ring on which one can walk; all of it, if nothing is in the way
  function stretch(A, pts, more) {
    const ok = pts.map(([x, z]) => paved(A, x, z)), n = pts.length; if (ok.every(Boolean)) return { pts, closed: true, ...more }; let best = [0, 0];
    for (let i = 0; i < n; i++) if (ok[i] && !ok[(i + n - 1) % n]) { let k = 0; while (k < n && ok[(i + k) % n]) k++; if (k > best[1]) best = [i, k]; } if (best[1] < 6) return null;
    return { pts: Array.from({ length: best[1] }, (_, k) => pts[(best[0] + k) % n]), closed: false, ...more, folk: Math.round(more.folk * best[1] / n) };
  }
  // along both sides of the boulevards, and round the plaza
  function wide(A) {
    const out = [], ring = (r, folk) => out.push({ id: `p${r}`, pts: Array.from({ length: 48 }, (_, k) => [r * Math.cos(k / 48 * 6.2832), r * Math.sin(k / 48 * 6.2832)]), closed: true, folk, amp: 0.7 }); ring(33.5, 9); ring(40.6, 12);
    B.links(A).forEach((l, m) => { for (const o of [-1, 1]) for (const [off, folk] of [[9.7, 9], [12, 8]]) { const pts = []; for (let s = 66; s < 440; s += 4) { const x = l.dir[0] * s - l.dir[1] * off * o, z = l.dir[1] * s + l.dir[0] * off * o; if (city.blocked(A, x, z, 1)) break; pts.push([x, z]); } if (pts.length > 8) out.push({ id: `b${m},${o},${off}`, pts, closed: false, folk: Math.round(folk * pts.length / 40), amp: 0.35 }); } });
    return out;
  }
  // shop fronts along a building's walls: [{ x, z, q, y, k }], each 5 m wide, facing the street
  function shops(b) {
    const share = { commercial: 0.85, civic: 0.6, residential: 0.4 }[b.use]; if (!share || b.wall) return []; const out = [], at = (k) => hash(Math.round(b.lx * 3), Math.round(b.lz * 3) + 31 * k, b.A.seed + 901), first = b.parts?.[0]; if (!first || first[4] < b.w - 0.1 || first[5] < b.d - 0.1) return [];
    for (let q = 0; q < 4; q++) {
      if (at(q) > share) continue; const [nx, nz] = turn(q, 0, 1), long = q % 2 ? b.d : b.w, deep = q % 2 ? b.w : b.d, n = Math.min(8, Math.floor((long - 1.2) / 5.2)), step = (long - 1.2) / n;
      for (let k = 0; k < n; k++) { const s = -long / 2 + 0.6 + (k + 0.5) * step, [tx, tz] = turn(q, 1, 0), x = b.lx + nx * deep / 2 + tx * s, z = b.lz + nz * deep / 2 + tz * s, h = [-2.4, 0, 2.4].map((o) => ground(b.A, x + tx * o + nx * 0.6, z + tz * o + nz * 0.6)), y = Math.max(...h); if (y - Math.min(...h) > 0.5 || b.raw + first[3] < y + 4.4 || !paved(b.A, x + nx * 0.8, z + nz * 0.8)) continue; out.push({ x, z, q, y: Math.min(...h), k: at(10 + 8 * q + k) }); }
    }
    return out;
  }
  return { lot, round, wide, shops, paved };
}

// A way made ready for walking: points 2 m apart or less, with lengths and heights. ground(x, z)
export function tread(w, ground) {
  const P = [], S = [0], n = w.pts.length, ends = w.closed ? n : n - 1; for (let i = 0; i < ends; i++) { const a = w.pts[i], b = w.pts[(i + 1) % n], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let k = 0; k < m; k++) P.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m]); }
  P.push(w.closed ? P[0] : w.pts[n - 1]); for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { ...w, P, S, Y: P.map((p) => ground(p[0], p[1])), len: S.at(-1) };
}
// where somebody is who has gone s metres along it (either way; at the end of an open one they turn back): x, y, z and the
// direction (dx, dz). off: m to the right of the middle
export function along(w, s, dir, off, out) {
  let d = dir; if (w.closed) s = ((s * dir) % w.len + w.len) % w.len; else { s = ((s * dir) % (2 * w.len) + 2 * w.len) % (2 * w.len); if (s > w.len) { s = 2 * w.len - s; d = -d; } }
  let a = 0, b = w.S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (w.S[m] <= s) a = m; else b = m; }
  const p = w.P[a], q = w.P[b], l = w.S[b] - w.S[a] || 1, f = (s - w.S[a]) / l, dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l; out.dx = dx * d; out.dz = dz * d; out.x = p[0] + (q[0] - p[0]) * f - out.dz * off; out.z = p[1] + (q[1] - p[1]) * f + out.dx * off; out.y = w.Y[a] + (w.Y[b] - w.Y[a]) * f; return out;
}
