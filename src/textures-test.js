// Dev page for the procedural texture baker. Not part of the build.
// ?items=type[:seed[:r,g,b[:flags]]];...   flags: c = clouds, l = lights
// ?size=1024  ?time=1 (bake timings only)
import * as THREE from 'three';
import { createBaker } from './textures.js';

const q = new URLSearchParams(location.search);
const size = +(q.get('size') || 1024);
const items = (q.get('items') || 'earth:4.1::c;mars:7.7;jupiter:11.5').split(';').filter(Boolean).map((s) => {
  const [tex, seed, tint, flags = ''] = s.split(':');
  const def = { tex, seed: seed ? +seed : 1 };
  if (tint) def.tint = tint.split(',').map(Number);
  if (flags.includes('c')) def.clouds = true;
  if (flags.includes('l')) def.lights = true;
  const lon = flags.match(/v(-?\d+)/); def.view = lon ? +lon[1] : 180;
  return def;
});
const ROW = 256, W = 512 + 256 * 2;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, ROW * items.length);
renderer.autoClear = false;
document.body.appendChild(renderer.domElement);
const bake = createBaker(renderer);
const gl = renderer.getContext();
const sync = () => { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };

window.__timings = {};
if (q.get('time')) {
  { sync(); const t0 = performance.now(); const o = bake({ tex: 'earth', clouds: true }, 64); sync(); window.__timings.compile = Math.round(performance.now() - t0); for (const k in o) o[k].dispose(); }
  setTimeout(() => {
  for (const def of items) {
    for (const sz of [512, 2048]) {
      sync(); const t0 = performance.now();
      const out = bake(def, sz); sync();
      window.__timings[`${def.tex}@${sz}`] = Math.round(performance.now() - t0);
      for (const k in out) out[k].dispose();
    }
  }
  window.__done = true;
  }, 0);
} else {
  const lab = document.getElementById('lab');
  const flatScene = new THREE.Scene(), ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial());
  flatScene.add(plane);
  const geo = new THREE.SphereGeometry(1, 128, 64);
  items.forEach((def, i) => {
    const out = bake(def, size);
    const y0 = ROW * (items.length - 1 - i);
    plane.material.map = out.map; plane.material.needsUpdate = true;
    renderer.setViewport(0, y0, 512, 256); renderer.setScissor(0, y0, 512, 256); renderer.setScissorTest(true);
    renderer.render(flatScene, ocam);
    const isLava = def.tex === 'exo_lava';
    const mat = new THREE.MeshStandardMaterial({ map: out.map, normalMap: out.normalMap || null, roughness: 1, metalness: 0 });
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D( map, vMapUv ).a;');
    };
    if (isLava) { mat.emissiveMap = out.map; mat.emissive = new THREE.Color(1, 1, 1); }
    const scene = new THREE.Scene();
    const sph = new THREE.Mesh(geo, mat); scene.add(sph);
    if (out.clouds) { const c = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: out.clouds, transparent: true, depthWrite: false, roughness: 1 })); c.scale.setScalar(1.012); scene.add(c); }
    scene.add(new THREE.AmbientLight(0xffffff, 0.04));
    const sun = new THREE.DirectionalLight(0xffffff, 3); scene.add(sun);
    // camera looks at texture longitude def.view (u = view/360)
    const a = def.view / 360 * Math.PI * 2;
    const dir = new THREE.Vector3(-Math.cos(a), 0.25, Math.sin(a)).normalize();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    cam.position.copy(dir).multiplyScalar(4.1); cam.lookAt(0, 0, 0);
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    sun.position.copy(dir).multiplyScalar(0.8).addScaledVector(side, -0.6).add(new THREE.Vector3(0, 0.3, 0));
    renderer.setViewport(512, y0, 256, 256); renderer.setScissor(512, y0, 256, 256);
    renderer.render(scene, cam);
    // night view: light from behind, emissive lights / lava visible
    if (out.lights) { mat.emissiveMap = out.lights; mat.emissive = new THREE.Color(1, 1, 1); mat.needsUpdate = true; }
    sun.position.copy(dir).multiplyScalar(-1).addScaledVector(side, -0.9);
    renderer.setViewport(768, y0, 256, 256); renderer.setScissor(768, y0, 256, 256);
    renderer.render(scene, cam);
    const d = document.createElement('div'); d.style.top = ROW * i + 'px'; d.style.left = '4px';
    d.textContent = `${def.tex} s=${def.seed} ${def.tint ? def.tint.join(',') : ''} ${out.lights ? '+lights' : ''}`;
    lab.appendChild(d);
  });
  window.__done = true;
}
