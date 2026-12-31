// Clouds for worlds with air (normal quality only): a layer of fair-weather cumulus and a veil of high ice clouds.
// The cumulus are a real volume – a density field made of tileable 3D noise – that is marched through with light
// steps towards the sun. As the walker stays below, the result is painted into a panorama of the sky, not anew for
// every picture: one full painting on arrival, then a few columns per picture into a spare one, which takes over when it is
// complete. In between, the lookup is shifted by the wind, so the clouds drift smoothly.
// The same field seen along the sun gives the shadows that wander over the ground.
// The weather is invented (from the world's seed); what kinds of cloud there can be follows from the air.
import { smooth } from './noise.js';
import * as THREE from 'three';
import { rng } from './noise.js';
import { ATMO_GLSL } from './atmosphere.js';

const TILE = 18000;        // m after which the cloud field repeats
const PERIOD = 14;         // s between two paintings
const COLS = 96;           // strips a painting is made of

// Lookups for other materials. cloudSun: share of the sunlight that reaches the world point p;
// cloudSky: the clouds in direction d, rgb = their light, a = how much of what is behind them shines through.
export const CLOUD_GLSL = /* glsl */`
uniform sampler2D tCloudSun; uniform vec4 uCloudSun; uniform vec3 uCloudWay;
float cloudSun(vec3 p) {
  if (uCloudSun.z <= 0.0) return 1.0;
  vec2 q = p.xz + uCloudWay.xy * max(uCloudWay.z - p.y, 0.0) - uCloudSun.xy;
  return mix(1.0, texture2D(tCloudSun, q / ${TILE.toFixed(1)}).r, uCloudSun.z);
}`;
export const CLOUD_SKY_GLSL = /* glsl */`
uniform sampler2D tCloudA, tCloudB; uniform vec4 uCloudDrift; uniform vec3 uCloudMix; uniform float uCloudPack;
vec4 cloudPano(sampler2D t, vec3 d, vec2 drift) {
  d = normalize(d - vec3(drift.x, 0.0, drift.y) * d.y);
  float e = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  vec4 c = texture2D(t, vec2(atan(d.z, d.x) / 6.2831853, pow(e, 0.6667)));
  if (uCloudPack > 0.5) { c.rgb *= c.rgb; c.rgb /= max(1.0 - c.rgb, 0.004); }   // 8-bit panorama, see createCloudSky
  return c;
}
vec4 cloudSky(vec3 d) {
  if (uCloudMix.y < 0.5 || d.y <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
  vec4 c = mix(cloudPano(tCloudA, d, uCloudDrift.xy), cloudPano(tCloudB, d, uCloudDrift.zw), uCloudMix.x);
  return mix(vec4(0.0, 0.0, 0.0, 1.0), c, uCloudMix.z);        // (from above, the panorama is of no use: see deck.js)
}`;

export const FIELD = /* glsl */`
precision highp sampler3D;
uniform sampler3D tNoise; uniform vec4 uLayer; uniform vec2 uOff; uniform float uCover;   // uLayer: base, top, -, -
float remap(float v, float a, float b) { return clamp((v - a) / (b - a), 0.0, 1.0); }
float density(vec3 p, bool fine) {
  float h = (p.y - uLayer.x) / (uLayer.y - uLayer.x);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec2 q = (p.xz - uOff) / ${TILE.toFixed(1)};
  float wide = texture(tNoise, vec3(q, 0.21)).r * 0.55 + texture(tNoise, vec3(q * 3.0, 0.63)).r * 0.45;
  float c = remap(wide, 1.0 - uCover, 1.0 - uCover + 0.22);
  c *= smoothstep(0.0, 0.3, c);                      // no lone scraps of cloud
  if (c <= 0.0) return 0.0;
  // flat bases, heads that rise higher where the cloud is wide
  float prof = smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(0.2 + 0.55 * c * c, 0.38 + 0.61 * c + 0.001, h));
  float s = uLayer.y - uLayer.x;
  vec3 r = vec3(q * 8.0, h * s * 11.0 / ${TILE.toFixed(1)});
  float puff = texture(tNoise, r).g;
  float d = remap(c * prof, 0.62 * (1.0 - puff), 1.0);
  if (d <= 0.0 || !fine) return d;
  vec3 e = texture(tNoise, vec3(q * 40.0, h * s * 40.0 / ${TILE.toFixed(1)})).rgb;
  float w = texture(tNoise, vec3(q * 97.0, h * s * 97.0 / ${TILE.toFixed(1)}) + e.r * 0.3).b;
  return remap(d, 0.46 * (1.0 - (0.5 * e.g + 0.3 * e.b + 0.2 * w)) * (1.0 - 0.55 * d), 1.0);
}`;

const QUAD_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Which clouds a world can have: cover 0..1 of cumulus, veil 0..1 of high ice cloud, base and top in m.
export function weather(spec, prm) {
  const none = { cover: 0, veil: 0, base: 1500, top: 2500, wind: 0 };
  if (!prm.on || spec.clear) return none;
  const kind = spec.airKind ?? spec.kind, R = rng((spec.seed | 0) * 7 + 41), a = R(), b = R(), c = R();
  const k = Math.min(2.2, Math.max(0.6, prm.Hs / 8400));         // everything in the air is as tall as the air is
  const layer = { base: (1100 + 700 * a) * k, top: (1100 + 700 * a + 900 + 800 * b) * k, wind: 6 + 8 * c };
  if (kind === 'terran' || kind === 'ocean' || kind === 'city') {
    // sea and land with water about: always some cumulus; a thicker air hides more of the sky
    return { ...layer, cover: 0.47 + 0.16 * b, veil: 0.25 + 0.6 * c };
  }
  if (kind === 'desert') return { ...layer, cover: 0, veil: spec.pressureBar < 0.05 ? 0.22 : 0.35 };   // Mars: thin water-ice clouds
  if (kind === 'lava' || kind === 'gas') return { ...layer, cover: 0, veil: 0.4 };
  return none;                                                     // Titan and the like: haze all the way up
}

export function createCloudSky(renderer, atmoU, { width = 3840, height = 1152 } = {}) {
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  // Without a renderable half-float format the panoramas are 8-bit, with the light squeezed into 0..1.
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const U = {
    uCloudPack: { value: hdr ? 0 : 1 },
    tCloudSun: { value: white }, uCloudSun: { value: new THREE.Vector4() }, uCloudWay: { value: new THREE.Vector3() },
    tCloudA: { value: white }, tCloudB: { value: white }, uCloudDrift: { value: new THREE.Vector4() }, uCloudMix: { value: new THREE.Vector3(0, 0, 1) },
  };
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  function draw(mat, rt, layer = 0) {
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear, tm = renderer.toneMapping;
    renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping;
    quad.material = mat; renderer.setRenderTarget(rt, layer); renderer.render(scene, cam);
    renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.toneMapping = tm;
  }

  // where the clouds are (FIELD), for whoever flies through them (cloudvolume.js); uOff belongs to the painter: uCloudSun.xy is the same, now
  const field = { tNoise: { value: null }, uLayer: { value: new THREE.Vector4() }, uOff: { value: new THREE.Vector2() }, uCover: { value: 0 } };
  let noise = null, sunRT = null, pano = null, paint = null, sunMat = null, w = null;
  function init() {
    // 64^3 tileable noise: r = soft (gradient) noise, g = billows (inverted distance to scattered points), b = finer billows
    noise = new THREE.WebGL3DRenderTarget(64, 64, 64, { depthBuffer: false });
    Object.assign(noise.texture, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, generateMipmaps: false });
    const nm = new THREE.ShaderMaterial({
      uniforms: { uZ: { value: 0 } }, vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */`
        uniform float uZ; varying vec2 vUv;
        vec3 h3(vec3 p, float per) { p = mod(p, per) + 0.5; vec3 q = fract(p * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
        float grad(vec3 x, float per) {
          vec3 i = floor(x), f = x - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float r = 0.0;
          for (int k = 0; k < 8; k++) {
            vec3 g = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
            vec3 wt = mix(1.0 - u, u, g);
            r += wt.x * wt.y * wt.z * dot(h3(i + g, per) * 2.0 - 1.0, f - g);
          }
          return r;
        }
        float cells(vec3 x, float per) {
          vec3 i = floor(x), f = x - i; float d = 1.0;
          for (int c = -1; c <= 1; c++) for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
            vec3 g = vec3(float(a), float(b), float(c)), r = g + h3(i + g, per) - f; d = min(d, dot(r, r));
          }
          return 1.0 - sqrt(d);
        }
        void main() {
          vec3 p = vec3(vUv, uZ);
          float s = 0.0, a = 0.5, per = 4.0;
          for (int k = 0; k < 4; k++) { s += a * grad(p * per, per); per *= 2.0; a *= 0.5; }
          float g = cells(p * 4.0, 4.0) * 0.6 + cells(p * 8.0, 8.0) * 0.28 + cells(p * 16.0, 16.0) * 0.12;
          float b = cells(p * 8.0, 8.0) * 0.6 + cells(p * 16.0, 16.0) * 0.4;
          gl_FragColor = vec4(clamp(s * 1.15 + 0.5, 0.0, 1.0), g, b, 1.0);
        }`,
    });
    for (let z = 0; z < 64; z++) { nm.uniforms.uZ.value = (z + 0.5) / 64; draw(nm, noise, z); }
    nm.dispose();
    field.tNoise.value = noise.texture; const own = { ...field, uEye: { value: new THREE.Vector4(0, 1, 0, 0) } };   // (painted as seen from the ground)
    paint = new THREE.ShaderMaterial({
      uniforms: { ...atmoU, ...own, uVeil: { value: 0 }, uR: { value: 6.4e6 }, uHigh: { value: 8000 }, uSeedV: { value: 0 } },
      vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */`
        ${ATMO_GLSL}${FIELD}
        uniform float uVeil, uR, uHigh, uSeedV; varying vec2 vUv;
        float reach(float sy, float h) { return -uR * sy + sqrt(uR * uR * sy * sy + 2.0 * uR * h + h * h); }   // way to height h over a round planet
        float hg(float mu, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5); }
        void main() {
          float az = vUv.x * 6.2831853, el = pow(vUv.y, 1.5) * 1.5707963;
          vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
          float mu = dot(d, uSunDir), through = 1.0; vec3 light = vec3(0.0);
          vec3 sunL = uSunG / 3.14159, amb = uSkyAmb;
          float t0 = reach(d.y, uLayer.x), t1 = min(reach(d.y, uLayer.y), t0 + 14000.0);
          if (uCover > 0.0 && t0 < 60000.0) {
            // long steps through clear air, short ones (finer nearby) from where a cloud begins
            float far = 0.0, wsum = 0.0, t = t0; int in_ = 0;           // in_: short steps left without finding any cloud
            float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            float ph = mix(hg(mu, 0.72), hg(mu, -0.2), 0.55);
            vec3 Lc = vec3(0.0);
            for (int i = 0; i < 150; i++) {
              float dt = clamp(t * 0.0075, 20.0, 150.0);
              if (i == 0) t += jit * dt;
              if (t > t1) break;
              vec3 p = d * t; p.y += t * t * (1.0 - d.y * d.y) / (2.0 * uR);
              if (in_ == 0) {
                if (density(p, false) > 0.0) { in_ = 7; t = max(t0, t - dt * 3.0); } else t += dt * 4.0;
                continue;
              }
              float den = density(p, true);
              if (den <= 0.0) { in_--; t += dt; continue; }
              in_ = 7;
              float od = 0.0, ls = 50.0; vec3 q = p;
              for (int k = 0; k < 5; k++) { q += uSunDir * ls; od += density(q, false) * ls; ls *= 1.7; }
              float sig = den * 0.045, h = (p.y - uLayer.x) / (uLayer.y - uLayer.x);
              // light that came straight through, plus light bounced around inside, which gets much further
              float od2 = od * 0.03;
              float inS = exp(-od2) * ph + 0.55 * exp(-od2 * 0.28) + 0.18 * exp(-od2 * 0.07);
              vec3 S = sunL * inS * 0.85 + amb * (0.45 + 0.65 * h);
              float a = 1.0 - exp(-sig * dt);
              Lc += through * a * S; far += through * a * t; wsum += through * a;
              through *= 1.0 - a; t += dt;
              if (through < 0.01) { through = 0.0; break; }
            }
            if (wsum > 0.0) {      // the air in front of them
              vec3 T; float dist = far / wsum;
              vec3 A = atmoAerial(d, dist, 0.5 * uLayer.x, T);
              light = Lc * T + A * (1.0 - through);
              float fade = smoothstep(60000.0, 25000.0, dist);
              light *= fade; through = mix(1.0, through, fade);
            }
          }
          // the veil: fibres of ice crystals, drawn out by the wind
          float th = reach(d.y, uHigh);
          if (uVeil > 0.0 && th < 250000.0) {
            vec2 q = (d.xz * th - uOff * 1.6) / 26000.0 + uSeedV;
            // (bent only a little, and only across: a strong warp before the long stretch swirls like marble)
            float wv = texture(tNoise, vec3(q * 0.55, 0.4)).r, fine = smoothstep(90000.0, 22000.0, th);
            vec2 r = mat2(0.86, 0.5, -0.5, 0.86) * q; r.y += 0.11 * (wv - 0.5) + 0.035 * (texture(tNoise, vec3(q * 1.7, 0.7)).r - 0.5); r.x += 0.3 * (wv - 0.5);
            float tuft = texture(tNoise, vec3(r * vec2(1.1, 2.3), 0.15)).r;                    // where strands hang together
            float f = tuft * 0.44 + texture(tNoise, vec3(r * vec2(0.45, 5.0) + 0.3, 0.55)).r * 0.3 + mix(0.5, texture(tNoise, vec3(r * vec2(1.0, 14.0), 0.85)).r, fine) * 0.17 + mix(0.5, texture(tNoise, vec3(r * vec2(2.2, 37.0) + 0.6, 0.3)).r, fine) * 0.09;
            float den = smoothstep(0.44, 0.82, f + 0.2 * (wv - 0.5)) * smoothstep(0.66 - 0.35 * uVeil, 0.95, wv + 0.16) * (0.4 + 0.6 * uVeil) * 1.25;
            float a = 1.0 - exp(-den * 0.75 / max(d.y, 0.12) * 0.6);
            vec3 T, A = atmoAerial(d, min(th, 60000.0), 0.35 * uHigh, T);
            a *= smoothstep(250000.0, 60000.0, th);
            vec3 S = sunL * (0.35 + 0.35 * hg(mu, 0.6)) + amb * 0.6;
            light += through * a * (S * T + A);
            through *= 1.0 - a;
          }
          ${hdr ? '' : 'light = sqrt(light / (1.0 + light));'}
          gl_FragColor = vec4(light, through);
        }`,
    });
    sunMat = new THREE.ShaderMaterial({
      uniforms: { ...own, uSunDir: atmoU.uSunDir }, vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */`${FIELD} uniform vec3 uSunDir; varying vec2 vUv;
        void main() {
          vec3 s = vec3(uSunDir.x, max(uSunDir.y, 0.15), uSunDir.z), p = vec3(vUv.x, 0.0, vUv.y) * ${TILE.toFixed(1)};
          p.y = uLayer.x; float H = uLayer.y - uLayer.x, od = 0.0;
          for (int i = 0; i < 16; i++) od += density(p + s / s.y * H * (float(i) + 0.5) / 16.0, true);
          gl_FragColor = vec4(vec3(0.12 + 0.88 * exp(-od * H / 16.0 / s.y * 0.012)), 1.0);
        }`,
    });
    sunRT = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter });
    pano = [0, 1, 2].map(() => {
      const rt = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      rt.scissorTest = true;
      return { rt, t: 0 };
    });
  }

  let next = 0, first = COLS, tFade = 0, windX = 0, windZ = 0;
  function strip(p, i, n = 1) {
    const x = Math.floor(i * width / COLS), x1 = Math.floor((i + n) * width / COLS);
    p.rt.scissor.set(x, 0, x1 - x, height);
    paint.uniforms.uOff.value.set(windX * p.t, windZ * p.t);
    draw(paint, p.rt);
  }

  return {
    uniforms: U, field,
    get weather() { return w; },
    // after applyLight(): the clouds are lit by the same sun and sky as the ground
    // later: paint nothing yet; more() does it strip by strip
    setup(spec, prm, time = 0, later = false) {
      w = weather(spec, prm);
      const on = w.cover > 0 || w.veil > 0;
      U.uCloudMix.value.set(0, on ? 1 : 0, 1); U.uCloudSun.value.set(0, 0, 0, 0);
      if (!on) return;
      if (!paint) init();
      const u = paint.uniforms, s = atmoU.uSunDir.value, R = rng((spec.seed | 0) + 5), a = R() * 6.283;
      windX = Math.cos(a) * w.wind; windZ = Math.sin(a) * w.wind;
      u.uLayer.value.set(w.base, w.top, 0, 0); u.uCover.value = w.cover; u.uVeil.value = w.veil;
      u.uR.value = Math.max(1e5, spec.radiusKm * 1000); u.uHigh.value = 4 * w.base + 2500; u.uSeedV.value = R() * 10;
      this.sunMoved();
      pano[0].t = time; first = later ? 0 : COLS; if (!later) strip(pano[0], 0, COLS); else U.uCloudMix.value.z = 0;
      U.tCloudA.value = U.tCloudB.value = pano[0].rt.texture;
      pano[1].t = time; pano[2].t = time + PERIOD; next = 0; tFade = -1;
      this.update(time);
    },
    // their shadows on the ground, for the sun as it stands now (the sky itself is painted anew all the time)
    sunMoved() {
      if (!w || !paint) return; const s = atmoU.uSunDir.value; U.uCloudSun.value.z = 0; if (!(w.cover > 0 && s.y > 0)) return;
      paint.uniforms.uOff.value.set(0, 0); draw(sunMat, sunRT);
      U.tCloudSun.value = sunRT.texture; U.uCloudSun.value.z = 0.85 * smooth(0.05, 0.45, s.y);
      U.uCloudWay.value.set(s.x / Math.max(s.y, 0.15), s.z / Math.max(s.y, 0.15), w.base);
    },
    // the first painting, a few strips at a time; true when it is complete
    more(n = 3) { if (!w || U.uCloudMix.value.y < 0.5 || first >= COLS) return true; strip(pano[0], first, Math.min(n, COLS - first)); first += n; return first >= COLS; },
    update(time) {
      if (!w || U.uCloudMix.value.y < 0.5 || first < COLS) return;
      const [A, B, C] = pano;
      // paint the spare one a few columns at a time; hand over when it is complete and the last hand-over is done
      if (next < COLS && time > C.t - PERIOD + PERIOD * 0.7 * next / COLS) strip(C, next++);
      if (next >= COLS && time >= C.t) {
        pano = [tFade < 0 ? A : B, C, tFade < 0 ? B : A];
        pano[2].t = time + PERIOD; next = 0; tFade = time;
        U.tCloudA.value = pano[0].rt.texture; U.tCloudB.value = pano[1].rt.texture;
      }
      U.uCloudMix.value.x = tFade < 0 ? 0 : Math.min(1, (time - tFade) / 4);
      const k = (p) => (time - p.t) / w.base;
      const [a, b] = tFade < 0 ? [pano[0], pano[0]] : pano;
      U.uCloudDrift.value.set(windX * k(a), windZ * k(a), windX * k(b), windZ * k(b));
      U.uCloudSun.value.x = windX * time; U.uCloudSun.value.y = windZ * time;
    },
    // the light has changed (the star is gone): paint everything again
    repaint(time) { if (w && U.uCloudMix.value.y > 0.5) { pano[0].t = time; strip(pano[0], 0, COLS); U.tCloudA.value = U.tCloudB.value = pano[0].rt.texture; tFade = -1; next = 0; pano[2].t = time + PERIOD; } },
    dispose() { noise?.dispose(); sunRT?.dispose(); pano?.forEach((p) => p.rt.dispose()); paint?.dispose(); sunMat?.dispose(); white.dispose(); quad.geometry.dispose(); },
  };
}
