// Dev test page for the surface module: ?kind=mars|moon|pluto|jupiter|io|exo|lava|ocean|city|earth|phobos|titan
// &tex=mars|exo_terran|.. &lat=..&lon=.. [&tseed=..&tint=r,g,b]: the ground at that spot of a painted globe, with the
// globe's map of the surroundings (0.12 radii each way) as an inset
// &place[=x,z][&at=glockner]: measured ground round Würzburg or another place, x m east and z m south of its centre (default: where one starts)
// &people=murrak|ikkar|..: who lives in the city; &seed=..: other animals (24 of them)
// (optional &yaw=..&pitch=.. &low=1 &sun=x,y,z). Simulates the main page: blows up sky bodies when they are shot.
import * as THREE from 'three';
import { createSurface } from './surface.js';
import { SPECS, n } from './test-specs.js';
import { createBaker } from '../textures.js';
import { loadGlobe, loadPlace, placeAt } from '../earth/data.js';
import { readSite, applySite, siteAxes } from '../solar/site.js';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: q.get('aa') !== '0', logarithmicDepthBuffer: true, preserveDrawingBuffer: q.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

const toast = document.getElementById('toast'), panel = document.getElementById('panel');
let toastT = 0;
const hud = {
  say(text, s = 4) { toast.textContent = text; toast.style.opacity = 1; toastT = s; console.log('[say]', text); },
  setPanel(html) { panel.innerHTML = html; },
  departures: () => [['Groombridge 1618', 6.4], ['Lalande 21185', 11.2], ['Sun', 42.4], ['Tau Ceti', 44.1], ['Wolf 1069', 58.7], ['TRAPPIST-1', 77], ['Fomalhaut', 81.3], ['55 Cancri', 99.8]].map(([name, ly]) => ({ name, ly })),      // (examples; the page has the real ones)
};
const surface = createSurface({ renderer, hud, low: q.has('low') ? q.get('low') === '1' : undefined,
  ...(q.has('tx') && { texSize: +q.get('tx') }), ...(q.has('cl') && { cloudSize: { width: 4 * q.get('cl'), height: +q.get('cl') } }) });
window.surface = surface; window.renderer = renderer;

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
