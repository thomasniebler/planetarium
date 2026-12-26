// What a street looks like from above: every kind of the map has its own surface, lanes and markings. The same paint goes
// onto the ground (as a picture that the terrain's shader lays over the hills) and onto the decks of bridges. Course and kind
// come from the map; how many lanes there are, and where a kerb or a pavement is, is estimated from the kind and the width.
import * as THREE from 'three';
import { lanesOf, nearest, BRIDGE, TUNNEL, ONE_WAY, STONES, LOOSE, LINK, forCars } from './ways.js';

export const ASPHALT = 0, FAST = 1, SETTS = 2, GRAVEL = 3, SLABS = 4, RUTS = 5, TRACK = 6, TRAM = 7, CYCLE = 8, TROD = 9, STEPS = 10;
export const PLAIN = 0, TOWN_LINE = 1, COUNTRY_LINES = 2, EDGE_LINES = 3, LANES = 4;
// { half: m, surface, marks, walk: width of the pavement on either side, lane: [left edge line, width of a lane, number of lanes, right edge line] }
export function paintOf(e) {
  if (e.ground) return { half: e.width / 2, surface: { gravel: GRAVEL, slabs: SLABS, setts: SETTS }[e.ground], marks: PLAIN, walk: 0, lane: [0, 0, 0, 0] };      // (a drive)
  const c = e.cls, half = c === 15 ? 2.2 : e.width / 2, setts = e.flags & STONES || c === 9, loose = e.flags & LOOSE, out = { half, surface: ASPHALT, marks: PLAIN, walk: 0, lane: [0, 0, 0, 0] };
  if (c === 15) return { ...out, surface: TRACK }; if (c === 16) return { ...out, surface: TRAM }; if (c === 14) return { ...out, half: Math.max(1.3, half), surface: RUTS };
  if (c === 13) return { ...out, surface: STEPS }; if (c === 12) return { ...out, half: Math.max(0.7, half), surface: TROD }; if (c === 11) return { ...out, surface: loose ? GRAVEL : CYCLE }; if (c === 10) return { ...out, surface: loose ? GRAVEL : setts ? SETTS : SLABS };
  if (setts) return { ...out, surface: SETTS, walk: c < 7 ? 1.7 : 0 }; if (loose) return { ...out, surface: GRAVEL };
  const oneWay = e.flags & ONE_WAY, link = e.flags & LINK;
  if (c < 2 && oneWay && !link && e.width >= 7) { const l = lanesOf(e); return { ...out, surface: c ? ASPHALT : FAST, marks: LANES, lane: [l.left - 0.12, l.lane, l.n, l.end + 0.12] }; }
  if (c < 2 || link) return { ...out, surface: c ? ASPHALT : FAST, marks: oneWay || e.width < 5.5 ? EDGE_LINES : COUNTRY_LINES };
  if (e.town) return { ...out, marks: c < 5 && !oneWay && e.width >= 5.8 ? TOWN_LINE : PLAIN, walk: c < 7 ? 1.8 : 0 };
  return { ...out, marks: c < 5 ? (oneWay || e.width < 5.4 ? EDGE_LINES : COUNTRY_LINES) : PLAIN };
}

// px: metres per pixel; lines thinner than that get paler instead of flickering
export const STREET_GLSL = `
  float sh1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float bar(float d, float w, float px) { float f = max(px, 0.01); return clamp((w + f) * 0.5 - abs(d), 0.0, min(f, w)) / f; }
  float dash(float s, float on, float every, float px) { float m = mod(s, every); return mix(clamp((on * 0.5 - abs(m - every * 0.5)) / max(px, 0.02) + 0.5, 0.0, 1.0), on / every, smoothstep(every * 0.25, every * 0.6, px)); }
  // us: metres right of the middle and along; spec: half the width, surface, marks, pavement; cut: where markings begin and end, and 1: stop line there, 2: at the start
  vec4 street(vec2 us, vec4 spec, vec4 lane, vec3 cut, float px) {
    float u = us.x, s = us.y, a = abs(u), half_ = spec.x, near = 1.0 - smoothstep(0.08, 0.3, px); int kind = int(spec.y + 0.5), marks = int(spec.z + 0.5);
    vec3 c = vec3(0.078, 0.076, 0.073); float cover = clamp((half_ - a) / max(px, 0.05) + 0.5, 0.0, 1.0);
    if (kind == ${FAST}) { c = vec3(0.115, 0.113, 0.108); c *= 1.0 - 0.1 * near * step(mod(s, 5.0), 0.05); }
    else if (kind == ${SETTS}) { vec2 q = vec2(u * 7.0, s * 7.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = abs(fract(q) - 0.5); c = vec3(0.195, 0.172, 0.15) * mix(1.0, (0.8 + 0.4 * sh1(floor(q))) * (1.0 - 0.5 * smoothstep(0.36, 0.48, max(f.x, f.y))), near); }
    else if (kind == ${GRAVEL}) c = vec3(0.21, 0.185, 0.15);
    else if (kind == ${SLABS}) { vec2 q = vec2(u, s) / 0.5, f = abs(fract(q) - 0.5); c = vec3(0.215, 0.205, 0.19) * mix(1.0, (0.92 + 0.16 * sh1(floor(q))) * (1.0 - 0.35 * smoothstep(0.46, 0.49, max(f.x, f.y))), near); }
    else if (kind == ${CYCLE}) { c = vec3(0.105, 0.1, 0.094); }
    else if (kind == ${TROD}) { c = vec3(0.2, 0.17, 0.13); cover *= 0.72 * smoothstep(half_, half_ * 0.45, a); }
    else if (kind == ${STEPS}) c = vec3(0.235, 0.22, 0.2) * mix(0.85, 0.55 + 0.6 * smoothstep(0.0, 0.12, mod(s, 0.34)), near);
    else if (kind == ${RUTS}) { c = vec3(0.2, 0.172, 0.13); cover *= mix(0.22, 0.9, smoothstep(0.42, 0.2, abs(a - 0.78))); }
    else if (kind == ${TRACK}) {
      c = vec3(0.165, 0.148, 0.13); cover *= smoothstep(half_, half_ - 0.5, a); float tie = step(a, 1.3) * smoothstep(0.15, 0.12, abs(mod(s, 0.6) - 0.3)); c = mix(c, vec3(0.27, 0.255, 0.235), mix(0.45 * step(a, 1.3), tie, near));
      float rail = bar(a - 0.7525, 0.075, px); c = mix(c, vec3(0.3, 0.27, 0.25), rail);
    } else if (kind == ${TRAM}) { c = vec3(0.24, 0.235, 0.23); cover = max(bar(a - 0.75, 0.07, px), bar(a - 0.69, 0.05, px)); c = mix(vec3(0.02), c, step(0.715, a)); }
    // the tracks of the wheels, and the darker strip that oil leaves between them
    if (kind < 2 && half_ > 2.4) { float w = marks == ${LANES} ? mod(u - lane.x, lane.y) - lane.y * 0.5 : a - half_ * 0.5; c *= 1.0 - 0.12 * smoothstep(0.5, 0.1, abs(abs(w) - 0.8)); }
    if (marks > 0) {
      float on = smoothstep(cut.x - 0.1, cut.x + 0.1, s) * smoothstep(cut.y + 0.1, cut.y - 0.1, s), m = 0.0;
      if (marks == ${TOWN_LINE}) m = bar(u, 0.12, px) * dash(s, 3.0, 9.0, px);
      else if (marks == ${COUNTRY_LINES}) m = max(bar(u, 0.12, px) * dash(s, 4.0, 12.0, px), bar(a - half_ + 0.3, 0.14, px));
      else if (marks == ${EDGE_LINES}) m = bar(a - half_ + 0.3, 0.15, px);
      else { m = max(bar(u - lane.x, 0.2, px), bar(u - lane.w, 0.3, px)); for (float i = 1.0; i < lane.z; i++) m = max(m, bar(u - lane.x - i * lane.y, 0.16, px) * dash(s, 6.0, 18.0, px)); }
      m *= on; int stop = int(cut.z + 0.5);
      if ((stop & 1) == 1 && u > 0.15) m = max(m, bar(s - cut.y - 0.3, 0.45, px) * step(a, half_ - 0.35)); if ((stop & 2) == 2 && u < -0.15) m = max(m, bar(s - cut.x + 0.3, 0.45, px) * step(a, half_ - 0.35));
      c = mix(c, vec3(0.6, 0.6, 0.58) * (0.86 + 0.2 * sh1(floor(us * 9.0)) * near), m);
    }
    if (spec.w > 0.0) {      // a pavement: kerb and slabs
      vec2 q = vec2(a - half_, s) / vec2(0.45, 0.45), f = abs(fract(q) - 0.5); vec3 p = vec3(0.185, 0.178, 0.166) * mix(1.0, (0.9 + 0.2 * sh1(floor(q))) * (1.0 - 0.3 * smoothstep(0.45, 0.49, max(f.x, f.y))), near);
      p = mix(p, vec3(0.29, 0.285, 0.275), bar(a - half_ - 0.08, 0.16, px)); p *= 1.0 - 0.45 * bar(a - half_ + 0.04, 0.1, px);
      c = p; cover = clamp((half_ + spec.w - a) / max(px, 0.05) + 0.5, 0.0, 1.0);
    }
    return vec4(c, cover);
  }`;

// ---- strips along the ways ----
const heading = (e, atA) => { const m = e.at.length - 1, i = atA ? 0 : m, j = atA ? Math.min(m, 1) : Math.max(0, m - 1), dx = e.p[2 * j] - e.p[2 * i], dz = e.p[2 * j + 1] - e.p[2 * i + 1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
// how far from its ends the markings of a street stop, so that they do not run across a junction → [from, to, stop lines]
export function cuts(ways, e) {
  if (e.cut) return e.cut; const out = [0, e.len, 0];
  [e.a, e.b].forEach((n, k) => {
    const others = ways.nodes[n].out.filter((f) => f !== e && forCars(f) && !(f.flags & TUNNEL)); if (others.length < 2) return; const d = heading(e, !k); let room = 0, minor = false;
    for (const f of others) { const h = heading(f, f.a === n), c = d[0] * h[0] + d[1] * h[1]; if (Math.abs(c) > 0.88 || f.cls > e.cls || (f.flags | e.flags) & LINK) continue; room = Math.max(room, f.width / 2 + 0.8); if (f.cls < e.cls && f.cls < 5) minor = true; }
    room = Math.min(room, e.len * 0.45); if (!room) return; if (k) out[1] = e.len - room; else out[0] = room; if (minor && e.width > 5 && !(e.flags & ONE_WAY)) out[2] |= k ? 1 : 2;
  });
  return (e.cut = out);
}
export const FLOATS = 16;      // place, across and along, spec, lane, cut, spare
// one strip: pushes vertices and triangles. y: heights at the points of e, or null for a flat picture; wide: extra metres on either side
export function strip(ways, e, { v, index, y = null, pave = false, caps = true }) {
  const P = paintOf(e), cut = pave ? [0, 0, 0] : cuts(ways, e), W = P.half + (pave ? P.walk : 0) + 0.25, m = e.at.length, first = v.length / FLOATS;
  const put = (x, h, z, u, s, c = cut) => { v.push(x, h, z, u, s, P.half, P.surface, pave ? 0 : P.marks, pave ? P.walk : 0, ...P.lane, c[0], c[1], c[2]); };
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1); let ax = e.p[2 * i] - e.p[2 * a], az = e.p[2 * i + 1] - e.p[2 * a + 1], bx = e.p[2 * b] - e.p[2 * i], bz = e.p[2 * b + 1] - e.p[2 * i + 1]; const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb;
    let dx = ax + bx, dz = az + bz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const k = i && i < m - 1 ? Math.min(1.5, 1 / Math.max(0.3, dx * bx + dz * bz)) : 1, X = e.p[2 * i], Z = e.p[2 * i + 1], h = y ? y[i] : 0;
    put(X - dz * -W * k, h, Z + dx * -W * k, -W, e.at[i]); put(X - dz * W * k, h, Z + dx * W * k, W, e.at[i]);
    if (i) { const q = first + 2 * i; index.push(q - 2, q - 1, q, q, q - 1, q + 1); }
  }
  // round ends, so that no wedge stays open where the way goes on at an angle
  if (caps && P.surface !== TRACK && P.surface !== TRAM) for (const k of [0, m - 1]) {
    const [dx, dz] = heading(e, !k), x = e.p[2 * k], z = e.p[2 * k + 1], c = v.length / FLOATS, off = [1e9, -1e9, 0]; put(x, y ? y[k] : 0, z, 0, e.at[k], off);
    for (let j = 0; j <= 8; j++) { const t = (j / 8 - 0.5) * Math.PI, f = -Math.cos(t) * W, r = Math.sin(t) * W * (k ? -1 : 1); put(x + dx * f - dz * r, y ? y[k] : 0, z + dz * f + dx * r, W, e.at[k], off); if (j) index.push(c, c + j, c + j + 1); }
  }
}
export function stripGeometry(v, index) {
  const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(v), FLOATS); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aUS', new THREE.InterleavedBufferAttribute(b, 2, 3)); g.setAttribute('aSpec', new THREE.InterleavedBufferAttribute(b, 4, 5)); g.setAttribute('aLane', new THREE.InterleavedBufferAttribute(b, 4, 9)); g.setAttribute('aCut', new THREE.InterleavedBufferAttribute(b, 3, 13)); g.setIndex(index); return g;
}

// ---- the picture on the ground: four squares round the visitor in one texture, each coarser and larger than the one before ----
export const SPAN = [30, 130, 500, 1700];     // m: half a square
const rank = (e) => (e.cls >= 15 ? 50 : e.cls >= 8 ? 20 - e.cls : 40 - e.cls);
// drives(x, z, r): what else is paved there, below the streets (gardens.js)
export function createPaving(ways, size = 2048, drives = null) {
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, colorSpace: THREE.NoColorSpace });
  const at = SPAN.map((s) => new THREE.Vector4(1e9, 1e9, s, 0)), scene = new THREE.Scene(), camera = new THREE.Camera();
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uAt: { value: new THREE.Vector4() }, uPx: { value: 1 } },
    vertexShader: 'attribute vec2 aUS; attribute vec4 aSpec, aLane; attribute vec3 aCut; uniform vec4 uAt; varying vec2 vUS; flat varying vec4 vSpec, vLane; flat varying vec3 vCut; void main() { vUS = aUS; vSpec = aSpec; vLane = aLane; vCut = aCut; gl_Position = vec4((position.xz - uAt.xy) / uAt.z, 0.0, 1.0); }',
    fragmentShader: `uniform float uPx; varying vec2 vUS; flat varying vec4 vSpec, vLane; flat varying vec3 vCut; ${STREET_GLSL} void main() { vec4 q = street(vUS, vSpec, vLane, vCut, uPx); gl_FragColor = vec4(sqrt(q.rgb) * q.a, q.a); }` });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat), clear = new THREE.Color(); mesh.frustumCulled = false; scene.add(mesh);
  function draw(renderer, k, x, z) {
    const half = SPAN[k], px = 4 * half / size, v = [], index = [], list = ways.near(x, z, half * 1.05, (e) => !(e.flags & (BRIDGE | TUNNEL)) && (k < 2 || (k < 3 ? e.cls !== 13 && e.cls !== 16 : e.cls < 8 || e.cls === 15))).sort((a, b) => rank(a) - rank(b));
    if (drives && k < 3) for (const e of drives(x, z, half * 1.05)) strip(ways, e, { v, index, caps: false });
    if (px < 0.7) for (const e of list) if (paintOf(e).walk) strip(ways, e, { v, index, pave: true }); for (const e of list) strip(ways, e, { v, index });
    at[k].set(x, z, half, 1); mesh.geometry.dispose(); if (index.length) mesh.geometry = stripGeometry(v, index); mesh.visible = index.length > 0; mat.uniforms.uAt.value.copy(at[k]); mat.uniforms.uPx.value = px;
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(), xr = renderer.xr?.enabled, q = size / 2; renderer.getClearColor(clear); if (renderer.xr) renderer.xr.enabled = false;
    target.viewport.set((k & 1) * q, (k >> 1) * q, q, q); target.scissor.copy(target.viewport); target.scissorTest = true; renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.autoClear = false; renderer.clear(true, false, false); renderer.render(scene, camera);
    renderer.setRenderTarget(was); renderer.setClearColor(clear, alpha); renderer.autoClear = auto; if (renderer.xr) renderer.xr.enabled = xr;
  }
  return {
    tex: target.texture, at,
    // one square at most for each picture. → has something changed?
    follow(renderer, x, z) { for (let k = 0; k < 4; k++) if (Math.max(Math.abs(x - at[k].x), Math.abs(z - at[k].y)) > SPAN[k] * 0.25) { draw(renderer, k, Math.round(x), Math.round(z)); return true; } return false; },
    // there are more drives now
    again() { for (let k = 0; k < 3; k++) at[k].x = 1e9; },
    dispose() { target.dispose(); mat.dispose(); mesh.geometry.dispose(); },
  };
}
// for the terrain's shader: the street at p (metres from the place's middle): colour and how much of it is there
export const PAVE_GLSL = `uniform sampler2D tPave; uniform vec4 uPave[4];
  vec4 pavePart(int i, vec2 p, vec2 gx, vec2 gy) { vec4 a = uPave[i]; vec2 q = (p - a.xy) / a.z; return textureGrad(tPave, (q * 0.5 + 0.5 + vec2(float(i & 1), float(i >> 1))) * 0.5, gx * 0.25 / a.z, gy * 0.25 / a.z); }
  vec4 paveAt(vec2 p) {
    vec2 gx = dFdx(p), gy = dFdy(p); vec4 c = vec4(0.0); float left = 1.0;
    for (int i = 0; i < 4 && left > 0.0; i++) { vec4 a = uPave[i]; if (a.w == 0.0) continue; vec2 q = abs(p - a.xy) / a.z; float k = smoothstep(0.96, 0.8, max(q.x, q.y)); if (k > 0.0) { c += left * k * pavePart(i, p, gx, gy); left *= 1.0 - k; } }
    vec3 s = c.rgb / max(c.a, 1e-3); return vec4(s * s, c.a);
  }`;
