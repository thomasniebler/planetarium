// The cumulus from the air: the same clouds that are painted on the sky from below (clouds.js), but walked through along
// every line of sight, so that one can look down on them, fly between them and see hills stand in them. Drawn at half
// the resolution into a picture of its own: rgb light, a what comes through; the composite (post.js) lays it over.
import * as THREE from 'three';
import { ATMO_GLSL } from './atmosphere.js';
import { FIELD } from './clouds.js';

export function createCloudVolume({ atmoU, cloudU, field, post, VIEWW }) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType });
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...atmoU, ...field, uOff: { value: cloudU.uCloudSun.value }, tDepth: post.tDepth, uInvProj: post.uInvProj, uCamRot: post.uCamRot, uLogF: post.uLogF, uLogDepth: post.uLogDepth, uNear: post.uNear, uFar: post.uFar, uCamXZ: { value: new THREE.Vector3() }, uTime: post.uTime, uSunTop: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', depthTest: false, depthWrite: false,
    fragmentShader: /* glsl */`
      ${ATMO_GLSL}${FIELD.replace('uniform vec2 uOff', 'uniform vec4 uOff').replaceAll('- uOff)', '- uOff.xy)')}
      uniform sampler2D tDepth; uniform mat4 uInvProj; uniform mat3 uCamRot; uniform vec3 uSunTop; uniform float uLogF, uLogDepth, uNear, uFar, uTime; uniform vec3 uCamXZ; varying vec2 vUv;
      ${VIEWW}
      // where the line of sight crosses the sphere at height ht: near and far, or none (x > y)
      vec2 shell(float mu, float ht) {
        float h = uCamXZ.z, b = (uRp + h) * mu, c = (h - ht) * (2.0 * uRp + h + ht), q = b * b - c;
        if (q < 0.0) return vec2(1.0, -1.0);
        q = sqrt(q); return mu < 0.0 ? vec2(c / (-b + q), -b + q) : vec2(-b - q, -c / (b + q));
      }
      float hg(float mu, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5); }
      void main() {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 dV = normalize(v.xyz / v.w), d = uCamRot * dV;
        float dz = texture2D(tDepth, vUv).x, end = dz < 1.0 ? viewW(dz) / max(1e-4, -dV.z) : 1e7, h = uCamXZ.z, mu = dot(d, uEye.xyz);
        vec2 a = shell(mu, uLayer.y), b = shell(mu, uLayer.x); float t0, t1;
        if (h > uLayer.y) { if (a.x > a.y || a.x < 0.0) return; t0 = a.x; t1 = b.x < b.y ? b.x : a.y; }
        else if (h > uLayer.x) { t0 = 0.0; t1 = b.x < b.y && b.x > 0.0 ? b.x : a.y; }
        else { t0 = b.y; t1 = a.y; }
        t1 = min(min(t1, end), t0 + 24000.0); if (t1 <= t0 || t0 > 70000.0) return;
        float n = 48.0, dt = max((t1 - t0) / n, 14.0), jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uTime * 60.0, 64.0) * 5.588238, vec2(0.06711056, 0.00583715))));
        float m = dot(d, uSunDir), ph = mix(hg(m, 0.72), hg(m, -0.2), 0.55), through = 1.0, far = 0.0, wsum = 0.0, t = t0 + jit * dt; vec3 Lc = vec3(0.0);
        vec3 sunL = uSunTop / 3.14159, amb = uSkyAmb;
        for (int i = 0; i < 60; i++) {
          if (t > t1 || through < 0.01) break;
          vec3 p = vec3(uCamXZ.x + d.x * t, h + t * mu + t * t * (1.0 - mu * mu) / (2.0 * uRp), uCamXZ.y + d.z * t);
          float den = density(p, t < 14000.0);
          // the pattern repeats every 18 km: further off, larger weather breaks it up
          if (den > 0.0 && t > 12000.0) den *= mix(1.0, smoothstep(0.34, 0.56, texture(tNoise, vec3(p.xz / 210000.0, 0.37)).r), smoothstep(12000.0, 40000.0, t));
          if (den > 0.0) {
            float od = 0.0, ls = 70.0; vec3 q = p; for (int k = 0; k < 4; k++) { q += uSunDir * ls; od += density(q, false) * ls; ls *= 1.9; }
            float od2 = od * 0.03, hh = (p.y - uLayer.x) / (uLayer.y - uLayer.x);
            float inS = exp(-od2) * ph + 0.55 * exp(-od2 * 0.28) + 0.18 * exp(-od2 * 0.07);
            vec3 S = sunL * inS * 0.85 + amb * (0.45 + 0.65 * hh);
            float al = 1.0 - exp(-den * 0.045 * dt); Lc += through * al * S; far += through * al * t; wsum += through * al; through *= 1.0 - al;
          }
          t += dt;
        }
        if (wsum <= 0.0) return;
        vec3 T; float dist = far / wsum; vec3 A = atmoAerial(d, dist, 0.5 * (h + uLayer.x), T);
        float k = smoothstep(70000.0, 35000.0, dist);
        gl_FragColor = vec4((Lc * T + A * (1.0 - through)) * k, mix(1.0, through, k));
      }`,
  });
  return {
    rt, mat, on: 0,       // on: how much of it is shown, 0..1
    size(w, h) { w = Math.ceil(w / 2); h = Math.ceil(h / 2); if (rt.width !== w || rt.height !== h) rt.setSize(w, h); },
    dispose() { rt.dispose(); mat.dispose(); },
  };
}
