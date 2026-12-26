// The cat as one sees it: skin with bones, fur in shells, eyes, whiskers, and the table it sits at. Shape and coat are made by
// tools/cat; what the cat does is decided in cat.js. Units: the cat is 1 high, feet on y = 0, looking along +z, the leg that
// pushes is at x < 0. The light is the Sun's, lifted a little above the table (invented: it stands level with it).
import * as THREE from 'three';

export const PLANET_R = 0.075, SPOT = [-0.066, 0.078, 0.372], EDGE = 0.475;   // the planet's radius and place on the table; where the table ends
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), v3 = (a) => new THREE.Vector3(...a);

export function unpackCat(buffer) {
  const v = new DataView(buffer); if (v.getUint32(0, false) !== 0x43415431) throw new Error('not a cat');
  const n = v.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n))), T = { uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array };
  const arrays = {}; for (const [k, a] of Object.entries(head.arrays)) arrays[k] = new T[a.type](buffer, 8 + n + a.at, a.length);
  return { head, arrays };
}

// hairs as a block of 64³ dots that repeats: r = 1 in the middle of a hair, 0 between them; g: another number for every hair
function hairs() {
  const N = 64, C = 16, S = N / C, out = new Uint8Array(2 * N ** 3); let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = Float32Array.from({ length: 4 * C ** 3 }, rnd), w = (x) => (x + C) % C;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = (x + 0.5) / S, Y = (y + 0.5) / S, Z = (z + 0.5) / S, a = Math.floor(X - 0.5), b = Math.floor(Y - 0.5), c = Math.floor(Z - 0.5); let best = 9, id = 0;
    for (let k = 0; k < 8; k++) { const i = a + (k & 1), j = b + (k >> 1 & 1), l = c + (k >> 2), q = 4 * (w(i) + C * (w(j) + C * w(l))), d = Math.hypot(i + 0.15 + 0.7 * at[q] - X, j + 0.15 + 0.7 * at[q + 1] - Y, l + 0.15 + 0.7 * at[q + 2] - Z); if (d < best) { best = d; id = at[q + 3]; } }
    const o = 2 * (x + N * (y + N * z)); out[o] = 255 * Math.max(0, 1 - best / 0.78); out[o + 1] = 255 * id;
  }
  const t = new THREE.Data3DTexture(out, N, N, N); Object.assign(t, { format: THREE.RGFormat, type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true });
  return t;
}

const LIGHT = /* glsl */ `
  uniform vec3 uSunL; uniform vec4 uBall; uniform sampler2D tShade; uniform mat4 uShade; uniform float uLit, uShadeSize;
  float ballShade(vec3 p) { vec3 q = uBall.xyz - p; float t = dot(q, uSunL); if (t <= 0.0) return 1.0; float d = sqrt(max(dot(q, q) - t * t, 0.0)); float soft = 0.004 + 0.05 * t; return smoothstep(uBall.w - soft, uBall.w + soft, d); }
  float shadeAt(vec3 p, float bias) {
    vec3 q = (uShade * vec4(p, 1.0)).xyz * 0.5 + 0.5; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0; float s = 0.0;
    for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i % 2) - 0.5, float(i / 2) - 0.5) * 1.7 / uShadeSize; vec2 u = (q.xy + o) * uShadeSize - 0.5, f = fract(u), b = (floor(u) + 0.5) / uShadeSize; float e = 1.0 / uShadeSize;
      vec4 z = step(vec4(q.z - bias), vec4(texture2D(tShade, b).r, texture2D(tShade, b + vec2(e, 0.0)).r, texture2D(tShade, b + vec2(0.0, e)).r, texture2D(tShade, b + vec2(e)).r)); s += mix(mix(z.x, z.y, f.x), mix(z.z, z.w, f.x), f.y); }
    return s * 0.25;
  }`;
const SKIN = /* glsl */ `
  attribute vec4 bone, weight; uniform mat4 uBones[12]; uniform vec3 uBox0, uBox1; uniform float uBreath;
  mat4 skinned() { return uBones[int(bone.x)] * weight.x + uBones[int(bone.y)] * weight.y + uBones[int(bone.z)] * weight.z + uBones[int(bone.w)] * weight.w; }
  vec3 rest() { vec3 p = uBox0 + position * uBox1; p += normal * uBreath * 0.006 * smoothstep(0.1, 0.3, p.y) * smoothstep(0.55, 0.4, p.y); return p; }`;

export async function loadCat({ renderer, LOW, HIGH, LOG_V, LOG_F, base = import.meta.env?.BASE_URL ?? '/' }) {
  const picture = async (f) => { const t = await new THREE.TextureLoader().loadAsync(`${base}cat/${f}`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  const [buffer, coat, wood] = await Promise.all([fetch(`${base}cat/cat.bin`).then((r) => { if (!r.ok) throw new Error(`cat.bin: ${r.status}`); return r.arrayBuffer(); }), picture('coat.webp'), picture('table.webp')]);
  const { head: file, arrays: A } = unpackCat(buffer), J = Object.fromEntries(Object.entries(file.at).map(([k, a]) => [k, a.length === 3 && typeof a[0] === 'number' ? v3(a) : a])), group = new THREE.Group();
  coat.flipY = false; wood.wrapS = wood.wrapT = THREE.RepeatWrapping; group.matrixAutoUpdate = false; group.visible = false;

  // --- bones -----------------------------------------------------------------------------------------------------------
  const M = file.bones.map(() => new THREE.Matrix4()), B = Object.fromEntries(file.bones.map((b, i) => [b, M[i]])), tailAt = [1, 2, 3, 4].map((k) => v3(J.tail[k])), earAt = [J.ear, J.ear.clone().multiply(v3([-1, 1, 1]))];
  const q0 = new THREE.Quaternion(), e0 = new THREE.Euler(), a4 = new THREE.Matrix4(), u3 = new THREE.Vector3(), one = v3([1, 1, 1]);
  // turned by q about pivot, then moved by t; inside parent
  const bone = (out, parent, pivot, q, t = null) => { out.makeRotationFromQuaternion(q); u3.copy(pivot).applyQuaternion(q).negate().add(pivot); if (t) u3.add(t); out.setPosition(u3); if (parent) out.premultiply(parent); return out; };
  const turn = (x, y, z, order = 'YXZ') => q0.setFromEuler(e0.set(x, y, z, order));
  const S = v3(file.at.shoulder), E = v3(file.at.elbow), H = v3(file.at.wrist), L1 = S.distanceTo(E), L2 = E.distanceTo(H), up0 = E.clone().sub(S).normalize(), lo0 = H.clone().sub(E).normalize();
  const s1 = new THREE.Vector3(), t1 = new THREE.Vector3(), d1 = new THREE.Vector3(), pole = new THREE.Vector3(), el = new THREE.Vector3(), lift = new THREE.Vector3(), qa = new THREE.Quaternion(), rot3 = new THREE.Quaternion();
  const place = (out, rest, now, q) => { out.compose(u3.copy(rest).applyQuaternion(q).negate().add(now), q, one); };
  // P: { lean, twist, yaw, pitch, roll, ears: [l, r], wrist: Vector3 or null, k: how much of that, paw, tail: [4 angles], lids, gaze }
  function pose(P) {
    B.root.identity(); bone(B.chest, null, J.spine, turn(P.lean, P.twist, 0));
    bone(B.head, B.chest, J.neck, turn(P.pitch - P.lean, P.yaw - P.twist, P.roll));
    bone(B.earL, B.head, earAt[0], turn(-0.10 * P.ears[0], -0.55 * P.ears[0], -0.25 * P.ears[0])); bone(B.earR, B.head, earAt[1], turn(-0.10 * P.ears[1], 0.55 * P.ears[1], 0.25 * P.ears[1]));
    s1.copy(S).applyMatrix4(B.chest); t1.copy(H).lerp(P.wrist, P.k); d1.copy(t1).sub(s1); let d = d1.length();
    const far = 0.985 * (L1 + L2); if (d > far) { lift.copy(d1).setLength(Math.min(0.055, d - far)); s1.add(lift); d1.copy(t1).sub(s1); d = d1.length(); } if (d > far) { d = far; d1.setLength(d); t1.copy(s1).add(d1); }
    d1.divideScalar(d); const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), side = Math.sqrt(Math.max(0, L1 * L1 - along * along)); pole.set(-0.25, -0.15, -1).addScaledVector(d1, -pole.dot(d1)); pole.addScaledVector(d1, -pole.dot(d1)).normalize();
    el.copy(s1).addScaledVector(d1, along).addScaledVector(pole, side);
    place(B.upper, S, s1, qa.setFromUnitVectors(up0, u3.copy(el).sub(s1).normalize())); place(B.lower, E, el, qa.setFromUnitVectors(lo0, u3.copy(t1).sub(el).normalize()));
    place(B.paw, H, t1, rot3.setFromEuler(e0.set(P.paw * P.k, 0, 0)));
    let up = null; for (let k = 0; k < 4; k++) { const b = B[`tail${k + 1}`]; bone(b, up, tailAt[k], turn(-0.25 * Math.max(0, P.tail[k]) * (k > 1), P.tail[k], 0)); up = b; }
    return t1;
  }

  // --- light and shade -----------------------------------------------------------------------------------------------------
  const SIZE = LOW ? 512 : HIGH ? 2048 : 1024, shadeRT = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture: new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType) });
  Object.assign(shadeRT.depthTexture, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const light = { uSunL: { value: v3([0.5, 0.5, 0.7]).normalize() }, uBall: { value: new THREE.Vector4(0, -9, 0, 0.01) }, tShade: { value: shadeRT.depthTexture }, uShade: { value: new THREE.Matrix4() }, uShadeSize: { value: SIZE }, uLit: { value: 1 } };
  const skin = { uBones: { value: M }, uBox0: { value: v3(file.box.slice(0, 3)) }, uBox1: { value: v3(file.box.slice(3)) }, uBreath: { value: 0 } };
  const eyeIn = { uEye: { value: new THREE.Vector3() } };      // the camera, in the cat's own measure

  const geo = new THREE.InstancedBufferGeometry(), attr = (n, a, s, norm) => geo.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
  attr('position', A.position, 4, true); attr('normal', A.normal, 4, true); attr('comb', A.comb, 4, true); attr('ao', A.ao, 4, true); attr('uv', A.uv, 2, true); attr('bone', A.bone, 4, false); attr('weight', A.weight, 4, true); geo.setIndex(new THREE.BufferAttribute(A.index, 1));
  const SHELLS = LOW ? 12 : HIGH ? 34 : 20; geo.setAttribute('shell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SHELLS }, (_, i) => i / (SHELLS - 1)), 1)); geo.instanceCount = SHELLS;
  const strand = hairs();
  const fur = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...light, ...skin, ...eyeIn, tCoat: { value: coat }, tHair: { value: strand } }, alphaToCoverage: true,
    vertexShader: `${LOG_V} attribute vec4 comb, ao; attribute float shell; ${SKIN} varying vec3 vRoot, vP, vN, vT; varying vec2 vU; varying vec3 vH;
      void main() {
        vec3 r = rest(), n = normal.xyz; float l = max(comb.w, 0.0) * 0.05, h = shell; vRoot = r; vU = uv; vH = vec3(h, l, ao.x);
        float bend = h * h * 0.55 + h * 0.35; vec3 p = r + (n * h * (1.0 - 0.38 * h) + comb.xyz * bend) * l;
        mat4 m = skinned(); vec4 w = m * vec4(p, 1.0); vN = mat3(m) * n; vT = mat3(m) * (n * (1.0 - 0.6 * h) + comb.xyz * (0.35 + 1.1 * h)); vP = w.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(w.xyz, 1.0);
        #include <logdepthbuf_vertex>
      }`.replaceAll('normal *', 'normal.xyz *').replace('position *', 'position.xyz *'),
    fragmentShader: `${LOG_F} precision highp sampler3D; uniform sampler2D tCoat; uniform sampler3D tHair; uniform vec3 uEye; ${LIGHT} varying vec3 vRoot, vP, vN, vT; varying vec2 vU; varying vec3 vH;
      void main() {
        #include <logdepthbuf_fragment>
        float h = vH.x, l = vH.y, a = 1.0; vec2 tuft = texture(tHair, vRoot * 3.1).rg, s = texture(tHair, vRoot * 17.0).rg; float brief = smoothstep(0.017, 0.009, l); if (brief > 0.0) s = mix(s, texture(tHair, vRoot * 33.0).rg, brief);
        float bare = smoothstep(0.004, 0.0015, l), thin = smoothstep(0.80, 0.84, vRoot.y);
        if (h > 0.0) { if (bare > 0.5) discard; float tall = (0.62 + 0.38 * s.g) * (0.80 + 0.35 * tuft.r), need = mix(0.06, 0.80, pow(h / tall, 0.85)); if (h > tall) discard; a = clamp((s.r - need) / max(fwidth(s.r), 0.06) + 0.5, 0.0, 1.0); if (a < 0.08) discard; }
        vec3 c = texture2D(tCoat, vU).rgb; c *= 0.82 + 0.36 * s.g; c = mix(c, c * c * 1.3 + c * 0.25, 0.35 * (1.0 - h) * (1.0 - bare));
        vec3 N = normalize(vN), T = normalize(vT), V = normalize(uEye - vP), L = uSunL; float nl = dot(N, L), tl = dot(T, L), tv = dot(T, V);
        float sun = shadeAt(vP + N * (0.006 + 0.5 * l), 0.0035) * ballShade(vP), deep = mix(mix(mix(0.42, 0.66, brief), 1.0, pow(h, 0.7)), 1.0, bare), open = vH.z;
        float wrap = clamp((nl + 0.28) / 1.28, 0.0, 1.0), hair = sqrt(max(0.0, 1.0 - tl * tl)); float diff = wrap * mix(1.0, 0.55 + 0.6 * hair, 1.0 - bare) * mix(0.35, 1.0, step(0.0, nl)*1.0 + (1.0 - step(0.0, nl)) * (1.0 + nl / 0.28));
        float gl = sqrt(max(0.0, 1.0 - tv * tv)) * hair - tl * tv, shine = pow(clamp(gl, 0.0, 1.0), 42.0) * 0.16 * h; float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
        vec3 col = c * diff * sun * deep * 1.42 * mix(0.6, 1.0, open) + vec3(1.0, 0.93, 0.82) * shine * sun * wrap;
        col += c * (vec3(1.0, 0.75, 0.55)) * rim * h * (0.10 + 0.55 * max(0.0, dot(-V, L))) * mix(sun, 1.0, 0.3);
        vec3 sky = mix(vec3(0.16, 0.10, 0.065) * smoothstep(0.75, 0.0, vP.y), vec3(0.055, 0.07, 0.115), 0.5 + 0.5 * N.y); col += c * sky * open * deep;
        col += c * vec3(0.10, 0.05, 0.04) * (1.0 - bare) * rim * h; if (bare > 0.5) { vec3 Hh = normalize(L + V); col += vec3(0.25) * pow(max(dot(N, Hh), 0.0), 50.0) * sun; }
        col += thin * c * vec3(0.55, 0.16, 0.09) * (0.35 + 0.65 * clamp(-nl, 0.0, 1.0)) * open;       // (light shines through an ear)
        gl_FragColor = vec4(col * uLit, a);
        #include <colorspace_fragment>
      }` }));
  // (the instances lie on top of each other from the skin outwards)
  const depthMat = new THREE.ShaderMaterial({ uniforms: skin, vertexShader: `${SKIN} attribute float shell; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4((skinned() * vec4(rest() + normal.xyz * 0.008, 1.0)).xyz, 1.0); if (shell > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`.replaceAll('normal *', 'normal.xyz *').replace('position *', 'position.xyz *'), fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide });
  const shadeScene = new THREE.Scene(), shadeMesh = new THREE.Mesh(geo, depthMat), shadeCam = new THREE.OrthographicCamera(-0.85, 0.85, 0.85, -0.85, 0.1, 5); shadeMesh.frustumCulled = false; shadeScene.add(shadeMesh); shadeScene.matrixWorldAutoUpdate = true;
  function shade() {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear; shadeCam.position.set(0, 0.42, 0).addScaledVector(light.uSunL.value, 2.4); shadeCam.lookAt(0, 0.42, 0); shadeCam.updateMatrixWorld(); shadeCam.updateProjectionMatrix();
    light.uShade.value.multiplyMatrices(shadeCam.projectionMatrix, shadeCam.matrixWorldInverse); renderer.autoClear = true; geo.instanceCount = 1; renderer.setRenderTarget(shadeRT); renderer.render(shadeScene, shadeCam); geo.instanceCount = SHELLS; renderer.setRenderTarget(was); renderer.autoClear = auto;
  }

  // --- eyes: a ball with an iris behind glass, and a slightly larger one for the lids ------------------------------------------
  const ballGeo = new THREE.SphereGeometry(1, 48, 32), lidGeo = new THREE.InstancedBufferGeometry(), LID = LOW ? 6 : 12; lidGeo.index = ballGeo.index; lidGeo.setAttribute('position', ballGeo.attributes.position); lidGeo.setAttribute('shell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: LID }, (_, i) => i / (LID - 1)), 1)); lidGeo.instanceCount = LID;
  const eyes = [1, -1].map((side) => {
    const u = { ...light, ...eyeIn, uGaze: { value: v3([0, 0, 1]) }, uSlit: { value: 0.12 }, uShine: { value: 0 }, uLids: { value: new THREE.Vector2(0.5, -0.7) }, uAt: { value: new THREE.Vector4() }, uHead: { value: B.head }, uSide: { value: side }, tHair: { value: strand } };
    const VS = (r) => `${LOG_V} uniform mat4 uHead; uniform vec4 uAt; uniform vec2 uLids; varying vec3 vD, vP; void main() { vD = position; vP = (uHead * vec4(uAt.xyz + position * uAt.w * ${r}, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
      #include <logdepthbuf_vertex>
      }`;
    const FS = (main) => `${LOG_F} precision highp sampler3D; uniform sampler3D tHair; uniform vec3 uEye, uGaze; uniform mat4 uHead; uniform vec2 uLids; uniform float uSlit, uShine, uSide; ${LIGHT} varying vec3 vD, vP; float hash(float x) { return fract(sin(x * 127.1) * 43758.5); }
      float n1(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 d = normalize(vD), N = normalize(mat3(uHead) * d), V = normalize(uEye - vP); float sun = shadeAt(vP + N * 0.012, 0.004) * ballShade(vP); vec3 col; ${main}
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`;
    const globe = new THREE.Mesh(ballGeo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS('1.0'), fragmentShader: FS(/* glsl */ `
        vec3 g = normalize(uGaze), x = normalize(cross(vec3(0.0, 1.0, 0.0), g)), y = cross(g, x), v = transpose(mat3(uHead)) * V, r = refract(-v, d, 0.75);
        vec3 p = vec3(dot(d, x), dot(d, y), dot(d, g)), w = vec3(dot(r, x), dot(r, y), dot(r, g)); float t = w.z < -0.05 ? max(0.0, (p.z - 0.60) / -w.z) : 0.0; vec2 q = (p.xy + w.xy * min(t, 0.6)) / 0.90; float R = length(q), an = atan(q.y, q.x);
        float fib = 0.55 * n1(an * 14.0 + 3.0 * R) + 0.45 * n1(an * 37.0 - 5.0 * R + 9.0), hw = uSlit * 0.62, hh = 0.66; float slit = pow(abs(q.x) / hw, 1.7) + pow(abs(q.y) / hh, 1.7); float pupil = smoothstep(1.25, 0.95, slit);
        vec3 iris = mix(vec3(0.74, 0.50, 0.09), vec3(0.36, 0.52, 0.13), smoothstep(0.18, 0.75, R + 0.12 * fib)); iris *= 0.50 + 0.85 * fib; iris = mix(iris, vec3(0.13, 0.17, 0.05), smoothstep(0.70, 0.96, R)); iris *= 1.0 - 0.45 * smoothstep(2.2, 1.0, slit);
        col = mix(iris, vec3(0.004), pupil); col = mix(col, vec3(0.05, 0.03, 0.025), smoothstep(0.96, 1.06, R));
        float lid = smoothstep(uLids.x + 0.06, uLids.x - 0.42, asin(clamp(d.y, -1.0, 1.0))); vec3 Ld = transpose(mat3(uHead)) * uSunL; float in2 = clamp(0.62 + 0.55 * dot(vec3(dot(Ld, x), dot(Ld, y), dot(Ld, g)), normalize(vec3(-q * 0.5, 1.0))), 0.0, 1.2);
        col *= (0.95 * in2 * mix(0.10, 1.0, sun) + 0.09) * mix(0.30, 1.0, lid) * uLit;
        vec3 Hh = normalize(uSunL + V); float s = max(dot(N, Hh), 0.0); col += vec3(1.0, 0.97, 0.9) * (pow(s, 1400.0) * 6.0 + pow(s, 90.0) * 0.07) * sun * uLit;
        vec3 rf = reflect(-V, N); float fr = 0.03 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 4.0); col += fr * (vec3(0.30, 0.20, 0.12) * smoothstep(0.05, -0.5, rf.y) + vec3(0.10, 0.14, 0.24) * smoothstep(-0.1, 0.8, rf.y)) * mix(0.4, 1.0, lid) * uLit;
        col += uShine * mix(vec3(0.75, 1.0, 0.30), vec3(0.35, 1.0, 0.55), R) * (exp(-R * 1.3) * 1.5 * smoothstep(1.02, 0.86, R)) * (0.35 + 0.65 * pupil);`) }));
    // the lids wear fur like the skin round them, in shells of their own
    const lids = new THREE.Mesh(lidGeo, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: VS('(1.035 + 0.06 * smoothstep(0.55, -0.05, uLids.x) + 0.11 * shell)').replace('varying vec3 vD', 'attribute float shell; varying float vS; varying vec3 vD').replace('vD = position;', 'vD = position; vS = shell;'), fragmentShader: FS(/* glsl */ `
        vec3 root = normalize(d - vec3(uSide * 0.10, d.y > 0.0 ? 0.12 : -0.12, 0.0) * vS);
        float tip = 0.22 * uSide * root.x, el = asin(clamp(root.y - tip, -1.0, 1.0)), bow = 0.45 * smoothstep(-0.2, 0.35, uLids.x) * root.x * root.x, sag = 0.10 * (1.0 - smoothstep(-0.2, 0.35, uLids.x)) * (1.0 - 1.6 * root.x * root.x), up = uLids.x - bow - sag, lo = uLids.y + bow - sag, e = max(el - up, lo - el); if (e < 0.0 || d.z < -0.1) discard;
        vec2 s = texture(tHair, root * 1.25).rg; float edge = smoothstep(0.03, 0.12, e); if (vS > 0.0) { float tall = (0.5 + 0.5 * s.g) * edge; if (vS > tall || s.r < mix(0.06, 0.75, vS / tall)) discard; }
        vec3 c = mix(vec3(0.045, 0.02, 0.015), vec3(0.76, 0.35, 0.14) * (0.82 + 0.36 * s.g), edge); float nl = clamp((dot(N, uSunL) + 0.28) / 1.28, 0.0, 1.0);
        col = c * (nl * mix(0.12, 1.0, sun) * 1.35 * mix(0.60, 1.0, pow(vS, 0.7)) + 0.09) * uLit;`).replace('varying vec3 vD', 'varying float vS; varying vec3 vD') }));
    u.uAt.value.set(side * J.eye.x, J.eye.y, J.eye.z, file.at.eyeR); for (const m of [globe, lids]) m.frustumCulled = false; group.add(globe, lids); return u;
  });

  // --- whiskers --------------------------------------------------------------------------------------------------------------
  const hairsOut = [], LINKS = 10; let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const side of [1, -1]) {
    for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) hairsOut.push({ a: [side * (0.030 + 0.0085 * k), 0.691 - 0.0085 * row - 0.001 * k, 0.284 - 0.0065 * k], d: [side * (0.95 + 0.1 * rnd()), 0.22 - 0.17 * row + 0.08 * rnd(), 0.10 - 0.22 * k * 0.5], l: 0.135 + 0.055 * rnd() - 0.012 * Math.abs(row - 1.3), sag: 0.035 + 0.03 * rnd() });
    for (let k = 0; k < 4; k++) hairsOut.push({ a: [side * (0.036 + 0.007 * k), 0.789 + 0.002 * k, 0.215 - 0.004 * k], d: [side * (0.35 + 0.22 * k), 1, 0.45], l: 0.075 + 0.03 * rnd(), sag: 0.03 });
  }
  const wn = hairsOut.length * LINKS * 2, wp = new Float32Array(3 * wn), wt = new Float32Array(3 * wn), wk = new Float32Array(2 * wn), wi = [], [nx, ny, nz, big, ...drop] = file.at.head, neck = [nx, ny, nz];
  hairsOut.forEach((w, h) => { const d = v3(w.d).normalize(), a = w.a.map((x, k) => (x - neck[k]) * big + neck[k] + drop[k]); for (let k = 0; k < LINKS; k++) { const s = k / (LINKS - 1); for (let v = 0; v < 2; v++) { const i = 2 * (h * LINKS + k) + v; for (let c = 0; c < 3; c++) { wp[3 * i + c] = a[c] + d.getComponent(c) * w.l * s - (c === 1 ? w.sag * s * s : 0); wt[3 * i + c] = d.getComponent(c) * w.l - (c === 1 ? 2 * w.sag * s : 0); } wk[2 * i] = v ? 1 : -1; wk[2 * i + 1] = s; } if (k) { const i = 2 * (h * LINKS + k); wi.push(i - 2, i - 1, i, i - 1, i + 1, i); } } });
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3)); wg.setAttribute('tang', new THREE.BufferAttribute(wt, 3)); wg.setAttribute('k', new THREE.BufferAttribute(wk, 2)); wg.setIndex(wi);
  const whiskers = new THREE.Mesh(wg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...light, ...eyeIn, uHead: { value: B.head }, uPx: { value: 0.001 } },
    vertexShader: `${LOG_V} attribute vec3 tang; attribute vec2 k; uniform mat4 uHead; uniform vec3 uEye; uniform float uPx; varying vec3 vP, vT; varying vec2 vK; void main() { vP = (uHead * vec4(position, 1.0)).xyz; vT = normalize(mat3(uHead) * tang); vec3 V = uEye - vP; float need = uPx * length(V), w = 0.00075 * (1.0 - 0.85 * k.y); vK = vec2(k.x, min(1.0, w / need)); vP += normalize(cross(vT, V)) * k.x * max(w, need);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `${LOG_F} ${LIGHT} varying vec3 vP, vT; varying vec2 vK; void main() {
      #include <logdepthbuf_fragment>
      float t = dot(vT, uSunL); gl_FragColor = vec4(vec3(1.0, 0.97, 0.92) * (0.10 + 0.9 * sqrt(1.0 - t * t) * mix(0.25, 1.0, ballShade(vP))) * uLit, 0.85 * vK.y * uLit);
      #include <colorspace_fragment>
      }` })); whiskers.frustumCulled = false; whiskers.renderOrder = 3;

  // --- the table: old wood that fades out into space ----------------------------------------------------------------------------
  const board = new THREE.BoxGeometry(6, 0.07, 4).translate(0, -0.035, EDGE - 2), table = new THREE.Mesh(board, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...light, ...eyeIn, tWood: { value: wood }, uShow: { value: 1 }, uPaw: { value: new THREE.Vector3() } },
    vertexShader: `${LOG_V} varying vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `${LOG_F} uniform sampler2D tWood; uniform float uShow; uniform vec3 uEye, uPaw; ${LIGHT} varying vec3 vP, vN;
      float blob(vec2 c, vec2 r) { vec2 q = (vP.xz - c) / r; return exp(-dot(q, q) * 1.6); }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 N = normalize(vN); vec2 q = N.y > 0.5 ? vP.xz : vP.xy + vec2(0.0, ${EDGE.toFixed(3)}); vec3 c = texture2D(tWood, q.yx * vec2(0.55, 0.55) + 0.13).rgb; float round = N.y > 0.5 ? smoothstep(0.012, 0.0, ${EDGE.toFixed(3)} - vP.z) : smoothstep(-0.012, 0.0, vP.y);
        vec3 M = normalize(N + vec3(0.0, N.y > 0.5 ? 0.0 : 1.0, N.y > 0.5 ? 1.0 : 0.0) * round), V = normalize(uEye - vP); float sun = (N.y > 0.5 ? shadeAt(vP, 0.002) : 1.0) * ballShade(vP), near = 1.0;
        if (N.y > 0.5) near = (1.0 - 0.80 * blob(vec2(0.0, -0.12), vec2(0.30, 0.34))) * (1.0 - 0.6 * blob(vec2(0.074, 0.165), vec2(0.06, 0.075))) * (1.0 - 0.6 * smoothstep(0.12, 0.04, uPaw.y) * blob(uPaw.xz + vec2(0.0, 0.03), vec2(0.06, 0.075))) * (1.0 - 0.55 * blob(vec2(0.152, 0.13), vec2(0.06, 0.09))) * (1.0 - 0.55 * blob(vec2(-0.152, 0.13), vec2(0.06, 0.09))) * (1.0 - 0.85 * smoothstep(0.03, 0.0, uBall.y - uBall.w) * blob(uBall.xz, vec2(uBall.w * 0.75)));
        float d = max(dot(M, uSunL), 0.0), grain = dot(c, vec3(0.33)); vec3 H = normalize(uSunL + V); float sp = pow(max(dot(M, H), 0.0), 60.0) * (0.10 + 0.5 * grain);
        vec3 col = c * (d * sun * 1.15 * mix(0.5, 1.0, near) + vec3(0.045, 0.055, 0.085) * near) + vec3(1.0, 0.92, 0.8) * sp * sun;
        float far = length((vP.xz - vec2(0.0, 0.05)) * vec2(0.85, 1.0)), wisp = 0.10 * sin(vP.x * 5.0 + 2.0 * sin(vP.z * 4.0)) + 0.35 * (grain - 0.3), a = smoothstep(1.55, 0.62, far + wisp) * uShow; if (a < 0.004) discard;
        gl_FragColor = vec4(col * uLit, a);
        #include <colorspace_fragment>
      }` })); table.frustumCulled = false; table.renderOrder = 2;
  for (const m of [fur, whiskers, table]) { m.frustumCulled = false; group.add(m); }
  const inv = new THREE.Matrix4(), tmp = new THREE.Vector3(), g1 = new THREE.Vector3(), eyeAt = new THREE.Vector3(), headInv = new THREE.Matrix4();
  return {
    group, light, J, table, whiskers, bones: B, shells: SHELLS,
    // where something is, in the cat's own measure
    local: (p, out) => out.copy(p).applyMatrix4(inv.copy(group.matrixWorld).invert()),
    // P: see pose(); plus lids (0 shut … 1 wide), slit, shine, lit, breath, look: Vector3 (what the eyes are on), ball: Vector3
    draw(P, camera, pxPerRad) {
      group.updateMatrixWorld(true); this.local(camera.position, eyeIn.uEye.value); const wrist = pose(P); table.material.uniforms.uPaw.value.set(wrist.x, wrist.y - 0.045, wrist.z);
      skin.uBreath.value = P.breath; light.uLit.value = P.lit; light.uBall.value.set(P.ball.x, P.ball.y, P.ball.z, PLANET_R); whiskers.material.uniforms.uPx.value = 0.45 / pxPerRad; whiskers.visible = table.visible = P.lit > 0.01;
      headInv.copy(B.head).invert(); g1.copy(P.look).applyMatrix4(headInv);
      for (const u of eyes) {
        eyeAt.set(u.uAt.value.x, u.uAt.value.y, u.uAt.value.z); tmp.copy(g1).sub(eyeAt).normalize(); const yaw = clamp(Math.atan2(tmp.x, tmp.z), -0.62, 0.62), tip = clamp(Math.asin(tmp.y), -0.5, 0.45);
        u.uGaze.value.set(Math.sin(yaw) * Math.cos(tip), Math.sin(tip), Math.cos(yaw) * Math.cos(tip)); u.uSlit.value = P.slit; u.uShine.value = P.shine; u.uLids.value.set(lerp(-0.22, 0.86, P.lids) + 0.25 * Math.min(0, tip), lerp(-0.22, -0.86, P.lids));
      }
      if (P.lit > 0.01) shade();
    },
    dispose() { for (const m of group.children) { m.geometry.dispose(); m.material.dispose(); } depthMat.dispose(); shadeRT.depthTexture.dispose(); shadeRT.dispose(); strand.dispose(); coat.dispose(); wood.dispose(); group.removeFromParent(); },
  };
}
