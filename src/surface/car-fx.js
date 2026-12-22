// What the car leaves behind: dust (or spray), and tracks in the ground.
// Dust is honest about the air: in a vacuum every grain flies its own parabola and falls back, in sharp fans, as in the
// films of the Apollo rover; where there is air the grains are stopped at once and hang about as a cloud.
// The path of each puff is known when it is thrown up, so the graphics card works it out alone; the processor only
// writes the new ones into a ring.
import * as THREE from 'three';
import { AFTER } from './waves.js';

export function createDust(max) {
  const g = new THREE.BufferGeometry(), arr = (n) => new THREE.BufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
  const A = { position: arr(3), vel: arr(3), info: arr(4), tone: arr(4) };             // info: born, lifetime, size, growth; tone: colour, how dense
  for (const k in A) g.setAttribute(k, A[k]);
  A.info.array.fill(-1e6);
  const u = { uT: { value: 0 }, uG: { value: 9.81 }, uDrag: { value: 0 }, uWind: { value: new THREE.Vector3() }, uPx: { value: 600 }, uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 vel; attribute vec4 info, tone; uniform float uT, uG, uDrag, uPx; uniform vec3 uWind; varying vec4 vC; varying float vR; varying vec3 vL; uniform vec3 uSunDir;
      void main() {
        float a = uT - info.x, life = a / info.y;
        if (life < 0.0 || life >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
        vec3 p;
        if (uDrag > 0.01) {                 // slowed down by the air, then drifting and sinking slowly
          float e = (1.0 - exp(-uDrag * a)) / uDrag;
          p = position + (vel - uWind) * e + uWind * a - vec3(0.0, min(uG / uDrag, 0.35) * (a - e), 0.0);
        } else p = position + vel * a - vec3(0.0, 0.5 * uG * a * a, 0.0);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float size = info.z + info.w * (uDrag > 0.01 ? sqrt(a) : a), d = -mvPosition.z;
        gl_PointSize = min(size * uPx / max(d, 0.1), 900.0);
        vC = vec4(tone.rgb, tone.a * (1.0 - life) * (1.0 - life * 0.5) * smoothstep(0.0, 0.06, a) * smoothstep(0.6, 2.6, d));
        vR = fract(info.x * 91.7) * 6.283; vL = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec4 vC; varying float vR; varying vec3 vL; uniform vec3 uSun, uAmb; uniform float uDrag;
      float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        #include <logdepthbuf_fragment>
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
        vec2 w = mat2(cos(vR), sin(vR), -sin(vR), cos(vR)) * q;
        float a;
        if (uDrag > 0.01) { float n = n2(w * 2.2 + vR * 7.0) * 0.6 + n2(w * 5.0 + vR * 3.0) * 0.4; a = smoothstep(1.0, 0.1, r + (0.5 - n) * 1.1) * 0.75; }
        else { a = (1.0 - r) * (vC.a > 0.2 ? 1.0 : 1.0 - r); }
        vec3 nrm = vec3(q.x, -q.y, sqrt(1.0 - r)); float wrap = 0.55 + 0.45 * dot(nrm, normalize(vL));
        vec3 c = vC.rgb * (uSun * 0.4 * wrap + uAmb);
        gl_FragColor = vec4(c, vC.a * a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const obj = new THREE.Points(g, mat); obj.frustumCulled = false; obj.renderOrder = 4; obj.layers.set(AFTER);
  let next = 0, from = -1, count = 0;
  return {
    obj, uniforms: u,
    add(x, y, z, vx, vy, vz, size, grow, life, c, dense) {
      const i = next; next = (next + 1) % max; if (from < 0) from = i; count++;
      A.position.setXYZ(i, x, y, z); A.vel.setXYZ(i, vx, vy, vz); A.info.setXYZW(i, u.uT.value, life, size, grow); A.tone.setXYZW(i, c.r, c.g, c.b, dense);
    },
    flush() {
      if (!count) return;
      const all = count >= max || from + count > max;
      for (const k in A) { const w = A[k].itemSize; A[k].addUpdateRange(all ? 0 : from * w, (all ? max : count) * w); A[k].needsUpdate = true; }      // (three.js forgets the ranges once they are uploaded)
      from = -1; count = 0;
    },
    // over into another frame. go: takes a point there
    carry(go) { const a = A.position.array; for (let k = 0; k < a.length; k += 3) { const p = go([a[k], a[k + 1], a[k + 2]]); a[k] = p[0]; a[k + 1] = p[1]; a[k + 2] = p[2]; } A.position.clearUpdateRanges(); A.position.needsUpdate = true; },
    clear() { A.info.array.fill(-1e6); A.info.clearUpdateRanges(); A.info.needsUpdate = true; },
    dispose() { g.dispose(); mat.dispose(); },
  };
}

// Four ribbons that lie on the ground. The oldest piece makes room for the newest; age fades them where the wind blows.
export function createTracks(pieces = 900) {
  const n = pieces * 4, pos = new Float32Array(n * 4 * 3), uv = new Float32Array(n * 4 * 3), idx = [];
  for (let i = 0; i < n; i++) idx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 1, 4 * i + 3, 4 * i + 2);
  const g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), U = new THREE.BufferAttribute(uv, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', P); g.setAttribute('mark', U); g.setIndex(idx);
  const u = { uCol: { value: new THREE.Color() }, uAll: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, side: THREE.DoubleSide,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 mark; varying vec3 vM; varying float vD;
      void main() { vM = mark; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vD = -mvPosition.z; mvPosition.xyz *= 0.997; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vM; varying float vD; uniform vec3 uCol; uniform float uAll;
      void main() {
        #include <logdepthbuf_fragment>
        float e = abs(vM.x), fw = clamp(fwidth(vM.y) * 7.0, 0.0, 1.0);
        float chev = smoothstep(0.35, 0.65, abs(fract(vM.y * 7.0 + e * 0.9) - 0.5) * 2.0);      // the print of the chevrons
        float d = (mix(0.32 + 0.4 * chev, 0.52, fw) * smoothstep(1.0, 0.8, e) - 0.25 * smoothstep(0.8, 0.9, e) * smoothstep(1.0, 0.92, e)) * vM.z * uAll * smoothstep(260.0, 90.0, vD);
        gl_FragColor = vec4(mix(vec3(1.0), uCol, d), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 1;
  const last = [null, null, null, null]; let next = 0, dirty = false;
  const put = (k, a, L, R, z) => { P.setXYZ(k, ...L); P.setXYZ(k + 1, ...R); U.setXYZ(k, -1, a, z); U.setXYZ(k + 1, 1, a, z); };
  return {
    mesh, uniforms: u,
    // wheel i touches at (x, z), rolling along (dx, dz); depth 0..1; H: height of the visible ground
    mark(i, x, z, dx, dz, depth, H) {
      const l = last[i];
      if (l && Math.hypot(x - l.x, z - l.z) < 0.35) return;
      const w = 0.15, at = (s) => { const px = x - dz * w * s, pz = z + dx * w * s; return [px, H(px, pz) + 0.025, pz]; }, L = at(-1), R = at(1);
      const now = { x, z, L, R, a: l ? l.a + Math.hypot(x - l.x, z - l.z) : 0, depth };
      if (l && Math.hypot(x - l.x, z - l.z) < 4) {
        const k = 4 * next; next = (next + 1) % n; put(k, l.a, l.L, l.R, l.depth); put(k + 2, now.a, L, R, depth); dirty = true;
        P.addUpdateRange(3 * k, 12); U.addUpdateRange(3 * k, 12);
      }
      last[i] = now;
    },
    lift(i) { last[i] = null; },
    flush() { if (dirty) { P.needsUpdate = U.needsUpdate = true; dirty = false; } },
    carry(go) {
      for (let k = 0; k < pos.length; k += 3) { if (!pos[k] && !pos[k + 2]) continue; const p = go([pos[k], pos[k + 1], pos[k + 2]]); pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2]; }
      for (const l of last) if (l) { l.L = go(l.L); l.R = go(l.R); const p = go([l.x, l.L[1], l.z]); l.x = p[0]; l.z = p[2]; }
      P.clearUpdateRanges(); P.needsUpdate = true;
    },
    clear() { pos.fill(0); last.fill(null); P.clearUpdateRanges(); U.clearUpdateRanges(); P.needsUpdate = U.needsUpdate = true; },
    dispose() { g.dispose(); mat.dispose(); },
  };
}
