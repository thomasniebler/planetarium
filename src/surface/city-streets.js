// Traffic on the streets of a city world: cars without wheels that hover a hand's breadth above the road, on the ways of
// street-ways.js. They stop for whoever stands in the road, and the rover can knock them out of the way (wrecks.js, as on
// Earth). Near by they are drawn as such, further off as lamps. Invented, like the city; nobody is on board.
import * as THREE from 'three';
import { patchMaterial } from './noise.js';
import { createWrecks, BUILT } from '../earth/wrecks.js';
import { createWays, along, step, HOOD } from './street-ways.js';
import { createLamps } from './city-traffic.js';
import { BLOCK } from './city.js';

export const SIZES = { pod: { m: 1100, L: 4.5, W: 1.94, H: 1.62, axles: [-1.5, 1.5] }, cargo: { m: 2600, L: 6.6, W: 2.2, H: 2.7, axles: [-2.3, 2.3] }, shuttle: { m: 7500, L: 11.5, W: 2.5, H: 2.95, axles: [-4, 4] } };
Object.assign(BUILT, SIZES);
const HOVER = 0.26, KINDS = Object.keys(SIZES);
const PAINT = [0xe4e6e6, 0xd5d8da, 0x23272c, 0x6f7a84, 0x9c2a1f, 0x1f4a6e, 0xc99a2e, 0x2f5d4a, 0xb8c4c8, 0x7a4a6a].map((c) => new THREE.Color(c));

const lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const line = (k, t) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return lerp(k[i - 1][1], k[i][1], ease((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]))); return k.at(-1)[1]; };
// t: 0 at the back, 1 at the nose. top: height of the roof; belt: where the glass begins; narrow: how much the roof is drawn in; p: how square it is
const FORM = {
  pod: { top: [[0, 1.02], [0.1, 1.2], [0.36, 1.6], [0.6, 1.62], [0.84, 1.06], [1, 0.74]], belt: [[0, 0.92], [0.5, 0.86], [1, 0.7]], narrow: 0.24, p: 3.4, round: 0.7, low: 0.1 },
  cargo: { top: [[0, 2.68], [0.68, 2.7], [0.8, 2.5], [0.95, 1.5], [1, 1.2]], belt: [[0, 1.2], [0.7, 1.15], [1, 1.0]], narrow: 0.07, p: 7, round: 0.4, low: 0.1 },
  shuttle: { top: [[0, 2.8], [0.1, 2.94], [0.9, 2.95], [1, 2.7]], belt: [[0, 1.05], [1, 0.95]], narrow: 0.06, p: 7, round: 0.75, low: 0.1 },
};
// rings along z (the nose at +z), closed at both ends
export function hull(kind, low = false) {
  const { L, W } = SIZES[kind], F = FORM[kind], m = low ? 16 : 40, ts = [], P = [], idx = [], ends = low ? 4 : 9, mid = low ? 8 : 26, e = F.round / L;
  for (let i = 0; i <= ends; i++) ts.push(e * (1 - Math.cos(i / ends * Math.PI / 2))); for (let i = 1; i < mid; i++) ts.push(lerp(e, 1 - e, i / mid)); for (let i = ends; i >= 0; i--) ts.push(1 - e * (1 - Math.cos(i / ends * Math.PI / 2)));
  for (const t of ts) {
    const near = Math.min(t, 1 - t) / e, close = near >= 1 ? 1 : Math.pow(Math.max(0, 1 - (1 - near) ** 2.4), 1 / 2.4), top = line(F.top, t), y0 = (F.low + top) / 2, half = (top - F.low) / 2;
    for (let k = 0; k <= m; k++) {
      const a = k / m * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), r = (Math.abs(c) ** F.p + Math.abs(s) ** F.p) ** (-1 / F.p), y = y0 + r * s * half * (0.55 + 0.45 * close) * (close > 0 ? 1 : 0.999), up = Math.max(0, (y - line(F.belt, t)) / Math.max(0.2, top - line(F.belt, t)));
      P.push(r * c * W / 2 * (0.62 * close + 0.38 * Math.min(1, close * 3)) * (1 - F.narrow * Math.min(1, up) ** 1.4) * (y < 0.45 ? 0.9 + 0.1 * ease((y - F.low) / 0.35) : 1), y, (t - 0.5) * L);
    }
  }
  const n = ts.length; for (let i = 0; i + 1 < n; i++) for (let k = 0; k < m; k++) { const a = i * (m + 1) + k, b = a + m + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * (m + 1), b = a + m, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; for (const k of [a, b]) N.setXYZ(k, x / l, y / l, z / l); }
  for (const [i, d] of [[0, -1], [n - 1, 1]]) for (let k = 0; k <= m; k++) N.setXYZ(i * (m + 1) + k, 0, 0, d);
  return g;
}

// Glass, seams and lamps are drawn by where a point lies on the body, so their edges are sharp from any distance
const GLASS = {
  pod: `float belt = mix(0.95, 0.80, smoothstep(-2.0, 1.9, p.z)); pane = above(p.y - belt); pane *= 1.0 - above(p.y - (belt + 0.02)) * 0.0;
    float roof = above(n.y - 0.86) * within(p.z, -1.25, 0.55); pane *= 1.0 - roof; float post = 1.0 - above(abs(p.z + 0.72 + (p.y - belt) * 0.35) - 0.045); pane *= 1.0 - post * side; pane *= within(p.z, -2.0, 1.72);
    seam = max(rib(p.z - 0.62, 0.006), rib(p.z + 0.72, 0.006)) * within(p.y, 0.3, belt) * side; seam = max(seam, rib(p.y - 0.3, 0.007) * side);
    lampF = within(p.y, 0.565, 0.615) * above(p.z - 1.95); lampB = within(p.y, 0.76, 0.815) * above(-p.z - 1.9);`,
  cargo: `pane = above(p.y - 1.25) * above(p.z - 1.75) * (1.0 - above(n.y - 0.9)); float post = 1.0 - above(abs(p.z - 1.95) - 0.05); pane *= 1.0 - post * side;
    second = 1.0 - above(p.z - 1.55); seam = rib(p.z - 1.55, 0.02); seam = max(seam, max(rib(p.z + 0.9, 0.008), rib(p.y - 0.42, 0.01) * side)); rib_ = second * side * within(p.y, 0.55, 2.45) * (0.5 + 0.5 * cos(p.z * 25.0));
    lampF = within(p.y, 0.72, 0.79) * above(p.z - 2.9); lampB = max(within(p.y, 0.62, 0.7), within(p.y, 2.36, 2.42)) * above(-p.z - 3.1);`,
  shuttle: `pane = above(p.y - 1.05) * (1.0 - above(p.y - 2.5)); float q = p.z / 1.55, post = 1.0 - above(abs(fract(q) - 0.5) * 1.55 - 0.735 + 0.0); post = above(abs(fract(q) - 0.5) * 1.55 - 0.735); pane *= 1.0 - post * side * within(p.z, -4.9, 4.9);
    pane = max(pane, above(p.y - 0.75) * (1.0 - above(p.y - 2.62)) * above(p.z - 5.2)); seam = max(rib(p.z - 1.55, 0.008), rib(p.z - 0.02, 0.008)) * within(p.y, 0.32, 2.5) * side; second = within(p.y, 0.3, 0.52);
    lit = pane * side * mix(0.25, 0.8, smoothstep(1.0, 2.45, p.y)) * (0.8 + 0.2 * sin(floor(q) * 2.4)); lampF = within(p.y, 0.6, 0.66) * above(p.z - 5.3); lampB = within(p.y, 0.8, 0.88) * above(-p.z - 5.3); sign = within(p.y, 2.62, 2.78) * above(p.z - 5.3) * within(p.x, -0.75, 0.75);`,
};
export function paint(kind, day) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.34 });
  patchMaterial(mat, `street-${kind}`, {
    uniforms: { uDay: day }, vertexPars: 'attribute float iOn; varying vec3 vP, vN0; varying float vOn;', vertexBegin: 'vP = position; vN0 = normal; vOn = iOn;',
    fragPars: `uniform float uDay; varying vec3 vP, vN0; varying float vOn; float gPane;
      float above(float d) { float w = max(fwidth(d), 1e-4); return clamp(d / w + 0.5, 0.0, 1.0); } float within(float v, float a, float b) { return above(v - a) * (1.0 - above(v - b)); } float rib(float d, float w) { float f = max(fwidth(d), 1e-4); return clamp((w + f * 0.5 - abs(d)) / f, 0.0, 1.0) * min(1.0, 2.0 * w / f); }`,
    fragColor: `vec3 p = vP, n = normalize(vN0), glowS = vec3(0.0); float side = above(abs(n.x) - 0.6), pane = 0.0, seam = 0.0, lampF = 0.0, lampB = 0.0, second = 0.0, rib_ = 0.0, lit = 0.0, sign = 0.0; ${GLASS[kind]}
      float sill = 1.0 - above(p.y - 0.27), night = 1.0 - uDay; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.63, 0.62) * (1.0 - 0.18 * rib_), second); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.016, 0.02), pane); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), max(max(sill, sign), seam * (1.0 - pane) * 0.85));
      float lamps = max(lampF, lampB); diffuseColor.rgb = mix(diffuseColor.rgb, lampF > lampB ? vec3(0.8) : vec3(0.3, 0.01, 0.01), lamps); gPane = pane; pane *= 1.0 - lamps;
      glowS = lampF * vec3(1.0, 0.96, 0.88) * (0.9 + 5.0 * night) + lampB * vec3(1.0, 0.03, 0.02) * (0.5 + 2.2 * night) + pane * (0.012 + lit * 0.45) * vec3(1.0, 0.8, 0.55) * night + sign * vec3(1.0, 0.55, 0.1) * (0.6 + 0.8 * night) * step(0.45, fract(p.x * 9.0)) * step(0.3, fract(p.y * 25.0));
      if (n.y < -0.7) glowS += vec3(0.25, 0.65, 1.0) * (0.35 + 1.2 * night); glowS *= vOn;`,
    fragEmissive: 'totalEmissiveRadiance += glowS;',
  });
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (sh) => { was(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.06, gPane);'); };
  return mat;
}
// what a car does to the road under it: a soft shadow by day, a blue shine and the light of its lamps by night
function under(kind, day) {
  const { L, W } = SIZES[kind], z0 = -L / 2 - 1.2, z1 = L / 2 + 15, w = W / 2 + 3.2, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, z0, w, 0, z0, w, 0, z1, -w, 0, z1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  return [g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uDay: day },
    vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vQ; void main() { vQ = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec2 vQ; uniform float uDay; void main() {\n#include <logdepthbuf_fragment>
      vec2 q = abs(vQ) - vec2(${(W / 2 - 0.35).toFixed(2)}, ${(L / 2 - 0.35).toFixed(2)}); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), k = smoothstep(0.75, -0.35, d), ahead = vQ.y - ${(L / 2 - 0.2).toFixed(2)}, wide = 0.9 + 0.17 * ahead;
      float beam = smoothstep(0.0, 1.6, ahead) * pow(max(0.0, 1.0 - ahead / 15.2), 1.4) * smoothstep(wide, wide * 0.3, abs(vQ.x)), night = 1.0 - uDay;
      gl_FragColor = vec4((vec3(0.12, 0.42, 0.8) * smoothstep(1.2, -0.2, d) * 0.2 + vec3(1.0, 0.93, 0.8) * beam * 0.3) * night, k * mix(0.3, 0.62, uDay));
    }` })];
}

export function createStreets({ map, hf, dens, low, shadows, walls = () => {}, deck = () => -1e9, blocked, clock = () => Date.now() / 1000 }) {
  const NEAR = low ? 170 : 420, FAR = low ? 380 : 900, CAP = low ? 60 : 260, MOST = low ? 500 : 2600, group = new THREE.Group(), day = { value: 1 }, B = map.boroughs, ways = createWays(B, hf.field, dens, blocked);
  const cars = {}, shades = {}; for (const k of KINDS) {
    const g = hull(k, low), m = cars[k] = new THREE.InstancedMesh(g, paint(k, day), CAP), on = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1); g.setAttribute('iOn', on); m.setColorAt(0, PAINT[0]); m.castShadow = m.receiveShadow = shadows;
    const [sg, sm] = under(k, day), s = shades[k] = new THREE.InstancedMesh(sg, sm, CAP); s.renderOrder = 1; for (const o of [m, s]) { o.count = 0; o.frustumCulled = false; group.add(o); }
  }
  const lamps = createLamps(2 * MOST); group.add(lamps.points);
  const hoods = new Map(), done = new Map(), lost = new Map(); let todo = [], at = null, live = [], now = null, shown = [];
  const height = (x, z, y) => Math.max(hf.H(x, z), deck(x, z, y));
  const wrecks = createWrecks({ ground: height, walls, others: () => shown, freed(o) { o.off = true; lost.set(o.id, o); } });
  // which ways there are round (x, z), nearest first; they are laid a few at a time
  function plan(x, z) {
    at = { x, z, b: map.where(x, z).b, frame: hf.frame }; todo = []; const keep = new Set(), S = HOOD * BLOCK, n = Math.ceil(FAR / S);
    for (const A of map.near(x, z, FAR + 1700)) {
      const [cx, cz] = map.into(A, x, z), gi = Math.floor(cx / S), gj = Math.floor(cz / S);
      for (let i = gi - n; i <= gi + n; i++) for (let j = gj - n; j <= gj + n; j++) { const d = Math.hypot((i + 0.5) * S - cx, (j + 0.5) * S - cz); if (d > FAR + 0.5 * S || Math.hypot((i + 0.5) * S, (j + 0.5) * S) > 2100) continue; const id = `${A.id}/${i},${j}`; keep.add(id); if (!hoods.has(id)) todo.push([d, id, () => ways.hood(A, i, j)]); }
      for (const l of B.links(A)) { const O = l.b, id = `${Math.min(A.id, O.id)}-${Math.max(A.id, O.id)}`; if (keep.has(id)) continue; keep.add(id); if (!hoods.has(id)) { const a = A.id < O.id ? A : O, q = B.links(a).find((e) => e.b.id === (a === A ? O : A).id); if (q) todo.push([300, id, () => { const w = ways.boulevard(a, q); return w ? [w] : []; }]); } }
    }
    for (const id of [...hoods.keys()]) if (!keep.has(id)) hoods.delete(id); todo.sort((a, b) => a[0] - b[0]); live = [...hoods.values()].flat();
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(0, 0, 0, 'YXZ'), v4 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  function draw(o, n, t, on) {
    const k = n[o.kind]; if (k >= CAP) return; n[o.kind]++; const lift = on ? HOVER + 0.02 * Math.sin(t * 1.7 + 40 * o.dice) : 0; q4.setFromEuler(e4.set(o.pitch, o.yaw, o.roll ?? 0)); cars[o.kind].setMatrixAt(k, m4.compose(v4.set(o.x, o.y + lift, o.z), q4, one)); cars[o.kind].setColorAt(k, PAINT[Math.floor(o.dice ** 1.4 * PAINT.length)]); cars[o.kind].geometry.attributes.iOn.array[k] = on;
    if (on) shades[o.kind].setMatrixAt(n[`${o.kind}s`]++, m4.setPosition(o.x, o.y + 0.03, o.z));
  }
  const self = {
    group, wrecks, lamps,
    // everything a visitor at (x, z) can meet, at once (else a little in every picture)
    lay(x, z) { plan(x, z); for (const [, id, f] of todo) hoods.set(id, f()); todo = []; live = [...hoods.values()].flat(); },
    // me: { x, y, z, driving }; others: whoever else may stand in the road, [{ x, y, z, r }]; scale: pixels of a radian
    update(dt, me, others, eye, light, scale) {
      const t = clock(), gap = now === null ? 0 : t - now - dt; day.value = light; now = t;
      // the page stood still longer than it admits (a hidden tab, a long picture): who was waiting has waited on, and does not leap through what is in front
      if (gap > 0.01) for (const w of live) for (const c of w.cars) if (c.late > 0) c.late = (c.late + gap) % w.T;
      if (!at || at.frame !== hf.frame || Math.hypot(me.x - at.x, me.z - at.z) > 60) plan(me.x, me.z);
      if (todo.length) { const t0 = performance.now(); do { const [, id, f] = todo.shift(); hoods.set(id, f()); } while (todo.length && performance.now() - t0 < 1.2); live = [...hoods.values()].flat(); }
      wrecks.update(dt, me); for (const [id, o] of lost) if (!wrecks.list.includes(o) && Math.hypot(o.x - me.x, o.z - me.z) > 60) { lost.delete(id); Object.assign(o, { off: false, late: 0, v: null, body: null, wreck: false, roll: 0, gone: false, by: null, rests: undefined }); }       // (towed away, and back on its rounds)
      const stand = [{ ...me, r: me.driving ? 1.6 : 0.45, me: true }, ...others, ...wrecks.list.map((o) => ({ x: o.x, y: o.y, z: o.z, r: SIZES[o.kind].L * 0.4 }))], n = Object.fromEntries(KINDS.flatMap((k) => [[k, 0], [`${k}s`, 0]])); shown = []; let l = 0; self.count = 0;
      for (const w of live) {
        const v = map.view(w.A), mx = v.x + v.c * w.mid[0] - v.s * w.mid[1], mz = v.z + v.s * w.mid[0] + v.c * w.mid[1], d = Math.hypot(mx - me.x, mz - me.z); if (d > FAR + w.reach) continue;
        const near = stand.filter((b) => Math.hypot(b.x - mx, b.z - mz) < w.reach + 30).map((b) => { const [x, z] = map.into(w.A, b.x, b.z); return { ...b, x, z, y: b.y - hf.frame.sag(b.x, b.z) }; }); if (dt > 0) step(w, dt, t, near, SIZES);
        for (const c of w.cars) {
          if (c.off) continue; const [i, f] = along(w, c.t0 + t - c.late), j = (i + 1) % w.n, k = (i + 2) % w.n, lx = lerp(w.x[i], w.x[j], f), lz = lerp(w.z[i], w.z[j], f), x = v.x + v.c * lx - v.s * lz, z = v.z + v.s * lx + v.c * lz, e = Math.hypot(x - eye.x, z - eye.z); if (e > FAR) continue;
          const dx = lerp(w.x[j] - w.x[i], w.x[k] - w.x[j], f), dz = lerp(w.z[j] - w.z[i], w.z[k] - w.z[j], f), h = Math.hypot(dx, dz) || 1, X = (v.c * dx - v.s * dz) / h, Z = (v.s * dx + v.c * dz) / h, y = lerp(w.y[i], w.y[j], f) + hf.frame.sag(x, z); self.count++;
          c.x = x; c.y = y; c.z = z; c.yaw = Math.atan2(X, Z); c.pitch = -Math.atan2(lerp(w.y[j] - w.y[i], w.y[k] - w.y[j], f), h); c.roll = 0;
          if (e < NEAR) { draw(c, n, t, 1); if (Math.hypot(x - me.x, z - me.z) < 90) shown.push(c); }
          if (e > 70 && l + 1 < 2 * MOST) { const to = ((eye.x - x) * X + (eye.z - z) * Z) / (e || 1), S = SIZES[c.kind], q = (0.2 + 0.8 * Math.abs(to)) * Math.min(1, (e - 70) / 60) * Math.min(1, (FAR - e) / 120), o = Math.sign(to) * S.L / 2; for (const s of [-1, 1]) lamps.put(l++, x + X * o + Z * s * S.W * 0.36, y + 0.95, z + Z * o - X * s * S.W * 0.36, to > 0 ? q : q, to > 0 ? 0.94 * q : 0.05 * q, to > 0 ? 0.82 * q : 0.02 * q); }
        }
      }
      for (const o of wrecks.list) draw(o, n, t, 0);
      for (const k of KINDS) { cars[k].count = n[k]; shades[k].count = n[`${k}s`]; cars[k].instanceMatrix.needsUpdate = cars[k].instanceColor.needsUpdate = cars[k].geometry.attributes.iOn.needsUpdate = shades[k].instanceMatrix.needsUpdate = true; }
      lamps.done(l, light, scale);
    },
    count: 0,
    // the cars a visitor can touch; one that has waited for them for a while
    get cars() { return [...shown, ...wrecks.list]; }, get patient() { return shown.find((c) => c.held?.me && c.waits > 1.2) ?? null; },
    get busy() { return todo.length; }, get ways() { return live; },
    // as the rover meets them (car-physics.js)
    solids(x, z, reach) {
      return self.cars.filter((o) => Math.hypot(o.x - x, o.z - z) < reach + 8).map((o) => { const S = SIZES[o.kind], Y = wrecks.yields(o); return { get x() { return o.x; }, get z() { return o.z; }, hx: S.L / 2, hz: S.W / 2, get c() { return Math.sin(o.yaw); }, get s() { return Math.cos(o.yaw); }, get top() { return o.y + (o.body ? Math.max(1, S.H * Math.abs(o.body.M[4])) : S.H); }, get low() { return o.y - 0.6; }, what: 'car', ref: o, alive: () => !o.gone && (!o.off || !!o.body), yields: Y }; });
    },
    // is there no house between p and a car?
    clear(p, o) { const n = Math.ceil(Math.hypot(o.x - p.x, o.z - p.z) / 3); for (let i = 1; i < n; i++) { const q = { x: lerp(p.x, o.x, i / n), y: p.y + 0.5, z: lerp(p.z, o.z, i / n) }, { x, z } = q; walls(q, 1.6); if (q.x !== x || q.z !== z) return false; } return true; },
    // nobody walks through one
    push(p) {
      for (const o of self.cars) {
        const dx = p.x - o.x, dz = p.z - o.z, S = SIZES[o.kind]; if (Math.abs(dx) + Math.abs(dz) > 14 || p.y > o.y + S.H || p.y < o.y - 3) continue; const s = Math.sin(o.yaw), c = Math.cos(o.yaw), f = dx * s + dz * c, r = dx * c - dz * s, a = S.L / 2 + 0.3, b = S.W / 2 + 0.3; if (Math.abs(f) >= a || Math.abs(r) >= b) continue;
        if (b - Math.abs(r) < a - Math.abs(f)) { const m = (b - Math.abs(r)) * Math.sign(r || 1); p.x += c * m; p.z -= s * m; } else { const m = (a - Math.abs(f)) * Math.sign(f || 1); p.x += s * m; p.z += c * m; }
      }
    },
    // the frame has changed: m: rows of the matrix, turned: by how much. Only what has left its way needs to come along
    carry(m, turned) {
      const go = (p, w) => m.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3] * w), c = Math.cos(turned / 2), s = Math.sin(turned / 2);
      for (const o of wrecks.list) { const b = o.body; b.p = go(b.p, 1); b.v = go(b.v, 0); b.w = go(b.w, 0); const [x, y, z, w] = b.q; b.q = [c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y]; b.turn(); b.pose(); }
    },
    dispose() { for (const o of [...Object.values(cars), ...Object.values(shades)]) { o.geometry.dispose(); o.material.dispose(); o.dispose(); } lamps.dispose(); },
  };
  return self;
}
