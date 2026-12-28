// How a year of the silent civilization looks (silence.js says what there is to see, silence-panel.js has the clock).
// Invented, and drawn to be seen: the glows and lines have a size on the screen, not in space. Places and radii are true.
import * as THREE from 'three';
import { LY_KPC, eqToScene } from './skymath.js';
import { SHELL_V, material, uniforms } from './encounter-view.js';

export const colourOf = (i) => new THREE.Color().setHSL(((i % 11) * 4 / 11 + 0.1) % 1, 0.95, 0.62);      // by the star's place in the list, so it says nothing about who came from where
const GOLD = '#ffd46a', PATHS = 4;

// a sphere seen as its rim; the trailing edge is dashed, so that the two can be told apart without colour
const SHELL_F = /* glsl */ `
  varying vec3 vN, vV; uniform float uShow, uLast; uniform vec3 uTint;
  void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))), rim = mix(pow(f, 9.0) + 0.05 * f * f, 1.2 * pow(f, 13.0), uLast);
    float a = atan(vN.y, vN.x), dash = mix(1.0, smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(a * 48.0)), uLast);
    gl_FragColor = vec4(mix(uTint, vec3(1.0), 0.25 * pow(f, 20.0)) * rim * dash * uShow, 1.0); }`;
const PATH_V = /* glsl */ `
  uniform vec3 uA, uB; uniform float uWide; uniform vec2 uView; varying vec2 vP;
  void main(){
    vec4 a = projectionMatrix * modelViewMatrix * vec4(uA, 1.0), b = projectionMatrix * modelViewMatrix * vec4(uB, 1.0), p = mix(a, b, position.x);
    vec2 d = (b.xy / b.w - a.xy / a.w) * uView; d = length(d) > 1e-6 ? normalize(d) : vec2(1.0, 0.0);
    p.xy += vec2(-d.y, d.x) * position.y * uWide / uView * p.w; gl_Position = p; vP = position.xy;
  }`;
const PATH_F = /* glsl */ `
  uniform vec3 uTint; varying vec2 vP;
  void main(){ float across = 1.0 - abs(vP.y); gl_FragColor = vec4(mix(uTint, vec3(1.0), 0.5 * pow(across, 12.0)) * (pow(across, 5.0) + 0.25 * across * across) * mix(0.35, 1.0, vP.x), 1.0); }`;

export function createSilenceView({ scene, glow, sites }) {
  const map = new THREE.Group(), things = [], own = (x) => { things.push(x); return x; };
  const add = (object, order) => { object.frustumCulled = false; object.renderOrder = order; object.visible = false; map.add(object); return object; };
  const place = (ly, v = new THREE.Vector3()) => v.set(...eqToScene(ly)).multiplyScalar(LY_KPC);
  const spot = (color, order) => add(new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glow, color, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }))), order);
  const ball = own(new THREE.SphereGeometry(1, 96, 64));
  const strip = own(new THREE.BufferGeometry()); strip.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); strip.setIndex([0, 1, 2, 1, 3, 2]);
  const shell = (color, last) => add(new THREE.Mesh(ball, own(material(SHELL_V, SHELL_F, uniforms({ uShow: 0, uLast: last, uTint: color })))), 8);
  const stars = new Map(sites.map((s, i) => {
    const color = colourOf(i), dot = spot('#8fa3c8', 9), at = place(s.xyz); dot.visible = true; dot.position.copy(at); dot.scale.setScalar(0.012);
    const light = spot(color, 10), lead = shell(color, 0), trail = shell(color, 1);
    for (const o of [light, lead, trail]) o.position.copy(at);
    return [s.id, { at, dot, light, lead, trail, color }];
  }));
  const paths = Array.from({ length: PATHS }, () => ({ line: add(new THREE.Mesh(strip, own(material(PATH_V, PATH_F, uniforms({ uA: new THREE.Vector3(), uB: new THREE.Vector3(), uWide: 5, uView: new THREE.Vector2(1, 1), uTint: new THREE.Color() })))), 9), head: spot('#ffffff', 11) }));
  const earth = spot(GOLD, 10); earth.visible = true;
  scene.add(map);

  const far = (r) => Math.max(0, Math.min(1, (24 - r) / 10));      // a shell that has left the picture fades away
  return {
    map, stars, paths, earth, place,
    update(picture, { t = 0, calm = false, width, height }) {
      const beat = calm ? 1 : 1 + 0.12 * Math.sin(t * 5);
      for (const s of stars.values()) s.light.visible = s.lead.visible = s.trail.visible = false;
      for (const { id, silent, lead, trail } of picture.settlements) {
        const s = stars.get(id), live = silent === null;
        s.light.visible = true; s.light.scale.setScalar(live ? 0.075 * beat : 0.034); s.light.material.opacity = live ? 1 : 0.55;
        for (const [mesh, r, show] of [[s.lead, lead, 0.95], [s.trail, trail, 0.9]]) {
          mesh.visible = r > 0 && far(r) > 0; if (!mesh.visible) continue;
          mesh.scale.setScalar(r * LY_KPC); mesh.material.uniforms.uShow.value = show * far(r);
        }
      }
      paths.forEach(({ line, head }, i) => {
        const p = picture.probes[i]; line.visible = !!p; head.visible = !!p && !p.arrived; if (!p) return;
        const u = line.material.uniforms; place(p.a, u.uA.value); place(p.b, u.uB.value); u.uTint.value.copy(stars.get(p.from).color); u.uView.value.set(width, height); u.uWide.value = Math.max(5, height * 0.006);
        head.position.copy(u.uB.value); head.scale.setScalar(0.028 * beat);
      });
      const hears = picture.hearing.length > 0;
      earth.scale.setScalar(hears ? 0.08 * beat : 0.045); earth.material.color.set(GOLD); if (hears) earth.material.color.lerp(stars.get(picture.hearing[0]).color, 0.5);
    },
    dispose() { scene.remove(map); for (const x of things) x.dispose(); },
  };
}
