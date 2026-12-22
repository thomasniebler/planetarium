// Summits: the highest point in every square of a mountain range (mountains.js), the same one for everybody. The names of
// made-up mountains are made up as well; on the Earth's measured ground the real ones stand in the place's own list.
import * as THREE from 'three';
import { hash } from './noise.js';
import { FACES, faceOf, onFace } from './frame.js';
import { boilK, num, C } from './texts.js';

const CELL = 7000;
const NAMES = ['Monte Carbonara', 'Mount Regret', 'Piz Kneecap', 'Leftover Peak', 'Mount Almost', 'The Big Toe', 'Snack Point', 'Mount Wrong Turn', 'Piz Pistachio', 'Mount Monday', 'The Molar', 'Aiguille du Cramp', 'Mount Are-We-There-Yet', 'Dunning Peak', 'Kruger Peak',
  'Cima Tiramisu', 'Mount Low Battery', 'The Unpaid Intern', 'Mount Do-Not-Look-Down', 'Schnitzelhorn', 'Muesli Spitze', 'Mount Second Breakfast', 'The Awkward Silence', 'Mount Forty-Two', 'Peak Bureaucracy', 'Blisterhorn', 'Mount No Signal', 'Piz Buffet', 'The Lost Mitten',
  'Mount Misunderstanding', 'Cable Car Pending', 'Mount Whose Idea Was This', 'The Sleeping Accountant', 'Nose of the Surveyor', 'Mount Tupperware', 'Pretzel Needle', 'Grand Oops', 'Mount Hold My Beer', 'The Damp Sock', 'Mount Terms and Conditions'];
const BOOK = ['“Nice view. Two stars. No kiosk.”', '“We were promised a cable car.”', '“Took the wrong mountain. Staying anyway.”', '“Whoever finds my left glove: keep it, I have given up.”', '“Lunch was a mistake.”', '“First!” (crossed out) “Second!”', '“The way up is optional. The way down is a matter of time.”',
  '“Forgot what I came up here for.”', '“My knees would like to speak to the management.”', '“Echo tested. It disagreed with me.”', '“Dear diary, it was up again today.”', '“Bring your own oxygen, they said. I thought they were joking.”'];

const place = (f, R, X, Z, out = [0, 0, 0]) => {
  const F = FACES[f], e = Math.tan(X / R), n = Math.tan(-Z / R); for (let k = 0; k < 3; k++) out[k] = F.c[k] + e * F.e[k] + n * F.n[k];
  const l = Math.hypot(...out); for (let k = 0; k < 3; k++) out[k] /= l; return out;
};
// the summit in one square of a face: { id, u, m: height above the bare globe, name } or null
export function summitIn(field, f, i, j, S = CELL) {
  const R = field.R, u = [0, 0, 0]; if (field.range(place(f, R, (i + 0.5) * S, (j + 0.5) * S, u)) < 0.35) return null;
  let bx = 0, bz = 0, m = -Infinity; const n = 20;
  const look = (x, z, cell) => { const h = field.height(place(f, R, x, z, u), cell); if (h > m) { m = h; bx = x; bz = z; } };
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) look((i + (a + 0.5) / n) * S, (j + (b + 0.5) / n) * S, S / n / 2.5);
  for (let d = S / n / 2; d > 0.4; d *= 0.6) { const x = bx, z = bz; m = -Infinity; look(x, z, 0); for (let k = 0; k < 8; k++) look(x + d * Math.cos(k * 0.785), z + d * Math.sin(k * 0.785), 0); }
  if (bx < i * S || bz < j * S || bx >= (i + 1) * S || bz >= (j + 1) * S) return null;        // it goes on rising next door
  const at = place(f, R, bx, bz); if (field.range(at) < 0.4 || (field.water(at) ?? -1e9) > m - 200) return null;
  const s = Math.round(field.p.seed) + 1009 * f; return { id: `${f}/${i}/${j}`, u: at, m, name: NAMES[Math.floor(hash(i, j, s + 77) * NAMES.length)], made: true, page: Math.floor(hash(i, j, s + 78) * BOOK.length) };
}
// the squares round a place, nearest first
export function squaresNear(u, R, reach, S = CELL) {
  const f = faceOf(u), st = onFace(f, u), X = Math.atan(st[0]) * R, Z = -Math.atan(st[1]) * R, lim = Math.PI / 4 * R, k = Math.ceil(reach / S), a = Math.floor(X / S), b = Math.floor(Z / S), out = [];
  for (let i = a - k; i <= a + k; i++) for (let j = b - k; j <= b + k; j++) {
    const x = (i + 0.5) * S, z = (j + 0.5) * S; if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
    const d = Math.hypot(x - X, z - Z); if (d < reach + 0.71 * S) out.push([f, i, j, d]);
  }
  return out.sort((p, q) => p[3] - q[3]);
}
// The highest mountain in reach (a planet's own scale at most), and a place at its foot with a view of it:
// { summit, u } or null. load(u): brings the fine map round a place
export function findMountain(field, u, load = () => {}) {
  const R = field.R, v = [0, 0, 0]; let best = null;
  // where there is a range at all: ever wider rings round u
  const e = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]], l = Math.hypot(...x), y = [0, 1, 2].map((k) => (u[(k + 1) % 3] * x[(k + 2) % 3] - u[(k + 2) % 3] * x[(k + 1) % 3]) / l);
  const spots = [];
  for (let r = 0; r < 2.6; r = r * 1.12 + 9000 / R) for (let k = 0; k < (r ? 24 : 1); k++) {
    const a = k / 24 * 6.2832 + r * 40, s = Math.sin(r), c = Math.cos(r); for (let q = 0; q < 3; q++) v[q] = u[q] * c + s * (x[q] / l * Math.cos(a) + y[q] * Math.sin(a));
    const g = field.range(v); if (g > 0.6) spots.push({ u: [...v], r, g: g - 0.25 * r });
  }
  spots.sort((a, b) => b.g - a.g);
  for (const s of spots.slice(0, 6)) {
    load(s.u);
    for (const [f, i, j] of squaresNear(s.u, R, 6000)) { const t = summitIn(field, f, i, j); if (t && (!best || t.m > best.m)) best = t; }
    if (best) break;
  }
  if (!best) return null;
  return { summit: best, u: footOf(field, best.u) };
}
// a fairly level spot 2.4 to 6.5 km from a summit from where one looks up at it
export function footOf(field, top) {
  const R = field.R, f = faceOf(top), st = onFace(f, top), X = Math.atan(st[0]) * R, Z = -Math.atan(st[1]) * R, h0 = field.height(top), h = (x, z) => field.height(place(f, R, x, z), 12); let best = null;
  for (let d = 2400; d < 6600; d += 300) for (let k = 0; k < 36; k++) {
    const a = k / 36 * 6.2832, x = X + d * Math.cos(a), z = Z + d * Math.sin(a), y = h(x, z), u = place(f, R, x, z); if ((field.water(u) ?? -1e9) > y - 8) continue;
    const steep = Math.max(Math.abs(h(x + 40, z) - y), Math.abs(h(x - 40, z) - y), Math.abs(h(x, z + 40) - y), Math.abs(h(x, z - 40) - y)) / 40, up = (h0 - y) / d; let hidden = 0;
    for (let t = 0.1; t < 0.95; t += 0.1) hidden = Math.max(hidden, h(x + (X - x) * t, z + (Z - z) * t) - y - (h0 - y) * t);
    const score = up * Math.min(1.6, d / 2400) - 2.2 * Math.max(0, steep - 0.12) - hidden / 150; if (!best || score > best.score) best = { score, u };
  }
  return best?.u ?? top;
}

// ---- up there --------------------------------------------------------------------------------------------------------------
// A cross of iron as they stand on the peaks of the Alps, 3.5 m high, with a tin box for the book
export function createCross() {
  const g = new THREE.Group(), iron = new THREE.MeshPhongMaterial({ color: 0x4a4f55, specular: 0x555555, shininess: 40 }), stone = new THREE.MeshPhongMaterial({ color: 0x777470, specular: 0x111111 });
  const bar = (w, h, d, x, y, z, m = iron) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  for (const s of [-0.09, 0.09]) { bar(0.05, 3.5, 0.05, s, 1.75, 0); bar(1.9, 0.05, 0.05, 0, 2.6 + s, 0); }
  for (let y = 0.35; y < 3.5; y += 0.35) bar(0.2, 0.03, 0.03, 0, y, 0).rotation.z = y % 0.7 > 0.3 ? 0.7 : -0.7;
  bar(0.3, 0.2, 0.14, 0, 1.15, 0.12, new THREE.MeshPhongMaterial({ color: 0x8a1c14, shininess: 60 }));
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.16 + 0.045 * i, o = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 - 0.006 * i, 0), stone); o.position.set(r * Math.cos(a), 0.12, r * Math.sin(a)); o.rotation.set(i, i * 2, 0); o.scale.y = 0.7; o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}
// what there is to say on a summit. h: m above the ground the pressure is given for
export function summitText(spec, s) {
  const bar = spec.pressureBar * Math.exp(-s.m * 0.029 * spec.g / (8.314 * Math.max(60, spec.tempK))), eggs = bar > 0.01 ? ` Water boils at ${C(boilK(bar))} °C up here.` : '';
  return `${s.name}${s.made ? ' (invented)' : ''}, ${num(Math.round(s.m))} m.${eggs} The last entry in the summit book: ${BOOK[s.page ?? 0]}`;
}
