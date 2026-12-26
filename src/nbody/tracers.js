// The stars one sees: hundreds of thousands, without mass, moved on the graphics card. For each one a fragment shader walks
// through the tree of everything that has mass (tree.js), as the worker has built it for this step.
//
// Textures: place (xyz, kind + 8 · galaxy), speed (xyz, how crowded it is there), pull (xyz, density).
// A step is spread over as many pictures as the graphics card needs, some rows at a time: no picture waits for it.
import * as THREE from 'three';
import { G } from '../galaxy/units.js';
import { DT, EPS } from './pair.js';

const NODES = 1024, WIDTH = 512;
const VERT = 'in vec3 position; void main(){ gl_Position = vec4(position, 1.0); }';
const HEAD = 'precision highp float; precision highp int; precision highp sampler2D;\n';
const PULL = `${HEAD}
  uniform sampler2D tA, tB, tPlace; uniform int uNodes; uniform float uEps2, uG;
  layout(location = 0) out vec4 pull;
  void main(){
    vec3 p = texelFetch(tPlace, ivec2(gl_FragCoord.xy), 0).xyz, a = vec3(0.0); float rho = 0.0;
    // coarser than among the particles with mass (0.6 of the squared distance): nothing builds on these
    for (int i = 0, k = 0; i < uNodes && k < 6000; k++) {
      ivec2 c = ivec2(i % ${NODES}, i / ${NODES}); vec4 b = texelFetch(tB, c, 0), n = texelFetch(tA, c, 0);
      vec3 d = n.xyz - p; float d2 = dot(d, d);
      if (d2 > 0.6 * b.x) {
        float i2 = 1.0 / (d2 + uEps2); a += d * (n.w * i2 * sqrt(i2));
        if (b.z > 0.5 && d2 < 1.0) rho += n.w * (1.0 - d2) * (1.0 - d2);   // stars and gas within 1 kpc
        i = int(b.y);
      } else i++;
    }
    pull = vec4(a * uG, rho);
  }`;
const MOVE = `${HEAD}
  uniform sampler2D tPlace, tSpeed, tPull; uniform float uKick, uDrift, uSet;
  layout(location = 0) out vec4 place; layout(location = 1) out vec4 speed;
  void main(){
    ivec2 c = ivec2(gl_FragCoord.xy); vec4 x = texelFetch(tPlace, c, 0), v = texelFetch(tSpeed, c, 0), a = texelFetch(tPull, c, 0);
    v.xyz += a.xyz * uKick; x.xyz += v.xyz * uDrift;
    v.w = uSet > 0.5 ? a.w : mix(v.w, a.w, 0.04);          // (a mean over about 25 steps)
    place = x; speed = v;
  }`;

export function canTrace(renderer) { return !!renderer.getContext().getExtension('EXT_color_buffer_float'); }

export function createTracers(renderer, stars, nodeCap) {
  const n = stars.type.length, H = Math.ceil(n / WIDTH), NH = Math.ceil(nodeCap / NODES);
  const opts = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
  const data = (w, h, array = new Float32Array(4 * w * h)) => { const t = new THREE.DataTexture(array, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const x0 = new Float32Array(4 * WIDTH * H), v0 = new Float32Array(4 * WIDTH * H);
  for (let i = 0; i < n; i++) { x0.set([stars.pos[3 * i], stars.pos[3 * i + 1], stars.pos[3 * i + 2], stars.type[i] + 8 * stars.gal[i]], 4 * i); v0.set(stars.vel.subarray(3 * i, 3 * i + 3), 4 * i); }
  const from = { x: data(WIDTH, H, x0), v: data(WIDTH, H, v0) }, A = data(NODES, NH), B = data(NODES, NH);
  let now = new THREE.WebGLRenderTarget(WIDTH, H, { ...opts, count: 2 }), next = new THREE.WebGLRenderTarget(WIDTH, H, { ...opts, count: 2 }), fresh = true;
  const acc = new THREE.WebGLRenderTarget(WIDTH, H, opts);
  const material = (frag, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const pullMat = material(PULL, { tA: { value: A }, tB: { value: B }, tPlace: { value: from.x }, uNodes: { value: 0 }, uEps2: { value: EPS * EPS }, uG: { value: G } });
  const moveMat = material(MOVE, { tPlace: { value: from.x }, tSpeed: { value: from.v }, tPull: { value: acc.texture }, uKick: { value: 0 }, uDrift: { value: 0 }, uSet: { value: 0 } });
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), pullMat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), eye = new THREE.Camera(); scene.add(quad);

  // the page's renderer is borrowed: everything is put back as it was
  const wasScissor = new THREE.Vector4(), wasViewport = new THREE.Vector4();
  function draw(material, target, y = 0, rows = H) {
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, xr: renderer.xr.enabled, tone: renderer.toneMapping, scissor: renderer.getScissorTest() };
    renderer.getScissor(wasScissor); renderer.getViewport(wasViewport);
    renderer.autoClear = false; renderer.xr.enabled = false; renderer.toneMapping = THREE.NoToneMapping;
    target.viewport.set(0, 0, WIDTH, H); target.scissor.set(0, y, WIDTH, rows); target.scissorTest = true;
    quad.material = material; renderer.setRenderTarget(target); renderer.render(scene, eye);
    renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.xr.enabled = was.xr; renderer.toneMapping = was.tone;
    renderer.setViewport(wasViewport); renderer.setScissor(wasScissor); renderer.setScissorTest(was.scissor);
  }
  let row = H;
  const place = () => (fresh ? from.x : now.textures[0]), speed = () => (fresh ? from.v : now.textures[1]);
  return {
    n, rows: H, width: WIDTH,
    get place() { return place(); }, get speed() { return speed(); }, nodesA: A, nodesB: B,
    get working() { return row < H; },
    // the particles with mass as they are at the stars' present moment
    load(nodesA, nodesB, count) { A.image.data = nodesA; B.image.data = nodesB; A.needsUpdate = B.needsUpdate = true; pullMat.uniforms.uNodes.value = count; row = 0; },
    // some more rows; true once the stars have taken their step
    work(rows) {
      const k = Math.min(rows, H - row);
      pullMat.uniforms.tPlace.value = place(); draw(pullMat, acc, row, k); row += k;
      if (row < H) return false;
      const u = moveMat.uniforms;
      u.tPlace.value = place(); u.tSpeed.value = speed();
      u.uKick.value = fresh ? DT / 2 : DT; u.uDrift.value = DT; u.uSet.value = fresh ? 1 : 0;      // (speeds are half a step behind the places)
      draw(moveMat, next); [now, next] = [next, now]; fresh = false;
      return true;
    },
    dispose() { [now, next, acc, from.x, from.v, A, B, pullMat, moveMat, quad.geometry].forEach((d) => d.dispose()); },
  };
}
