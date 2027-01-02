// Many of one people in two draw calls. Their walking, standing and talking is worked out once by the same Body that moves
// the single creatures (creature-motion.js), and kept as a small picture of bone positions that the graphics card reads;
// so nobody here costs more than a place, a direction and a moment in the step. The skin is that of creature-skin.js.
import * as THREE from 'three';
import { rng } from './noise.js';
import { genome, createSpecies } from './creature-plans.js';
import { Body, walkSpeed, strideLength } from './creature-motion.js';
import { skinMaterial } from './creature-skin.js';
import { sculptLater } from './creatures.js';
import { nearOnly } from './sun-shadow.js';

const FADE = 8;
// the movements of a species under gravity g: { data, width, height, clips: { walk, stand, talk: { row, n, seconds } }, stride: m per cycle, speed }
export function bakeFolk(sp, g) {
  const nB = sp.rig.bones.length, L = Math.max(0.2, sp.rig.hipH), speed = 0.85 * walkSpeed(g, L), stride = strideLength(speed, g, L), parts = [], clips = {}; let row = 0;
  const want = (o) => ({ speed: 0, yaw: 0, head: 'level', look: null, chew: false, hurry: false, low: 0, strike: 0, gape: 0, greet: 0, speak: false, ...o });
  function record(name, n, seconds, o) {
    const body = new Body(sp, { H: () => 0, g, R: rng(71), size: 1 }), w = want(o), sub = Math.max(1, Math.ceil(seconds / n * 50)), dt = seconds / n / sub, all = []; body.put(0, 0, 0);
    for (let t = 0; t < 6; t += 1 / 50) body.update(1 / 50, w); if (o.speed) for (let k = 0, p = body.phase; k < 4000; k++) { body.update(dt, w); if (body.phase < p) break; p = body.phase; }
    for (let i = 0; i < n + FADE; i++) { all.push(body.matrices.slice()); for (let k = 0; k < sub; k++) body.update(dt, w); }
    for (let i = 0; i < FADE; i++) { const a = all[i], b = all[n + i], k = i / FADE; for (let m = 0; m < a.length; m++) a[m] = b[m] + (a[m] - b[m]) * k; }      // (the end runs into the beginning)
    all.length = n; all.push(all[0]); clips[name] = { row, n, seconds }; row += n + 1; parts.push(...all);
  }
  record('walk', 36, stride / speed, { speed }); record('stand', 40, 5, {}); record('talk', 40, 3.2, { greet: 1, speak: true });
  const width = 3 * nB, data = new Float32Array(4 * width * row); parts.forEach((M, r) => { for (let b = 0; b < nB; b++) for (let k = 0; k < 3; k++) { const o = 4 * (width * r + 3 * b + k), m = 16 * b; data[o] = M[m + k]; data[o + 1] = M[m + 4 + k]; data[o + 2] = M[m + 8 + k]; data[o + 3] = M[m + 12 + k]; } });
  return { data, width, height: row, clips, stride, speed };
}

const BONES = /* glsl */`
  attribute vec4 skinIndex, skinWeight; attribute vec4 iTint; uniform highp sampler2D tPose; uniform vec2 uPose;
  mat4 folkBone(float b) { float x = b * 3.0 + 0.5, y = (iTint.w + 0.5) / uPose.y; vec4 a = texture2D(tPose, vec2(x / uPose.x, y)), c = texture2D(tPose, vec2((x + 1.0) / uPose.x, y)), d = texture2D(tPose, vec2((x + 2.0) / uPose.x, y)); return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); }
  mat4 folkPose() { mat4 m = folkBone(skinIndex.x) * skinWeight.x; if (skinWeight.y > 0.0) m += folkBone(skinIndex.y) * skinWeight.y; if (skinWeight.z > 0.0) m += folkBone(skinIndex.z) * skinWeight.z; if (skinWeight.w > 0.0) m += folkBone(skinIndex.w) * skinWeight.w; return m / max(1e-4, m[3][3]); }`;
const swap = (text, a, b) => { if (!text.includes(a)) throw new Error(`folk-crowd: the shader has changed, no ${a}`); return text.replace(a, b); };

// body and clothes as one
function joined(a, b) {
  const g = new THREE.BufferGeometry(), n = a.position.length / 3; if (!b) b = { index: new Uint32Array(0) };
  for (const k of Object.keys(a)) { const A = a[k], C = b[k] ?? new A.constructor(0), out = new A.constructor(A.length + C.length); out.set(A); out.set(k === 'index' ? C.map((v) => v + n) : C, A.length); if (k === 'index') g.setIndex(new THREE.BufferAttribute(out, 1)); else g.setAttribute(k, new THREE.BufferAttribute(out, k === 'aSkin' || k === 'skinIndex' || k === 'skinWeight' ? 4 : 3)); }
  return g;
}

// kin: the spec whose people they are; people: which (peoples.js). list, filled anew for every picture: { x, y, z, yaw, size, clip, u: 0..1, tint: [r, g, b] }
export function createFolkCrowd({ kin, people, max, low = false, shadows = false, atmoU, cloudU, night = { value: 0 }, nearM = 17 }) {
  const G = genome(kin, 20, people), sp = createSpecies(G, { low, seed: kin.seed * 11 + 20 }), b = bakeFolk(sp, Math.max(1.5, kin.g)), half = Uint16Array.from(b.data, THREE.DataUtils.toHalfFloat), group = new THREE.Group(), list = []; let gone = false;
  const pose = new THREE.DataTexture(half, b.width, b.height, THREE.RGBAFormat, THREE.HalfFloatType); pose.minFilter = pose.magFilter = THREE.LinearFilter; pose.needsUpdate = true;
  const u = { tPose: { value: pose }, uPose: { value: new THREE.Vector2(b.width, b.height) }, uFolkNight: night }, mat = skinMaterial(sp, { atmoU, cloudU, low }), was = mat.onBeforeCompile, key = mat.customProgramCacheKey(), dressed = sp.wears;
  mat.customProgramCacheKey = () => `${key}-crowd-${dressed}`;
  mat.onBeforeCompile = (sh, r) => {
    was.call(mat, sh, r); Object.assign(sh.uniforms, u); let v = swap(sh.vertexShader, '#include <common>', `#include <common>\n${BONES}\nvarying vec3 vTint;`);
    v = swap(v, '#include <beginnormal_vertex>', 'mat4 folkM = folkPose(); vec3 objectNormal = mat3(folkM) * normal; vTint = iTint.rgb;'); v = swap(v, '#include <begin_vertex>', 'vec3 transformed = (folkM * vec4(position, 1.0)).xyz;');
    v = swap(v, 'vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;', 'vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;'); sh.vertexShader = swap(v, 'vTurn = normalMatrix;', 'vTurn = normalMatrix * mat3(instanceMatrix) * mat3(folkM);');
    let f = swap(sh.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vTint; uniform float uFolkNight;');
    // whoever wears something wears it in a colour of their own; the others are a little different in colour themselves
    f = swap(f, '#include <color_fragment>', `#include <color_fragment>\n${dressed ? 'if (vSkin.y > 4.5) diffuseColor.rgb = vTint;' : 'if (vSkin.y < 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vTint * (0.25 + 1.4 * dot(diffuseColor.rgb, vec3(0.34))), 0.72);'}`);
    sh.fragmentShader = swap(f, '#include <opaque_fragment>', 'outgoingLight += uFolkNight * diffuseColor.rgb * ao * vec3(1.0, 0.78, 0.52);\n#include <opaque_fragment>');
  };
  const depth = new THREE.MeshDepthMaterial(); depth.customProgramCacheKey = () => 'folk-depth'; depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = swap(swap(sh.vertexShader, '#include <common>', `#include <common>\n${BONES}`), '#include <begin_vertex>', 'vec3 transformed = (folkPose() * vec4(position, 1.0)).xyz;'); };
  // as one sees them from a few metres, across the street, and for the rest (which throws no shadow)
  const levels = (low ? [4.6] : [1.7, 3.8, 8.5]).map((crowd, i, all) => {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); const n = i < all.length - 1 ? Math.min(12 + 48 * i, max) : max, mesh = new THREE.InstancedMesh(geo, mat, n), tint = new THREE.InstancedBufferAttribute(new Float32Array(4 * n), 4);
    tint.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = shadows && (i < 2 || all.length < 3); mesh.receiveShadow = shadows; mesh.customDepthMaterial = depth; nearOnly(mesh); group.add(mesh);
    const M = { mesh, tint, max: n, n: 0, ready: false }; return [M, crowd];
  });
  for (const [M, crowd] of [...levels].reverse()) sculptLater(G, { low, seed: kin.seed * 11 + 20, crowd }, () => !gone, (d) => { const g = joined(d.crowd, d.clothCrowd); g.setAttribute('iTint', M.tint); M.mesh.geometry.dispose(); M.mesh.geometry = g; M.ready = true; });
  const meshes = levels.map(([M]) => M), m4 = new THREE.Matrix4();
  return {
    people, group, list, clips: b.clips, stride: b.stride, speed: b.speed, height: sp.height, radius: sp.radius, get ready() { return meshes.at(-1).ready; },
    draw(eye) {
      for (const M of meshes) M.n = 0; const [near, mid] = meshes, far = meshes.at(-1);
      if (far.ready) for (const o of list) {
        const d = Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z), M = near.ready && near.n < near.max && d < nearM ? near : mid?.ready && mid.n < mid.max && d < 42 ? mid : far; if (M.n >= M.max) continue; const i = M.n++, c = b.clips[o.clip], k = o.size, s = Math.sin(o.yaw) * k, q = Math.cos(o.yaw) * k;
        m4.set(q, 0, s, o.x, 0, k, 0, o.y, -s, 0, q, o.z, 0, 0, 0, 1); M.mesh.setMatrixAt(i, m4); const a = M.tint.array; a[4 * i] = o.tint[0]; a[4 * i + 1] = o.tint[1]; a[4 * i + 2] = o.tint[2]; a[4 * i + 3] = c.row + (o.u - Math.floor(o.u)) * c.n;
      }
      for (const M of meshes) { M.mesh.count = M.n; M.mesh.visible = M.n > 0; if (M.n) { M.mesh.instanceMatrix.needsUpdate = true; M.tint.needsUpdate = true; } }
    },
    get drawn() { return meshes.reduce((a, M) => a + M.n, 0); },
    dispose() { gone = true; for (const M of meshes) { M.mesh.geometry.dispose(); M.mesh.dispose(); } mat.dispose(); depth.dispose(); pose.dispose(); sp.dispose(); },
  };
}
