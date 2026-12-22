// Life on the surface: who lives here, where, and what they do all day. Herds graze and move on together, look up when
// someone comes near, keep their distance or – the curious ones – come to have a sniff, and bolt when a shot lands close.
// The bodies come from creature-plans.js, the way they move from creature-motion.js, the hide from creature-skin.js.
// On city worlds the Lanternfolk (the Order of the Slow Lantern) walk among the towers: tall, robed and unreasonably kind.
import * as THREE from 'three';
import { rng } from './noise.js';
import { createCells } from './travel.js';
import { genome, createSpecies, sculpt } from './creature-plans.js';
import { Body, walkSpeed, runSpeed, wrap } from './creature-motion.js';
import { skinMaterial } from './creature-skin.js';
import { createFloaters } from './creature-floaters.js';

// The animals look real; what they say does not have to.
const ALIEN_LAST = [
  'Blorp!', 'Tell my 14 mothers I loved them. Most of them.', 'Worth it for the view!', 'I was two days from retirement!',
  'Not the antennae!', 'Pfffft.', 'My insurance covers lasers, right? RIGHT?', 'Squee!', 'I regret nothing. Except standing here.',
  'You could have just said hello!', 'Wheee—', 'I am made of 70% confetti, it turns out.', 'Rude!', 'Ow, my everything!',
  'Bloop bleep. (This is very offensive in my language.)', 'I left the stove on anyway.',
  'I evolved for four billion years for THIS?', 'My field notes said “harmless”. They meant me.',
];
const FLOATER_LAST = ['Pfffffffffffft.', 'I was told there would be no sharp objects.', 'Well, that lets the air out of my plans.', 'Tell the wind it was nothing personal.'];
const ALIEN_HELLO = [
  'It blinks at you with {eyes} and offers you a pebble.', 'It says “blip?” and pats your boot.',
  'It sniffs your spacesuit and sneezes glitter.', 'It hums a tune that sounds suspiciously like your ringtone.',
  'It tries to trade you a very small rock for your entire ship.', 'It does a little dance. You are not sure it is friendly. It is.',
  'It is taking field notes about you, too. They are not flattering.',
];
const FLOATER_HELLO = ['It waves. Or it is the wind. With this many tentacles it is hard to tell.', 'It hums a tune that sounds suspiciously like your ringtone.', 'It has no brain and has never once been worried.'];
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const GENUS = ['Vela', 'Toro', 'Ombra', 'Lithe', 'Cauda', 'Sela', 'Noctu', 'Pelta', 'Hali', 'Gravi'], ENDING = ['therium', 'saura', 'poda', 'ceras', 'nax', 'dromus'], EPITHET = ['placida', 'velox', 'solitaria', 'gregalis', 'robusta', 'gracilis', 'curiosa', 'vagans', 'montana'];

export const WISE_NAME = 'the Order of the Slow Lantern';
export const WISE_HELLO = [
  'Welcome, traveller. We heard your ship land three districts away. It sounded brave.',
  'Ah, a visitor. Sit, if you like. The bench is warm; we asked it nicely.',
  'Hello. You look like someone who has come a long way to stand exactly here.',
  'Greetings. Your boots carry dust from {n} worlds. That is a good number.',
];
export const WISE_TALK = [
  'Would you like tea? It steeps at exactly the temperature of patience. (You sip it. It is perfect.)',
  'A riddle: what has a horizon but no edge? — Every world you will ever stand on.',
  'A riddle: what grows lighter the more of it you give away? — Kindness. Also, oddly, cargo.',
  'Your landing was elegant. Well — confident. Confidence is a kind of elegance.',
  'Here: a lantern-seed. Plant it nowhere; carry it everywhere. (It weighs nothing. Literally: we checked.)',
  'We measure our city not in towers but in conversations. You are now in {m} of them.',
  'The light you see from your home star left it eight minutes ago. Mine left me this morning. Same thing, really.',
  'Shooting things is a way of asking a question. We find asking works too.',
  'May your orbits be stable and your snacks un-squashed.',
];
export const WISE_LAST = [
  'Ah. A lesson in impermanence. I will be back after tea.', 'I forgive you. Please check your safety catch.',
  'A brief flash, as all things are. Be kind to the next one.', 'I become light. You become someone who did that. Think on it.',
  'Oh! That tickled. Farewell, small one.', 'Every ending is a door. This one was a laser. Still a door.',
  'No hard feelings. I have no feelings that are hard.',
];
export const WISE_MISS = [
  'The Lanterner watches the scorch mark with interest. "Aim is a kind of attention," they say.',
  '"You are practising," a Lanterner observes kindly. "Practise on the rock. It has volunteered."',
];

const SYL = ['ae', 'lo', 'ven', 'ti', 'ra', 'sul', 'mi', 'oth', 'ka', 'el', 'yr', 'nai', 'so', 'ren', 'il'];
const wiseName = (R) => {
  const n = () => { let s = ''; for (let i = 0, k = 2 + Math.floor(R() * 2); i < k; i++) s += SYL[Math.floor(R() * SYL.length)]; return s; };
  const a = n(); return a[0].toUpperCase() + a.slice(1) + ' of the ' + ['Ninth Stair', 'Quiet Bridge', 'Long Noon', 'Second Kettle', 'Far Window', 'Low Tide', 'Patient Door', 'Third Echo', 'Open Umbrella'][Math.floor(R() * 9)];
};

// What a field guide would say. Every species is invented, and the note says so.
export function fieldNote(c, g) {
  const sp = c.sp, G = sp.genome, kg = sp.massKg * c.size ** 3, L = sp.rig ? sp.rig.hipH * c.size : 0;
  const n = (v) => (v < 10 ? v.toFixed(1) : String(Math.round(v < 100 ? v : v / 10) * (v < 100 ? 1 : 10)));
  if (!G) return `${sp.name} (invented species): a drifter ${n(2 * c.size)} m across, all bell and tentacles, carried by the warmer gas inside it.`;
  const what = { walker: `${COUNT[2 * G.pairs]}-legged grazer`, strider: 'two-legged runner', crawler: `${COUNT[2 * G.pairs]}-legged armoured crawler`, glider: 'glider' }[G.plan];
  const size = G.plan === 'glider' ? `${n(5 * G.h * c.size)} m across the wings` : G.plan === 'crawler' ? `${n(sp.rig.length * c.size)} m long` : `${n(sp.height * c.size)} m tall`;
  return `${sp.name} (invented species): ${what}, ${size}, about ${n(kg)} kg, ${COUNT[G.eyes]} eyes.${L ? ` In this gravity it walks at ${n(walkSpeed(g, L) * 3.6)} km/h and runs at ${n(runSpeed(g, L) * 3.6)}.` : ''}`;
}
export const lastWords = (c, pick) => pick(c.sp.genome ? ALIEN_LAST : FLOATER_LAST);
const eyesOf = (n) => (n === 1 ? 'its one eye' : n === 2 ? 'both eyes' : `all ${COUNT[n]} eyes`);
export const greeting = (c, pick) => pick(c.sp.genome ? ALIEN_HELLO : FLOATER_HELLO).replace('{eyes}', eyesOf(c.sp.genome?.eyes));

// Bones are worked out in creature-motion.js; three.js only has to hand the finished matrices to the graphics card.
const NOBONE = new THREE.Bone();
class Pose extends THREE.Skeleton {
  constructor(matrices) { const n = matrices.length / 16; super(Array(n).fill(NOBONE), Array.from({ length: n }, () => new THREE.Matrix4())); this.src = matrices; this.fresh = true; }
  update() { if (!this.fresh) return; this.boneMatrices.set(this.src); if (this.boneTexture) this.boneTexture.needsUpdate = true; this.fresh = false; }
}
function skinned(geo, mat, pose, r) {
  const m = new THREE.SkinnedMesh(geo, mat); m.bindMode = THREE.DetachedBindMode; m.bind(pose, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, r * 0.4, 0), r); return m;
}

function lanternParts() {
  const metal = new THREE.MeshStandardMaterial({ color: 0x4a3a22, roughness: 0.42, metalness: 0.9 }), core = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.75, 0.6) });
  const glass = new THREE.MeshStandardMaterial({ color: 0xffd9a0, roughness: 0.12, transparent: true, opacity: 0.28, emissive: 0xffa040, emissiveIntensity: 0.5, depthWrite: false });
  const prof = [[0.0, -0.2], [0.05, -0.2], [0.056, -0.19], [0.05, -0.182], [0.0, -0.182]].map(([x, y]) => new THREE.Vector2(x, y)), top = [[0.0, -0.035], [0.012, -0.036], [0.02, -0.05], [0.052, -0.066], [0.05, -0.072], [0.0, -0.072]].map(([x, y]) => new THREE.Vector2(x, y));
  const geos = { base: new THREE.LatheGeometry(prof, 20), top: new THREE.LatheGeometry(top, 20), bar: new THREE.CylinderGeometry(0.0022, 0.0022, 0.114, 6), ring: new THREE.TorusGeometry(0.018, 0.0022, 6, 20), core: new THREE.SphereGeometry(0.015, 12, 8), glass: new THREE.CylinderGeometry(0.04, 0.04, 0.11, 20, 1, true) };
  return {
    make() {
      const g = new THREE.Group(), add = (k, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geos[k], m); o.position.set(x, y, z); g.add(o); return o; };
      add('base', metal); add('top', metal); add('ring', metal, 0, -0.018); add('core', core, 0, -0.127).scale.y = 1.7; add('glass', glass, 0, -0.127);
      for (let i = 0; i < 6; i++) add('bar', metal, Math.cos(i * 1.047) * 0.046, -0.127, Math.sin(i * 1.047) * 0.046);
      return g;
    },
    dispose() { Object.values(geos).forEach((x) => x.dispose()); metal.dispose(); core.dispose(); glass.dispose(); },
  };
}

// Bodies are sculpted in a worker, one after the other; without one (or if it fails) right here.
let worker = null, jobs = new Map(), jobId = 0;
function sculptLater(genome, options, done) {
  const here = () => done(sculpt(genome, options));
  if (typeof Worker === 'undefined' || worker === false) { here(); return; }
  if (!worker) {
    try { worker = new Worker(new URL('./creature-worker.js', import.meta.url), { type: 'module' }); } catch { worker = false; here(); return; }
    worker.onmessage = ({ data: { id, d } }) => { const j = jobs.get(id); jobs.delete(id); j?.done(d); };
    worker.onerror = () => { worker = false; const left = [...jobs.values()]; jobs = new Map(); left.forEach((j) => j.here()); };
  }
  jobs.set(++jobId, { done, here }); worker.postMessage({ id: jobId, genome, options });
}

// obstacles: [{ x, z, r }] that nobody walks through (rocks, trees, towers, the ship)
// hf: a view of the ground (terrain.js): with it, there are others of them wherever one goes
// mind(): what the Lanternfolk think of the visitor, { stance, rover } (minds.js): come, apart, away or calm, and whether to keep clear of the rover
export function createCreatures({ spec, H, low, platformR, greet, ok = () => true, atmoU, cloudU, obstacles = [], hf = null, mind = () => null }) {
  let gone = false;
  const group = new THREE.Group(), R = rng(spec.seed * 3 + 11), list = [], species = [], own = [], gas = spec.kind === 'gas', g = Math.max(0.3, spec.g);
  // the species go by the planet, so whoever lands elsewhere on it meets the same ones; who stands where goes by the place
  const kin = { ...spec, seed: spec.species?.seed ?? spec.seed, colors: spec.species?.colors ?? spec.colors };
  const nAliens = Math.min(low ? 14 : 34, spec.life?.aliens || 0), nWise = Math.min(low ? 7 : 12, spec.life?.wise || 0);

  // ---- where one can walk
  const CELL = 12, grid = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  const setObstacles = (all) => { grid.clear(); for (const o of all) for (let i = Math.floor((o.x - o.r) / CELL); i <= Math.floor((o.x + o.r) / CELL); i++) for (let j = Math.floor((o.z - o.r) / CELL); j <= Math.floor((o.z + o.r) / CELL); j++) { const k = key(i, j); (grid.get(k) ?? grid.set(k, []).get(k)).push(o); } };
  setObstacles(obstacles);
  const free = (x, z, r) => { for (const o of grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) return false; return ok(x, z); };
  const steep = (x, z, a, d) => Math.abs(H(x + Math.sin(a) * d, z + Math.cos(a) * d) - H(x, z)) > 0.75 * d;

  function addSpecies(plan, i) {
    const G = genome(kin, i, plan), opt = { low, seed: kin.seed * 11 + i }, s = createSpecies(G, opt), q = rng(kin.seed * 17 + i), pickOf = (a) => a[Math.floor(q() * a.length)];
    s.mat = skinMaterial(s, { atmoU, cloudU, low }); s.name = pickOf(GENUS) + pickOf(ENDING) + ' ' + pickOf(EPITHET); s.color = new THREE.Color(...s.genome.colours.side); s.accent = new THREE.Color(...s.genome.colours.back);
    species.push(s); own.push(s, s.mat);
    sculptLater(G, opt, (d) => { if (gone) return; s.fill(d); for (const c of list) if (c.sp === s && c.alive) c.obj.visible = true; }); return s;
  }
  function addBody(sp, kind, x, z, size, more) {
    const body = new Body(sp, { H, g, R, size }), pose = new Pose(body.matrices), r = Math.max(sp.height, sp.rig.length * 0.75, sp.rig.width) * 1.25;
    const obj = new THREE.Group(), mesh = skinned(sp.geos.near ?? sp.geos.far, sp.mat, pose, r); obj.add(mesh); obj.scale.setScalar(size); obj.visible = sp.ready;
    let cloth = null; if (sp.cloth.near || sp.cloth.far) obj.add(cloth = skinned(sp.cloth.near ?? sp.cloth.far, sp.mat, pose, r));
    body.put(x, z, R() * Math.PI * 2); obj.position.set(x, body.y, z); group.add(obj);
    const c = { kind, obj, mesh, cloth, pose, body, sp, size, home: new THREE.Vector2(x, z), goal: null, wait: R() * 12, flee: 0, from: null, alert: 0, calm: 0, bold: false, skip: 0, radius: sp.radius * size, height: sp.height * size, alive: true, hello: 0, near: true, ...more };
    list.push(c); own.push({ dispose: () => pose.dispose() }); return c;
  }

  // ---- animals
  let floaters = null;
  if (nAliens && gas) {
    floaters = createFloaters(kin, atmoU); own.push(floaters); const Q = rng(kin.seed * 19 + 7), name = GENUS[Math.floor(Q() * 10)] + 'medusa ' + EPITHET[Math.floor(Q() * 9)], nG = Math.max(1, Math.round(nAliens * 0.3));
    for (let i = 0; i < nAliens - nG; i++) {
      const size = i === 0 ? 1.5 : 0.7 + 3.2 * R() * R(), a = R() * Math.PI * 2, d = platformR + 5 + size * 2 + R() * 70, obj = floaters.make(R() * 6), [x, z] = i === 0 ? greet.floater : [Math.cos(a) * d, Math.sin(a) * d];
      obj.scale.setScalar(size); obj.position.set(x, i === 0 ? 8.5 : -8 + R() * 32, z); group.add(obj);
      list.push({ kind: 'alien', obj, mesh: obj, floater: true, sp: { name, massKg: 0, color: new THREE.Color(0.6, 0.5, 0.45), accent: new THREE.Color(0.6, 0.3, 0.2), eyes: 0 }, size, home: obj.position.clone(), radius: size, height: size, flee: 0, alive: true, phase: R() * 10, near: true });
    }
    const sp = addSpecies('glider', 0); for (let i = 0; i < nG; i++) { const a = R() * 6.28, d = platformR + 22 + R() * 45; addBody(sp, 'alien', Math.cos(a) * d, Math.sin(a) * d, 0.8 + 0.4 * R(), { circle: { x: 0, z: 0, r: d, dir: R() < 0.5 ? 1 : -1 }, alt: 3 + R() * 16 }); }
  } else if (nAliens) {
    const air = spec.pressureBar > 0.3 && nAliens >= 8 ? Math.min(4, Math.round(nAliens / 7)) : 0, nG = nAliens - air, kinds = nG < 5 ? 1 : nG < 14 ? 2 : 3;
    for (let i = 0; i < kinds; i++) addSpecies(null, i);
    for (let i = 0, left = nG; i < kinds; i++) {
      const sp = species[i], n = i === kinds - 1 ? left : Math.max(1, Math.round(nG * [0.4, 0.35][i])); left -= n; const herds = n > 9 ? 2 : 1;
      for (let h = 0; h < herds; h++) {
        let hx = greet.alien[0], hz = greet.alien[1], first = i === 0 && h === 0;
        // the first herd grazes behind its curious member, the others farther out
        for (let k = 0; k < 40; k++) { const a = R() * Math.PI * 2, d = first ? 24 + R() * 14 : 45 + R() * 110; const x = first ? greet.alien[0] * 1.0 + Math.cos(a) * d : Math.cos(a) * d, z = first ? greet.alien[1] + Math.sin(a) * d : Math.sin(a) * d; if (free(x, z, 3) && Math.hypot(x, z) > 14 && !(first && greet.ahead && !greet.ahead(x, z) && k < 30)) { hx = x; hz = z; break; } }
        const herd = { x: hx, z: hz, home: new THREE.Vector2(hx, hz), wait: 15 + R() * 40, members: [], spread: (2.2 + 1.1 * Math.sqrt(n / herds)) * Math.max(1, sp.radius * 1.6) };
        for (let k = Math.floor(h * n / herds); k < Math.floor((h + 1) * n / herds); k++) {
          const greeter = first && k === 0; let x = greeter ? greet.alien[0] : hx, z = greeter ? greet.alien[1] : hz;
          if (!greeter) for (let t = 0; t < 14; t++) { const a = R() * Math.PI * 2, d = herd.spread * Math.sqrt(R()) * (1 + t * 0.12), qx = hx + Math.cos(a) * d, qz = hz + Math.sin(a) * d; x = qx; z = qz; if (free(qx, qz, 1) && !herd.members.some((m) => Math.hypot(m.obj.position.x - qx, m.obj.position.z - qz) < 1.7 * (m.radius + sp.radius))) break; }
          const young = !greeter && R() < 0.2, c = addBody(sp, 'alien', x, z, greeter ? 1 : young ? 0.45 + 0.15 * R() : 0.86 + 0.26 * R(), { herd, bold: greeter || (young ? R() < 0.4 : R() < 0.12), grazer: sp.genome.plan !== 'crawler' || R() < 0.5 });
          herd.members.push(c); if (greeter) c.greeter = true;
        }
      }
    }
    if (air) { const sp = addSpecies('glider', 7); for (let i = 0; i < air; i++) { const a = R() * 6.28, r = 26 + R() * 40; addBody(sp, 'alien', Math.cos(a) * 60, Math.sin(a) * 60, 0.75 + 0.5 * R(), { circle: { x: Math.cos(a) * 45, z: Math.sin(a) * 45, r, dir: i % 2 ? 1 : -1 }, alt: 13 + R() * 22 }); } }
  }
  // ---- the Lanternfolk
  const nameOf = (k) => wiseName(rng(kin.seed * 19 + k * 101 + 7)), quarters = hf && !gas && nWise ? createCells(hf, 18) : null, dead = new Set();
  // who lives within reach of (x, z), nearest first, and is not here yet
  function homes(x, z, reach, from = 0) {
    if (!quarters) return [];
    const out = [], here = new Set(list.map((c) => c.who)), names = new Set(list.map((c) => c.name));
    for (const q of quarters.near(x, z, reach)) {
      if (q.d < from || quarters.dice(q, 91) > 0.5 || here.has(q.id) || dead.has(q.id)) continue;
      const name = nameOf(1 + Math.floor(quarters.dice(q, 90) * 1e6)); if (names.has(name)) continue; names.add(name);      // (no two of a name side by side)
      for (let k = 0; k < 6; k++) { const at = quarters.spot(q, 0.1 + 0.8 * quarters.dice(q, 92 + 2 * k), 0.1 + 0.8 * quarters.dice(q, 93 + 2 * k)); if (at && free(at[0], at[1], 0.6)) { out.push({ id: q.id, name, x: at[0], z: at[1] }); break; } }
    }
    return out;
  }
  if (nWise) {
    const lantern = lanternParts(); own.push(lantern); const robes = [0, 1, 2].slice(0, low ? 1 : 3).map((i) => genome(kin, i, 'person')), base = addSpecies('person', 0);
    // one body for all, robes dyed differently
    const mats = robes.map((q) => { const m = skinMaterial(base, { atmoU, cloudU, low }); m.color.setRGB(...q.colours.cloth.map((v, j) => v / base.genome.colours.cloth[j])); own.push(m); return m; });
    for (let i = 0; i < nWise; i++) {
      // one of them comes to every ship, the others live where they live: the same names at the same places on every visit
      const lives = i ? homes(0, 0, 60)[0] : null, who = lives ?? { id: `guest-${i}`, name: nameOf(i) };
      let x, z; if (i === 0) [x, z] = greet.wise; else if (lives) ({ x, z } = lives); else for (let k = 0; k < 12; k++) { const a = R() * Math.PI * 2, d = 7 + R() * 30; x = Math.cos(a) * d; z = Math.sin(a) * d; if (free(x, z, 0.5)) break; }
      const c = addBody(base, 'wise', x, z, 0.93 + 0.13 * R(), { name: who.name, who: who.id, talk: Math.floor(R() * 9), speak: 0, radius: 0.45 }); c.cloth.material = mats[i % mats.length]; c.lantern = lantern.make(); c.obj.add(c.lantern); c.swing = 0;
    }
  }

  // ---- everywhere else: herds have their grounds all over the planet, in some of the squares of 260 m. The animals there
  // are at most these many; whoever is left far behind is, seen from in front, another one.
  const grounds = hf && !gas ? createCells(hf, 260) : null; let since = 0;
  function settle(c, x, z) {
    if (c.body) { c.body.dead = false; c.body.settled = false; c.body.fallT = 0; c.body.speed = 0; c.body.put(x, z, Math.random() * 6.28); }
    c.obj.position.set(x, c.body ? c.body.y : c.obj.position.y, z); c.obj.visible = c.sp.ready; c.home.set(x, z); c.alive = true; c.goal = null; c.flee = 0; c.alert = c.calm = c.still = 0; c.from = null; c.greeter = false; c.hello = 0; c.vy = 0;
  }
  function roam(player) {
    const d = (x, z) => Math.hypot(x - player.x, z - player.z), herds = new Set(list.map((c) => c.herd).filter(Boolean));
    const lost = [...herds].filter((h) => h.members.every((c) => d(c.obj.position.x, c.obj.position.z) > 330));
    if (lost.length) {
      const taken = [...herds].filter((h) => !lost.includes(h));
      for (const q of grounds.near(player.x, player.z, 320)) {
        if (!lost.length) break; if (q.d < 150 || grounds.dice(q, 81) > 0.34) continue;
        const at = grounds.spot(q, 0.2 + 0.6 * grounds.dice(q, 82), 0.2 + 0.6 * grounds.dice(q, 83)); if (!at || !free(at[0], at[1], 2) || d(at[0], at[1]) < 140 || taken.some((h) => Math.hypot(h.home.x - at[0], h.home.y - at[1]) < 130)) continue;
        const h = lost.shift(); h.x = at[0]; h.z = at[1]; h.home.set(...at); h.wait = 20 + 40 * Math.random(); taken.push(h);
        for (const c of h.members) { let x = at[0], z = at[1]; for (let k = 0; k < 12; k++) { const a = Math.random() * 6.28, e = h.spread * Math.sqrt(Math.random()) * (1 + 0.1 * k), X = at[0] + Math.cos(a) * e, Z = at[1] + Math.sin(a) * e; if (free(X, Z, 1)) { x = X; z = Z; break; } } settle(c, x, z); }
      }
    }
    for (const c of list) {
      if (c.circle && Math.hypot(c.circle.x - player.x, c.circle.z - player.z) > 420) {
        const a = Math.random() * 6.28, x = player.x + Math.cos(a) * 260, z = player.z + Math.sin(a) * 260; c.circle.x = x; c.circle.z = z; settle(c, x + c.circle.r, z); c.y = undefined;
      } else if (c.kind === 'wise' && d(c.obj.position.x, c.obj.position.z) > 170) {
        const next = homes(player.x, player.z, 125, 55)[0]; if (!next) continue;      // whoever lives here
        if (!c.alive) dead.add(c.who); settle(c, next.x, next.z); c.who = next.id; c.name = next.name; c.tired = 0;
      }
    }
  }
  // over into another frame. m: the matrix (carry in travel.js), turn: by how much the heading changes
  function carry(m, turn) {
    const v = new THREE.Vector3(), move = (o) => { const { x, y, z } = o; o.x = m[0][0] * x + m[0][1] * y + m[0][2] * z + m[0][3]; o.y = m[1][0] * x + m[1][1] * y + m[1][2] * z + m[1][3]; o.z = m[2][0] * x + m[2][1] * y + m[2][2] * z + m[2][3]; };
    const flat = (o, z = 'z') => { if (!o) return; v.set(o.x, 0, o[z]); v.y = gas ? 0 : hf.frame.sag(v.x, v.z); const x = m[0][0] * v.x + m[0][2] * v.z + m[0][3]; o[z] = m[2][0] * v.x + m[2][2] * v.z + m[2][3]; o.x = x; };
    for (const h of new Set(list.map((c) => c.herd))) if (h) { flat(h); flat(h.home, 'y'); }
    for (const c of list) {
      const p = c.obj.position, y = p.y; move(p); if (c.floater) { move(c.home); continue; } flat(c.home, 'y'); flat(c.goal); flat(c.circle); if (c.from) move(c.from); if (c.y !== undefined) c.y += p.y - y;
      const b = c.body; b.x = p.x; b.y = p.y; b.z = p.z; b.yaw += turn; for (const l of b.legs) { move(l.foot); move(l.from); move(l.to); } c.obj.rotation.y = b.yaw;
    }
    const l = { x: last.x, y: 0, z: last.z }; move(l); last.x = l.x; last.z = l.z;
  }

  // ---- behaviour
  const look = new THREE.Vector3(), tmp = new THREE.Vector3(), want = {};
  const last = { x: 0, z: 0, v: 0, known: false };
  // the heading closest to a that leads somewhere
  function steer(c, a, dist) {
    const p = c.obj.position, r = Math.min(1.1, c.radius * 0.6);
    for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6]) { const b = a + o * (c.hand ?? 1); if (free(p.x + Math.sin(b) * dist, p.z + Math.cos(b) * dist, r) && free(p.x + Math.sin(b) * dist * 0.45, p.z + Math.cos(b) * dist * 0.45, r) && !steep(p.x, p.z, b, dist)) { if (o) c.hand = Math.sign(o) * (c.hand ?? 1); return b; } }
    return null;
  }
  // someone in the way: slow down and turn aside
  function crowd(c, a) {
    let push = 0, slow = 1; const p = c.obj.position, fx = Math.sin(a), fz = Math.cos(a);
    for (const o of c.herd?.members ?? list) {
      if (o === c || !o.alive || o.floater) continue; const dx = o.obj.position.x - p.x, dz = o.obj.position.z - p.z, d = Math.hypot(dx, dz), reach = 1.25 * (c.radius + o.radius);
      if (d > reach * 1.7 || d < 1e-3) continue; const ahead = (dx * fx + dz * fz) / d; if (ahead > 0.1) { push -= Math.sign(dx * fz - dz * fx) * (1 - d / (reach * 1.7)) * 1.3; if (d < reach) slow = Math.min(slow, 0.25); }
    }
    return [a + Math.max(-1.2, Math.min(1.2, push)), slow];
  }

  function animal(c, dt, player) {
    const p = c.obj.position, b = c.body, dx = player.x - p.x, dz = player.z - p.z, dp = Math.hypot(dx, dz), L = b.L, vw = walkSpeed(g, L), vr = runSpeed(g, L);
    Object.assign(want, { speed: 0, yaw: b.yaw, head: 'level', look: null, chew: false, hurry: false }); look.set(player.x, player.y + 1.6, player.z);
    if (c.flee > 0) {
      c.flee -= dt; const from = c.from ?? player, h = c.herd; let ax = p.x - from.x, az = p.z - from.z; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
      if (h) { let mx = 0, mz = 0; for (const m of h.members) { mx += Math.sin(m.body.yaw); mz += Math.cos(m.body.yaw); } ax += 0.5 * mx / h.members.length; az += 0.5 * mz / h.members.length; }
      const a = steer(c, Math.atan2(ax, az), Math.max(4, vr * 0.7)); const [y, s] = crowd(c, a ?? b.yaw + 2); want.yaw = y; want.speed = vr * (0.82 + 0.18 * c.size) * Math.max(0.55, s) * (Math.abs(wrap(y - b.yaw)) > 1.2 ? 0.45 : 1); want.hurry = true; want.head = 'run';
      if (c.flee <= 0) { c.from = null; c.alert = 6; if (h) { h.x = p.x; h.z = p.z; } c.goal = null; } return;
    }
    const wary = 9 + 9 * Math.min(1.4, L), close = 3.2 + 2.2 * Math.min(1.5, L) + c.radius, rushed = last.v > 3.2 && dp < wary;
    if (dp < wary || c.greeter && dp < 26) {
      // getting used to a visitor who keeps still or walks slowly takes about ten seconds
      c.calm = Math.max(0, Math.min(1, c.calm + (rushed ? -0.6 : c.bold ? 0.3 : 0.09) * dt)); const reach = c.radius + 0.35 * c.sp.rig.length * c.size;
      if (rushed && dp < close * 1.5 && !c.bold) { startle(player, 14, 2.5 + 2 * Math.random()); return; }
      if (c.bold && !rushed) {
        want.look = look; want.head = dp < 2.4 + reach ? 'sniff' : 'level'; want.yaw = Math.atan2(dx, dz);
        const gap = 1.7 + reach; if (dp > gap + 0.5 || (c.step && dp > gap)) { c.step = true; const a = steer(c, want.yaw, 1.2 + c.radius); if (a !== null) { [want.yaw] = crowd(c, a); want.speed = vw * Math.min(0.8, 0.25 + 0.2 * (dp - gap)); } } else c.step = false;
        if (Math.abs(wrap(want.yaw - b.yaw)) > 0.9) want.speed *= 0.35; else if (!c.step && Math.abs(wrap(want.yaw - b.yaw)) < 0.45) want.yaw = b.yaw; return;
      }
      if (dp < close * (1 - 0.3 * c.calm)) { const a = steer(c, Math.atan2(-dx, -dz) + 0.5 * (c.hand ?? 1), 3); if (a !== null) { want.yaw = a; want.speed = vw * 1.25; } want.head = 'up'; want.look = look; return; }
      if (c.calm < 0.75) { want.head = 'up'; want.look = look; c.alert = 1; return; }
    } else c.calm = Math.max(0, c.calm - dt * 0.03);
    if (c.alert > 0) { c.alert -= dt; want.head = 'up'; if (dp < 60) want.look = look; return; }
    // the day's work: a few bites here, a few steps, a look around
    const h = c.herd; c.wait -= dt;
    if (c.goal) {
      const gx = c.goal.x - p.x, gz = c.goal.z - p.z, d = Math.hypot(gx, gz), a = d < 0.6 + 0.4 * c.radius ? null : steer(c, Math.atan2(gx, gz), Math.min(d, 1.5 + c.radius));
      if (a === null || c.wait < -40) { c.goal = null; c.wait = 5 + 14 * Math.random(); c.mood = Math.random(); }
      else { const [y, s] = crowd(c, a); want.yaw = y; want.speed = vw * s * (d > h.spread * 1.6 ? 1.25 : 0.8) * (Math.abs(wrap(y - b.yaw)) > 1 ? 0.4 : 1); }
      return;
    }
    if (c.wait <= 0) { const a = Math.random() * 6.28, far = Math.hypot(h.x - p.x, h.z - p.z) > h.spread; const d = far ? h.spread * Math.sqrt(Math.random()) : 1.5 + 3 * Math.random(); c.goal = far ? { x: h.x + Math.cos(a) * d, z: h.z + Math.sin(a) * d } : { x: p.x + Math.cos(b.yaw + a * 0.3) * d, z: p.z + Math.sin(b.yaw + a * 0.3) * d }; c.wait = 0; }
    const mood = c.mood ??= Math.random(); if (mood < 0.68 && c.grazer) { want.head = 'graze'; want.chew = true; } else if (mood < 0.85) { want.head = 'level'; want.chew = true; } else want.head = 'up';
  }

  function sage(c, dt, player) {
    const p = c.obj.position, b = c.body, dx = player.x - p.x, dz = player.z - p.z, dp = Math.hypot(dx, dz); c.speak = Math.max(0, (c.speak ?? 0) - dt);
    Object.assign(want, { speed: 0, yaw: b.yaw, head: 'level', look: null, chew: false, hurry: false, greet: 0, speak: false }); look.set(player.x, player.y + 1.6, player.z);
    const m = mind(), stance = m?.stance ?? 'calm', slow = last.v < 1.7; c.tired = Math.max(0, (c.tired ?? 0) - dt);
    // the rover, or a visitor they are afraid of: off, looking back. Whoever keeps still or comes slowly may come closer after a while
    c.calm = Math.max(0, Math.min(1, c.calm + (dp < 16 && slow ? 0.08 : last.v > 3.2 ? -0.3 : 0) * dt));
    const keep = c.speak > 0 ? 0 : m?.rover && last.v > 4 ? 24 : stance === 'apart' ? 12 - 9.5 * c.calm : 0;
    if (dp < keep) {
      const a = steer(c, Math.atan2(-dx, -dz), 2.5); want.look = look; c.goal = null;
      if (a !== null) { const [y, s] = crowd(c, a); want.yaw = y; want.speed = walkSpeed(g, b.L) * s * (keep > 12 ? 1.7 : 1.15) * (Math.abs(wrap(y - b.yaw)) > 1 ? 0.4 : 1); } return;
    }
    if (stance === 'apart' && dp < 18 && c.speak <= 0) { want.look = look; if (Math.abs(wrap(Math.atan2(dx, dz) - b.yaw)) > 0.35) want.yaw = Math.atan2(dx, dz); return; }
    if (stance === 'away' && dp < 13 && c.speak <= 0) { want.yaw = Math.atan2(-dx, -dz); return; }
    // someone they are glad to see: over to them, and after a while back to the day's work
    if (stance === 'come' && dp < 28 && !c.tired && !m.driving && (c.talk % 2 || c.who === 'guest-0')) {      // (not all of them at once)
      if (dp < 4 && (c.stay = (c.stay ?? 0) + dt) > 25) { c.stay = 0; c.tired = 60; }
      if (dp > (c.coming ? 2.6 : 4)) { const a = steer(c, Math.atan2(dx, dz), Math.min(dp, 1.4)); if (a !== null) { const [y, s] = crowd(c, a); c.coming = true; c.goal = null; want.look = look; want.greet = dp < 9 ? 1 : 0; want.yaw = y; want.speed = walkSpeed(g, b.L) * s * (Math.abs(wrap(y - b.yaw)) > 0.8 ? 0.3 : 1); return; } }
      c.coming = false;
    }
    if (dp < 13) { want.look = look; const a = Math.atan2(dx, dz); if (dp < 8 && Math.abs(wrap(a - b.yaw)) > 0.35) want.yaw = a; want.greet = c.speak > 0 || (c.hello && dp < 5.5 && b.t % 17 < 6) ? 1 : 0; want.speak = c.speak > 0; if (dp < 8) return; }
    c.wait -= dt;
    if (!c.goal) { if (c.wait <= 0) { const a = Math.random() * 6.28, d = 3 + Math.random() * 9; c.goal = { x: c.home.x + Math.cos(a) * d, z: c.home.y + Math.sin(a) * d }; c.wait = 0; } return; }
    const gx = c.goal.x - p.x, gz = c.goal.z - p.z, d = Math.hypot(gx, gz), a = d < 0.6 ? null : steer(c, Math.atan2(gx, gz), Math.min(d, 1.4)); if (a === null || c.wait < -40) { c.goal = null; c.wait = 6 + Math.random() * 16; return; }
    const [y, s] = crowd(c, a); want.yaw = y; want.speed = 0.62 * walkSpeed(g, b.L) * s * (Math.abs(wrap(y - b.yaw)) > 0.8 ? 0.3 : 1);
  }

  function flyer(c, dt, player) {
    const b = c.body, o = c.circle, p = c.obj.position, a = Math.atan2(p.x - o.x, p.z - o.z), r = Math.hypot(p.x - o.x, p.z - o.z), v = 6.5 * Math.sqrt(c.sp.genome.h * c.size * Math.min(2, g / 9.81));
    if (c.flee > 0) { c.flee -= dt; c.lift = Math.min(14, (c.lift ?? 0) + 4 * dt); } else c.lift = Math.max(0, (c.lift ?? 0) - 0.5 * dt);
    Object.assign(want, { speed: v * (c.flee > 0 ? 1.5 : 1), yaw: a + o.dir * (Math.PI / 2 + Math.max(-0.8, Math.min(0.8, (r - o.r) * 0.06))), head: 'level', look: null, chew: false, hurry: true });
    const alt = c.alt + c.lift + 2 * Math.sin(b.t * 0.13); c.y = c.y ?? (gas ? 0 : Math.max(H(p.x, p.z), H(o.x, o.z))) + alt; const floor = gas ? 0 : H(p.x, p.z), climb = Math.max(-1, Math.min(1, (floor + alt - c.y) * 0.25));
    c.y += climb * 1.6 * dt; want.climb = climb; want.flap = c.flee > 0 ? 1 : Math.max(climb * 1.2, Math.sin(b.t * 0.37 + c.home.x) > 0.55 ? 0.7 : 0.05);
  }

  function update(dt, t, player, _g, day = 1) {
    if (last.known && dt > 0) last.v += (Math.min(30, Math.hypot(player.x - last.x, player.z - last.z) / dt) - last.v) * Math.min(1, dt * 4); last.x = player.x; last.z = player.z; last.known = true;
    if (grounds && (since += dt) > 1) { since = 0; roam(player); }
    floaters?.update(t); for (const s of species) s.mat.userData.u.uDayC.value = day;
    for (const herd of new Set(list.map((c) => c.herd))) {        // the herd as a whole moves on now and then
      if (!herd || (herd.wait -= dt) > 0) continue; herd.wait = 35 + 60 * Math.random();
      for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28, d = 10 + 22 * Math.random(), x = herd.x + Math.cos(a) * d, z = herd.z + Math.sin(a) * d; if (Math.hypot(x - herd.home.x, z - herd.home.y) < 70 && free(x, z, 2)) { herd.x = x; herd.z = z; for (const m of herd.members) m.wait = Math.min(m.wait, 8 * Math.random()); break; } }
    }
    for (const c of list) {
      const p = c.obj.position;
      if (c.floater) {
        if (!c.alive) { if (c.obj.visible) { c.obj.scale.x *= 1 - 0.35 * dt; c.obj.scale.z = c.obj.scale.x; c.vy = (c.vy ?? 0) - 0.12 * g * dt; p.y += c.vy * dt; if (p.y < -70) c.obj.visible = false; } continue; }
        const f = t * 0.05 + c.phase; p.x = c.home.x + Math.sin(f) * 7; p.z = c.home.z + Math.cos(f * 0.8) * 7; p.y = c.home.y + Math.sin(f * 2.1) * 2.2; c.obj.rotation.set(0.12 * Math.sin(f * 3), f * 0.6, 0.12 * Math.cos(f * 2.3)); continue;
      }
      if (!c.alive && c.body.settled) continue;
      const d = Math.hypot(player.x - p.x, player.z - p.z); c.skip += dt; if (d > 110 && c.flee <= 0 && c.skip < 0.05) continue; const step = Math.min(0.12, c.skip); c.skip = 0;
      const b = c.body; b.x = p.x; b.z = p.z;                       // whoever pushed it (a vehicle, say) has moved it
      if (!c.alive) b.dead = true; else if (c.kind === 'wise') sage(c, step, player); else if (c.circle) flyer(c, step, player); else animal(c, step, player);
      b.update(step, want); if (c.circle) { if (!c.alive) { c.vy = (c.vy ?? 0) - g * step * 0.5; c.y += c.vy * step; b.fallT = Math.min(1, b.fallT + step * 0.5); if (!gas && c.y < b.y + 0.3) { c.y = b.y + 0.3; b.settled = true; } if (c.y < -90) c.obj.visible = false, b.settled = true; } p.set(b.x, c.y, b.z); } else p.set(b.x, b.y, b.z);
      if (!c.alive && !c.circle && b.fallT >= 1) { if ((c.still = (c.still ?? 0) + step) > 2.5) b.settled = true; }
      c.obj.rotation.y = b.yaw; c.pose.fresh = true;
      const near = d < (c.near ? 34 : 30) * Math.max(0.8, c.size) && !!c.sp.geos.near; if (near !== c.near) { c.near = near; c.mesh.geometry = near ? c.sp.geos.near : c.sp.geos.far; if (c.cloth) c.cloth.geometry = near ? c.sp.cloth.near : c.sp.cloth.far; }
      if (c.lantern) { const arm = c.sp.rig.arms.find((x) => x.side > 0); b.point(arm.hand, c.sp.rig.palm, c.lantern.position); c.swing += (-b.speed * 0.12 - c.swing) * Math.min(1, step * 2); c.lantern.rotation.set(c.swing + 0.05 * Math.sin(b.t * 2.4), 0, 0.04 * Math.sin(b.t * 1.7)); }
    }
  }

  // a loud or fast thing at pos: everyone within r (m) runs from it for about that many seconds, and their herd with them
  function startle(pos, r = 20, seconds = 6) {
    const from = { x: pos.x, y: pos.y, z: pos.z }, herds = new Set();
    for (const c of list) if (c.alive && c.kind === 'alien' && Math.hypot(c.obj.position.x - pos.x, c.obj.position.z - pos.z) < r) { c.flee = Math.max(c.flee, seconds * (0.8 + 0.4 * Math.random())); c.from = from; c.calm = 0; if (c.herd) herds.add(c.herd); }
    for (const h of herds) for (const m of h.members) if (m.alive && m.flee <= 0 && Math.hypot(m.obj.position.x - pos.x, m.obj.position.z - pos.z) < r * 2.5) { m.flee = seconds * (0.6 + 0.4 * Math.random()); m.from = from; }
  }

  // the parts of a body that can be hit or bumped into, as balls in world space: fn(x, y, z, r)
  function balls(c, fn) {
    const p = c.obj.position; if (c.floater) { fn(p.x, p.y, p.z, c.size); return; }
    const { rig } = c.sp, b = c.body, s = Math.sin(b.yaw), k = Math.cos(b.yaw), at = (q, r, off = 0) => { const z = q.z, y = q.y + off; fn(p.x + (q.x * k + z * s) * c.size, p.y + y * c.size, p.z + (z * k - q.x * s) * c.size, r * c.size); };
    if (c.kind === 'wise') { for (const y of [0.35, 0.8, 1.25, 1.65]) at({ x: 0, z: 0, y }, 0.27); at(b.P[rig.head], 0.17, 0.1); return; }
    const w = c.circle ? 0.3 * c.sp.genome.h : rig.width * 1.15; rig.spine.forEach((q) => at(b.P[q], w)); at(tmp.copy(b.P[rig.spine[0]]).lerp(b.P[rig.spine[2]], 0.75), w);
    at(b.P[rig.head], 0.45 * rig.headLen, 0); rig.neck.forEach((q) => at(b.P[q], 0.3 * rig.headLen)); if (c.circle) for (const wing of rig.wings) for (const q of wing.chain) at(b.P[q], 0.3 * c.sp.genome.h);
  }
  function raycast(ray, maxT) {
    let best = null, bestT = maxT; const cen = new THREE.Vector3();
    for (const c of list) if (c.alive) balls(c, (x, y, z, r) => { const t = raySphere(ray, cen.set(x, y, z), r); if (t !== null && t < bestT) { bestT = t; best = c; } });
    return best ? { c: best, t: bestT } : null;
  }
  // nobody walks through an animal: moves the point p (feet of the walker) out of the bodies
  function collide(p, r = 0.3) {
    for (const c of list) {
      if (!c.alive || c.floater || c.circle || Math.hypot(c.obj.position.x - p.x, c.obj.position.z - p.z) > c.radius + c.sp.rig.length * c.size) continue;
      balls(c, (x, y, z, q) => { if (y - q > p.y + 1.8 || y + q < p.y + 0.15) return; const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = q + r; if (d < m) { p.x = x + dx / (d || 1) * m; p.z = z + dz / (d || 1) * m; } });
    }
  }
  function kill(c) { c.alive = false; if (c.kind === 'wise') c.obj.visible = false; else if (c.body) c.body.dead = true; }

  return { group, list, update, carry, setObstacles, raycast, collide, startle, kill, get ready() { return species.every((s) => s.ready); }, dispose() { gone = true; own.forEach((x) => x.dispose()); } };
}

export function raySphere(ray, c, r) {
  const ox = ray.origin.x - c.x, oy = ray.origin.y - c.y, oz = ray.origin.z - c.z;
  const b = ox * ray.direction.x + oy * ray.direction.y + oz * ray.direction.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : (cc < 0 ? 0 : null);
}
