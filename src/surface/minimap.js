// The map in the corner on the ground, on every world: a round piece of the country, the way one looks at the top.
// It is read off the same height function as the ground itself (field.js), so it shows what is really there, a little at a
// time (SLICE ms per picture) and somewhat further than one sees on it; then the finished sheet is only shifted and
// turned. A sheet hangs on a place of the globe, not on the frame of the moment, so a change of frame does not touch it.
import { createFrame } from './frame.js';
import { placeUnder } from './travel.js';
import { inPlace } from './localground.js';
import { parkAt, BLOCK } from './city.js';
import { DECK, WALL } from './boroughs.js';
import { COVER } from '../earth/data.js';

export const SCALES = [200, 800, 3000, 10000];       // m from the middle to the rim
const N = 160, SHEET = 640, MARGIN = 1.6, SLICE = 1.2; // samples and pixels along a sheet, its half in radii, ms
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// the scales that make sense on a world: on a small moon a map must not reach round the back
export const scalesFor = (R) => SCALES.filter((r, k) => k === 0 || r <= 0.3 * R);
export const nextScale = (R, r) => { const s = scalesFor(R); return s[(s.indexOf(r) + 1) % s.length]; };

// a level frame at a place with x to the east and z to the south. globe: rows, as in frame.js
export function northUp(globe, u) {
  const east = Math.hypot(u[0], u[2]) < 1e-9 ? [1, 0, 0] : [u[2], 0, -u[0]];
  return createFrame(globe, u, globe.map((r) => r[0] * east[0] + r[1] * east[1] + r[2] * east[2]));
}
// where on a sheet's frame a place is, and the angles (clockwise from the top of the sheet) of a second place and of north
export function bearings(frame, u, ahead) {
  const p = frame.at(u), q = frame.at(ahead), n = frame.at(unit([u[0] - u[1] * u[0] * 1e-4, u[1] + (1 - u[1] * u[1]) * 1e-4, u[2] - u[1] * u[2] * 1e-4]));
  const a = (v) => Math.atan2(v[0] - p[0], p[2] - v[2]); return { x: p[0], z: p[2], look: a(q), north: a(n) };
}

// ---- colours -------------------------------------------------------------------------------------------------------------
const GROUND = { terran: [0.16, 0.27, 0.1], desert: [0.5, 0.36, 0.2], ice: [0.72, 0.78, 0.84], ocean: [0.55, 0.5, 0.36], rock: [0.3, 0.3, 0.3], lava: [0.1, 0.08, 0.08], city: [0.2, 0.21, 0.24], place: [0.24, 0.3, 0.13] };
export const COVERS = { [COVER.trees]: [0.07, 0.16, 0.06], [COVER.meadow]: [0.2, 0.32, 0.1], [COVER.field]: [0.36, 0.34, 0.17], [COVER.town]: [0.3, 0.28, 0.26], [COVER.shrubs]: [0.15, 0.22, 0.09], [COVER.vines]: [0.24, 0.33, 0.1], [COVER.orchard]: [0.17, 0.28, 0.09], [COVER.ice]: [0.75, 0.8, 0.86], [COVER.other]: [0.32, 0.31, 0.29] };
// the ground's own colour, but bright enough to see white marks and shadows on
function legible(c) {
  const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], k = clamp(l, 0.14, 0.5) / Math.max(1e-3, l); return c.map((v) => Math.min(0.85, v * k));
}
export function paletteFor(skins) {
  const out = { ...GROUND }; for (const s of skins) if (s.colors?.ground && s.id !== 'place' && s.id !== 'city') out[s.id] = legible(s.colors.ground); return out;
}
const toByte = (v) => 255 * clamp(v, 0, 1) ** (1 / 2.2);

// Reads the country round frame's place: rows from north to south, half metres to every side. land(u, h) gives shares of the
// kinds of ground, or a colour. Yields every few samples. Returns { heights, rgba }.
export function* survey({ field, frame, half, n = N, palette = GROUND, land }) {
  const cell = 2 * half / n, H = new Float32Array(n * n), C = new Float32Array(3 * n * n), wet = new Float32Array(n * n).fill(-1);
  // half a sample: craters would fade away too early otherwise; in a city the canals would be gone from a coarser grid
  const grain = field.boroughs ? Math.min(cell / 2, 60) : cell / 2, thin = Math.min(1, 25 / cell);       // (streams of lava are narrower than a coarse sample)
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const u = placeUnder(frame, (i + 0.5) * cell - half, (j + 0.5) * cell - half), h = field.height(u, grain), w = field.water(u); H[k] = h;
    if (w !== null && w !== undefined && h < w) { wet[k] = w - h; H[k] = w; }
    const s = land(u, h); let r = 0, g = 0, b = 0;
    if (Array.isArray(s)) [r, g, b] = s; else for (const id in s) { const c = s[id] > 0 && palette[id]; if (c) { r += c[0] * s[id]; g += c[1] * s[id]; b += c[2] * s[id]; } }
    const hot = field.glow(u) * thin; if (hot > 0) { r += (1 - r) * hot; g += (0.22 - g) * hot; b += (0.02 - b) * hot; }
    C[3 * k] = r; C[3 * k + 1] = g; C[3 * k + 2] = b; if (k % 16 === 15) yield;
  }
  const rgba = new Uint8ClampedArray(4 * n * n), at = (i, j) => H[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)];
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    // the light comes from the north-west, as on every map
    const lit = wet[k] >= 0 ? 1 : 1 + 0.6 * Math.tanh(1.5 * (at(i + 1, j) - at(i - 1, j) + at(i, j + 1) - at(i, j - 1)) / (2 * cell)), d = Math.min(1, wet[k] / 25), o = 4 * k;
    for (let c = 0; c < 3; c++) rgba[o + c] = toByte(wet[k] >= 0 ? [0.06, 0.2, 0.33][c] * (1.25 - 0.6 * d) : C[3 * k + c] * lit);
    rgba[o + 3] = 255;
  }
  return { heights: H, rgba };
}

// ---- ink: what is drawn over it ------------------------------------------------------------------------------------------
// Draws in metres of some flat country: where(x, z) is the place on the globe, (x0, z0) a point near the sheet's middle
function pen(ctx, sheet, where, x0, z0) {
  const k = SHEET / (2 * sheet.half), L = 1000, o = sheet.frame.at(where(x0, z0)), a = sheet.frame.at(where(x0 + L, z0)), b = sheet.frame.at(where(x0, z0 + L));
  const m = [a[0] - o[0], a[2] - o[2], b[0] - o[0], b[2] - o[2]].map((v) => v / L * k), e = SHEET / 2 + o[0] * k - m[0] * x0 - m[2] * z0, f = SHEET / 2 + o[2] * k - m[1] * x0 - m[3] * z0;
  ctx.setTransform(...m, e, f); return 1 / k;       // m to a pixel
}
const box = (ctx, x, z, w, d, c, s) => {
  const a = w / 2 * c, b = w / 2 * s, p = -d / 2 * s, q = d / 2 * c; ctx.moveTo(x + a + p, z + b + q); ctx.lineTo(x - a + p, z - b + q); ctx.lineTo(x - a - p, z - b - q); ctx.lineTo(x + a - p, z + b - q); ctx.closePath();
};
// whether a line [x, z, x, z, ...] comes near a square: by the boxes round its pieces, for a long one may cross it without a point inside
export function touches(p, X, Z, reach) {
  for (let i = 0; i + 3 < p.length; i += 2) if (Math.min(p[i], p[i + 2]) < X + reach && Math.max(p[i], p[i + 2]) > X - reach && Math.min(p[i + 1], p[i + 3]) < Z + reach && Math.max(p[i + 1], p[i + 3]) > Z - reach) return true;
  return false;
}
// real streets and houses (src/earth). Both of these stop after each stroke, for the picture not to wait
function* inkTown(ctx, sheet, { place, ways, axes, R }) {
  const c = inPlace(axes, R, sheet.u); if (!c) return; const [X, Z] = c, reach = sheet.half, { r } = sheet;
  const px = pen(ctx, sheet, (x, z) => unit(axes.c.map((v, k) => v + (x * axes.e[k] + z * axes.s[k]) / R)), X, Z), near = (x, z, more = 0) => Math.abs(x - X) < reach + more && Math.abs(z - Z) < reach + more;
  if (r <= 800) {
    const own = []; for (const list of [place.houses, ...place.tiles.values()]) for (const b of list) if (near(b.x, b.z)) own.push(b); yield;
    for (let i = 0; i < own.length; i += 1000) { ctx.fillStyle = 'rgba(92,66,56,.95)'; ctx.beginPath(); for (const b of own.slice(i, i + 1000)) box(ctx, b.x, b.z, b.l, b.w, Math.cos(b.a), Math.sin(b.a)); ctx.fill(); yield; }
  }
  const line = (list, colour, wide, dash = []) => {
    ctx.strokeStyle = colour; ctx.lineWidth = wide; ctx.setLineDash(dash.map((v) => v * px)); ctx.beginPath();
    for (const p of list) for (let i = 0; i < p.length; i += 2) if (i) ctx.lineTo(p[i], p[i + 1]); else ctx.moveTo(p[i], p[i + 1]);
    ctx.stroke(); ctx.setLineDash([]);
  };
  ctx.lineCap = ctx.lineJoin = 'round';
  if (!ways) {
    const list = [...(place.roads ?? []), ...(place.routes ?? [])].filter((l) => l.some((p) => near(p.x, p.z))).map((l) => l.flatMap((p) => [p.x, p.z]));
    line(list, 'rgba(40,32,20,.8)', Math.max(9, 4 * px)); line(list, '#f7dc8a', Math.max(6, 2.4 * px)); return;
  }
  const most = r <= 200 ? 17 : r <= 800 ? 10 : r <= 3000 ? 7 : 5, kinds = [[], [], [], []];      // paths, streets, main roads, rails
  for (const e of r <= 800 ? ways.near(X, Z, reach) : ways.edges) {
    if (e.cls >= 15 ? r > 3000 : e.cls >= most) continue; if (touches(e.p, X, Z, reach)) kinds[e.cls >= 15 ? 3 : e.cls < 5 ? 2 : e.cls < 10 ? 1 : 0].push(e.p);
  }
  yield; line(kinds[0], 'rgba(255,255,255,.55)', Math.max(1.6, 1.2 * px), [4, 5]); yield; line(kinds[1], 'rgba(245,243,236,.85)', Math.max(5, 1.6 * px)); yield;
  line(kinds[3], 'rgba(30,30,34,.9)', Math.max(2.5, 2 * px)); yield; line(kinds[2], 'rgba(50,38,20,.8)', Math.max(10, 5 * px)); line(kinds[2], '#f7dc8a', Math.max(7, 3 * px));
}
// a city world: boulevards, plazas, parks and towers. where: from the frame of the moment to the globe
function* inkCity(ctx, sheet, { city, where, x, z, dens }) {
  const { map } = city, { r, half } = sheet, px = pen(ctx, sheet, where, x, z), near = (b, more = 0) => Math.abs(b.x - x) < 1.5 * half + more && Math.abs(b.z - z) < 1.5 * half + more, all = map.near(x, z, 1.5 * half + 2600);
  if (r <= 800) {
    ctx.fillStyle = 'rgba(74,120,62,.95)'; ctx.beginPath();
    for (const A of all) {
      const v = map.view(A), [cx, cz] = map.into(A, x, z), n = Math.ceil(1.5 * half / BLOCK), i0 = Math.floor(cx / BLOCK), j0 = Math.floor(cz / BLOCK); yield;
      for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) {
        if (Math.hypot(i * BLOCK, j * BLOCK) > 2600) continue; const p = parkAt(i, j, A.seed, dens); if (!p || city.lot?.(A, i, j) === 'market') continue;
        const w = map.boroughs.where(map.boroughs.spot(A, p.x, p.z), {}); if (w.b !== A || w.edge < WALL + 34) continue; const q = map.put(A, p.x, p.z); box(ctx, q[0], q[1], 40, 40, v.c, v.s);
      }
    }
    ctx.fill();
  }
  ctx.strokeStyle = '#e6d9b4'; ctx.lineWidth = Math.max(2 * DECK, 2.2 * px); ctx.beginPath();
  for (const A of all) { const p = map.put(A, 0, 0); for (const l of map.boroughs.links(A)) { const q = map.put(A, l.dir[0] * l.len / 2, l.dir[1] * l.len / 2); ctx.moveTo(...p); ctx.lineTo(...q); } }
  ctx.stroke(); ctx.fillStyle = '#e6d9b4'; ctx.beginPath(); for (const A of all) { const p = map.put(A, 0, 0); ctx.moveTo(p[0] + 48, p[1]); ctx.arc(p[0], p[1], 48, 0, 7); } ctx.fill();
  if (r > 3000) return; yield;
  ctx.fillStyle = 'rgba(150,160,184,.95)'; ctx.beginPath(); for (const b of city.all) if (b.alive && b.anim < 0 && (r <= 800 || b.giant) && near(b)) box(ctx, b.x, b.z, b.w, b.d, b.c, b.s); ctx.fill();
}

// ---- marks ---------------------------------------------------------------------------------------------------------------
const FONT = (s, w = 600) => `${w} ${s}px system-ui, "Segoe UI", sans-serif`;
const SHAPES = {
  ship(x) { x.fillStyle = '#ffb648'; x.moveTo(0, -13); x.quadraticCurveTo(8, -3, 5, 8); x.lineTo(9, 13); x.lineTo(-9, 13); x.lineTo(-5, 8); x.quadraticCurveTo(-8, -3, 0, -13); },
  rover(x) { x.fillStyle = '#6fd0ff'; x.rect(-7, -10, 14, 20); }, item(x) { x.fillStyle = '#ffe27a'; x.rect(-6, -6, 12, 12); },
  summit(x) { x.fillStyle = '#fff'; x.moveTo(0, -10); x.lineTo(10, 8); x.lineTo(-10, 8); x.closePath(); },
  sight(x) { x.fillStyle = '#e7b8ff'; for (let k = 0; k < 10; k++) { const r = k % 2 ? 4.5 : 11, a = k * Math.PI / 5; x[k ? 'lineTo' : 'moveTo'](r * Math.sin(a), -r * Math.cos(a)); } x.closePath(); },
  find(x) { x.fillStyle = '#ff7ad9'; x.moveTo(0, -11); x.lineTo(8, -3); x.lineTo(0, 11); x.lineTo(-8, -3); x.closePath(); }, ruin(x) { x.fillStyle = '#4fe8ff'; x.rect(-10, -9, 5, 18); x.rect(5, -9, 5, 18); x.rect(-10, -12, 20, 5); },
  visitor(x) { x.fillStyle = '#4fe0a0'; x.moveTo(0, -11); x.lineTo(9, 0); x.lineTo(0, 11); x.lineTo(-9, 0); x.closePath(); },
  town(x) { x.fillStyle = '#ffe04a'; x.arc(0, 0, 7, 0, 7); }, folk(x) { x.fillStyle = '#ffd9a0'; x.arc(0, 0, 6, 0, 7); }, animal(x) { x.fillStyle = '#d8f0a0'; x.arc(0, 0, 4.5, 0, 7); },
};
const KEPT = new Set(['ship', 'visitor', 'town', 'find', 'ruin']), NAMED = new Set(['town', 'visitor', 'sight', 'summit']);       // stay at the rim; have a name on the map
export const far = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 1e4 ? 1 : 0)} km`);
// where a mark goes: metres and radians to the left of where one looks → pixels from the middle; null: not on this map
export function markAt({ what, m, left }, r, rim) {
  const out = m > r; if (out && !KEPT.has(what)) return null; const d = Math.min(m / r, 1) * rim; return { x: -Math.sin(left) * d, y: -Math.cos(left) * d, out };
}

// tap(): somebody taps the map
export function createMinimap({ tap }) {
  const W = 340, MID = W / 2, RIM = 156; let el = null, x = null, wait = 0, shown = 0, type = 19, sheet = null, job = null, world = null, now = null, inkT = 0, on = false, drawn = '';
  const canvas = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  function make() {
    el = document.createElement('button'); el.type = 'button'; el.id = 'minimap'; el.tabIndex = -1; el.title = 'Map: tap or K for another scale';
    const c = canvas(W); el.append(c); x = c.getContext('2d');
    el.addEventListener('mousedown', (e) => e.preventDefault());   // (not focused: the space bar stays for jumping)
    el.addEventListener('click', () => tap()); const dock = document.getElementById?.('dock'); if (dock) dock.prepend(el); else { el.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:3'; document.body.append(el); }
  }
  function show(v) { if (v && !el) make(); if (v !== on && el) el.hidden = !v; on = v; }
  // s: see update. One sheet after the other, on paper of its own; the old one stays until the next is finished
  function* draft(s, r) {
    const u = s.lead ? placeUnder(s.frame, s.x + s.lead[0] * 0.25 * r, s.z + s.lead[1] * 0.25 * r) : s.u, next = { u, r, half: MARGIN * r, frame: northUp(s.globe, u), look: s.look };
    const { rgba } = yield* survey({ field: s.field, frame: next.frame, half: next.half, palette: paletteFor(s.skins()), land: s.land });
    next.ground = canvas(N); const c = next.ground.getContext('2d'), d = c.createImageData(N, N); d.data.set(rgba); c.putImageData(d, 0, 0); yield* ink(next);
  }
  function* ink(on) {
    yield; const s = now, page = canvas(SHEET), c = page.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(on.ground, 0, 0, SHEET, SHEET);
    if (s.town) yield* inkTown(c, on, s.town); if (s.city) yield* inkCity(c, on, s.city);
    sheet = { ...on, page, ink: s.ink }; inkT = 1; drawn = ''; type = clamp(9.5 * W / (el.clientWidth || 176), 18, 26);      // (about 9.5 px on the screen, also on a phone)
  }
  function work(ms) { const t = performance.now(); do if (job.run.next().done) { job = null; return; } while (performance.now() - t < ms); }
  function draw(s) {
    const k = RIM / shown, b = sheet && bearings(sheet.frame, s.u, s.ahead), north = bearings(b ? sheet.frame : northUp(s.globe, s.u), s.u, s.ahead), marks = s.marks(), sign = `${b ? `${(b.x * k).toFixed(1)},${(b.z * k).toFixed(1)}` : ''}|${(north.look - north.north).toFixed(3)}|${shown.toFixed(1)}|${marks.map((m) => `${m.what}${(m.m * k).toFixed(0)},${m.left.toFixed(2)}`)}`;
    if (sign === drawn) return; drawn = sign;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, W); x.translate(MID, MID); x.save(); x.beginPath(); x.arc(0, 0, RIM, 0, 7); x.clip();
    x.fillStyle = s.back; x.fillRect(-MID, -MID, W, W);
    if (b) { x.save(); x.rotate(-b.look); x.scale(k, k); x.translate(-b.x, -b.z); x.drawImage(sheet.page, -sheet.half, -sheet.half, 2 * sheet.half, 2 * sheet.half); x.restore(); }
    if (s.deck) { const d = markAt({ what: 'ship', ...s.deck }, 1e9, 1e9 * k); x.fillStyle = '#8d949e'; x.strokeStyle = '#ffd35a'; x.lineWidth = 3; x.beginPath(); x.arc(d.x, d.y, Math.max(4, s.deck.r * k), 0, 7); x.fill(); x.stroke(); }
    x.restore();
    x.lineWidth = 5; x.strokeStyle = 'rgba(8,12,20,.75)'; x.beginPath(); x.arc(0, 0, RIM, 0, 7); x.stroke(); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.arc(0, 0, RIM + 1, 0, 7); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const fit = (t, X, Y, size) => { x.font = FONT(size); const w = x.measureText(t).width / 2, lim = Math.sqrt(Math.max(0, (RIM - 6) ** 2 - Y * Y)) - w; return [lim > 0 ? clamp(X, -lim, lim) : 0, w]; };
    const write = (t, X, Y, size) => { [X] = fit(t, X, Y, size); x.lineWidth = 5; x.strokeStyle = 'rgba(8,12,20,.85)'; x.strokeText(t, X, Y); x.fillStyle = '#fff'; x.fillText(t, X, Y); };
    const names = [];
    for (const m of marks) {
      const p = markAt(m, shown, RIM - 12); if (!p || (m.what === 'sight' && shown > 4000) || (m.what === 'town' && p.out && shown < 400)) continue; x.save(); x.translate(p.x, p.y); if (m.what === 'rover' && m.turn !== undefined) x.rotate(m.turn);
      if (p.out) x.scale(0.8, 0.8); x.beginPath(); SHAPES[m.what](x); x.lineWidth = 4; x.strokeStyle = 'rgba(8,12,20,.85)'; x.stroke(); x.fill(); x.restore();
      if (p.out && m.what !== 'visitor') names.push([m.what === 'ship' ? -1 : m.m, m.name ?? far(m.m), p.x * 0.8, p.y * 0.86]); else if (NAMED.has(m.what) && m.name && !p.out) names.push([m.m, m.name, p.x, p.y + (p.y > 90 ? -24 : 24)]);
    }
    // the names, the nearest first, as far as there is room for them (not over the scale and oneself)
    const taken = [[-60, 96, 60, 130], [-14, -16, 14, 14]]; names.sort((a, b) => a[0] - b[0]);
    for (const [, t, X, Y] of names) {
      const [cx, w] = fit(t, X, Y, type), b = [cx - w, Y - 0.6 * type, cx + w, Y + 0.6 * type]; if (w > 140 || taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; taken.push(b); write(t, X, Y, type);
    }
    // oneself, north and the scale
    x.beginPath(); x.moveTo(0, -15); x.lineTo(11, 12); x.lineTo(0, 5); x.lineTo(-11, 12); x.closePath(); x.fillStyle = '#fff'; x.strokeStyle = '#0a1020'; x.lineWidth = 4; x.stroke(); x.fill();
    const a = north.north - north.look, X = Math.sin(a) * RIM, Y = -Math.cos(a) * RIM; x.beginPath(); x.arc(X, Y, 13, 0, 7); x.fillStyle = '#c8322b'; x.fill(); x.font = FONT(18, 700); x.fillStyle = '#fff'; x.fillText('N', X, Y + 1);
    const half = scaleBar(s.r), w = half * k; x.lineWidth = 6; x.strokeStyle = 'rgba(8,12,20,.85)'; const bar = () => { x.beginPath(); x.moveTo(-w / 2, 122); x.lineTo(w / 2, 122); x.stroke(); }; bar(); x.lineWidth = 3; x.strokeStyle = '#fff'; bar(); write(far(half), 0, 119 - 0.65 * type, type);
  }
  const map = {
    get sheet() { return sheet; }, get busy() { return !!job; }, get element() { return el; }, get shown() { return on; },
    hide() { show(false); },
    // another world: nothing of the last one stays
    clear() { sheet = job = world = now = null; shown = 0; drawn = ''; show(false); },
    // s: { world, field (null: no ground), frame, globe, u, ahead: places on the globe, x, z, lead: [x, z] where one is driving to or null,
    //   r: the scale, skins(): [{ id, colors }], land(u, h), look, ink: change them and the sheet is made or inked anew, town, city, deck, marks(), back }
    update(dt, s) {
      show(true); if (world !== s.world) { sheet = job = null; world = s.world; shown = s.r; drawn = ''; }
      shown += (s.r - shown) * Math.min(1, dt * 7); if (Math.abs(shown - s.r) < 0.004 * s.r) shown = s.r;
      if (s.field) {
        now = s; if (job && (job.r !== s.r || job.look !== s.look || (s.city && job.frame !== s.frame))) job = null;      // (a city's houses are counted in the frame)
        const p = !job && sheet && sheet.frame.at(s.u); inkT -= dt;
        if (!job && (!sheet || sheet.r !== s.r || sheet.look !== s.look || Math.hypot(p[0], p[2]) > 0.38 * s.r)) job = { r: s.r, look: s.look, frame: s.frame, run: draft(s, s.r) };
        else if (!job && sheet.ink !== s.ink && inkT <= 0) job = { r: s.r, look: s.look, frame: s.frame, run: ink(sheet) };
        if (job) work(sheet ? SLICE : 3 * SLICE);
      }
      if ((wait -= dt) > 0) return; wait = 0.03; draw(s);
    },
  };
  return map;
}
// a round length of about half a radius
export function scaleBar(r) { const t = 10 ** Math.floor(Math.log10(r * 0.75)); return [5, 2, 1].find((k) => k * t <= r * 0.75) * t; }
