// Supernova on demand: any star of the catalogue can be blown up. What is shown:
//  - the flash, following the light curve of a real core-collapse supernova (timetravel.js), at the brightness it
//    has from where the camera is;
//  - the remnant: a shell of gas flying apart at 6,000 km/s (2 % of the speed of light);
//  - the light front: the sphere the news of the explosion has reached so far. With "light travel time" on, the
//    star looks untouched until that sphere has passed the camera.
import * as THREE from 'three';
import { REL_GLSL } from './relativity.js';
import { emissionTime } from './lightcone.js';
import { supernovaMag } from './timetravel.js';
import { PC_LY } from './skymath.js';

const SHELL_C = 0.02; // expansion speed of the shell in units of c
const additive = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export function createSupernova({ group, rel }) {
  // glare: a screen-facing quad whose size in pixels follows the apparent magnitude
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 100 }, uView: { value: new THREE.Vector2(1, 1) }, uGain: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) }, ...rel },
    vertexShader: /* glsl */ `uniform float uPx; uniform vec2 uView; varying vec2 vP; ${REL_GLSL}
      void main(){
        vP = position.xy;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float D; mv.xyz = aberrate(mv.xyz, D);
        gl_Position = projectionMatrix * mv;
        if (mv.z > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        else gl_Position.xy += position.xy * uPx / uView * gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `uniform float uGain; uniform vec3 uCol; varying vec2 vP;
      void main(){
        float r = length(vP);
        if (r > 1.0) discard;
        float edge = 1.0 - smoothstep(0.6, 1.0, r);
        float core = exp(-r * r * 1400.0) * 4.0, halo = 0.0035 / (r * r + 0.003), spikes = 0.0;
        vec2 a = abs(vP); spikes = 0.02 / (a.x * 40.0 + 0.02) * exp(-a.y * 9.0) + 0.02 / (a.y * 40.0 + 0.02) * exp(-a.x * 9.0);
        gl_FragColor = vec4((vec3(core) + uCol * (halo + spikes)) * uGain * edge, 1.0);
      }`,
    ...additive,
  }));
  const bubble = (inner, col) => new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uCol: { value: new THREE.Color(...col) }, uT: { value: 0 }, ...rel },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec3 vO; ${REL_GLSL}
      void main(){ vO = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(mv.xyz);
        float D; mv.xyz = aberrate(mv.xyz, D); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uOpacity; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; varying vec3 vO;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float rim = pow(1.0 - abs(dot(normalize(vN), vV)), ${inner ? '2.2' : '5.0'});       // a thin shell is brightest at its edge
        float f = ${inner ? '0.35 + 1.3 * pow(n3(vO * 5.0) * 0.6 + n3(vO * 13.0) * 0.4, 2.0)' : '1.0'};
        gl_FragColor = vec4(uCol * rim * f * uOpacity, 1.0);
      }`,
    side: THREE.DoubleSide, ...additive,
  }));
  const shell = bubble(true, [1.0, 0.45, 0.5]), front = bubble(false, [0.45, 0.65, 1.0]);
  for (const m of [glare, shell, front]) { m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; group.add(m); }
  glare.renderOrder = 8; shell.renderOrder = 5; front.renderOrder = 5;

  const nova = { item: null, t: 0, seen: -1, mag: Infinity };
  const place = (mesh, c, r) => { mesh.matrix.set(r, 0, 0, c[0], 0, r, 0, c[1], 0, 0, r, c[2], 0, 0, 0, 1); mesh.matrixWorldNeedsUpdate = true; };

  return {
    nova,
    ignite(item) { nova.item = item; nova.t = 0; nova.seen = -1; nova.mag = Infinity; },
    reset() { nova.item = null; for (const m of [glare, shell, front]) m.visible = false; },
    // dYears: time passing at the star; camLocal: camera in the group's parsecs; lightTime: wait for the light?
    update({ dYears, camLocal, lightTime, fade, viewport, pixelRatio, brightness }) {
      const it = nova.item;
      if (!it) return null;
      nova.t += dYears;
      const c = it.local, dLy = Math.hypot(c[0] - camLocal[0], c[1] - camLocal[1], c[2] - camLocal[2]) * PC_LY;
      nova.delay = lightTime ? dLy : 0;
      nova.seen = emissionTime(nova.t, nova.delay);                       // years since the flash, as seen from the camera
      nova.distLy = dLy;
      const M = supernovaMag(nova.seen * 365.25);
      nova.mag = M + 5 * Math.log10(Math.max(dLy / PC_LY, 1e-6) / 10);
      const lit = nova.seen >= 0 && fade > 0.002;
      glare.visible = lit && nova.mag < 9;
      if (glare.visible) {
        place(glare, c, 1);
        const u = glare.material.uniforms;
        u.uPx.value = Math.min(1600, 22 * Math.pow(10, -0.085 * nova.mag)) * pixelRatio;
        u.uView.value.set(viewport.x, viewport.y);
        u.uGain.value = fade * Math.min(2.2, 0.35 + 0.12 * Math.max(0, 6 - nova.mag)) * (0.6 + 0.4 * brightness);
        const hot = Math.exp(-Math.max(nova.seen * 365.25, 0) / 40);   // blue-white at first, then yellow, then the red of hydrogen
        u.uCol.value.setRGB(0.75 + 0.25 * (1 - hot), 0.8 - 0.25 * (1 - hot), 0.6 + 0.4 * hot);
      }
      const rShell = SHELL_C * Math.max(nova.seen, 0) / PC_LY;  // parsecs
      shell.visible = lit && rShell > 1e-7;
      if (shell.visible) {
        place(shell, c, rShell);
        // glows for some tens of thousands of years, thinning out as it sweeps up the gas around it
        shell.material.uniforms.uOpacity.value = fade * 1.4 * Math.min(1, nova.seen * 20) / (1 + nova.seen / 30000);
      }
      front.visible = lightTime && fade > 0.002 && nova.t > 0;
      if (front.visible) { place(front, c, nova.t / PC_LY); front.material.uniforms.uOpacity.value = fade * 0.5; }
      return nova;
    },
  };
}
