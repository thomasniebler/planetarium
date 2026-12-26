// The hall behind the canvas: walls, light, furniture, tools, the gravity lever, a table with the real Solar system on it, and
// everything loose. Invented from the skirting board up; the furniture is scanned (public/workshop/LICENSE.txt), the Solar
// system on the table is the page's own, running.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ktxLoader, loadKtx } from '../surface/ktx.js';
import { TEAR, G0, leverAngle, createLoose, swing, NOTCHES } from './rules.js';
import { rng, picture, note, write, paintSky, hem, FONTS } from './paint.js';
import { createPlanets, mesh } from './planets.js';
import { createPeople } from './people.js';

const PI = Math.PI, BASE = import.meta.env.BASE_URL;
export const HALL = { min: [-14, 0, -26], max: [14, 7.2, 0] }, H = HALL.max[1];
const LEVER = [1.5, -7.3], TABLE = [-0.1, -10.6], BAR = [1.6, -17.6], CART = [4.9, -19.6];

export async function createRoom({ renderer, level, hdr, bodies }) {
  const low = level === 'low', high = level === 'high', scene = new THREE.Scene(), gone = [];
  scene.background = new THREE.Color(0x050403);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (r, h, n = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const hot = (x) => (hdr() ? x : Math.min(1, x)), bright = Object.assign((c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(hot(k)) }), { hot });

  // ---- what has to be fetched: furniture, surfaces, maps. A missing picture leaves its thing plain, not absent
  const loader = new THREE.TextureLoader(), maps = {}, waiting = [];
  const load = (file) => maps[file] ??= (() => { let done; waiting.push(new Promise((r) => { done = r; })); const t = loader.load(`${BASE}${file}`, done, undefined, () => { console.warn(`workshop: ${file} is missing`); done(); }); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = low ? 2 : 8; return t; })();
  const surface = async (name, sx, sy, more = {}, tint = 0xffffff) => {
    const [map, normalMap, arm] = await Promise.all(['', '-n', '-arm'].map((q) => (q === '-arm' && name === 'ply' ? null : loadKtx(renderer, `${BASE}workshop/${name}${q}.ktx2`).catch(() => null))));
    for (const t of [map, normalMap, arm]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(sx, sy); t.anisotropy = low ? 2 : 8; t.needsUpdate = true; gone.push(t); }
    return std({ map, normalMap: low ? null : normalMap, ...(arm && { roughnessMap: arm, aoMap: arm, metalness: 0 }), roughness: 1, color: tint, ...more });
  };
  const glb = new GLTFLoader().setKTX2Loader(ktxLoader(renderer)).setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}workshop/props.glb`);
  const [floorM, wallM, sideM, linenM, plyM, ceilM, props] = await Promise.all([
    surface('floor', 28 / 3.2, 26 / 3.2, {}, 0xe0cdb4), surface('wall', 28 / 3, H / 3, {}, 0xe6dcd2), surface('wall', 26 / 3, H / 3, {}, 0xe6dcd2), surface('canvas', 0.9, 0.9, { side: THREE.DoubleSide }, 0xffe2b4), surface('ply', 0.8, 0.8), surface('floor', 6, 6, {}, 0x6a5e54), glb.then((g) => g.scene)]);
  const mats = {
    iron: std({ color: 0x2b2d30, metalness: 0.85, roughness: 0.5 }), steel: std({ color: 0x9a9fa5, metalness: 0.95, roughness: 0.32 }), green: std({ color: 0x2f5a48, metalness: 0.35, roughness: 0.45 }), yellow: std({ color: 0xd79a18, metalness: 0.2, roughness: 0.5 }),
    black: std({ color: 0x101113, roughness: 0.6 }), wood: std({ color: 0x8a5a30, roughness: 0.7 }), bristle: std({ color: 0xd8a24a, roughness: 0.9 }), dark: std({ color: 0x3b2f26, roughness: 0.85, map: plyM.map }), ply: plyM, red: std({ color: 0xc02a1c, roughness: 0.3, metalness: 0.1 }), brass: std({ color: 0xb98a3a, metalness: 0.95, roughness: 0.3 }),
  };
  const solids = [], things = [], add = (...o) => { scene.add(...o); return o[0]; };
  const prop = (name, x = 0, y = 0, z = 0, turn = 0, scale = 1) => { const src = props.getObjectByName(name); const o = src ? src.clone(true) : new THREE.Group(); o.position.set(x, y, z); o.rotation.set(0, turn, 0); o.scale.setScalar(scale); return o; };
  props.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; for (const m of [o.material].flat()) { if (low) m.normalMap = null; for (const k of ['map', 'normalMap']) if (m[k]) m[k].anisotropy = low ? 2 : 8; } });
  // (the models come with their own scale on the node: clone keeps it inside)
  const furniture = (name, x, y, z, turn, scale) => { const g = new THREE.Group(); g.add(prop(name)); g.position.set(x, y, z); g.rotation.y = turn ?? 0; g.scale.setScalar(scale ?? 1); return add(g); };

  // ---- the shell
  {
    const f = mesh(new THREE.PlaneGeometry(28, 26), floorM, 0, 0, -13, false); f.rotation.x = -PI / 2; add(f);
    const c = mesh(new THREE.PlaneGeometry(28, 26), ceilM, 0, H, -13, false); c.rotation.x = PI / 2; add(c);
    add(mesh(new THREE.PlaneGeometry(28, H), wallM, 0, H / 2, -26, false));
    for (const s of [-1, 1]) { const w = mesh(new THREE.PlaneGeometry(26, H), sideM, 14 * s, H / 2, -13, false); w.rotation.y = -s * PI / 2; add(w); }
    const beams = new THREE.InstancedMesh(box(28, 0.13, 0.16), mats.iron, 9), M = new THREE.Matrix4(); for (let i = 0; i < 9; i++) beams.setMatrixAt(i, M.makeTranslation(0, H - 0.065, -1.4 - i * 2.95)); beams.receiveShadow = true; add(beams);
    for (const [y, r, m] of [[H - 0.45, 0.09, mats.steel], [H - 0.72, 0.05, mats.brass]]) for (const s of [-1, 1]) { const p = mesh(cyl(r, 26, 12), m, s * (13.86 - r), y, -13, false); p.rotation.x = PI / 2; add(p); }
    for (const s of [-1, 1]) add(mesh(box(0.05, 0.22, 26), mats.dark, 13.97 * s, 0.11, -13, false)); add(mesh(box(28, 0.22, 0.05), mats.dark, 0, 0.11, -25.97, false));
  }
  // ---- the back of the sky: linen on battens, with a tear in it
  const edge = [...TEAR.left.map(([y, x]) => [-x, y]), ...TEAR.right.slice(0, -1).reverse().map(([y, x]) => [x, y])];
  {
    const s = new THREE.Shape([[-14, 0], [14, 0], [14, H], [-14, H]].map((p) => new THREE.Vector2(...p))); s.holes.push(new THREE.Path(edge.map(([x, y]) => new THREE.Vector2(x, Math.max(0.004, y)))));
    const back = mesh(new THREE.ShapeGeometry(s), linenM, 0, 0, -0.01, false); back.rotation.y = 0; add(back);
    const batten = mats.wood, bars = [[0, H - 0.08, 28, 0.13, 0], [-7.6, 0.07, 12.6, 0.13, 0], [7.6, 0.07, 12.6, 0.13, 0], [-6.9, 3.6, 11.6, 0.1, 0], [6.9, 3.6, 11.6, 0.1, 0]];
    for (const [x, y, w, h] of bars) add(mesh(box(w, h, 0.06), batten, x, y, -0.06));
    for (const x of [-13.9, -10, -6, -2.2, 2.2, 6, 10, 13.9]) add(mesh(box(0.12, H, 0.07), batten, x, H / 2, -0.1));
    for (const [x, a] of [[-4.1, 0.85], [4.1, -0.85], [-12, 0.85], [12, -0.85]]) { const o = mesh(box(0.09, 5.1, 0.05), batten, x, 1.85, -0.09); o.rotation.z = a; add(o); }
    // the loose threads and rags along the tear hang inwards
    add(mesh(hem(edge, -1), linenM));
    const st = mesh(new THREE.PlaneGeometry(4.4, 0.75), std({ map: picture(1024, 176, (q, w, h) => { q.clearRect(0, 0, w, h); write(q, ['SKY  No. 3    THIS SIDE IN'], { x: 0, y: 0, w, h, font: FONTS.stencil, colour: 'rgba(40,32,26,.82)', max: 120 }); }), transparent: true, roughness: 1 }), -4.6, 5.3, -0.02, false); st.rotation.y = PI; st.receiveShadow = false; add(st);
    const n1 = note(['TEAR IN THE SKY', 'reported: 13.8 bn years ago', 'priority: low'], { width: 0.5, aspect: 1.5 }); n1.position.set(-1.55, 1.75, -0.03); n1.rotation.set(0, PI, 0.05); add(n1);
    solids.push({ min: [-14, 0, -0.14], max: [-TEAR.widest - 0.1, H, 0.4] }, { min: [TEAR.widest + 0.1, 0, -0.14], max: [14, H, 0.4] }, { min: [-1.2, TEAR.top - 0.2, -0.14], max: [1.2, H, 0.4] });
  }
  // what one sees through it: a picture of the universe, looked up by the direction one looks in (beside the picture it goes on mirrored)
  const still = new THREE.ShaderMaterial({ uniforms: { tSky: { value: null }, uTan: { value: 1 }, uTo: { value: new THREE.Matrix3() } },
    vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vWay; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWay = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w;\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>\nuniform sampler2D tSky; uniform float uTan; uniform mat3 uTo; varying vec3 vWay; void main() {\n#include <logdepthbuf_fragment>\nvec3 d = uTo * vWay; vec2 q = d.xy / max(-d.z, 1e-4) / uTan; gl_FragColor = vec4(d.z < 0.0 ? texture2D(tSky, clamp(abs(mod(q * 0.5 + 1.5, 2.0) - 1.0), 0.001, 0.999)).rgb : vec3(0.0), 1.0); }`, side: THREE.DoubleSide });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(3, 4).translate(0, 1.99, 0), still); door.position.z = 0.03; door.visible = false; add(door);

  // ---- light
  const garland = new THREE.Group();
  const env = new THREE.Scene(); { env.background = new THREE.Color(0x0c0a08); const e = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    for (const [x, z] of [[-3, -2], [3, -2], [0, 2.5], [-3, 4], [3, 4]]) e(0xffd9a0, 16, 0.8, 0.8, x, 4, z); e(0x5a4030, 0.9, 14, 14, 0, -4, 0); e(0x6a5040, 0.7, 14, 6, 0, 0, -7); e(0x3a4870, 0.8, 14, 6, 0, 0, 7); }
  const pm = new THREE.PMREMGenerator(renderer), was = renderer.getRenderTarget(); const envMap = pm.fromScene(env, 0.03); renderer.setRenderTarget(was); pm.dispose(); gone.push(envMap); scene.environment = envMap.texture; scene.environmentIntensity = low ? 1 : 1.15;
  scene.add(new THREE.HemisphereLight(0xffeedd, 0x6a5444, low ? 2.4 : 1.5));
  const lamps = [], LAMPS = [[-3.3, -4.9], [3.9, -4.7], [0.1, -10.2], [1.9, -16.4], [-7.6, -17.6], [-6.4, -11.0], [5.4, -12.4], [-0.3, -2.4]], keys = low ? [] : high ? [0, 1, 3] : [0, 1];
  LAMPS.forEach(([x, z], i) => {
    const cord = 2.1 - (i % 3) * 0.25, pivot = new THREE.Group(); pivot.position.set(x, H - 0.1, z); add(pivot);
    const c = mesh(cyl(0.012, cord, 6), mats.black, 0, -cord / 2, 0, false), l = prop('lamp', 0, 0.55 - cord, 0); l.traverse((o) => { o.castShadow = false; }); pivot.add(c, l);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), bright(0xffd08a, 7)); bulb.position.y = -cord - 0.62; pivot.add(bulb);
    const s = new THREE.SpotLight(0xffe0b8, i === 7 ? 36 : 62, 17, 1.2, 0.8, 1.6); s.position.y = -cord - 0.6; s.target.position.y = -cord - 5; pivot.add(s, s.target);
    if (keys.includes(i)) { s.castShadow = true; s.shadow.mapSize.setScalar(high ? 2048 : 1024); s.shadow.camera.near = 0.35; s.shadow.camera.far = 9; s.shadow.bias = -0.0012; s.shadow.normalBias = 0.05; s.shadow.radius = 4; }
    lamps.push({ pivot, a: 0.02 * ((i % 3) - 1), v: 0, L: cord + 0.5, turn: i * 1.3 });
  });

  // coloured bulbs on a wire, from wall to wall. Officially they are samples: star colours, small
  {
    const cols = [0xff5a4a, 0xffb03a, 0xfff0c0, 0x7ab8ff, 0xb07aff, 0x58e0a0], runs = [[-13.8, -3.2, 13.8, -9.2], [13.8, -10.5, -13.8, -15.6], [-13.8, -17, 13.8, -23]], n = 23, inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial(), n * runs.length), M = new THREE.Matrix4(), P = [];
    runs.forEach(([x0, z0, x1, z1], k) => { let last = null; for (let i = 0; i <= 2 * n; i++) { const q = i / (2 * n), x = x0 + (x1 - x0) * q, z = z0 + (z1 - z0) * q, y = -0.7 * Math.abs(Math.sin(q * PI * 3)); if (last) P.push(...last, x, y, z); last = [x, y, z]; if (i % 2) { const j = k * n + (i - 1) / 2; inst.setMatrixAt(j, M.makeTranslation(x, y - 0.06, z)); inst.setColorAt(j, new THREE.Color(cols[j % cols.length]).multiplyScalar(hot(3.2))); } } });
    const wire = new THREE.BufferGeometry(); wire.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); garland.add(inst, new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: 0x111111 }))); garland.position.y = H - 0.78; add(garland);
    for (const [x, z, c] of [[-10.5, -21.5, 0x8a6aff], [11.5, -17.5, 0x40c8d8], [0, -1.2, 0x6a8cff]]) { const l = new THREE.PointLight(c, 14, 11, 1.6); l.position.set(x, 3.6, z); add(l); }
  }

  // ---- furniture
  furniture('ladder', -6.9, 0, -4.7, 0.6, 1.25); furniture('ladder', 9.6, 0, -13.2, -0.7, 1.25);
  for (const o of [furniture('bench', -12.6, 0, -8.6, PI / 2, 1.05), furniture('bench', -12.6, 0, -5.4, PI / 2, 1.05)]) { o.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(o); solids.push({ min: b.min.toArray(), max: b.max.toArray() }); }
  const racks = [furniture('shelves', -13.5, 0, -15.8, PI / 2, 0.115), furniture('shelves', 13.5, 0, -4.4, -PI / 2, 0.115)]; solids.push({ min: [-14, 0, -16.6], max: [-13.1, 2.6, -15] }, { min: [13.1, 0, -5.2], max: [14, 2.6, -3.6] });
  furniture('bar', BAR[0], 0, BAR[1], 0); solids.push({ x: BAR[0], z: BAR[1], r: 0.7, y0: 0, y1: 1.0 });
  furniture('cart', CART[0], 0, CART[1], -0.5, 1.12); solids.push({ min: [CART[0] - 1.3, 0, CART[1] - 0.85], max: [CART[0] + 1.0, 1.75, CART[1] + 0.95] });
  furniture('stool', 3.5, 0, -16.2, 0.3); furniture('stool', -0.9, 0, -17.3, 1.1); solids.push({ x: 3.5, z: -16.2, r: 0.18, y0: 0, y1: 0.45 }, { x: -0.9, z: -17.3, r: 0.18, y0: 0, y1: 0.45 });
  furniture('sign', 0.95, 0, -2.0, 0.5); solids.push({ x: 0.95, z: -2.0, r: 0.14, y0: 0, y1: 0.6 });
  // the chalkboard, written on
  {
    const g = furniture('board', -2.7, 0, -14.4, 0.5, 1.45); solids.push({ x: -2.7, z: -14.4, r: 0.55, y0: 0, y1: 2.1 });
    const chalk = picture(768, 1024, (q, w, h) => {
      q.clearRect(0, 0, w, h); const c = 'rgba(238,236,224,.9)'; write(q, ['TODAY'], { x: 40, y: 20, w: w - 80, h: 110, colour: '#ffd98a', max: 84 });
      write(q, ['☑ let there be light', '☑ dinosaurs', '☒ dinosaurs', '☐ reason', '☐ find 85 % of the matter', '☐ fix tear in sky', '☐ tell the humans', '☒ tell the humans'], { x: 50, y: 130, w: w - 90, h: 540, colour: c, max: 54, align: 'left' });
      q.strokeStyle = c; q.lineWidth = 4; q.strokeRect(46, 706, w - 92, 270); write(q, ['days since last Big Bang'], { x: 60, y: 720, w: w - 120, h: 80, colour: c, max: 44 }); write(q, ['5,040,000,000,000'], { x: 66, y: 800, w: w - 132, h: 110, colour: '#a9e6ff', max: 80 }); write(q, ['(previous record: 0)'], { x: 60, y: 905, w: w - 120, h: 60, colour: c, max: 34 });
    });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.96), std({ map: chalk, transparent: true, roughness: 1 })); 
    const ray = new THREE.Raycaster(), hit = (y) => { const src = prop('board'); src.updateMatrixWorld(true); ray.set(new THREE.Vector3(0.1, y, 3), new THREE.Vector3(0, 0, -1)); return ray.intersectObject(src, true)[0]?.point.z ?? 0.2; }, z0 = hit(0.55), z1 = hit(1.2);      // (the board leans back)
    p.position.set(0, 0.875, (z0 + z1) / 2 + 0.006); p.rotation.x = Math.atan2(z1 - z0, 0.65); g.add(p);
    things.push({ x: -2.7, y: 1.3, z: -14.4, r: 1.9, use: 'Read the board', lines: ['5.04 trillion days without an accident. The last one was rather large.', '“Tell the humans” has been ticked off and crossed out again. In different handwriting.'] });
  }
  // the clock goes the other way round
  const clock = furniture('clock', 1.6, 3.5, -25.9, 0, 3.4), hand = mesh(box(0.012, 0.13, 0.004), mats.red, 0, 0.05, 0.05, false); { const h = new THREE.Group(); h.position.set(0, 0, 0); h.add(hand); clock.add(h); clock.userData.h = h; }
  // the management
  {
    const x = -2.6, z = -25.93, d = mesh(box(1.15, 2.25, 0.08), std({ color: 0x4d5a52, roughness: 0.5, metalness: 0.2 }), x, 1.125, z); add(d, mesh(box(1.35, 0.1, 0.12), mats.dark, x, 2.3, z), mesh(box(0.1, 2.3, 0.12), mats.dark, x - 0.62, 1.15, z), mesh(box(0.1, 2.3, 0.12), mats.dark, x + 0.62, 1.15, z), mesh(new THREE.SphereGeometry(0.045, 16, 12), mats.brass, x + 0.44, 1.05, z + 0.09));
    const s = note(['MANAGEMENT', 'please knock'], { width: 0.62, aspect: 2.4, paper: '#d9c28a', font: FONTS.stencil, tape: false }); s.position.set(x, 1.62, z + 0.05); add(s);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.03), bright(0xfff2d0, 4)); glow.position.set(x, 0.02, z + 0.045); add(glow);
    things.push({ x, y: 1.3, z: -25.6, r: 1.7, use: 'Knock', lines: ['You knock. Light under the door. Somebody turns a page.', '“Come back when you are finished.” It is not clear who of you is meant.', 'You knock again. It rains a little in Wuppertal.'] });
  }
  // the coffee
  {
    const s = note(['COSMIC LATTE', '#FFF8E7', 'average colour of all galaxies', '(this one is true: measured 2002)'], { width: 0.42, aspect: 1.45, paper: '#FFF8E7' }); s.position.set(CART[0] - 0.52, 0.72, CART[1] + 0.72); s.rotation.y = -0.5; add(s);
    things.push({ x: CART[0], y: 1.2, z: CART[1] + 0.3, r: 2.0, use: 'Pour a coffee', lines: ['Cosmic latte. Its colour, #FFF8E7, really is the average colour of the universe: 200,000 galaxies, measured in 2002.', 'Another one. You can now hear neutrinos.', 'The machine asks: “With or without dark matter?” You say with. It tastes of nothing, but it is five times as heavy.'] });
  }
  // old skies, rolled up, and one that is drying on the wall
  {
    const inks = [0x5a3a86, 0x223a78, 0x7a3346, 0x24405a]; for (let i = 0; i < 4; i++) { const o = mesh(cyl(0.16, 3.6, 20), std({ color: inks[i], roughness: 0.9, normalMap: linenM.normalMap }), 13.2 - 0.36 * i, 1.72, -25.3 + 0.1 * i); o.rotation.set(-0.16, 0, 0.05 * (i - 1)); add(o); } solids.push({ min: [11.8, 0, -26], max: [14, 3.5, -24.8] });
    const n = note(['old skies', 'No. 1: too purple', 'No. 2: stars fell off'], { width: 0.42 }); n.position.set(11.4, 1.5, -25.95); add(n);
    const dry = mesh(new THREE.PlaneGeometry(5.4, 3.1), std({ map: paintSky(low ? 768 : 1536, low ? 441 : 882, { seed: 21, strokes: 2600, numbers: false, tint: [[70, 20, 60], [20, 70, 90], [110, 50, 40], [30, 30, 90]] }), normalMap: linenM.normalMap, roughness: 0.6 }), 13.93, 3.3, -17.6, false); dry.rotation.y = -PI / 2; add(dry, mesh(box(0.08, 0.1, 5.7), mats.wood, 13.92, 4.9, -17.6), mesh(box(0.08, 0.1, 5.7), mats.wood, 13.92, 1.7, -17.6));
    const s = note(['SKY No. 4', 'for the next universe', 'do not lean'], { width: 0.55 }); s.position.set(13.9, 1.3, -15.6); s.rotation.y = -PI / 2; add(s);
    things.push({ x: 13, y: 2, z: -17.6, r: 2.4, use: 'Admire the next sky', lines: ['The next universe gets more turquoise. The clients asked for “something warmer”.', 'It is still wet. A nebula sticks to your sleeve.'] });
  }

  // ---- the gravity lever
  const lever = new THREE.Group(), arm = new THREE.Group(); lever.position.set(LEVER[0], 0, LEVER[1]); lever.rotation.y = 0.12; add(lever);
  {
    const stripes = picture(256, 256, (q, w) => { q.fillStyle = '#e0a51c'; q.fillRect(0, 0, w, w); q.fillStyle = '#17171a'; for (let i = -4; i < 6; i += 2) { q.beginPath(); q.moveTo(i * 64, 0); q.lineTo(i * 64 + 64, 0); q.lineTo(i * 64 + 320, 256); q.lineTo(i * 64 + 256, 256); q.fill(); } }); stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
    const st = std({ map: stripes, roughness: 0.55 }); lever.add(mesh(box(1.5, 0.12, 0.95), st, 0, 0.06, 0), mesh(box(0.8, 0.85, 0.36), mats.green, 0, 0.5, -0.02), mesh(cyl(0.09, 0.42, 24).rotateX(PI / 2), mats.steel, 0, 0.93, 0));
    // the scale: a quarter wheel of brass with five notches
    const N = NOTCHES.length, scale = picture(1024, 640, (q, w, h) => {
      const cx = w / 2, cy = h - 60, R = 540; q.clearRect(0, 0, w, h); q.fillStyle = '#1b1c20'; q.beginPath(); q.moveTo(cx, cy); q.arc(cx, cy, R, -PI / 2 - 1.12, -PI / 2 + 1.12); q.fill(); q.strokeStyle = '#d8ab55'; q.lineWidth = 9; q.beginPath(); q.arc(cx, cy, R - 12, -PI / 2 - 1.1, -PI / 2 + 1.1); q.stroke();
      NOTCHES.forEach((n, i) => { const a = (i - (N - 1) / 2) * 0.42; q.save(); q.translate(cx, cy); q.rotate(a); q.fillStyle = n.g === 1 ? '#8cf0a0' : n.g < 0 ? '#ff8d6b' : '#f3e2b8'; q.fillRect(-4, -R + 26, 8, 40); q.font = `700 54px ${FONTS.stencil}`; q.textAlign = 'center'; q.fillText(n.g < 0 ? '−1' : String(n.g).replace('0.17', '⅙'), 0, -R + 122); q.font = `600 27px ${FONTS.stencil}`; q.fillText(n.name.toUpperCase(), 0, -R + 160); q.restore(); });
    });
    const face = mesh(new THREE.PlaneGeometry(1.36, 0.85), std({ map: scale, alphaTest: 0.5, roughness: 0.45 }), 0, 1.275, 0.1, false), dark = mesh(new THREE.PlaneGeometry(1.36, 0.85), std({ map: scale, color: 0x222222, metalness: 0.6, alphaTest: 0.5, roughness: 0.5 }), 0, 1.275, 0.09); dark.rotation.y = PI; lever.add(face, dark);
    arm.position.set(0, 0.93, 0.2); arm.add(mesh(cyl(0.026, 0.98, 14, 0.02), mats.steel, 0, 0.5, 0), mesh(new THREE.SphereGeometry(0.085, 28, 20), mats.red, 0, 1.03, 0), mesh(cyl(0.07, 0.07, 20).rotateX(PI / 2), mats.brass, 0, 0, 0)); lever.add(arm);
    const top = note(['GRAVITY', 'all of it, everywhere'], { width: 1.1, aspect: 3.6, paper: '#c02a1c', colour: '#fff1d6', font: FONTS.stencil, tape: false }); top.position.set(0, 0.62, 0.17); lever.add(top);
    const p = note(['do NOT', 'touch!!', '(who keeps', 'touching this?)'], { width: 0.24, aspect: 1.1, paper: '#ffe26a' }); p.position.set(0.52, 1.02, 0.12); p.rotation.z = -0.12; lever.add(p);
    solids.push({ min: [LEVER[0] - 0.75, 0, LEVER[1] - 0.4], max: [LEVER[0] + 0.75, 1.3, LEVER[1] + 0.35] });
    things.push({ x: LEVER[0], y: 1.3, z: LEVER[1], r: 2.1, use: 'Pull the lever', lever: true });
  }

  // ---- the table with the real Solar system. Distances as their square roots, so that Mercury and Neptune both fit
  const orrery = new THREE.Group(); orrery.position.set(TABLE[0], 0, TABLE[1]); add(orrery); const planets = [];
  {
    const top = mesh(cyl(1.5, 0.07, 64), std({ color: 0x15181f, roughness: 0.35, metalness: 0.3 }), 0, 0.8, 0); orrery.add(top, mesh(cyl(1.53, 0.05, 64), mats.brass, 0, 0.775, 0), mesh(cyl(0.16, 0.74, 24, 0.12), mats.iron, 0, 0.4, 0), mesh(cyl(0.65, 0.06, 40), mats.iron, 0, 0.03, 0));
    solids.push({ x: TABLE[0], z: TABLE[1], r: 1.52, y0: 0, y1: 0.84 });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), bright(0xffd27a, 6)); sun.position.y = 1.12; orrery.add(sun, mesh(cyl(0.008, 0.28, 8), mats.brass, 0, 0.97, 0)); const l = new THREE.PointLight(0xffc880, 5, 4, 2); l.position.y = 1.2; orrery.add(l);
    const n = note(['SOLAR SYSTEM', '1 : lots', 'LIVE. This is the real one.'], { width: 0.46, aspect: 2 }); n.position.set(0.0, 0.62, 1.42); n.rotation.x = 0; orrery.add(n); orrery.userData.sun = sun;
    for (const b of bodies.list) {
      const T = 420, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * T), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * T), 3)); g.setDrawRange(0, 0);
      const c = new THREE.Color(b.color), line = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); line.frustumCulled = false; const o = mesh(new THREE.SphereGeometry(b.size, 20, 14), std({ color: c, roughness: 0.5, emissive: c, emissiveIntensity: 0.25 })); orrery.add(o, line); planets.push({ b, o, line, c, way: [], T, last: null });
    }
    things.push({ x: TABLE[0], y: 1, z: TABLE[1], r: 2.6, use: 'Look closely', lines: ['This is the real Solar system, where it is right now, a few weeks per second. Pull the lever and watch the table.', 'Somewhere on the third ball a very small you is looking at a screen.'] });
  }
  const at = new THREE.Vector3(), sunAt = new THREE.Vector3();
  function runTable(dt) {
    bodies.place('Sun', sunAt); const there = bodies.alive('Sun'); orrery.userData.sun.visible = there;
    for (const p of planets) {
      const live = bodies.alive(p.b.name); p.o.visible = p.line.visible = live; if (!live) { p.way.length = 0; continue; }
      bodies.place(p.b.name, at).sub(sunAt); const d = at.length(), r = 0.25 * Math.sqrt(d); at.multiplyScalar(d > 0 ? r / d : 0); p.o.position.set(at.x, 1.12 + at.y, at.z); const far = 1 - THREE.MathUtils.smoothstep(r, 2.6, 4.2); p.o.scale.setScalar(Math.max(0.001, far)); if (far <= 0) p.o.visible = false;
      const w = p.way, q = p.o.position; if (!p.last || p.last.distanceTo(q) > 0.012) { if (p.last && p.last.distanceTo(q) > 0.6) w.length = 0; p.last = q.clone(); w.push(q.x, q.y, q.z); if (w.length > 3 * (p.T - 1)) w.splice(0, 3); }
      const P = p.line.geometry.attributes.position, C = p.line.geometry.attributes.color, n = w.length / 3; P.array.set(w); P.array.set([q.x, q.y, q.z], w.length); for (let i = 0; i <= n; i++) { const k = hot(1.6) * (i / Math.max(1, n)) ** 1.5 * 0.7 * far; C.array[3 * i] = p.c.r * k; C.array[3 * i + 1] = p.c.g * k; C.array[3 * i + 2] = p.c.b * k; } P.needsUpdate = C.needsUpdate = true; p.line.geometry.setDrawRange(0, n + 1);
    }
  }

  // ---- the worlds in the making
  const works = createPlanets({ load, mats, ply: plyM.map, low, bright }); add(works.group); solids.push(...works.solids); things.push(...works.things);

  // ---- everything that is not screwed down
  const items = [], R = rng(99), latte = std({ color: 0xfff8e7, roughness: 0.25 }), cupM = [0xf4efe6, 0x3f6f8f, 0xb5482e, 0x4d7a4a].map((c) => std({ color: c, roughness: 0.35 })), cupG = new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.041, 0.008], [0.043, 0.09], [0.039, 0.09], [0.037, 0.012], [0, 0.01]].map((p) => new THREE.Vector2(...p)), 24), earG = new THREE.TorusGeometry(0.026, 0.0065, 8, 16, PI).rotateZ(-PI / 2), topG = new THREE.CircleGeometry(0.0385, 20).rotateX(-PI / 2);
  let cups = 0; const mug = () => { const g = new THREE.Group(), m = cupM[cups++ % 4]; g.add(mesh(cupG, m), mesh(earG, m, 0.042, 0.046, 0), mesh(topG, latte, 0, 0.078, 0, false)); return g; };
  // r: the ball it is for the sums; low: how far its foot is below the middle
  const loose = (obj, x, y, z, r, more = {}) => { const g = new THREE.Group(), o = obj; g.add(o); o.position.y -= r; add(g); items.push({ p: [x, y + r, z], r, obj: g, q: new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, R() * 6.28), ...more }); return g; };
  const wrap = (name, scale = 1, set) => { const g = new THREE.Group(), o = prop(name); o.scale.multiplyScalar(scale); set?.(o); g.add(o); return g; };
  for (const a of [0.4, 2.2, 3.9, 5.2]) loose(mug(), BAR[0] + 0.42 * Math.cos(a), 1.0, BAR[1] + 0.42 * Math.sin(a), 0.05);
  loose(wrap('croissant'), BAR[0], 1.0, BAR[1] + 0.1, 0.05); loose(wrap('duck', 1.0), -12.3, 0.97, -6.0, 0.12, { rolls: false, quack: true });
  loose(wrap('hammer'), -2.35, 0, -2.95, 0.05); loose(wrap('saw'), -12.5, 0.97, -9.4, 0.05); loose(wrap('broom', 1, (o) => { o.rotation.x = PI / 2; o.position.z = -0.7; }), 3.0, 0, -3.1, 0.06);
  for (const [x, z] of [[-4.2, -4.9], [-4.6, -4.55], [8.9, -5.4], [9.3, -5.0]]) loose(wrap('spray'), x, 0, z, 0.06);
  for (const [x, z] of [[-3.9, -5.6], [4.0, -5.0], [9.2, -16.0]]) loose(wrap('bucket', 0.8), x, 0, z, 0.15);
  for (let i = 0; i < 5; i++) loose(wrap('bulb', 1.2, (o) => o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.emissive = new THREE.Color([0x9db8ff, 0xffffff, 0xffe2a0, 0xffb060, 0xff7a40][i]); m.material.emissiveMap = null; m.material.emissiveIntensity = 1.6; m.castShadow = false; } })), -12.75 + 0.22 * (i % 3), 0.97, -4.6 - 0.24 * i, 0.055);
  loose(wrap('crate'), -10.7, 0, -11.0, 0.22, { mass: 5 }); loose(wrap('box'), 11.9, 0, -8.2, 0.24, { mass: 2 }); loose(wrap('box', 0.8), 11.2, 0, -7.5, 0.2, { mass: 2 });
  // spare moons, and the small planets on the bench
  const small = (file, r, x, y, z, k = 1) => loose(mesh(new THREE.SphereGeometry(r, low ? 20 : 32, low ? 14 : 22), std({ map: load(file), roughness: 0.6, color: new THREE.Color(k, k, k) }), 0, r), x, y, z, r, { rolls: true, e: 0.55, mass: (r / 0.12) ** 3, ball: true });
  const MOONS = ['worlds/moon.avif', 'worlds/io.avif', 'worlds/neptune.avif', 'worlds/saturn.avif', 'worlds/jupiter.avif'];
  for (let i = 0; i < (low ? 8 : 14); i++) small(MOONS[i % 5], 0.09 + 0.14 * R(), -1.2 - 2.6 * R() + (i % 2 ? 6.2 : 0), 0.02 + 0.3 * (i % 3), -4.6 - 1.9 * R());
  for (let i = 0; i < 4; i++) small(MOONS[(i + 1) % 5], 0.1 + 0.02 * i, -12.6, 0.97, -8.0 - 0.32 * i);
  { const n = note(['spare moons', 'do not kick'], { width: 0.34, aspect: 1.7 }); n.position.set(-13.93, 1.6, -7); n.rotation.y = PI / 2; add(n); const m = note(['STARS, small', '60 W'], { width: 0.34, aspect: 1.7 }); m.position.set(-13.93, 1.6, -5); m.rotation.y = PI / 2; add(m); }
  // the two racks are full: their boards are found by looking down through them
  { const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), S = rng(77), box3 = new THREE.Box3();
    for (const rack of racks) {
      rack.updateWorldMatrix(true, true); box3.setFromObject(rack); const x = (box3.min.x + box3.max.x) / 2, z0 = box3.min.z + 0.16, z1 = box3.max.z - 0.16; ray.set(new THREE.Vector3(x + 0.013, box3.max.y + 0.5, (z0 + z1) / 2 + 0.017), down);
      const boards = ray.intersectObject(rack, true).filter((h) => h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.5).map((h) => h.point.y);
      for (const y of boards) {
        for (let z = z0; z < z1 - 0.05;) {
          const pick = Math.floor(S() * 6), g = new THREE.Group();
          if (pick < 2) { const r = 0.09 + 0.07 * S(); g.add(mesh(new THREE.SphereGeometry(r, low ? 18 : 28, low ? 12 : 20), std({ map: load(MOONS[Math.floor(S() * 5)]), roughness: 0.6 }), 0, r, 0)); g.children[0].rotation.set(S() * 6, S() * 6, 0); }
          else g.add(prop(['box', 'spray', 'bucket', 'box'][pick - 2], 0, 0, 0, S() * 0.5 - 0.25 + PI / 2, pick === 4 ? 0.7 : pick === 3 ? 1 : 0.7).clone());
          const b = new THREE.Box3().setFromObject(g), w = b.max.z - b.min.z; if (z + w > z1 + 0.06) break;
          g.position.set(x - (b.min.x + b.max.x) / 2, y - b.min.y, z - b.min.z); add(g); z += w + 0.04 + 0.08 * S();
        }
      }
    } }
  const physics = createLoose({ items, solids, room: HALL });
  for (let i = 0; i < 90; i++) physics.update(1 / 30);
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), ax = new THREE.Vector3(), upV = new THREE.Vector3(), wantV = new THREE.Vector3(), seat = new THREE.Vector3();
  function pose(dt) {
    for (const it of physics.list) {
      if (!it.asleep) {
        const w = Math.hypot(...it.w); if (w > 1e-4) it.q.premultiply(q.setFromAxisAngle(ax.set(...it.w).divideScalar(w), w * dt)).normalize();
        if (it.onto && !it.rolls) { upV.set(0, 1, 0).applyQuaternion(it.q); wantV.set(0, it.down[1], 0); q.setFromUnitVectors(upV, wantV); it.q.premultiply(q2.identity().slerp(q, 1 - Math.exp(-9 * dt))).normalize(); }
      } else if (it.posed) continue;
      it.posed = it.asleep; it.obj.position.set(...it.p); it.obj.quaternion.copy(it.q);
    }
  }

  // ---- dust in the light of the lamps: it also falls, slowly, whichever way that is
  const nD = low ? 160 : 700, dP = new Float32Array(3 * nD); for (let i = 0; i < nD; i++) { dP[3 * i] = -13 + 26 * R(); dP[3 * i + 1] = H * R(); dP[3 * i + 2] = -25 * R() - 0.5; }
  const dG = new THREE.BufferGeometry(); dG.setAttribute('position', new THREE.BufferAttribute(dP, 3).setUsage(THREE.DynamicDrawUsage)); const spot = picture(32, 32, (g) => { const k = g.createRadialGradient(16, 16, 0, 16, 16, 16); k.addColorStop(0, 'rgba(255,240,210,1)'); k.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = k; g.fillRect(0, 0, 32, 32); });
  const dust = new THREE.Points(dG, new THREE.PointsMaterial({ map: spot, size: 0.018, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); dust.frustumCulled = false; add(dust);

  const inside = (x, z) => Math.abs(x) < 13 && z < -1 && z > -25;
  const people = createPeople({ low, sun: new THREE.Vector3(-0.1, 1, 0.35), H, center: BAR, mug, ok: inside }); add(people.group);

  await Promise.all(waiting);
  let g = G0, t = 0, tick = 0;
  scene.updateMatrixWorld(true);
  return {
    scene, solids, things, people, physics, still, door, LEVER, TABLE,
    setGravity(mult) { g = mult * G0; physics.setG(g); },
    get g() { return g; },
    update(dt, player, mult) {
      t += dt; tick++;
      works.update(dt, g); physics.update(dt); pose(dt); people.update(dt, t, player, g); runTable(dt);
      const want = -leverAngle(mult); arm.rotation.z += (want - arm.rotation.z) * (1 - Math.exp(-9 * dt));
      for (const l of lamps) { swing(l, g, l.L, dt); if (Math.abs(g) < 0.3) l.v += 0.12 * Math.sin(t * 0.7 + l.turn) * dt; l.pivot.rotation.set(l.a * Math.sin(l.turn), 0, l.a * Math.cos(l.turn)); }
      garland.scale.y += (Math.max(-0.95, Math.min(1.08, Math.abs(g) < 0.3 ? 0.3 * Math.sin(t * 0.8) : g < 0 ? -0.95 : 0.9 + 0.012 * g)) - garland.scale.y) * (1 - Math.exp(-2.5 * dt));
      clock.userData.h.rotation.z = Math.floor(t) * PI / 30;
      const fall = -0.035 * Math.max(-1, Math.min(1.5, mult)); for (let i = 0; i < nD; i++) { const k = 3 * i; dP[k] += 0.05 * Math.sin(t * 0.3 + i) * dt; dP[k + 1] += (fall + 0.03 * Math.sin(t * 0.5 + i * 1.7)) * dt; dP[k + 2] += 0.05 * Math.cos(t * 0.27 + i * 0.7) * dt; if (dP[k + 1] < 0) dP[k + 1] += H; else if (dP[k + 1] > H) dP[k + 1] -= H; } dG.attributes.position.needsUpdate = true;
    },
    // everything on the graphics card before the first picture is wanted, a few pictures at a time
    async warm(camera, rt) {
      const seen = new Set(); scene.traverse((o) => { for (const m of [o.material].flat()) if (m) { for (const v of [...Object.values(m), ...Object.values(m.userData.u ?? {}).map((x) => x.value)]) if (v?.isTexture && v.image) seen.add(v); } });
      let n = 0; for (const x of seen) { renderer.initTexture(x); if (++n % 3 === 0) await new Promise((ok) => setTimeout(ok, 0)); }
      const S = renderer.shadowMap, prev = renderer.getRenderTarget(), w = [S.enabled, S.type, renderer.toneMapping]; S.enabled = !low; S.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(rt);
      const done = renderer.compileAsync(scene, camera); renderer.setRenderTarget(prev); [S.enabled, S.type, renderer.toneMapping] = w; await done;
    },
    render(camera, shadows = true) {
      const S = renderer.shadowMap, w = [S.enabled, S.type, S.autoUpdate, S.needsUpdate, renderer.toneMapping]; S.enabled = !low; S.type = THREE.PCFShadowMap; S.autoUpdate = false; S.needsUpdate = shadows && (high || tick % 2 === 0 || tick < 3); renderer.toneMapping = THREE.NoToneMapping;
      try { renderer.render(scene, camera); } finally { [S.enabled, S.type, S.autoUpdate, S.needsUpdate, renderer.toneMapping] = w; }
    },
    dispose() {
      people.dispose(); for (const x of gone) x.dispose();
      const seen = new Set(); for (const s of [scene, env, props]) s.traverse((o) => { o.geometry?.dispose(); o.shadow?.dispose?.(); for (const m of [o.material].flat()) if (m && !seen.has(m)) { seen.add(m); for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } }); for (const x of Object.values(maps)) x.dispose();
    },
  };
}
