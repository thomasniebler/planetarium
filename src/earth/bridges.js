// Bridges of a real place: course, length and which way passes over which come from the map, the heights are worked out from
// that (tools/earth/build-grades.mjs). How they are built is made up, after their size and what they carry, but for the old
// bridge on foot, which gets its arches and its twelve statues.
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { LEAN } from '../common/gfx.js';
import { growing } from '../common/growing.js';
import { along, heights, nearest, BRIDGE, TUNNEL } from './ways.js';
import { STREET_GLSL, strip, stripGeometry } from './roadpaint.js';

const CONCRETE = [0.36, 0.35, 0.33], PALE = [0.42, 0.41, 0.385], STONE = [0.34, 0.25, 0.18], STEEL = [0.2, 0.215, 0.22], PAINTED = [0.055, 0.11, 0.09], KERB = [0.27, 0.265, 0.255], ASPHALT = [0.085, 0.083, 0.079], STEP = 6;
export const isOld = (e) => !!(e.flags & BRIDGE) && e.cls === 9 && e.len > 150 && Math.hypot(e.p[0], e.p[1]) < 2000;
export const deckHalf = (e) => (e.cls >= 15 ? 2.6 : e.cls < 8 ? e.width / 2 + (e.cls < 2 ? 0.5 : 0.7) : Math.max(0.9, e.width / 2 + 0.25)), thick = (e) => (e.cls < 9 || e.cls > 14 ? 1.05 : 0.6);

// Where a deck is open at its side: rows of { x, y, z, dx, dz, s, side: [left, right] }, side: how far the deck goes beyond its
// own edge to meet the one beside it, or -1 where a parapet stands
export function rowsOf(ways, e, H = null) {
  if (e.rows) return e.rows; const N = Math.max(1, Math.ceil(e.len / STEP)), w = deckHalf(e), rows = [], hit = {}, others = new Set();
  for (let s = 0; s <= e.len + 25; s += 25) { const o = along(e, Math.min(s, e.len)); for (const f of ways.near(o.x, o.z, w + 14, (f) => f !== e && f.flags & BRIDGE && f.y)) others.add(f); }
  const fork = [e.a, e.b].map((n) => ways.nodes[n].out.filter((f) => f !== e && !(f.flags & TUNNEL)));
  for (let i = 0; i <= N; i++) {
    const o = along(e, e.len * i / N, { s: e.len * i / N }); o.side = [-1, 1].map((k) => {
      const X = o.x - o.dz * k * (w + 0.35), Z = o.z + o.dx * k * (w + 0.35);
      for (const f of others) { const q = nearest(f, X, Z), r = q.d - deckHalf(f); if (r < 1.7 && Math.abs(along(f, q.s, hit).y - o.y) < (r < 0.1 ? 1.2 : 0.25) && (q.s > 0.3 && q.s < f.len - 0.3 || q.d < deckHalf(f) + 0.3)) return Math.max(0, r) + 0.4; }
      // where a street leaves the bridge at its end the parapet makes room for it
      for (const end of [0, 1]) if ((end ? e.len - o.s : o.s) < 9 && fork[end].length > 1) for (const f of fork[end]) if (nearest(f, X, Z).d < f.width / 2 + 0.4) return 0;
      // ... and where one runs beside it at the same height
      if (H && H(X, Z) > o.y - 0.8 && ways.at(X, Z, 0.2, (f) => f.cls < 9)) return 0;
      return -1;
    }); rows.push(o);
  }
  return (e.rows = rows);
}
// what a pillar must not stand in: streets, tracks and paths below, and the ships' way
function blocked(ways, e, x, z, dx, dz, w) {
  for (const f of ways.near(x, z, w + 8, (f) => f !== e && !(f.flags & TUNNEL))) { const q = nearest(f, x, z); if (q.d > w + f.width / 2 + 1.5) continue; const o = along(f, q.s, {}), a = Math.abs((o.x - x) * dx + (o.z - z) * dz), b = Math.abs((o.x - x) * -dz + (o.z - z) * dx); if (a < f.width / 2 + 1.4 + 0.8 * Math.abs(o.dx * dx + o.dz * dz) && b < w + f.width / 2 + 0.6 && (!f.y || Math.abs(f.y[0] - (e.y?.[0] ?? 0)) > 1.5 || !(f.flags & BRIDGE))) return true; }
  for (const r of ways.river) if (r.room > 16 && Math.hypot(r.x - x, r.z - z) < 24) return true; return false;
}

// x, z: the middle of the region whose bridges are built; small: fewer of them, with the fine railings only close by
export const REACH = { small: 3000, full: 5500 };
export function createBridges({ small = LEAN,  ways, H, water, low, cloudU = {}, shadows, x: x0 = 0, z: z0 = 0 }) {
  const p = growing(Float32Array), n = growing(Float32Array), c = growing(Float32Array), index = growing(Uint32Array), statues = [], v = (x, y, z, N, col) => { p.push(x, y, z); n.push(N[0], N[1], N[2]); c.push(col[0], col[1], col[2]); return p.length / 3 - 1; };
  // (its front is where its normal points: the back of a face is lit as if it looked the other way)
  const quad = (a, b, d, e, N, col) => {
    const u = [0, 1, 2].map((k) => d[k] - a[k]), w = [0, 1, 2].map((k) => e[k] - b[k]), front = (u[1] * w[2] - u[2] * w[1]) * N[0] + (u[2] * w[0] - u[0] * w[2]) * N[1] + (u[0] * w[1] - u[1] * w[0]) * N[2] >= 0;
    const i = (front ? [a, b, d, e] : [a, e, d, b]).map((q) => v(...q, N, col)); index.push(i[0], i[1], i[2]); index.push(i[0], i[2], i[3]); };
  // l, w: half its length and width; top and bottom may differ in size (flare: the top is so many times wider)
  const box = (x, z, dx, dz, l, w, y0, y1, col, flare = 1) => { const q = (a, b, y) => { const k = y === y1 ? flare : 1; return [x + dx * a * k - dz * b * k, y, z + dz * a * k + dx * b * k]; }; for (const [a, b, A, B, N] of [[l, -w, l, w, [dx, 0, dz]], [-l, w, -l, -w, [-dx, 0, -dz]], [l, w, -l, w, [-dz, 0, dx]], [-l, -w, l, -w, [dz, 0, -dx]]]) quad(q(a, b, y0), q(a, b, y1), q(A, B, y1), q(A, B, y0), N, col); quad(q(-l, -w, y1), q(-l, w, y1), q(l, w, y1), q(l, -w, y1), [0, 1, 0], col); };
  const own = ways.edges.filter((e) => e.flags & BRIDGE && Math.hypot(e.p[0] - x0, e.p[1] - z0) < (low ? 2500 : small ? REACH.small : REACH.full)), street = { v: [], index: [] }, lit = (r) => { r.y += 0.03; return r; };
  const firm = (k) => ways.nodes[k].out.some((f) => !(f.flags & BRIDGE));      // does a bridge end there on the ground
  // first all heights, then the sides: those depend on the bridges next to them. Always anew, as the ground's frame may be another one
  for (const e of own) { heights(ways, e, H, water); e.rows = null; }
  for (const e of own) rowsOf(ways, e, H);
  for (const e of own) if (isOld(e)) old(e); else modern(e);

  // tracks in the middle of a street's bridge have no deck of their own
  function laid(e) { return e.cls === 16 && [0.2, 0.5, 0.8].every((k) => { const o = along(e, e.len * k); return ways.near(o.x, o.z, 8, (f) => f.flags & BRIDGE && f.cls < 9 && f.y).some((f) => { const q = nearest(f, o.x, o.z); return q.d < f.width / 2 && Math.abs(along(f, q.s).y - o.y) < 0.6; }); }); }
  function modern(e) {
    if (laid(e)) { strip(ways, e, { ...street, y: Float32Array.from(e.y, (y, i) => { const x = e.p[2 * i], z = e.p[2 * i + 1]; let h = y; for (const f of ways.near(x, z, 8, (f) => f.flags & BRIDGE && f.cls < 9 && f.y)) { const q = nearest(f, x, z); if (q.d < f.width / 2) h = along(f, q.s).y; } return h + 0.05; }), caps: false }); return; }
    const rail = e.cls >= 15, main = e.cls < 8, w = deckHalf(e), rows = rowsOf(ways, e).map((r) => lit({ ...r })), N = rows.length - 1, near = Math.hypot(e.p[0] - x0, e.p[1] - z0) < (low || small ? 700 : 3200), at = (r, a, h) => [r.x - r.dz * a, r.y + h, r.z + r.dx * a];
    let clear = 0; for (const r of rows) clear = Math.max(clear, r.y - Math.max(H(r.x, r.z), water)); const span = clear > 25 ? 58 : clear > 11 ? 40 : 27, T = thick(e), col = rail && e.len < 80 ? CONCRETE : PALE;
    // high above a valley the girder is deeper; over a street it must not take away headroom
    const deep = rows.map((r) => T + Math.min(clear > 25 ? 3 : 1.2, Math.max(0, (r.y - Math.max(H(r.x, r.z), water) - 10) * 0.12))), kerb = main ? 0.13 : 0;
    for (let i = 0; i < N; i++) {
      const a = rows[i], b = rows[i + 1], R = [-a.dz, a.dx];
      for (const k of [0, 1]) {
        const s = k ? 1 : -1, open = a.side[k] >= 0 || b.side[k] >= 0, more = [Math.max(0, a.side[k]), Math.max(0, b.side[k])], out = [R[0] * s, 0, R[1] * s], in_ = main ? e.width / 2 : w - 0.02;
        if (open) { quad(at(a, s * in_, 0), at(a, s * (w + more[0]), 0), at(b, s * (w + more[1]), 0), at(b, s * in_, 0), [0, 1, 0], main ? ASPHALT : KERB); quad(at(a, s * (w + more[0]), 0), at(a, s * (w + more[0]), -0.35), at(b, s * (w + more[1]), -0.35), at(b, s * (w + more[1]), 0), out, col); }
        else { if (kerb) { quad(at(a, s * in_, -0.05), at(a, s * in_, kerb), at(b, s * in_, kerb), at(b, s * in_, -0.05), [-out[0], 0, -out[2]], KERB); quad(at(a, s * in_, kerb), at(a, s * w, kerb), at(b, s * w, kerb), at(b, s * in_, kerb), [0, 1, 0], KERB); } quad(at(a, s * w, kerb), at(a, s * w, -0.35), at(b, s * w, -0.35), at(b, s * w, kerb), out, col); }
        // the underside comes in towards the girder
        const g = w * (T > 1 ? 0.62 : 0.8); quad(at(a, s * w, -0.35), at(a, s * g, -0.5), at(b, s * g, -0.5), at(b, s * w, -0.35), [0, -1, 0], CONCRETE); quad(at(a, s * g, -0.5), at(a, s * g * 0.9, -deep[i]), at(b, s * g * 0.9, -deep[i + 1]), at(b, s * g, -0.5), out, col);
        if (k) quad(at(a, -g * 0.9, -deep[i]), at(a, g * 0.9, -deep[i]), at(b, g * 0.9, -deep[i + 1]), at(b, -g * 0.9, -deep[i + 1]), [0, -1, 0], CONCRETE);
        if (!open) parapet(e, a, b, s * (w - 0.09), near);
      }
      if (e.cls === 16) quad(at(a, -2.2, 0.0), at(a, 2.2, 0.0), at(b, 2.2, 0.0), at(b, -2.2, 0.0), [0, 1, 0], CONCRETE);
      if (rail) for (const k of [-1, 1]) quad(at(a, k * 2.2, 0.0), at(a, k * w, 0.0), at(b, k * w, 0.0), at(b, k * 2.2, 0.0), [0, 1, 0], CONCRETE);
    }
    strip(ways, e, { ...street, y: Float32Array.from(e.y, (y) => y + 0.035), caps: ways.nodes[e.a].out.length > 2 || ways.nodes[e.b].out.length > 2 });
    // pillars at even distances, a little to one side where something passes below
    const o = {}, m = Math.round(e.len / span); for (let k = 1; k < m; k++) for (let j = 0; j < 9; j++) {
      const s = e.len * k / m + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * span * 0.09; along(e, s, o); const g = H(o.x, o.z), ww = Math.max(0.4, w * 0.5), y1 = o.y - thick(e) - 0.05; if (y1 - g < 1.2) break; if (blocked(ways, e, o.x, o.z, o.dx, o.dz, ww)) continue;
      const tall = y1 - g, i = Math.min(N, Math.round(s / e.len * N)), top = o.y - deep[i] + 0.1; if (tall > 14 || w < 2.6) box(o.x, o.z, o.dx, o.dz, tall > 14 ? 1.1 : 0.35, ww, g - 2, top, PALE); else { for (const q of [-1, 1]) box(o.x - o.dz * q * ww * 0.8, o.z + o.dx * q * ww * 0.8, o.dx, o.dz, 0.45, 0.45, g - 2, top - 0.4, PALE); box(o.x, o.z, o.dx, o.dz, 0.55, w * 0.62, top - 0.6, top, PALE); } break;
    }
    // where it meets the ground a wall holds the bank back
    for (const [k, r, s] of [[e.a, rows[0], 1], [e.b, rows[N], -1]]) if (firm(k)) { const g = Math.min(...[-1, 0, 1].map((q) => H(r.x + r.dx * s * 2.2 - r.dz * q * w, r.z + r.dz * s * 2.2 + r.dx * q * w))); if (r.y - g > 0.5) { box(r.x + r.dx * s * 0.55, r.z + r.dz * s * 0.55, r.dx, r.dz, 0.55, w - 0.03, g - 1.5, r.y - 0.08, CONCRETE); for (const q of [-1, 1]) box(r.x - r.dx * s * 1.2 - r.dz * q * (w - 0.15), r.z - r.dz * s * 1.2 + r.dx * q * (w - 0.15), r.dx, r.dz, 1.8, 0.14, g - 1, r.y + (main ? 0.12 : 0.02), CONCRETE); } }
  }
  // handrail, bars and posts; on motorways and trunk roads a steel barrier in front of them
  function parapet(e, a, b, off, near) {
    const fast = e.cls < 2, H1 = e.cls >= 15 ? 1.0 : 1.08, tint = e.cls > 8 && e.cls < 15 ? PAINTED : STEEL, base = e.cls < 8 ? 0.13 : 0, L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), dx = (b.x - a.x) / L, dz = (b.z - a.z) / L, S = Math.sign(off);
    const beam = (h, r, o, col) => { const q = (R, k, y) => [R.x - R.dz * (o + k), R.y + y, R.z + R.dx * (o + k)]; quad(q(a, -r, h), q(a, r, h), q(b, r, h), q(b, -r, h), [0, 1, 0], col); for (const k of [-r, r]) quad(q(a, k, h - 2 * r), q(a, k, h), q(b, k, h), q(b, k, h - 2 * r), [-a.dz * Math.sign(k), 0, a.dx * Math.sign(k)], col); };
    beam(H1, 0.035, off, tint); if (fast) { beam(0.78, 0.06, off - S * 0.32, [0.34, 0.35, 0.35]); beam(0.66, 0.06, off - S * 0.32, [0.3, 0.31, 0.31]); } if (!near) { beam(0.55, 0.03, off, tint); return; }
    for (const h of [0.28, 0.48, 0.68, 0.88]) beam(h + base * 0.5, 0.012, off, tint); const m = Math.max(1, Math.round(L / (low || small ? 3 : 2)));
    for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t; box(x - dz * off, z + dx * off, dx, dz, 0.03, 0.03, y - 0.05, y + H1 - 0.03, tint); if (fast && !(i & 1)) box(x - dz * (off - S * 0.32), z + dx * (off - S * 0.32), dx, dz, 0.05, 0.04, y, y + 0.72, STEEL); }
  }
  function old(e) {
    const w = (e.width + 0.7) / 2, P = 1.0, t = 0.4, spans = 8, S = e.len / spans, N = Math.max(1, Math.ceil(e.len / 1.5)), o = {}, rows = [];
    for (let i = 0; i <= N; i++) { const s = e.len * i / N; along(e, s, o); const u = Math.abs((s % S) / S - 0.5) * 2, foot = o.y - 1.1 - (water + 0.4), deep = u > 0.86 ? o.y - water + 1.5 : 1.1 + foot * (1 - Math.sqrt(Math.max(0, 1 - (u / 0.86) ** 2))); rows.push(lit({ ...o, deep })); }
    const ring = (r) => [[-w, P], [-w + t, P], [-w + t, 0], [w - t, 0], [w - t, P], [w, P], [w, -r.deep], [-w, -r.deep], [-w, P]].map(([a, h]) => [r.x - r.dz * a, r.y + h, r.z + r.dx * a]), side = [[0, 1], [1, 0], null, [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 0]];
    for (let i = 0; i < N; i++) { const a = ring(rows[i]), b = ring(rows[i + 1]), r = rows[i]; for (let k = 0; k < 8; k++) if (side[k]) quad(a[k], a[k + 1], b[k + 1], b[k], [-r.dz * side[k][0], side[k][1], r.dx * side[k][0]], k === 6 ? STONE.map((q) => q * 0.8) : STONE); }
    strip(ways, e, { ...street, y: Float32Array.from(e.y, (y) => y + 0.03), caps: false });
    for (let k = 1; k < spans; k++) { along(e, k * S, o); box(o.x, o.z, o.dx, o.dz, S * 0.07, w + 1.6, H(o.x, o.z) - 2, o.y + 0.02, STONE); for (const q of [-1, 1]) if (statues.length < 12) statues.push({ x: o.x - o.dz * q * (w + 0.9), z: o.z + o.dx * q * (w + 0.9), y: o.y, yaw: Math.atan2(o.dz * q, -o.dx * q) }); }
  }
  for (const s of statues) box(s.x, s.z, 1, 0, 0.55, 0.55, s.y, s.y + 1.5, STONE);

  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p.done(), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(n.done(), 3)); geo.setAttribute('color', new THREE.BufferAttribute(c.done(), 3)); geo.setIndex(new THREE.BufferAttribute(index.done(), 1));
  const plain = low || !Object.keys(cloudU).length, NOISE = GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, ''), more = { uniforms: plain ? {} : { ...cloudU }, ...(!plain && { sunVis: 'cloudSun(vWP)' }) };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), top = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  patchMaterial(mat, `bridge${plain ? '-low' : ''}`, { ...more, vertexPars: 'varying vec3 vWP;', vertexMain: 'vWP = sWorld.xyz;', fragPars: `${NOISE}${plain ? '' : CLOUD_GLSL} varying vec3 vWP;
    // sandstone from close by: grains and pits, each size only as long as a pixel is smaller than it
    float grit(vec2 q, float f, float px) { return (svn(q * f) - svn(q * f + vec2(0.45, 0.3))) * (1.0 - smoothstep(0.25, 0.9, px * f)); }
    float sandstone(vec3 p) { float px = length(fwidth(p)); if (px > 0.06) return 1.0; vec2 q = mod(p.xz, 16.0) + p.y * vec2(0.71, 0.53); float pit = smoothstep(0.74, 0.9, svn(q * 75.0) * 0.6 + svn(q * 31.0) * 0.4) * (1.0 - smoothstep(0.25, 0.9, px * 75.0));
      return 1.0 + 0.16 * grit(q, 14.0, px) + 0.24 * grit(q, 70.0, px) + 0.3 * grit(q, 260.0, px) + 0.3 * grit(q, 800.0, px) - 0.3 * pit; }`,
    fragColor: 'diffuseColor.rgb *= sandstone(vWP); diffuseColor.rgb *= 0.72 + 0.34 * svn(vec2(vWP.x + vWP.z, vWP.y * 2.0) * 0.6) + 0.22 * svn(vWP.xz * 3.0 + vWP.y * 5.0);' });
  // the street on top, in the same paint as the streets on the ground
  patchMaterial(top, `bridge-street${plain ? '-low' : ''}`, { ...more, vertexPars: 'attribute vec2 aUS; attribute vec4 aSpec, aLane; attribute vec3 aCut; varying vec2 vUS; flat varying vec4 vSpec, vLane; flat varying vec3 vCut; varying vec3 vWP;', vertexNormal: 'objectNormal = vec3(0.0, 1.0, 0.0);', vertexMain: 'vWP = sWorld.xyz; vUS = aUS; vSpec = aSpec; vLane = aLane; vCut = aCut;',
    fragPars: `${NOISE}${plain ? '' : CLOUD_GLSL} varying vec2 vUS; flat varying vec4 vSpec, vLane; flat varying vec3 vCut; varying vec3 vWP; ${STREET_GLSL}`,
    fragColor: 'float px = max(length(vec2(dFdx(vUS.x), dFdy(vUS.x))), 0.5 * length(vec2(dFdx(vUS.y), dFdy(vUS.y)))); vec4 st = street(vUS, vSpec, vLane, vCut, px); vec3 bed = vec3(0.25, 0.245, 0.235); if (st.a < 0.5 && (abs(vUS.x) > vSpec.x || abs(vSpec.y - 7.0) < 0.5)) discard; diffuseColor.rgb = mix(bed, st.rgb, st.a) * (0.84 + 0.32 * svn(vWP.xz * 0.9)) * (0.9 + 0.2 * svn(vWP.xz * 14.0));' });
  const mesh = new THREE.Group(), body = new THREE.Mesh(geo, mat), deckMesh = new THREE.Mesh(stripGeometry(street.v, street.index), top);
  for (const m of [body, deckMesh]) { m.castShadow = shadows && m === body; m.receiveShadow = shadows; m.frustumCulled = false; mesh.add(m); }
  // is there a parapet s metres along e on this side (0: left, 1: right)
  const fenced = (e, s, k) => { if (isOld(e)) return true; const r = rowsOf(ways, e), i = Math.min(r.length - 2, Math.floor(s / e.len * (r.length - 1))); return r[i].side[k] < 0 && r[i + 1].side[k] < 0; };
  return {
    mesh, statues, old: own.find(isOld) ?? null,
    // the deck under someone at height y, or null
    deck(x, z, y) {
      let best = null, past = null; const o = {};
      for (const e of ways.cellAt(x, z)) {
        if (!(e.flags & BRIDGE) || !e.y) continue; const q = nearest(e, x, z), w = deckHalf(e); if (q.d > w + 2.2) continue; const h = along(e, q.s, o).y; if (h >= y + 1.1) continue;
        if (q.d > w) { if (isOld(e)) continue; const r = rowsOf(ways, e), k = (x - o.x) * -o.dz + (z - o.z) * o.dx > 0 ? 1 : 0, i = Math.min(r.length - 2, Math.floor(q.s / e.len * (r.length - 1))); if (q.d > w + Math.max(r[i].side[k], r[i + 1].side[k])) continue; }
        // beyond its end the ground goes on, or the next bridge; it only fills the corner between two of them
        const f = (x - o.x) * o.dx + (z - o.z) * o.dz, end = q.s < 0.01 && f < -0.3 ? e.a : q.s > e.len - 0.01 && f > 0.3 ? e.b : -1;
        if (end < 0) best = Math.max(best ?? h, h); else if (ways.nodes[end].out.filter((g) => g.flags & BRIDGE).length > 1) past = Math.max(past ?? h, h);
      }
      return best ?? past;
    },
    // the parapets round (x, z) as a row of posts, for whoever drives on a bridge at height y
    rails(x, z, reach, y) {
      const out = [], o = {}, list = ways.near(x, z, reach, (e) => e.flags & BRIDGE && e.y); if (!list.some((e) => { const q = nearest(e, x, z); return q.d < deckHalf(e) + 2 && Math.abs(along(e, q.s, o).y - y) < 1.8; })) return out;
      for (const e of list) for (let mid = nearest(e, x, z).s, i = Math.max(0, Math.floor((mid - reach) / 0.8)), s; (s = (i + 0.5) * 0.8) < Math.min(e.len, mid + reach); i++) {
        along(e, s, o); if (Math.abs(o.y - y) > 3) continue; const w = deckHalf(e) + 0.2;
        for (const k of [0, 1]) {
          if (!fenced(e, s, k)) continue; const X = o.x - o.dz * w * (k ? 1 : -1), Z = o.z + o.dx * w * (k ? 1 : -1); if (list.some((f) => { if (f === e) return false; const q = nearest(f, X, Z); return q.d < deckHalf(f) - 0.2 && Math.abs(along(f, q.s).y - o.y) < 1.2; })) continue;
          out.push({ x: X, z: Z, r: 0.3, top: o.y + 1, what: 'rail', alive: () => true });
        }
      }
      return out;
    },
    dispose() { geo.dispose(); mat.dispose(); deckMesh.geometry.dispose(); top.dispose(); },
  };
}
