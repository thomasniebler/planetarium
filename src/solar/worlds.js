// The solid worlds as space probes have mapped them (tools/worlds/build.py): colours, slopes and heights, and the way their
// ground throws light back. From afar each has a small picture, all of them in one file; the large maps come when somebody
// gets near, and go again once others have taken their place.
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';
import { inflate, unpack } from '../earth/data.js';

// In the order of the pictures in preview.webp. big: there are maps 8192 wide; heights: [lowest, m; step, m], where they were
// measured (public/worlds/heights.json); rough: how strongly the brightness of the picture is taken for slopes instead
// (invented relief, and little of it: most of these pictures have their shadows in them already);
// gain: slopes made this many times steeper than measured; dusty: how moonlike the ground throws light back; pits: how deep the made-up small craters are that show close up
export const WORLDS = {
  Moon: { big: ['c', 'n'], heights: [-8828, 2] }, Mercury: { big: ['c'], heights: [-5355, 3] }, Io: { rough: 0.05, pits: 0 }, Europa: { rough: 0.05, pits: 0.05 }, Ganymede: { rough: 0.06 }, Callisto: { rough: 0.10 },
  Ceres: { heights: [-7249, 1], pits: 0.3 }, Enceladus: { rough: 0.10, dusty: 0.35, pits: 0.1 }, Rhea: { rough: 0.14 }, Triton: { rough: 0.06, pits: 0.1 }, Pluto: { heights: [-4028, 2], dusty: 0.7, pits: 0.15 }, Charon: { heights: [-9000, 1] }, Phobos: { rough: 0.12, wide: 2048 },
  Mars: { big: ['n'], slopesOnly: true, pits: 0.3, gain: 1.8 },     // (its colours and heights: loadMars in src/earth/data.js)
};
const NAMES = Object.keys(WORLDS).filter((n) => !WORLDS[n].slopesOnly), BASE = `${import.meta.env?.BASE_URL ?? '/'}worlds/`, HW = 2048, HH = 1024;
export const hasMap = (def) => NAMES.includes(def.name);

// ---- light on bare ground ---------------------------------------------------------------------------------------------
// The slopes in the maps are shares of 45 degrees, on a square root scale (enc in tools/worlds/build.py).
export const GLOBE_GLSL = /* glsl */`
vec2 globeUv(vec3 p) { return vec2(fract(atan(p.z, -p.x) / 6.28318530718 + 1.0), 0.5 + asin(clamp(p.y, -1.0, 1.0)) / 3.14159265359); }
vec2 gUv, gDx, gDy; vec3 gP; float gPx;
// the place on the map, worked out for every pixel (a globe made of triangles would bend the map near the poles)
void globePlace(vec3 at) {
  gP = normalize(at); gUv = globeUv(gP); gPx = max(length(dFdx(at)), length(dFdy(at)));
  vec2 a = dFdx(gUv), b = dFdy(gUv); gDx = vec2(a.x - floor(a.x + 0.5), a.y); gDy = vec2(b.x - floor(b.x + 0.5), b.y);
}`;
const PARS = /* glsl */`
varying vec3 vGlobe;
uniform mat3 normalMatrix; uniform sampler2D tSlope, tKm; uniform vec3 uSunL; uniform int uSteps; uniform float uKmIs, uWet, uPits, uHasSlope, uGain, uHasKm, uRough, uMoonlike, uTexel;
${NOISE_GLSL}
${GLOBE_GLSL}
float gSea = 0.0;
float grain(vec3 p, float f) { return snoise(p * f) * smoothstep(0.7, 0.25, f * gPx); }
// what is smaller than the map can show: made up, and only there once one is close enough to miss it. Small craters, as slopes
vec3 dice(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(mod(p, 6283.0)) * 43758.5453); }
vec3 pits(vec3 p, float f) {
  float see = smoothstep(0.35, 0.12, f * gPx); if (see <= 0.0) return vec3(0.0);
  vec3 q = p * f - 0.5, i = floor(q), v = q - i, sum = vec3(0.0); float many = 0.3 + 0.35 * snoise(p * f * 0.13 + 3.0);      // (some plains have few, some are full of them)
  for (int k = 0; k < 8; k++) {
    vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)), r = dice(i + o), w = fract(r.yzx * 37.7); if (w.x > many) continue;
    float size = 0.07 + 0.4 * r.z * r.z * r.z * r.z, deep = 0.12 + 0.88 * w.y * w.y;      // (few are large, most are old and worn flat)
    vec3 d = v - o - (r - 0.5) * 0.5; float l = length(d), x = l / size;
    if (x < 1.6) sum += deep * d / max(l, 1e-4) * (x < 1.0 ? 0.62 * x : -0.9 * (x - 1.0) * exp(-14.0 * (x - 1.0) * (x - 1.0)) - 0.15 * (1.6 - x));
  }
  return sum * see;
}
float gFine = 0.0;
vec3 globeNormal(vec3 n0) {
  vec3 E = normalize(vec3(gP.z, 0.0, -gP.x) + vec3(1e-6, 0.0, 0.0)), N = cross(gP, E); vec2 s = vec2(0.0);
  if (uHasSlope > 0.5) { vec2 v = textureGrad(tSlope, gUv, gDx, gDy).rg * 2.0 - 1.0; s = uGain * sign(v) * v * v; }
  else if (uRough > 0.0) {
    float d = max(uTexel, 1.2 * gPx), c = sqrt(max(1.0 - gP.y * gP.y, 0.003)); vec3 l = vec3(0.3, 0.59, 0.11); vec2 e = vec2(d / 6.2832 / c, 0.0), n = vec2(0.0, d / 3.14159);
    s = uRough * vec2(dot(textureGrad(map, gUv + e, gDx, gDy).rgb - textureGrad(map, gUv - e, gDx, gDy).rgb, l), dot(textureGrad(map, gUv + n, gDx, gDy).rgb - textureGrad(map, gUv - n, gDx, gDy).rgb, l)) * 4.0;
  }
  #ifndef PLAIN
  float near = smoothstep(uTexel, 0.4 * uTexel, gPx);
  if (near > 0.0) {
    float f = 0.45 / uTexel; vec3 g = pits(gP, f) + pits(gP + 5.0, f * 2.7) * 0.9 + pits(gP + 9.0, f * 7.3) * 0.8;
    gFine = near * (grain(gP, 1.4 * f) + 0.6 * grain(gP, 4.0 * f)); s += near * uPits * vec2(dot(g, E), dot(g, N));
  }
  #endif
  s *= 1.0 - gSea;
  return normalize(gP - E * s.x - N * s.y);
}
#ifndef PLAIN
float kmAt(vec3 p) { return textureLod(tKm, globeUv(p), 0.0).r * uKmIs; }     // in radii
// how much of the Sun stands above the hills in its direction: a walk over the heights towards it
float hills() {
  float up = dot(gP, uSunL); if (uHasKm < 0.5) return smoothstep(-0.004, 0.006, up);
  if (up > 0.45) return 1.0;
  if (up < -0.12) return 0.0;
  vec3 t = normalize(uSunL - gP * up); float slope = up / sqrt(max(1.0 - up * up, 1e-4)), h0 = kmAt(gP) + 2e-5, lit = 1.0, soft = 0.009 + 4.0 * gPx, s = max(0.0016, 1.5 * gPx) * (0.75 + 0.5 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))));
  for (int i = 0; i < 18; i++) { if (i >= uSteps) break;
    float over = (h0 + s * slope + 0.5 * s * s - kmAt(normalize(gP + t * s))) / s;     // (0.5 s^2: the ground curves away)
    lit = min(lit, 0.5 + over / soft); if (lit <= 0.0) return 0.0; s *= uSteps > 12 ? 1.26 : 1.5;
  }
  return smoothstep(0.0, 1.0, lit);
}
#else
float hills() { return smoothstep(-0.02, 0.03, dot(gP, uSunL)); }
#endif`;

// A globe's own MeshStandardMaterial learns: map, slopes and shadows by the place on the globe, and dusty ground, which is
// about as bright at the edge of a full moon as in its middle (McEwen's lunar-Lambert law, 1991) instead of fading like a ball
// of plaster. u: the uniforms, see worldUniforms.
export const worldUniforms = () => ({ tSlope: { value: null }, tKm: { value: null }, uSunL: { value: new THREE.Vector3(1, 0, 0) }, uHasSlope: { value: 0 }, uGain: { value: 1 }, uHasKm: { value: 0 }, uRough: { value: 0 }, uMoonlike: { value: 1 }, uTexel: { value: 0.0123 }, uSteps: { value: 18 }, uPits: { value: 0.35 }, uKmIs: { value: 1 }, uWet: { value: 0 } });
export function patchWorld(mat, u, plain) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => {
    before?.call(mat, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlobe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlobe = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${plain ? '#define PLAIN' : ''}\n${PARS}`)
      .replace('#include <map_fragment>', 'globePlace(vGlobe); vec4 ground = textureGrad(map, gUv, gDx, gDy); diffuseColor *= vec4(ground.rgb, 1.0); if (uWet > 0.5) gSea = 1.0 - smoothstep(0.45, 0.75, ground.a);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uWet > 0.5 ? ground.a : 1.0;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix * globeNormal(normal)); diffuseColor.rgb *= 1.0 + 0.05 * gFine;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 sunV = normalize(normalMatrix * uSunL), eyeV = normalize(vViewPosition); float mu0 = max(dot(normal, sunV), 0.0), mu = max(dot(normalize(normalMatrix * gP), eyeV), 0.0);
          float K = uMoonlike * (1.0 - gSea) * (1.0 - smoothstep(0.1, 2.3, acos(clamp(dot(sunV, eyeV), -1.0, 1.0))));
          reflectedLight.directDiffuse *= (2.0 * K / (mu0 + mu + 0.05) * 1.025 + 1.0 - K) * hills(); reflectedLight.directSpecular *= mix(1.0 - uMoonlike, 1.0, gSea) * hills(); }`);
  };
  mat.customProgramCacheKey = () => `world${plain ? ' plain' : ''} ${key.call(mat)}`;
  return mat;
}

// ---- the maps -----------------------------------------------------------------------------------------------------------
const get = async (file) => { const r = await fetch(BASE + file); if (!r.ok) throw new Error(`${file}: ${r.status}`); return r; };
const picture = async (file, wide) => createImageBitmap(await (await get(file)).blob(), { colorSpaceConversion: 'none', imageOrientation: 'flipY', ...(wide && { resizeWidth: wide, resizeHeight: wide / 2, resizeQuality: 'high' }) });

// KEEP: so many worlds at most have their large maps at a time. size: the widest map wanted here
export function createWorlds({ renderer, LOW = false, rich = false, size = LOW ? 2048 : rich ? 8192 : 4096, KEEP = rich ? 4 : 2 }) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), full = new Map(), small = new Map(), wide = Math.min(size, renderer.capabilities.maxTextureSize ?? 4096); let tick = 0;
  const texture = (image, srgb) => {
    const t = new THREE.Texture(image);
    Object.assign(t, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, flipY: false, anisotropy: aniso, needsUpdate: true });
    return t;
  };
  const free = (t) => { if (t) { t.image?.close?.(); t.dispose(); } };
  const preview = (async () => {
    const blob = await (await get('preview.webp')).blob();
    await Promise.all(NAMES.map(async (n, k) => small.set(n, texture(await createImageBitmap(blob, 0, 256 * k, 512, 256, { colorSpaceConversion: 'none', imageOrientation: 'flipY' }), true))));
  })();
  async function fetchAll(name, e) {
    const W = WORLDS[name], f = name.toLowerCase(), fit = (W.wide ?? 4096) > wide ? wide : 0;
    if (W.slopesOnly) { const n = await picture(`${f}-n.avif`, fit); if (e.gone) n.close(); else { e.slope = texture(n, false); e.ready = true; } return e; }
    const [c, n, bin] = await Promise.all([picture(`${f}.avif`, fit), W.heights && !LOW ? picture(`${f}-n.avif`, fit) : null, W.heights ? get(`${f}.bin`).then((r) => r.arrayBuffer()).then(inflate) : null]);
    if (e.gone) { c.close(); n?.close(); return e; }
    e.map = texture(c, true); e.slope = n && texture(n, false);
    if (bin) {
      const [raw] = unpack(bin, HW, 1), [lo, step] = W.heights, px = new Uint16Array(raw.length), half = THREE.DataUtils.toHalfFloat;
      e.metres = Float32Array.from(raw, (v) => lo + step * v);
      for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) px[(HH - 1 - y) * HW + x] = half(e.metres[y * HW + x] / e.R);
      e.km = new THREE.DataTexture(px, HW, HH, THREE.RedFormat, THREE.HalfFloatType);
      Object.assign(e.km, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, needsUpdate: true });
    }
    e.ready = true; return e;
  }
  // R: the world's radius, m. The large maps; asking for them loads them
  function near(name, R) {
    let e = full.get(name);
    if (!e) {
      e = { name, R, ready: false, failed: false, sharp: false, gone: false, used: 0 }; full.set(name, e);
      e.done = fetchAll(name, e).catch((err) => { e.failed = true; console.warn(`Maps of ${name} not available:`, err); return e; });
    }
    e.used = ++tick; return e;
  }
  // even larger ones, for whoever is close enough to see the difference
  async function sharpen(e) {
    const big = WORLDS[e.name].big; if (!big || wide < 8192 || e.sharp || !e.ready || e.gone) return; e.sharp = true; const f = e.name.toLowerCase();
    try {
      const [c, n] = await Promise.all([big.includes('c') ? picture(`${f}-8k.avif`) : null, big.includes('n') ? picture(`${f}-n-8k.avif`) : null]);
      if (e.gone) { c?.close(); n?.close(); return; }
      e.old = [c && e.map, n && e.slope]; if (c) e.map = texture(c, true); if (n) e.slope = texture(n, false); e.version = (e.version ?? 0) + 1;      // (the old ones go once nothing shows them any more: settled)
    } catch (err) { console.warn(`The largest maps of ${e.name} are not available:`, err); }
  }
  const settled = (e) => { if (e?.old) { for (const t of e.old) free(t); e.old = null; } };
  // the ones nobody has asked for lately; keep: a world that has to stay
  function tidy(keep, dropped) {
    const all = [...full.values()].filter((e) => e.ready).sort((a, b) => a.used - b.used);
    while (all.length > KEEP) { const e = all.shift(); if (keep(e.name)) continue; e.gone = true; full.delete(e.name); dropped(e); for (const t of [e.map, e.slope, e.km]) free(t); }
  }
  return { preview, small: (name) => small.get(name) ?? null, near, sharpen, settled, tidy, peek: (name) => full.get(name) ?? null };
}
