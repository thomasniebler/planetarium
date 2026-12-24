// Crowds: all people or animals of one kind in two draw calls (near and far). Each has a place, a movement and colours;
// the bones come out of a small picture with the finished movements (bake() in bodies.js).
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial } from '../surface/noise.js';
import { nearOnly } from '../surface/sun-shadow.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { build, bake, planOf } from './bodies.js';
import { ANIMALS } from './species.js';

let worker = null, jobs = new Map(), jobId = 0;
function buildLater(name, far, done) {
  const here = () => done(build(name, far));
  if (typeof Worker === 'undefined' || worker === false) { here(); return; }
  if (!worker) {
    try { worker = new Worker(new URL('./body-worker.js', import.meta.url), { type: 'module' }); } catch { worker = false; here(); return; }
    worker.onmessage = ({ data: { id, d } }) => { const j = jobs.get(id); jobs.delete(id); j?.done(d); };
    worker.onerror = () => { worker = false; const left = [...jobs.values()]; jobs = new Map(); left.forEach((j) => j.here()); };
  }
  jobs.set(++jobId, { done, here }); worker.postMessage({ id: jobId, name, far });
}

const SKINNING = /* glsl */`
  attribute vec4 aMat, aBone, iMove; attribute vec3 iTop, iLow, iSkin, iHair; uniform highp sampler2D tPose; uniform vec2 uPose;
  mat4 boneAt(float b, float row) { float x = b * 3.0 + 0.5, y = (row + 0.5) / uPose.y; vec4 a = texture2D(tPose, vec2(x / uPose.x, y)), c = texture2D(tPose, vec2((x + 1.0) / uPose.x, y)), d = texture2D(tPose, vec2((x + 2.0) / uPose.x, y)); return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); }
  mat4 poseAt(float row) { return boneAt(aBone.x, row) * aBone.z + boneAt(aBone.y, row) * (1.0 - aBone.z); }
  mat4 poseNow() { mat4 m = poseAt(iMove.x); if (iMove.z > 0.001) m = m * (1.0 - iMove.z) + poseAt(iMove.y) * iMove.z; return m; }`;

function material(name, plan, pose, low, cloudU) {
  const people = !ANIMALS[name], a = ANIMALS[name], mat = new THREE.MeshLambertMaterial({ color: 0xffffff }), m = (c) => new THREE.Color(...(c ?? [0, 0, 0]));
  const h = a?.h ?? 1, u = { tPose: { value: pose }, uPose: { value: new THREE.Vector2(pose.image.width, pose.image.height) }, uH: { value: h }, uMark: { value: m(a?.coat.mark) }, uEye: { value: new THREE.Vector4(...(plan.eyes?.[0] ?? [0, 0, 0]), plan.eyes?.[1] ?? 1) }, uPattern: { value: a?.pattern ?? 0 }, uNight: { value: 0 }, ...(!low && cloudU) };
  patchMaterial(mat, `crowd-${people ? 'people' : 'animal'}${low ? '-low' : ''}`, {
    uniforms: u,
    vertexPars: `${SKINNING} varying vec4 vMat; varying vec3 vR, vRn, vWP, vTop, vLow, vSkinC, vHairC; varying float vAo, vSeed;`,
    vertexNormal: 'mat4 bones = poseNow(); vRn = objectNormal; objectNormal = mat3(bones) * objectNormal;',
    vertexBegin: `vR = position; vMat = aMat; vAo = aBone.w; vTop = iTop; vLow = iLow; vSkinC = iSkin; vHairC = iHair; vSeed = fract(iSkin.x * 37.0 + iTop.y * 91.0 + iHair.z * 53.0);
      transformed = (bones * vec4(position, 1.0)).xyz; ${people ? 'if (aMat.x < -0.5 && iMove.w < 0.5) transformed = vec3(0.0);' : ''}`,
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')}${low ? '' : CLOUD_GLSL} varying vec4 vMat; varying vec3 vR, vRn, vWP, vTop, vLow, vSkinC, vHairC; varying float vAo, vSeed; uniform float uH, uNight; uniform vec3 uMark; uniform vec4 uEye; uniform int uPattern;`,
    fragColor: people ? PEOPLE_FRAG : ANIMAL_FRAG, fragEmissive: 'totalEmissiveRadiance += uNight * vAo * vec3(1.0, 0.72, 0.42) * diffuseColor.rgb;',
    ...(!low && { sunVis: 'cloudSun(vWP)' }),
  });
  mat.onBeforeCompile = ((was) => (sh) => { was(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.35 + 0.65 * vAo * vAo; reflectedLight.directDiffuse *= mix(0.7, 1.0, vAo);'); })(mat.onBeforeCompile);
  const depth = new THREE.MeshDepthMaterial();
  depth.customProgramCacheKey = () => 'crowd-depth'; depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tPose: u.tPose, uPose: u.uPose }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SKINNING}`).replace('#include <begin_vertex>', `vec3 transformed = (poseNow() * vec4(position, 1.0)).xyz; ${'if (aMat.x < -0.5 && iMove.w < 0.5) transformed = vec3(0.0);'}`); };
  mat.userData.u = u; return { mat, depth };
}

const PEOPLE_FRAG = /* glsl */`
  float shoe = max(0.0, 1.0 - vMat.x - vMat.y - vMat.z - vMat.w), fw = length(fwidth(vR)); vec3 c; float near = 1.0 - smoothstep(0.001, 0.006, fw);
  if (vMat.x < -0.4) c = vec3(0.62, 0.6, 0.38) * (vR.y > 0.0 ? 1.0 : 0.9);
  else {
    // the seams run where a tailor would put them, not where one bone hands over to the next
    vec4 M = vMat; float arm = step(0.2, abs(vR.x)), cloth = M.z + M.w;
    if (arm < 0.5 && vR.y > 0.7 && vR.y < 1.2) { float hem = step(0.9 + 0.012 * sin(vR.x * 14.0 + vSeed * 6.0) + 0.05 * step(0.6, vSeed), vR.y); M.z = cloth * hem; M.w = cloth * (1.0 - hem); }
    if (arm < 0.5 && vR.y > 1.36 && vR.y < 1.56 && M.y < 0.4) { float col = step(1.484 - 0.28 * max(0.0, vR.z) + 0.06 * abs(vR.x), vR.y), all = M.x + M.z; M.x = all * col; M.z = all * (1.0 - col); }
    if (arm > 0.5 && vR.y < 1.0) { float cuff = step(0.93, vR.y), all = M.x + M.z; M.x = all * (1.0 - cuff); M.z = all * cuff; }
    float best = max(max(max(M.x, M.y), max(M.z, M.w)), shoe);
    if (best == M.x) {
      c = vSkinC; vec3 f = vec3(abs(vR.x), vR.y - 1.55, vR.z);
      if (f.y > 0.0 && f.z > 0.02) {
        c = mix(c, c * vec3(1.12, 0.72, 0.66), 0.55 * smoothstep(0.012, 0.0, abs(f.y - 0.0285)) * smoothstep(0.026, 0.018, f.x) * step(0.075, f.z));      // lips
        c *= 1.0 - 0.45 * smoothstep(0.0022, 0.0008, abs(f.y - 0.0287)) * smoothstep(0.024, 0.018, f.x) * step(0.075, f.z);
        c = mix(c, c * vec3(1.12, 0.84, 0.78), 0.35 * smoothstep(0.022, 0.0, length(f.xy - vec2(0.045, 0.062))));
        vec2 e = f.xy - vec2(0.0315, 0.0935); float lid = length(e * vec2(1.0, 2.1 + 14.0 * max(0.0, -e.y))) - 0.0142; float inEye = smoothstep(0.0012, -0.0006, lid);
        vec3 ball = mix(vec3(0.4, 0.37, 0.35), mix(vec3(0.09, 0.055, 0.03), vec3(0.1, 0.16, 0.2), step(0.55, vSeed)), smoothstep(0.0072, 0.0062, length(e - vec2(0.0, 0.0005)))); ball = mix(ball, vec3(0.004), smoothstep(0.0034, 0.0026, length(e - vec2(0.0, 0.0005)))); ball += 0.5 * smoothstep(0.0016, 0.0008, length(vec2(vR.x < 0.0 ? -e.x : e.x, e.y) - vec2(0.002, 0.003)));
        c = mix(c, c * 0.3, 0.8 * smoothstep(0.0022, 0.0, abs(lid)) * step(-0.002, e.y)); c = mix(c, ball, inEye);
        float brow = abs(f.y - 0.1135 + 6.0 * (f.x - 0.032) * (f.x - 0.032)); c = mix(c, vHairC * 0.8, 0.75 * smoothstep(0.0042, 0.0022, brow) * smoothstep(0.012, 0.016, f.x) * smoothstep(0.054, 0.046, f.x));
      }
    } else if (best == M.y) c = vHairC * (0.65 + 0.7 * svn(vec2(atan(vR.x, vR.z + 0.03) * 30.0, vR.y * 9.0)));
    else if (best == M.z) {
      c = vTop; float style = fract(vSeed * 7.0), front = step(0.0, vR.z);
      if (style < 0.22) c *= mix(1.0, step(0.5, fract(vR.y * 16.0)) * 0.75 + 0.35, near);                                                                       // stripes
      else if (style < 0.4) { vec2 q = fract(vR.xy * 12.0); c *= 1.0 - 0.35 * near * (step(q.x, 0.25) + step(q.y, 0.25)); }                                             // checked
      else if (style < 0.75) { float zip = smoothstep(0.006, 0.003, abs(vR.x)) * front * step(1.0, vR.y) * step(vR.y, 1.46); c = mix(c, c * 0.35, zip); if (style < 0.55 && abs(vR.x) < 0.045 * smoothstep(1.1, 1.46, vR.y) && front > 0.5 && abs(vR.x) < 0.2) c = vec3(0.6, 0.58, 0.55); }        // open jacket
      c *= 0.86 + 0.28 * svn(vR.xy * vec2(9.0, 14.0) + vR.z * 7.0);
    } else if (best == M.w) { c = vLow * (0.84 + 0.3 * svn(vR.xy * vec2(14.0, 8.0) + vR.z * 9.0)); c *= 1.0 - 0.25 * near * smoothstep(0.004, 0.002, abs(abs(vR.z + 0.005)) ); }
    else c = vR.y < 0.022 ? vec3(0.32) * (0.5 + vSeed) : mix(vec3(0.03), vTop * 0.5 + 0.05, step(0.7, fract(vSeed * 13.0)));
  }
  diffuseColor.rgb = c;`;
const ANIMAL_FRAG = /* glsl */`
  vec3 c = vMat.rgb * vTop, p = vR / uH; float k = max(0.0, vMat.a), fw = length(fwidth(p)), seed = vSeed * 60.0;
  if (uPattern == 1) {        // zebra: upright bars on the body, across the legs, round the rump
    float wob = svn(p.yz * 4.0 + seed) - 0.5, up = smoothstep(0.62, 0.42, p.y), rump = smoothstep(-0.22, -0.5, p.z) * smoothstep(0.35, 0.6, p.y);
    float s = mix(mix((p.z + 0.12 * (p.y - 0.8)) * 11.0, p.y * 17.0, up), (p.y * 1.1 + p.z * 0.8) * 8.5, rump) + wob * 1.1; if (p.z > 0.42 && p.y > 0.75) s = (p.z * 0.75 - p.y * 0.62) * 13.0 + wob * 0.9;
    float w = max(0.12, fw * 14.0), b = abs(fract(s) - 0.5) * 2.0; c = mix(c, uMark, k * mix(smoothstep(0.5 - w, 0.5 + w, b), 0.5, smoothstep(0.03, 0.08, fw)) * smoothstep(0.06, 0.16, p.y));
  } else if (uPattern == 2) {  // giraffe: a net of pale lines
    vec2 q = vec2(atan(vRn.x, vRn.y + 0.4) * 0.7 + p.x * 2.0, p.z * 1.4 + p.y * 0.2) * 5.2; if (p.z > 0.32) q = vec2(p.y * 6.6, vRn.x * 1.4 + p.z * 5.0 + sign(vR.x) * 3.0); if (p.y < 0.62) q = vec2(p.y * 8.5, vRn.z * 1.1 + sign(vR.x) * 5.0 + p.z * 3.0);
    q += 0.35 * vec2(svn(q * 2.3), svn(q * 2.3 + 9.0)) + seed; vec2 d = svor(q); float line = d.y - d.x; c = mix(c, uMark * (0.8 + 0.7 * svn(q * 3.0)), k * smoothstep(0.1, 0.17, line) * smoothstep(0.2, 0.4, p.y));
  } else if (uPattern == 3) {  // cattle: large blotches; heads stay pale
    float n = svn(p.zy * 2.6 + sign(vR.x) * 5.0 + seed) * 0.65 + svn(p.zy * 6.5 + seed) * 0.35; float head = smoothstep(0.78, 0.9, p.z); c = mix(c, uMark, k * max(smoothstep(0.55, 0.585, n), head));
  } else if (uPattern == 4) c = mix(c, uMark, 0.6 * k * smoothstep(0.55, 0.7, abs(fract(p.z * 9.0 + svn(p.yz * 5.0)) - 0.5) * 2.0) * smoothstep(0.05, 0.25, p.z) * smoothstep(0.6, 0.75, p.y));
  else if (uPattern == 5) { float n = svn(p.zy * 24.0 + p.x * 17.0) * 0.6 + svn(p.xz * 40.0 + p.y * 31.0) * 0.4; c = mix(c * (0.62 + 0.6 * n), uMark, 0.25 * k); }
  else if (uPattern == 6) { vec2 d = svor(p.zy * 26.0 + p.x * 11.0); float fold = smoothstep(0.0, 0.16, d.y - d.x); c *= mix(1.0, 0.7 + 0.32 * fold, 1.0 - smoothstep(0.01, 0.04, fw)); c = mix(c, uMark, 0.5 * svn(p.zy * 3.0 + seed)); }
  if (vMat.a >= -0.5) { c *= 0.8 + 0.4 * mix(0.5, svn(vec2(p.z * 60.0, p.y * 22.0) + p.x * 40.0), 1.0 - smoothstep(0.006, 0.02, fw)); c *= 0.92 + 0.16 * svn(p.zy * 5.0 + seed); }
  float e = length(vec3(abs(vR.x), vR.yz) - uEye.xyz) / uEye.w; if (e < 1.9) { c = mix(vec3(0.008, 0.006, 0.005), c * 0.45, smoothstep(0.95, 1.15, e)); c = mix(c, vec3(0.7), smoothstep(0.3, 0.15, length(vec3(abs(vR.x), vR.yz) - uEye.xyz - vec3(0.6, 0.55, 0.25) * uEye.w) / uEye.w)); }
  diffuseColor.rgb = c;`;

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(0, 0, 0, 'YXZ'), p4 = new THREE.Vector3(), s4 = new THREE.Vector3();
const WHITE = [1, 1, 1];

// list: who is in it; each one { x, y, z, yaw, pitch, roll, size, clip, u (0..1 in the clip), was, fade, glass, top, low, skin, hair, hide }
export function createCrowd({ name, max, low = false, cloudU = {}, shadows = false, nearM = 26 }) {
  const b = bake(name), half = Uint16Array.from(b.data, THREE.DataUtils.toHalfFloat), pose = new THREE.DataTexture(half, b.width, b.height, THREE.RGBAFormat, THREE.HalfFloatType); pose.minFilter = pose.magFilter = THREE.LinearFilter; pose.needsUpdate = true;
  const plan = ANIMALS[name] ? planOf(name) : {}, { mat, depth } = material(name, plan, pose, low || !Object.keys(cloudU).length, cloudU), group = new THREE.Group(), meshes = [], list = []; let gone = false;
  for (const far of low ? [true] : [false, true]) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    const mesh = new THREE.InstancedMesh(geo, mat, max), I = {}; for (const [k, n] of [['iMove', 4], ['iTop', 3], ['iLow', 3], ['iSkin', 3], ['iHair', 3]]) { I[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); I[k].setUsage(THREE.DynamicDrawUsage); }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; mesh.customDepthMaterial = depth; mesh.castShadow = shadows; mesh.receiveShadow = shadows; mesh.visible = false; nearOnly(mesh); group.add(mesh);
    const M = { mesh, I, far, ready: false, n: 0 }; meshes.push(M);
    buildLater(name, far, (d) => { if (gone) return; for (const [k, v] of Object.entries(d)) if (k === 'index') geo.setIndex(new THREE.BufferAttribute(v, 1)); else geo.setAttribute(k, new THREE.BufferAttribute(v, k === 'aMat' || k === 'aBone' ? 4 : 3)); for (const [k, v] of Object.entries(I)) geo.setAttribute(k, v); M.ready = true; mesh.visible = true; });
  }
  const clips = b.clips;
  return {
    name, group, list, clips, stride: b.stride, runStride: b.runStride, height: b.height_m, get ready() { return meshes.some((m) => m.ready); },
    seconds: (c) => clips[c].seconds,
    // at night the lamps of the town light them a little
    setDay(d) { mat.userData.u.uNight.value = 0.16 * (1 - d); },
    // another movement, blended over from the one before
    play(o, clip, u = 0) { if (o.clip === clip) return; o.was = o.clip ? clips[o.clip].row + o.u * clips[o.clip].n : null; o.clip = clip; o.u = u; o.fade = o.was === null ? 0 : 1; },
    // eye: where one looks from, in the same coordinates
    draw(eye, reach = 1e9) {
      for (const M of meshes) M.n = 0; const near = meshes[0], far = meshes.at(-1), k = near.ready ? 1 : 0, col = (I, name, i, c) => { const a = I[name].array; a[3 * i] = c[0]; a[3 * i + 1] = c[1]; a[3 * i + 2] = c[2]; };
      for (const o of list) {
        if (o.hide) continue; const d = Math.hypot(o.x - eye.x, o.z - eye.z, o.y - eye.y); if (d > reach) continue; const M = k && (d < nearM || !far.ready) ? near : far; if (M.n >= max) continue;
        const i = M.n++, c = clips[o.clip], v = M.I.iMove.array; m4.compose(p4.set(o.x, o.y, o.z), q4.setFromEuler(e4.set(o.pitch ?? 0, o.yaw, o.roll ?? 0)), s4.setScalar(o.size ?? 1)); M.mesh.setMatrixAt(i, m4);
        v[4 * i] = c.row + (o.u - Math.floor(o.u)) * c.n; v[4 * i + 1] = o.was ?? 0; v[4 * i + 2] = o.fade > 0 ? o.fade * o.fade * (3 - 2 * o.fade) : 0; v[4 * i + 3] = o.glass ? 1 : 0;
        col(M.I, 'iTop', i, o.top ?? WHITE); col(M.I, 'iLow', i, o.low ?? WHITE); col(M.I, 'iSkin', i, o.skin ?? WHITE); col(M.I, 'iHair', i, o.hair ?? WHITE);
      }
      for (const M of meshes) { M.mesh.count = M.n; M.mesh.visible = M.ready && M.n > 0; if (!M.n) continue; M.mesh.instanceMatrix.needsUpdate = true; for (const a of Object.values(M.I)) a.needsUpdate = true; }
    },
    dispose() { gone = true; for (const M of meshes) { M.mesh.geometry.dispose(); M.mesh.dispose(); } mat.dispose(); depth.dispose(); pose.dispose(); },
  };
}
