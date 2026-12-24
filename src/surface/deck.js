// The clouds from far above: a thin sheet at the height of the cumulus with the globe's own cloud map on it (close by
// they are drawn in the round, see cloudvolume.js). Where the planet's map shows
// nothing but clouds (Venus, Titan) the sheet is closed, and has the map's colours.
import * as THREE from 'three';
import { AFTER } from './waves.js';

export function createDeck({ atmoU, low }) {
  const N = low ? 40 : 72, M = low ? 48 : 96, pos = new Float32Array(3 * N * M), idx = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const k = i * M + j, a = j / M * Math.PI * 2; pos.set([Math.cos(a), i / (N - 1), Math.sin(a)], 3 * k);
    if (i < N - 1) { const b = i * M + (j + 1) % M; idx.push(k, b, k + M, b, b + M, k + M); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const u = { ...atmoU, uAt: { value: new THREE.Vector4() }, uReach: { value: 1e5 }, uMid: { value: new THREE.Vector3() }, uShow: { value: 0 }, uSunTop: { value: new THREE.Color() }, uNearK: { value: 0 }, uFull: { value: 0 },
    tDeck: { value: null }, uMap: { value: 0 }, uFarM: { value: new THREE.Matrix3() }, uFarO: { value: new THREE.Vector3() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform vec4 uAt; uniform float uReach; uniform vec3 uMid; varying vec3 vWP;   // uAt: the point under the eye on the sheet, its height above the globe
      void main() {
        float a = log(uReach / 300.0 + 1.0), r = 300.0 * (exp(a * position.y) - 1.0), R = length(uAt.xyz - uMid);      // (not the mean radius: Jupiter is flattened by thousands of kilometres)
        vec3 up = normalize(uAt.xyz - uMid), e = normalize(cross(vec3(0.0, 0.0, 1.0), up)), s = cross(e, up);
        float t = r / R;
        vWP = uAt.xyz + R * (up * (-2.0 * sin(0.5 * t) * sin(0.5 * t)) + (e * position.x + s * position.z) * sin(t));
        gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSunDir, uSunTop, uSkyAmb, uMid, uFarO; uniform mat3 uFarM; uniform float uShow, uNearK, uFull, uMap; uniform sampler2D tDeck;
      varying vec3 vWP;
      void main() {
        #include <logdepthbuf_fragment>
        float d = length(vWP - cameraPosition);
        vec3 n = normalize(vWP - uMid), c = vec3(0.92); float a = 0.0, lit = max(dot(n, uSunDir), 0.0);
        if (uMap > 0.5) { vec3 q = uFarM * vWP + uFarO; vec4 m = texture2D(tDeck, q.xy / q.z * 0.5 + 0.5); a = m.a; if (uFull > 0.5) { a = 1.0; c = m.rgb; } }
        if (uNearK > 0.5) a *= smoothstep(30000.0, 90000.0, d);   // (close by they are drawn in the round: cloudvolume.js)
        vec3 L = c * (uSunTop / 3.14159 * (0.25 + 0.75 * lit) * smoothstep(-0.05, 0.1, dot(n, uSunDir)) + uSkyAmb);
        a *= uShow * (uFull > 0.5 ? 1.0 : smoothstep(120.0, 900.0, d));
        if (a < 0.003) discard;
        gl_FragColor = vec4(L, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.layers.set(AFTER); mesh.visible = false;
  return { mesh, u, dispose() { g.dispose(); mat.dispose(); } };
}
