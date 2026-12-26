// The bench at the end of time on the page: a bench, a street lamp and a light switch on a piece of pavement, and the sky going out
// over them. What happens when: last-light.js; the sky: bench-sky.js. While it is open the page's own scene waits, like
// for the frontier; its last picture dissolves into this one. The host:
//   renderer, base (address of the assets), sky (realsky), hdr (picture.js), low, high; sound() → is it on
//   wanted() → may it still open, now that everything is there; exit(): the visitor gets up; emit(what, data); snapshot(): the page's picture just now, as a texture
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LINES, T0, T_LAST, U_END, U_LAST, U_SUN, createNight, lineAt, lot, placeAt, smooth, sunThen, yearsText, BLOWS } from './last-light.js';
import { SQ, SUN_DIR, createSky, headingAt, loadCast } from './bench-sky.js';
import './bench.css';

const SEAT = [0, 1.2, 0.02], AWAY = [-1.3, 1.32, 2.75];         // the eyes: sitting on it, and standing beside the lamp, where one sees what a bench it is
const SUN_AU = 40;                       // so far from the Sun the bench stands (invented); its size in the sky follows
const PLAQUE = [0.271, 0.8347, 0.276];            // on the bench's top slat: its tilt, height and depth
const LAMP = [-1.75, 0, 0.62], STOP = [2.2, 0, -0.1];

const canvasTexture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const wear = (x, w, h, n, color) => { for (let i = 0; i < n; i++) { x.fillStyle = color(lot(i)); x.beginPath(); x.ellipse(w * lot(3 * i + 5), h * lot(3 * i + 6), 1 + 5 * lot(i + 70) ** 3, 1 + 3 * lot(i + 90) ** 3, 3 * lot(i), 0, 7); x.fill(); } };
const busStop = () => canvasTexture(512, 768, (x, w, h) => {
  x.fillStyle = '#e9e4d2'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d5b3a'; x.fillRect(0, 0, w, 190); x.fillRect(0, h - 26, w, 26);
  x.fillStyle = '#f3efe0'; x.font = '700 122px Helvetica, Arial, sans-serif'; x.fillText('14', 34, 142); x.font = '600 46px Helvetica, Arial, sans-serif'; x.fillText('End of Time', 208, 92); x.font = '400 27px Helvetica, Arial, sans-serif'; x.fillText('all change, please', 210, 138);
  x.fillStyle = '#23261f'; const rows = [['Last galaxies', 'departed'], ['Last star', 'on time'], ['Next bus', '10¹⁰⁰ years'], ['Night service', 'permanent']];
  rows.forEach(([a, b], i) => { const y = 262 + 82 * i; x.font = '400 33px Helvetica, Arial, sans-serif'; x.fillText(a, 34, y); x.font = '700 33px Helvetica, Arial, sans-serif'; x.textAlign = 'right'; x.fillText(b, w - 34, y); x.textAlign = 'left'; x.fillRect(34, y + 24, w - 68, 2); });
  x.font = 'italic 400 25px Helvetica, Arial, sans-serif'; ['We apologise for any inconvenience', 'caused by the expansion of space.'].forEach((s, i) => x.fillText(s, 34, 612 + 36 * i));
  wear(x, w, h, 160, (q) => (q < 0.6 ? 'rgba(96,58,30,0.22)' : 'rgba(255,255,255,0.18)'));
});
const plea = () => canvasTexture(512, 200, (x, w, h) => {
  x.fillStyle = '#f2eedf'; x.fillRect(0, 0, w, h); x.strokeStyle = '#8c1f1a'; x.lineWidth = 9; x.strokeRect(13, 13, w - 26, h - 26);
  x.fillStyle = '#8c1f1a'; x.textAlign = 'center'; x.font = '700 47px Georgia, serif'; x.fillText('Last one out, please', w / 2, 88); x.fillText('switch off the light.', w / 2, 146); wear(x, w, h, 90, () => 'rgba(90,50,25,0.25)');
});

const inMemory = () => canvasTexture(640, 188, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#c9a45c'); g.addColorStop(0.45, '#e6cb8a'); g.addColorStop(1, '#a8803c'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(${lot(i) < 0.5 ? '255,240,200' : '70,45,15'},0.07)`; x.fillRect(0, h * lot(i + 300), w, 1); }
  x.strokeStyle = '#4a3212'; x.lineWidth = 4; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = '#35220a'; x.textAlign = 'center'; x.font = 'italic 400 42px Georgia, serif'; x.fillText('In loving memory of', w / 2, 80); x.font = '700 58px Georgia, serif'; x.fillText('EVERYTHING', w / 2, 142);
  wear(x, w, h, 120, (q) => (q < 0.5 ? 'rgba(45,70,50,0.22)' : 'rgba(60,35,10,0.18)'));
});

// a piece of pavement, torn out of somewhere with the rock under it
function island() {
  const N = 96, ring = (a) => 2.75 + 0.22 * Math.sin(3 * a + 1) + 0.16 * Math.sin(7 * a) + 0.1 * Math.sin(13 * a + 2) + 0.12 * (lot(Math.round(a * 40)) - 0.5);
  const make = (rows, point, uvOf, up) => {
    const pos = [], uv = [], ix = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= N; i++) { const p = point(j / rows, (i % N) / N * 2 * Math.PI); pos.push(...p); uv.push(...uvOf(p, i / N, j / rows)); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; if (up) ix.push(a, b, a + 1, a + 1, b, b + 1); else ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  const edge = (a) => [1.15 * ring(a) * Math.sin(a), 0.92 * ring(a) * Math.cos(a) + 0.15];
  const top = make(10, (r, a) => { const [x, z] = edge(a); return [x * r, -0.05 * r ** 8 - 0.012 * (1 + Math.sin(3 * x * r + 2 * z * r)), z * r]; }, ([x, , z]) => [x / 1.7, z / 1.7], true);
  const below = make(12, (r, a) => { const [x, z] = edge(a), k = Math.pow(1 - r, 0.55) * (1 + 0.16 * Math.sin(5 * a + 9 * r) * r) + 0.02, j = r ? 0.1 * (lot(Math.round(a * 91) + 977 * Math.round(r * 12)) - 0.5) : 0; return [(x + j) * k, -0.062 - 1.7 * r * (1 + 0.25 * Math.sin(4 * a + 1)) - (r ? 0.05 * lot(Math.round(a * 57)) : 0), (z + j) * k]; }, (p, s, r) => [s * 9, r * 1.6]);
  return { top, below };
}

export async function openBench(host) {
  const { renderer, base } = host, tex = new THREE.TextureLoader(), own = [];
  const picture = async (name, color) => { const t = await tex.loadAsync(`${base}bench/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; own.push(t); return t; };
  const map = async (name) => { const t = await tex.loadAsync(`${base}sky/${name}.jpg`); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; own.push(t); return t; };
  const [gltf, lantern, milkyway, cmb, cast, ...ground] = await Promise.all([new GLTFLoader().loadAsync(`${base}bench/bench.glb`), new GLTFLoader().loadAsync(`${base}bench/lamp.glb`), map('milkyway'), map('cmb'), loadCast(host.sky, base),
    ...['paving', 'rock'].flatMap((n) => [picture(n, true), picture(`${n}-n`), picture(`${n}-arm`)])]);
  if (!host.wanted()) { for (const t of own) t.dispose(); return null; }      // something else came first while it was loading
  const night = createNight({ on: (what) => { host.emit(what, tell()); if (what === 'bang') mark(); } });
  const sky = createSky({ cast, hdr: host.hdr, octaves: host.low ? 3 : host.high ? 5 : 4, milkyway, cmb });

  // ---- the place
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.05, 60);
  const parts = {}; for (const g of [gltf, lantern]) g.scene.traverse((o) => { if (o.isMesh) parts[o.name] = o; });
  const lampHead = new THREE.MeshBasicMaterial(), glass = new THREE.MeshPhysicalMaterial({ color: 0xfff0d8, transparent: true, opacity: 0.16, roughness: 0.25, depthWrite: false });
  for (const [name, o] of Object.entries(parts)) {
    o.castShadow = o.receiveShadow = true; if (o.material.map) for (const k of ['map', 'normalMap', 'roughnessMap']) if (o.material[k]) o.material[k].anisotropy = 8;
    if (['lamp', 'glass', 'bulb'].includes(name)) { o.position.set(...LAMP); o.rotation.y = 0.5; }
    if (name === 'bench') o.material.color.setScalar(2);       // (the lamp only just reaches its back)
    if (name === 'glass') { o.material = glass; o.castShadow = false; } if (name === 'bulb') { o.material = lampHead; o.castShadow = false; }
    if (name === 'lamp') o.castShadow = false;       // the light stands inside it
    scene.add(o);
  }
  const land = island(), [pc, pn, pa, rc, rn, ra] = ground;
  const paving = new THREE.Mesh(land.top, new THREE.MeshStandardMaterial({ map: pc, normalMap: pn, aoMap: pa, roughnessMap: pa, metalness: 0, normalScale: new THREE.Vector2(1.3, 1.3) })); paving.receiveShadow = true;
  const rock = new THREE.Mesh(land.below, new THREE.MeshStandardMaterial({ map: rc, normalMap: rn, aoMap: ra, roughnessMap: ra, metalness: 0, side: THREE.DoubleSide, color: 0xb9aa9c }));
  scene.add(paving, rock);
  const metal = new THREE.MeshStandardMaterial({ color: 0x6d7472, metalness: 0.75, roughness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.45, 20).translate(0, 1.225, 0), metal), board = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.69, 0.018, 3, 0.008), metal);
  const timetable = new THREE.MeshStandardMaterial({ map: busStop(), roughness: 0.45 }), face = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.66), timetable), back = face.clone(); face.position.z = 0.0105; back.position.z = -0.0105; back.rotation.y = Math.PI;
  const sign = new THREE.Group(); board.position.y = face.position.y = back.position.y = 2.02; pole.position.z = -0.035; sign.add(pole, board, face, back); sign.position.set(...STOP); sign.rotation.y = -0.32; sign.traverse((o) => { o.castShadow = true; }); scene.add(sign);

  // a plaque on the back of the bench (its place comes from tools/bench/bench.py, which says at the end where the top slat is)
  const brass = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.059, 0.003, 2, 0.0012), new THREE.MeshStandardMaterial({ color: 0xb08d4e, metalness: 0.7, roughness: 0.4 })), engraved = new THREE.Mesh(new THREE.PlaneGeometry(0.196, 0.0555), new THREE.MeshStandardMaterial({ map: inMemory(), color: new THREE.Color(1.9, 1.9, 1.9), metalness: 0.1, roughness: 0.42 }));
  engraved.position.z = 0.0017; brass.add(engraved); brass.position.set(0.3, PLAQUE[1], PLAQUE[2]); brass.rotation.x = PLAQUE[0]; brass.castShadow = brass.receiveShadow = engraved.receiveShadow = true; scene.add(brass);

  // the switch: white plastic, a little yellow with the years, on a cable that comes from nowhere
  const plastic = new THREE.MeshPhysicalMaterial({ color: 0xb4ae9e, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.4 }), sw = new THREE.Group();
  const frame = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.13, 0.018, 4, 0.008), plastic), rocker = new THREE.Mesh(new RoundedBoxGeometry(0.096, 0.096, 0.016, 4, 0.006), plastic);
  const glow = new THREE.MeshBasicMaterial(), eye = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.007, 0.004, 3, 0.0018), glow); eye.position.set(0, -0.027, 0.0085); rocker.add(eye); rocker.position.z = 0.011;
  const note = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.074, 0.004, 3, 0.0018), metal), words = new THREE.Mesh(new THREE.PlaneGeometry(0.184, 0.069), new THREE.MeshStandardMaterial({ map: plea(), color: 0xb0b0b0, roughness: 0.4 })); note.position.y = -0.125; words.position.set(0, -0.125, 0.0025);
  const wire = new THREE.CatmullRomCurve3([[0, 0.05, -0.004], [0.004, 0.3, -0.004], [-0.012, 0.9, 0], [0.01, 2.2, 0], [0, 14, 0]].map((p) => new THREE.Vector3(...p)));
  const cable = new THREE.Mesh(new THREE.TubeGeometry(wire, 60, 0.0042, 8), new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.6 }));
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); hit.position.y = -0.03;
  sw.add(frame, rocker, note, words, cable, hit); scene.add(sw);

  // ---- the light
  const lamp = new THREE.SpotLight(0xffc27a, 0, 14, 1.12, 0.75, 1.6), spill = new THREE.PointLight(0xffb765, 0, 7, 1.8), hemi = new THREE.HemisphereLight(0x9fb4ff, 0x2a2430, 0), sun = new THREE.DirectionalLight(0xffffff, 0), ember = new THREE.PointLight(0xff7a20, 0, 0.9, 2);
  lamp.position.set(LAMP[0], 3.3, LAMP[2]); lamp.target.position.set(-0.1, 0, -0.25); spill.position.set(LAMP[0], 3.2, LAMP[2]); lamp.castShadow = true; lamp.shadow.mapSize.set(host.low ? 512 : 1536, host.low ? 512 : 1536); lamp.shadow.camera.near = 0.6; lamp.shadow.camera.far = 9; lamp.shadow.bias = -0.0016; lamp.shadow.normalBias = 0.02; lamp.shadow.radius = 2.5; lamp.shadow.focus = 0.65;      // (all of it for the bench)
  scene.add(lamp, lamp.target, spill, hemi, sun, sun.target, ember);
  const shadows = renderer.shadowMap.enabled, shadowType = renderer.shadowMap.type; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const room = new THREE.Scene(); room.add(new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${SQ} varying vec3 d; void main() { vec3 n = normalize(d); float band = exp(-sq(dot(n, normalize(vec3(0.5, 0.7, 0.3))) * 3.2)); gl_FragColor = vec4(mix(vec3(0.05, 0.045, 0.05), vec3(0.16, 0.2, 0.34), smoothstep(-0.2, 0.7, n.y)) + band * vec3(0.7, 0.72, 0.85) * step(-0.1, n.y), 1.0); }` })));
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(room, 0.03); pmrem.dispose(); room.children[0].geometry.dispose(); room.children[0].material.dispose(); scene.environment = env.texture;

  // ---- the page's last picture, dissolving
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: null }, a: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; uniform float a; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(t, v).rgb, a); }' }));
  veil.frustumCulled = false; const veilScene = new THREE.Scene(); veilScene.add(veil);

  // ---- the page around it
  const root = document.createElement('dialog'); root.id = 'bench'; root.setAttribute('aria-label', 'The bench at the end of time');
  root.innerHTML = `<div class="look" tabindex="0" aria-label="Drag to look around"></div><div class="names" aria-hidden="true"></div>
    <header><div><small>The bench at the end of time</small><strong></strong><span class="count"></span></div><button type="button" data-act="exit">Go home</button></header>
    <footer><p role="status"></p><div class="row"><button type="button" data-act="play" aria-label="Hold time">❚❚</button><input type="range" min="0" max="${U_END.toFixed(1)}" step="0.05" value="0" aria-label="Years from today">
    <button type="button" data-act="flip" class="switch" aria-pressed="true"><i></i>Light</button><button type="button" data-act="seat">Sit down</button></div>
    <small class="note">Real: these stars, where they stand and what colour they are. Estimated from that: when each goes out. Invented: stars not yet born, the bench, the switch. The stars stay in place; really they would drift apart.</small></footer>`;
  const $ = (q) => root.querySelector(q), view = $('.look'), head = $('strong'), count = $('.count'), say = $('p'), range = $('input'), play = $('[data-act=play]'), flipper = $('[data-act=flip]'), seat = $('[data-act=seat]'), names = $('.names');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seated = 0, sitting = false, settled = false, clock = 0, yaw = 0, pitch = 0, tick = 0, press = 1, spoken = '', next = 0, fade = 1, closed = false, audio = null, lastT = T0;
  const labels = [], v = new THREE.Vector3(), q = new THREE.Vector3(), ray = new THREE.Raycaster();
  const tell = () => ({ years: 10 ** night.T, T: night.T, seconds: night.u, phase: night.phase, lit: night.lit, playing: night.playing, seated: sitting, shining: night.lit && night.phase !== 'bang' ? cast.shining(night.T) : 0, stars: cast.n, says: spoken });
  const mark = () => { lastT = NaN; for (const l of labels.splice(0)) l.el.remove(); };

  function click(up) {
    if (!host.sound()) return;
    try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); const n = Math.floor(0.05 * audio.sampleRate), b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0), k = audio.sampleRate;
      for (let i = 0; i < n; i++) { const t = i / k; d[i] = 0.7 * (Math.random() * 2 - 1) * Math.exp(-t * 900) + 0.45 * Math.sin(2 * Math.PI * (up ? 1900 : 1500) * t) * Math.exp(-t * 260) + 0.4 * (Math.random() * 2 - 1) * Math.exp(-Math.max(0, t - 0.012) * 1100) * (t > 0.012 ? 1 : 0); }
      const s = audio.createBufferSource(); s.buffer = b; s.connect(audio.destination); s.start(); } catch { /* then without */ }
  }
  function flip() { const did = night.flip(); if (did) { click(did !== 'off'); tick = 0; } return did; }
  function sit(on = !sitting) { sitting = on; settled = true; yaw = pitch = 0; seat.textContent = on ? 'Stand up' : 'Sit down'; if (calm) seated = on ? 1 : 0; }
  function act(what) {
    if (what === 'exit') host.exit(); else if (what === 'play') night.play(); else if (what === 'flip') flip(); else if (what === 'seat') sit();
    tick = 0;
  }
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b) return; act(b.dataset.act); if (e.detail && !closed) view.focus({ preventScroll: true }); });
  range.addEventListener('input', () => { night.seek(Number(range.value)); mark(); tick = 0; });
  function keys(e) {
    e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); act('exit'); return; }
    if (e.target.closest?.('button, input')) return;
    const what = { Space: 'play', Enter: 'flip', KeyL: 'flip', KeyV: 'seat' }[e.code]; if (what) { e.preventDefault(); if (!e.repeat) act(what); return; }
    const turn = { ArrowLeft: [0.06, 0], ArrowRight: [-0.06, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.code]; if (turn) { e.preventDefault(); look(...turn); }
  }
  const look = (dx, dy) => { yaw = Math.max(-2.9, Math.min(2.9, yaw + dx)); pitch = Math.max(-1.1, Math.min(1.15, pitch + dy)); };
  let drag = null;
  view.addEventListener('pointerdown', (e) => { if (drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; view.setPointerCapture(e.pointerId); });
  view.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) { if (e.pointerType === 'mouse') view.style.cursor = onSwitch(e) ? 'pointer' : ''; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, k = camera.fov * Math.PI / 180 / innerHeight; drag.far += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY; if (drag.far > 5) look(dx * k, dy * k);
  });
  view.addEventListener('pointerup', (e) => { if (drag?.id !== e.pointerId) return; const tap = drag.far <= 8; drag = null; if (tap && onSwitch(e)) act('flip'); });
  view.addEventListener('pointercancel', (e) => { if (drag?.id === e.pointerId) drag = null; });
  const onSwitch = (e) => { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); return ray.intersectObject(hit).length > 0; };

  function aim(dt) {
    clock += dt; if (!settled && clock > 6.5) sit(true);
    seated += Math.sign((sitting ? 1 : 0) - seated) * Math.min(Math.abs((sitting ? 1 : 0) - seated), dt / 4);
    const k = smooth(0, 1, seated), a = camera.aspect = innerWidth / innerHeight, narrow = Math.max(0, 1 - a);
    // a slow step closer, then between lamp and bench round its end, and down
    const near = calm ? 0.5 : smooth(0, 9, clock), back = 1.12 - 0.12 * near + 0.55 * narrow, ahead = smooth(0, 0.72, k), over = smooth(0.42, 1, k);
    camera.position.set(AWAY[0] * (back + (1 - back) * ahead) * (1 - over), AWAY[1] + (SEAT[1] - AWAY[1]) * k + 0.14 * Math.sin(Math.PI * k), AWAY[2] * back * (1 - ahead) + SEAT[2] * ahead);
    camera.fov = (52 + 14 * k) * (a < 1 ? 1.08 : 1); camera.updateProjectionMatrix();
    camera.rotation.set(0.08 * k - (0.19 + 0.03 * narrow) * (1 - k) + pitch, yaw - (0.42 + 0.05 * narrow) * (1 - k) - 0.3 * Math.sin(Math.PI * k), 0, 'YXZ');
    // within reach on the right, wherever the picture ends there
    const h = Math.atan(Math.tan(camera.fov * Math.PI / 360) * a), az = Math.min(0.5, h * 0.68), r = 1.12;
    sw.position.set(r * Math.sin(az), 1.2, 0.02 - r * Math.cos(az)); sw.rotation.set(0, -az * 0.9 + 0.05 * Math.sin(clock * 0.43), 0.012 * Math.sin(clock * 0.61));
    ember.position.copy(sw.position); ember.position.z += 0.12;
  }

  function light(T, bang) {
    const { phase, lit, clock: since } = night; let out = -9, back = 9;
    if (phase === 'bang') { out = 9; back = -0.5 + (bang - 6.2) * 0.8; } else if (!lit) { out = -0.6 + since * 1.5; back = -9; } else if (since < 5 && phase === 'run' && woken) { out = 9; back = -0.6 + since * 1.5; }
    let on = lit && phase !== 'bang' ? 1 : phase === 'bang' ? smooth(11.2, 11.4, bang) * (bang < 12.1 && Math.sin(bang * 47) > 0.55 ? 0.25 : 1) : 0;
    if (on && T > 13.9 && phase !== 'bang') on *= Math.sin(clock * 1.9) * Math.sin(clock * 5.3) > 0.86 ? 0.45 : 1;
    const giant = phase === 'bang' ? null : sunThen(night.u), shine = !giant ? 0 : (lit ? 1 : smooth(1.2, 0.4, since));
    const size = giant ? Math.max(0.0011, giant.radiusAU / SUN_AU) : 0, big = giant ? smooth(0.0012, 0.02, size) : 0;
    const gone = phase === 'bang' ? -1 : night.u - U_SUN, shell = lit && gone >= 0 && gone < 14 ? gone : -1;
    const heading = headingAt(phase === 'bang' ? T0 : T);
    sky.set({ T: phase === 'bang' ? T0 : T, heading, px: renderer.getPixelRatio() * Math.max(0.8, Math.min(1.25, innerHeight / 850)), out, back, time: clock, sun: giant && shine > 0 ? { radius: size, tempK: giant.tempK, light: shine * (0.55 + 0.45 * big) } : null, shell, bang: phase === 'bang' && bang < 12 ? bang : -1, all: 1 });
    // what the sky gives the bench
    const stars = phase === 'bang' ? smooth(2, 4, back) : lit ? 1 : smooth(3.2, 1.5, since), milky = (0.42 + 0.9 * smooth(8.9, 9.55, T) * smooth(10.6, 9.7, T)) * (1 - 0.94 * smooth(10, 13, T)) * stars;
    const flash = phase === 'bang' ? smooth(0, 0.5, bang) * (2.6 * Math.exp(-bang * 1.1) + 0.8 * smooth(6, 2, bang)) : 0, neb = shell >= 0 ? smooth(0, 0.8, shell) * smooth(11, 4, shell) : 0;
    hemi.intensity = 0.95 * milky + 2.4 * flash + 0.9 * neb + 0.012; hemi.color.setRGB(0.62 + 0.4 * smooth(9.5, 10, T) + flash * 0.4, 0.72 + 0.1 * neb, Math.max(0.3, 1 - 0.5 * smooth(9.6, 11, T)) * (flash ? Math.max(0.25, Math.exp(-bang * 0.7)) : 1)); hemi.groundColor.setRGB(0.2, 0.17, 0.2);
    scene.environmentIntensity = 0.75 * milky + 1.6 * flash + 0.6 * neb + 0.1 * on + 0.006;
    sun.intensity = giant ? shine * (0.35 + 2.6 * big) : neb * 0.8; sun.color.setRGB(1, giant ? 0.92 - 0.42 * big : 1, giant ? 0.8 - 0.62 * big : 1); sun.position.copy(v.copy(SUN_DIR).applyMatrix4(sky.world.matrix)).multiplyScalar(10); if (sun.position.y < 0.3) sun.position.y = 0.3;
    lamp.intensity = 50 * on; spill.intensity = 2.2 * on; lampHead.color.setRGB(0.05 + 9 * on, 0.045 + 5.6 * on, 0.04 + 2.6 * on); glass.emissive.setRGB(1, 0.62, 0.28); glass.emissiveIntensity = 1.5 * on; glass.opacity = 0.16 + 0.3 * on;
    const want = lit ? 1 : -1; press += (want - press) * 0.35; rocker.rotation.x = 0.075 * press; const e = lit && phase !== 'bang' ? 0.25 : 2.6; glow.color.setRGB(1.3 * e, 0.42 * e, 0.06 * e); ember.intensity = lit && phase !== 'bang' ? 0 : 0.05;
  }
  let woken = false;

  // names of the stars that are just going out, where they stood
  function obituaries(T, dt) {
    if (!(T >= lastT - 1e-6 && T < lastT + 0.3)) {          // (after a leap nobody reads out who died on the way)
      next = 0; while (next < cast.named.length && cast.named[next].T < T) next++; }
    lastT = T;
    while (next < cast.named.length && cast.named[next].T <= T) {
      const s = cast.named[next++]; if (!night.lit || night.phase !== 'run' || labels.length > 3 || s.mag > 3.2 && s.T < 11.5) continue;
      v.fromArray(s.dir).applyMatrix4(sky.world.matrix); q.copy(v).multiplyScalar(30).add(camera.position).project(camera); if (q.z > 1 || Math.abs(q.x) > 0.85 || q.y > 0.7 || q.y < -0.25) continue;
      const el = document.createElement('div'); el.textContent = s.end === BLOWS ? `${s.name} explodes` : s.end === 2 ? `${s.name} burns out` : s.name; names.append(el); labels.push({ el, dir: s.dir, t: 0 }); host.emit('star', { name: s.name, years: 10 ** s.T });
    }
    for (let i = labels.length - 1; i >= 0; i--) {
      const l = labels[i]; l.t += dt; if (l.t > 2.6 || !night.lit) { l.el.remove(); labels.splice(i, 1); continue; }
      q.fromArray(l.dir).applyMatrix4(sky.world.matrix).multiplyScalar(30).add(camera.position).project(camera);
      l.el.style.transform = `translate(${((q.x * 0.5 + 0.5) * innerWidth + 14).toFixed(1)}px,${((0.5 - q.y * 0.5) * innerHeight - 9).toFixed(1)}px)`; l.el.style.opacity = q.z > 1 ? 0 : (smooth(0, 0.25, l.t) * smooth(2.6, 1.6, l.t)).toFixed(2);
    }
  }
  function sayNow() {
    const { phase, lit, T, clock: since } = night;
    if (phase === 'bang') return since < 1.6 ? 'Oh.' : since < 6 ? 'Let there be light, somebody once said. It was a switch.' : since < 10 ? 'Now wait 13.8 billion years. We have shortened it a little.' : 'And here come the stars again, the near ones first.';
    if (phase === 'dark') return since < 3.5 ? 'Click.' : since < 7.5 ? 'Thank you. You were the last one.' : 'Quiet, isn’t it? You could switch it on again.';
    if (!lit) return since < 2.6 ? 'Click. The near stars go out first, for the dark travels at the speed of light.' : 'That was you. Everybody saw it. Or rather, nobody does any more.';
    if (woken && since < 5 && night.u < U_LAST) return 'On again. Nobody will ever know.';
    if (phase === 'over') return 'Only the lamp is still on. There is the switch.';
    if (!night.playing && night.u === 0 && again) return 'The same sky, the same bench. Shall we do it all again?';
    return LINES[lineAt(T)][1];
  }
  let again = false;
  function show() {
    const { phase, T, lit } = night, bang = phase === 'bang';
    head.textContent = bang ? 'Today, but earlier' : T >= T_LAST ? 'After the last star' : night.u === 0 ? 'Today' : `in ${yearsText(T)} years`;
    const n = cast.shining(T); count.textContent = bang || !lit ? '' : T < T_LAST ? `${n === 1 ? 'one star is' : `${n.toLocaleString('en')} stars are`} still shining here` : 'no star is shining';
    const text = sayNow(); if (text !== spoken) { spoken = text; say.textContent = text; }
    if (document.activeElement !== range || night.playing) range.value = night.u; range.setAttribute('aria-valuetext', head.textContent); range.disabled = bang;
    play.textContent = night.playing && night.u < U_END ? '❚❚' : '▶'; play.setAttribute('aria-label', night.playing && night.u < U_END ? 'Hold time' : 'Let time run'); play.disabled = bang;
    flipper.setAttribute('aria-pressed', lit && !bang); flipper.classList.toggle('ask', phase === 'over' || (phase === 'dark' && night.clock > 6)); flipper.disabled = bang;
  }

  dispatchEvent(new Event('blur'));       // let go of every key and stick that is held, for from here on nobody else hears of its release
  document.body.append(root); root.showModal(); root.addEventListener('cancel', (e) => { e.preventDefault(); host.exit(); });
  renderer.domElement.classList.add('bench-canvas'); document.body.classList.add('bench-active'); addEventListener('keydown', keys, true); addEventListener('keyup', stop, true); view.focus({ preventScroll: true });
  function stop(e) { e.stopImmediatePropagation(); }
  veil.material.uniforms.t.value = host.snapshot();

  const before = { lit: true, phase: 'run' };
  return {
    render(dt) {
      night.step(dt); if (night.phase === 'bang') again = true; if (!night.lit) woken = true; if (woken && night.lit && night.clock > 5) woken = false; if (before.phase === 'bang' && night.phase === 'run') woken = false; before.phase = night.phase;
      aim(dt); camera.updateMatrixWorld(); const T = night.T; light(T, night.clock); obituaries(T, dt);
      if (tick-- <= 0) { tick = 5; show(); }
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(sky.scene, camera); renderer.clearDepth(); renderer.render(scene, camera);
      if (fade > 0) { fade = Math.max(0, fade - dt / 2.2); veil.material.uniforms.a.value = smooth(0, 1, fade); renderer.render(veilScene, camera); if (!fade) { veil.material.uniforms.t.value?.dispose(); veil.material.uniforms.t.value = null; } }
      renderer.autoClear = auto;
    },
    // how much light is spread: at the flash less, or nothing is left to see
    get glow() { return night.phase === 'bang' ? 0.3 : 0.5; },
    get state() { return tell(); },
    flip, sit, play: (on) => { night.play(on); tick = 0; return true; }, to(years) { const ok = night.seek(years > 0 ? placeAt(Math.log10(years)) : 0); mark(); tick = 0; return ok; },
    close() {
      if (closed) return; closed = true; removeEventListener('keydown', keys, true); removeEventListener('keyup', stop, true); root.close(); root.remove(); document.body.classList.remove('bench-active'); renderer.domElement.classList.remove('bench-canvas');
      renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = shadowType; veil.material.uniforms.t.value?.dispose(); audio?.close?.();
      const things = new Set(own); for (const s of [scene, veilScene]) s.traverse((o) => { if (o.geometry) things.add(o.geometry); for (const m of [].concat(o.material ?? [])) { things.add(m); for (const x of Object.values(m)) if (x?.isTexture) things.add(x); } if (o.isLight) o.dispose?.(); });
      for (const t of things) t.dispose(); env.dispose(); sky.dispose();
    },
  };
}
