// How the aquarium looks: a glass tank with water, sand and small worlds, in front of the Milky Way. What happens in it: rules.js.
// The colours in these shaders are screen colours, as everywhere in the space views (common/picture.js); above 1 they glow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MOST, SHAFT, TANK } from './rules.js';

const [W, H, D] = TANK, TAU = 2 * Math.PI;
const NOISE = /* glsl */`
  float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < OCT; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
  // the net of light that moving water throws on whatever is under it
  float caustic(vec2 p, float t) { vec2 q = p; float c = 0.0; for (int i = 0; i < 3; i++) { float k = float(i); q += 0.55 * vec2(sin(q.y * 1.9 + t * 0.7 + k * 2.1), cos(q.x * 1.7 - t * 0.6 + k * 1.3)); c += 1.0 - abs(sin(q.x * 1.3 + q.y * 1.1 + k)); } c /= 3.0; return c * c * c * 2.2; }
  vec3 water(vec3 c, vec3 p, vec3 eye) { vec3 r = p - eye, a = (vec3(-${(W / 2).toFixed(1)}, 0.0, -${(D / 2).toFixed(1)}) - eye) / r, b = (vec3(${(W / 2).toFixed(1)}, ${H.toFixed(1)}, ${(D / 2).toFixed(1)}) - eye) / r, lo = min(a, b); float d = length(r) * (1.0 - clamp(max(lo.x, max(lo.y, lo.z)), 0.0, 1.0)), into = clamp((d - 1.0) / 13.0, 0.0, 1.0);      // (only the way through the water)
    vec3 deep = mix(vec3(0.015, 0.07, 0.15), vec3(0.05, 0.27, 0.36), clamp(p.y / ${H.toFixed(1)}, 0.0, 1.0)); return mix(c, deep, into * 0.72) ; }`;
const WORLD_V = /* glsl */`varying vec3 vP, vN, vL; varying vec2 vUv; void main() { vUv = uv; vL = position; vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`;

// ---- a moon jelly: a bell, a frill, tentacles round the rim and four longer arms. aKind: 0 bell, 1 tentacle, 2 arm; aAlong: 0 at the bell .. 1 at the tip
function jelly(low) {
  const parts = [], tag = (g, kind, along) => { const n = g.attributes.position.count, k = new Float32Array(n).fill(kind), s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = along(g.attributes.position, i); g.setAttribute('aKind', new THREE.BufferAttribute(k, 1)); g.setAttribute('aAlong', new THREE.BufferAttribute(s, 1)); parts.push(g.index ? g.toNonIndexed() : g); };
  const outline = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * 1.72; outline.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a) * (1 - 0.06 * (i > 12))), Math.cos(a) * 0.72)); } for (let i = 1; i <= 6; i++) { const a = 1.72 - i / 6 * 1.6; outline.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a) * 0.86), Math.cos(a) * 0.4 - 0.03)); }
  const bell = new THREE.LatheGeometry(outline, low ? 20 : 36); bell.computeVertexNormals(); tag(bell, 0, () => 0);
  const strand = (x, z, long, wide, kind, turns) => { const g = new THREE.PlaneGeometry(wide, long, 1, low ? 7 : 12); const p = g.attributes.position, yaw = Math.atan2(x, z); for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / long, w = p.getX(i) * (1 - 0.75 * t), a = yaw + t * turns; p.setXYZ(i, x + w * Math.cos(a), -0.06 - t * long, z - w * Math.sin(a)); } g.computeVertexNormals(); tag(g, kind, (q, i) => (-0.06 - q.getY(i)) / long); };
  const n = low ? 12 : 22; for (let i = 0; i < n; i++) { const a = i / n * TAU; strand(0.94 * Math.sin(a), 0.94 * Math.cos(a), 1.5 + 0.9 * Math.abs(Math.sin(i * 2.4)), 0.045, 1, 0.5); }
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; strand(0.2 * Math.sin(a), 0.2 * Math.cos(a), 1.9, 0.34, 2, 4); }
  const all = mergeGeometries(parts); for (const g of parts) g.dispose(); return all;
}

export function createTank({ milkyway, plaque, counter, low = false, high = false }) {
  const scene = new THREE.Scene(), u = { uTime: { value: 0 }, uKnock: { value: 0 } }, defines = { OCT: low ? 3 : high ? 5 : 4 };
  const shader = (fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms: { ...u, ...more.uniforms }, defines, vertexShader: more.vertexShader ?? WORLD_V, fragmentShader: `uniform float uTime, uKnock; varying vec3 vP, vN, vL; varying vec2 vUv; ${NOISE} ${fragmentShader}`, ...Object.fromEntries(Object.entries(more).filter(([k]) => !['uniforms', 'vertexShader'].includes(k))) });
  const add = (geometry, material, order = 0) => { const m = new THREE.Mesh(geometry, material); m.renderOrder = order; scene.add(m); return m; };
  const glow = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

  // the real sky outside
  const sky = add(new THREE.SphereGeometry(180, 48, 24), new THREE.ShaderMaterial({ uniforms: { t: { value: milkyway } }, side: THREE.DoubleSide, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { vec3 c = pow(texture2D(t, vUv).rgb, vec3(1.0 / 2.2)); c = max(c - 0.128, 0.0) * 1.15; gl_FragColor = vec4(c * 0.6 + c * c * 0.35, 1.0); }' }), -10); sky.scale.x = -1; sky.rotation.set(0.74, 0.1, 0.5, 'ZXY');

  // what stands behind the water: its own colour, darker towards the bottom, seen from inside the tank
  const body = add(new THREE.BoxGeometry(W, H, D).translate(0, H / 2, 0), shader(/* glsl */`
    void main() { float y = clamp(vP.y / ${H.toFixed(1)}, 0.0, 1.0); vec3 c = mix(vec3(0.012, 0.06, 0.13), vec3(0.06, 0.34, 0.44), y * y * 0.9 + 0.1 * y);
      c += vec3(0.05, 0.13, 0.14) * caustic(vec2(vP.x + vP.z, vP.y) * 0.8, uTime) * y * 0.5; gl_FragColor = vec4(c, 0.8); }`, { side: THREE.BackSide, transparent: true, depthWrite: false }), -5);
  // sand, in ripples, with the light net on it
  const sandG = new THREE.PlaneGeometry(W - 0.02, D - 0.02, low ? 60 : 140, low ? 30 : 70).rotateX(-Math.PI / 2), sp = sandG.attributes.position;
  const ground = (x, z) => 0.3 + 0.16 * Math.sin(x * 0.7 + 1) * Math.cos(z * 0.8) + 0.1 * Math.sin(x * 1.7 - z * 1.1) + 0.018 * Math.sin(x * 9 + 2 * Math.sin(z * 2.1));
  for (let i = 0; i < sp.count; i++) sp.setY(i, ground(sp.getX(i), sp.getZ(i))); sandG.computeVertexNormals();
  add(sandG, shader(/* glsl */`
    void main() { float g = n3(vP * 46.0), big = fbm(vP * 1.6); vec3 c = mix(vec3(0.42, 0.36, 0.27), vec3(0.72, 0.64, 0.48), big) * (0.72 + 0.4 * g); c = mix(c, vec3(0.2, 0.2, 0.2), step(0.9, n3(vP * 21.0)) * 0.6);
      float l = 0.32 + 0.55 * max(0.0, dot(normalize(vN), normalize(vec3(0.3, 1.0, 0.2)))); c *= l * vec3(0.5, 0.86, 0.95); c += c * caustic(vP.xz * 1.15, uTime) * 0.9; gl_FragColor = vec4(water(c, vP, cameraPosition), 1.0); }`));
  // the sand as one sees it cut through at the glass
  const cut = []; for (const [n, long, place] of [[60, W, (t) => [t, D / 2]], [60, W, (t) => [-t, -D / 2]], [40, D, (t) => [W / 2, -t]], [40, D, (t) => [-W / 2, t]]]) { const g = new THREE.PlaneGeometry(long, 1, n, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [x, z] = place(p.getX(i)), top = p.getY(i) > 0; p.setXYZ(i, x, top ? ground(x, z) : 0, z); } g.computeVertexNormals(); cut.push(g); }
  add(mergeGeometries(cut), shader(/* glsl */`void main() { float g = n3(vP * vec3(40.0, 60.0, 40.0)), s = fbm(vec3(vP.x * 0.8, vP.y * 9.0, vP.z * 0.8)); gl_FragColor = vec4(mix(vec3(0.2, 0.17, 0.13), vec3(0.42, 0.36, 0.25), s) * (0.6 + 0.6 * g), 1.0); }`)); for (const g of cut) g.dispose();
  // the surface, seen from below and above
  add(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(0, H - 0.25, 0), shader(/* glsl */`
    void main() { vec2 p = vP.xz * 1.4; float a = fbm(vec3(p, uTime * 0.35)), b = fbm(vec3(p + 0.08, uTime * 0.35)); vec3 n = normalize(vec3((a - b) * 5.0, 1.0, (a - fbm(vec3(p + vec2(-0.08, 0.08), uTime * 0.35))) * 5.0)), v = normalize(cameraPosition - vP);
      float f = pow(1.0 - abs(dot(n, v)), 3.0), s = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.2, 0.9, -0.4)))), 40.0); gl_FragColor = vec4(vec3(0.16, 0.5, 0.56) * (0.35 + f) + s * vec3(0.9, 1.0, 1.0), 0.16 + 0.5 * f + 0.4 * s); }`, { side: THREE.DoubleSide, transparent: true, depthWrite: false }), 6);
  // shafts of light
  const rays = []; for (let i = 0; i < (low ? 5 : 11); i++) { const g = new THREE.PlaneGeometry(1.1 + 1.5 * Math.abs(Math.sin(i * 7.3)), H - 0.3).translate(0, H / 2, 0); g.rotateZ(-0.2 + 0.05 * Math.sin(i * 3)); g.rotateY(0.35 * Math.sin(i * 5)); g.translate(-W * 0.42 + W * 0.84 * ((i * 0.618) % 1), 0, -D * 0.4 + D * 0.7 * ((i * 0.381) % 1)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12).fill(i), 3)); rays.push(g); }
  add(mergeGeometries(rays), new THREE.ShaderMaterial({ uniforms: u, ...glow, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv; varying float vI; void main() { vUv = uv; vI = normal.x; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uTime; varying vec2 vUv; varying float vI; void main() { float edge = smoothstep(0.0, 0.45, vUv.x) * smoothstep(1.0, 0.55, vUv.x), k = 0.55 + 0.45 * sin(uTime * (0.21 + 0.03 * vI) + vI * 2.3); float s = 0.7 + 0.3 * sin(vUv.x * 21.0 + uTime * 0.4 + vI); gl_FragColor = vec4(vec3(0.24, 0.62, 0.66) * edge * k * s * vUv.y * vUv.y * smoothstep(1.0, 0.93, vUv.y) * 0.2, 1.0); }' }), 5); for (const g of rays) g.dispose();

  // ---- the glass: greenish at its edges, a faint reflection, and rings where somebody knocks
  const bars = [], bar = (w, h, d, x, y, z) => bars.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z)), e = 0.07;
  for (const x of [-1, 1]) for (const z of [-1, 1]) bar(e, H, e, x * W / 2, H / 2, z * D / 2); for (const y of [0, H]) { for (const z of [-1, 1]) bar(W + e, e, e, 0, y, z * D / 2); for (const x of [-1, 1]) bar(e, e, D, x * W / 2, y, 0); }
  add(mergeGeometries(bars), shader(/* glsl */`void main() { vec3 v = normalize(cameraPosition - vP); float f = 0.35 + 0.65 * pow(1.0 - abs(dot(normalize(vN), v)), 2.0); gl_FragColor = vec4(vec3(0.3, 0.75, 0.66) * f * (0.55 + 0.35 * sin(vP.x * 0.9 + vP.y * 1.7)), 0.75); }`, { transparent: true }), 7); for (const g of bars) g.dispose();
  const knockAt = { value: new THREE.Vector3(0, H / 2, D / 2) };
  const pane = add(new THREE.BoxGeometry(W + 0.05, H, D + 0.05).translate(0, H / 2, 0), shader(/* glsl */`uniform vec3 uAt; void main() { vec3 v = normalize(cameraPosition - vP); float f = pow(1.0 - abs(dot(normalize(vN), v)), 4.0), s = smoothstep(0.05, 0.0, abs(fract((vP.x + vP.y * 0.7) * 0.075 + 0.2) - 0.5) - 0.06) * 0.035;
      float d = distance(vP, uAt), r = (1.0 - uKnock) * 9.0, w = uKnock * exp(-(d - r) * (d - r) * 2.56) * (0.6 + 0.4 * sin(d * 14.0)); gl_FragColor = vec4(vec3(0.55, 0.85, 0.9) * (s + 0.3 * f) + vec3(0.8, 1.0, 1.0) * w * 0.8, 1.0); }`, { ...glow, uniforms: { uAt: knockAt } }), 8);
  // what it stands on, and the plea nobody ever heeds
  const wood = shader(/* glsl */`void main() { vec3 v = normalize(cameraPosition - vP), n = normalize(vN), l = normalize(vec3(-0.3, 0.8, 0.6)); float g = fbm(vec3(vP.x * 0.8, vP.y * 14.0, vP.z * 14.0)); vec3 c = mix(vec3(0.07, 0.055, 0.05), vec3(0.19, 0.14, 0.11), g); c *= 0.45 + 0.6 * max(0.0, dot(n, l)); c += 0.25 * pow(max(0.0, dot(reflect(-v, n), l)), 30.0); c += vec3(0.03, 0.2, 0.24) * smoothstep(-0.55, 0.0, vP.y) * 0.5; gl_FragColor = vec4(c, 1.0); }`);
  add(new THREE.BoxGeometry(W + 0.7, 0.75, D + 0.7).translate(0, -0.41, 0), wood);
  const plate = add(new THREE.PlaneGeometry(4.6, 0.5), new THREE.MeshBasicMaterial({ map: plaque })); plate.position.set(0, -0.41, D / 2 + 0.36);

  // ---- the small worlds
  let places = null, signs = null, stock = null; const v = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const placeMat = shader(/* glsl */`varying float vGood, vStock, vSeed; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP), p = vL * 2.2 + vSeed * 17.0; float full = clamp(vStock, 0.0, 1.0), lit = 0.18 + 0.82 * max(0.0, dot(n, normalize(vec3(-0.25, 0.9, 0.35)))), rim = pow(1.0 - max(0.0, dot(n, v)), 3.0); vec3 c;
      if (vGood < 0.5) { float f = fbm(p * 1.7 + vec3(0.0, uTime * 0.1, 0.0)), g = fbm(p * 4.0 - uTime * 0.06); c = mix(vec3(0.5, 0.09, 0.01), vec3(1.5, 0.95, 0.32), smoothstep(0.28, 0.72, f * 0.7 + g * 0.4)) * (0.28 + 1.05 * full) + rim * vec3(1.0, 0.45, 0.1) * full; }
      else if (vGood < 1.5) { float f = fbm(p * 1.5), k = abs(fbm(p * 2.6 + 3.0) - 0.47); c = mix(vec3(0.42, 0.66, 0.82), vec3(0.93, 0.98, 1.0), f + 0.15); c = mix(vec3(0.1, 0.35, 0.55), c, smoothstep(0.0, 0.05, k)); c *= lit * (0.45 + 0.65 * full); c += rim * vec3(0.35, 0.75, 1.0) * 0.6 + 0.5 * pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.25, 0.9, 0.35)))), 24.0); }
      else { float f = fbm(p * 1.8), k = abs(fbm(p * 2.2 + 9.0) - 0.48); c = mix(vec3(0.13, 0.1, 0.1), vec3(0.46, 0.34, 0.29), f); c *= lit; float vein = smoothstep(0.035, 0.0, k); c = mix(c, vec3(1.25, 0.86, 0.36) * (0.25 + 0.9 * lit), vein * (0.15 + 0.85 * full)); c += rim * vec3(0.3, 0.24, 0.3) * 0.5; }
      if (vGood > 0.5) c += c * caustic(vP.xz * 1.6 + vP.y * 0.4, uTime) * max(0.0, n.y) * 0.8; gl_FragColor = vec4(water(c, vP, cameraPosition), 1.0); }`, { vertexShader: /* glsl */`attribute vec3 aWorld; varying float vGood, vStock, vSeed; varying vec3 vP, vN, vL; varying vec2 vUv; void main() { vGood = aWorld.x; vStock = aWorld.y; vSeed = aWorld.z; vUv = uv; vL = position; mat4 M = modelMatrix * instanceMatrix; vec4 p = M * vec4(position, 1.0); vP = p.xyz; vN = normalize(mat3(M) * normal); gl_Position = projectionMatrix * viewMatrix * p; }` });
  const signMat = new THREE.MeshBasicMaterial({ ...glow }), signG = new THREE.TorusGeometry(1.42, 0.022, 6, low ? 40 : 80).rotateX(Math.PI / 2 - 0.3);
  function lay(world) {
    for (const o of [places, signs]) if (o) { scene.remove(o); o.dispose(); if (o === places) o.geometry.dispose(); }
    const g = new THREE.SphereGeometry(1, low ? 24 : 48, low ? 16 : 32), n = world.places.length; stock = new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3); g.setAttribute('aWorld', stock); places = new THREE.InstancedMesh(g, placeMat, n); signs = new THREE.InstancedMesh(signG, signMat, n); places.frustumCulled = signs.frustumCulled = false; signs.renderOrder = 4;
    for (const p of world.places) { const r = p.id === SHAFT ? 0 : p.size; places.setMatrixAt(p.id, m.compose(v.fromArray(p.at), q.setFromAxisAngle(up, p.id), s.setScalar(r))); stock.setXYZ(p.id, p.good, p.stock / 10, p.id); signs.setColorAt(p.id, col.setRGB(0, 0, 0)); signs.setMatrixAt(p.id, m); }
    scene.add(places, signs); shown.clear();
  }

  // ---- the maintenance shaft: a hatch in a concrete ring, with a lamp and a number on it. There is nothing behind it
  const hatch = new THREE.Group(), stone = shader(/* glsl */`void main() { float g = fbm(vP * 7.0); vec3 c = mix(vec3(0.34, 0.35, 0.32), vec3(0.72, 0.71, 0.62), g) * (0.35 + 0.75 * max(0.0, dot(normalize(vN), normalize(vec3(-0.25, 0.8, 0.5))))); c = mix(c, vec3(0.12, 0.25, 0.14), smoothstep(0.5, 0.75, fbm(vP * 3.0 + 4.0)) * 0.6); gl_FragColor = vec4(water(c * (1.0 + 0.5 * caustic(vP.xz * 1.6 + vP.y, uTime)), vP, cameraPosition), 1.0); }`);
  const steel = shader(/* glsl */`void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float w = fbm(vP * vec3(30.0, 6.0, 30.0)), rust = smoothstep(0.52, 0.72, fbm(vP * 5.0)); vec3 c = mix(vec3(0.3, 0.36, 0.38), vec3(0.55, 0.62, 0.63), w); c = mix(c, vec3(0.42, 0.2, 0.09), rust * 0.8); c *= 0.35 + 0.7 * max(0.0, dot(n, normalize(vec3(-0.3, 0.7, 0.7)))); c += 0.4 * pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.3, 0.7, 0.7)))), 18.0); gl_FragColor = vec4(water(c, vP, cameraPosition), 1.0); }`);
  const put = (g, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); hatch.add(o); return o; };
  put(new THREE.CylinderGeometry(0.78, 0.86, 0.7, 40, 1, true).rotateX(Math.PI / 2), stone); put(new THREE.RingGeometry(0.6, 0.78, 48), stone, 0, 0, 0.35); put(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 48).rotateX(Math.PI / 2), steel, 0, 0, 0.27);
  const wheel = new THREE.Group(); hatch.add(wheel); wheel.position.set(0, -0.06, 0.42); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.026, 10, 36), steel)); for (let i = 0; i < 3; i++) wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 8).rotateZ(i * Math.PI / 3), steel)); put(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12).rotateX(Math.PI / 2), steel, 0, -0.06, 0.36);
  for (let i = 0; i < 8; i++) put(new THREE.SphereGeometry(0.035, 10, 8), steel, 0.5 * Math.sin(i / 8 * TAU), 0.5 * Math.cos(i / 8 * TAU), 0.32);
  const lampMat = new THREE.MeshBasicMaterial(); put(new THREE.SphereGeometry(0.06, 16, 12), lampMat, 0, 0.92, 0.2); const board = put(new THREE.PlaneGeometry(1.5, 0.42), new THREE.MeshBasicMaterial({ map: counter }), 0, 1.22, 0.2); put(new THREE.BoxGeometry(1.56, 0.48, 0.05), steel, 0, 1.22, 0.165); board.position.z = 0.193;
  scene.add(hatch); hatch.rotation.y = -0.35;

  // ---- the inhabitants
  const jg = jelly(low), at = new THREE.InstancedBufferAttribute(new Float32Array(4 * MOST), 4), dir = new THREE.InstancedBufferAttribute(new Float32Array(4 * MOST), 4), hue = new THREE.InstancedBufferAttribute(new Float32Array(4 * MOST), 4);
  for (const a of [at, dir, hue]) a.setUsage(THREE.DynamicDrawUsage); const ig = new THREE.InstancedBufferGeometry(); for (const k of Object.keys(jg.attributes)) ig.setAttribute(k, jg.attributes[k]); ig.setAttribute('iAt', at); ig.setAttribute('iDir', dir); ig.setAttribute('iHue', hue); ig.instanceCount = 0;
  const jm = new THREE.ShaderMaterial({ uniforms: u, defines, ...glow, side: THREE.DoubleSide, vertexShader: /* glsl */`
      uniform float uTime; attribute float aKind, aAlong; attribute vec4 iAt, iDir, iHue; varying vec3 vN, vP, vC; varying vec2 vR; varying float vKind, vAlong, vHot;
      void main() { float ph = uTime * (1.5 + iDir.w) + iHue.w * 40.0, beat = sin(ph), p2 = 0.5 + 0.5 * sin(ph - 0.7); vec3 p = position;
        if (aKind < 0.5) { float low = smoothstep(0.75, -0.15, p.y); p.xz *= 1.0 - 0.17 * low * (0.5 + 0.5 * beat); p.y *= 1.0 + 0.09 * beat; p.xz *= 1.0 + 0.025 * low * sin(atan(p.x, p.z) * 16.0); }
        else { p.xz *= (1.0 - 0.17 * (0.5 + 0.5 * beat) * (1.0 - aAlong)) * (1.0 - 0.35 * aAlong * p2); float w = aAlong * aAlong; p.x += w * 0.3 * sin(ph * 0.6 - aAlong * 4.0 + position.z * 3.0); p.z += w * 0.3 * cos(ph * 0.5 - aAlong * 3.6 + position.x * 3.0); }
        vec3 y = normalize(iDir.xyz), x = normalize(cross(y, vec3(0.13, 0.05, 1.0))), z = cross(x, y); mat3 R = mat3(x, y, z); vec4 q = modelMatrix * vec4(R * p * iAt.w + iAt.xyz, 1.0); vP = q.xyz; vN = R * normal; vC = iHue.rgb; vR = position.xz; vKind = aKind; vAlong = aAlong; vHot = iHue.w; gl_Position = projectionMatrix * viewMatrix * q; }`,
    fragmentShader: /* glsl */`varying vec3 vN, vP, vC; varying vec2 vR; varying float vKind, vAlong, vHot; void main() { vec3 v = normalize(cameraPosition - vP); float f = 1.0 - abs(dot(normalize(vN), v)), k; vec3 c;
        if (vKind < 0.5) { float r = length(vR), a = atan(vR.x, vR.y); k = 0.1 + 0.75 * f * f; k += 0.1 * smoothstep(0.75, 1.0, abs(cos(a * 8.0))) * smoothstep(0.25, 0.9, r);
          vec2 s = abs(vR); s = vec2(max(s.x, s.y), min(s.x, s.y)); float o = abs(length((s - vec2(0.33, 0.0)) * vec2(1.0, 0.85)) - 0.17); k += 0.42 * smoothstep(0.065, 0.015, o); c = mix(vC, vec3(1.0), 0.28 * f + 0.1); }
        else { k = (vKind < 1.5 ? 0.42 : 0.2) * (1.0 - vAlong) * (1.0 - vAlong * 0.4); c = mix(vC, vec3(1.0), 0.15); }
        float far = clamp((distance(vP, cameraPosition) - 8.0) / 26.0, 0.0, 0.7); gl_FragColor = vec4(c * k * (1.0 - far), 1.0); }` });
  const crowd = new THREE.Mesh(ig, jm); crowd.frustumCulled = false; crowd.renderOrder = 3; scene.add(crowd);

  // ---- what goes on between them: threads of light that fade
  const LINES = 90, SEG = 14, threads = [], lp = new Float32Array(LINES * SEG * 6), lc = new Float32Array(LINES * SEG * 6), lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ ...glow, vertexColors: true })); lines.frustumCulled = false; lines.renderOrder = 4; scene.add(lines);
  // bubbles from the hatch, and dust in the water
  const BUB = low ? 60 : 160, bg = new THREE.BufferGeometry(), bs = new Float32Array(3 * BUB); for (let i = 0; i < 3 * BUB; i++) bs[i] = (i * 0.754877 + (i % 3) * 0.31) % 1; bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * BUB), 3)); bg.setAttribute('aSeed', new THREE.BufferAttribute(bs, 3)); const uFrom = { value: new THREE.Vector3() }, uPx = { value: 700 };
  const bubbles = new THREE.Points(bg, new THREE.ShaderMaterial({ uniforms: { ...u, uFrom, uPx }, ...glow, vertexShader: /* glsl */`uniform float uTime, uPx; uniform vec3 uFrom; attribute vec3 aSeed; varying float vDust; void main() { vDust = step(0.3, aSeed.x); float t = fract(aSeed.y + uTime * 0.09 * (0.6 + aSeed.z)); vec3 p = uFrom + vec3(0.12 * sin(t * 20.0 + aSeed.z * 9.0) + 0.3 * aSeed.z - 0.15, 0.6 + t * (${(H - 1.4).toFixed(1)} - uFrom.y), 0.12 * cos(t * 17.0 + aSeed.x * 30.0));
        if (vDust > 0.5) p = vec3((fract(aSeed.y + uTime * 0.004) - 0.5) * ${(W - 0.6).toFixed(1)}, 0.5 + ${(H - 1.2).toFixed(1)} * fract(aSeed.z + 0.02 * sin(uTime * 0.2 + aSeed.x * 40.0)), (fract(aSeed.x * 7.0) - 0.5) * ${(D - 0.6).toFixed(1)}); vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = uPx * (vDust > 0.5 ? 0.022 : 0.05 + 0.07 * aSeed.z) / -q.z; }`,
    fragmentShader: 'varying float vDust; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float k = vDust > 0.5 ? 0.13 * (1.0 - r) : smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.92, r) * 0.6 + 0.8 * smoothstep(0.25, 0.0, length(p - vec2(-0.35, -0.4))); gl_FragColor = vec4(vec3(0.6, 0.9, 1.0) * k, 1.0); }' })); bubbles.frustumCulled = false; bubbles.renderOrder = 5; scene.add(bubbles);

  // ---- from the world to what is to be seen
  const shown = new Map(), one = new THREE.Vector3(), two = new THREE.Vector3(); let knocked = 0, lampHot = 0;
  // where somebody swims: round its place, everybody at a little angle of its own
  const spot = (a, place, t) => { const k = a.id * 2.399963, r = place.id === SHAFT ? 0.95 : place.size + 0.42 + 0.09 * (a.id % 4), w = k + t * 0.16 * (a.id % 2 ? 1 : -1); return one.set(place.at[0] + r * Math.cos(w), place.at[1] + 0.22 + 0.26 * Math.sin(k * 1.7 + t * 0.2) + (place.id === SHAFT ? 0.35 : 0), place.at[2] + r * Math.sin(w) + (place.id === SHAFT ? 0.8 : 0)); };
  const colour = (a) => col.setHSL(a.hue, 0.85, 0.6, THREE.LinearSRGBColorSpace);
  return {
    scene, lay, get shown() { return shown; }, pane, colour,
    place: (id) => shown.get(id)?.at ?? null,
    knock(point) { knocked = 1; if (point) knockAt.value.copy(point); }, shaft() { lampHot = 1; },
    thread(a, b, rgb, life = 1.1) { if (threads.length >= LINES) threads.shift(); threads.push({ a, b, rgb, life, t: 0 }); },
    update(world, dt, { px = 700, chosen = -1, calm = false } = {}) {
      u.uTime.value += calm ? dt * 0.25 : dt; const t = u.uTime.value; uPx.value = px; knocked = Math.max(0, knocked - dt / 1.6); u.uKnock.value = knocked; lampHot = Math.max(0, lampHot - dt / 1.4); lampMat.color.setRGB(0.25 + 1.6 * lampHot, 0.9 - 0.7 * lampHot, 0.2);
      const hp = world.places[SHAFT].at; hatch.position.set(hp[0], hp[1] + 0.55, hp[2] - 0.35); uFrom.value.set(hp[0] + 1, hp[1], hp[2]);
      for (const p of world.places) { stock.setY(p.id, stock.getY(p.id) + (p.stock / 10 - stock.getY(p.id)) * Math.min(1, dt * 3)); const own = p.sign >= 0 && world.agents[p.sign].died === null; signs.setColorAt(p.id, own ? colour(world.agents[p.sign]).multiplyScalar(0.55) : col.setRGB(0, 0, 0)); } stock.needsUpdate = true; signs.instanceColor.needsUpdate = true;
      for (const id of world.alive) if (!shown.has(id)) { const a = world.agents[id], from = a.parent >= 0 ? shown.get(a.parent) : null; const p = from ? from.at.clone() : spot(a, world.places[a.at], t).clone(); shown.set(id, { at: p, speed: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), size: 0.02, gone: 0 }); }
      let n = 0; for (const [id, o] of shown) {
        const a = world.agents[id]; if (!a) { shown.delete(id); continue; }
        if (a.died !== null) { o.gone += dt; o.speed.multiplyScalar(0.96); o.speed.y -= dt * 0.12; if (o.gone > 3) { shown.delete(id); continue; } }
        else { two.copy(spot(a, world.places[a.at], t)).sub(o.at); const far = two.length(); two.multiplyScalar(Math.min(2.6, far * 1.7) / Math.max(1e-4, far)); o.speed.lerp(two, Math.min(1, dt * 2.6)); }
        o.at.addScaledVector(o.speed, dt); if (o.at.y < 0.55) o.at.y = 0.55; two.copy(o.speed).multiplyScalar(0.8).add(up); if (a.died !== null) two.x += o.gone; o.up.lerp(two.normalize(), Math.min(1, dt * 2.5)).normalize();
        const grown = 0.19 + 0.1 * Math.min(1, (a.goods[0] + a.goods[1] + a.goods[2]) / 30); o.size += (grown - o.size) * Math.min(1, dt * 2); if (n >= MOST) continue;
        at.setXYZW(n, o.at.x, o.at.y, o.at.z, o.size); dir.setXYZW(n, o.up.x, o.up.y, o.up.z, 0.8 * Math.min(1.5, o.speed.length())); colour(a).multiplyScalar((a.died !== null ? Math.max(0, 1 - o.gone / 3) * 0.5 : 0.55 + 0.05 * a.health) * (id === chosen ? 1.7 : 1)); hue.setXYZW(n, col.r, col.g, col.b, (id * 0.618) % 1); n++;
      }
      ig.instanceCount = n; at.needsUpdate = dir.needsUpdate = hue.needsUpdate = true;
      lp.fill(0); lc.fill(0); for (let i = threads.length - 1, k = 0; i >= 0; i--) {
        const h = threads[i], a = shown.get(h.a), b = shown.get(h.b); h.t += dt; if (h.t > h.life || !a || !b) { threads.splice(i, 1); continue; }
        const f = h.t / h.life, bow = 0.25 * a.at.distanceTo(b.at) + 0.05; for (let j = 0; j < SEG; j++) for (const w of [j / SEG, (j + 1) / SEG]) { one.lerpVectors(a.at, b.at, w); one.y += bow * 4 * w * (1 - w); const run = Math.exp(-(((w - f * 1.3) * 5) ** 2)) * 1.6 + 0.22 * (1 - f); lp.set([one.x, one.y, one.z], k); lc.set([h.rgb[0] * run, h.rgb[1] * run, h.rgb[2] * run], k); k += 3; }
      } lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true;
    },
    dispose() { const things = new Set([milkyway, plaque, counter, signG, signMat, placeMat, jg]); scene.traverse((o) => { if (o.geometry) things.add(o.geometry); if (o.material) things.add(o.material); if (o.isInstancedMesh) o.dispose(); }); for (const x of things) x.dispose(); },
  };
}
