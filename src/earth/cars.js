// The cars of the Earth: a body lofted along its side view, and a drawing that is laid over it from the side, the front,
// the back and above, with windows, lamps, gaps, handles and wheels. Shapes are typical for their class; the makes are invented.
import * as THREE from 'three';
import { toCreasedNormals, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_NOISE, patchMaterial } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { SHAPES } from './shapes.js';

const lerp = (a, b, t) => a + (b - a) * t;
// a line through points, its corners rounded off over r metres
const raw = (k, z) => { if (z <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (z <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (z - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return k.at(-1)[1]; };
const at = (k, z, r = 0.07) => { let s = 0; for (let i = -3; i <= 3; i++) s += raw(k, z + r * i / 3); return s / 7; };

const TALL = 2.14, WIDE = 2.1;                                                     // m that the drawing covers: height, width
const chart = (S) => { const k = 170 / 1024; return { k, side: (z, y) => [(z + S.L / 2 + 0.05) * k, (TALL - y) * k], front: (x, y) => [(WIDE / 2 + x) * k, (TALL * 2 - y) * k], rear: (x, y) => [(WIDE * 1.5 - x + 0.02) * k, (TALL * 2 - y) * k], top: (x, z) => [(z + S.L / 2 + 0.05) * k, (TALL * 2 + 0.03 + x) * k], black: () => [1016 / 1024, 1016 / 1024] }; };
const RIM = { x: 868 / 1024, y: 548 / 1024, r: 148 / 1024 };

export function carShape(kind, far = false) {
  const S = SHAPES[kind], C = chart(S), P = [], U = [], R = [], half = S.L / 2, reach = S.r * 1.14, zs = new Set();
  for (const s of far ? [0, 0.06, 0.2] : [0, 0.015, 0.045, 0.09, 0.16]) { zs.add(-half + s); zs.add(half - s); }
  const n = far ? 13 : 34; for (let i = 1; i < n; i++) { const z = -half + 0.2 + (S.L - 0.4) * i / n; if (!S.axles.some((a) => Math.abs(z - a) < reach + 0.04)) zs.add(z); }
  for (const a of S.axles) { const m = far ? 6 : 14; for (let i = 0; i <= m; i++) zs.add(a - reach * Math.cos(Math.PI * i / m)); zs.add(a - reach - 0.004); zs.add(a + reach + 0.004); }
  const rings = [...zs].filter((z) => Math.abs(z) <= half).sort((a, b) => a - b).map((z) => {
    const end = Math.max(0, Math.abs(z) - (half - 0.16)) / 0.16, w = at(S.wide, z, 0.03) * S.W / 2, y0 = S.low + 0.13 * end * end, b = at(S.belt, z), T = Math.max(b + 0.05, at(S.top, z, 0.05)), h = T - b, cab = Math.min(1, h / 0.42), inn = lerp(0.955, S.roofIn, cab);
    let y1 = y0; for (const a of S.axles) { const d = Math.abs(z - a); if (d <= reach) y1 = Math.max(y1, S.r + Math.sqrt(reach * reach - d * d)); } const wi = Math.max(0.1, S.W / 2 - 0.36), side = (y) => { const t = (y - S.low) / (b - S.low); return w * (0.955 + 0.045 * Math.sin(Math.PI * Math.min(1, 0.18 + 0.75 * t)) - 0.02 * Math.max(0, t - 0.86) / 0.14); }, X = Math.max(y1 + 0.01, 0), up = (f) => lerp(X, b, f), x0 = side(b) * 0.985, tw = w * inn;
    const c = [[0, y0], [Math.min(wi, w * 0.9), y0], [Math.min(wi, w * 0.9), y1], [side(y1) - 0.02, y1], [side(X), X], ...[0.25, 0.5, 0.72, 0.86, 0.95].map((f) => [side(up(f)), up(f)]), [x0, b], ...[0.3, 0.6, 0.84].map((f) => [lerp(x0, tw, f) + 0.012 * Math.sin(Math.PI * f), b + h * f * 0.98]), [tw * 0.955, b + h * 0.945], [tw * 0.87, b + h * 0.985], [tw * 0.7, T - 0.004 * cab], [tw * 0.35, T + 0.008], [0, T + 0.012]];
    return { z, c };
  });
  const m = rings[0].c.length, A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), put = (q, uv) => { for (const p of q) P.push(...p); for (const u of uv) { U.push(...u); R.push(0, 0, 0); } };
  const tri = (a, b, c, row) => {
    if (row === -1) { put([a, b, c], [0, 0, 0].map(C.black)); return; } N.crossVectors(A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), B.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])); if (N.lengthSq() < 1e-14) return; N.normalize();
    const view = Math.abs(N.z) > 0.6 ? (N.z > 0 ? 'front' : 'rear') : row >= 14 ? 'top' : 'side'; put([a, b, c], [a, b, c].map((p) => (view === 'side' ? C.side(p[2], p[1]) : view === 'top' ? C.top(Math.abs(p[0]), p[2]) : C[view](p[0], p[1]))));
  };
  for (const s of [1, -1]) {
    const q = (i, j) => [s * rings[i].c[j][0], rings[i].c[j][1], rings[i].z], face = (a, b, c, d, row) => { if (s > 0) { tri(a, b, c, row); tri(a, c, d, row); } else { tri(a, c, b, row); tri(a, d, c, row); } };
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < m; j++) face(q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j), j < 3 ? -1 : j);
    for (const [i, d] of [[0, -1], [rings.length - 1, 1]]) for (let j = 1; j + 1 < m; j++) { const o = [0, q(i, j)[1], rings[i].z], u = [0, q(i, j + 1)[1], rings[i].z], a = q(i, j), b = q(i, j + 1); if ((d > 0) === (s > 0)) { tri(o, a, b, j); tri(o, b, u, j); } else { tri(o, b, a, j); tri(o, u, b, j); } }
  }
  // mirrors: a rounded shell with a dark foot
  const zm = S.side[0][0] - 0.12, ym = at(S.belt, zm) + (S.box ? 0.24 : 0.12), xm = at(S.wide, zm) * S.W / 2 * 0.96, ball = new THREE.SphereGeometry(1, far ? 6 : 12, far ? 4 : 8).toNonIndexed().attributes.position;
  for (const s of [1, -1]) for (let i = 0; i < ball.count; i++) { const x = ball.getX(i), y = ball.getY(i), z = ball.getZ(i), f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.7); P.push(s * (xm + 0.11) + 0.115 * f(x), ym + (S.box ? 0.15 : 0.075) * f(y), zm + 0.07 * (z < 0 ? Math.max(-0.45, f(z)) : f(z))); U.push(...(z < -0.3 || y < -0.75 ? C.black() : C.side(0, 0.62))); R.push(0, 0, 0); }
  if (S.rails && !far) for (const s of [1, -1]) for (let i = 0, k = 10, z0 = -half * 0.74, z1 = 0.12; i < k; i++) { const p = (t, d, e) => { const z = lerp(z0, z1, t), l = t < 0.001 || t > 0.999 ? 0 : 1, T = at(S.top, z, 0.05); return [s * (S.W / 2 * S.roofIn * 0.86 + d * 0.018), T + (l ? 0.055 : -0.03) + e * 0.014, z]; }, a = i / k, b = (i + 1) / k; for (const [d, e, D, E] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { const [u, v, w, x] = [p(a, s * d, e), p(a, s * D, E), p(b, s * D, E), p(b, s * d, e)]; for (const t of s > 0 ? [u, v, w, u, w, x] : [u, w, v, u, x, w]) { P.push(...t); U.push(...C.black()); R.push(0, 0, 0); } } }
  // wheels: tread, shoulder, wall, and a dished face
  const seg = far ? 9 : 28;
  for (const a of S.axles) for (const s of [1, -1]) {
    const x = s * (S.W / 2 - 0.125), prof = [[-0.11, 0.9], [-0.105, 1], [0.075, 1], [0.1, 0.965], [0.112, 0.86], [0.104, 0.72], [0.085, 0.69], [0.055, 0.45], [0.07, 0.16], [0.072, 0]];
    for (let j = far ? 1 : 0; j + 1 < prof.length; j++) for (let k = 0; k < seg; k++) {
      const v = (i, t) => { const g = t / seg * Math.PI * 2, [d, q] = prof[i]; return { p: [x + s * d, S.r + Math.sin(g) * q * S.r, a + Math.cos(g) * q * S.r], u: d < 0.09 && i < 3 ? [RIM.x + 0.97 * RIM.r, RIM.y] : [RIM.x + Math.cos(g) * q * RIM.r, RIM.y + Math.sin(g) * q * RIM.r] }; };
      const q = [v(j, k), v(j, k + 1), v(j + 1, k + 1), v(j + 1, k)]; for (const o of (s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3])) { P.push(...q[o].p); U.push(...q[o].u); R.push(S.r, S.r, a); }
    }
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g = toCreasedNormals(g, 0.62); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aWheel', new THREE.Float32BufferAttribute(R, 3));
  return mergeVertices(g, 1e-4);
}

// The drawing. Two pictures: colour (clear where the paint shows) and stuff (red: roughness, green: tail lamps, blue: headlamps)
function draw(kind, size) {
  const S = SHAPES[kind], C = chart(S), make = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.scale(n, n); g.lineJoin = g.lineCap = 'round'; return g; }, a = make(size), b = make(size / 2), half = S.L / 2, mm = C.k / 1000;
  b.fillStyle = 'rgb(56,0,0)'; b.fillRect(0, 0, 1, 1);
  const path = (view, pts, round = 0) => { const p = new Path2D(), q = pts.map(([u, v]) => C[view](u, v)); if (!round) { q.forEach((t, i) => (i ? p.lineTo(...t) : p.moveTo(...t))); p.closePath(); return p; } const r = round * mm, n = q.length; const mid = [(q[0][0] + q[n - 1][0]) / 2, (q[0][1] + q[n - 1][1]) / 2]; p.moveTo(...mid); for (let i = 0; i < n; i++) p.arcTo(...q[i], ...q[(i + 1) % n], r); p.closePath(); return p; };
  const fill = (p, color, stuff) => { a.fillStyle = color; a.fill(p); if (stuff) { b.fillStyle = `rgb(${stuff})`; b.fill(p); } }, line = (view, pts, w, color = 'rgba(0,0,0,0.8)') => { a.strokeStyle = color; a.lineWidth = w * mm; a.beginPath(); pts.forEach((q, i) => { const t = C[view](...q); if (i) a.lineTo(...t); else a.moveTo(...t); }); a.stroke(); };
  const mirror = (view, pts, ...o) => { for (const s of [1, -1]) fill(path(view, pts.map(([x, y]) => [s * x, y]), o[2]), o[0], o[1]); }, PLASTIC = '#151617', GLASS = '#0c1012', gloss = '20,0,0', dull = '190,0,0';
  const glass = (view, pts, round, inside) => { const p = path(view, pts, round); fill(p, GLASS, gloss); a.save(); a.clip(p); inside?.(); a.restore(); };
  // ---- from the side
  const sill = S.clad ? 0.42 : 0.29; fill(path('side', [[-half, 0.1], [half, 0.1], [half, sill], [-half, sill]]), PLASTIC, dull);
  for (const z of S.axles) { const [x, y] = C.side(z, S.r); a.fillStyle = S.clad ? PLASTIC : 'rgba(0,0,0,0.55)'; b.fillStyle = `rgb(${dull})`; for (const g of S.clad ? [a, b] : [a]) { g.beginPath(); g.arc(x, y, S.r * (S.clad ? 1.36 : 1.17) * C.k, 0, 7); g.fill(); } }
  const seat = (z, y) => { a.fillStyle = 'rgba(70,74,78,0.5)'; const [u, v] = C.side(z, y); a.beginPath(); a.roundRect(u - 0.12 * C.k, v - 0.02 * C.k, 0.24 * C.k, 0.5 * C.k, 0.05 * C.k); a.fill(); a.beginPath(); a.roundRect(u - 0.07 * C.k, v - 0.16 * C.k, 0.14 * C.k, 0.12 * C.k, 0.04 * C.k); a.fill(); };
  const low = S.side[0][1], grow = S.side.map(([z, y]) => [z + (z > -0.3 ? 0.025 : -0.03), y + (y > low + 0.2 ? 0.02 : -0.022)]); fill(path('side', grow, 40), PLASTIC, '60,0,0');
  glass('side', S.side, 36, () => { for (const z of S.box ? [1.12] : [0.02, -0.95]) seat(z, low + 0.2); a.fillStyle = 'rgba(150,175,190,0.10)'; a.fill(path('side', [[0.6, 2], [0.2, 2], [-0.5, 0.8], [0, 0.8]])); });
  for (const [z, w] of S.posts) fill(path('side', [[z - w, 0.95], [z + w, 0.95], [z + w, 1.62], [z - w, 1.62]].map(([u, v]) => [u, Math.min(v, (S.side[2][1] + 0.01))]).map(([u, v]) => [u, Math.max(v, low - 0.0)])), '#0a0b0c', '60,0,0');
  const y0 = sill + 0.02, [d0, d1, d2] = S.doors, ar = S.axles[0] + S.r * 1.14, af = S.axles[1] - S.r * 1.14;
  line('side', [[d0, low + 0.0], [Math.min(d0, af - 0.02), low - 0.2], [Math.min(d0 - 0.02, af - 0.05), y0], [d1, y0], [d1, low]], 7);
  if (S.box) { line('side', [[d1 - 0.03, y0], [d2, y0], [d2, 1.86], [d1 - 0.03, 1.86], [d1 - 0.03, y0]], 8); line('side', [[d2, 1.02], [-half + 0.25, 1.02]], 14, 'rgba(0,0,0,0.65)'); line('side', [[half - 0.9, 0.62], [-half, 0.62]], 34, PLASTIC); } else line('side', [[d1, y0], [ar + 0.06, y0], [ar + 0.03, S.r * 2 - 0.02], [d2 + 0.08, low - 0.16], [d2, low + 0.03]], 7);
  line('side', [[S.box ? d1 : -half + 0.3, sill + 0.13], [af - 0.02, sill + 0.1]], 16, 'rgba(0,0,0,0.16)'); line('side', [[-half + 0.2, low - 0.115], [half - 0.55, low - 0.17]], 11, 'rgba(0,0,0,0.2)'); line('side', [[-half + 0.2, low - 0.098], [half - 0.55, low - 0.153]], 9, 'rgba(255,255,255,0.13)');
  for (const z of [d1 + 0.12, S.box ? d1 - 0.2 : d2 + 0.16]) { const y = low - 0.1; line('side', [[z, y - 0.012], [z + 0.17, y - 0.012]], 34, 'rgba(0,0,0,0.35)'); line('side', [[z, y], [z + 0.17, y]], 20, 'rgba(255,255,255,0.22)'); }
  { const z = half - 0.52; line('side', [[z, low - 0.16], [z + 0.04, S.r * 2 - 0.06]], 7); line('side', [[-half + 0.46, low - 0.2], [-half + 0.42, S.r + 0.1]], 7); const [u, v] = C.side(-half + 0.7, low - 0.14); a.strokeStyle = 'rgba(0,0,0,0.6)'; a.lineWidth = 6 * mm; a.beginPath(); a.roundRect(u - 0.08 * C.k, v - 0.08 * C.k, 0.16 * C.k, 0.16 * C.k, 0.03 * C.k); a.stroke(); }
  // ---- lamps: they run round the corner, so front (or back) and side get the same heights
  const nose = at(S.belt, half - 0.02) , yh = nose + (S.box ? 0.02 : 0.03), head = [[0.98, yh + 0.045], [0.5, yh + 0.005], [0.47, yh - 0.07], [0.62, yh - 0.105], [0.98, yh - 0.075]];
  const lampIn = (view, at_) => { for (const [u, v] of at_) { const [x, y] = C[view](u, v), r = 0.042 * C.k; const g = a.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#f4f8ff'); g.addColorStop(0.45, '#aeb8c2'); g.addColorStop(1, '#30363c'); a.fillStyle = g; a.beginPath(); a.arc(x, y, r, 0, 7); a.fill(); b.fillStyle = 'rgb(18,0,255)'; b.beginPath(); b.arc(x, y, r, 0, 7); b.fill(); } };
  mirror('front', head, '#59626a', '16,0,40', 25); lampIn('front', [[0.72, yh - 0.03], [-0.72, yh - 0.03], [0.58, yh - 0.045], [-0.58, yh - 0.045]]); for (const s of [1, -1]) line('front', [[s * 0.5, yh - 0.072], [s * 0.64, yh - 0.095], [s * 0.95, yh - 0.066]], 11, '#eef4ff');
  fill(path('side', [[half + 0.04, yh + 0.04], [half - 0.34, yh + 0.075], [half - 0.22, yh - 0.05], [half + 0.04, yh - 0.09]], 25), '#59626a', '16,0,30');
  // the face: grille, air intake, plate, badge that belongs to nobody
  const gy = yh - 0.03; fill(path('front', [[-0.44, gy + 0.035], [0.44, gy + 0.035], [0.4, gy - 0.07], [-0.4, gy - 0.07]], 25), '#08090a', '90,0,0'); for (let k = 0; k < 4; k++) line('front', [[-0.42, gy + 0.02 - k * 0.026], [0.42, gy + 0.02 - k * 0.026]], 5, 'rgba(150,156,162,0.55)'); { const [x, y] = C.front(0, gy - 0.015); a.fillStyle = '#c9cdd0'; a.beginPath(); a.arc(x, y, 0.045 * C.k, 0, 7); a.fill(); a.fillStyle = '#23282c'; a.beginPath(); a.arc(x, y, 0.034 * C.k, 0, 7); a.fill(); a.fillStyle = '#c9cdd0'; a.fillRect(x - 0.03 * C.k, y - 0.005 * C.k, 0.06 * C.k, 0.01 * C.k); }
  const inY = S.low + 0.23; fill(path('front', [[-0.66, inY], [0.66, inY], [0.76, S.low + 0.06], [-0.76, S.low + 0.06]], 30), '#0a0b0c', dull); for (let k = 0; k < 4; k++) line('front', [[-0.62, inY - 0.03 - k * 0.03], [0.62, inY - 0.03 - k * 0.03]], 4, 'rgba(120,124,128,0.4)'); fill(path('front', [[-1.05, S.low + 0.06], [1.05, S.low + 0.06], [1.05, 0], [-1.05, 0]]), PLASTIC, dull); mirror('front', [[0.72, inY + 0.03], [0.9, inY + 0.05], [0.92, inY - 0.09], [0.78, inY - 0.1]], '#0d0e0f', dull, 20); line('front', [[-0.95, yh + 0.055], [-0.45, yh + 0.045], [0.45, yh + 0.045], [0.95, yh + 0.055]], 7);
  const plate = (view, y) => { const [x, v] = C[view](0, y), w = 0.52 * C.k, h = 0.11 * C.k; a.fillStyle = '#f2f3f0'; a.fillRect(x - w / 2, v - h / 2, w, h); a.fillStyle = '#123c9c'; a.fillRect(x - w / 2, v - h / 2, w * 0.085, h); a.strokeStyle = '#111'; a.lineWidth = 5 * mm; a.strokeRect(x - w / 2, v - h / 2, w, h); a.fillStyle = '#111'; a.textAlign = 'center'; a.textBaseline = 'middle'; a.save(); a.translate(x + w * 0.04, v + h * 0.06); a.scale(0.78 * h / 40, h / 40); a.font = 'bold 36px Arial, sans-serif'; a.fillText(S.plate, 0, 0); a.restore(); b.fillStyle = 'rgb(110,0,0)'; b.fillRect(x - w / 2, v - h / 2, w, h); };
  plate('front', S.low + 0.29);
  // ---- the back
  const tail = at(S.belt, -half + 0.05), yt = S.box ? 1.18 : tail - 0.05; fill(path('rear', [[-1.05, S.low + 0.2], [1.05, S.low + 0.2], [1.05, 0], [-1.05, 0]]), PLASTIC, dull);
  if (S.box) { mirror('rear', [[0.8, 1.42], [0.96, 1.42], [0.97, 0.98], [0.82, 0.98]], '#6d0806', '30,200,0', 20); mirror('rear', [[0.83, 1.13], [0.95, 1.13], [0.95, 1.05], [0.83, 1.05]], '#b9b3a8', '30,0,0', 12); for (const s of [1, -1]) glass('rear', [[s * 0.08, 1.72], [s * 0.72, 1.7], [s * 0.72, 1.22], [s * 0.08, 1.22]], 40); line('rear', [[0, 0.45], [0, 1.9]], 9); fill(path('side', [[-half - 0.04, 1.42], [-half + 0.07, 1.42], [-half + 0.07, 0.98], [-half - 0.04, 0.98]]), '#6d0806', '30,200,0'); }
  else {
    mirror('rear', [[0.98, yt + 0.06], [0.46, yt + 0.02], [0.44, yt - 0.07], [0.7, yt - 0.1], [0.98, yt - 0.13]], '#6d0806', '26,150,0', 22); for (const s of [1, -1]) { line('rear', [[s * 0.5, yt - 0.02], [s * 0.92, yt + 0.015]], 24, '#e0190f'); line('rear', [[s * 0.76, yt - 0.075], [s * 0.93, yt - 0.09]], 26, '#c9bfae'); } fill(path('side', [[-half - 0.04, yt + 0.06], [-half + 0.3, yt + 0.045], [-half + 0.22, yt - 0.08], [-half - 0.04, yt - 0.13]], 25), '#6d0806', '26,150,0');
    const e = S.top.find(([z]) => z > -half + 0.1), yb = tail + 0.12, wt = S.W / 2 * S.roofIn; fill(path('rear', [[-wt * 0.98, e[1] + 0.035], [wt * 0.98, e[1] + 0.035], [wt * 1.02, e[1] - 0.025], [-wt * 1.02, e[1] - 0.025]]), '#0a0b0c', '60,0,0'); line('rear', [[-0.17, e[1] - 0.002], [0.17, e[1] - 0.002]], 16, '#9c0f0a');
    glass('rear', [[-wt * 0.94, e[1] - 0.03], [wt * 0.94, e[1] - 0.03], [wt * 1.08, yb], [-wt * 1.08, yb]], 50, () => { a.fillStyle = 'rgba(70,74,78,0.45)'; for (const x of [-0.42, 0, 0.42]) { const [u, v] = C.rear(x, yb + 0.12); a.beginPath(); a.roundRect(u - 0.1 * C.k, v, 0.2 * C.k, 0.2 * C.k, 0.04 * C.k); a.fill(); } for (let k = 0; k < 9; k++) line('rear', [[-0.6, yb + 0.03 + k * 0.03], [0.6, yb + 0.03 + k * 0.03]], 2.5, 'rgba(160,90,50,0.35)'); line('rear', [[0, yb + 0.01], [0.4, yb + 0.05]], 14, '#050505'); });
    line('rear', [[-0.72, yb - 0.03], [-0.7, yt - 0.14], [-0.62, S.low + 0.4], [0.62, S.low + 0.4], [0.7, yt - 0.14], [0.72, yb - 0.03]], 7); const [x, y] = C.rear(0, yt - 0.0); a.fillStyle = '#c9cdd0'; a.beginPath(); a.arc(x, y, 0.04 * C.k, 0, 7); a.fill(); mirror('rear', [[0.6, S.low + 0.24], [0.88, S.low + 0.25], [0.88, S.low + 0.21], [0.6, S.low + 0.21]], '#7a0c08', '40,40,0');
  }
  plate('rear', S.box ? 0.72 : yt - 0.17);
  // ---- from above: windscreen, bonnet, wipers (the van's screen is so steep that it counts as front)
  const cowl = S.top.findIndex(([z], i) => i > 3 && S.top[i][1] < S.top[i - 1][1] - 0.3), [zc] = S.top[cowl], [zr, yr] = S.top[cowl - 1], wr = S.W / 2 * S.roofIn * 0.93, wc = S.W / 2 * 0.86;
  const screen = (view, u, v) => { const X = [[-wr, u], [wr, u], [wc, v], [-wc, v]]; if (view === 'top') { glass('top', [[-0.03, zr + 0.03], [wr, zr + 0.03], [wc, zc - 0.03], [-0.03, zc - 0.03]], 0, () => { a.fillStyle = 'rgba(120,150,165,0.12)'; a.fill(path('top', [[-0.03, zr], [0.9, zr], [0.9, zr + 0.16], [-0.03, zr + 0.16]])); }); line('top', [[0.1, zc - 0.03], [0.62, zc - 0.05]], 16, '#040404'); } else glass(view, X, 50, () => line(view, [[-0.7, v + 0.03], [0.1, v + 0.05]], 18, '#040404')); };
  if (S.box) screen('front', yr - 0.03, S.top[cowl][1] + 0.05); else screen('top');
  fill(path('top', [[-0.03, zc - 0.03], [wc, zc - 0.03], [wc, zc + 0.05], [-0.03, zc + 0.05]]), '#0c0d0e', dull); line('top', [[S.W / 2 * 0.8, zc + 0.06], [S.W / 2 * 0.72, half - 0.2], [0, half - 0.1]], 8); line('top', [[0.42, zc + 0.12], [0.34, half - 0.22]], 12, 'rgba(0,0,0,0.14)'); line('top', [[0.445, zc + 0.12], [0.365, half - 0.22]], 10, 'rgba(255,255,255,0.10)');
  // ---- wheel and tyre
  { const { x, y, r } = RIM, disc = (g, q, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, q * r, 0, 7); g.fill(); }; disc(a, 1.04, '#0d0d0e'); disc(b, 1.04, 'rgb(215,0,0)'); a.strokeStyle = 'rgba(120,120,120,0.18)'; for (const q of [0.78, 0.9]) { a.lineWidth = 0.01 * r; a.beginPath(); a.arc(x, y, q * r, 0, 7); a.stroke(); } disc(a, 0.72, '#8d9195'); disc(b, 0.72, 'rgb(80,0,0)'); disc(a, 0.66, '#0b0c0d'); disc(a, 0.46, '#3c3e40'); disc(a, 0.24, '#0b0c0d');
    a.lineCap = 'butt'; for (let k = 0; k < 5; k++) for (const o of [-0.17, 0.17]) { const q = k / 5 * Math.PI * 2, u = q + o, l = (e, f) => [x + Math.cos(e) * f * r, y + Math.sin(e) * f * r]; a.strokeStyle = '#5c6063'; a.lineWidth = 0.105 * r; a.beginPath(); a.moveTo(...l(q + o * 0.6, 0.1)); a.lineTo(...l(u, 0.7)); a.stroke(); a.strokeStyle = '#a9adb0'; a.lineWidth = 0.07 * r; a.beginPath(); a.moveTo(...l(q + o * 0.6, 0.1)); a.lineTo(...l(u, 0.7)); a.stroke(); } disc(a, 0.17, '#9a9ea1'); disc(a, 0.1, '#33383c'); for (let k = 0; k < 5; k++) { const q = (k + 0.5) / 5 * Math.PI * 2; a.fillStyle = '#1a1c1e'; a.beginPath(); a.arc(x + Math.cos(q) * 0.135 * r, y + Math.sin(q) * 0.135 * r, 0.018 * r, 0, 7); a.fill(); } }
  for (const g of [a, b]) { g.fillStyle = g === a ? '#0b0c0d' : 'rgb(215,0,0)'; g.fillRect(1 - 24 / 1024, 1 - 24 / 1024, 1, 1); }
  return [a, b].map((g, i) => { const t = new THREE.CanvasTexture(g.canvas); t.flipY = false; t.anisotropy = 8; t.premultiplyAlpha = !i; t.colorSpace = i ? THREE.NoColorSpace : THREE.SRGBColorSpace; return t; });
}

// A dent (iDent: where it was hit, in the car's own metres, and how deep) pushes the sheet metal in and crumples it
export function carMaterial(kind, low, cloudU, uDay) {
  const plain = low || !Object.keys(cloudU).length, mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0 }), drawn = typeof document !== 'undefined', [map, stuff] = drawn ? draw(kind, low ? 512 : 1024) : [null, null];
  const u = { uDay, tCar: { value: map }, tStuff: { value: stuff }, ...(!plain && cloudU) }; mat.userData.dispose = () => { map?.dispose(); stuff?.dispose(); mat.dispose(); };
  patchMaterial(mat, `car${plain ? '-low' : ''}`, {
    uniforms: u,
    vertexPars: 'attribute vec3 aWheel; attribute vec3 iPaint, iSecond; attribute float iRoll; attribute vec4 iDent; varying vec3 vPaint, vWP; varying vec2 vCar; varying float vDark, vHurt;\n float crease(vec3 p) { return sin(p.x * 23.0 + p.y * 17.0) * sin(p.y * 29.0 - p.z * 19.0) + 0.5 * sin(p.z * 41.0 + p.x * 31.0); }',
    vertexNormal: 'float rc = 1.0, rs = 0.0; if (aWheel.x > 0.0) { rc = cos(iRoll / aWheel.x); rs = sin(iRoll / aWheel.x); objectNormal.yz = vec2(objectNormal.y * rc - objectNormal.z * rs, objectNormal.y * rs + objectNormal.z * rc); } float hurt = iDent.w > 0.0 && aWheel.x <= 0.0 ? smoothstep(0.35 + 2.0 * iDent.w, 0.1, distance(position, iDent.xyz)) : 0.0; objectNormal = normalize(objectNormal + hurt * 0.55 * vec3(crease(position), crease(position.yzx + 2.0), crease(position.zxy + 5.0)));',
    vertexBegin: 'if (aWheel.x > 0.0) { vec2 q = transformed.yz - aWheel.yz; transformed.yz = aWheel.yz + vec2(q.x * rc - q.y * rs, q.x * rs + q.y * rc); } else if (hurt > 0.0) { vec3 inward = normalize(vec3(0.0, 0.55, 0.0) - vec3(iDent.x, iDent.y, iDent.z)); transformed += hurt * iDent.w * (inward + 0.22 * vec3(crease(position), crease(position.yzx), crease(position.zxy))); } vPaint = iPaint; vDark = iSecond.x < 0.0 ? 0.0 : 1.0; vCar = uv; vHurt = hurt * min(1.0, iDent.w * 4.0);',
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')}${plain ? '' : CLOUD_GLSL} varying vec3 vPaint, vWP; varying vec2 vCar; varying float vDark, vHurt; uniform float uDay; uniform sampler2D tCar, tStuff;`,
    fragColor: `vec4 ink = texture2D(tCar, vCar); vec3 stuff = texture2D(tStuff, vCar).rgb; vec3 c = vPaint * (1.0 - ink.a) + ink.rgb; float rough = clamp(stuff.r, 0.05, 1.0), night = 1.0 - uDay;
      float scratch = vHurt * smoothstep(0.55, 0.8, 0.5 * svn(vCar * 90.0) + 0.3 * svn(vCar * vec2(700.0, 260.0)) + 0.2 * svn(vCar * vec2(300.0, 1500.0))); c = mix(c, vec3(0.2, 0.205, 0.21), 0.5 * scratch * (1.0 - ink.a)); rough = mix(rough, 0.6, vHurt * 0.6);
      vec3 glowV = vDark * (vec3(1.0, 0.92, 0.78) * stuff.b * (0.5 + 6.0 * night) + vec3(1.0, 0.03, 0.02) * stuff.g * (0.12 + 2.4 * night));
      diffuseColor.rgb = c;`,
    fragEmissive: 'totalEmissiveRadiance += glowV + diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * 0.07 * (1.0 - uDay);', ...(!plain && { sunVis: 'cloudSun(vWP)' }),
  });
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (sh) => { was(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;'); };
  return mat;
}
