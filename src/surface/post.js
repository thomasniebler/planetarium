// Full-screen composite for the surface (normal quality only; LOW renders straight to the screen with fog instead).
// The scene is rendered into a linear HDR target with a depth texture; this pass then
//  - adds aerial perspective: every pixel's view distance is rebuilt from the (logarithmic) depth buffer and the
//    same single-scattering model as the sky dome gives its transmittance and in-scattered light, so mountains fade
//    into exactly the colour of the sky behind them (blue on Earth, butterscotch on Mars, orange on Titan);
//  - darkens corners and the ground under things (ambient occlusion from the depth buffer);
//  - spreads what is brighter than white over its surroundings (common/glow.js: lava, windows, sunlight on metal);
//  - adds a soft glare around the sun when it is not hidden behind terrain (5 depth taps at the sun's position);
//  - tone-maps (ACES filmic, via three's own chunk) and converts to sRGB;
//  - in flight lays the pictures of the last moments over one another, so that nothing flickers (steady.js).
import { createCloudVolume } from './cloudvolume.js';
import * as THREE from 'three';
import { createGlow } from '../common/glow.js';
import { LEAN } from '../common/gfx.js';
import { createSteady } from './steady.js';
import { AFTER, UNDER_GLSL } from './waves.js';
import { ATMO_GLSL, SKY_E } from './atmosphere.js';
import { CLOUD_SKY_GLSL } from './clouds.js';

const VIEWW = /* glsl */`
      float viewW(float dz) {           // distance along the view axis from a depth-buffer value
        if (uLogDepth > 0.5) return exp2(dz / uLogF) - 1.0;
        float z = dz * 2.0 - 1.0;
        return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
      }`;

// The last steps on the way to the screen, for gl_FragColor in linear light
export const FINISH_GLSL = /* glsl */`
        #include <tonemapping_fragment>
        // AgX keeps bright colours from turning neon but is flat: contrast and some colour back, like a print from film
        vec3 g = pow(max(gl_FragColor.rgb, 0.0), vec3(1.34)) * 1.08; float gl = dot(g, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor.rgb = clamp(mix(vec3(gl), g, 1.22), 0.0, 1.0);
        #include <colorspace_fragment>`;
export const ECHOES = 3;

// sun: the Sun's light with its shadow maps (sun-shadow.js), for beams of light in the air; without it there are none
export function createPost(renderer, atmoU, cloudU = {}, field = null, sun = null) {
  const ctxAA = renderer.getContext().getContextAttributes?.()?.antialias;
  const depth = new THREE.DepthTexture(1, 1);
  depth.type = THREE.UnsignedIntType;
  const rt = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthTexture: depth, samples: ctxAA ? (LEAN ? 2 : 4) : 0,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  const u = {
    ...atmoU, ...cloudU,
    tAO: { value: null }, tGlow: { value: null }, tBeam: { value: null }, uBeam: { value: 0 }, uPx: { value: new THREE.Vector2() },
    tColor: { value: rt.texture }, tDepth: { value: depth },
    uInvProj: { value: new THREE.Matrix4() }, uCamRot: { value: new THREE.Matrix3() },
    uLogF: { value: 1 }, uLogDepth: { value: renderer.capabilities.logarithmicDepthBuffer ? 1 : 0 },
    uNear: { value: 0.05 }, uFar: { value: 4e5 }, uCamY: { value: 0 },
    uSunUV: { value: new THREE.Vector2(-9, -9) }, uSunOn: { value: 0 }, uAspect: { value: 1 },
    uBloom: { value: 0.22 }, uTime: { value: 0 }, uSub: { value: -1 }, tBehind: { value: null }, uSea: { value: new THREE.Color() }, uSwim: { value: 0 }, uEyeXZ: { value: new THREE.Vector2() },    // metres of water over the eye (-1: none), the colour of the water
    tVol: { value: null }, uVol: { value: 0 },
    uRaw: { value: 0 }, uEchoOn: { value: 0 }, uEcho: { value: Array.from({ length: ECHOES }, () => new THREE.Vector4(0, 0, 0, -1)) }, uEchoC: { value: Array.from({ length: ECHOES }, () => new THREE.Vector3()) },      // flashes: place from the eye, metres their light has made (below 0: none); colour
    uFade: { value: 1 }, uOver: { value: 1 }, uGrain: { value: 1 }, uReach: { value: 2e5 }, uMist: { value: new THREE.Vector4(0, 0, 0, 0) },   // share of the picture; how far the ground goes; cloud around the eye: colour, thickness (1/m)
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      ${ATMO_GLSL}${CLOUD_SKY_GLSL}${UNDER_GLSL}
      uniform float uSub, uSwim; uniform sampler2D tBehind; uniform vec3 uSea; uniform vec2 uEyeXZ;
      uniform sampler2D tAO, tGlow, tBeam; uniform float uBeam; uniform vec2 uPx;
      uniform sampler2D tColor, tDepth; uniform mat4 uInvProj; uniform mat3 uCamRot;
      uniform float uLogF, uLogDepth, uNear, uFar, uCamY, uSunOn, uAspect, uBloom, uTime, uOver, uGrain, uReach, uVol; uniform sampler2D tVol; uniform vec4 uMist; uniform vec2 uSunUV; uniform float uRaw, uEchoOn; uniform vec4 uEcho[${ECHOES}]; uniform vec3 uEchoC[${ECHOES}];
      varying vec2 vUv;
      ${VIEWW}
      void main() {
        vec3 c = texture2D(tColor, vUv).rgb; c = mix(vec3(0.0), min(c, vec3(6e4)), greaterThan(c, vec3(0.0)));
        float dz = texture2D(tDepth, vUv).x;
        vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 dirV = normalize(v.xyz);        // (never by v.w: near the ground, with the far plane beyond the horizon, it comes out as 0 in one picture and not in the next)
        vec3 dW = uCamRot * dirV;
        if (dz < 1.0) {
          float dist = viewW(dz) / max(1e-4, -dirV.z);
          if (dist < uReach) {
            // contact shadows; only from samples that lie at about the same depth, so that nothing gets a halo
            float w0 = viewW(dz), so = 0.0, sw = 1e-4;
            for (int k = 0; k < 4; k++) {
              vec2 o = vUv + (vec2(float(k & 1), float(k >> 1)) * 2.0 - 1.0) * uPx * 2.0;
              vec2 ao = texture2D(tAO, o).rg; float w = 1.0 / (0.02 + abs(ao.g - w0) / w0); so += ao.r * w; sw += w;
            }
            c *= so / sw;
            if (uSub < 0.0) {
              vec3 T;
              vec3 L = atmoAerial(dW, dist, uCamY + 0.5 * dW.y * dist, T);
              float shade = umbra(dW.xz * dist * 0.001); c = (c * T + L) * shade;     // (an eclipse: its edge runs over the land)
            }
          }
        }
        // a flash where light is slow: what lies on the way "there and to the eye" that the light has made by now (an ellipsoid
        // round the two) lights up, if it faces the flash. Walls do not stop it
        if (uEchoOn > 0.5) {
          vec3 P = dW * (dz < 1.0 ? viewW(dz) / max(1e-4, -dirV.z) : 1e5), N = normalize(cross(dFdx(P), dFdy(P)) + vec3(0.0, 1e-9, 0.0)); if (dot(N, P) > 0.0) N = -N;
          for (int k = 0; k < ${ECHOES}; k++) if (uEcho[k].w > 0.0 && dz < 1.0) {
            vec3 to = uEcho[k].xyz - P; float r = length(to), s = uEcho[k].w - r - length(P);
            float wave = s > 0.0 ? exp(-s * 0.5) : smoothstep(-0.5, 0.0, s); if (wave < 0.004) continue;
            c += (c / max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.01) * 0.8 + 0.2) * uEchoC[k] * wave * (0.25 + max(dot(N, to / r), 0.0)) / (1.0 + r * r / 900.0);
          }
        }
        if (uSub >= 0.0) {               // the eye is under water
          float dist = dz < 1.0 ? viewW(dz) / max(1e-4, -dirV.z) : 1e4, down = max(uSub - dW.y * dist, 0.0);
          bool ground = down > 0.15 && texture2D(tBehind, vUv).a < viewW(dz) * 1.003 + 0.02;     // (not the surface itself, which brings its own light)
          if (ground) {
            float near = exp(-down * 0.25) * smoothstep(30.0, 12.0, dist) * smoothstep(0.0, 0.25, uSunDir.y);
            c *= mix(1.0, caustic(uEyeXZ + dW.xz * dist, uSwim), near) * exp(-ABSORB * min(down, 40.0));
          }
          vec3 body = uSea * (uSkyAmb * 1.6 + uSunG * max(uSunDir.y, 0.0) * 0.6) * exp(-ABSORB * 0.6 * clamp(uSub - dW.y * 6.0, 0.0, 40.0));
          c = mix(body, c, exp(-(ABSORB + 0.05) * dist));
        }
        if (uVol > 0.0) { vec4 cl = texture2D(tVol, vUv); c = mix(c, c * cl.a + cl.rgb, uVol); }
        if (uMist.a > 0.0) { float mw = dz < 1.0 ? viewW(dz) / max(1e-4, -dirV.z) : 1e6; c = mix(uMist.rgb, c, exp(-uMist.a * mw)); }
        if (uBeam > 0.0 && uSub < 0.0) {          // sunlight on the haze between things, brightest towards the Sun (Henyey-Greenstein, g = 0.7)
          float b = 0.0; for (int k = 0; k < 4; k++) b += texture2D(tBeam, vUv + (vec2(float(k & 1), float(k >> 1)) * 2.0 - 1.0) * uPx * 2.0).r * 0.25;
          c += uSunG * b * uBeam * 0.0406 / pow(1.49 - 1.4 * dot(dW, uSunDir), 1.5);
        }
        c += texture2D(tGlow, vUv).rgb * uBloom * (uSub < 0.0 ? vec3(1.0) : exp(-ABSORB * 0.5 * (uSub + 1.0)));
        // sun glare, dimmed by how much of the sun's disc the depth buffer says is covered
        if (uSunOn > 0.0 && uSub < 0.0) {
          float vis = 0.0;
          vec2 o = vec2(0.004 / uAspect, 0.004);
          vis += step(0.99999, texture2D(tDepth, uSunUV).x);
          vis += step(0.99999, texture2D(tDepth, uSunUV + vec2(o.x, 0.0)).x);
          vis += step(0.99999, texture2D(tDepth, uSunUV - vec2(o.x, 0.0)).x);
          vis += step(0.99999, texture2D(tDepth, uSunUV + vec2(0.0, o.y)).x);
          vis += step(0.99999, texture2D(tDepth, uSunUV - vec2(0.0, o.y)).x);
          vis *= 0.2 * uSunOn * cloudSky(uSunDir).a;
          vec2 dv = (vUv - uSunUV) * vec2(uAspect, 1.0);
          float r = length(dv);
          vec3 sunC = uSunE / ${SKY_E.toFixed(3)} * atmoSunT();
          float glare = 0.35 * exp(-r * 9.0) + 0.06 / (1.0 + r * r * 400.0);
          // faint six-fold star streaks from the visor
          float a = atan(dv.y, dv.x);
          glare += 0.05 * pow(abs(cos(a * 3.0)), 60.0) * exp(-r * 5.0);
          c += sunC * glare * vis;
        }
        if (uRaw > 0.5) { gl_FragColor = vec4(max(c, 0.0), 1.0); return; }        // (somebody else finishes it: slowview.js)
        // gentle vignette
        c *= 1.0 - 0.3 * dot(vUv - 0.5, vUv - 0.5) * 2.0;
        gl_FragColor = vec4(max(c, 0.0), 1.0);
        ${FINISH_GLSL}
        gl_FragColor.a = uOver;
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 170.0 * uGrain;   // a little grain, against banding
      }`,
    depthTest: false, depthWrite: false, transparent: true,
  });
  // Ambient occlusion at half resolution: how much of the surroundings of a point, within about a metre, stands in front
  // of the plane it lies in. Twelve looks around, turned from pixel to pixel; the composite averages four of them.
  const aoRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType });
  u.tAO.value = aoRT.texture;
  const aoMat = new THREE.ShaderMaterial({
    uniforms: { tDepth: u.tDepth, uInvProj: u.uInvProj, uLogF: u.uLogF, uLogDepth: u.uLogDepth, uNear: u.uNear, uFar: u.uFar, uAspect: u.uAspect, uPx: u.uPx, uFocal: { value: 1 } },
    vertexShader: mat.vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D tDepth; uniform mat4 uInvProj; uniform float uLogF, uLogDepth, uNear, uFar, uAspect, uFocal; uniform vec2 uPx; varying vec2 vUv;
      ${VIEWW}
      // (on the middle of a pixel: at half resolution one looks exactly between them)
      vec3 at(vec2 uv) { uv = (floor(uv / uPx + 0.01) + 0.5) * uPx; float w = viewW(texture2D(tDepth, uv).x); vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0); return v.xyz * (w / -v.z); }
      void main() {
        vec3 p = at(vUv); float w = -p.z;
        if (w > 250.0) { gl_FragColor = vec4(1.0, min(w, 60000.0), 0.0, 1.0); return; }
        // the plane from the nearer neighbour on each side (no false edges along outlines)
        vec3 r = at(vUv + vec2(uPx.x, 0.0)) - p, l = p - at(vUv - vec2(uPx.x, 0.0)), t = at(vUv + vec2(0.0, uPx.y)) - p, b = p - at(vUv - vec2(0.0, uPx.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
        float R = 0.45 + 0.03 * w, rad = min(R * uFocal / w * 0.5, 0.16);
        vec2 px = mod(gl_FragCoord.xy, 4.0); float a = (px.x * 4.0 + px.y) * 0.3927 + mod(px.x + px.y * 2.0, 4.0) * 1.3, occ = 0.0;
        for (int k = 0; k < 12; k++) {
          float s = (float(k) + 0.5) / 12.0; a += 2.39996;
          vec3 q = at(vUv + vec2(cos(a) / uAspect, sin(a)) * rad * s * sqrt(s)) - p;
          float d2 = dot(q, q);
          occ += max(0.0, dot(q, n) - 0.012 * w * 0.2 - 0.01) / (sqrt(d2) + 1e-3) * smoothstep(R * R * 1.4, 0.0, d2);
        }
        float ao = clamp(1.0 - occ / 12.0 * 2.5, 0.0, 1.0);
        gl_FragColor = vec4(mix(ao, 1.0, smoothstep(120.0, 250.0, w)), w, 0.0, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  // Beams of light: how many metres of the way to what one sees lie in the Sun, asked of the shadow maps at sixteen places of it
  const beamRT = sun && new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType });
  const beamMat = sun && new THREE.ShaderMaterial({
    uniforms: { tDepth: u.tDepth, uInvProj: u.uInvProj, uCamRot: u.uCamRot, uLogF: u.uLogF, uLogDepth: u.uLogDepth, uNear: u.uNear, uFar: u.uFar, tShadow: { value: null }, uM0: { value: null }, uM1: { value: null }, uStep: { value: new THREE.Vector2() }, uFrom: { value: new THREE.Vector3() } },
    vertexShader: mat.vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D tDepth; uniform sampler2DShadow tShadow; uniform mat4 uInvProj, uM0, uM1; uniform mat3 uCamRot; uniform vec2 uStep; uniform vec3 uFrom; uniform float uLogF, uLogDepth, uNear, uFar; varying vec2 vUv;
      ${VIEWW}
      void main() {
        vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 d = v.xyz / -v.z;
        float dz = texture2D(tDepth, vUv).x, w = min(dz < 1.0 ? viewW(dz) : 1e9, uStep.y * 0.95), slant = length(d), sum = 0.0, was = 0.0;
        vec3 way = uCamRot * d; float jump = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
        for (int k = 0; k < 16; k++) {
          float s = (float(k) + 1.0) / 16.0, to = w * s * sqrt(s), z = mix(was, to, jump);       // closer together near the eye
          vec3 q = ((z < uStep.x ? uM0 : uM1) * vec4(uFrom + way * z, 1.0)).xyz;
          sum += (to - was) * texture(tShadow, q); was = to;
        }
        gl_FragColor = vec4(sum * slant, 0.0, 0.0, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  if (sun) u.tBeam.value = beamRT.texture;
  const volume = field && createCloudVolume({ atmoU, cloudU, field, post: u, VIEWW });
  if (volume) u.tVol.value = volume.rt.texture;
  // The picture without the water, for the water to bend and mirror: rgb the light, a the distance along the view axis
  const behind = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType });
  const copyMat = new THREE.ShaderMaterial({
    uniforms: { tColor: u.tColor, tDepth: u.tDepth, uLogF: u.uLogF, uLogDepth: u.uLogDepth, uNear: u.uNear, uFar: u.uFar },
    vertexShader: mat.vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D tColor, tDepth; uniform float uLogF, uLogDepth, uNear, uFar; varying vec2 vUv;
      ${VIEWW}
      void main() { gl_FragColor = vec4(min(textureLod(tColor, vUv, 0.0).rgb, 500.0), min(viewW(texture2D(tDepth, vUv).x), 60000.0)); }`,
    depthTest: false, depthWrite: false,
  });
  const glow = createGlow(renderer, { from: 1, to: 2.6 }), still = createSteady(renderer, u, VIEWW);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const pscene = new THREE.Scene();
  pscene.add(quad);
  const pcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const sz = new THREE.Vector2(), sp = new THREE.Vector3();

  return {
    target: rt, uniforms: u, volume, scale: 1,          // share of the screen's resolution the scene is drawn at
    beams: !!sun, water: null, clear: true,      // the mesh of the water, and whether it is to bend and mirror the picture
    forget: () => still.forget(),                // the scene has been hung up anew: the last pictures are no use any more
    // Render `scene` through the HDR target and composite to the screen (current render target = null).
    // steady: with the pictures before (in flight). raw: only the light of the scene and its air, into this target
    render(scene, camera, groundY, sunDir, time, steady = false, raw = null) {
      renderer.getDrawingBufferSize(sz); steady &&= !renderer.xr.isPresenting;
      const full = sz.clone(); sz.multiplyScalar(this.scale).round();
      if (rt.width !== sz.x || rt.height !== sz.y) { rt.setSize(sz.x, sz.y); aoRT.setSize(Math.ceil(sz.x / 2), Math.ceil(sz.y / 2)); }
      u.uPx.value.set(1 / sz.x, 1 / sz.y); aoMat.uniforms.uFocal.value = camera.projectionMatrix.elements[5];
      if (steady) still.aim(camera, sz.x, sz.y, full.x, full.y); else still.free();
      u.uInvProj.value.copy(camera.projectionMatrixInverse);
      u.uCamRot.value.setFromMatrix4(camera.matrixWorld);
      u.uLogF.value = 1 / Math.log2(camera.far + 1);
      u.uNear.value = camera.near; u.uFar.value = camera.far;
      u.uCamY.value = camera.position.y - groundY;
      u.uAspect.value = raw ? camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0] : full.x / Math.max(1, full.y);
      u.uTime.value = time % 100;
      sp.copy(sunDir).multiplyScalar(1e5).add(camera.position).project(camera);
      const inFront = sp.z < 1 && u.uEye.value.x * sunDir.x + u.uEye.value.y * sunDir.y + u.uEye.value.z * sunDir.z > -0.05 - Math.sqrt(2 * u.uEye.value.w / u.uRp.value) && Math.abs(sp.x) < 1.3 && Math.abs(sp.y) < 1.3;
      u.uSunOn.value = inFront && !raw ? 1 : 0; u.uRaw.value = raw ? 1 : 0;
      u.uSunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.clear();
      const w = this.clear && this.water?.visible && this.water.geometry.index?.count && !renderer.xr.isPresenting ? this.water.material.uniforms : null;
      if (this.water) this.water.material.uniforms.uScene.value = w ? 1 : 0;
      const tm = renderer.toneMapping;
      if (w) {                              // first everything else, then the water with what is in front of it
        if (behind.width !== sz.x || behind.height !== sz.y) behind.setSize(sz.x, sz.y);
        camera.layers.disable(AFTER);
        renderer.render(scene, camera);
        renderer.toneMapping = THREE.NoToneMapping; quad.material = copyMat; renderer.setRenderTarget(behind); renderer.render(pscene, pcam); renderer.toneMapping = tm;
        w.tScene.value = u.tBehind.value = behind.texture; w.uScenePx.value.copy(u.uPx.value); w.uProj.value.copy(camera.projectionMatrix);
        renderer.setRenderTarget(rt);
        const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; camera.layers.set(AFTER);
        renderer.render(scene, camera);
        renderer.shadowMap.autoUpdate = shadows; camera.layers.enable(0);
      } else renderer.render(scene, camera);
      renderer.toneMapping = THREE.NoToneMapping;
      quad.material = aoMat; renderer.setRenderTarget(aoRT); renderer.render(pscene, pcam);
      // (haze: 1/m; none in a vacuum, more where there is dust)
      const map = sun?.shadow.map, beams = map && sun.intensity > 0 && this.beams; u.uBeam.value = beams ? (atmoU.uAtmOn.value > 0 ? 0.00035 * (1 + atmoU.uDusty.value) : 0) : 0;
      if (u.uBeam.value > 0) {
        const b = beamMat.uniforms, sh = sun.shadow; b.tShadow.value = map.depthTexture; b.uM0.value = sh.getMatrix(0); b.uM1.value = sh.getMatrix(1); b.uStep.value.set(sh.near * 0.95, sh.far); b.uFrom.value.setFromMatrixPosition(camera.matrixWorld);
        const w2 = Math.ceil(sz.x / 2), h2 = Math.ceil(sz.y / 2); if (beamRT.width !== w2 || beamRT.height !== h2) beamRT.setSize(w2, h2);
        quad.material = beamMat; renderer.setRenderTarget(beamRT); renderer.render(pscene, pcam);
      }
      if (!raw) glow.render(rt.texture, sz.x, sz.y, 30); u.tGlow.value = raw ? null : glow.wide;
      u.uVol.value = volume && field.tNoise.value ? volume.on : 0;
      if (u.uVol.value > 0) { volume.size(sz.x, sz.y); volume.mat.uniforms.uCamXZ.value.set(camera.position.x, camera.position.z, u.uEye.value.w); quad.material = volume.mat; renderer.setRenderTarget(volume.rt); renderer.render(pscene, pcam); }
      quad.material = mat; renderer.toneMapping = THREE.AgXToneMapping;
      const ex = renderer.toneMappingExposure; renderer.toneMappingExposure = ex * 1.75;
      u.uGrain.value = steady ? 0 : 1; u.uOver.value = steady || raw ? 1 : u.uFade.value;
      renderer.setRenderTarget(raw ?? (steady ? still.target : prev));
      const auto = renderer.autoClear; if (u.uOver.value < 1) renderer.autoClear = false;      // over what is already there
      renderer.render(pscene, pcam);
      renderer.autoClear = auto;
      if (steady) still.draw(camera, quad, pscene, pcam, prev); else if (raw) renderer.setRenderTarget(prev);
      renderer.toneMapping = tm; renderer.toneMappingExposure = ex;
    },
    dispose() { volume?.dispose(); glow.dispose(); still.dispose(); beamRT?.dispose(); beamMat?.dispose(); behind.dispose(); copyMat.dispose(); aoRT.dispose(); aoMat.dispose(); rt.dispose(); depth.dispose(); mat.dispose(); quad.geometry.dispose(); },
  };
}
