// Drifters of the gas giants: bells of thin skin, filled with warmer gas, that pulse through the clouds and trail long
// tentacles. Sagan and Salpeter (1976) worked out that such "floaters" could live in Jupiter's air; these are invented.
import * as THREE from 'three';
import { rng } from './noise.js';

function shape(R) {
  const pos = [], nor = [], col = [], part = [], idx = [];   // part: kind (0 bell, 1 thread, 2 organ), 0..1 from crown to rim / root to tip, angle, 0
  const segs = 72, rings = 26, tall = 0.62 + 0.3 * R(), lobes = 12;
  const c0 = [0.62, 0.55, 0.5], c1 = [0.5, 0.24, 0.16];
  const prof = (t) => { const a = t * 1.75; return [Math.sin(a) * (1 - 0.06 * t), tall * Math.cos(a) - 0.0 * t]; };
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= segs; k++) {
    const t = i / rings, a = k / segs * Math.PI * 2, [r, y] = prof(t), [r2, y2] = prof(t + 0.01), wave = 0.05 * t * t * t * Math.cos(a * lobes), rib = 0.012 * t * Math.cos(a * lobes * 2);
    pos.push(Math.cos(a) * (r + rib), y - wave, Math.sin(a) * (r + rib)); const nx = -(y2 - y), ny = r2 - r, l = Math.hypot(nx, ny); nor.push(Math.cos(a) * nx / l, ny / l, Math.sin(a) * nx / l);
    const m = 0.5 + 0.5 * Math.cos(a * lobes), q = Math.pow(m, 6) * Math.min(1, t * 2); col.push(...c0.map((v, j) => v + (c1[j] - v) * q)); part.push(0, t, a, 0);
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < segs; k++) { const q = i * (segs + 1) + k; idx.push(q, q + 1, q + segs + 1, q + 1, q + segs + 2, q + segs + 1); }
  const strand = (x, z, y, L, r0, a, kind, n, seg, ruffle) => {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) for (let k = 0; k <= seg; k++) {
      const t = i / n, b = k / seg * Math.PI * 2, r = r0 * (1 - 0.92 * t), f = ruffle ? 1 + 1.6 * Math.abs(Math.sin(t * 26 + b)) : 1;
      pos.push(x + Math.cos(b) * r * f, y - L * t, z + Math.sin(b) * r * (ruffle ? 0.5 * f : 1)); nor.push(Math.cos(b), 0, Math.sin(b)); col.push(...(ruffle ? [0.58, 0.4, 0.34] : [0.55, 0.42, 0.38])); part.push(kind, t, a, L);
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const q = base + i * (seg + 1) + k; idx.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
  };
  const [rr, ry] = prof(0.97);
  for (let k = 0; k < 36; k++) { const a = (k + 0.4 * R()) / 36 * Math.PI * 2; strand(Math.cos(a) * rr, Math.sin(a) * rr, ry, 2 + 3.4 * R(), 0.013, a, 1, 22, 4, false); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4; strand(Math.cos(a) * 0.16, Math.sin(a) * 0.16, tall * 0.35, 2.1 + 0.6 * R(), 0.085, a, 1, 34, 10, true); }
  for (let k = 0; k < 4; k++) {        // four curled organs that show through the crown
    const a0 = k / 4 * Math.PI * 2, base = pos.length / 3;
    for (let i = 0; i <= 18; i++) for (let j = 0; j <= 8; j++) { const t = i / 18 * 4.6 - 2.3, b = j / 8 * Math.PI * 2, R0 = 0.17 + 0.05 * Math.cos(b), cx = Math.cos(a0) * 0.34, cz = Math.sin(a0) * 0.34; pos.push(cx + Math.cos(a0 + t) * R0, tall * 0.52 + 0.05 * Math.sin(b), cz + Math.sin(a0 + t) * R0); nor.push(Math.cos(a0 + t) * Math.cos(b), Math.sin(b), Math.sin(a0 + t) * Math.cos(b)); col.push(0.6, 0.3, 0.14); part.push(2, 0.3, a0, 0); }
    for (let i = 0; i < 18; i++) for (let j = 0; j < 8; j++) { const q = base + i * 9 + j; idx.push(q, q + 1, q + 9, q + 1, q + 10, q + 9); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -2, 0), 5);
  return g;
}

export function createFloaters(spec, atmoU) {
  const geo = shape(rng(spec.seed * 5 + 3)), uTime = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const u = { uTime, uSunDir: atmoU.uSunDir, uSunG: atmoU.uSunG, uPhase: { value: 0 } };
  mat.customProgramCacheKey = () => 'floater';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aPart; varying vec4 vPart; varying vec3 vN2; uniform float uTime, uPhase;
      vec3 pulse(vec3 p) {        // the rim closes quickly and opens slowly; threads follow it down their length
        float t = aPart.x > 0.5 && aPart.x < 1.5 ? aPart.y : 0.0, w = uTime * 1.5 + uPhase - t * 2.6, b = pow(0.5 + 0.5 * sin(w + 0.6 * sin(w)), 1.6), low = smoothstep(0.55, -0.45, p.y);
        if (aPart.x < 0.5) { p.xz *= 1.0 - 0.27 * b * low * low; p.y += 0.16 * b * (1.0 - low) - 0.1 * b * low; }
        else if (aPart.x < 1.5) { float r = length(p.xz); p.xz *= mix(1.0 - 0.27 * b, 0.55, t * 0.7); vec2 s = vec2(sin(t * 5.0 - uTime * 0.9 + aPart.z * 3.0 + uPhase), cos(t * 4.2 - uTime * 0.75 + aPart.z * 5.0 + uPhase)); p.xz += s * (0.06 + 0.3 * t) * t * aPart.w * 0.35; p.y += 0.12 * b * (1.0 - t); }
        else p.y += 0.12 * b;
        return p;
      }`).replace('#include <begin_vertex>', 'vec3 transformed = pulse(position); vPart = aPart; vN2 = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPart; varying vec3 vN2; uniform vec3 uSunDir, uSunG;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        diffuseColor.a = vPart.x < 0.5 ? mix(0.2, 0.92, pow(rim, 1.7)) + 0.12 * vPart.y : vPart.x < 1.5 ? 0.62 * (1.0 - 0.55 * vPart.y) : 0.72; diffuseColor.a = min(diffuseColor.a, 0.97);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uSunG * (0.05 + 0.13 * max(-dot(normalize(vN2) * (gl_FrontFacing ? 1.0 : -1.0), uSunDir), 0.0));');
  };
  return {
    height: 1.4, radius: 1,
    make(phase) { const m = new THREE.Mesh(geo, mat); m.onBeforeRender = () => { u.uPhase.value = phase; mat.uniformsNeedUpdate = true; }; return m; },
    update(t) { uTime.value = t; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
