// Deterministic randomness for the surface worlds: a seeded PRNG, an integer hash, value noise and fBm on the CPU
// (terrain heights, collisions, placement) plus a GLSL twin used only for shading detail (it need not match exactly).

import * as THREE from 'three';
import { LEAN } from '../common/gfx.js';
import { lampUniforms, LAMP_PARS, LAMP_ADD } from './lamps.js';

export function rng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(x, z, s) {
  let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Value noise in [-1, 1] with a quintic fade (C2-continuous, so finite-difference normals stay smooth).
export function noise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s);
  return 2 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) - 1;
}

export function fbm(x, z, s, oct = 4) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise(x, z, s + i * 101);
    norm += amp; amp *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 - 9.7;
  }
  return sum / norm;
}

// Ridged multifractal-ish: sharp crests (mountain ranges, pressure ridges), in [0, 1].
export function ridged(x, z, s, oct = 4) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(noise(x, z, s + i * 131));
    sum += amp * n * n; norm += amp; amp *= 0.5; x = x * 2.1 + 3.3; z = z * 2.1 + 5.9;
  }
  return sum / norm;
}

// Mountains with the look of running water: an fBm whose finer octaves are damped wherever the coarser ones are already
// steep (after I. Quilez), which leaves smooth valley floors and sharp, branching crests. In [0, 1].
export function eroded(x, z, s, oct = 7) {
  let sum = 0, amp = 0.5, dx = 0, dz = 0;
  for (let i = 0; i < oct; i++) {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, si = s + i * 73;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const du = 30 * fx * fx * (fx - 1) * (fx - 1), dv = 30 * fz * fz * (fz - 1) * (fz - 1);
    const a = hash(xi, zi, si), b = hash(xi + 1, zi, si) - a, c = hash(xi, zi + 1, si) - a, d = hash(xi + 1, zi + 1, si) - a - b - c;
    dx += du * (b + d * v); dz += dv * (c + d * u);
    sum += amp * (a + b * u + c * v + d * u * v) / (1 + dx * dx + dz * dz);
    amp *= 0.5;
    const nx = 1.6 * x - 1.2 * z + 5.3; z = 1.2 * x + 1.6 * z - 8.1; x = nx;      // turned by 37 degrees and doubled
  }
  return Math.min(1, sum * 1.45);
}

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// GLSL: hash without sin() (stable on SwiftShader), value noise, 3-octave fBm, Voronoi F1/F2.
export const GLSL_NOISE = /* glsl */`
float sh21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float svn(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sh21(i), sh21(i + vec2(1.0, 0.0)), u.x), mix(sh21(i + vec2(0.0, 1.0)), sh21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float sfbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += a * svn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.875; }
vec2 svor(vec2 p) {
  vec2 n = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + vec2(sh21(n + g), sh21(n + g + 19.7)) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return vec2(sqrt(d1), sqrt(d2));
}
// Bump the (view-space) normal by the screen-space gradient of a scalar height (no tangents needed).
vec3 sbump(vec3 pos, vec3 n, float h) {
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - grad);
}
`;

// How much of the sun reaches this point (terrain in the way, clouds): a factor on the light of the sun only.
// Three's shader lines for the Sun, dimmed by `by`: shadowed ground has a SunLight (sun-shadow.js), LOW and other scenes a DirectionalLight
export const sunTimes = (by) => ['getSunLightInfo( sunLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );']
  .reduce((s, line) => s.replace(line, `${line}\ndirectLight.color *= ${by};`), THREE.ShaderChunk.lights_fragment_begin);

// Inject code into a built-in material (Lambert/Phong) and give it a unique program cache key.
export function patchMaterial(mat, key, p) {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, p.uniforms || {}, lampUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${p.vertexPars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${p.vertexNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vertexBegin || ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 sWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          sWorld = instanceMatrix * sWorld;
        #endif
        sWorld = modelMatrix * sWorld;
        ${p.vertexMain || ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${p.fragPars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${p.fragColor || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.fragNormal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${p.fragEmissive || ''}`);
    if (!LEAN && p.lamps !== false && sh.fragmentShader.includes('#include <lights_fragment_end>')) sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${LAMP_PARS}\nvoid main() {`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LAMP_ADD}`);
    if (p.fragSpecular) sh.fragmentShader = sh.fragmentShader.replace('#include <specularmap_fragment>', `#include <specularmap_fragment>\n${p.fragSpecular}`);
    if (p.fragShininess) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_phong_fragment>', `#include <lights_phong_fragment>\nmaterial.specularShininess = ${p.fragShininess};`);
    if (p.sunVis) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', sunTimes(p.sunVis));
    }
    mat.userData.shader = sh;
  };
  return mat;
}

// 3D value noise in [-1, 1] (rock shapes) and a 3-octave fBm of it.
export function noise3(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const h = (i, j, k) => hash(xi + i + (zi + k) * 7919, yi + j, s);
  const a = h(0, 0, 0) + (h(1, 0, 0) - h(0, 0, 0)) * u, b = h(0, 1, 0) + (h(1, 1, 0) - h(0, 1, 0)) * u;
  const c = h(0, 0, 1) + (h(1, 0, 1) - h(0, 0, 1)) * u, d = h(0, 1, 1) + (h(1, 1, 1) - h(0, 1, 1)) * u;
  const e = a + (b - a) * v, f = c + (d - c) * v;
  return 2 * (e + (f - e) * w) - 1;
}
export function fbm3(x, y, z, s, oct = 3) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * noise3(x, y, z, s + i * 57); norm += amp; amp *= 0.5; x *= 2.07; y *= 2.07; z *= 2.07; }
  return sum / norm;
}
