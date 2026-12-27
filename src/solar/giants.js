// The giant planets as Hubble saw them (tools/worlds/build-giants.py): their maps, and the way deep clouds throw light back.
// The same material does for the invented giants of other stars, whose pictures the baker paints (exolayer.js).
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';
import { GLOBE_GLSL } from './worlds.js';
import { RING_GLSL } from './rings.js';

// In the order of the pictures in giants.webp. minnaert: how much the edge darkens in red, green and blue, as measured in
// the exposures (1: like a ball of plaster, 0.5: not at all at full light; Uranus and Neptune in red a little more than measured, where the telescope's blur flattens the edge); wild: how much made-up fine structure there is
// where the map ends; relief: the bright clouds stand a little higher (invented, it shows along the edge of the night);
// dim: so much darker than measured, or the white zones would run out of the screen's range and lose their colours
export const GIANTS = {
  Jupiter: { minnaert: [1.0, 0.95, 0.85], wild: 1, relief: 0.5, dim: 0.82 }, Saturn: { minnaert: [0.85, 0.78, 0.6], wild: 0.5, relief: 0.2, dim: 0.82 },
  Uranus: { minnaert: [0.74, 0.77, 0.8], wild: 0.12, relief: 0 }, Neptune: { minnaert: [0.76, 0.79, 0.82], wild: 0.3, relief: 0.1 },
};
const NAMES = Object.keys(GIANTS), BASE = `${import.meta.env?.BASE_URL ?? '/'}worlds/`;
export const isGiant = (def) => NAMES.includes(def.name);
export const MOONS = 5;       // so many shadows of moons at most

export const giantUniforms = ({ minnaert = [0.85, 0.85, 0.85], wild = 0.6, relief = 0.2 } = {}, flat = 1) => ({
  uSunL: { value: new THREE.Vector3(1, 0, 0) }, uTexel: { value: 2 * Math.PI / 512 }, uMinnaert: { value: new THREE.Vector3(...minnaert) }, uWild: { value: wild }, uRelief: { value: relief }, uFlat: { value: flat },
  tRing: { value: null }, uRing: { value: new THREE.Vector4(1, 2, 0, 0) }, uMoons: { value: Array.from({ length: MOONS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uSunWide: { value: 0.001 },
});
const PARS = /* glsl */`
varying vec3 vGlobe;
uniform vec3 uSunL, uMinnaert; uniform float uTexel, uWild, uRelief, uFlat, uSunWide; uniform vec4 uMoons[${MOONS}];
${NOISE_GLSL}
${GLOBE_GLSL}
${RING_GLSL}
vec3 gE, gN;
float gLight(vec2 uv) { return dot(textureGrad(map, uv, gDx, gDy).rgb, vec3(0.3, 0.59, 0.11)); }
// The map, and below its finest detail clouds that are drawn out by the wind and curl: made up, strongest where the map itself is restless
vec3 clouds() {
  gE = normalize(vec3(gP.z, 0.0, -gP.x) + vec3(1e-6, 0.0, 0.0)); gN = cross(gP, gE); vec2 uv = gUv; vec3 c;
  #ifndef PLAIN
  float near = uWild * smoothstep(1.6, 0.4, gPx / uTexel);
  if (near > 0.0) {
    vec3 at = gP; float f = 0.15 / uTexel, fine = 0.0, high = 0.5;
    for (int k = 0; k < 5; k++) {
      float see = smoothstep(0.6, 0.2, f * gPx); if (see <= 0.0) break;
      vec3 q = vec3(at.x * 0.6, at.y * 1.5, at.z * 0.6) * f; float u = snoise(q), v = snoise(q + 31.7);
      at += near * see * 0.16 / f * (gE * u * 1.6 + gN * v * 0.55); fine += see * high * snoise(vec3(at.x * 0.45, at.y * 2.0, at.z * 0.45) * f * 1.3 + 7.0); f *= 2.3; high *= 0.66;
    }
    uv = globeUv(normalize(at)); c = textureGrad(map, uv, gDx, gDy).rgb; vec2 e = vec2(0.0, uTexel * 0.8);
    float restless = abs(gLight(uv + e) - gLight(uv - e)) + abs(gLight(uv + e.yx) - gLight(uv - e.yx));
    return c * (1.0 + near * fine * (0.05 + min(1.6 * restless / max(dot(c, vec3(0.33)), 0.05), 0.3)));
  }
  #endif
  return textureGrad(map, uv, gDx, gDy).rgb;
}
vec3 cloudNormal() {
  if (uRelief <= 0.0) return gP;
  float d = max(uTexel, 1.3 * gPx), c = sqrt(max(1.0 - gP.y * gP.y, 0.01)); vec2 e = vec2(d / 6.2832 / c, 0.0), n = vec2(0.0, d / 3.14159);
  return normalize(gP - uRelief * (gE * (gLight(gUv + e) - gLight(gUv - e)) + gN * (gLight(gUv + n) - gLight(gUv - n))));
}
// what is left of the sunlight behind the rings and the moons
float inShadow() {
  vec3 p = vec3(gP.x, gP.y * uFlat, gP.z); float s = 1.0, k = abs(uSunL.y) > 1e-4 ? -p.y / uSunL.y : -1.0;
  if (uRing.z > 0.0 && k > 0.0) { float r = length((p + k * uSunL).xz); s *= exp(-ringDepth(r, 0.004 + fwidth(r)) / max(abs(uSunL.y), 0.05)); }
  for (int i = 0; i < ${MOONS}; i++) {
    vec4 m = uMoons[i]; if (m.w <= 0.0) continue; vec3 d = m.xyz - p; float along = dot(d, uSunL); if (along <= 0.0) continue;
    float off = length(d - along * uSunL), soft = along * uSunWide; s *= 1.0 - min(m.w * m.w / (soft * soft), 1.0) * (1.0 - smoothstep(abs(m.w - soft), m.w + soft, off));
  }
  return s;
}`;
export function patchGiant(mat, u, plain) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => {
    before?.call(mat, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlobe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlobe = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform mat3 normalMatrix;').replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${plain ? '#define PLAIN' : ''}\n${PARS}`)
      .replace('#include <map_fragment>', 'globePlace(vGlobe); diffuseColor.rgb *= clouds();')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix * cloudNormal());')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 up = normalize(normalMatrix * gP), sunV = normalize(normalMatrix * vec3(uSunL.x, uSunL.y / uFlat, uSunL.z)); float mu = max(dot(up, normalize(vViewPosition)), 0.0), mu0 = max(dot(up, sunV), 0.0);
          reflectedLight.directDiffuse *= pow(vec3(clamp(mu * mu0, 0.03, 1.0)), uMinnaert - 1.0) * inShadow(); reflectedLight.directSpecular *= 0.0; }`);
  };
  mat.customProgramCacheKey = () => `giant${plain ? ' plain' : ''} ${key.call(mat)}`;
  return mat;
}

// ---- the maps -----------------------------------------------------------------------------------------------------------
export function createGiants({ renderer, LOW = false }) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), small = new Map(), full = new Map();
  const blob = async (file) => { const r = await fetch(BASE + file); if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.blob(); };
  const how = { colorSpaceConversion: 'none', imageOrientation: 'flipY' };
  const texture = (image) => Object.assign(new THREE.Texture(image), { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: aniso, needsUpdate: true });
  const preview = (async () => { const b = await blob('giants.webp'); await Promise.all(NAMES.map(async (n, k) => small.set(n, texture(await createImageBitmap(b, 0, 256 * k, 512, 256, how))))); })();
  // the large map; asking for it loads it. They are few and three of them small: they stay
  function near(name) {
    let e = full.get(name);
    if (!e) {
      e = { name, map: null, failed: false }; full.set(name, e); const cut = LOW && name === 'Jupiter' ? { resizeWidth: 2048, resizeHeight: 1024, resizeQuality: 'high' } : {};
      e.done = blob(`${name.toLowerCase()}.avif`).then((b) => createImageBitmap(b, { ...how, ...cut })).then((i) => { e.map = texture(i); }).catch((err) => { e.failed = true; console.warn(`Map of ${name} not available:`, err); }).then(() => e);
    }
    return e;
  }
  return { preview, small: (name) => small.get(name) ?? null, near, peek: (name) => full.get(name) ?? null };
}
