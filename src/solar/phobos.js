// Phobos comes too close to Mars and becomes a ring. Three acts:
//  in     its orbit shrinks. Real: tides do that, about 2 cm a year; here tens of millions of years in seconds.
//  heap   Phobos is a heap of boulders (src/nbody/rubble.js, in a worker), and Mars tears it apart by its pull alone.
//  ring   every piece keeps the orbit it was left on. They differ a little, so the pieces spread along the orbit by themselves;
//         that is Kepler's third law and takes days. That the ring then flattens and widens over millions of years is painted.
// Everything hangs on a group around Mars, in km, with x and y in the plane of the orbit.
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';
import { rng } from '../galaxy/units.js';
import { MARS } from '../nbody/rubble.js';

export const FROM = 5750, SHRINK = 0.03;                  // km from the middle of Mars where the heap takes over; km/s it goes on falling (invented)
const TODAY = 9376, FALL = 13, RING = 46;                 // km; seconds for the first and the last act
const PACE = 1100, WATCH = 480;                           // seconds of the heap per second here, at most; and while it breaks
const GATE = 0.97, NOON = 5000;                           // share of the first act where it waits for the heap; s after letting go when the Sun stands above it
const fallTo = (x) => TODAY + (FROM - TODAY) * (1 - (1 - x) ** 1.6), turning = (x) => 1.15 * (FROM / fallTo(x)) ** 1.5 * (1 - 0.55 * smooth(0.75, 1, x));   // km; radians per second here
const turnFrom = (x) => { let s = 0; for (let k = 0; k < 400; k++) s += turning(x + (1 - x) * (k + 0.5) / 400); return s * (1 - x) / 400 * FALL; };
const DAY = 86400, YEAR = 365.25 * DAY;
export const sizeFor = ({ low, high }) => (low ? { n: 900, dust: 8000, ring: 20000, detail: 1 } : high ? { n: 3500, dust: 60000, ring: 260000, detail: 3 } : { n: 1800, dust: 26000, ring: 90000, detail: 2 });

// How much time has passed since it broke up, s, when the last act has run for x (0..1): from hours to 50 million years,
// ten times as much in every stretch of the same length
export const sinceBreakup = (x) => 3 * 3600 * 10 ** (x * Math.log10(5e7 * YEAR / (3 * 3600)));
export function inWords(s) {
  const f = (v, one, many) => { const n = v < 10 ? Math.round(v * 10) / 10 : v < 1000 ? Math.round(v) : Number(v.toPrecision(2)); return `${n.toLocaleString('en')} ${n === 1 ? one : many}`; };
  return s < 2 * DAY ? f(s / 3600, 'hour', 'hours') : s < 2 * YEAR ? f(s / DAY, 'day', 'days') : s < 1e6 * YEAR ? f(s / YEAR, 'year', 'years') : f(s / YEAR / 1e6, 'million years', 'million years');
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const LIGHT = /* glsl */ `
  uniform vec3 uSun;                                      // towards the Sun, in the group's axes
  float sunlit(vec3 p) { float t = -dot(p, uSun); if (t <= 0.0) return 1.0; return smoothstep(${(MARS.radius * 0.98).toFixed(1)}, ${(MARS.radius * 1.03).toFixed(1)}, sqrt(max(dot(p, p) - t * t, 0.0))); }`;
const PLACES = /* glsl */ `
  uniform sampler2D tWas, tIs; uniform float uMix;
  vec3 grain(int i, out float r) { ivec2 c = ivec2(i % 64, i / 64); vec4 a = texelFetch(tWas, c, 0), b = texelFetch(tIs, c, 0); r = b.w; return mix(a.xyz, b.xyz, uMix); }`;

// host: { bodies' places and the camera, see system.js }
export function createPhobosShow({ parent, amount, LOG_V, LOG_F, onEvent }) {
  const group = new THREE.Group(); group.matrixAutoUpdate = false; group.visible = false; parent.add(group);
  const S = { act: null, on: false, t: 0, x: 0, a: TODAY, loose: 0, bonds: 1, ready: false, turn: 0 };
  const u = { tWas: { value: null }, tIs: { value: null }, uMix: { value: 0 }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uLoose: { value: 0 }, uPx: { value: 1 }, uTime: { value: 0 }, uShare: { value: 0 }, uFade: { value: 1 }, uAge: { value: 0 }, uSpin: { value: 0 }, uWide: { value: 0 }, uFlat: { value: 0 }, uSmooth: { value: 0 } };
  let worker = null, rocks = null, dust = null, pieces = null, sheet = null, sizes = null, frames = [], was = null, is = null, shown = 0, clock = 0, orbits = null, fallen = 0;
  const middle = [TODAY, 0, 0];

  function buildHeap(size) {
    sizes = size; const n = size.length, h = Math.ceil(n / 64);
    const tex = () => { const t = new THREE.DataTexture(new Float32Array(4 * 64 * h), 64, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; return t; };
    u.tWas.value = tex(); u.tIs.value = tex();
    const ball = new THREE.IcosahedronGeometry(1, amount.detail), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', ball.attributes.position); geo.instanceCount = n;
    rocks = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: `${LOG_V} precision highp sampler2D; ${PLACES} ${NOISE_GLSL}
      varying vec3 vP, vO; varying float vH;
      void main() {
        float r, s = float(gl_InstanceID); vec3 at = grain(gl_InstanceID, r), o = normalize(position);
        vec3 seed = vec3(s * 1.37, s * 0.71, s * 2.13);
        float h = 0.30 * snoise(o * 0.9 + seed) + 0.13 * snoise(o * 2.3 + seed) + ${amount.detail > 1 ? '0.05 * snoise(o * 5.5 + seed)' : '0.0'};
        vec3 p = o * (1.12 + h) * r; p *= vec3(1.0, 0.86 + 0.2 * fract(s * 0.618), 0.92);
        vO = o * 3.0 + seed; vH = fract(s * 0.3819); vP = at + p;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
        #include <logdepthbuf_vertex>
      }`, fragmentShader: `${LOG_F} ${LIGHT} ${NOISE_GLSL} varying vec3 vP, vO; varying float vH;
      void main() {
        #include <logdepthbuf_fragment>
        vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
        float grit = 0.5 + 0.5 * snoise(vO * 2.0), fine = 0.5 + 0.5 * snoise(vO * 7.0);
        n = normalize(n + 0.38 * vec3(fine - 0.5, snoise(vO * 7.0 + 9.0) * 0.5, snoise(vO * 7.0 - 9.0) * 0.5) + 0.25 * vec3(snoise(vO * 19.0), snoise(vO * 19.0 + 5.0), snoise(vO * 19.0 - 5.0)));
        vec3 col = mix(vec3(0.13, 0.092, 0.072), vec3(0.32, 0.235, 0.185), 0.55 * vH + 0.45 * grit) * (0.66 + 0.5 * fine);
        float day = max(dot(n, uSun), 0.0) * max(sunlit(vP), 0.16);       // (in the shadow of Mars it would really be black)
        vec3 up = normalize(vP);                            // the light Mars throws back
        vec3 lit = col * (2.6 * day * vec3(1.0, 0.97, 0.92) + 0.20 * vec3(1.0, 0.55, 0.35) * max(-dot(n, up), 0.0) * max(dot(up, uSun) + 0.2, 0.0) + 0.012);
        gl_FragColor = vec4(pow(lit, vec3(0.4545)), 1.0);
      }` })); rocks.frustumCulled = false; group.add(rocks);
    const dg = new THREE.BufferGeometry(); dg.setDrawRange(0, amount.dust);
    dust = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { ...u, uN: { value: n } }, transparent: true, depthWrite: false, vertexShader: `${LOG_V} precision highp sampler2D; ${PLACES} ${LIGHT} uniform float uLoose, uPx, uN; varying vec4 vC;
      float hash(int i, int k){ uint h = uint(i) * 747796405u + uint(k) * 2891336453u + 1u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; return float((h >> 22u) ^ h) / 4294967295.0; }
      void main() {
        int i = gl_VertexID; float r; vec3 at = grain(int(hash(i, 1) * uN), r);
        vec3 o = vec3(hash(i, 2), hash(i, 3), hash(i, 4)) + vec3(hash(i, 5), hash(i, 6), hash(i, 7)) - 1.0;
        at += o * vec3(1.0, 1.0, 0.5) * mix(1.5, 26.0, uLoose * uLoose) * (0.3 + hash(i, 8));
        vec4 mv = modelViewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        float big = (0.5 + 2.6 * hash(i, 9)) * mix(0.5, 1.6, uLoose), px = length(modelViewMatrix[0].xyz) * big * uPx / max(-mv.z, 1e-12);
        gl_PointSize = clamp(px, 1.3, 46.0);
        float a = smoothstep(0.0, 0.25, uLoose) * 0.075 * clamp(px * px / 1.7, 0.16, 1.0) * mix(1.0, 0.35, smoothstep(6.0, 40.0, px));
        vC = vec4(vec3(0.66, 0.50, 0.40) * (0.20 + 0.80 * sunlit(at)), a);
      }`, fragmentShader: `${LOG_F} varying vec4 vC; void main() {
        #include <logdepthbuf_fragment>
        vec2 c = gl_PointCoord * 2.0 - 1.0; float d = dot(c, c); if (d > 1.0) discard; gl_FragColor = vec4(vC.rgb, vC.a * (1.0 - d) * (1.0 - d)); }` })); dust.frustumCulled = false; dust.renderOrder = 3; group.add(dust);
  }
  function buildRing(el) {
    orbits = el; const n = el.length / 6, m = amount.ring, r = rng(31), A = new Float32Array(4 * m), B = new Float32Array(4 * m), order = [];
    for (let i = 0; i < n; i++) if (el[6 * i + 1] < 0.12 && el[6 * i] > 4000 && el[6 * i] < 8000) order.push(i);
    fallen = n - order.length;
    for (let k = 0; k < m; k++) {
      const i = 6 * order[Math.floor(r() * order.length)], g = () => r() + r() + r() - 1.5;
      const a = el[i] + 7 * g(), ma = el[i + 5] + 0.0016 * g(), e = el[i + 1], peri = el[i + 3] + el[i + 4], inc = el[i + 2];
      A.set([a, e, peri, ma], 4 * k); B.set([inc, el[i + 3], r(), r()], 4 * k);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * m), 3)); g.setAttribute('aEl', new THREE.BufferAttribute(A, 4)); g.setAttribute('aMore', new THREE.BufferAttribute(B, 4));
    // uAge: seconds, for how far the pieces have drifted apart. uSpin: how far a piece at FROM has turned, which is shown slowed down
    pieces = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `${LOG_V} ${LIGHT} attribute vec4 aEl, aMore; uniform float uAge, uSpin, uWide, uFlat, uPx, uSmooth; varying vec4 vC;
      void main() {
        float far = 4050.0 + 2700.0 * pow(aMore.z, 0.85), a = mix(aEl.x, far, uWide), e = aEl.y * uFlat;
        float M = aEl.w + uSpin + uAge * (sqrt(${MARS.gm.toFixed(2)} / (aEl.x * aEl.x * aEl.x)) - ${Math.sqrt(MARS.gm / FROM ** 3).toExponential(8)});
        M = mod(M + uWide * uSpin * (pow(${FROM.toFixed(1)} / a, 1.5) - 1.0), 6.28318531);
        float nu = M + 2.0 * e * sin(M) + 1.25 * e * e * sin(2.0 * M), r = a * (1.0 - e * e) / (1.0 + e * cos(nu)), f = aEl.z + nu;
        vec3 p = vec3(r * cos(f), r * sin(f), r * sin(aMore.x * uFlat) * sin(f - aMore.y) + (aMore.w - 0.5) * mix(14.0, 3.0, uSmooth));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        float big = 0.6 + 3.0 * aMore.w * aMore.w * aMore.w, px = length(modelViewMatrix[0].xyz) * big * 3.0 * uPx / max(-mv.z, 1e-12);
        gl_PointSize = clamp(px, 1.4, 9.0);
        vC = vec4(vec3(0.92, 0.72, 0.56) * (0.6 + 0.5 * aMore.w) * (0.05 + 0.95 * sunlit(p)), (0.20 + 0.6 * aMore.w * aMore.w) * mix(1.0, 0.45, uSmooth));
      }`, fragmentShader: `${LOG_F} uniform float uFade; varying vec4 vC; void main() {
        #include <logdepthbuf_fragment>
        vec2 c = gl_PointCoord * 2.0 - 1.0; float d = dot(c, c); if (d > 1.0) discard; gl_FragColor = vec4(vC.rgb, vC.a * uFade * (1.0 - 0.7 * d)); }` })); pieces.frustumCulled = false; pieces.renderOrder = 4; group.add(pieces);
    // what is too fine to be seen as pieces
    const flat = new THREE.RingGeometry(3950, 6850, 256, 1);
    sheet = new THREE.Mesh(flat, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `${LOG_V} varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`, fragmentShader: `${LOG_F} ${LIGHT} ${NOISE_GLSL} uniform float uSmooth, uWide; varying vec3 vP; void main() {
        #include <logdepthbuf_fragment>
        float r = length(vP.xy), t = (r - 4050.0) / 2700.0;
        float fine = 0.5 + 0.5 * snoise(vec3(t * 26.0, 0.5, 3.0)), finer = 0.5 + 0.5 * snoise(vec3(t * 95.0, 1.5, 7.0));
        float a = smoothstep(0.0, 0.10, t) * (1.0 - smoothstep(0.80, 1.0, t)) * (0.32 + 0.42 * fine + 0.22 * finer) * (1.0 - 0.75 * smoothstep(0.012, 0.0, abs(t - 0.61)));
        vec3 col = mix(vec3(0.60, 0.42, 0.32), vec3(0.93, 0.76, 0.60), clamp(fine * 0.7 + finer * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(col * (0.04 + 0.96 * sunlit(vP)), a * uSmooth * 0.86);
      }` })); sheet.frustumCulled = false; sheet.renderOrder = 3; group.add(sheet);
  }
  function upload(tex, pos) { const d = tex.image.data; for (let i = 0; i < sizes.length; i++) { d[4 * i] = pos[3 * i]; d[4 * i + 1] = pos[3 * i + 1]; d[4 * i + 2] = pos[3 * i + 2]; d[4 * i + 3] = sizes[i]; } tex.needsUpdate = true; }
  function next() {
    const f = frames.shift(); if (!f) return false;
    const old = u.tWas.value; u.tWas.value = u.tIs.value; u.tIs.value = old; upload(old, f.pos);
    if (is === null) upload(u.tWas.value, f.pos);
    was = is ?? f; is = f; shown = was.t; worker.postMessage({ cmd: 'more', back: f.pos }, [f.pos.buffer]);
    if (S.loose < 0.02 && f.loose >= 0.02) onEvent({ what: 'breaks', km: Math.round(Math.hypot(...f.c)) });
    S.loose = f.loose; S.bonds = f.bonds; return true;
  }
  // sun: the angle of the Sun along the orbit. The heap is let go so that it breaks by day
  function start(sun = 0) {
    stop(); S.on = true; Object.assign(S, { act: 'in', t: 0, x: 0, a: TODAY, loose: 0, bonds: 1, ready: false, turn: 0, base: 0 });
    const goal = sun - NOON * Math.sqrt(MARS.gm / FROM ** 3), whole = turnFrom(0); S.haste = (goal + 2 * Math.PI * Math.max(1, Math.round((whole - goal) / 2 / Math.PI))) / whole; S.gate = (whole - turnFrom(GATE)) * S.haste; clock = shown = 0;
    for (const k of ['uLoose', 'uSpin', 'uAge', 'uWide', 'uSmooth', 'uMix']) u[k].value = 0; u.uFlat.value = 1;
    worker = new Worker(new URL('../nbody/rubble.worker.js', import.meta.url), { type: 'module' });
    const mine = worker;                                  // (what an earlier run still had on its way does not count)
    worker.onerror = (e) => { if (mine !== worker) return; stop(); onEvent({ what: 'failed', message: e.message || 'the worker did not start' }); };
    worker.onmessage = ({ data }) => {
      if (mine !== worker) return;
      if (data.cmd === 'failed') { stop(); onEvent({ what: 'failed', message: data.message }); } else if (data.cmd === 'ready') { buildHeap(data.size); S.ready = true; rocks.visible = dust.visible = false; } else if (data.cmd === 'frame') frames.push(data); else if (data.cmd === 'orbits') { buildRing(data.orbits); pieces.visible = sheet.visible = false; }
    };
    worker.postMessage({ cmd: 'init', n: amount.n, from: FROM, shrink: SHRINK });
    onEvent({ what: 'start' });
  }
  function stop() {
    if (!S.on) return; S.on = false; S.act = null; worker?.terminate(); worker = null; frames = []; was = is = null; orbits = null; group.visible = false;
    for (const o of [rocks, dust, pieces, sheet]) if (o) { group.remove(o); o.geometry.dispose(); o.material.dispose(); }
    u.tWas.value?.dispose(); u.tIs.value?.dispose(); u.tWas.value = u.tIs.value = null; rocks = dust = pieces = sheet = null;
  }
  // dt: seconds since the last picture, 0 while time stands still
  function step(dt) {
    if (!S.on) return;
    clock += dt; u.uTime.value = clock;
    if (S.act === 'in') {
      // waits near the end for the heap, should that take longer: another time round, so that it still breaks by day
      const was = S.turn; S.turn += dt * turning(S.x) * S.haste; let x = S.x + dt / FALL;
      if (S.x <= GATE && x > GATE) { x = GATE; if (S.turn >= S.gate) { if (S.ready && frames.length > 3) { x = GATE + 1e-6; S.turn = Math.min(S.turn, Math.max(was, S.gate)); } else S.gate += 2 * Math.PI; } }
      S.x = Math.min(1, x); S.a = fallTo(S.x); S.t = 30e6 * YEAR * S.x;
      middle[0] = S.a * Math.cos(S.turn); middle[1] = S.a * Math.sin(S.turn); middle[2] = 0;
      if (S.x >= 1) { S.act = 'heap'; S.base = S.turn; next(); next(); clock = 0; onEvent({ what: 'heap' }); }
    } else if (S.act === 'heap') {
      // no faster than the worker can keep up
      shown += dt * (S.loose > 0.002 && S.loose < 0.75 ? WATCH : PACE) * Math.min(1, 0.25 + frames.length / 8);
      while (shown >= is.t) { const at = shown; if (is.end && orbits) { S.act = 'ring'; S.x = 0; S.loose = 1; onEvent({ what: 'ring' }); break; } if (!next()) { shown = is.t - 1e-3; break; } shown = at; }
      if (S.act === 'heap') { const k = u.uMix.value = Math.min(1, Math.max(0, (shown - was.t) / Math.max(1e-6, is.t - was.t))); for (let c = 0; c < 3; c++) middle[c] = was.c[c] + (is.c[c] - was.c[c]) * k; S.t = shown; S.a = Math.hypot(...middle); }
      u.uLoose.value += (Math.sqrt(S.loose) - u.uLoose.value) * (1 - Math.exp(-0.8 * dt));
    } else if (S.act === 'ring') {
      const old = S.x; S.x = Math.min(1, S.x + dt / RING); const T = sinceBreakup(S.x); S.t = T;
      u.uAge.value = Math.min(T - sinceBreakup(0), 3 * YEAR); u.uSpin.value = (u.uSpin.value + dt * 0.5); if (old < 1 && S.x === 1) onEvent({ what: 'done' });
      u.uFlat.value = 1 - 0.97 * smooth(0.40, 0.62, S.x); u.uWide.value = smooth(0.55, 0.97, S.x); u.uSmooth.value = smooth(0.62, 0.95, S.x);
    }
    const heap = S.act === 'heap', ring = S.act === 'ring';
    if (rocks) rocks.visible = dust.visible = heap; if (pieces) { pieces.visible = ring; sheet.visible = ring && u.uSmooth.value > 0; }
  }
  // at: where Mars is drawn; e1, e2, e3: the axes of the orbit there; km: how long a km is drawn; sun: where the Sun is drawn
  const M = new THREE.Matrix4(), inv = new THREE.Quaternion(), v = new THREE.Vector3(), q1 = new THREE.Vector3(), q2 = new THREE.Vector3();
  function place(at, e1, e2, e3, km, sun, px, fade) {
    group.visible = S.on && fade > 0; if (!group.visible) return;
    // the heap was let go at the angle its orbit had reached
    const a = S.act === 'in' ? 0 : S.base; q1.copy(e1).multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)); q2.copy(e2).multiplyScalar(Math.cos(a)).addScaledVector(e1, -Math.sin(a));
    M.makeBasis(q1, q2, e3); inv.setFromRotationMatrix(M).invert(); u.uSun.value.copy(v.copy(sun).sub(at).normalize().applyQuaternion(inv));
    group.matrix.copy(M).scale(v.set(km, km, km)).setPosition(at); group.matrixWorldNeedsUpdate = true; u.uPx.value = px; u.uFade.value = fade;
  }
  // where the middle of Phobos is, km from Mars along e1, e2, e3
  function at(out) {
    const a = S.act === 'in' ? 0 : S.base ?? 0; out[0] = middle[0] * Math.cos(a) - middle[1] * Math.sin(a); out[1] = middle[0] * Math.sin(a) + middle[1] * Math.cos(a); out[2] = middle[2]; return out;
  }
  return { state: S, start, stop, step, place, at, amount, get orbits() { return orbits; }, get fallen() { return fallen; }, get waiting() { return frames.length; },
    skip() { if (S.act === 'in') { S.x = GATE; S.turn = S.gate - 0.02; } else if (S.act === 'ring') S.x = 0.9999; } };
}
