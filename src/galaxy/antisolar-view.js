// How the band looks from outside (antisolar.js says what is in it): a flat disc round the Sun, for the band is thinner than a
// line at this scale (0.53 degrees, about 1.2 light-years at 135), and a beam that points away from the Sun like a lighthouse's.
// Places are measured. Dots have a size on the screen, not in space.
import * as THREE from 'three';
import { LY_KPC, RAD, eqToScene } from './skymath.js';
import { PILOT, SHOWN_LY, eclToEq, pilotSpan } from './antisolar.js';
import { material, uniforms } from './encounter-view.js';

export const NEAR_DAYS = 3;      // degrees of longitude, so about as many days: how close counts as "passing now"
const DISC_V = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const DISC_F = /* glsl */ `
  varying vec2 vP; uniform float uLon, uNear, uFar; uniform vec2 uPilot;
  float line(float x, float w){ float a = fwidth(x) * w; return 1.0 - smoothstep(a * 0.5, a, abs(x)); }
  void main(){
    float r = length(vP); if (r > 1.0) discard;
    float a = atan(vP.y, vP.x), behind = mod(uLon - a, 6.2831853), off = min(behind, 6.2831853 - behind);
    vec3 c = vec3(0.16, 0.24, 0.55) * (0.10 + 0.16 * r * r) + vec3(0.35, 0.5, 0.95) * 0.5 * line(r - 0.996, 2.0);
    c += vec3(1.0, 0.62, 0.2) * (0.34 * exp(-behind * 5.0) + 0.9 * exp(-off * off * 1600.0)) * smoothstep(0.0, 0.05, r);
    float in0 = mod(a - uPilot.x, 6.2831853), span = mod(uPilot.y - uPilot.x, 6.2831853);
    if (in0 < span) {      // where the pilot listened: outlines only, for its beam covered a small part of the band's height
      vec3 t = vec3(0.1, 0.95, 0.85);
      c += t * (0.05 + 0.7 * smoothstep(0.982, 0.987, r) + 0.8 * line(r - uNear, 2.0) + 0.8 * line(r - uFar, 2.0) * step(0.5, fract(in0 / span * 14.0)));
    } else c += vec3(0.1, 0.95, 0.85) * 0.5 * step(0.02, r) * (exp(-pow(min(6.2831853 - in0, in0 - span) * r * 260.0, 2.0)));
    gl_FragColor = vec4(c, 1.0);
  }`;
const DOT_V = /* glsl */ `
  attribute float aLon, aEdge; uniform float uLon, uPx, uChosen; varying float vLit, vEdge, vChosen;
  void main(){
    float d = abs(mod(aLon - uLon + 540.0, 360.0) - 180.0); vLit = exp(-d * d / 18.0); vEdge = aEdge; vChosen = abs(float(gl_VertexID) - uChosen) < 0.5 ? 1.0 : 0.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx * max(9.0 + 21.0 * vLit, 30.0 * vChosen);
  }`;
const DOT_F = /* glsl */ `
  varying float vLit, vEdge, vChosen; uniform float uPx;
  void main(){
    float px = max(9.0 + 21.0 * vLit, 30.0 * vChosen), r = length(gl_PointCoord - 0.5) * px, body = 4.0 + 3.0 * vLit;      // in CSS pixels
    float dot_ = 1.0 - smoothstep(body * 0.45, body * 0.75, r), ring = 1.0 - smoothstep(0.7, 1.6, abs(r - body * 0.75));
    vec3 tint = mix(vec3(1.0, 0.83, 0.42), vec3(1.0, 0.35, 0.95), vEdge);
    vec3 c = tint * mix(dot_, ring, vEdge) * (0.65 + 1.1 * vLit) + tint * vLit * 0.8 * exp(-r * r / 40.0) * (1.0 - smoothstep(12.0, 15.0, r)) + vec3(1.0) * vChosen * (1.0 - smoothstep(0.6, 1.4, abs(r - 13.0)));
    gl_FragColor = vec4(c, 1.0);
  }`;

export function createAntisolarView({ scene, glow, stars }) {
  const map = new THREE.Group(), things = [], own = (x) => { things.push(x); return x; };
  const add = (o, order) => { o.frustumCulled = false; o.renderOrder = order; map.add(o); return o; };
  const place = (eq, v = new THREE.Vector3()) => v.set(...eqToScene(eq)).multiplyScalar(LY_KPC);
  const at = (lon, ly, v) => place(eclToEq([Math.cos(lon * RAD) * ly, Math.sin(lon * RAD) * ly, 0]), v);
  const [a, b] = pilotSpan().map((x) => x * RAD);
  const disc = add(new THREE.Mesh(own(new THREE.CircleGeometry(1, 128)), own(material(DISC_V, DISC_F, uniforms({ uLon: 0, uNear: PILOT.reachLy[0] / SHOWN_LY, uFar: PILOT.reachLy[1] / SHOWN_LY, uPilot: new THREE.Vector2(a, b) })))), 8);
  const axis = (v) => new THREE.Vector3(...eqToScene(eclToEq(v)));
  disc.matrixAutoUpdate = false; disc.matrix.makeBasis(axis([1, 0, 0]), axis([0, 1, 0]), axis([0, 0, 1])).scale(new THREE.Vector3().setScalar(SHOWN_LY * LY_KPC));
  const g = own(new THREE.BufferGeometry()), v = new THREE.Vector3();
  g.setAttribute('position', new THREE.Float32BufferAttribute(stars.flatMap((s) => place(s.xyz, v).toArray()), 3));
  g.setAttribute('aLon', new THREE.Float32BufferAttribute(stars.map((s) => s.lon), 1)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(stars.map((s) => +(s.class === 'edge')), 1));
  const dots = add(new THREE.Points(g, own(material(DOT_V, DOT_F, uniforms({ uLon: 0, uPx: 1, uChosen: -1 })))), 10);
  const sun = add(new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glow, color: '#ffd46a', transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }))), 9); sun.scale.setScalar(0.05);
  scene.add(map);
  return {
    map, at, place,
    update({ lon, chosen, px }) {
      disc.material.uniforms.uLon.value = lon * RAD; const u = dots.material.uniforms; u.uLon.value = lon; u.uPx.value = px; u.uChosen.value = chosen;
    },
    dispose() { scene.remove(map); for (const x of things) x.dispose(); },
  };
}
