// Dev test page for the surface module: ?kind=mars|moon|pluto|jupiter|io|exo|lava|ocean|city|earth|phobos|titan
// &tex=mars|exo_terran|.. &lat=..&lon=.. [&tseed=..&tint=r,g,b]: the ground at that spot of a painted globe, with the
// globe's map of the surroundings (0.12 radii each way) as an inset
// &place[=x,z][&at=glockner]: measured ground round Würzburg or another place, x m east and z m south of its centre (default: where one starts)
// &people=murrak|ikkar|..: who lives in the city; &seed=..: other animals (24 of them)
// (optional &yaw=..&pitch=.. &low=1 &sun=x,y,z). Simulates the main page: blows up sky bodies when they are shot.
import * as THREE from 'three';
import { createSurface } from './surface.js';
import { createBaker } from '../textures.js';
import { loadGlobe, loadPlace, placeAt } from '../earth/data.js';
import { readSite, applySite, siteAxes } from '../solar/site.js';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: false, logarithmicDepthBuffer: true, preserveDrawingBuffer: q.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

const toast = document.getElementById('toast'), panel = document.getElementById('panel');
let toastT = 0;
const hud = {
  say(text, s = 4) { toast.textContent = text; toast.style.opacity = 1; toastT = s; console.log('[say]', text); },
  setPanel(html) { panel.innerHTML = html; },
};
const surface = createSurface({ renderer, hud, low: q.has('low') ? q.get('low') === '1' : undefined,
  ...(q.has('tx') && { texSize: +q.get('tx') }), ...(q.has('cl') && { cloudSize: { width: 4 * q.get('cl'), height: +q.get('cl') } }) });
window.surface = surface; window.renderer = renderer;

const n = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
// Directions: x = east, y = up, z = south.
export const SPECS = {
  earth: { name: 'Earth', host: 'Sun', seed: 3, kind: 'terran', radiusKm: 6371, g: 9.81, tempK: 288, pressureBar: 1.013,
    colors: { ground: [0.22, 0.42, 0.14], ground2: [0.42, 0.38, 0.3], sky: [0.28, 0.5, 0.95], haze: [0.75, 0.85, 1.0] },
    sun: { dir: n([0.5, 0.55, 0.3]), color: [1, 0.97, 0.92], angularDiameterDeg: 0.53, name: 'Sun' },
    sky: { bodies: [{ id: 'Moon', name: 'Moon', dir: n([-0.6, 0.3, -0.7]), angularDiameterDeg: 0.52, color: [0.8, 0.8, 0.78], lit: 0.6 }], starSeed: 1 },
    life: { aliens: 0, wise: 0, cityDensity: 0 }, missions: [], pickups: ['crate'], real: true },
  mars: { name: 'Mars', host: 'Sun', seed: 12345, kind: 'desert', radiusKm: 3389.5, g: 3.72, tempK: 210, pressureBar: 0.006,
    colors: { ground: [0.62, 0.32, 0.17], ground2: [0.38, 0.2, 0.12], sky: [0.62, 0.45, 0.32], haze: [0.85, 0.65, 0.48] },
    sun: { dir: n([0.4, 0.45, 0.5]), color: [1, 0.95, 0.88], angularDiameterDeg: 0.35, name: 'Sun' },
    sky: { bodies: [{ id: 'Phobos', name: 'Phobos', dir: n([-0.3, 0.35, -0.85]), angularDiameterDeg: 0.2, color: [0.5, 0.45, 0.4], lit: 0.5 },
      { id: 'Earth', name: 'Earth', dir: n([0.2, 0.2, -0.95]), angularDiameterDeg: 0.01, color: [0.4, 0.55, 1], lit: 0.5 }], starSeed: 2 },
    life: { aliens: 0, wise: 0, cityDensity: 0 },
    missions: [{ id: 'deliver-crate', text: 'Deliver the crate to Mars', action: 'drop', item: 'crate' }], pickups: [], real: true },
  moon: { name: 'Moon', host: 'Sun', seed: 77, kind: 'rock', radiusKm: 1737.4, g: 1.62, tempK: 250, pressureBar: 0,
    colors: { ground: [0.42, 0.41, 0.4], ground2: [0.25, 0.25, 0.25], sky: null, haze: null },
    sun: { dir: n([0.7, 0.25, 0.3]), color: [1, 1, 1], angularDiameterDeg: 0.53, name: 'Sun' },
    sky: { bodies: [{ id: 'Earth', name: 'Earth', dir: n([-0.3, 0.35, -0.9]), angularDiameterDeg: 1.9, color: [0.35, 0.5, 0.9], lit: 0.5 }], starSeed: 3 },
    life: { aliens: 0, wise: 0, cityDensity: 0 }, missions: [], pickups: [], real: true },
  phobos: { name: 'Phobos', host: 'Sun', seed: 99, kind: 'rock', radiusKm: 11.1, g: 0.0057, tempK: 233, pressureBar: 0,
    colors: { ground: [0.3, 0.27, 0.25], ground2: [0.2, 0.18, 0.17], sky: null, haze: null },
    sun: { dir: n([0.6, 0.35, 0.2]), color: [1, 0.97, 0.92], angularDiameterDeg: 0.35, name: 'Sun' },
    sky: { bodies: [{ id: 'Mars', name: 'Mars', dir: n([0.0, 0.35, -1]), angularDiameterDeg: 42, color: [0.75, 0.42, 0.25], lit: 0.6 }], starSeed: 4 },
    life: { aliens: 0, wise: 0, cityDensity: 0 }, missions: [], pickups: [], real: true },
  pluto: { name: 'Pluto', host: 'Sun', seed: 4242, kind: 'ice', radiusKm: 1188, g: 0.62, tempK: 40, pressureBar: 1e-5,
    colors: { ground: [0.88, 0.84, 0.78], ground2: [0.72, 0.55, 0.42], sky: null, haze: [0.3, 0.55, 1.0] },
    sun: { dir: n([0.6, 0.18, -0.4]), color: [1, 0.98, 0.95], angularDiameterDeg: 0.016, name: 'Sun' },
    sky: { bodies: [{ id: 'Charon', name: 'Charon', dir: n([-0.25, 0.3, -0.9]), angularDiameterDeg: 3.5, color: [0.6, 0.58, 0.56], lit: 0.5 }], starSeed: 5 },
    life: { aliens: 0, wise: 0, cityDensity: 0 },
    missions: [{ id: 'pluto-drink', text: 'Have a drink on Pluto', action: 'drink' }], pickups: [], real: true },
  jupiter: { name: 'Jupiter', host: 'Sun', seed: 5, kind: 'gas', radiusKm: 69911, g: 24.79, tempK: 165, pressureBar: 1,
    colors: { ground: [0.92, 0.85, 0.72], ground2: [0.7, 0.48, 0.32], sky: [0.42, 0.55, 0.78], haze: [0.85, 0.78, 0.68] },
    sun: { dir: n([0.5, 0.5, 0.5]), color: [1, 0.97, 0.92], angularDiameterDeg: 0.1, name: 'Sun' },
    sky: { bodies: [{ id: 'Io', name: 'Io', dir: n([-0.4, 0.25, -0.88]), angularDiameterDeg: 0.6, color: [0.9, 0.8, 0.4], lit: 0.7 },
      { id: 'Europa', name: 'Europa', dir: n([0.3, 0.18, -0.93]), angularDiameterDeg: 0.25, color: [0.85, 0.8, 0.72], lit: 0.7 }], starSeed: 6 },
    life: { aliens: 0, wise: 0, cityDensity: 0 },
    missions: [{ id: 'jupiter-dump', text: 'Take a dump on Jupiter', action: 'poop' }], pickups: [], real: true },
  io: { name: 'Io', host: 'Sun', seed: 31, kind: 'lava', radiusKm: 1821.6, g: 1.8, tempK: 110, pressureBar: 0,
    colors: { ground: [0.82, 0.74, 0.35], ground2: [0.45, 0.3, 0.12], sky: null, haze: null },
    sun: { dir: n([0.8, 0.3, 0.1]), color: [1, 0.97, 0.92], angularDiameterDeg: 0.1, name: 'Sun' },
    sky: { bodies: [{ id: 'Jupiter', name: 'Jupiter', dir: n([-0.2, 0.32, -0.92]), angularDiameterDeg: 19.5, color: [0.85, 0.75, 0.6], lit: 0.5 }], starSeed: 7 },
    life: { aliens: 0, wise: 0, cityDensity: 0 }, missions: [], pickups: [], real: true },
  titan: { name: 'Titan', host: 'Sun', seed: 8, kind: 'ice', radiusKm: 2574.7, g: 1.35, tempK: 94, pressureBar: 1.47,
    colors: { ground: [0.45, 0.33, 0.18], ground2: [0.3, 0.22, 0.12], sky: [0.7, 0.48, 0.2], haze: [0.85, 0.62, 0.3] },
    sun: { dir: n([0.4, 0.6, 0.3]), color: [1, 0.85, 0.6], angularDiameterDeg: 0.06, name: 'Sun' },
    sky: { bodies: [{ id: 'Saturn', name: 'Saturn', dir: n([0, 0.3, -1]), angularDiameterDeg: 5.7, color: [0.9, 0.82, 0.62], lit: 0.5,
      ring: { inner: 1.24, outer: 2.27, normal: n([0.1, 0.9, 0.35]) } }], starSeed: 8 },
    life: { aliens: 0, wise: 0, cityDensity: 0 }, missions: [], pickups: [], real: true },
  exo: { name: 'Kepler-442 b', host: 'Kepler-442', seed: 442, kind: 'terran', radiusKm: 8500, g: 12.5, tempK: 268, pressureBar: 1.4,
    colors: { ground: [0.42, 0.14, 0.45], ground2: [0.35, 0.28, 0.3], sky: [0.55, 0.42, 0.5], haze: [0.9, 0.62, 0.55] },
    sun: { dir: n([0.6, 0.3, 0.4]), color: [1, 0.62, 0.38], angularDiameterDeg: 1.4, name: 'Kepler-442' },
    sky: { bodies: [{ id: 'exo-moon', name: 'Bloop Minor', dir: n([-0.5, 0.4, -0.8]), angularDiameterDeg: 2.2, color: [0.6, 0.7, 0.8], lit: 0.5 }], starSeed: 11 },
    life: { aliens: 24, wise: 0, cityDensity: 0 }, missions: [], pickups: [], real: false },
  lava: { name: 'CoRoT-7 b', host: 'CoRoT-7', seed: 707, kind: 'lava', radiusKm: 10000, g: 14, tempK: 1800, pressureBar: 0.02,
    colors: { ground: [0.14, 0.11, 0.1], ground2: [0.08, 0.06, 0.06], sky: [0.35, 0.12, 0.06], haze: [0.7, 0.3, 0.12] },
    sun: { dir: n([0.3, 0.12, -0.5]), color: [1, 0.85, 0.7], angularDiameterDeg: 6, name: 'CoRoT-7' },
    sky: { bodies: [], starSeed: 12 }, life: { aliens: 10, wise: 0, cityDensity: 0 }, missions: [], pickups: [], real: false },
  ocean: { name: 'Gliese 1214 b', host: 'Gliese 1214', seed: 1214, kind: 'ocean', radiusKm: 17000, g: 8.9, tempK: 300, pressureBar: 2.5,
    colors: { ground: [0.82, 0.76, 0.58], ground2: [0.3, 0.55, 0.25], sky: [0.4, 0.6, 0.85], haze: [0.8, 0.85, 0.9] },
    sun: { dir: n([0.5, 0.4, 0.4]), color: [1, 0.75, 0.55], angularDiameterDeg: 1.8, name: 'Gliese 1214' },
    sky: { bodies: [{ id: 'oc-moon', name: 'Tidewalker', dir: n([-0.4, 0.25, -0.9]), angularDiameterDeg: 4, color: [0.75, 0.75, 0.7], lit: 0.5 }], starSeed: 13 },
    life: { aliens: 8, wise: 0, cityDensity: 0 }, missions: [], pickups: [], real: false },
  city: { name: 'Vey Lumora', host: 'HD 40307', seed: 40307, kind: 'city', radiusKm: 7000, g: 10.5, tempK: 292, pressureBar: 1.1,
    colors: { ground: [0.55, 0.55, 0.6], ground2: [0.45, 0.48, 0.58], sky: [0.38, 0.4, 0.75], haze: [0.85, 0.62, 0.55] },
    sun: { dir: n([0.85, 0.07, 0.2]), color: [1, 0.85, 0.7], angularDiameterDeg: 0.8, name: 'HD 40307' },
    sky: { bodies: [{ id: 'city-moon', name: 'The Pale Gate', dir: n([-0.4, 0.3, -0.85]), angularDiameterDeg: 3, color: [0.85, 0.85, 0.9], lit: 0.5,
      ring: { inner: 1.4, outer: 2.2, normal: n([0.3, 1, 0.2]) } }], starSeed: 14 },
    life: { aliens: 6, wise: 8, cityDensity: 0.85 }, missions: [], pickups: [], real: false },
  gasexo: { name: 'HD 189733 b', host: 'HD 189733', seed: 1897, kind: 'gas', radiusKm: 80000, g: 21, tempK: 1100, pressureBar: 1,
    colors: { ground: [0.35, 0.5, 0.85], ground2: [0.15, 0.25, 0.55], sky: [0.2, 0.35, 0.8], haze: [0.5, 0.6, 0.9] },
    sun: { dir: n([0.4, 0.35, -0.6]), color: [1, 0.8, 0.6], angularDiameterDeg: 5, name: 'HD 189733' },
    sky: { bodies: [], starSeed: 15 }, life: { aliens: 10, wise: 0, cityDensity: 0 }, missions: [], pickups: [], real: false },
};

window.SPECS = SPECS;
const menu = document.getElementById('menu');
let bake = null;
async function atSite(spec) {
  if (!bake) { bake = createBaker(renderer); if (q.get('tex') === 'earth') bake.setGlobe(await loadGlobe()); }
  const def = { tex: q.get('tex'), seed: +(q.get('tseed') ?? 1), tint: q.get('tint')?.split(',').map(Number), radiusKm: spec.radiusKm };
  const la = +(q.get('lat') ?? 0) * Math.PI / 180, lo = +(q.get('lon') ?? 0) * Math.PI / 180;
  const up = [-Math.cos(lo) * Math.cos(la), Math.sin(la), Math.sin(lo) * Math.cos(la)], east = [Math.sin(lo), 0, Math.cos(lo)];
  const at = siteAxes((v) => v, up, east), site = readSite(bake, def, at), m = 128, p = bake.patch(def, at, 0.12, m);
  const c = document.createElement('canvas'); c.width = c.height = m; c.style.cssText = 'position:fixed;right:8px;bottom:8px;width:192px;border:1px solid #fff;z-index:2';
  const img = c.getContext('2d').createImageData(m, m);
  for (let i = 0; i < m * m; i++) { const j = (m - 1 - Math.floor(i / m)) * m + (i % m); for (let a = 0; a < 3; a++) img.data[4 * i + a] = p.rgb[3 * j + a] * 255; img.data[4 * i + 3] = 255; }
  c.getContext('2d').putImageData(img, 0, 0); document.body.append(c);
  const out = applySite({ ...spec, bodySeed: def.seed }, site);
  const h = out.site?.map?.height;
  console.log('[site]', JSON.stringify({ ...out.site, map: undefined, kind: out.kind, colors: out.colors, plants: out.life.plants, relief: h && [Math.min(...h), Math.max(...h)] }));
  return out;
}
let current = q.get('kind') || 'mars';
async function go(k) {
  current = k;
  let spec = structuredClone(SPECS[k]);
  if (q.has('place')) {
    const p = await loadPlace(q.get('at') ?? undefined), s = p.start, [x, z] = q.get('place') ? q.get('place').split(',').map(Number) : [s.x, -s.y];
    Object.assign(spec, { place: placeAt(p, x, z), site: { what: 'place', name: p.name }, view: { yaw: Math.atan2(x - s.lookAt[0], s.lookAt[1] + z), pitch: -0.06 } });
  }
  if (q.has('tex')) spec = await atSite(spec);
  if (q.has('mountain')) {                // &mountain: at the foot of the nearest high mountain (summits.js)
    const { heightField, landingPad } = await import('./terrain.js'), { findMountain } = await import('./summits.js'), { createFrame } = await import('./frame.js');
    const { field } = heightField(spec), R = field.R, m = findMountain(field, n([0.4, 0.3, -0.8]));
    if (m) { field.setPads([landingPad(field, m.u)]); const frame = createFrame([[R, 0, 0], [0, R, 0], [0, 0, R]], m.u), [x, , z] = frame.at(m.summit.u); spec.ground = { field, frame }; spec.view = { yaw: Math.atan2(-x, -z), pitch: 0.12 }; console.log('[mountain]', JSON.stringify(m.summit), Math.round(Math.hypot(x, z))); }
  }
  if (q.has('tex') && k === 'earth') spec.at = { lat: +(q.get('lat') ?? 0), lon: (+(q.get('lon') ?? 0) + 360) % 360 - 180 };      // (which animals live there)
  if (q.has('sun')) spec.sun.dir = n(q.get('sun').split(',').map(Number));
  if (q.has('yaw')) spec.view = { yaw: +q.get('yaw'), pitch: +(q.get('pitch') || 0) };
  if (q.has('people')) spec.people = q.get('people');
  if (q.has('seed')) { spec.seed = +q.get('seed'); spec.life = { ...spec.life, aliens: 24 }; }
  if (q.has('night')) spec.sun.dir = n([0.5, -0.3, 0.2]);
  const ms = surface.enter(spec);
  console.log(`[enter] ${k} ${ms.toFixed(0)} ms`);
}
for (const k of Object.keys(SPECS)) {
  const b = document.createElement('button');
  b.textContent = k; b.onclick = (e) => { e.stopPropagation(); b.blur(); go(k); };
  menu.append(b);
}
const take = document.createElement('button'); take.textContent = 'leave'; take.onclick = () => surface.leave(); menu.append(take);

addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); surface.resize(); });
go(current);

window.events = [];
let last = -1, fpsAvg = 0, frames = 0;
const fpsEl = document.getElementById('fps');
function frame(now) {
  const dt = last < 0 ? 0.016 : Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  const ev = surface.update(dt);
  if (ev) {
    window.events.push(ev);
    console.log('[event]', JSON.stringify(ev));
    if (ev.type === 'shootSky') setTimeout(() => surface.skyBodyGone(ev.target), 400);   // the page would blow it up
    if (ev.type === 'takeoff') { hud.say('(page: take-off!)'); }
  }
  surface.render();
  fpsAvg = fpsAvg ? fpsAvg + (dt - fpsAvg) * 0.05 : dt; frames++;
  if (frames % 10 === 0) fpsEl.textContent = `${(1 / fpsAvg).toFixed(1)} fps · ${current}${surface.low ? ' · LOW' : ''}`;
  window.fps = 1 / fpsAvg;
  toastT -= dt; if (toastT <= 0) toast.style.opacity = 0;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
