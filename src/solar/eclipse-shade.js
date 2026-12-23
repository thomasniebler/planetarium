// The Moon's shadow on the Earth's globe: every point of the map works out for itself how much of the Sun the Moon
// covers there. In true proportions, however large the globe itself is drawn. Colours of the marks are invented.
import * as THREE from 'three';
import { FLAT, EARTH_KM, SUN_KM, MOON_KM } from './eclipse.js';

const E2 = FLAT * (2 - FLAT);
// n: the place as a direction on the map's sphere (x: longitude 0, y: north, z: 90° west). Lengths in Earth radii.
// x: the light that is left; y: how close to the rim of the full shadow, 0..1
const GLSL = /* glsl */`
uniform vec3 uEclSun, uEclMoon; uniform float uEclOn, uEclTurn;
vec2 eclipse(vec3 n) {
  if (uEclOn < 0.5) return vec2(1.0, 0.0);
  float c = cos(uEclTurn), s = sin(uEclTurn); n = normalize(n); n = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
  vec3 p = vec3(n.x, n.y * ${(1 - E2).toFixed(9)}, n.z) / sqrt(1.0 - ${E2.toFixed(9)} * n.y * n.y);
  vec3 a = uEclSun - p, b = uEclMoon - p; float la = length(a), lb = length(b);
  float rs = ${(SUN_KM / EARTH_KM).toFixed(6)} / la, rm = ${(MOON_KM / EARTH_KM).toFixed(6)} / lb, d = length(a / la - b / lb);
  if (d >= rs + rm || dot(a, n) < -0.02 * la) return vec2(1.0, 0.0);
  float rim = 1.0 - smoothstep(0.0, 0.05, abs(d - abs(rm - rs)) / rs);
  if (d <= abs(rm - rs)) return vec2(rm >= rs ? 0.0 : 1.0 - rm * rm / (rs * rs), rim);
  float u = acos(clamp((d * d + rs * rs - rm * rm) / (2.0 * d * rs), -1.0, 1.0)), v = acos(clamp((d * d + rm * rm - rs * rs) / (2.0 * d * rm), -1.0, 1.0));
  return vec2(1.0 - (rs * rs * (u - 0.5 * sin(2.0 * u)) + rm * rm * (v - 0.5 * sin(2.0 * v))) / (3.14159265 * rs * rs), rim);
}`;

export function createShade() {
  const u = { uEclSun: { value: new THREE.Vector3(1, 0, 0) }, uEclMoon: { value: new THREE.Vector3(1, 0, 0) }, uEclOn: { value: 0 } };
  const toMap = (v, out) => out.set(v[0], v[2], -v[1]).divideScalar(EARTH_KM);
  let path = null, pathOf = null;
  return {
    get on() { return u.uEclOn.value > 0; },
    // sky: { sun, moon } in the Earth's axes (eclipse.js), or null
    set(sky) { u.uEclOn.value = sky ? 1 : 0; if (sky) { toMap(sky.sun, u.uEclSun.value); toMap(sky.moon, u.uEclMoon.value); } },
    // a globe's own material. turn: how much further than the map it is turned, a uniform
    patch(mat, turn = { value: 0 }) {
      const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
      mat.onBeforeCompile = (s, r) => {
        before?.(s, r); Object.assign(s.uniforms, u, { uEclTurn: turn });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEcl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEcl = position;');
        // the last light round the full shadow comes from the Sun's rim and through much air: it is red
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vEcl;${GLSL}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { vec2 ecl = eclipse(vEcl); vec3 left = pow(vec3(ecl.x), vec3(0.8, 1.0, 1.15)); reflectedLight.directDiffuse *= left; reflectedLight.directSpecular *= left;
            reflectedLight.indirectDiffuse *= mix(0.25, 1.0, sqrt(ecl.x)); totalEmissiveRadiance += vec3(1.0, 0.33, 0.06) * ecl.y * 0.22; }`);
      };
      mat.customProgramCacheKey = () => `eclipse ${key.call(mat)}`;
      return mat;
    },
    // the way of the shadow's middle over the ground, as a glowing band. points: [{ lat, lon }]
    drawPath(globe, points, key) {
      if (pathOf === key) return; pathOf = key;
      if (path) { path.removeFromParent(); path.geometry.dispose(); path.material.dispose(); path = null; }
      if (!points || points.length < 3) return;
      const D = Math.PI / 180, at = points.map(({ lat, lon }) => new THREE.Vector3(Math.cos(lat * D) * Math.cos(lon * D), Math.sin(lat * D), -Math.cos(lat * D) * Math.sin(lon * D)).multiplyScalar(1.004));
      const n = Math.min(400, at.length * 3), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), n, 0.0022, 5), col = new Float32Array(3 * g.attributes.position.count), c = new THREE.Color();
      for (let i = 0; i < col.length / 3; i++) { const k = Math.floor(i / 6) / n; c.setHSL((0.92 + 0.22 * k) % 1, 1, 0.58); col.set([c.r, c.g, c.b], 3 * i); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      path = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false })); path.renderOrder = 2;
      globe.add(path);
    },
  };
}
