// Paint, paper and labels for the workshop: pictures drawn here instead of downloaded, and a material that paints a world
// onto any shape, finished or not.
import * as THREE from 'three';

export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function picture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const HAND = '"Segoe Print", "Bradley Hand", "Marker Felt", "Comic Sans MS", cursive', STENCIL = 'Stencil, "Arial Narrow", Impact, "Helvetica Neue", sans-serif';
export const FONTS = { hand: HAND, stencil: STENCIL };

// lines of text in a box, as large as they fit
export function write(g, lines, { x = 0, y = 0, w, h, font = HAND, colour = '#222', max = 200, weight = 600, gap = 1.22, align = 'center' }) {
  let size = Math.min(max, h / (lines.length * gap)); g.font = `${weight} ${size}px ${font}`;
  const wide = Math.max(...lines.map((l) => g.measureText(l).width)); if (wide > w) { size *= w / wide; g.font = `${weight} ${size}px ${font}`; }
  g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, align === 'center' ? x + w / 2 : x, y + h / 2 + (i - (lines.length - 1) / 2) * size * gap));
}

// a sheet of paper with a few words on it, as a mesh facing +z, `width` metres wide
export function note(lines, { width = 0.3, aspect = 1.5, paper = '#efe6cf', colour = '#2a2420', font = HAND, tape = true, weight } = {}) {
  const W = 512, H = Math.round(W / aspect);
  const map = picture(W, H, (g) => {
    g.fillStyle = paper; g.fillRect(0, 0, W, H);
    const R = rng(lines.join('').length * 77 + W); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(90,60,20,${0.05 * R()})`; g.fillRect(R() * W, R() * H, 30 * R(), 2 * R()); }
    if (tape) { g.fillStyle = 'rgba(205,190,140,.75)'; g.fillRect(W * 0.4, 0, W * 0.2, H * 0.08); }
    write(g, lines, { x: W * 0.06, y: H * 0.1, w: W * 0.88, h: H * 0.82, font, colour, max: 90, weight });
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / aspect), new THREE.MeshStandardMaterial({ map, color: 0xb9b4aa, roughness: 0.95, side: THREE.DoubleSide }));
  m.receiveShadow = true; return m;
}

// ---- the sky, painted by hand: broad strokes, daubs for stars, one galaxy somebody was proud of, and a corner that is still paint by numbers
export function paintSky(w, h, { seed = 5, strokes = 5200, numbers = true, tint = [[9, 13, 38], [20, 26, 74], [44, 32, 92], [12, 40, 78]], signed = null } = {}) {
  return picture(w, h, (g) => {
    const R = rng(seed), k = w / 2048;
    g.fillStyle = '#080b20'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    const flow = (x, y) => 0.5 * Math.sin(x / (310 * k) + 1.3 * Math.sin(y / (260 * k))) + 0.6 * Math.sin(y / (420 * k) + 0.4);
    for (let i = 0; i < strokes; i++) {
      const x = R() * w, y = R() * h, a = flow(x, y) + 0.3 * (R() - 0.5), l = (26 + 70 * R()) * k, c = tint[Math.floor(R() * tint.length)], b = 0.55 + 1.1 * R();
      const band = Math.exp(-(((y - h * 0.52 - 0.16 * h * Math.sin(x / w * 5)) / (0.2 * h)) ** 2));      // a milky way across it
      g.strokeStyle = `rgba(${c.map((v, j) => Math.round(v * b + band * [62, 50, 66][j] * R())).join()},${0.35 + 0.4 * R()})`; g.lineWidth = (4 + 11 * R()) * k;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5 * Math.cos(a + 0.2), y + l * 0.5 * Math.sin(a + 0.2), x + l * Math.cos(a), y + l * Math.sin(a)); g.stroke();
    }
    // the galaxy: short strokes along two arms
    const gx = w * 0.27, gy = h * 0.33;
    for (let i = 0; i < 900; i++) {
      const t = R() ** 0.7, arm = i % 2 ? Math.PI : 0, a = arm + 5.2 * t + 0.35 * (R() - 0.5), r = 190 * k * t, x = gx + r * Math.cos(a), y = gy + 0.52 * r * Math.sin(a), q = a + 1.75;
      g.strokeStyle = t < 0.25 ? `rgba(255,226,160,${0.5 + 0.4 * R()})` : `rgba(${[[150, 180, 255], [240, 170, 200], [205, 215, 255]][i % 3].join()},${0.25 + 0.4 * R()})`; g.lineWidth = (2 + 4 * R()) * k;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 13 * k * Math.cos(q), y + 7 * k * Math.sin(q)); g.stroke();
    }
    // the stars: a daub each, the big ones with rays
    for (let i = 0; i < 560; i++) {
      const x = R() * w, y = R() * h, big = R() ** 9, r = (1.6 + 9 * big + 1.5 * R()) * k, c = ['255,244,214', '214,228,255', '255,214,170'][i % 3];
      g.fillStyle = `rgba(${c},.95)`; g.beginPath(); g.ellipse(x, y, r, r * (0.75 + 0.3 * R()), R() * 3, 0, 7); g.fill();
      if (big > 0.12) for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4 + 0.12 * R(), l = r * (j % 2 ? 1.9 : 3.4); g.strokeStyle = `rgba(${c},.6)`; g.lineWidth = r * 0.28; g.beginPath(); g.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)); g.lineTo(x + l * Math.cos(a), y + l * Math.sin(a)); g.stroke(); }
    }
    // the corner nobody has got round to
    if (numbers) {
      const x0 = w * 0.655, y0 = h * 0.6, W = w * 0.2, H = h * 0.24; g.save(); g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, q = 1 + 0.13 * Math.sin(5 * a) + 0.07 * Math.sin(11 * a + 1); g.lineTo(x0 + W / 2 + W / 2 * q * Math.cos(a), y0 + H / 2 + H / 2 * q * Math.sin(a)); } g.clip();
      g.fillStyle = '#cdbf9f'; g.fillRect(x0 - W, y0 - H, 3 * W, 3 * H); g.strokeStyle = 'rgba(60,60,80,.7)'; g.fillStyle = 'rgba(50,50,70,.85)'; g.lineWidth = 1.6 * k; g.font = `${17 * k}px ${HAND}`; g.textAlign = 'center';
      for (let i = 0; i < 46; i++) { const x = x0 + R() * W, y = y0 + R() * H, r = (12 + 26 * R()) * k; g.beginPath(); for (let j = 0; j <= 9; j++) { const a = j / 9 * 6.283; g.lineTo(x + r * (0.75 + 0.35 * Math.sin(j * 2.3 + i)) * Math.cos(a), y + r * 0.8 * Math.sin(a)); } g.stroke(); g.fillText(1 + i % 7, x, y + 5 * k); }
      g.restore();
    }
    if (signed) { g.fillStyle = 'rgba(235,228,205,.8)'; g.font = `600 ${26 * k}px ${STENCIL}`; g.textAlign = 'left'; g.fillText(signed, w * 0.655, h * 0.89); }
  });
}

// ---- a world on any shape. The map (longitude, latitude) is looked up by the direction from the middle, so a cube or a
// disc can wear it as well as a ball. head: GLSL functions; code: GLSL that may change vec3 col (linear), float rough and float metal, from vec3 d (the
// direction, y up), vec2 uv, sampler2D tWorld and float uTime; world(uv) samples without a seam.
export function worldMaterial({ map, head = '', code = '', dir = 'vObj', uniforms = {}, roughness = 0.6, ...more }) {
  const m = new THREE.MeshStandardMaterial({ roughness, metalness: 0, ...more }), u = { tWorld: { value: map }, uTime: { value: 0 }, ...uniforms };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj; uniform sampler2D tWorld; uniform float uTime; ${Object.entries(uniforms).map(([k, v]) => `uniform ${v.value?.isTexture ? 'sampler2D' : v.value?.isVector4 ? 'vec4' : v.value?.isVector3 || v.value?.isColor ? 'vec3' : 'float'} ${k};`).join(' ')}
      vec3 world(vec2 uv) { vec2 a = dFdx(uv), b = dFdy(uv); a.x -= floor(a.x + 0.5); b.x -= floor(b.x + 0.5); return textureGrad(tWorld, uv, a, b).rgb; }
      float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float line(float x, float w) { float f = abs(fract(x - 0.5) - 0.5) / max(fwidth(x), 1e-5); return 1.0 - smoothstep(w, w + 1.0, f); }
      float paintRough, paintMetal; ${head}`)
      .replace('#include <map_fragment>', `{
        vec3 d = normalize(${dir}); vec2 uv = vec2(0.5 + atan(d.x, d.z) / 6.28318530718, 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265359);
        vec3 col = world(uv); float rough = roughness, metal = metalness; ${code}
        diffuseColor.rgb = col; paintRough = rough; paintMetal = metal; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = paintRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = paintMetal;');
  };
  m.customProgramCacheKey = () => dir + head + code + Object.keys(uniforms).join();
  return m;
}
// primer with a pencil grid and the outlines drawn in: what a world looks like before the paint
export const PRIMER = /* glsl */`
  vec3 primer(vec3 d, vec2 uv) {
    vec3 c = vec3(0.72, 0.70, 0.64) * (0.93 + 0.1 * noise3(d * 40.0)) * (0.94 + 0.08 * noise3(d * vec3(9.0, 90.0, 9.0)));
    float l = max(line(uv.x * 24.0, 0.2) * step(abs(uv.y - 0.5), 0.45), line(uv.y * 12.0, 0.2));
    vec3 a = world(uv + vec2(0.0016, 0.0)), b = world(uv - vec2(0.0016, 0.0)), e = world(uv + vec2(0.0, 0.0026)), f = world(uv - vec2(0.0, 0.0026));
    float blue = length(vec2(dot(a - b, vec3(1.0, 1.0, -0.7)), dot(e - f, vec3(1.0, 1.0, -0.7))));
    float coast = smoothstep(0.045, 0.13, blue) * (0.6 + 0.4 * noise3(d * 120.0));
    return mix(c, vec3(0.13, 0.13, 0.17), max(0.35 * l, 0.75 * coast));
  }`;

// The torn canvas round the hole rolls back as one hem: a ribbon that starts on the edge itself, leaves it outwards and
// curls over, wide and tight by turns, its rim frayed. side 1: towards the universe, -1: into the workshop. Threads hang down in it
export function hem(edge, side, seed = 8) {
  const R = rng(seed), P = [], U = [], I = [], pts = [], N = 9;
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length]; if (a[1] < 0.02 && b[1] < 0.02) continue;
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.035)); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  // the way out, smooth over the teeth of the edge, or the ribbon would cross itself in every notch
  const out = pts.map((_, i) => { const a = pts[Math.max(0, i - 11)], b = pts[Math.min(pts.length - 1, i + 11)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let x = (b[1] - a[1]) / l, y = -(b[0] - a[0]) / l; if (x * pts[i][0] + y * (pts[i][1] - 1.6) < 0) { x = -x; y = -y; } return [x, y]; });
  const f = [0, 1, 2, 3].map(() => R() * 6.28);
  pts.forEach(([x, y], i) => {
    const s = i * 0.035, low = Math.min(1, y / 0.5 + 0.25), wide = (0.24 + 0.1 * Math.sin(s * 2.3 + f[0]) + 0.07 * Math.sin(s * 5.9 + f[1]) + 0.035 * R()) * low, r = 0.055 + 0.03 * Math.sin(s * 3.1 + f[2]) + 0.012 * Math.sin(s * 11 + f[3]);
    for (let k = 0; k <= N; k++) {
      const w = wide * k / N, t = Math.min(w / r, 4.1), more = w - t * r, go = r * Math.sin(t) + more * Math.cos(t), up = r * (1 - Math.cos(t)) + more * Math.sin(t);
      P.push(x + out[i][0] * go, Math.max(0.01, y + out[i][1] * go - 0.25 * w * w), side * (0.008 + up)); U.push(x + out[i][0] * w, y + out[i][1] * w);
    }
    if (i) for (let k = 0; k < N; k++) { const a = (i - 1) * (N + 1) + k, b = a + N + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  });
  for (let i = 0; i < pts.length; i += 3 + Math.floor(R() * 6)) {
    if (pts[i][1] < 0.5) continue; const l = 0.08 + 0.3 * R() ** 2, bend = (R() - 0.5) * 0.12, n = P.length / 3, w = 0.0022;
    for (let k = 0; k <= 4; k++) { const t = k / 4, x = pts[i][0] - out[i][0] * 0.03 * Math.sin(t * 3) + bend * t * t, y = pts[i][1] - l * t; for (const e of [-w, w]) { P.push(x + e, y, side * (0.012 + 0.03 * t)); U.push(x + e, y); } if (k) I.push(n + 2 * k - 2, n + 2 * k - 1, n + 2 * k, n + 2 * k - 1, n + 2 * k + 1, n + 2 * k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
