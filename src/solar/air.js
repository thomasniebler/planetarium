// The air of a world seen from space: sunlight scattered once by gas and haze along the line of sight, added up step by step.
// The ground and the clouds see it through their own material (patchAir), what lies beside the globe is a shell round it
// (airShell). All lengths are radii of the world, so the same few numbers do for every planet, however large it is drawn.
import * as THREE from 'three';

// a: { color, dense, height, haze, ozone } (def.atmo in src/bodies.js).
// color: what the gas scatters; dense: how much of that straight up (optical depth); height: over which it thins out to a third;
// haze: [r, g, b, optical depth]; ozone: takes the orange out of long ways and leaves the blue hour
export const airUniforms = (a) => airFrom(a, {
  uColor: { value: new THREE.Vector3() }, uDense: { value: 0 }, uAirH: { value: 0.0026 }, uHaze: { value: new THREE.Vector4() }, uHazeG: { value: 0.76 }, uOzone: { value: 0 },
  uStrength: { value: 1 }, uSunDir: { value: new THREE.Vector3(1, 0, 0) },
});
export function airFrom(a, u) {
  const k = a.strength ?? 1;
  u.uColor.value.set(...a.color); u.uDense.value = a.dense ?? 0.3 * k; u.uAirH.value = a.height ?? 0.003; u.uOzone.value = a.ozone ?? 0; u.uHazeG.value = a.forward ?? 0.76;
  u.uHaze.value.set(...(a.haze ?? [1, 1, 1, 0.04 * k])); return u;
}

const VARY = 'varying vec3 vAirP; varying vec3 vAirC; varying vec3 vAirS;';
// Everything in the space of the unit globe itself: a flattened planet becomes a ball there, and its shadow stays right
const VERT = `{ mat4 back = inverse(modelViewMatrix); vAirP = position; vAirC = back[3].xyz; vAirS = mat3(back) * (mat3(viewMatrix) * uSunDir); }`;
const FRAG = (steps) => /* glsl */`
${VARY} uniform vec3 uColor; uniform vec4 uHaze; uniform float uDense, uAirH, uHazeG, uOzone, uStrength;
// how much air lies between a point and the Sun, in heights of the air straight up (after C. Schueler's Chapman function)
float airWay(float r, float c) {
  float X = r / uAirH, h = (r - 1.0) / uAirH, s = sqrt(X);
  if (c >= 0.0) return s / (s * c + 1.0) * exp(-h);
  float x0 = sqrt(max(1.0 - c * c, 0.0)) * X, s0 = sqrt(x0);
  return min(2.0 * s0 * exp(min(1.0 / uAirH - x0, 20.0)) - s / (1.0 - s * c) * exp(-h), 1e4);
}
// from o along d as far as far; left: what gets through of the light behind
vec3 airLight(vec3 o, vec3 d, float far, vec3 sun, out vec3 left) {
  left = vec3(1.0); float top = 1.0 + 9.0 * uAirH, b = dot(o, d), q = b * b - dot(o, o) + top * top; if (q <= 0.0) return vec3(0.0);
  q = sqrt(q); float from = max(-b - q, 0.0), to = min(-b + q, far); if (to <= from) return vec3(0.0);
  vec3 gas = pow(uColor / max(uColor.r, max(uColor.g, uColor.b)), vec3(1.7)) * uDense, lost = gas + uOzone * uDense * vec3(0.06, 0.10, 0.01) + uHaze.w;
  float mu = dot(d, sun), g = uHazeG, dt = (to - from) / float(${steps}), sum = 0.0;
  vec3 near = gas * 0.75 * (1.0 + mu * mu) + uHaze.rgb * uHaze.w * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5), again = (gas * 0.35 + uHaze.rgb * uHaze.w * 0.22), light = vec3(0.0);
  for (int i = 0; i < ${steps}; i++) {
    vec3 p = o + d * (from + (float(i) + 0.5) * dt); float r = max(length(p), 1.0 + 0.02 * uAirH), c = dot(p, sun) / r, here = exp((1.0 - r) / uAirH) * dt / uAirH;
    vec3 sunT = exp(-lost * airWay(r, c)); sum += 0.5 * here;
    // (light scattered more than once comes from all round and reaches a little past the edge of the night)
    light += here * exp(-lost * sum) * (near * sunT + again * exp(-lost * 1.5) * smoothstep(-0.12, 0.4, c)); sum += 0.5 * here;
  }
  left = exp(-lost * sum); return light * uStrength * ${(3.3 / 4 / Math.PI).toFixed(5)};
}`;

// a material of the globe (or of a layer of clouds above it) learns to look through the air
export function patchAir(mat, u, LOW) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => {
    before?.call(mat, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VARY} uniform vec3 uSunDir;`).replace('#include <project_vertex>', `#include <project_vertex>\n${VERT}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG(LOW ? 4 : 7)}`)
      .replace('#include <opaque_fragment>', `{ vec3 way = vAirP - vAirC, left; float far = length(way); way /= far; float b = dot(vAirC, way), q = b * b - dot(vAirC, vAirC) + 1.0;
        if (far > 0.05 && q > 0.0) far = max(-b - sqrt(q), 0.0);      // (to the ball itself: its triangles run a little below it, which thin air would show as a grid)
        vec3 air = airLight(vAirC, way, far, normalize(vAirS), left); outgoingLight = outgoingLight * left + air; }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `air ${LOW} ${key.call(mat)}`;
  return mat;
}

// what is seen of the air beside the globe. The globe hides the rest of the shell, whose far side is the one that is drawn
export function airShell(geometry, u, { LOW, LOG_V, LOG_F }) {
  const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${LOG_V} ${VARY} uniform vec3 uSunDir; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${VERT}
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `${LOG_F} ${FRAG(LOW ? 6 : 14)} uniform float uShell;
      void main() {
        #include <logdepthbuf_fragment>
        vec3 way = normalize(vAirP - vAirC), left, o = vAirC * uShell; float b = dot(o, way), near = dot(o, o) - b * b; if (b < 0.0 && near < 0.995) discard;      // (the globe itself, when it is not drawn)
        vec3 air = airLight(o, way, 1e9, normalize(vAirS), left);
        gl_FragColor = vec4(air, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.a = 1.0 - dot(left, vec3(0.3333));
      }`,
  }));
  const scale = 1 + 10 * u.uAirH.value; m.material.uniforms = { ...u, uShell: { value: scale } }; m.scale.setScalar(scale); m.renderOrder = 3;
  return m;
}
