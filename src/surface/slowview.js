// The picture of a runner in a town where light is slow (slowlight.js): the town as it looks to somebody at rest in the same
// place, in one to six pictures, bent and recoloured for every pixel.
import * as THREE from 'three';
import { createGlow, VERT } from '../common/glow.js';
import { FINISH_GLSL } from './post.js';
import { HIGH } from '../common/gfx.js';
import { COLOUR_GLSL, dopplerAt, views } from './slowlight.js';

const MOST = 6, V = new THREE.Vector3();

// hdr: tone curve and bloom as in post.js; else the plain picture of low quality
export function createSlowView(renderer, { hdr }) {
  const type = THREE.HalfFloatType, rts = [], cams = Array.from({ length: MOST }, () => { const c = new THREE.PerspectiveCamera(); c.matrixAutoUpdate = false; return c; });
  const lit = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false }), glow = hdr ? createGlow(renderer, { from: 1, to: 2.6 }) : null, size = new THREE.Vector2(), each = (f) => Array.from({ length: MOST }, f);
  const u = { uN: { value: 0 }, uR: { value: each(() => new THREE.Vector4()) }, uU: { value: each(() => new THREE.Vector4()) }, uF: { value: each(() => new THREE.Vector3()) }, uB: { value: new THREE.Vector3() }, uTurn: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2() }, uFine: { value: 1 } };
  for (let k = 0; k < MOST; k++) u[`t${k}`] = { value: null };
  const plain = { depthTest: false, depthWrite: false };
  const bend = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, ...plain, toneMapped: false, fragmentShader: /* glsl */`
    uniform sampler2D ${each((_, k) => `t${k}`).join(', ')}; uniform int uN; uniform vec4 uR[${MOST}], uU[${MOST}]; uniform vec3 uF[${MOST}], uB; uniform mat3 uTurn; uniform vec2 uTan; uniform float uFine; varying vec2 vUv;
    ${COLOUR_GLSL}
    void main() {
      vec3 n = normalize(uTurn * vec3((vUv * 2.0 - 1.0) * uTan, -1.0));
      float b2 = dot(uB, uB), g = 1.0 / sqrt(1.0 - b2), a = dot(n, uB), D = 1.0 / (g * (1.0 - a));
      vec3 d = b2 < 1e-9 ? n : (n + ((g - 1.0) / b2 * a - g) * uB) * D;
      // the picture in which it lies furthest from the edge
      int at = 0; float best = 1e9; vec2 q = vec2(0.0);
      for (int k = 0; k < ${MOST}; k++) { if (k >= uN) break; float z = dot(d, uF[k]); if (z < 1e-3) continue; vec2 p = vec2(dot(d, uR[k].xyz) * uR[k].w, dot(d, uU[k].xyz) * uU[k].w) / z; float m = max(abs(p.x), abs(p.y)); if (m < best) { best = m; at = k; q = p; } }
      q = q * 0.5 + 0.5; float lod = max(0.0, log2(D * uFine)); vec3 c;
      ${each((_, k) => `${k ? 'else ' : ''}${k < MOST - 1 ? `if (at == ${k}) ` : ''}c = textureLod(t${k}, q, lod).rgb;`).join('\n      ')}
      gl_FragColor = vec4(max(shifted(max(c, 0.0), D), 0.0), 1.0);
    }` });
  const show = new THREE.ShaderMaterial({ uniforms: { t: { value: lit.texture }, tGlow: { value: null }, uBloom: { value: hdr ? 0.22 : 0 }, uTime: { value: 0 } }, vertexShader: VERT, ...plain, fragmentShader: /* glsl */`
    uniform sampler2D t, tGlow; uniform float uBloom, uTime; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(t, vUv).rgb; if (uBloom > 0.0) c += texture2D(tGlow, vUv).rgb * uBloom;
      c *= 1.0 - 0.3 * dot(vUv - 0.5, vUv - 0.5) * 2.0; gl_FragColor = vec4(c, 1.0);
      ${hdr ? FINISH_GLSL : '#include <tonemapping_fragment>\n#include <colorspace_fragment>'}
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 170.0;
    }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bend), scene = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; scene.add(quad);
  let many = false;
  return {
    get pictures() { return u.uN.value; },
    // b: velocity / c. draw(camera, target, scale): the town at rest through that camera, as light, into target; scale: of the
    // screen's resolution, for several pictures share the work of one
    render(camera, b, time, draw, share = 1) {
      const e = camera.matrixWorld.elements, tx = 1 / camera.projectionMatrix.elements[0], ty = 1 / camera.projectionMatrix.elements[5], col = (i) => [e[i], e[i + 1], e[i + 2]];
      const list = views({ right: col(0), up: col(4), back: col(8), tx, ty }, b), prev = renderer.getRenderTarget(), n = u.uN.value = list.length; renderer.getDrawingBufferSize(size);
      // (back to one large picture only when it is well enough: every change makes all the targets anew)
      many = n > 1; const scale = share * (many ? (HIGH ? 0.8 : 0.62) : 1), w = Math.round(size.x * scale), h = Math.round(size.y * scale);
      list.forEach((o, k) => {
        const rt = rts[k] ??= new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: !hdr, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), cam = cams[k]; if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
        cam.near = camera.near; cam.far = camera.far; cam.layers.mask = camera.layers.mask; cam.fov = 2 * Math.atan(o.ty) * 180 / Math.PI; cam.aspect = o.tx / o.ty; cam.updateProjectionMatrix();
        cam.matrix.set(o.r[0], o.u[0], -o.f[0], e[12], o.r[1], o.u[1], -o.f[1], e[13], o.r[2], o.u[2], -o.f[2], e[14], 0, 0, 0, 1); cam.matrix.decompose(cam.position, cam.quaternion, cam.scale); cam.updateMatrixWorld(true);
        draw(cam, rt, scale); u[`t${k}`].value = rt.texture; u.uR.value[k].set(...o.r, 1 / o.tx); u.uU.value[k].set(...o.u, 1 / o.ty); u.uF.value[k].set(...o.f);
      });
      for (let k = n; k < MOST; k++) u[`t${k}`].value = rts[0].texture;
      // how many texels of the pictures go to a pixel where nothing is squeezed
      u.uFine.value = Math.max(0.05, ty / size.y * h / list[0].ty); u.uB.value.set(...b); u.uTurn.value.setFromMatrix4(camera.matrixWorld); u.uTan.value.set(tx, ty);
      if (lit.width !== size.x || lit.height !== size.y) lit.setSize(size.x, size.y);
      quad.material = bend; renderer.setRenderTarget(lit); renderer.render(scene, flat);
      if (glow) { glow.render(lit.texture, size.x, size.y, 30); show.uniforms.tGlow.value = glow.wide; }
      show.uniforms.uTime.value = time % 100; quad.material = show; renderer.setRenderTarget(prev);
      const tm = renderer.toneMapping, ex = renderer.toneMappingExposure; if (hdr) { renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = ex * 1.75; }
      renderer.render(scene, flat); renderer.toneMapping = tm; renderer.toneMappingExposure = ex;
      camera.getWorldDirection(V); return dopplerAt(V.toArray(), b);
    },
    free() { for (const t of rts) t.dispose(); rts.length = 0; u.uN.value = 0; glow?.free(); lit.setSize(1, 1); },
    dispose() { this.free(); glow?.dispose(); lit.dispose(); bend.dispose(); show.dispose(); quad.geometry.dispose(); },
  };
}
