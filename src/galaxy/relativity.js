// What the sky looks like from something moving close to the speed of light. Shared by every shader of the Local
// Group scene, and by the labels (same formulas in JavaScript, in skymath.js).
//  - aberration: directions crowd towards where you are going
//  - Doppler shift: a black body of temperature T looks like one of temperature D·T (D = Doppler factor)
//  - brightness: a point source changes by B(D·T)/B(T) / D² in a fixed colour band, a surface by B(D·T)/B(T)
// uBeta = speed / c (0 switches everything off), uBetaDir = direction of flight in view space.
import * as THREE from 'three';

export const relUniforms = () => ({ uBeta: { value: 0 }, uBetaDir: { value: new THREE.Vector3(0, 0, -1) } });

export const REL_GLSL = /* glsl */ `
  uniform float uBeta; uniform vec3 uBetaDir;
  // p: where the source is, in view space. Returns where it is seen (same distance) and the Doppler factor.
  vec3 aberrate(vec3 p, out float D){
    D = 1.0;
    if (uBeta <= 0.0) return p;
    float r = length(p);
    if (r <= 0.0) return p;
    vec3 n = p / r;
    float c = dot(n, uBetaDir), g = inversesqrt(1.0 - uBeta * uBeta);
    D = g * (1.0 + uBeta * c);
    vec3 seen = ((n - c * uBetaDir) / g + (c + uBeta) * uBetaDir) / (1.0 + uBeta * c);
    return normalize(seen) * r;
  }
  float lnExpm1(float a){ return a > 20.0 ? a : log(max(exp(a) - 1.0, 1e-20)); }
  // ln of B_V(D T) / B_V(T): how much brighter a black-body surface gets in visual light (550 nm)
  float lnSurface(float D, float T){ float x = 26160.0 / T; return lnExpm1(x) - lnExpm1(x / D); }
  // change in magnitude of a star (a point): the surface term, and its disc shrinking by D^2
  float dopplerMag(float D, float T){ return -1.0857362 * (lnSurface(D, T) - 2.0 * log(D)); }
  // colour of a black body, brightest channel 1 (fit by T. Helland)
  vec3 bbColor(float T){
    float t = clamp(T, 800.0, 60000.0) / 100.0;
    vec3 c;
    c.r = t <= 66.0 ? 1.0 : clamp(1.2929362 * pow(t - 60.0, -0.1332047592), 0.0, 1.0);
    c.g = t <= 66.0 ? clamp(0.3900816 * log(t) - 0.6318414, 0.0, 1.0) : clamp(1.1298909 * pow(t - 60.0, -0.0755148492), 0.0, 1.0);
    c.b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : clamp(0.5432068 * log(t - 10.0) - 1.1962541, 0.0, 1.0));
    return c / max(c.r, max(c.g, c.b));
  }
  // tint and gain for things that are not single stars (a galaxy, a nebula, a photograph), taken as 5200 K
  vec3 dopplerTint(float D, float surface){
    if (uBeta <= 0.0) return vec3(1.0);
    float gain = exp(lnSurface(D, 5200.0) - (1.0 - surface) * 2.0 * log(D));
    return bbColor(5200.0 * D) / bbColor(5200.0) * clamp(gain, 0.0, 4.0);
  }`;
