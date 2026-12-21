// Full-screen composite for the surface (normal quality only; LOW renders straight to the screen with fog instead).
// The scene is rendered into a linear HDR target with a depth texture; this pass then
//  - adds aerial perspective: every pixel's view distance is rebuilt from the (logarithmic) depth buffer and the
//    same single-scattering model as the sky dome gives its transmittance and in-scattered light, so mountains fade
//    into exactly the colour of the sky behind them (blue on Earth, butterscotch on Mars, orange on Titan);
//  - adds a cheap bloom from two coarse mip levels of the HDR image (bright lava, windows, the sun's disc);
//  - adds a soft glare around the sun when it is not hidden behind terrain (5 depth taps at the sun's position);
//  - tone-maps (ACES filmic, via three's own chunk) and converts to sRGB.
import * as THREE from 'three';
import { ATMO_GLSL, SKY_E } from './atmosphere.js';

export function createPost(renderer, atmoU) {
  const ctxAA = renderer.getContext().getContextAttributes?.()?.antialias;
  const depth = new THREE.DepthTexture(1, 1);
  depth.type = THREE.UnsignedIntType;
  const rt = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthTexture: depth, samples: ctxAA ? 4 : 0,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true,
  });
  const u = {
    ...atmoU,
    tColor: { value: rt.texture }, tDepth: { value: depth },
    uInvProj: { value: new THREE.Matrix4() }, uCamRot: { value: new THREE.Matrix3() },
    uLogF: { value: 1 }, uLogDepth: { value: renderer.capabilities.logarithmicDepthBuffer ? 1 : 0 },
    uNear: { value: 0.05 }, uFar: { value: 4e5 }, uCamY: { value: 0 },
    uSunUV: { value: new THREE.Vector2(-9, -9) }, uSunOn: { value: 0 }, uAspect: { value: 1 },
    uBloom: { value: 1 }, uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      ${ATMO_GLSL}
      uniform sampler2D tColor, tDepth; uniform mat4 uInvProj; uniform mat3 uCamRot;
      uniform float uLogF, uLogDepth, uNear, uFar, uCamY, uSunOn, uAspect, uBloom, uTime; uniform vec2 uSunUV;
      varying vec2 vUv;
      float viewW(float dz) {           // distance along the view axis from a depth-buffer value
        if (uLogDepth > 0.5) return exp2(dz / uLogF) - 1.0;
        float z = dz * 2.0 - 1.0;
        return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
      }
      void main() {
        vec3 c = texture2D(tColor, vUv).rgb;
        float dz = texture2D(tDepth, vUv).x;
        vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 dirV = normalize(v.xyz / v.w);
        vec3 dW = uCamRot * dirV;
        if (dz < 1.0) {
          float dist = viewW(dz) / max(1e-4, -dirV.z);
          if (dist < 2.0e5) {
            vec3 T;
            vec3 L = atmoAerial(dW, dist, uCamY + 0.5 * dW.y * dist, T);
            c = c * T + L;
          }
        }
        // poor man's bloom: what is left above a threshold in two blurry mip levels
        vec3 b1 = textureLod(tColor, vUv, 4.0).rgb, b2 = textureLod(tColor, vUv, 6.0).rgb;
        c += (max(b1 - 1.2, 0.0) * 0.18 + max(b2 - 0.8, 0.0) * 0.22) * uBloom;
        // sun glare, dimmed by how much of the sun's disc the depth buffer says is covered
        if (uSunOn > 0.0) {
          float vis = 0.0;
          vec2 o = vec2(0.004 / uAspect, 0.004);
          vis += step(0.99999, texture2D(tDepth, uSunUV).x);
          vis += step(0.99999, texture2D(tDepth, uSunUV + vec2(o.x, 0.0)).x);
          vis += step(0.99999, texture2D(tDepth, uSunUV - vec2(o.x, 0.0)).x);
          vis += step(0.99999, texture2D(tDepth, uSunUV + vec2(0.0, o.y)).x);
          vis += step(0.99999, texture2D(tDepth, uSunUV - vec2(0.0, o.y)).x);
          vis *= 0.2 * uSunOn;
          vec2 dv = (vUv - uSunUV) * vec2(uAspect, 1.0);
          float r = length(dv);
          vec3 sunC = uSunE / ${SKY_E.toFixed(3)} * atmoSunT();
          float glare = 0.35 * exp(-r * 9.0) + 0.06 / (1.0 + r * r * 400.0);
          // faint six-fold star streaks from the visor
          float a = atan(dv.y, dv.x);
          glare += 0.05 * pow(abs(cos(a * 3.0)), 60.0) * exp(-r * 5.0);
          c += sunC * glare * vis;
        }
        // a touch more colour (ACES flattens saturation in the highlights), gentle vignette, dither against banding
        c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.12), 0.0);
        c *= 1.0 - 0.22 * dot(vUv - 0.5, vUv - 0.5) * 2.0;
        c += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.004;
        gl_FragColor = vec4(max(c, 0.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const pscene = new THREE.Scene();
  pscene.add(quad);
  const pcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const sz = new THREE.Vector2(), sp = new THREE.Vector3();

  return {
    target: rt,
    // Render `scene` through the HDR target and composite to the screen (current render target = null).
    render(scene, camera, groundY, sunDir, time) {
      renderer.getDrawingBufferSize(sz);
      if (rt.width !== sz.x || rt.height !== sz.y) rt.setSize(sz.x, sz.y);
      u.uInvProj.value.copy(camera.projectionMatrixInverse);
      u.uCamRot.value.setFromMatrix4(camera.matrixWorld);
      u.uLogF.value = 1 / Math.log2(camera.far + 1);
      u.uNear.value = camera.near; u.uFar.value = camera.far;
      u.uCamY.value = camera.position.y - groundY;
      u.uAspect.value = sz.x / Math.max(1, sz.y);
      u.uTime.value = time % 100;
      sp.copy(sunDir).multiplyScalar(1e5).add(camera.position).project(camera);
      const inFront = sp.z < 1 && Math.abs(sp.x) < 1.3 && Math.abs(sp.y) < 1.3;
      u.uSunOn.value = inFront && sunDir.y > -0.05 ? 1 : 0;
      u.uSunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(prev);
      renderer.render(pscene, pcam);
    },
    dispose() { rt.dispose(); depth.dispose(); mat.dispose(); quad.geometry.dispose(); },
  };
}
