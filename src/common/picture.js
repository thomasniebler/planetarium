// The picture of the space views, between the layers that are drawn (sky, planets, ship) and the screen.
//
// Every layer is drawn into one HDR target instead of straight to the screen. The target is encoded like the screen
// (sRGB) but open at the top: a shader writes the same colours as always, blending adds up as it always did, and what
// goes beyond 1 is kept instead of cut off. This pass then makes the light linear and
//  - spreads what is brighter than white over its surroundings, as every lens and eye does (bloom: a chain of ever
//    smaller pictures, down by 13 taps, up again by a tent, so that nothing shimmers and nothing looks square);
//  - draws the glare of the Sun: spikes and faint ghosts. How much of the Sun can be seen is read from the chain itself,
//    so a planet or the ship in front of it puts it out;
//  - rolls bright colours off towards white. Up to KNEE they stay exactly as they were written;
//  - adds a grain of half a step against banding in dark gradients.
//
// Low quality and headsets do without: they draw to the screen as before, and values above 1 are cut off there.
import * as THREE from 'three';

export const KNEE = 0.6;                 // linear light; 0.8 as a screen value
const LEVELS = 7;                        // each half the size of the one before
const WEIGHTS = [0.30, 0.24, 0.17, 0.12, 0.08, 0.055, 0.035];       // how the spread light is shared out: narrow to wide

// 1 while layers are drawn into the HDR target, else 0. For shaders that shine brighter than white where that is kept.
// used: whether the space views are drawn that way at all just now, for whoever sets things up before the first layer.
export const HDR = { value: 0, used: false };

// what the screen shows for linear light x (one channel, the brightest): the curve of the shader below, for tests
export const rollOff = (x) => (x <= KNEE ? x : KNEE + (1 - KNEE) * (1 - Math.exp(-(x - KNEE) / (1 - KNEE))));

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const CODE = /* glsl */`
  // (above 1 the screen's curve goes on as a straight line: there light that adds up adds up as light does)
  vec3 toLight(vec3 c) { c = max(c, 0.0); vec3 over = max(c - 1.0, 0.0); c = min(c, 1.0); return over * 2.275 + mix(pow(c * 0.9478672986 + 0.0521327014, vec3(2.4)), c * 0.0773993808, vec3(lessThanEqual(c, vec3(0.04045)))); }
  vec3 toScreen(vec3 c) { c = max(c, 0.0); return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }`;

export function createPicture(renderer, { samples = 4 } = {}) {
  let rt = null, chain = [];
  const size = new THREE.Vector2(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; scene.add(quad);
  const pass = (uniforms, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });

  // the first step down: light instead of screen values, and only what is brighter than a sunlit white wall counts in full
  const first = pass({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uMost: { value: 40 } }, /* glsl */`
    uniform sampler2D t; uniform vec2 uPx; uniform float uMost; varying vec2 vUv; ${CODE}
    vec3 at(vec2 o) {
      vec3 c = toLight(texture2D(t, vUv + o * uPx).rgb);
      float m = max(c.r, max(c.g, c.b)); if (m > uMost) { c *= uMost / m; m = uMost; }
      return c * (0.03 + 0.97 * smoothstep(0.7, 1.6, m));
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

  const u = {
    t: { value: null }, tGlow: { value: null }, tSmall: { value: null },
    uSun: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },      // where the Sun stands (0..1), its radius as a share of the height, 1: it is in front of the camera
    uSunCol: { value: new THREE.Color(1, 0.95, 0.86) },
    uAspect: { value: 1 }, uK: { value: 1 }, uGlow: { value: 0.55 }, uTime: { value: 0 }, uFlare: { value: 1 },
  };
  const last = pass(u, /* glsl */`
    uniform sampler2D t, tGlow, tSmall; uniform vec4 uSun; uniform vec3 uSunCol; uniform float uAspect, uK, uGlow, uTime, uFlare; varying vec2 vUv; ${CODE}
    float ring(vec2 p, float r, float w) { float d = (length(p) - r) / w; return exp(-d * d); }
    void main() {
      vec3 c = toLight(texture2D(t, vUv).rgb);
      vec3 glow = texture2D(tGlow, vUv).rgb;
      c += glow * uGlow * uK;
      if (uSun.w > 0.0 && uFlare * uK > 0.0) {
        vec2 off = max(abs(uSun.xy - 0.5) - 0.5, 0.0);
        float seen = smoothstep(0.4, 5.0, max(texture2D(tSmall, clamp(uSun.xy, 0.0, 1.0)).r, 0.0)) * smoothstep(0.02, 0.0, max(off.x, off.y));
        seen *= smoothstep(0.12, 0.03, uSun.z) * uSun.w * uFlare * uK;       // (close to the Sun itself: a filter, no glare)
        if (seen > 0.001) {
          vec2 asp = vec2(uAspect, 1.0), d = (vUv - uSun.xy) * asp; float r = length(d) + 1e-5, a = atan(d.y, d.x);
          float spikes = pow(abs(cos(a * 3.0 + 0.35)), 90.0) + 0.45 * pow(abs(cos(a * 3.0 + 0.87)), 160.0);     // a six-bladed aperture
          float fine = 0.75 + 0.25 * sin(a * 47.0) * sin(a * 31.0 + 1.7);
          vec3 g = uSunCol * (spikes * exp(-r * 15.0) * 0.4 + exp(-r * 16.0) * fine * 0.28 + 0.010 / (0.02 + r * r * 14.0) * 0.4);
          // ghosts: reflections between the lenses, along the line through the middle of the picture
          vec2 q = (uSun.xy - 0.5) * asp, p = (vUv - 0.5) * asp; float edge = smoothstep(0.03, 0.25, length(q));
          g += edge * 0.020 * (vec3(0.5, 0.8, 1.0) * smoothstep(0.085, 0.07, length(p + q * 0.62)) + vec3(1.0, 0.75, 0.4) * smoothstep(0.045, 0.035, length(p + q * 0.31))
             + vec3(0.6, 1.0, 0.7) * smoothstep(0.03, 0.022, length(p - q * 0.42)) + vec3(0.9, 0.6, 1.0) * ring(p + q * 1.15, 0.15, 0.012));
          c += g * seen;
        }
      }
      float m = max(c.r, max(c.g, c.b));
      if (m > ${KNEE}) {
        float s = ${KNEE} + ${1 - KNEE} * (1.0 - exp(-(m - ${KNEE}) / ${1 - KNEE}));
        // the colour is kept, but whatever is many times brighter than white loses it, on film and in the eye
        vec3 soft = mix(c / m, vec3(1.0), 1.0 - exp(-max(m - 1.6, 0.0) * 0.16)) * s;
        c = mix(min(c, vec3(1.0)), soft, uK);
      }
      c = toScreen(c);
      c += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`);

  function fit() {
    renderer.getDrawingBufferSize(size);
    if (rt && rt.width === size.x && rt.height === size.y) return;
    free();
    rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples, colorSpace: THREE.SRGBColorSpace });
    // three writes plain linear light into its targets; one that counts as a headset's is encoded like the screen instead
    rt.isXRRenderTarget = true;
    let w = size.x, h = size.y;
    for (let k = 0; k < LEVELS && Math.min(w, h) > 4; k++) {
      w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
      chain.push(new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
    }
  }
  function free() { rt?.dispose(); for (const c of chain) c.dispose(); rt = null; chain = []; }
  function draw(mat, to) { quad.material = mat; renderer.setRenderTarget(to); renderer.render(scene, cam); }

  return {
    uniforms: u,
    get on() { return HDR.value === 1; },
    // from here on every layer goes into the HDR target, until end()
    begin() { fit(); renderer.setRenderTarget(rt); HDR.value = 1; },
    // again, after something in between has drawn elsewhere (textures being made)
    bind() { if (HDR.value) renderer.setRenderTarget(rt); },
    // k: share of this pass (0: the picture as it was drawn); glow: how much light is spread; most: what counts at most
    // (thousands of points on top of each other, a galaxy's core, would outshine everything); sun: { x, y, r, front }, see uSun
    end({ k = 1, glow = 0.55, most = 40, sun = null, time = 0 } = {}) {
      HDR.value = 0; first.uniforms.uMost.value = most; u.uGlow.value = glow;
      const auto = renderer.autoClear; renderer.autoClear = false;
      let from = rt.texture, w = rt.width, h = rt.height;
      chain.forEach((c, i) => { const m = i ? down : first; m.uniforms.t.value = from; m.uniforms.uPx.value.set(1 / w, 1 / h); draw(m, c); from = c.texture; w = c.width; h = c.height; });
      for (let i = chain.length - 1; i > 0; i--) {
        const c = chain[i];
        up.uniforms.t.value = c.texture; up.uniforms.uPx.value.set(1 / c.width, 1 / c.height);
        up.uniforms.uK.value = WEIGHTS[i] / WEIGHTS[i - 1]; draw(up, chain[i - 1]);
      }
      u.t.value = rt.texture; u.tGlow.value = chain[0].texture; u.tSmall.value = chain[Math.min(1, chain.length - 1)].texture;
      u.uAspect.value = rt.width / rt.height; u.uK.value = k; u.uTime.value = time % 61;
      if (sun) u.uSun.value.set(sun.x, sun.y, sun.r, sun.front ? 1 : 0); else u.uSun.value.w = 0;
      draw(last, null);
      renderer.autoClear = auto;
    },
    free,       // gives the memory back; the next begin() takes it again
    dispose() { free(); for (const m of [first, down, up, last]) m.dispose(); quad.geometry.dispose(); },
  };
}
