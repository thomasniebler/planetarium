// The black hole in the centre of the Milky Way, Sagittarius A*: 4.3 million solar masses inside a horizon
// 25 million km across. Every pixel near it is found by following a light ray backwards from the camera through
// the curved space around the hole (Schwarzschild metric, no spin) until it falls in, hits the disc or escapes
// to the sky.
//
// Lengths are in Schwarzschild radii r_s. The path of light obeys  u'' + u = (3/2) u²  with u = 1/r (Binet's
// equation for a photon), which is the same curve as a particle in the force field  a = −(3/2) h² x / r⁵,
// h = |x × v|. That is what the shader integrates.
//
// What is real and what is not:
//  - real: the bending of light, the shadow (2.6 r_s in radius seen from afar), the photon ring, the Doppler
//    beaming and gravitational redshift of the disc, the blueshift and the growing shadow for a hovering observer;
//  - a stand-in: the starry background is the Milky Way map as seen from the Sun (nobody has a picture of the
//    sky from the Galactic centre), and the bright thin disc is what a feeding black hole has; the real Sgr A*
//    is nearly starving and only glows faintly. The disc can be switched off.
import * as THREE from 'three';
import { REL_GLSL } from './relativity.js';
import { EQ2SCENE } from './skymath.js';
import { MILKYWAY_GLSL } from './realsky.js';
import { HDR } from '../common/picture.js';

export const SGR_A = {
  massSun: 4.3e6,
  rsKm: 2.95325 * 4.3e6,                      // Schwarzschild radius 2GM/c²: 2.95 km per solar mass
  rsKpc: (2.95325 * 4.3e6) / 3.0857e16,
  rsLightSeconds: (2.95325 * 4.3e6) / 299792.458,
};
// Seen by somebody hovering at radius r (in r_s): how much slower their clock runs than far away, and the angular
// radius of the black disc in their sky. Tested in node.
export const hoverDilation = (r) => 1 / Math.sqrt(1 - 1 / r);
export function shadowAngle(r) {
  // light with impact parameter below b_c = (3√3/2) r_s is captured; locally sin ψ = (b/r) √(1 − 1/r)
  const s = Math.min(1, (1.5 * Math.sqrt(3) / r) * Math.sqrt(1 - 1 / r));
  return r >= 1.5 ? Math.asin(s) : Math.PI - Math.asin(s); // inside the photon sphere the shadow covers more than half the sky
}

// The shader's ray integration, in JavaScript, for a ray coming in from far away with impact parameter b (in r_s).
// Returns the angle by which it is bent (radians), or null if the hole catches it. Used by the tests.
export function bend(b, step = 0.055, far = Math.max(400, 60 * b)) {
  let x = -far, y = b, vx = 1, vy = 0;
  const h2 = b * b;
  for (let i = 0; i < 200000; i++) {
    const r2 = x * x + y * y, r = Math.sqrt(r2), dt = Math.min(4, Math.max(0.015, step * r)), k = (-1.5 * h2) / (r2 * r2 * r) * dt;
    vx += k * x; vy += k * y; x += vx * dt; y += vy * dt;
    const rn = Math.hypot(x, y);
    if (rn < 1) return null;
    if (rn > far + 1 && x * vx + y * vy > 0) return Math.atan2(-vy, vx);
  }
  return null;
}

const BMAX = 60; // rays passing further out than this many r_s are left to the ordinary scene

export function createBlackHole({ scene, rel, low = false }) {
  const E = EQ2SCENE;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uHdr: HDR,
      uCam: { value: new THREE.Vector3(0, 0, 100) }, uRot: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2(1, 1) },
      uToEq: { value: new THREE.Matrix3().set(E[0][0], E[1][0], E[2][0], E[0][1], E[1][1], E[2][1], E[0][2], E[1][2], E[2][2]) },
      map: { value: null }, uTime: { value: 0 }, uDisk: { value: 1 }, uOpacity: { value: 1 }, uGain: { value: 1 },
      uDiskN: { value: new THREE.Vector3(0.22, 0.95, 0.2).normalize() }, ...rel,
    },
    defines: { STEPS: low ? 110 : 230, STEP: low ? '0.11' : '0.055' },
    vertexShader: 'varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uCam; uniform mat3 uRot; uniform vec2 uTan; uniform mat3 uToEq; uniform sampler2D map;
      uniform float uTime, uDisk, uOpacity, uGain, uHdr; uniform vec3 uDiskN;
      varying vec2 vNdc;
      ${REL_GLSL}
      const float BMAX = ${BMAX.toFixed(1)}, RSTART = ${(BMAX + 10).toFixed(1)}, RIN = 3.0, ROUT = 13.0;
      ${MILKYWAY_GLSL}
      vec3 sky(vec3 d){
        vec3 e = uToEq * d;
        float u = 0.5 - atan(e.y, e.x) / 6.28318530718, v = 0.5 + asin(clamp(e.z, -1.0, 1.0)) / 3.14159265359;
        return milkyWay(texture2D(map, vec2(u, v)).rgb);
      }
      // colour and gain of a 5200 K surface seen shifted by the factor D
      vec3 shift(float D){ return bbColor(5200.0 * D) / bbColor(5200.0) * clamp(exp(lnSurface(D, 5200.0)), 0.0, 5.0); }
      float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }
      vec3 spin(vec3 p, float a){ float c = cos(a), s = sin(a); return p * c + cross(uDiskN, p) * s + uDiskN * dot(uDiskN, p) * (1.0 - c); }
      // gas on circular orbits in the plane through the hole. p: where the ray crosses, back: direction the ray is
      // being followed (the light itself travels the other way). shiftObs: all shifts on the observer's side.
      vec4 disk(vec3 p, float r, vec3 back, float shiftObs){
        vec3 e = normalize(cross(uDiskN, p));
        float vorb = sqrt(0.5 / (r - 1.0));                         // orbital speed measured by a hovering observer
        float g = sqrt(1.0 - 1.0 / r) * sqrt(1.0 - vorb * vorb) / (1.0 - vorb * dot(e, -back)) * shiftObs;
        float om = sqrt(0.5 / (r * r * r));                         // angular speed (Kepler's law holds exactly here)
        float ph = uTime / 80.0, w = abs(1.0 - 2.0 * fract(ph));
        float t1 = fract(ph) * 80.0, t2 = fract(ph + 0.5) * 80.0;
        float streak = mix(n3(spin(p, -om * t2) * vec3(1.6)), n3(spin(p, -om * t1) * vec3(1.6)), w);
        streak = 0.45 + 1.1 * streak * streak + 0.35 * n3(p * 5.0);
        float edge = smoothstep(RIN, RIN + 0.5, r) * (1.0 - smoothstep(RIN + 2.0, ROUT, r));   // thins out: the cool outer gas is nearly transparent
        float T = 14000.0 * pow(r / RIN, -1.6) * g;                 // hot and blue inside, red outside, and shifted by the motion
        vec3 col = pow(bbColor(T), vec3(2.0)) * 1.6 * pow(r / RIN, -1.2) * clamp(g * g * g, 0.0, 12.0) * streak * 1.5;
        return vec4(col, edge * clamp(0.55 + 0.45 * streak, 0.0, 1.0));
      }
      void main(){
        vec3 s = normalize(vec3(vNdc * uTan, -1.0));               // where this pixel looks, in the ship's frame
        vec3 n = s; float shiftObs = 1.0;
        if (uBeta > 0.0) {                                          // undo the aberration of the moving ship
          float c = dot(s, uBetaDir), g = inversesqrt(1.0 - uBeta * uBeta);
          n = normalize((s - c * uBetaDir) / g + (c - uBeta) * uBetaDir);
          shiftObs = g * (1.0 + uBeta * dot(n, uBetaDir));
        }
        vec3 d = uRot * n, x = uCam;
        float rc = length(x);
        vec3 rhat = x / rc;
        // from the hovering observer's own directions to coordinate directions: space is stretched radially
        float f = sqrt(max(1.0 - 1.0 / rc, 1e-4)), dr = dot(d, rhat);
        d = normalize(rhat * dr * f + (d - rhat * dr));
        shiftObs /= f;                                              // light falling down to the observer gains energy
        float b = length(cross(x, d));
        if (b > BMAX) discard;
        float mask = 1.0 - smoothstep(0.55 * BMAX, BMAX, b);
        if (rc > RSTART) {
          float tca = -dot(x, d);
          if (tca < 0.0) discard;
          x += d * (tca - sqrt(RSTART * RSTART - b * b));
        }
        float h2 = b * b, trans = 1.0, side0 = dot(x, uDiskN);
        vec3 v = d, col = vec3(0.0);
        bool lost = false;
        for (int i = 0; i < STEPS; i++) {
          float r2 = dot(x, x), r = sqrt(r2);
          float dt = clamp(STEP * r, 0.015, 4.0);
          v += -1.5 * h2 * x / (r2 * r2 * r) * dt;
          vec3 xn = x + v * dt;
          float side = dot(xn, uDiskN);
          if (uDisk > 0.5 && side * side0 < 0.0) {
            vec3 p = mix(x, xn, side0 / (side0 - side));
            float rp = length(p);
            if (rp > RIN && rp < ROUT) { vec4 c = disk(p, rp, normalize(v), shiftObs); col += trans * c.rgb * c.a; trans *= 1.0 - c.a; }
          }
          side0 = side; x = xn;
          float rn = length(x);
          if (rn < 1.0) { lost = true; break; }
          if (rn > RSTART + 1.0 && dot(x, v) > 0.0) break;
          if (i == STEPS - 1) lost = true;                          // still circling: as good as caught
        }
        if (!lost) col += trans * sky(normalize(v)) * shift(shiftObs);
        col *= uGain;                                              // too bright for a screen: dimmed as a whole, so that it keeps its colour
        float top = max(col.r, max(col.g, col.b)), most = uHdr > 0.5 ? 2.2 : 1.15; col *= most * (1.0 - exp(-top / most)) / max(top, 1e-4);     // (what glows, glows: picture.js)
        gl_FragColor = vec4(col, mask * uOpacity);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.visible = false;
  scene.add(mesh);

  const state = { r: Infinity, near: 0, inside: false };
  return {
    state, mesh,
    setMap(t) { mat.uniforms.map.value = t; },
    // holeWorld: where the hole is (scene units, kpc); dSeconds: time passing far from the hole
    update({ camera, holeWorld, fade, disk, brightness, dSeconds }) {
      const u = mat.uniforms, RS = SGR_A.rsKpc;
      u.uCam.value.subVectors(camera.position, holeWorld).divideScalar(RS);
      const r = u.uCam.value.length();
      state.r = r;
      state.near = Math.max(0, Math.min(1, (3e4 - r) / 2e4));      // 1 well inside 10,000 r_s
      state.inside = r < 1;
      mesh.visible = r < 3e4 && fade > 0.002 && !!u.map.value;
      if (!mesh.visible) return state;
      if (r < 1.0005) u.uCam.value.setLength(1.0005);              // nobody can hover at or below the horizon
      u.uRot.value.setFromMatrix4(camera.matrixWorld);
      const t = Math.tan((camera.fov * Math.PI) / 360);
      u.uTan.value.set(t * camera.aspect, t);
      u.uTime.value += dSeconds / SGR_A.rsLightSeconds;
      u.uDisk.value = disk ? 1 : 0; u.uOpacity.value = fade; u.uGain.value = 0.55 + 0.65 * brightness;
      return state;
    },
  };
}
