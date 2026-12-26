// The people in the towns: twelve dressed bodies (MakeHuman, CC0; tools/earth/people), each in three steps of detail, in
// clothes, skins and hair of many colours. They move as the sculpted ones do (bodies.js, crowd.js), who stand in where these
// cannot be loaded. Who somebody is, is made up; nobody here is a picture of a real person.
import * as THREE from 'three';
import { patchMaterial } from '../surface/noise.js';
import { nearOnly } from '../surface/sun-shadow.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { bake, planFrom, glassAt } from './bodies.js';
import { createCrowd } from './crowd.js';
import { inflate } from './data.js';

const DIR = `${import.meta.env?.BASE_URL ?? '/'}earth/people/`, SIZE = 1024, GLASS = 9;
// what people really wear, in linear light: dark blue, grey, black, white, beige, olive, now and then a colour
const TOPS = [[0.02, 0.03, 0.06], [0.012, 0.012, 0.014], [0.55, 0.54, 0.51], [0.16, 0.165, 0.17], [0.3, 0.25, 0.18], [0.065, 0.075, 0.045], [0.05, 0.09, 0.16], [0.2, 0.025, 0.03], [0.32, 0.39, 0.46], [0.045, 0.045, 0.05], [0.1, 0.022, 0.03], [0.03, 0.09, 0.075], [0.45, 0.36, 0.13]];
const LOWS = [[0.05, 0.085, 0.16], [0.028, 0.045, 0.09], [0.09, 0.14, 0.22], [0.016, 0.017, 0.02], [0.05, 0.05, 0.052], [0.22, 0.17, 0.11], [0.035, 0.05, 0.085]], SUITS = [[0.016, 0.022, 0.04], [0.02, 0.02, 0.022], [0.075, 0.078, 0.085], [0.045, 0.04, 0.036]];
const DRESSES = [[0.17, 0.018, 0.03], [0.022, 0.04, 0.1], [0.03, 0.1, 0.075], [0.42, 0.3, 0.1], [0.3, 0.12, 0.14], [0.014, 0.014, 0.016]], HAIRS = [[0.028, 0.016, 0.01], [0.012, 0.009, 0.008], [0.075, 0.04, 0.02], [0.2, 0.125, 0.055], [0.12, 0.06, 0.026], [0.3, 0.21, 0.11], [0.13, 0.035, 0.012]], GREYS = [[0.36, 0.35, 0.34], [0.22, 0.215, 0.21], [0.5, 0.49, 0.47]];

export function read(bytes) {
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n))), T = [Int16Array, Int8Array, Uint16Array, Uint8Array, Uint8Array, Uint8Array, Uint16Array];
  for (const k of head.looks) k.lods = k.lods.map((l) => { const [p, normal, uv, bone, weight, look, index] = l.map(([at, len], i) => new T[i](bytes.buffer, bytes.byteOffset + 4 + n + at, len)); return { position: Float32Array.from(p, (x) => x / 32767 * k.scale), normal, uv, bone, weight, look, index }; });
  return head;
}

// One set of bodies and pictures for the whole visit; whoever uses it last clears it away
let shared = null, users = 0;
function load() {
  if (!shared) {
    if (typeof createImageBitmap === 'undefined') return Promise.reject(new Error('no pictures here'));
    const get = async (f) => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; }, mine = shared = (async () => {
      const head = read(await inflate(await (await get('people.bin')).arrayBuffer())), pics = await Promise.all(Array.from({ length: head.layers }, async (_, i) => createImageBitmap(await (await get(`${String(i).padStart(2, '0')}.webp`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
      const maps = new THREE.DataArrayTexture(null, SIZE, SIZE, pics.length); maps.format = THREE.RGBAFormat; maps.minFilter = THREE.LinearMipmapLinearFilter; maps.magFilter = THREE.LinearFilter; maps.anisotropy = 4; maps.generateMipmaps = true; maps.source.dataReady = false; maps.needsUpdate = true;
      return { head, maps, pics, next: 0 };
    })(); mine.catch(() => { if (shared === mine) shared = null; });
  }
  users++; return shared;
}
function release() { if (--users > 0 || !shared) return; const s = shared; shared = null; s.then((d) => { d.maps.dispose(); d.pics.forEach((p) => p?.close()); }, () => {}); }
// one picture a frame to the graphics card, so that nothing stutters; true when all are there
function upload(renderer, d) {
  if (d.next >= d.pics.length) return true; const i = d.next++, t = new THREE.Texture(d.pics[i]); t.flipY = false; d.maps.generateMipmaps = i === 0 || d.next === d.pics.length;
  renderer.copyTextureToTexture(t, d.maps, null, new THREE.Vector3(0, 0, i)); t.dispose(); d.pics[i].close(); d.pics[i] = null; return d.next === d.pics.length;
}

const VERT = /* glsl */`
  attribute vec4 aBone, aWeight, aLook, iMove, iWho; attribute vec3 iTop, iLow, iHair; uniform highp sampler2D tPose; uniform vec2 uPose;
  mat4 boneAt(float b, float row) { float x = b * 3.0 + 0.5, y = (row + 0.5) / uPose.y; vec4 a = texture2D(tPose, vec2(x / uPose.x, y)), c = texture2D(tPose, vec2((x + 1.0) / uPose.x, y)), d = texture2D(tPose, vec2((x + 2.0) / uPose.x, y)); return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); }
  mat4 poseAt(float row) { mat4 m = boneAt(aBone.x, row) * aWeight.x; if (aWeight.y > 0.0) m += boneAt(aBone.y, row) * aWeight.y; if (aWeight.z > 0.0) m += boneAt(aBone.z, row) * aWeight.z; if (aWeight.w > 0.0) m += boneAt(aBone.w, row) * aWeight.w; return m; }
  mat4 poseNow() { mat4 m = poseAt(iMove.x); if (iMove.z > 0.001) m = m * (1.0 - iMove.z) + poseAt(iMove.y) * iMove.z; return m; }`;
const HIDE = `if (abs(aLook.x - ${GLASS}.0) < 0.5 && iMove.w < 0.5) transformed = vec3(0.0);`;

const FRAG = /* glsl */`
  int part = int(vPart + 0.5); vec4 T = texture(tMaps, vec3(vUv2, floor((part == 0 ? vWho.x : vLayer) + 0.5))); vec3 lin = pow(T.rgb, vec3(2.2)), c; float shade = 4.0 * T.r * T.r; pRough = 0.9;
  if (part == 0) { c = lin * vec3(0.92, 0.9, 0.88) * (0.9 + 0.2 * vWho.z); pRough = 0.52; }
  else if (part == 1) c = vTop * shade;
  else if (part == 2) c = vLow * shade;
  else if (part == 3) { c = vec3(0.58, 0.58, 0.57) * shade; }
  else if (part == 4) { c = lin * 0.9; pRough = 0.5; }
  else if (part == 5) { c = vHair * (0.35 + 0.65 * shade); pRough = 0.55; diffuseColor.a = smoothstep(0.3, 0.6, T.g); if (diffuseColor.a < 0.04) discard; }
  else if (part == 6) { float eye = floor(vWho.y + 0.5); vec2 e = vUv2 + vec2(mod(eye, 2.0), floor(eye / 2.0 + 0.01)) / 8.0; c = pow(texture(tMaps, vec3(e, vLayer)).rgb, vec3(2.2)) * 0.8; pRough = 0.12; }
  else if (part == 7) { c = vHair * 0.5; diffuseColor.a = T.g * 0.9; if (T.g < 0.08) discard; }
  else if (part == 10) c = vec3(0.025);
  else if (part == 8) c = mix(vTop * 0.5, vec3(0.12, 0.02, 0.03), step(0.5, vWho.z)) * shade;
  else { c = mix(vec3(0.5, 0.52, 0.5), vec3(0.5, 0.42, 0.14), vUv2.y); pRough = 0.08; diffuseColor.a = mix(0.35, 0.8, vUv2.y); }
  diffuseColor.rgb = min(c, vec3(0.85));`;
// the folds: slopes out of the picture, laid along the cloth by how the picture runs over the screen
const FOLDS = /* glsl */`
  if (part == 5) normal *= faceDirection;
  if (part == 1 || part == 2 || part == 3) {
    vec2 n2 = (T.gb - 0.5019) * 2.0; vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUv2), s1 = dFdy(vUv2);
    vec3 a = cross(q1, normal), b = cross(normal, q0), tx = a * s0.x + b * s1.x, ty = a * s0.y + b * s1.y; float L = max(dot(tx, tx), dot(ty, ty));
    if (L > 0.0) normal = normalize(normal + (tx * n2.x - ty * n2.y) * inversesqrt(L) * 1.15);
  }`;

function material(d, k, cloudU) {
  const b = bake(null, planFrom(k.rig, k.height)), pose = new THREE.DataTexture(Uint16Array.from(b.data, THREE.DataUtils.toHalfFloat), b.width, b.height, THREE.RGBAFormat, THREE.HalfFloatType); pose.minFilter = pose.magFilter = THREE.LinearFilter; pose.needsUpdate = true;
  const clouds = Object.keys(cloudU).length > 0, mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaToCoverage: true }), u = { tPose: { value: pose }, uPose: { value: new THREE.Vector2(b.width, b.height) }, tMaps: { value: d.maps }, uNight: { value: 0 }, ...cloudU };
  patchMaterial(mat, `people${clouds ? '' : '-plain'}`, {
    uniforms: u,
    vertexPars: `${VERT} varying vec2 vUv2; varying vec3 vTop, vLow, vHair, vWP; varying vec4 vWho; varying float vPart, vLayer, vAo;`,
    vertexNormal: 'mat4 bones = poseNow(); objectNormal = mat3(bones) * objectNormal;',
    vertexBegin: `transformed = (bones * vec4(position, 1.0)).xyz; ${HIDE} vUv2 = uv; vTop = iTop; vLow = iLow; vHair = iHair; vWho = iWho; vPart = aLook.x; vLayer = aLook.y; vAo = aLook.z / 255.0;`,
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `precision highp sampler2DArray; uniform sampler2DArray tMaps; uniform float uNight; ${clouds ? CLOUD_GLSL : ''} varying vec2 vUv2; varying vec3 vTop, vLow, vHair, vWP; varying vec4 vWho; varying float vPart, vLayer, vAo; float pRough;`,
    fragColor: FRAG, fragNormal: FOLDS, fragEmissive: 'totalEmissiveRadiance += uNight * vAo * vec3(1.0, 0.72, 0.42) * diffuseColor.rgb;', ...(clouds && { sunVis: 'cloudSun(vWP)' }),
  });
  mat.onBeforeCompile = ((was) => (sh) => { was(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.25 + 0.75 * vAo; reflectedLight.directDiffuse *= mix(0.72, 1.0, vAo); reflectedLight.directSpecular *= vAo; if (part == 0) reflectedLight.indirectDiffuse *= vec3(1.1, 1.0, 0.95);'); })(mat.onBeforeCompile);
  const depth = new THREE.MeshDepthMaterial(); depth.customProgramCacheKey = () => 'people-depth';
  depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tPose: u.tPose, uPose: u.uPose }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <begin_vertex>', `vec3 transformed = (poseNow() * vec4(position, 1.0)).xyz; ${HIDE}`); };
  return { mat, depth, pose, u, clips: b.clips, moves: b };
}

// a glass for those who hold one, in the right hand
function withGlass(g, k) {
  const c = k.rig[13], part = glassAt(13, [c[0] - 0.014, c[1] - 0.085, c[2] + 0.04]), n = part.position.length / 3, at = g.position.length / 3, join = (a, b, T = a.constructor) => { const r = new T(a.length + b.length); r.set(a); r.set(b, a.length); return r; }, fill = (v) => Array.from({ length: n }, () => v).flat();
  const ring = 13, full = (i) => (Math.floor(i / ring) >= 4 && Math.floor(i / ring) <= 5 ? 65535 : 0);
  return { position: join(g.position, part.position), normal: join(g.normal, part.normal.flatMap((x, i) => (i % 3 === 2 ? [x * 127, 0] : [x * 127]))), uv: join(g.uv, Array.from({ length: 2 * n }, (_, i) => (i % 2 ? full(i >> 1) : 0))), bone: join(g.bone, fill([13, 0, 0, 0])), weight: join(g.weight, fill([255, 0, 0, 0])), look: join(g.look, fill([GLASS, 0, 240, 0])), index: join(g.index, part.index.map((i) => i + at)) };
}

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(0, 0, 0, 'YXZ'), p4 = new THREE.Vector3(), s4 = new THREE.Vector3();
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Same handle as createCrowd() for 'man' and 'woman'
export function createPeople({ name, max, cloudU = {}, shadows = false, nearM = 17 }) {
  const like = bake(name), group = new THREE.Group(), list = []; let gone = false, stand = null, looks = null, data = null, count = name === 'man' ? 0 : 500, day = 1;
  // a mesh with nothing in it, drawn only to get hold of the renderer
  const porter = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); porter.frustumCulled = false; group.add(porter);
  porter.onBeforeRender = (renderer) => { if (data && upload(renderer, data)) { group.remove(porter); porter.geometry.dispose(); porter.material.dispose(); looks = data.head.looks.filter((k) => k.male === (name === 'man' ? 1 : 0)).map(dress); } };
  load().then((d) => { if (!gone) data = d; }, (e) => { users = Math.max(0, users - 1); if (gone) return; if (typeof createImageBitmap !== 'undefined') console.warn('People not available:', e); group.remove(porter); stand = createCrowd({ name, max, cloudU, shadows, nearM }); stand.setDay(day); group.add(stand.group); });
  function dress(k) {
    const M = material(data, k, cloudU), n = Math.ceil(max / 3); M.u.uNight.value = 0.06 * (1 - day);
    const meshes = k.lods.map((l, i) => {
      const g = i < 2 ? withGlass(l, k) : l, geo = new THREE.BufferGeometry(), I = {}, set = (n2, a, s, norm = false) => geo.setAttribute(n2, new THREE.BufferAttribute(a, s, norm));
      set('position', g.position, 3); geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(g.normal, 4), 3, 0, true)); set('uv', g.uv, 2, true); set('aBone', g.bone, 4); set('aWeight', g.weight, 4, true); set('aLook', g.look, 4); geo.setIndex(new THREE.BufferAttribute(g.index, 1));
      const mesh = new THREE.InstancedMesh(geo, M.mat, n); for (const [a, s] of [['iMove', 4], ['iWho', 4], ['iTop', 3], ['iLow', 3], ['iHair', 3]]) { I[a] = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); I[a].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(a, I[a]); }
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.customDepthMaterial = M.depth; mesh.castShadow = shadows && i < 2; mesh.receiveShadow = shadows; nearOnly(mesh); group.add(mesh); return { mesh, I, n: 0, max: n };
    });
    return { k, ...M, meshes };
  }
  // the row of the finished movements for what somebody does; with a glass in the hand one stands as between two sips, or it would tip over
  const row = (o) => { let c = like.clips[o.clip], u = o.u - Math.floor(o.u); if (o.glass && (o.clip === 'stand' || o.clip === 'chat')) { c = like.clips.drink; u = 0.5 * (1 - Math.abs(1 - 2 * u)); } return c.row + u * c.n; };
  // who somebody is, once and for all: a look, a skin, clothes and hair
  function join(o) {
    const n = count++, r = (i) => hash(n * 7.31 + i), any = (a, i) => a[Math.floor(r(i) * a.length)]; o.kind = n; o.who = { any, r }; o.stride = like.stride * (name === 'man' ? 1.005 : 0.94);
  }
  function wear(o) {
    if (!o.who) join(o); const { any, r } = o.who, k = looks[o.kind % looks.length].k; o.look = o.kind % looks.length; o.stride = 1.42 * k.rig[8][1] / 0.93;
    const skin = any(k.skins, 1), dark = skin === 6, top = any(k.suit ? SUITS : k.dress ? DRESSES : TOPS, 2); o.wear = { top, low: k.suit ? top : any(LOWS, 3), hair: k.grey ? any(GREYS, 4) : dark || skin === 7 ? HAIRS[1] : any(HAIRS, 4), who: [skin, Math.floor(r(5) * 4) * (dark || skin === 7 ? 0 : 1), r(6), 0] };
  }
  return {
    name, group, list, clips: like.clips, stride: like.stride, runStride: like.runStride, height: like.height_m, join, get ready() { return !!(looks || stand?.ready); }, get looks() { return looks; },
    seconds: (c) => like.clips[c].seconds,
    // where somebody's right eye is just now, from between the feet: { at: [x, y, z] m, z ahead; dark: the skin }; null until they are drawn
    eye(o) {
      const L = looks?.[o.look], g = L?.k.lods[0]; if (!g || !o.wear) return null;
      if (!L.eye) { let n = 0, head = 0; const at = [0, 0, 0]; for (let i = 0; i < g.look.length / 4; i++) if (g.look[4 * i] === 6 && g.position[3 * i] < 0) { for (let k = 0; k < 3; k++) at[k] += g.position[3 * i + k]; head = g.bone[4 * i]; n++; } L.eye = { at: n ? at.map((v, k) => v / n + (k === 2 ? 0.012 : 0)) : [-0.032, 1.6, 0.1], head }; }
      const { data, width } = L.moves, [x, y, z] = L.eye.at, i = 4 * (width * Math.round(row(o)) + 3 * L.eye.head); return { at: [0, 4, 8].map((k) => data[i + k] * x + data[i + k + 1] * y + data[i + k + 2] * z + data[i + k + 3]), dark: o.wear.who[0] === 6 };
    },
    setDay(d) { day = d; stand?.setDay(d); for (const L of looks ?? []) L.u.uNight.value = 0.06 * (1 - d); },
    play(o, clip, u = 0) { if (o.clip === clip) return; o.was = o.clip ? row(o) : null; o.clip = clip; o.u = u; o.fade = o.was === null ? 0 : 1; },
    draw(eye, reach = 1e9) {
      if (stand) { stand.list.length = 0; for (const o of list) stand.list.push(o); stand.draw(eye, reach); return; } if (!looks) return;
      for (const L of looks) for (const M of L.meshes) M.n = 0;
      for (const o of list) {
        if (o.hide) continue; const d = Math.hypot(o.x - eye.x, o.z - eye.z, o.y - eye.y); if (d > reach) continue; if (!o.wear) wear(o);
        const L = looks[o.look], M = L.meshes[d < nearM * 0.6 ? 0 : d < nearM * 3 ? 1 : 2]; if (M.n >= M.max) continue; const i = M.n++, w = o.wear, I = M.I;
        m4.compose(p4.set(o.x, o.y, o.z), q4.setFromEuler(e4.set(o.pitch ?? 0, o.yaw, o.roll ?? 0)), s4.setScalar(o.size ?? 1)); M.mesh.setMatrixAt(i, m4);
        I.iMove.setXYZW(i, row(o), o.was ?? 0, o.fade > 0 ? o.fade * o.fade * (3 - 2 * o.fade) : 0, o.glass ? 1 : 0); I.iWho.setXYZW(i, ...w.who); I.iTop.setXYZ(i, ...w.top); I.iLow.setXYZ(i, ...w.low); I.iHair.setXYZ(i, ...w.hair);
      }
      for (const L of looks) for (const M of L.meshes) { M.mesh.count = M.n; M.mesh.visible = M.n > 0; if (!M.n) continue; M.mesh.instanceMatrix.needsUpdate = true; for (const a of Object.values(M.I)) a.needsUpdate = true; }
    },
    dispose() { gone = true; if (stand) stand.dispose(); else release(); for (const L of looks ?? []) { for (const M of L.meshes) { M.mesh.geometry.dispose(); M.mesh.dispose(); } L.mat.dispose(); L.depth.dispose(); L.pose.dispose(); } },
  };
}
