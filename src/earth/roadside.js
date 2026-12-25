// What stands beside the streets of a real place and tells one from the other: steel barriers and blue signs along the
// motorway, white posts along country roads, the yellow number of a federal road and the yellow sign where a town begins.
// Kind, number and name come from the map; where exactly a post or a sign stands is made up. Always the same for everybody.
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { along, nearest, BRIDGE, TUNNEL, ONE_WAY, LINK, forCars } from './ways.js';

const WHITE = [0.62, 0.62, 0.6], BLACK = [0.02, 0.02, 0.02], STEEL = [0.33, 0.34, 0.345], GREY = [0.2, 0.2, 0.2], STEP = 4;
const SIGN = { A: ['#0b4ea2', '#ffffff'], B: ['#f2c300', '#111111'], town: ['#f2c300', '#111111'] };

// the signs along one street: { s: metres along, side: 1 right, facing: 1 for who drives with the points, kind, text }
export function signsOf(ways, place, e) {
  const out = []; if (!forCars(e) || e.flags & (BRIDGE | TUNNEL) || e.len < 12) return out; const dirs = e.flags & ONE_WAY ? [1] : [1, -1];
  for (const d of dirs) {
    const from = d > 0 ? e.a : e.b, back = ways.nodes[from].out.filter((f) => f !== e && forCars(f));
    // a town begins: the street behind is in the country for a while
    if (e.town && e.cls >= 1 && e.cls < 6 && back.length === 1 && !back[0].town && open(ways, back[0], from, 160)) { const o = along(e, 0, {}); const t = nameNear(place, o.x, o.z); if (t) out.push({ s: d > 0 ? 3 : e.len - 3, d, kind: 'town', text: t }); }
    // the number, after a larger junction and now and then
    const m = e.ref?.match(/^([AB]) (\d+)$/); if (m && !(e.flags & LINK) && e.len > 60 && (back.length > 1 || (e.id * 7919) % 5 === 0)) out.push({ s: d > 0 ? 30 : e.len - 30, d, kind: m[1], text: m[1] === 'A' ? m[0].replace(' ', '') : m[2] });
  }
  return out;
}
function open(ways, e, node, want) { let n = node, m = 0; for (let i = 0; i < 12 && m < want; i++) { if (e.town) return false; m += e.len; n = e.a === n ? e.b : e.a; const next = ways.nodes[n].out.find((f) => f !== e && f.cls === e.cls); if (!next) return true; e = next; } return true; }
function nameNear(place, x, z) { let best = null, d = 2200; for (const [name, a, b] of place.wide?.towns ?? []) { const q = Math.hypot(a - x, -b - z); if (q < d) { d = q; best = name; } } return best; }

export function createRoadside({ ways, H, place, low = false, cloudU = {}, shadows = false }) {
  const group = new THREE.Group(), REACH = low ? 220 : 420, plain = low || !Object.keys(cloudU).length, mat = new THREE.MeshLambertMaterial({ vertexColors: true }), pictures = new Map(); let mesh = null, signs = [], at = null;
  patchMaterial(mat, `roadside${plain ? '-low' : ''}`, { uniforms: plain ? {} : { ...cloudU }, vertexPars: 'varying vec3 vWP;', vertexMain: 'vWP = sWorld.xyz;', fragPars: `${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')}${plain ? '' : CLOUD_GLSL} varying vec3 vWP;`, fragColor: 'diffuseColor.rgb *= 0.86 + 0.24 * svn(vWP.xz * 2.0 + vWP.y * 3.0);', ...(!plain && { sunVis: 'cloudSun(vWP)' }) });
  const barrier = (e) => e.cls === 0 && !(e.flags & (BRIDGE | TUNNEL));
  // not where another street joins or runs right there
  const free = (e, x, z) => !ways.cellAt(x, z).some((f) => f !== e && !(f.flags & (TUNNEL | BRIDGE)) && nearest(f, x, z).d < f.width / 2 + 0.5);
  function build(x, z) {
    const p = [], n = [], c = [], index = [], o = {}, o2 = {}, quad = (P, N, col) => { const i = p.length / 3; for (const q of P) { p.push(...q); n.push(...N); c.push(...col); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    const box = (x, y0, z, y1, dx, dz, l, w, col) => { const q = (a, b, y) => [x + dx * a - dz * b, y, z + dz * a + dx * b]; for (const [a, b, A, B, N] of [[l, w, l, -w, [dx, 0, dz]], [-l, -w, -l, w, [-dx, 0, -dz]], [-l, w, l, w, [-dz, 0, dx]], [l, -w, -l, -w, [dz, 0, -dx]]]) quad([q(a, b, y0), q(A, B, y0), q(A, B, y1), q(a, b, y1)], N, col); quad([q(-l, -w, y1), q(-l, w, y1), q(l, w, y1), q(l, -w, y1)], [0, 1, 0], col); };
    for (const s of signs) { group.remove(s); s.geometry.dispose(); } signs = [];
    for (const e of ways.near(x, z, REACH, (e) => forCars(e) && !(e.flags & (BRIDGE | TUNNEL)))) {
      if (barrier(e)) for (const k of [-1, 1]) for (let i = 0; (i + 1) * STEP <= e.len; i++) {
        along(e, i * STEP, o); if (Math.hypot(o.x - x, o.z - z) > REACH) continue; along(e, (i + 1) * STEP, o2); const w = k * (e.width / 2 + 0.55), X = o.x - o.dz * w, Z = o.z + o.dx * w, X2 = o2.x - o2.dz * w, Z2 = o2.z + o2.dx * w; if (!free(e, X, Z) || !free(e, X2, Z2)) continue;
        const y = H(X, Z), y2 = H(X2, Z2), l = Math.hypot(X2 - X, Z2 - Z) || 1, N = [-(Z2 - Z) / l, 0, (X2 - X) / l]; box(X, y - 0.3, Z, y + 0.72, o.dx, o.dz, 0.05, 0.04, GREY);
        for (const [h, r] of [[0.75, 0.13], [0.6, 0.13]]) for (const f of [-1, 1]) { const g = f * 0.05, a = [X + N[0] * g, 0, Z + N[2] * g], b = [X2 + N[0] * g, 0, Z2 + N[2] * g], P = [[a[0], y + h - r, a[2]], [b[0], y2 + h - r, b[2]], [b[0], y2 + h, b[2]], [a[0], y + h, a[2]]]; quad(f > 0 ? P : P.reverse(), [N[0] * f, 0.25, N[2] * f], STEEL); }
      } else if (!e.town && e.cls > 0 && e.cls < 5 && !(e.flags & LINK)) for (let s = 25 - (e.id % 7); s < e.len - 6; s += 50) for (const k of [-1, 1]) {      // white posts with a black band
        along(e, s, o); if (Math.hypot(o.x - x, o.z - z) > REACH) continue; const w = k * (e.width / 2 + 0.7), X = o.x - o.dz * w, Z = o.z + o.dx * w; if (!free(e, X, Z)) continue; const y = H(X, Z); box(X, y - 0.2, Z, y + 0.72, o.dx, o.dz, 0.05, 0.06, WHITE); box(X, y + 0.72, Z, y + 0.9, o.dx, o.dz, 0.051, 0.061, BLACK); box(X, y + 0.9, Z, y + 1.0, o.dx, o.dz, 0.05, 0.06, WHITE);
      }
      if (typeof document !== 'undefined') for (const g of signsOf(ways, place, e)) {
        along(e, g.s, o); if (Math.hypot(o.x - x, o.z - z) > REACH) continue; const dx = o.dx * g.d, dz = o.dz * g.d, w = e.width / 2 + (e.town ? 2.1 : 1.6) + (g.kind === 'A' ? 1.2 : 0), X = o.x - dz * w, Z = o.z + dx * w; if (!free(e, X, Z)) continue; const y = H(X, Z), [W, T, h] = g.kind === 'town' ? [1.5, 1.0, 1.7] : g.kind === 'A' ? [2.6, 1.7, 1.9] : [0.8, 0.5, 1.9];
        const m = new THREE.Mesh(new THREE.PlaneGeometry(W, T), picture(g.kind, g.text, W / T)); m.position.set(X - dx * 0.06, y + h + T / 2, Z - dz * 0.06); m.rotation.y = Math.atan2(-dx, -dz); m.receiveShadow = shadows; group.add(m); signs.push(m);
        for (const k of g.kind === 'B' ? [0] : [-W * 0.38, W * 0.38]) box(X - dz * k, y - 0.3, Z + dx * k, y + h + T, dx, dz, 0.035, 0.035, GREY); box(X, y + h, Z, y + h + T, dx, dz, 0.02, W / 2, GREY);
      }
    }
    if (mesh) { group.remove(mesh); mesh.geometry.dispose(); mesh = null; } if (!index.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(index); mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = shadows; mesh.frustumCulled = false; group.add(mesh);
  }
  function picture(kind, text, shape) {
    const k = `${kind}|${text}`; if (pictures.has(k)) return pictures.get(k); const cv = document.createElement('canvas'); cv.height = 128; cv.width = Math.round(128 * shape); const g = cv.getContext('2d'), [back, ink] = SIGN[kind];
    g.fillStyle = back; g.fillRect(0, 0, cv.width, 128); g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(7, 7, cv.width - 14, 114); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; const words = kind === 'town' && text.length > 10 ? text.split(/ (?=am |im |a\.|b\.)|(?<=-)/) : [text]; let size = kind === 'town' ? 42 : 84;
    do g.font = `600 ${size}px "Arial Narrow", Arial, sans-serif`; while (Math.max(...words.map((w) => g.measureText(w).width)) > cv.width - 28 && (size -= 3) > 12); words.forEach((w, i) => g.fillText(w, cv.width / 2, 66 + (i - (words.length - 1) / 2) * size * 1.1));
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshLambertMaterial({ map: t }); pictures.set(k, m); return m;
  }
  return {
    group,
    update(x, z) { if (at && Math.hypot(x - at.x, z - at.z) < REACH * 0.25) return; at = { x, z }; build(x, z); },
    renew() { at = null; },             // the ground lies at another height now
    // the barriers round (x, z) as a row of posts, for whoever drives there
    rails(x, z, reach, y) {
      const out = [], o = {}; for (const e of ways.near(x, z, reach, barrier)) for (let mid = nearest(e, x, z).s, i = Math.max(0, Math.floor((mid - reach) / 0.8)), s; (s = (i + 0.5) * 0.8) < Math.min(e.len, mid + reach); i++) for (const k of [-1, 1]) { along(e, s, o); const w = k * (e.width / 2 + 0.55), X = o.x - o.dz * w, Z = o.z + o.dx * w; if (!free(e, X, Z)) continue; const h = H(X, Z); if (Math.abs(h - y) < 3) out.push({ x: X, z: Z, r: 0.25, top: h + 0.75, what: 'rail', alive: () => true }); }
      return out;
    },
    dispose() { mesh?.geometry.dispose(); for (const s of signs) s.geometry.dispose(); for (const m of pictures.values()) { m.map.dispose(); m.dispose(); } mat.dispose(); },
  };
}
