// A steady picture while the ground goes by. Seen from the air a town, a wood or a scree is made of things smaller than a
// pixel, and four samples a pixel (MSAA) catch now this one, now that one: it flickers. So every picture is taken a
// fraction of a pixel beside the last one and laid over those before it, each moved to where its piece of ground is now
// (temporal antialiasing). How far a place has moved follows from its depth and from the way the camera went; what moves
// by itself, or was hidden a moment ago, is told by its colour, which then lies outside of what is around it now, and
// starts afresh. Works on the finished picture (post.js), in the screen's own values, as an eye would judge it.
import * as THREE from 'three';

export const PLACES = 8;                  // the places within a pixel, one after the other
const SHARPEN = 0.7;
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
// where in the pixel picture n is taken, -0.5..0.5, to the right and down
export const placeIn = (n) => [halton(n % PLACES + 1, 2) - 0.5, halton(n % PLACES + 1, 3) - 0.5];

const V = new THREE.Vector3(), R = new THREE.Matrix4();
// From a way (metres, axes of the scene) seen from the eye now to a place in the picture before: view and projection of
// then, moved by the way the eye has gone. Worked out here, where numbers are long enough for places far from the middle.
export function backThen(out, before, eye) {
  V.subVectors(eye, before.eye);
  R.copy(before.turn).invert(); return out.copy(R).multiply(new THREE.Matrix4().makeTranslation(V)).premultiply(before.projection);
}

// post: the uniforms of post.js; VIEWW: its GLSL for depths
export function createSteady(renderer, post, VIEWW) {
  const make = () => { const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.isXRRenderTarget = true; return t; };      // (that is how three is told to encode for the screen, see picture.js)
  let rts = null, n = 0, known = false, offset = [0, 0];
  const before = { eye: new THREE.Vector3(), turn: new THREE.Matrix4(), projection: new THREE.Matrix4() }, now = { eye: new THREE.Vector3(), turn: new THREE.Matrix4(), projection: new THREE.Matrix4() };
  const u = {
    tNow: { value: null }, tOld: { value: null }, tDepth: post.tDepth, uLogF: post.uLogF, uLogDepth: post.uLogDepth, uNear: post.uNear, uFar: post.uFar, uCamRot: post.uCamRot,
    uPx: { value: new THREE.Vector2() }, uOff: { value: new THREE.Vector2() }, uUnproject: { value: new THREE.Matrix4() }, uBack: { value: new THREE.Matrix4() }, uKnown: { value: 0 },
  };
  const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', plain = { depthTest: false, depthWrite: false, toneMapped: false };
  const mix = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, ...plain, fragmentShader: /* glsl */`
    uniform sampler2D tNow, tOld, tDepth; uniform mat4 uUnproject, uBack; uniform mat3 uCamRot; uniform vec2 uPx, uOff; uniform float uKnown, uLogF, uLogDepth, uNear, uFar; varying vec2 vUv;
    ${VIEWW}
    vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
    vec3 toRGB(vec3 y) { return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
    // the old picture between its pixels, by a curve that keeps it sharp (Catmull-Rom in five looks); a straight mean
    // would blur it a little more with every picture
    vec3 old(vec2 uv) {
      vec2 p = uv / uPx, c = floor(p - 0.5) + 0.5, f = p - c;
      vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
      vec2 w12 = w1 + w2, t0 = (c - 1.0) * uPx, t3 = (c + 2.0) * uPx, t12 = (c + w2 / w12) * uPx;
      vec4 s = vec4(texture2D(tOld, vec2(t12.x, t0.y)).rgb, 1.0) * (w12.x * w0.y) + vec4(texture2D(tOld, vec2(t0.x, t12.y)).rgb, 1.0) * (w0.x * w12.y)
        + vec4(texture2D(tOld, t12).rgb, 1.0) * (w12.x * w12.y) + vec4(texture2D(tOld, vec2(t3.x, t12.y)).rgb, 1.0) * (w3.x * w12.y) + vec4(texture2D(tOld, vec2(t12.x, t3.y)).rgb, 1.0) * (w12.x * w3.y);
      return max(s.rgb / s.a, 0.0);
    }
    void main() {
      // what is here now: the pixels around, by how near to the middle of this one they were taken; and how much they differ
      vec3 sum = vec3(0.0), m = vec3(0.0), m2 = vec3(0.0); float ws = 0.0, near = 1.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j)); vec3 c = toY(texture2D(tNow, vUv + o * uPx).rgb);
        vec2 d = o + uOff; float w = exp(-3.5 * dot(d, d)); sum += c * w; ws += w; m += c; m2 += c * c;
        near = min(near, texture2D(tDepth, vUv + o * uPx).x);        // (along an edge the nearer thing decides, or its rim would be left behind)
      }
      vec3 c = sum / ws; m /= 9.0; vec3 dev = sqrt(max(m2 / 9.0 - m * m, 0.0));
      vec4 v = uUnproject * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 d = v.xyz / -v.z;      // (v.w: see post.js)
      vec4 q = near < 1.0 ? uBack * vec4(uCamRot * d * viewW(near), 1.0) : uBack * vec4(uCamRot * d, 0.0);
      vec2 uv = q.xy / q.w * 0.5 + 0.5; float k = uKnown;
      if (q.w <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) k = 0.0;
      if (k > 0.0) {
        // (as long as the view hardly moves, more pictures count, or it would tremble with the places in the pixel)
        float calm = 1.0 - smoothstep(0.0, 1.0, length((uv - vUv) / uPx));
        vec3 h = toY(old(uv)), e = mix(1.25, 2.5, calm) * dev + 0.004, a = abs(h - m) / e; float far = max(a.x, max(a.y, a.z));
        if (far > 1.0) h = m + (h - m) / far;                       // no other colours than there are around here now
        c = mix(h, c, mix(0.1, 0.05, calm));
      }
      gl_FragColor = vec4(clamp(toRGB(c), 0.0, 1.0), 1.0);
    }` });
  const show = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, uPx: u.uPx, uFade: post.uFade, uTime: post.uTime }, vertexShader: VERT, ...plain, transparent: true, fragmentShader: /* glsl */`
    uniform sampler2D t; uniform vec2 uPx; uniform float uFade, uTime; varying vec2 vUv;
    void main() {       // the mean of many pictures is soft: some of the sharpness back, but nothing brighter or darker than what is next to it
      vec3 c = texture2D(t, vUv).rgb, a = texture2D(t, vUv + vec2(uPx.x, 0.0)).rgb, b = texture2D(t, vUv - vec2(uPx.x, 0.0)).rgb, d = texture2D(t, vUv + vec2(0.0, uPx.y)).rgb, e = texture2D(t, vUv - vec2(0.0, uPx.y)).rgb;
      vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
      gl_FragColor = vec4(clamp(c + SHARPEN * (c - 0.25 * (a + b + d + e)), lo, hi) + (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 170.0, uFade);
    }`.replace('SHARPEN', SHARPEN.toFixed(2)) });
  return {
    get target() { return rts[0]; },          // the finished picture of this moment goes in here
    // the camera a little aside. w, h: pixels the scene is drawn with, W, H: those of the screen
    aim(camera, w, h, W, H) {
      if (rts && (rts[0].width !== W || rts[0].height !== H)) this.free();
      if (!rts) { rts = [make(), make(), make()]; for (const t of rts) t.setSize(W, H); known = false; }
      now.eye.setFromMatrixPosition(camera.matrixWorld); now.turn.extractRotation(camera.matrixWorld); now.projection.copy(camera.projectionMatrix); u.uUnproject.value.copy(camera.projectionMatrixInverse);
      offset = placeIn(n++); camera.setViewOffset(w, h, offset[0], offset[1], w, h); u.uPx.value.set(1 / W, 1 / H); u.uOff.value.set(offset[0] * W / w, -offset[1] * H / h);
    },
    // over what was there before, and to `to`
    draw(camera, quad, scene, cam, to) {
      camera.clearViewOffset(); if (known) backThen(u.uBack.value, before, now.eye); u.uKnown.value = known ? 1 : 0;
      u.tNow.value = rts[0].texture; u.tOld.value = rts[1].texture; quad.material = mix; renderer.setRenderTarget(rts[2]); renderer.render(scene, cam);
      show.uniforms.t.value = rts[2].texture; quad.material = show; renderer.setRenderTarget(to);
      const auto = renderer.autoClear; if (post.uFade.value < 1) renderer.autoClear = false; renderer.render(scene, cam); renderer.autoClear = auto;
      [rts[1], rts[2]] = [rts[2], rts[1]]; before.eye.copy(now.eye); before.turn.copy(now.turn); before.projection.copy(now.projection); known = true;
    },
    forget() { known = false; },              // other axes, another place: nothing to compare with
    free() { if (rts) for (const t of rts) t.dispose(); rts = null; known = false; },
    dispose() { this.free(); mix.dispose(); show.dispose(); },
  };
}
