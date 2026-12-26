// Light spread over its surroundings, as every lens and eye does (bloom): what is brighter than white goes down a chain of ever
// smaller pictures (13 taps) and up again (a tent), so that nothing shimmers and nothing looks square. For the space views
// (picture.js) and the ground (surface/post.js).
import * as THREE from 'three';

const LEVELS = 7;                        // each half the size of the one before
const WEIGHTS = [0.30, 0.24, 0.17, 0.12, 0.08, 0.055, 0.035];       // how the spread light is shared out: narrow to wide
export const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// read: GLSL with vec3 lightOf(vec3 c), linear light from what the texture holds; from..to: brightness from which it begins to
// spread and from which it does so in full
export function createGlow(renderer, { read = 'vec3 lightOf(vec3 c) { return c; }', from = 0.7, to = 1.6 } = {}) {
  let chain = [], fw = 0, fh = 0;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; scene.add(quad);
  const pass = (uniforms, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });

  // the first step down: light instead of screen values, and only what is brighter than a sunlit white wall counts in full
  const first = pass({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uMost: { value: 40 } }, /* glsl */`
    uniform sampler2D t; uniform vec2 uPx; uniform float uMost; varying vec2 vUv; ${read}
    vec3 at(vec2 o) {
      vec3 c = lightOf(texture2D(t, vUv + o * uPx).rgb);
      c = mix(vec3(0.0), min(c, vec3(6e4)), greaterThan(c, vec3(0.0)));        // one broken pixel (below zero, not a number) must not spoil its surroundings
      float m = max(c.r, max(c.g, c.b)); if (m > uMost) { c *= uMost / m; m = uMost; }
      return c * (0.03 + 0.97 * smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, m));
    }
    void main() {       // four by four pixels, weighted so that a single star does not flicker while it crosses them
      vec3 a = at(vec2(-1.0, -1.0)), b = at(vec2(1.0, -1.0)), c = at(vec2(-1.0, 1.0)), d = at(vec2(1.0, 1.0)), e = at(vec2(0.0));
      gl_FragColor = vec4((a + b + c + d) * 0.2 + e * 0.2, 1.0);
    }`);
  const down = pass({ t: { value: null }, uPx: { value: new THREE.Vector2() } }, /* glsl */`
    uniform sampler2D t; uniform vec2 uPx; varying vec2 vUv;
    vec3 at(float x, float y) { return texture2D(t, vUv + vec2(x, y) * uPx).rgb; }
    void main() {
      vec3 c = at(0.0, 0.0) * 0.125;
      c += (at(-2.0, 2.0) + at(2.0, 2.0) + at(-2.0, -2.0) + at(2.0, -2.0)) * 0.03125;
      c += (at(0.0, 2.0) + at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0)) * 0.0625;
      c += (at(-1.0, 1.0) + at(1.0, 1.0) + at(-1.0, -1.0) + at(1.0, -1.0)) * 0.125;
      gl_FragColor = vec4(c, 1.0);
    }`);
  // one step up: the smaller picture, softened, on top of the next larger one
  const up = pass({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } }, /* glsl */`
    uniform sampler2D t; uniform vec2 uPx; uniform float uK; varying vec2 vUv;
    vec3 at(float x, float y) { return texture2D(t, vUv + vec2(x, y) * uPx).rgb; }
    void main() {
      vec3 c = at(0.0, 0.0) * 4.0 + (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 2.0 + at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0);
      gl_FragColor = vec4(c / 16.0 * uK, 1.0);
    }`, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

  function fit(w, h) {
    if (fw === w && fh === h) return;
    free(); fw = w; fh = h;
    for (let k = 0; k < LEVELS && Math.min(w, h) > 4; k++) {
      w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
      chain.push(new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
    }
  }
  function free() { for (const c of chain) c.dispose(); chain = []; fw = fh = 0; }
  function draw(mat, to) { quad.material = mat; renderer.setRenderTarget(to); renderer.render(scene, cam); }
  return {
    // from texture (w × h pixels); most: what counts at most. Leaves the render target changed.
    render(texture, w, h, most = 40) {
      fit(w, h); first.uniforms.uMost.value = most;
      const auto = renderer.autoClear; renderer.autoClear = false;
      let source = texture;
      chain.forEach((c, i) => { const m = i ? down : first; m.uniforms.t.value = source; m.uniforms.uPx.value.set(1 / w, 1 / h); draw(m, c); source = c.texture; w = c.width; h = c.height; });
      for (let i = chain.length - 1; i > 0; i--) {
        const c = chain[i];
        up.uniforms.t.value = c.texture; up.uniforms.uPx.value.set(1 / c.width, 1 / c.height);
        up.uniforms.uK.value = WEIGHTS[i] / WEIGHTS[i - 1]; draw(up, chain[i - 1]);
      }
      renderer.autoClear = auto;
    },
    get wide() { return chain[0].texture; }, get small() { return chain[Math.min(1, chain.length - 1)].texture; },
    free,
    dispose() { free(); for (const m of [first, down, up]) m.dispose(); quad.geometry.dispose(); },
  };
}
