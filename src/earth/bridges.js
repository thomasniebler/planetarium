// Bridges of a real place: course, length and width from the map, height from the banks. How they look is made up, but
// for the old bridge on foot, which gets its arches and its twelve statues; and the streets, painted onto the ground.
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { along, heights, nearest, BRIDGE, TUNNEL, ONE_WAY, STONES, LOOSE } from './ways.js';

const CONCRETE = [0.36, 0.35, 0.33], STONE = [0.34, 0.25, 0.18], ROAD = [0.085, 0.081, 0.075], SETTS = [0.2, 0.175, 0.15], BALLAST = [0.17, 0.155, 0.14];
export const isOld = (e) => !!(e.flags & BRIDGE) && e.cls === 9 && e.len > 150 && Math.hypot(e.p[0], e.p[1]) < 2000;

// x, z: the middle of the region whose bridges are built
export function createBridges({ ways, H, water, low, cloudU = {}, shadows, x: x0 = 0, z: z0 = 0 }) {
  const p = [], n = [], c = [], index = [], statues = [], v = (x, y, z, N, col) => { p.push(x, y, z); n.push(...N); c.push(...col); return p.length / 3 - 1; };
  const quad = (a, b, d, e, N, col) => { const i = [a, b, d, e].map((q) => v(...q, N, col)); index.push(i[0], i[1], i[2], i[0], i[2], i[3]); };
  const box = (x, z, dx, dz, l, w, y0, y1, col) => { const q = (a, b, y) => [x + dx * a - dz * b, y, z + dz * a + dx * b]; for (const [a, b, A, B, N] of [[l, -w, l, w, [dx, 0, dz]], [-l, w, -l, -w, [-dx, 0, -dz]], [l, w, -l, w, [-dz, 0, dx]], [-l, -w, l, -w, [dz, 0, -dx]]]) quad(q(a, b, y0), q(a, b, y1), q(A, B, y1), q(A, B, y0), N, col); quad(q(-l, -w, y1), q(-l, w, y1), q(l, w, y1), q(l, -w, y1), [0, 1, 0], col); };
  const own = ways.edges.filter((e) => e.flags & BRIDGE && Math.hypot(e.p[0] - x0, e.p[1] - z0) < (low ? 3500 : 6500));
  for (const e of own) {
    heights(ways, e, H, water); const old = isOld(e), rail = e.cls >= 15, w = (rail ? 4.4 : e.cls < 8 ? e.width + 1.8 : e.width + 0.7) / 2, P = old ? 1.0 : rail ? 0.25 : 1.0, t = old ? 0.4 : 0.16, col = old ? STONE : CONCRETE, spans = 8, S = e.len / spans;
    const step = old ? 1.5 : 6, N = Math.max(1, Math.ceil(e.len / step)), o = {}, rows = [];
    for (let i = 0; i <= N; i++) { const s = e.len * i / N; along(e, s, o); let deep = 1.0; if (old) { const u = Math.abs((s % S) / S - 0.5) * 2, foot = o.y - 1.1 - (water + 0.4); deep = u > 0.86 ? o.y - water + 1.5 : 1.1 + foot * (1 - Math.sqrt(Math.max(0, 1 - (u / 0.86) ** 2))); } rows.push({ ...o, deep }); }
    const ring = (r) => [[-w, P], [-w + t, P], [-w + t, 0], [w - t, 0], [w - t, P], [w, P], [w, -r.deep], [-w, -r.deep], [-w, P]].map(([a, h]) => [r.x - r.dz * a, r.y + h, r.z + r.dx * a]);
    const cols = [col, col, rail ? BALLAST : old || e.flags & STONES ? SETTS : e.cls > 7 ? CONCRETE.map((q) => q * 0.8) : ROAD, col, col, col, col.map((q) => q * 0.8), col], side = [[0, 1], [1, 0], [0, 1], [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 0]];
    for (let i = 0; i < N; i++) { const a = ring(rows[i]), b = ring(rows[i + 1]), r = rows[i]; for (let k = 0; k < 8; k++) quad(a[k], a[k + 1], b[k + 1], b[k], [-r.dz * side[k][0], side[k][1], r.dx * side[k][0]], cols[k]); }
    if (old) for (let k = 1; k < spans; k++) { along(e, k * S, o); box(o.x, o.z, o.dx, o.dz, S * 0.07, w + 1.6, H(o.x, o.z) - 2, o.y + 0.02, STONE); if (k < spans - 0) for (const q of [-1, 1]) { if (statues.length < 12) statues.push({ x: o.x - o.dz * q * (w + 0.9), z: o.z + o.dx * q * (w + 0.9), y: o.y, yaw: Math.atan2(o.dz * q, -o.dx * q) }); } }
    else for (let s = e.len < 45 ? e.len / 2 : 22; s < e.len - 8; s += 34) { along(e, s, o); const g = H(o.x, o.z); if (o.y - g > 3.5) box(o.x, o.z, o.dx, o.dz, 0.7, Math.min(w * 0.75, 3), g - 2, o.y - 0.95, CONCRETE); }
  }
  for (const s of statues) box(s.x, s.z, 1, 0, 0.55, 0.55, s.y, s.y + 1.5, STONE);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.setIndex(index);
  const plain = low || !Object.keys(cloudU).length, mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  patchMaterial(mat, `bridge${plain ? '-low' : ''}`, { uniforms: plain ? {} : { ...cloudU }, vertexPars: 'varying vec3 vWP;', vertexMain: 'vWP = sWorld.xyz;', fragPars: `${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')}${plain ? '' : CLOUD_GLSL} varying vec3 vWP;`,
    fragColor: 'diffuseColor.rgb *= 0.72 + 0.34 * svn(vec2(vWP.x + vWP.z, vWP.y * 2.0) * 0.6) + 0.22 * svn(vWP.xz * 3.0 + vWP.y * 5.0);', ...(!plain && { sunVis: 'cloudSun(vWP)' }) });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = shadows; mesh.frustumCulled = false;
  return {
    mesh, statues, old: own.find(isOld) ?? null,
    // the deck under someone at height y, or null
    deck(x, z, y) { let best = null; for (const e of ways.cellAt(x, z)) { if (!(e.flags & BRIDGE) || !e.y) continue; const q = nearest(e, x, z); if (q.d > e.width / 2 + (e.cls < 8 ? 0.8 : 0.3)) continue; const h = along(e, q.s, {}).y; if (h < y + 1.1 && (best === null || h > best)) best = h; } return best; },
    // the parapets round (x, z) as a row of posts, for whoever drives on a bridge at height y
    rails(x, z, reach, y) {
      const out = [], o = {}, list = ways.near(x, z, reach, (e) => e.flags & BRIDGE && e.y); if (!list.some((e) => { const q = nearest(e, x, z); return q.d < e.width / 2 + 1 && Math.abs(along(e, q.s, o).y - y) < 1.8; })) return out;
      for (const e of list) for (let mid = nearest(e, x, z).s, i = Math.max(0, Math.floor((mid - reach) / 0.8)), s; (s = (i + 0.5) * 0.8) < Math.min(e.len, mid + reach); i++) {
        along(e, s, o); if (Math.abs(o.y - y) > 3) continue;
        for (const k of [-1, 1]) { const w = k * (e.width / 2 + 1.05), X = o.x - o.dz * w, Z = o.z + o.dx * w; if (!list.some((f) => f !== e && nearest(f, X, Z).d < f.width / 2 + 0.9) && !ways.at(X, Z, 0.5)) out.push({ x: X, z: Z, r: 0.3, top: o.y + 1, what: 'rail', alive: () => true }); }
      }
      return out;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

// The streets as a picture that the ground's shader lays over the hills: on the left half the surroundings in detail, on the
// right half the wide view. red: how much street, green: white lines and rails, blue: what of (0 asphalt, 0.5 gravel, 1 setts; where there is
// green: 0 a line, more a rail)
export const PAVE = [150, 1500];
export function createPaving(ways, size = 1024) {
  const cv = document.createElement('canvas'); cv.width = 2 * size; cv.height = size; const g = cv.getContext('2d', { alpha: false }), tex = new THREE.CanvasTexture(cv);
  Object.assign(tex, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace }); const at = new THREE.Vector4(1e9, 1e9, 1e9, 1e9);
  function draw(k, x, z) {
    const half = PAVE[k], q = size / 2 / half, wide = k === 1; g.save(); g.beginPath(); g.rect(k * size, 0, size, size); g.clip(); g.fillStyle = '#000'; g.fillRect(k * size, 0, size, size); g.lineCap = 'round'; g.lineJoin = 'round';
    const list = ways.near(x, z, half * 1.02, (e) => !(e.flags & (BRIDGE | TUNNEL)) && (!wide || e.cls < 9 || e.cls === 14 || e.cls === 15)).sort((a, b) => rank(a) - rank(b));
    const line = (e, color, w, dash = null, side = 0) => { g.strokeStyle = color; g.lineWidth = w * q; g.setLineDash(dash ? dash.map((d) => d * q) : []); g.beginPath(); const m = e.at.length; for (let i = 0; i < m; i++) { let X = e.p[2 * i], Z = e.p[2 * i + 1]; if (side) { const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1), dx = e.p[2 * b] - e.p[2 * a], dz = e.p[2 * b + 1] - e.p[2 * a + 1], l = Math.hypot(dx, dz) || 1; X -= dz / l * side; Z += dx / l * side; } const u = (X - x + half) * q + k * size, v = (Z - z + half) * q; if (i) g.lineTo(u, v); else g.moveTo(u, v); } g.stroke(); };
    for (const e of list) {
      const rail = e.cls >= 15, loose = e.flags & LOOSE || e.cls === 14 || e.cls === 12, kind = e.flags & STONES || e.cls === 9 ? 255 : loose || e.cls === 15 ? 128 : e.cls === 10 ? 70 : 0, much = e.cls === 12 ? 130 : e.cls === 14 ? 190 : 255;
      if (e.cls === 16) continue; if (e.cls === 14 && !wide) { for (const s of [-0.75, 0.75]) line(e, `rgb(${much},0,${kind})`, 0.75, null, s); continue; }
      line(e, `rgb(${much},0,${kind})`, rail ? 3.4 : e.width + (e.cls < 7 && !wide ? 0.4 : 0));
    }
    if (!wide) for (const e of list) { if (e.cls >= 15) for (const s of [-0.7175, 0.7175]) line(e, 'rgb(255,120,200)', 0.3, null, s); else if (e.cls < 5 && e.width >= 5.4 && !(e.flags & STONES)) { if (e.flags & ONE_WAY) { for (const s of [-1, 1]) line(e, 'rgb(255,255,0)', 0.3, null, s * (e.width / 2 - 0.2)); } else line(e, 'rgb(255,255,0)', 0.26, [3, 6]); } }
    g.restore(); tex.needsUpdate = true;
  }
  const rank = (e) => (e.cls >= 15 ? 50 : 20 - e.cls);
  return { tex, at, follow(x, z) { if (Math.hypot(x - at.x, z - at.y) > 45) { at.x = Math.round(x); at.y = Math.round(z); draw(0, at.x, at.y); return true; } if (Math.hypot(x - at.z, z - at.w) > 500) { at.z = Math.round(x); at.w = Math.round(z); draw(1, at.z, at.w); return true; } return false; }, dispose() { tex.dispose(); } };
}
