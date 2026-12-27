// What the exhibition of finds is made of (trophies.js): pillars of shell limestone as they stand all over Würzburg, a glass bell on
// each, and under it a crystal on its rock, a sketchbook, a lantern or a piece of a ruin. All of it made here, nothing is loaded.
// Metres, y up; a thing stands on y = 0 and looks towards +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../surface/noise.js';
import { crystals, lump, stoneSheets } from './finds-view.js';

export const HIGH = 1.05, BELL = 0.634;       // of a pillar, and of the glass on it
const V = (x, y) => new THREE.Vector2(x, y);
// everything one material draws has to have the same attributes
export function part(g, colour = 0xffffff) {
  const o = g.index ? g.toNonIndexed() : g; if (o !== g) g.dispose(); for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k);
  const c = new THREE.Color(colour), a = new Float32Array(3 * o.attributes.position.count); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); return o;
}
// the picture of a surface lies on it in metres, whichever way the surface looks
export function metres(g, size) {
  const o = g.index ? g.toNonIndexed() : g; if (o !== g) g.dispose(); if (!o.attributes.normal) o.computeVertexNormals(); const p = o.attributes.position, n = o.attributes.normal, uv = new Float32Array(2 * p.count);
  for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); uv[2 * i] = (x > y && x > z ? p.getZ(i) : p.getX(i)) / size; uv[2 * i + 1] = (y >= x && y >= z ? p.getZ(i) : p.getY(i)) / size; }
  o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return o;
}
// a square body with cut corners along a profile [[half its width, height, cut], …], from below
function square(profile, close = true) {
  const ring = ([w, y, c]) => [[w - c, -w], [w, -w + c], [w, w - c], [w - c, w], [-w + c, w], [-w, w - c], [-w, -w + c], [-w + c, -w]].map(([x, z]) => [x, y, z]), pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d), rings = profile.map(ring);
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < 8; i++) { const k = (i + 1) % 8; quad(rings[j - 1][i], rings[j][i], rings[j][k], rings[j - 1][k]); }
  if (close) { const t = rings.at(-1), m = [0, t[0][1], 0]; for (let i = 0; i < 8; i++) pos.push(...m, ...t[(i + 1) % 8], ...t[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
// base with a step, shaft, and a moulded top. It goes a metre into the ground, for the slope
const PILLAR = [[0.36, -1, 0.012], [0.36, 0.12, 0.012], [0.348, 0.132, 0.012], [0.33, 0.14, 0.012], [0.315, 0.165, 0.016], [0.282, 0.19, 0.02], [0.272, 0.21, 0.03], [0.272, 0.9, 0.03], [0.282, 0.915, 0.02], [0.284, 0.93, 0.016], [0.3, 0.945, 0.014], [0.325, 0.962, 0.012], [0.332, 0.975, 0.012], [0.345, 0.978, 0.012], [0.35, 0.985, 0.01], [0.35, HIGH - 0.008, 0.01], [0.342, HIGH, 0.01]];
export const pillar = () => part(metres(square(PILLAR), 0.9));

// ---- pictures, painted once
const made = {};
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = (c, colour, tile) => { const t = new THREE.CanvasTexture(c); if (colour) t.colorSpace = THREE.SRGBColorSpace; if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
// shell limestone: warm grey, with pores, clouds and the edges of a great many shells. The second sheet is its height
export function limestone() {
  if (made.stone) return made.stone; const N = 512, r = rng(1410), [a, x] = canvas(N, N), [b, y] = canvas(N, N); x.fillStyle = '#a89e8c'; x.fillRect(0, 0, N, N); y.fillStyle = '#909090'; y.fillRect(0, 0, N, N);
  const all = (u, v, s, f) => { for (const du of u < s ? [0, N] : u > N - s ? [0, -N] : [0]) for (const dv of v < s ? [0, N] : v > N - s ? [0, -N] : [0]) f(u + du, v + dv); };      // (it has to go on over its edge)
  for (let i = 0; i < 90; i++) { const s = 30 + 90 * r(), l = r() < 0.5 ? '92,80,62' : '206,196,172', k = 0.05 + 0.08 * r(); all(r() * N, r() * N, s, (u, v) => { const g = x.createRadialGradient(u, v, 0, u, v, s); g.addColorStop(0, `rgba(${l},${k})`); g.addColorStop(1, `rgba(${l},0)`); x.fillStyle = g; x.fillRect(u - s, v - s, 2 * s, 2 * s); }); }
  for (let i = 0; i < 9000; i++) { const u = r() * N, v = r() * N, s = 0.5 + 1.3 * r(), d = r() < 0.55; x.fillStyle = d ? `rgba(66,56,42,${0.08 + 0.2 * r()})` : `rgba(226,218,198,${0.08 + 0.2 * r()})`; x.fillRect(u, v, s, s); y.fillStyle = d ? 'rgba(50,50,50,.25)' : 'rgba(200,200,200,.22)'; y.fillRect(u, v, s, s); }
  for (let i = 0; i < 260; i++) { const s = 4 + 13 * r(), t = r() * 0.7 - 0.35, bow = 0.5 + 0.9 * r(); all(r() * N, r() * N, s, (u, v) => { for (const [q, c] of [[x, `rgba(${r() < 0.6 ? '74,64,50' : '228,220,202'},.42)`], [y, 'rgba(20,20,20,.55)']]) { q.strokeStyle = c; q.lineWidth = 0.7 + s / 14; q.beginPath(); q.ellipse(u, v, s, s * 0.4, t, 0.2, 0.2 + bow * 2); q.stroke(); } }); }
  for (let i = 0; i < 150; i++) { const s = 0.8 + 2.4 * r() ** 2; all(r() * N, r() * N, s, (u, v) => { x.fillStyle = 'rgba(52,43,32,.6)'; y.fillStyle = 'rgba(0,0,0,.8)'; for (const q of [x, y]) { q.beginPath(); q.ellipse(u, v, s * 1.5, s, 0, 0, 7); q.fill(); } }); }
  return (made.stone = { map: texture(a, true, true), bump: texture(b, false, true) });
}
function timber() {
  if (made.wood) return made.wood; const r = rng(88), [c, x] = canvas(256, 512); x.fillStyle = '#6d5236'; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 420; i++) { const u = r() * 256, d = r() < 0.6, w = 0.5 + 1.8 * r(), k = r() * 6; x.strokeStyle = d ? `rgba(38,25,14,${0.12 + 0.3 * r()})` : `rgba(158,126,88,${0.1 + 0.22 * r()})`; x.lineWidth = w; x.beginPath(); for (let v = -8; v <= 520; v += 16) x.lineTo(u + 3 * Math.sin(v / 90 + k) + 1.2 * Math.sin(v / 31 + k), v); x.stroke(); }
  return (made.wood = texture(c, true, true));
}
// two open pages: somebody who cannot draw has met an animal nobody will believe
function pages() {
  if (made.pages) return made.pages; const r = rng(1859), [c, x] = canvas(1024, 704); x.fillStyle = '#e9dfc4'; x.fillRect(0, 0, 1024, 704);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(120,96,58,${0.03 + 0.05 * r()})`; x.fillRect(r() * 1024, r() * 704, 2 + 5 * r(), 1); }
  const g = x.createLinearGradient(430, 0, 594, 0); g.addColorStop(0, 'rgba(70,50,24,0)'); g.addColorStop(0.5, 'rgba(70,50,24,.55)'); g.addColorStop(1, 'rgba(70,50,24,0)'); x.fillStyle = g; x.fillRect(430, 0, 164, 704);
  x.strokeStyle = '#33404f'; x.lineCap = x.lineJoin = 'round';
  const pen = (w, pts, twice = true) => { for (let k = 0; k < (twice ? 2 : 1); k++) { x.lineWidth = w; x.beginPath(); pts.forEach(([u, v], i) => { const a = u + 3 * (r() - 0.5), b = v + 3 * (r() - 0.5); if (i) x.lineTo(a, b); else x.moveTo(a, b); }); x.stroke(); } };
  const round = (u, v, a, b, from = 0, to = 6.4) => Array.from({ length: 25 }, (_, i) => { const t = from + (to - from) * i / 24; return [u + a * Math.cos(t), v + b * Math.sin(t)]; });
  pen(5, round(255, 330, 130, 74)); pen(5, round(395, 215, 52, 42)); pen(5, [[345, 285], [368, 246]]); pen(5, [[372, 330], [424, 254]]);                            // body, head, neck
  for (const [u, k] of [[165, -14], [205, 6], [300, -4], [345, 14]]) pen(5, [[u, 392], [u + k, 452], [u, 508], [u + 26, 512]]); pen(5, [[128, 316], [84, 270], [78, 214], [104, 196]]);       // four legs, a tail
  pen(4, [[388, 174], [372, 120], [402, 92]]); x.fillStyle = '#e2a62c'; x.beginPath(); x.arc(408, 88, 21, 0, 7); x.fill(); pen(4, round(408, 88, 21, 21)); for (let i = 0; i < 8; i++) { const t = i * 0.785; pen(3, [[408 + 30 * Math.cos(t), 88 + 30 * Math.sin(t)], [408 + 44 * Math.cos(t), 88 + 44 * Math.sin(t)]], false); }      // its lantern
  x.fillStyle = '#33404f'; x.beginPath(); x.arc(412, 208, 7, 0, 7); x.fill(); pen(4, round(424, 226, 18, 10, 0.3, 2.4)); for (let i = 0; i < 26; i++) { const u = 160 + 190 * r(), v = 290 + 84 * r(); pen(2.5, [[u, v], [u + 14, v + 12]], false); }
  x.fillStyle = '#33404f'; x.font = 'italic 34px Georgia, serif'; for (const [t, u, v] of [['approx. 2 m', 160, 600], ['(it would not hold still)', 90, 645], ['Day 1', 600, 80], ['It glows. It hums.', 600, 140], ['It ate my other pencil.', 600, 190], ['Day 2', 600, 290], ['Tried to return pencil.', 600, 350], ['Very polite about it.', 600, 400]]) x.fillText(t, u, v);
  for (let j = 0; j < 4; j++) { const v = 470 + 46 * j; pen(2.5, Array.from({ length: 60 }, (_, i) => [600 + i * (j === 3 ? 3 : 6), v + 9 * (r() - 0.5) * (i % 7 ? 1 : 0)]), false); }
  return (made.pages = texture(c, true));
}

// ---- the things. Each hands over parts by material: { stone, rock, gem, brass, wood, leather, paper, sign, light }
function gem(r, c) {
  return { gem: [part(crystals(r).scale(0.42, 0.42, 0.42).translate(0, 0.075, 0), c)], rock: [part(lump(r).scale(0.42, 0.42, 0.42).translate(0, 0.05, 0), 0x8f877c)] };
}
function book(r, c) {
  const W = 0.35, D = 0.24, tilt = (g) => g.rotateX(0.5).translate(0, 0.1, 0), leaf = new THREE.PlaneGeometry(W, D, 28, 1).rotateX(-Math.PI / 2), arch = (x, up = 0) => 0.004 + 0.026 * Math.sin(Math.min(1, Math.abs(x) / (W / 2) * 1.12) * Math.PI) ** 0.6 * (1 - 0.35 * Math.abs(x) / (W / 2)) + up;
  const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, arch(p.getX(i))); leaf.computeVertexNormals();
  // the edges of the pages, front and back
  const rim = []; for (const s of [1, -1]) for (let i = 0; i < 28; i++) { const x0 = W * (i / 28 - 0.5), x1 = W * ((i + 1) / 28 - 0.5), z = s * D / 2, q = [[x0, 0, z], [x1, 0, z], [x1, arch(x1), z], [x0, arch(x0), z]]; for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) rim.push(...q[k]); }
  for (const s of [1, -1]) { const x = s * W / 2, h = arch(x), q = [[x, 0, D / 2], [x, 0, -D / 2], [x, h, -D / 2], [x, h, D / 2]]; for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) rim.push(...q[k]); }
  const edge = new THREE.BufferGeometry(); edge.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3)); edge.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(rim.length / 3 * 2).fill(0.02), 2)); edge.computeVertexNormals();
  const cover = new THREE.BoxGeometry(W + 0.022, 0.006, D + 0.02).translate(0, -0.004, 0), pencil = [part(new THREE.CylinderGeometry(0.0042, 0.0042, 0.14, 6).rotateZ(Math.PI / 2), 0xd8a21c), part(new THREE.CylinderGeometry(0.0042, 0.0004, 0.016, 6).rotateZ(Math.PI / 2).translate(-0.078, 0, 0), 0xe7cfa4), part(new THREE.CylinderGeometry(0.0045, 0.0045, 0.014, 8).rotateZ(Math.PI / 2).translate(0.077, 0, 0), 0xc0566a)];
  // a small desk to lie on
  const desk = square([[0.5, 0, 0.02], [0.5, 1, 0.02]]).scale(W + 0.05, 0.016, D + 0.05).translate(0, -0.024, 0), lip = new THREE.BoxGeometry(W + 0.05, 0.03, 0.012).translate(0, -0.006, D / 2 + 0.024), foot = new THREE.BoxGeometry(0.2, 0.19, 0.02).rotateX(-0.12).translate(0, 0.085, -0.1);
  return { paper: [part(tilt(leaf)), part(tilt(edge), 0xe8dcc0)], leather: [part(tilt(cover), c), ...pencil.map((g) => tilt(g.rotateY(0.35).translate(0.07, 0.0365, 0.045)))], wood: [part(metres(tilt(desk), 0.35)), part(metres(tilt(lip), 0.35)), part(metres(foot, 0.35))] };
}
function lantern(r, c) {
  const turned = (l, n = 6) => new THREE.LatheGeometry(l.map(([x, y]) => V(x, y)), n), brass = [turned([[0.0001, 0], [0.098, 0], [0.1, 0.012], [0.088, 0.02], [0.082, 0.032], [0.07, 0.04], [0.0001, 0.04]])];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; brass.push(new THREE.CylinderGeometry(0.0048, 0.0048, 0.17, 8).translate(Math.sin(a) * 0.068, 0.125, Math.cos(a) * 0.068)); }
  brass.push(turned([[0.0001, 0.208], [0.09, 0.206], [0.1, 0.212], [0.088, 0.226], [0.058, 0.25], [0.036, 0.262], [0.034, 0.28], [0.042, 0.283], [0.026, 0.298], [0.0001, 0.302]]), new THREE.TorusGeometry(0.034, 0.0042, 8, 32).translate(0, 0.332, 0), new THREE.TorusGeometry(0.0605, 0.0035, 6, 6).rotateX(Math.PI / 2).translate(0, 0.125, 0));
  const flame = new THREE.LatheGeometry([[0.0001, 0], [0.013, 0.008], [0.019, 0.026], [0.015, 0.046], [0.007, 0.066], [0.0001, 0.084]].map(([x, y]) => V(x, y)), 20).translate(0, 0.066, 0);
  return { brass: brass.map((g) => part(g, 0xb98a3c)), light: [part(flame, c)], leather: [part(new THREE.CylinderGeometry(0.02, 0.022, 0.028, 16).translate(0, 0.054, 0), 0xe9e0cc)] };
}
function shard(r) {      // a piece of an arch with its signs, on two brass pins
  const edge = [[-0.1, -0.15], [0.02, -0.152], [0.096, -0.146], [0.101, -0.02], [0.093, 0.07], [0.099, 0.1], [0.066, 0.108], [0.05, 0.138], [0.018, 0.13], [-0.012, 0.166], [-0.05, 0.158], [-0.066, 0.18], [-0.098, 0.174], [-0.103, 0.05]].map(([x, y]) => V(x + 0.004 * (r() - 0.5), y + 0.004 * (r() - 0.5)));
  const o = new THREE.ExtrudeGeometry(new THREE.Shape(edge), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 1 }).translate(0, 0, -0.025), g = metres(o, 1), uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal;
  // two columns of the signs on its face; none where it is broken
  for (let i = 0; i < p.count; i++) if (Math.abs(n.getZ(i)) > 0.9) uv.setXY(i, 0.25 + p.getX(i) / 0.4, 0.47 + p.getY(i) / 0.62); else uv.setXY(i, 0.995 + 0.004 * uv.getX(i), uv.getY(i));
  g.rotateX(-0.12).rotateY(0.22).translate(0, 0.225, 0);
  return { sign: [part(g, 0xc9b89a)], brass: [part(new THREE.CylinderGeometry(0.075, 0.08, 0.018, 40).translate(0, 0.009, 0), 0xb98a3c), ...[-0.045, 0.045].map((x) => part(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 10).translate(x, 0.045, 0), 0xb98a3c))] };
}
export const thing = (f, r, c) => ({ species: book, folk: lantern, ruin: shard }[f.what] ?? gem)(r, c);

// ---- the sign over it all: two oak posts with a rail and a board between them, about 0 on the ground at x = 0; h(x): the ground
export function gate(h) {
  const post = (x) => metres(square([[0.055, -0.9, 0.01], [0.055, 2.86, 0.01], [0.062, 2.87, 0.008], [0.062, 2.9, 0.008], [0.01, 2.955, 0.002]]).translate(x, h, 0), 0.5);
  const beam = (w, t, d, y, z) => { const g = metres(new THREE.BoxGeometry(t, w, d), 0.5).rotateZ(Math.PI / 2).translate(0, h + y, z); return g; };      // (the grain runs along it)
  return { wood: [post(-1.62), post(1.62), beam(3.3, 0.09, 0.06, 2.76, 0), beam(3.12, 0.5, 0.035, 2.4, 0), beam(3.12, 0.035, 0.055, 2.14, 0)].map((g) => part(g)) , brass: [-1.2, 1.2].flatMap((x) => [new THREE.BoxGeometry(0.035, 0.2, 0.006).translate(x, h + 2.7, 0.033), new THREE.SphereGeometry(0.009, 10, 8).translate(x, h + 2.77, 0.037), new THREE.SphereGeometry(0.009, 10, 8).translate(x, h + 2.63, 0.037)]).map((g) => part(g, 0x4a4640)) };
}

const DOME = [[0.262, 0], [0.262, 0.34], ...Array.from({ length: 14 }, (_, i) => { const t = (i + 1) / 14 * 1.49; return [0.262 * Math.cos(t), 0.34 + 0.25 * Math.sin(t)]; }), [0.013, 0.595], [0.012, 0.6], [0.022, 0.608], [0.024, 0.619], [0.016, 0.63], [0.0001, 0.634]];
export const bell = () => part(new THREE.LatheGeometry(DOME.map(([x, y]) => V(x, y)), 56));
export const ledge = () => part(new THREE.CylinderGeometry(0.285, 0.29, 0.022, 48).translate(0, 0.011, 0), 0x3a2a1c);

// name of a group of parts → its material
export function look(low) {
  const S = limestone(), std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), sheets = stoneSheets();
  const glass = std({ color: 0xf2f8f8, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2 });
  // from the side a wall of glass is bright at its edge and nearly invisible in the middle
  glass.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge = 1.0 - abs(dot(normalize(vViewPosition), normal)); diffuseColor.a = clamp(diffuseColor.a + 0.4 * edge * edge * edge, 0.0, 1.0);\n#include <opaque_fragment>'); };
  return {
    stone: std({ map: S.map, roughness: 0.92, ...(!low && { bumpMap: S.bump, bumpScale: 1.6 }) }), rock: std({ map: sheets.stone, roughness: 0.95, flatShading: true }), wood: std({ map: timber(), roughness: 0.78 }), brass: std({ roughness: 0.32, metalness: low ? 0.3 : 0.85 }),
    gem: std({ roughness: 0.12, metalness: 0.05, flatShading: true, envMapIntensity: 1.6, transparent: true, opacity: 0.9 }), leather: std({ roughness: 0.6 }), paper: std({ map: pages(), roughness: 0.9 }), light: new THREE.MeshBasicMaterial({ vertexColors: true }),
    sign: std({ map: sheets.stone, roughness: 0.9, emissive: 0x4fe8ff, emissiveMap: sheets.signs, emissiveIntensity: 1.1 }), glass,
  };
}
// a list of { stone: [geometries], … } → one geometry for every material
export function gather(list) {
  const all = {}; for (const o of list) for (const [k, gs] of Object.entries(o)) (all[k] ??= []).push(...gs);
  return Object.fromEntries(Object.entries(all).map(([k, gs]) => { const g = mergeGeometries(gs); gs.forEach((q) => q.dispose()); return [k, g]; }));
}
