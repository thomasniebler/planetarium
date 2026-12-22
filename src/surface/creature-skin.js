// One material for everything a creature is made of: hide with real relief (scales, folds, pores), wet eyes, horn,
// thin fins that the sun shines through, cloth and a little metal. All of it is looked up in the resting pose, so the
// pattern sticks to the skin while the animal moves. The hide pictures are painted once, on the CPU, and tile.
import * as THREE from 'three';
import { CLOUD_GLSL } from './clouds.js';

const N = 512;
const h2 = (x, y, s) => { let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(s, 0x9e3779b1)) | 0; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function tileNoise(u, v, per, s) {
  const x = u * per, y = v * per, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), m = (k) => ((k % per) + per) % per;
  const A = h2(m(i), m(j), s), B = h2(m(i + 1), m(j), s), C = h2(m(i), m(j + 1), s), D = h2(m(i + 1), m(j + 1), s);
  return A + (B - A) * p + (C - A) * q + (A - B - C + D) * p * q;
}
function cells(u, v, per, s) {      // distance to the border between the two nearest cells, and the cell's number
  const x = u * per, y = v * per, i = Math.floor(x), j = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const ci = (((i + a) % per) + per) % per, cj = (((j + b) % per) + per) % per, dx = i + a + 0.1 + 0.8 * h2(ci, cj, s) - x, dy = j + b + 0.1 + 0.8 * h2(ci, cj, s + 9) - y, d = dx * dx + dy * dy;
    if (d < d1) { d2 = d1; d1 = d; id = h2(ci, cj, s + 21); } else if (d < d2) d2 = d;
  }
  return [Math.sqrt(d2) - Math.sqrt(d1), id, Math.sqrt(d1)];
}
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// height in tile widths, brightness
const PAINT = [
  // scales: domed plates of uneven size with small ones in the gaps
  (u, v) => { const w = u + 0.012 * tileNoise(u, v, 12, 3), [e, id] = cells(w, v, 20, 5), [f, id2] = cells(w, v, 52, 8), big = S(0.02, 0.3, e); return [0.0135 * big + 0.0022 * S(0, 0.3, f) * (1 - 0.6 * big) + 0.0016 * tileNoise(u, v, 90, 2), 0.62 + 0.36 * S(0, 0.2, e) + 0.22 * (id - 0.5) + 0.08 * (id2 - 0.5)]; },
  // thick leather: folds that cross each other, a crackle of small creases between them
  (u, v) => {
    const a = u + 0.05 * tileNoise(u, v, 5, 1), b = v + 0.05 * tileNoise(u, v, 5, 2), [e] = cells(a, b, 9, 4), [f, id] = cells(a, b, 30, 6), [g] = cells(a, b, 70, 7);
    const fold = 1 - Math.abs(2 * tileNoise(a, b, 7, 11) - 1); return [0.012 * S(0, 0.16, e) + 0.007 * S(0, 0.22, f) + 0.0022 * S(0, 0.3, g) - 0.011 * Math.pow(fold, 6), 0.6 + 0.2 * S(0, 0.14, e) + 0.16 * S(0, 0.2, f) + 0.1 * (id - 0.5) - 0.1 * Math.pow(fold, 6) + 0.1 * tileNoise(u, v, 40, 9)];
  },
  // smooth skin: pores and the finest lines
  (u, v) => { const [e, , d] = cells(u, v, 60, 4), [f] = cells(u + 0.02 * tileNoise(u, v, 8, 2), v, 24, 9); return [0.0016 * S(0, 0.25, e) - 0.0016 * (1 - S(0.05, 0.25, d)) + 0.0018 * S(0, 0.12, f), 0.93 + 0.05 * S(0, 0.2, e) + 0.06 * (tileNoise(u, v, 11, 5) - 0.5)]; },
];
const cache = [];
export function hideTexture(type) {
  if (cache[type]) return cache[type];
  const H = new Float32Array(N * N), B = new Float32Array(N * N), data = new Uint8Array(N * N * 4), byte = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) [H[i + N * j], B[i + N * j]] = PAINT[type](i / N, j / N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const q = i + N * j, r = (i + 1) % N + N * j, l = (i + N - 1) % N + N * j, u = i + N * ((j + 1) % N), d = i + N * ((j + N - 1) % N);
    data.set([byte(B[q] * 0.5), byte((H[r] - H[l]) * N / 2 * 0.25 + 0.5), byte((H[u] - H[d]) * N / 2 * 0.25 + 0.5), 255], 4 * q);
  }
  const t = new THREE.DataTexture(data, N, N);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4 }); t.needsUpdate = true;
  return cache[type] = t;
}

const PARS = /* glsl */`
varying vec3 vRest, vRestN, vWP; varying vec4 vSkin; varying mat3 vTurn;
uniform sampler2D tHide; uniform vec3 uMark, uSunDir, uSunG; uniform vec4 uHide; uniform vec3 uEye; uniform float uGlow, uDayC;   // uHide: tile (m), depth, pattern, pattern size (m)
float ch(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float cn(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ch(i), ch(i + vec3(1,0,0)), f.x), mix(ch(i + vec3(0,1,0)), ch(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(ch(i + vec3(0,0,1)), ch(i + vec3(1,0,1)), f.x), mix(ch(i + vec3(0,1,1)), ch(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec2 cv(vec3 p) {
  vec3 n = floor(p), f = p - n; float a = 9.0, b = 9.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)), r = g + 0.15 + 0.7 * vec3(ch(n + g), ch(n + g + 17.0), ch(n + g + 41.0)) - f; float d = dot(r, r);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return sqrt(vec2(a, b));
}
float marks(vec3 p) {
  vec3 q = p / uHide.w; float n = cn(q * 1.7) + 0.5 * cn(q * 4.1) - 0.75;
  if (uHide.z < 0.5) return smoothstep(0.0, 0.5, n) * 0.75;                                                    // clouded
  if (uHide.z < 1.5) { vec2 c = cv(q * 2.1 + 0.25 * n); return smoothstep(0.42, 0.34, c.x + 0.12 * n) * (0.65 + 0.35 * smoothstep(0.1, 0.25, c.x)); }   // spots
  if (uHide.z < 2.5) return smoothstep(0.05, 0.4, sin((q.z * 1.3 + 0.35 * abs(q.y) + 0.7 * n) * 6.283) - 0.25);          // bars
  vec2 c = cv(q * 1.6 + 0.2 * n); return smoothstep(0.05, 0.13, c.y - c.x);                                       // a net of pale lines
}
vec4 hide(vec3 p, vec3 n, float size, out vec3 slope) {        // seen from three sides, blended
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  vec4 a = texture2D(tHide, p.zy / size), b = texture2D(tHide, p.xz / size + 0.31), c = texture2D(tHide, p.xy / size + 0.67);
  vec2 sa = (a.gb - 0.5) * 4.0, sb = (b.gb - 0.5) * 4.0, sc = (c.gb - 0.5) * 4.0;
  slope = vec3(0.0, sa.y, sa.x) * w.x + vec3(sb.x, 0.0, sb.y) * w.y + vec3(sc.x, sc.y, 0.0) * w.z;
  return a * w.x + b * w.y + c * w.z;
}`;

// uniforms shared by all creatures of a world: light and clouds
export function skinMaterial(sp, { atmoU, cloudU = {}, low = false }) {
  const g = sp.genome, tile = g.tex === 2 ? 0.16 : g.plan === 'glider' ? 0.7 * g.h : 0.4 * Math.max(0.55, g.h * (g.sprawl ? 1.7 : 1));
  const u = { uSunDir: atmoU.uSunDir, uSunG: atmoU.uSunG, ...cloudU, tHide: { value: hideTexture(g.tex ?? 0) }, uMark: { value: new THREE.Color(...g.colours.mark) },
    uHide: { value: new THREE.Vector4(tile, g.tex === 2 ? 0.55 : 0.9, g.pattern, (g.tex === 2 ? 0.02 : 0.3 * Math.max(0.5, g.h)) * g.patternScale) }, uEye: { value: new THREE.Vector3(g.pupil, 0, 0) }, uGlow: { value: g.glow }, uDayC: { value: 1 } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  mat.userData.u = u;
  mat.customProgramCacheKey = () => `creature-${low}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aSkin; attribute vec3 aLocal; varying vec3 vRest, vRestN, vWP; varying vec4 vSkin; varying mat3 vTurn;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vRest = aLocal; vRestN = normal; vSkin = aSkin; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #ifdef USE_SKINNING
        vTurn = normalMatrix * mat3(skinMatrix);
      #else
        vTurn = normalMatrix;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${low ? 'float cloudSun(vec3 p) { return 1.0; }' : CLOUD_GLSL}\n${PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int kind = int(vSkin.y + 0.5); float ao = vSkin.x, rough = 0.8, metal = 0.0, through = 0.0, sunVis = cloudSun(vWP); vec3 rn = normalize(vRestN), bump = vec3(0.0), glow = vec3(0.0);
        if (kind == 0) {
          float m = marks(vRest) * vSkin.z * (0.62 + 0.38 * cn(vRest * 11.0 / uHide.x));
          ${low ? '' : `vec3 s1, s2; vec4 h1 = hide(vRest, rn, uHide.x, s1), h2 = hide(vRest.zxy + 3.7, rn.zxy, uHide.x * 0.37, s2);
          bump = (s1 + 0.55 * s2.yzx) * uHide.y * (0.55 + 0.45 * vSkin.w); float hb = h1.r * 2.0, tone = mix(1.0, hb * (0.55 + 0.9 * h2.r), 0.85);`}
          float big = 0.82 + 0.36 * cn(vRest * 5.0 / uHide.x * 0.4);
          diffuseColor.rgb = mix(diffuseColor.rgb, uMark, m) * big;
          ${low ? '' : 'diffuseColor.rgb *= tone; rough = clamp(0.72 - 0.22 * (hb - 0.8) + 0.12 * cn(vRest * 30.0), 0.38, 0.95);'}
          if (uGlow > 0.0) { rough *= 0.72; glow = vec3(0.25, 0.75, 0.9) * m * vSkin.z * uGlow * (0.05 + 0.5 * (1.0 - uDayC)); }
          diffuseColor.rgb *= mix(0.72, 1.0, ao);
        } else if (kind == 1) {
          // the eye: vRest points from its centre, z is where it looks
          vec3 d = normalize(vRest); float a = acos(clamp(d.z, -1.0, 1.0)), an = atan(d.y, d.x); bool person = uEye.x > 1.5;
          float ir = person ? 0.98 : 0.8, pr = person ? 0.46 : 0.0; vec2 e = vec2(asin(clamp(d.x, -1.0, 1.0)), asin(clamp(d.y, -1.0, 1.0)));
          float pd = person ? a - pr : uEye.x > 0.5 ? length(e * vec2(0.62, 1.9)) - 0.27 : length(e * vec2(2.9, 0.72)) - 0.36;
          float fib = 0.55 + 0.6 * cn(vec3(cos(an) * 9.0, sin(an) * 9.0, a * 3.0)) + 0.35 * (cn(vec3(cos(an) * 26.0, sin(an) * 26.0, a * 5.0)) - 0.5);
          vec3 iris = diffuseColor.rgb * fib * mix(1.5, 0.55, smoothstep(0.25, ir, a)), white = person ? vec3(0.4, 0.37, 0.33) : vec3(0.05, 0.035, 0.025);
          diffuseColor.rgb = mix(mix(iris, vec3(0.008), smoothstep(ir - 0.16, ir - 0.02, a)), white, smoothstep(ir, ir + 0.07, a));
          diffuseColor.rgb = mix(vec3(0.003), diffuseColor.rgb, smoothstep(-0.015, 0.03, pd)) * (0.3 + 0.7 * smoothstep(1.05, 0.35, d.y + 0.25 * a));
          rough = 0.05;
        } else if (kind == 2) {
          float g = cn(vec3(vRest.xy * 60.0, vRest.z * 22.0) / max(0.4, uHide.x)), k = cn(vRest * 9.0 / uHide.x); diffuseColor.rgb *= 0.55 + 0.6 * g + 0.4 * k; rough = 0.42 + 0.25 * g;
        } else if (kind == 3) { metal = 1.0; rough = 0.3 + 0.15 * cn(vRest * 90.0);
        } else if (kind == 4) {
          float ray = abs(fract(vRest.x) - 0.5) * 2.0, vein = smoothstep(0.72, 0.95, ray); diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.5 * cn(vec3(vRest.x * 2.0, vRest.y * 9.0, 1.0))), uMark * 0.6, max(vein * 0.8, smoothstep(0.82, 1.0, vRest.y) * 0.6));
          through = 0.75 * (1.0 - 0.7 * vein); rough = 0.55;
        } else {
          float a2 = atan(vRest.x, vRest.z) * 0.28; vec2 w = vec2(a2, vRest.y) * 420.0; float fade = 1.0 - smoothstep(0.25, 1.2, length(fwidth(w)));
          float weave = sin(w.x) * sin(w.y); float band = smoothstep(0.012, 0.009, abs(vRest.y - 0.37)) + smoothstep(0.005, 0.003, abs(vRest.y - 0.345));
          band *= step(length(vRest.xz), 0.6);
          diffuseColor.rgb *= (0.86 + 0.22 * weave * fade) * (0.8 + 0.4 * cn(vRest * 7.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.3, 0.12), clamp(band, 0.0, 1.0) * 0.8);
          bump = vec3(0.0, cos(w.y) * sin(w.x), 0.0) * 0.12 * fade; rough = 0.93; diffuseColor.rgb *= mix(0.45, 1.0, ao);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', `
        if (kind == 0 || kind == 5) { vec3 bn = rn - (bump - rn * dot(bump, rn)); normal = normalize(vTurn * normalize(bn)) * (kind == 5 && !gl_FrontFacing ? -1.0 : 1.0); }`)
      .replace('#include <emissivemap_fragment>', `
        { // light that has travelled through thin skin, and a trace of it in the hide next to the shadow line
          vec3 wn = inverseTransformDirection(normal, viewMatrix); float nl = dot(wn, uSunDir);
          totalEmissiveRadiance += diffuseColor.rgb * uSunG * sunVis * (through * (0.1 + 0.3 * max(-nl, 0.0)) + (kind == 0 ? 0.045 * smoothstep(-0.45, 0.05, nl) * smoothstep(0.4, 0.0, nl) : 0.0) * vec3(1.0, 0.45, 0.3)) * ao + glow;
        }`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\ndirectLight.color *= sunVis * mix(0.75, 1.0, ao);'))
      // sky light comes twice (hemisphere light and the picture of the sky): take the mean; little of it reaches into folds
      .replace('#include <aomap_fragment>', `float occ = 0.28 + 0.72 * ao * ao; reflectedLight.indirectDiffuse *= ${low ? 'occ' : '(0.4 + 0.2 * smoothstep(-0.7, 0.5, inverseTransformDirection(normal, viewMatrix).y)) * occ'}; reflectedLight.indirectSpecular *= mix(0.25, 1.0, occ) * (kind == 0 ? 0.6 : kind == 5 ? 0.35 : 1.0);`);
  };
  return mat;
}
