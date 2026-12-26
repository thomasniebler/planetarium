// The inside of the wine, drawn over whatever is on the screen. One camera a distance of 1 from the origin, and every kind
// of thing shrunk or grown to it: at 10^e metres a molecule is its size divided by 10^e. So no number ever gets too
// small, and there is nothing to swap on the way down.
import * as THREE from 'three';
import { gaze, molecules, electrons, nucleus, scatter, tangles, RADIUS, NUCLEON } from './field.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const band = (e, in0, in1, out0, out1) => smooth(-in0, -in1, -e) * (1 - smooth(-out0, -out1, -e));     // comes between in0 and in1, goes between out0 and out1
// the light down there: [e, bright, deep]
const TINTS = [[-1.6, [1.0, 0.83, 0.3], [0.62, 0.47, 0.06]], [-3, [0.98, 0.8, 0.27], [0.44, 0.36, 0.05]], [-4.4, [0.8, 0.8, 0.3], [0.2, 0.27, 0.05]], [-5.8, [0.4, 0.78, 0.45], [0.03, 0.17, 0.12]], [-7.3, [0.2, 0.62, 0.75], [0.015, 0.075, 0.17]], [-8.6, [0.18, 0.4, 0.85], [0.012, 0.03, 0.13]], [-9.7, [0.2, 0.14, 0.5], [0.008, 0.006, 0.045]], [-11.2, [0.016, 0.008, 0.05], [0.001, 0.001, 0.005]], [-13.2, [0.03, 0.007, 0.004], [0.002, 0.0005, 0.001]], [-14.6, [0.006, 0.002, 0.008], [0.0005, 0.0003, 0.001]], [-16, [0, 0, 0], [0, 0, 0]]];
function tint(e, k, out) {
  let i = 1; while (i < TINTS.length - 1 && TINTS[i][0] > e) i++; const a = TINTS[i - 1], b = TINTS[i], t = Math.max(0, Math.min(1, (a[0] - e) / (a[0] - b[0])));
  return out.setRGB(...[0, 1, 2].map((c) => a[k][c] + (b[k][c] - a[k][c]) * t), THREE.LinearSRGBColorSpace);
}

const COMMON = /* glsl */ `
  precision highp float;
  uniform vec3 uBright, uDeep; uniform vec2 uLens; uniform float uTime, uZoom;
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  // the light in a direction of the view, without the drifting haze
  vec3 light(vec3 d) { float up = clamp(0.5 + 0.55 * d.y - 0.22 * d.x, 0.0, 1.0), c = max(0.0, -d.z); return mix(uDeep, uBright, up * up * 0.75 + 0.42 * pow(c, 14.0)); }
  vec3 screen(vec3 c) { c = max(c, 0.0); c = c * (1.0 + c * 0.12) / (1.0 + c * 0.55); return pow(c, vec3(1.0 / 2.2)); }`;
// haze without end: layers grow, fade and are replaced by finer ones as one goes deeper
const HAZE = /* glsl */ `
  float haze(vec2 p) { float n = 0.0, w = 0.0; for (int i = 0; i < 5; i++) { float k = float(i) - fract(uZoom), id = floor(uZoom) + float(i), a = sin(3.14159 * clamp((k + 1.0) / 5.0, 0.0, 1.0)); a *= a; n += a * vn(p * exp2(k) * 1.4 + 37.0 * vec2(sin(id * 1.7), cos(id * 2.3)) + 0.02 * uTime); w += a; } return n / w; }`;

export function createMicro({ renderer, low = false, touch = false }) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.01, 60), size = new THREE.Vector2(); camera.position.set(0, 0, 0);
  const shared = { uBright: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uLens: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uZoom: { value: 0 }, uRot: { value: new THREE.Matrix3() }, uPx: { value: 1 } };
  const levels = [];              // { object, unit, u, show(e) -> 0..1 }
  const material = (o) => new THREE.ShaderMaterial({ depthTest: true, depthWrite: false, transparent: true, ...o, uniforms: { ...shared, uK: { value: 1 }, uShow: { value: 1 }, ...o.uniforms } });
  const add = (object, unit, show) => { object.frustumCulled = false; scene.add(object); levels.push({ object, unit, u: object.material.uniforms, show }); return object; };

  // ---- the wine itself
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material({ depthTest: false, uniforms: { uAlpha: { value: 1 }, uHaze: { value: 1 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `${COMMON}${HAZE} varying vec2 vP; uniform float uAlpha, uHaze;
      void main() { vec2 p = vP * uLens; vec3 d = normalize(vec3(p, -1.0)); float n = haze(p + 0.25 * (haze(p * 0.7 + 9.0) - 0.5));
        float beam = vn(vec2(dot(p, vec2(0.86, 0.5)) * 5.0 + 0.05 * uTime, 0.12 * uTime)) * smoothstep(-0.9, 0.9, dot(p, vec2(-0.5, 0.86)));
        vec3 c = light(d) * (1.0 + uHaze * (1.5 * (n - 0.5) + 0.3 * beam)); c *= 1.0 - 0.32 * dot(vP, vP) * 0.5; c += (h21(gl_FragCoord.xy + uTime) - 0.5) * 0.008;
        gl_FragColor = vec4(screen(c), uAlpha); }` })); back.renderOrder = -10; back.frustumCulled = false; scene.add(back);

  // ---- balls: one quad each, the ball is worked out per pixel, so it is round at any size
  const BALL_V = /* glsl */ `
    attribute vec3 aPos, aCol; attribute vec4 aMore; uniform mat3 uRot; uniform float uK, uTime, uSwim, uShow; varying vec3 vC, vQ, vCol; varying float vR, vMore;
    void main() {
      vec3 s = sin(uTime * vec3(1.31, 1.73, 1.12) * (0.7 + 0.6 * fract(aMore.y * 7.13)) + aMore.y * vec3(6.3, 17.0, 29.0)) * uSwim * aMore.z;
      vec3 c = uRot * ((aPos + s) * uK) - vec3(0.0, 0.0, 1.0); float d = length(c), r = aMore.x * uK * smoothstep(0.05, 0.2, d - 0.3 * aMore.x * uK);
      vec3 w = c / d, a = normalize(cross(w, abs(w.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), b = cross(a, w); float k = r / sqrt(max(0.02, 1.0 - r * r / (d * d))) * 1.02;
      vC = c; vR = r; vCol = aCol; vMore = aMore.w; vQ = c + (a * position.x + b * position.y) * k; gl_Position = projectionMatrix * vec4(vQ, 1.0);
      if (d - r < 0.02 || c.z > r || uShow <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    }`;
  const HIT = /* glsl */ `vec3 d = normalize(vQ); float b = dot(d, vC), h = b * b - dot(vC, vC) + vR * vR; if (h < 0.0) discard; float t = b - sqrt(h); vec3 p = d * t, n = (p - vC) / vR;`;
  const DEPTH = 'vec2 z = projectionZ.xy; gl_FragDepth = 0.5 + 0.5 * (z.x * p.z + z.y) / -p.z;';
  const ball = ({ body, ...o } = {}) => material({ depthWrite: true, transparent: true, ...o, uniforms: { uSwim: { value: 0 }, projectionZ: { value: new THREE.Vector2() }, uFog: { value: new THREE.Vector2(1.2, 3) }, uGlow: { value: 0 }, ...o.uniforms },
    vertexShader: BALL_V, fragmentShader: `${COMMON} varying vec3 vC, vQ, vCol; varying float vR, vMore; uniform vec2 projectionZ, uFog; uniform float uShow, uGlow;
      void main() { ${HIT} ${body ?? `
        vec3 L = normalize(vec3(-0.45, 0.75, 0.5)), H = normalize(L - d); float lit = max(0.0, dot(n, L)), rim = pow(1.0 - max(0.0, dot(n, -d)), 3.0);
        vec3 sky = light(reflect(d, n)); vec3 c = vCol * (0.05 + 0.75 * lit + 0.45 * sky) + sky * rim * 0.5 + vec3(1.0, 0.97, 0.9) * (0.7 * pow(max(0.0, dot(n, H)), 70.0) + 0.05 * pow(max(0.0, dot(n, H)), 12.0));
        c += vCol * uGlow * (0.1 + 0.9 * rim); float fog = smoothstep(uFog.x, uFog.y, length(p)); c = mix(c, light(d), max(fog, 1.0 - uShow)); gl_FragColor = vec4(screen(c), 1.0);`} ${DEPTH} }` });
  function balls(list, mat) {                      // list: { p, r, col, phase, swim, more }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((o) => o.p)), 3)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((o) => o.col)), 3));
    g.setAttribute('aMore', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((o) => [o.r, o.phase ?? 0, o.swim ?? 1, o.more ?? 0])), 4)); g.instanceCount = list.length; mat.side = THREE.DoubleSide; return new THREE.Mesh(g, mat);
  }
  const clearBall = `vec3 m = reflect(d, n), r = refract(d, n, 1.32); if (dot(r, r) < 0.5) r = m; float f = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(n, -d)), 4.0); vec3 c = mix(light(normalize(vec3(-r.xy * 1.5, r.z))) * 0.82, light(m) * 1.4, f) * vCol + vec3(1.0, 0.98, 0.9) * (1.6 * pow(max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5) - d))), 160.0) + 0.5 * pow(max(0.0, dot(n, normalize(vec3(0.5, -0.8, 0.1) - d))), 24.0)); float e = sqrt(1.0 - pow(max(0.0, dot(n, -d)), 2.0)); c *= 1.0 - 0.72 * smoothstep(0.62, 0.82, e) * (1.0 - smoothstep(0.86, 1.0, e)); gl_FragColor = vec4(screen(c), uShow * (1.0 - smoothstep(uFog.x, uFog.y, length(p))));`;

  // bubbles, µm
  const bubbles = add(balls(scatter(touch ? 60 : 90, { unit: 1e-6, near: 500, far: 11000, size: [40, 420], from: -1.9, to: -3.6, seed: 4, room: 0.1 }).map((o) => ({ p: o.p, r: o.r, col: [1, 1, 1], phase: o.roll, swim: 1 })), ball({ body: clearBall, depthWrite: true })), 1e-6, (e) => band(e, -1.7, -2.1, -3.7, -4.1));
  bubbles.material.uniforms.uSwim.value = 30; bubbles.material.uniforms.uFog.value.set(1.5, 7);

  // ---- wine diamonds: prisms with slanted ends, µm
  const FACET = /* glsl */ `varying vec3 vP, vN; uniform float uShow;`, SOLID_V = 'uniform mat3 uRot; uniform float uK; varying vec3 vP, vN; void main() { vec4 q = modelMatrix * vec4(position, 1.0); vP = uRot * (q.xyz * uK) - vec3(0.0, 0.0, 1.0); vN = uRot * mat3(modelMatrix) * normal; gl_Position = projectionMatrix * vec4(vP, 1.0); }';
  const gem = new THREE.CylinderGeometry(1, 1, 2, 6, 1).toNonIndexed(), gp = gem.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i); gp.setXYZ(i, x * 0.5, y + 0.35 * x * Math.sign(y), z * 0.27); } gem.computeVertexNormals();
  for (const [i, o] of scatter(9, { unit: 1e-6, near: 90, far: 520, size: [38, 95], from: -2.8, to: -4.8, seed: 8, room: 0.13 }).entries()) {
    const m = new THREE.Mesh(gem, material({ side: THREE.DoubleSide, vertexShader: SOLID_V, fragmentShader: `${COMMON}${FACET}
      void main() { vec3 d = normalize(vP), n = normalize(vN); if (dot(n, d) > 0.0) n = -n; float f = 0.06 + 0.94 * pow(1.0 - dot(n, -d), 4.0); vec3 a = refract(d, n, 0.68), b = refract(d, n, 0.64); vec3 thru = vec3(light(normalize(a * vec3(-2.0, -2.0, 1.0))).r, light(normalize(mix(a, b, 0.5) * vec3(-2.0, -2.0, 1.0))).g, light(normalize(b * vec3(-2.0, -2.0, 1.0))).b);
        vec3 c = mix(thru * 0.95 + 0.05, light(reflect(d, n)) * 1.7 + 0.1, f) + vec3(1.0, 0.98, 0.92) * 1.8 * pow(max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5) - d))), 40.0); float l = length(vP); gl_FragColor = vec4(screen(c), uShow * 0.8 * (1.0 - smoothstep(1.6, 6.0, l)) * smoothstep(0.05, 0.25, l)); }` }));
    m.matrixAutoUpdate = false; m.matrix.makeBasis(...o.turn.map((v) => new THREE.Vector3(...v))).scale(new THREE.Vector3(o.r, o.r, o.r)).setPosition(...o.p); m.renderOrder = 1 + i * 0.01; add(m, 1e-6, (e) => band(e, -2.5, -3.0, -4.5, -5.0));
  }

  // ---- yeast, µm: a clear cell with its insides, some with a bud
  const cellMat = (inner) => material({ side: THREE.FrontSide, uniforms: { uCol: { value: new THREE.Color(...inner) }, uSolid: { value: 0.3 }, uSeed: { value: 0 } }, vertexShader: SOLID_V, fragmentShader: `${COMMON}${FACET} uniform vec3 uCol; uniform float uSolid, uSeed;
      void main() { vec3 d = normalize(vP), n = normalize(vN); float l = length(vP), face = max(0.0, dot(n, -d)), g = vn(n.xy * 9.0 + uSeed) + 0.6 * vn(n.yz * 21.0 + uSeed); n = normalize(n + 0.12 * (g - 0.8)); float rim = pow(1.0 - face, 2.2), lit = max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5))));
        vec3 c = uCol * (0.35 + 0.8 * lit) * (0.75 + 0.4 * g) + light(reflect(d, n)) * rim * 1.1 + vec3(1.0, 0.97, 0.85) * 0.55 * pow(max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5) - d))), 30.0); float fog = smoothstep(1.3, 5.0, l); c = mix(c, light(d), fog);
        gl_FragColor = vec4(screen(c), uShow * smoothstep(0.03, 0.25, l) * clamp(uSolid + 0.75 * rim, 0.0, 1.0) * (1.0 - 0.6 * fog)); }` });
  const globe = new THREE.SphereGeometry(1, low ? 24 : 48, low ? 16 : 32), yeast = (e) => band(e, -3.7, -4.3, -5.9, -6.4);
  for (const [i, o] of scatter(9, { unit: 1e-6, near: 8, far: 46, size: [2.6, 4.3], from: -4, to: -6.4, seed: 14, room: 0.12 }).entries()) {
    const part = (at, r, long, col, solid, order) => { const m = new THREE.Mesh(globe, cellMat(col)), c = at.reduce((s, v, k) => s.map((q, j) => q + o.turn[k][j] * v * o.r), [...o.p]); m.matrixAutoUpdate = false; m.matrix.makeBasis(...o.turn.map((v) => new THREE.Vector3(...v))).scale(new THREE.Vector3(r * o.r * long, r * o.r, r * o.r)).setPosition(...c); m.material.uniforms.uSolid.value = solid; m.material.uniforms.uSeed.value = 13.7 * i; m.renderOrder = 2 + i * 0.1 + order; add(m, 1e-6, yeast); };
    part([0.35, 0.1, 0], 0.42, 1, [0.45, 0.62, 0.32], 0.35, 0); part([-0.45, -0.1, 0.1], 0.26, 1, [0.95, 0.42, 0.3], 0.75, 0.01); part([-0.05, 0.45, -0.2], 0.12, 1.5, [1, 0.7, 0.25], 0.8, 0.02); part([0.0, -0.5, 0.25], 0.1, 1.6, [1, 0.7, 0.25], 0.8, 0.02);
    part([0, 0, 0], 1, 1.22, [0.9, 0.78, 0.46], 0.26, 0.05); if (i % 3 !== 1) part([1.42, 0.35, 0], 0.46, 1.1, [0.95, 0.83, 0.5], 0.4, 0.06);
  }

  // ---- tangles, nm
  const HUES = [[1, 0.52, 0.2], [0.95, 0.3, 0.5], [0.98, 0.78, 0.25], [0.45, 0.85, 0.5]];
  const coils = add(balls(tangles(touch ? 6 : 8, touch ? 170 : 230).map((o) => ({ p: o.p, r: 2.1 + 0.5 * Math.sin(o.i * 2.1), col: HUES[(o.coil + (o.i % 23 < 5 ? 1 : 0)) % 4], phase: o.coil * 0.31 + o.i * 0.004, swim: 1 })), ball()), 1e-9, (e) => band(e, -5.7, -6.3, -8.0, -8.5));
  coils.material.uniforms.uSwim.value = 1.6; coils.material.uniforms.uFog.value.set(1.2, 4.2);

  // ---- molecules, nm
  const PAINT = { O: [0.85, 0.02, 0.015], H: [0.9, 0.92, 0.95], C: [0.12, 0.13, 0.15] }, atoms = [], first = [];
  for (const [i, m] of molecules(low ? 2.0 : touch ? 2.5 : 3.0).entries()) for (const a of m.atoms) (i || a.el !== 'O' ? atoms : first).push({ p: a.p, r: RADIUS[a.el] * 0.92, col: m.kind === 'ethanol' && a.el === 'H' ? [1, 0.82, 0.35] : PAINT[a.el], phase: (i * 0.618) % 1, swim: i ? 1 : 0 });
  const liquid = add(balls(atoms, ball()), 1e-9, (e) => band(e, -8.5, -8.85, -9.45, -9.85)); liquid.material.uniforms.uSwim.value = 0.03;
  // the oxygen atom one goes into: its surface gives way to what it is made of
  const hull = add(balls(first, ball({ body: `float f = 1.0 - max(0.0, dot(n, -d)), lit = max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5)))); vec3 sky = light(reflect(d, n)), c = vCol * (0.05 + 0.75 * lit + 0.45 * sky) + sky * f * f * f * 0.5 + 0.7 * pow(max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5) - d))), 70.0); c = mix(light(d), c, min(1.0, uShow * 2.0)); gl_FragColor = vec4(screen(c), smoothstep(0.0, 1.0, uGlow + (1.0 - uGlow) * f * f * uShow));` })), 1e-9, (e) => band(e, -8.5, -8.85, -9.75, -10.15)); hull.renderOrder = 7;

  // ---- glowing dust: electrons, and the glare of the nucleus
  const DUST = (o) => material({ blending: THREE.AdditiveBlending, depthTest: false, uniforms: { uSize: { value: 1 }, uSoft: { value: 0 }, ...o.uniforms }, vertexShader: `attribute vec3 aCol; attribute vec2 aSeed; uniform mat3 uRot; uniform float uK, uPx, uTime, uSize, uSoft; varying vec3 vCol;
      float h(float n) { return fract(sin(n * 91.17) * 43758.5453); }
      void main() { float beat = floor(uTime * (1.2 + aSeed.x) + aSeed.y * 40.0), f = fract(uTime * (1.2 + aSeed.x) + aSeed.y * 40.0), a = 6.28318 * h(beat + aSeed.y * 13.0); vec3 q = position; if (uSoft < 0.5) q = vec3(q.x * cos(a) - q.y * sin(a) * 0.25, q.y * cos(a * 0.25) + 0.25 * q.x * sin(a), q.z);
        vec3 p = uRot * (q * uK) - vec3(0.0, 0.0, 1.0); float d = length(p); gl_Position = projectionMatrix * vec4(p, 1.0); gl_PointSize = min(uSoft > 0.5 ? uPx * uSize * uK / d : clamp(uPx * 0.0055 / d, 1.5, 14.0), 500.0);
        vCol = aCol * (uSoft > 0.5 ? 1.0 : (0.35 + 0.65 * sin(3.14159 * f)) * min(1.0, 1.3 / d)) * smoothstep(0.02, 0.2, d); if (p.z > -0.01) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }`,
    fragmentShader: `${COMMON} varying vec3 vCol; uniform float uShow, uSoft; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = uSoft > 0.5 ? pow(1.0 - r, 2.0) * 0.014 : pow(1.0 - r, 1.5); gl_FragColor = vec4(vCol * a * uShow, 1.0); }` });
  const SHELL = [[0.75, 0.9, 1], [0.15, 0.85, 1], [0.95, 0.25, 0.85]];
  const dust = (list, mat) => { const g = new THREE.BufferGeometry(), R = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }; g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((o) => o.p), 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(list.flatMap((o) => SHELL[o.shell]), 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(list.flatMap((_, i) => [R(i, 1), R(i, 2)]), 2)); return new THREE.Points(g, mat); };
  const cloud = electrons(low || touch ? 5000 : 9000), orbit = (e) => band(e, -9.45, -9.95, -13.2, -13.9);
  add(dust(cloud.filter((o) => o.shell), DUST({})), 1e-10, orbit).renderOrder = 8; add(dust(cloud.filter((o) => !o.shell).concat(electrons(6000, 31).filter((o) => !o.shell)), DUST({})), 1e-10, (e) => band(e, -10.3, -11.3, -13.2, -13.9)).renderOrder = 8;
  add(dust(cloud.filter((o) => o.shell).slice(0, 260), DUST({ uniforms: { uSoft: { value: 1 }, uSize: { value: 0.5 } } })), 1e-10, (e) => band(e, -9.45, -9.95, -10.8, -11.4)).renderOrder = 8;

  const glare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material({ blending: THREE.AdditiveBlending, depthTest: false, uniforms: { uR: { value: 0.1 }, uCol: { value: new THREE.Color(1, 0.55, 0.25) } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `${COMMON} varying vec2 vP; uniform float uR, uShow; uniform vec3 uCol; void main() { float r = length(vP * uLens) / uR; float s = exp(-r * r * 5.0) + 0.1 / (1.0 + 9.0 * r * r); gl_FragColor = vec4(uCol * s * uShow * smoothstep(9.0, 2.0, r), 1.0); }` })); glare.renderOrder = 13; glare.frustumCulled = false; scene.add(glare);

  // ---- the nucleus, fm
  const core = nucleus(), WARM = [1, 0.12, 0.02], COOL = [0.03, 0.16, 0.85];
  const nucleons = add(balls(core.slice(1).map((o, i) => ({ p: o.p, r: NUCLEON * 0.98, col: o.proton ? WARM : COOL, phase: i * 0.137, swim: 1 })), ball()), 1e-15, (e) => band(e, -11.8, -12.6, -14.55, -14.95)); Object.assign(nucleons.material.uniforms.uSwim, { value: 0.13 }); nucleons.material.uniforms.uGlow.value = 0.75; nucleons.material.uniforms.uFog.value.set(6, 30); nucleons.renderOrder = 10;
  const shellP = add(balls([{ p: [0, 0, 0], r: NUCLEON, col: WARM, swim: 0 }], ball({ body: 'float f = 1.0 - max(0.0, dot(n, -d)), lit = max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5)))); vec3 c = vCol * (0.4 + 0.9 * lit + 1.1 * f * f) + 0.7 * pow(max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5) - d))), 50.0); gl_FragColor = vec4(screen(c), mix(f * f * f * 0.8, 1.0, uGlow) * uShow);' })), 1e-15, (e) => band(e, -11.8, -12.6, -14.7, -15.0)); shellP.renderOrder = 11;

  // ---- inside the proton: three quarks, what holds them together, and in the middle a light
  const quark = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material({ blending: THREE.AdditiveBlending, depthTest: false, uniforms: { uQ: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uSpark: { value: 0 } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `${COMMON} varying vec2 vP; uniform mat3 uRot; uniform float uK, uShow, uSpark; uniform vec3 uQ[3];
      float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      float tube(vec3 p, vec3 b) { float t = clamp(dot(p, b) / dot(b, b), 0.0, 1.0); return length(p - b * t); }
      void main() { vec3 d = normalize(vec3(vP * uLens, -1.0)) * uRot, o = vec3(0.0, 0.0, 1.0) * uRot / uK; float b = dot(o, d), h = b * b - dot(o, o) + ${(NUCLEON ** 2).toFixed(4)}; if (h <= 0.0) discard; h = sqrt(h); float t0 = max(0.0, -b - h), t1 = -b + h, dt = (t1 - t0) / STEPS; if (t1 <= 0.0) discard;
        vec3 sum = vec3(0.0); float t = t0 + dt * h21(gl_FragCoord.xy + fract(uTime) * 61.0);
        for (int i = 0; i < int(STEPS); i++) { vec3 p = o + d * t; t += dt; float r = length(p) / ${NUCLEON}, edge = 1.0 - smoothstep(0.55, 1.0, r), n = n3(p * 7.0 + vec3(0.0, uTime * 0.9, 0.3 * uTime)), m = n3(p * 13.0 - uTime * 0.7); float foam = pow(max(0.0, n * 0.65 + m * 0.5 - 0.5), 2.0) * 3.0;
          vec3 c = mix(vec3(0.5, 0.08, 0.6), vec3(1.0, 0.35, 0.1), m) * foam * edge; float g = 0.0;
          for (int k = 0; k < 3; k++) { vec3 col = k == 0 ? vec3(1.0, 0.12, 0.08) : k == 1 ? vec3(0.12, 1.0, 0.25) : vec3(0.15, 0.35, 1.0); vec3 q = p - uQ[k]; c += col * (0.10 / (0.004 + 14.0 * dot(q, q) * dot(q, q) * 14.0 + 1.2 * dot(q, q))) * edge; g += exp(-pow(tube(p + 0.05 * (vec3(n, m, n) - 0.5), uQ[k]) * 17.0, 2.0)); }
          c += vec3(1.0, 0.8, 0.45) * g * (0.8 + 0.8 * m) * edge; sum += c * dt; }
        gl_FragColor = vec4((1.0 - exp(-sum * 1.7)) * uShow, 1.0); }`.replaceAll('STEPS', low ? '14.0' : touch ? '22.0' : '30.0') })), 1e-15, (e) => band(e, -13.9, -14.6, -15.2, -16.0)); quark.renderOrder = 12;

  const rot = shared.uRot.value;
  return {
    // e: log10 of the distance in metres; alpha: how much of what is behind the wine it hides; turn: the visitor's own look around
    render({ e, alpha, t, yaw = 0, pitch = 0 }) {
      renderer.getSize(size); const wide = size.x / Math.max(1, size.y), tall = Math.tan(THREE.MathUtils.degToRad(wide < 1 ? 37 : 30)); camera.fov = wide < 1 ? 74 : 60; camera.aspect = wide; camera.updateProjectionMatrix();
      shared.uLens.value.set(tall * wide, tall); shared.uPx.value = renderer.getDrawingBufferSize(size).y / 2 / tall; shared.uTime.value = t % 3600; shared.uZoom.value = -e * Math.log2(10) + 100; tint(e, 1, shared.uBright.value); tint(e, 2, shared.uDeep.value);
      rot.set(...gaze(e, yaw, pitch).flat());
      back.material.uniforms.uAlpha.value = alpha; back.visible = alpha > 0.002; back.material.uniforms.uHaze.value = 1 + 0.6 * band(e, -6, -8, -9, -10);
      const P = camera.projectionMatrix.elements;
      for (const l of levels) { const k = l.show(e) * (e > -12 ? alpha : 1); l.object.visible = k > 0.002; if (!l.object.visible) continue; l.u.uShow.value = k; l.u.uK.value = l.unit / 10 ** e; l.u.projectionZ?.value.set(P[10], P[14]); }
      // the molecules thin out in the distance where there are no more of them
      liquid.material.uniforms.uFog.value.set(...[0.9, Math.min(3.6, 1 + 2.4e-9 / 10 ** e)]); hull.material.uniforms.uGlow.value = 1 - smooth(9.3, 9.6, -e); hull.material.depthWrite = hull.material.uniforms.uGlow.value > 0.5;
      shellP.material.uniforms.uGlow.value = 1 - smooth(13.95, 14.35, -e);
      const u = glare.material.uniforms; u.uShow.value = band(e, -9.9, -10.8, -13.1, -13.9); u.uR.value = 0.03 + 0.35 * smooth(11, 14, -e); glare.visible = u.uShow.value > 0.002;
      if (quark.visible) quark.material.uniforms.uQ.value.forEach((q, i) => { const a = i * 2.0944 + 0.5 * t, r = 0.44 + 0.07 * Math.sin(1.7 * t + i * 2); q.set(r * Math.cos(a), r * Math.sin(a) * Math.cos(0.3 * t + i), r * Math.sin(a) * Math.sin(0.3 * t + i) + 0.12 * Math.sin(t + i)); });
      const auto = renderer.autoClear, sh = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.setRenderTarget(null); renderer.autoClear = false; if (alpha >= 1) renderer.clear(); else renderer.clearDepth();
      renderer.render(scene, camera); renderer.autoClear = auto; renderer.shadowMap.enabled = sh;
    },
    dispose() { scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); },
  };
}
