// The sky behind every scene, drawn inside the 3D scene so it turns with the camera: a faint coloured
// nebula on a sphere around the camera, plus point stars. Call follow(camera) once per frame.
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';

function starPoints({ count, seed, band, size, dim }) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), v = new THREE.Vector3();
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    do v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    v.normalize();
    if (band && i % 2 && Math.abs(v.dot(band)) > 0.25 * rnd()) { i--; continue; } // half the stars hug the band
    pos.set([v.x, v.y, v.z], i * 3);
    const b = (0.25 + 0.75 * Math.pow(rnd(), 3)) * dim, t = rnd();
    col.set([b * (0.8 + 0.2 * t), b * 0.9, b * (1.0 - 0.25 * t)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, depthWrite: false, depthTest: false }));
}

// tint: nebula colour; band: strength of a Milky-Way-like band (0 for scenes that look at galaxies from outside)
export function createSky(scene, { stars = 9000, starSize = 1.6, seed = 12345, tint = [0.32, 0.26, 0.5], band = 1, nebula = true, radius = 1, dim = 1 } = {}) {
  const pole = new THREE.Vector3(0.45, 0.5, 0.74).normalize();
  const group = new THREE.Group();
  if (nebula) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTint: { value: new THREE.Vector3(...tint) }, uPole: { value: pole }, uBand: { value: band } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uTint; uniform vec3 uPole; uniform float uBand; varying vec3 vD;
        ${NOISE_GLSL}
        void main(){
          vec3 d = normalize(vD);
          float clouds = fbm(d * 2.2 + 11.0, 4), fine = fbm(d * 6.0 + 3.0, 3);
          float lat = dot(d, uPole);
          float bandGlow = uBand * exp(-lat * lat * 22.0) * (0.55 + 0.6 * fine);
          float patches = smoothstep(0.05, 0.6, clouds) * (0.35 + 0.65 * (1.0 - uBand));
          vec3 warm = vec3(uTint.b, uTint.g * 0.8, uTint.r) * 0.8;
          vec3 c = uTint * (0.10 * patches + 0.16 * bandGlow) + warm * 0.05 * smoothstep(0.1, 0.7, fine) * patches;
          gl_FragColor = vec4(c + vec3(0.006, 0.008, 0.016), 1.0);
        }`,
      side: THREE.BackSide, depthWrite: false, depthTest: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    dome.renderOrder = -10; dome.frustumCulled = false;
    group.add(dome);
  }
  const pts = starPoints({ count: stars, seed, band: band > 0 ? pole : null, size: starSize, dim });
  pts.renderOrder = -9; pts.frustumCulled = false;
  group.add(pts);
  group.scale.setScalar(radius);
  scene.add(group);
  return { group, follow(camera) { group.position.copy(camera.position); } };
}
