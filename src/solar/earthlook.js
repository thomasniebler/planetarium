// The Earth from space: mountains with slopes, clouds as weather satellites saw them, with shadows on the ground and on each
// other, and the lights of the cities at night (maps: tools/earth/build-space.py). The air is in air.js.
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';
import { GLOBE_GLSL } from './worlds.js';

const HIGH_UP = 0.0035;       // where the clouds hang, in radii: twice as high as real ones, so that their shadows show
export const CLOUD_SCALE = 1 + HIGH_UP;
export const earthUniforms = () => ({ tSlope: { value: null }, tCloud: { value: null }, tLights: { value: null }, uHasSlope: { value: 0 }, uHasLights: { value: 0 }, uSunL: { value: new THREE.Vector3(1, 0, 0) }, uTurn: { value: 0 }, uThin: { value: 1 } });
// the clouds' own: they turn a little faster than the ground, so the Sun stands elsewhere for them
export const cloudUniforms = (u) => ({ tCloud: u.tCloud, uSunL: { value: new THREE.Vector3(1, 0, 0) } });

const COVER = /* glsl */`
uniform sampler2D tCloud;
float cover(vec3 p, float lod) { return textureLod(tCloud, globeUv(normalize(p)), lod).a; }
float lodOf(float px) { return max(log2(px * float(textureSize(tCloud, 0).x) / 6.2832), 0.0); }`;
const vary = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;'); };
function wrap(mat, name, u, change) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => { before?.call(mat, s, r); Object.assign(s.uniforms, u); vary(s); change(s); };
  mat.customProgramCacheKey = () => `${name} ${key.call(mat)}`; return mat;
}

// bumpy: the ground keeps the slopes its own material has (an invented world, whose clouds are made up as well)
export const patchEarth = (mat, u, bumpy = false) => wrap(mat, `earth ground ${bumpy}`, u, (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
      varying vec3 vPlace; uniform mat3 normalMatrix; uniform sampler2D tSlope, tLights; uniform vec3 uSunL; uniform float uHasSlope, uHasLights, uTurn, uThin; ${GLOBE_GLSL} ${COVER}
      float over(vec3 p, float lod) { float c = cos(uTurn), s = sin(uTurn); return cover(vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z), lod) * uThin; }`)
    .replace('#include <map_fragment>', 'globePlace(vPlace);\n#include <map_fragment>')
    .replace(bumpy ? '#include <no slopes>' : '#include <normal_fragment_maps>', `vec2 rise = vec2(0.0);
      if (uHasSlope > 0.5) { vec2 v = textureGrad(tSlope, gUv, gDx, gDy).rg * 2.0 - 1.0; rise = 0.25 * 4.0 * sign(v) * v * v; }     // (four times as steep as measured)
      vec3 gE = normalize(vec3(gP.z, 0.0, -gP.x) + vec3(1e-6, 0.0, 0.0)); normal = normalize(normalMatrix * (gP - gE * rise.x - cross(gP, gE) * rise.y));`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uHasLights > 0.5) {
        float dark = smoothstep(0.06, -0.12, dot(gP, uSunL)); if (dark > 0.0) {
          float l = textureGrad(tLights, gUv, gDx, gDy).r; l *= l; float veil = 1.0 - 0.8 * over(gP, lodOf(gPx) + 1.0);
          totalEmissiveRadiance += dark * veil * (vec3(1.0, 0.56, 0.22) * l * 1.6 + vec3(1.0, 0.86, 0.66) * l * l * 5.0); } }`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float up = dot(gP, uSunL); reflectedLight.indirectDiffuse *= vec3(0.3, 0.42, 0.7); if (up > -0.05) { vec3 at = gP + (uSunL - gP * up) * ${HIGH_UP.toFixed(4)} / max(up, 0.12);
          float shut = 1.0 - 0.72 * over(at, lodOf(gPx) + 1.5); reflectedLight.directDiffuse *= 1.25 * shut;      // (eyes adapt to so much dark sea)
          reflectedLight.directSpecular *= 0.6 * shut * shut * (1.0 - over(gP, 2.0)); } }`);
});

export const patchClouds = (mat, u, LOW) => wrap(mat, `clouds ${LOW}`, u, (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
      varying vec3 vPlace; uniform mat3 normalMatrix; uniform vec3 uSunL; ${NOISE_GLSL} ${GLOBE_GLSL} ${COVER} float gCov = 0.0;`)
    .replace('#include <map_fragment>', `globePlace(vPlace); float lod = lodOf(gPx); gCov = cover(gP, lod);
      ${LOW ? '' : `{ float w = 6.2832 / float(textureSize(tCloud, 0).x), near = smoothstep(1.2 * w, 0.3 * w, gPx);     // (made up: what is finer than the satellite's picture)
        if (near > 0.0) { float f = 0.35 / w, n = snoise(gP * f) * 0.5 + snoise(gP * f * 2.3 + 4.0) * 0.3 + snoise(gP * f * 5.1 + 9.0) * 0.2 * smoothstep(0.5, 0.15, f * 5.1 * gPx); gCov = clamp(gCov + near * n * 1.4 * gCov * (1.0 - gCov), 0.0, 1.0); } }`}
      diffuseColor.rgb = vec3(0.96); diffuseColor.a *= gCov;`)
    .replace('#include <normal_fragment_maps>', `vec3 gE = normalize(vec3(gP.z, 0.0, -gP.x) + vec3(1e-6, 0.0, 0.0)), gN = cross(gP, gE); float st = max(gPx, 0.0012);
      vec2 rise = vec2(cover(gP + gE * st, lod) - cover(gP - gE * st, lod), cover(gP + gN * st, lod) - cover(gP - gN * st, lod)) * 0.55 * min(0.0024 / st, 1.0);
      normal = normalize(normalMatrix * (gP - gE * rise.x - gN * rise.y));`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float up = dot(gP, uSunL), lit = 1.0; vec3 to = uSunL - gP * up;      // higher clouds towards the Sun take the light away
        ${LOW ? '' : 'if (up > -0.1) for (int i = 1; i < 5; i++) { float d = 0.0016 * float(i * i) * 0.6; lit -= 0.55 * clamp(cover(gP + to * d, lod + 0.5) - gCov - max(up, 0.0) * d * 160.0, 0.0, 1.0); }'}
        reflectedLight.directDiffuse *= max(lit, 0.25) * (1.0 + 0.34 * gCov) * vec3(0.97, 1.0, 1.05); reflectedLight.indirectDiffuse *= vec3(0.22, 0.27, 0.36); }`);
});
