// Life on the surface: who lives here, where, and what they do all day. Herds graze and move on together, look up when
// someone comes near, keep their distance or – the curious ones – come to have a sniff, and bolt when a shot lands close.
// The bodies come from creature-plans.js, the way they move from creature-motion.js, the hide from creature-skin.js.
// Some hunt, and a visitor on foot is on the menu: they creep up while nobody looks, wait in ambush or come out of the grass.
// Each city world has a people of its own (peoples.js); the young of one kind can be picked up, which their mothers mind.
import * as THREE from 'three';
import { rng } from './noise.js';
import { createCells } from './travel.js';
import { genome, ecology, createSpecies, sculpt } from './creature-plans.js';
import { peopleOf, nameIn } from './peoples.js';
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

// What a field guide would say. Every species is invented, and the note says so.
export function fieldNote(c, g) {
  const sp = c.sp, G = sp.genome, kg = sp.massKg * c.size ** 3, L = sp.rig ? sp.rig.hipH * c.size : 0;
  const n = (v) => (v < 10 ? v.toFixed(1) : String(Math.round(v < 100 ? v : v / 10) * (v < 100 ? 1 : 10)));
  if (!G) return `${sp.name} (invented species): a drifter ${n(2 * c.size)} m across, all bell and tentacles, carried by the warmer gas inside it.`;
  const legs = COUNT[2 * G.pairs], what = { walker: `${legs}-legged grazer`, strider: 'two-legged runner', crawler: `${legs}-legged armoured crawler`, glider: 'glider', stilt: `${legs}-legged giant that browses where nobody else can reach`, titan: `${legs}-legged colossus, peaceful until crowded`,
    hopper: 'small hopper that lives in flocks', stalker: `${legs}-legged hunter that creeps up while you look elsewhere`, spider: 'eight-legged hunter that waits', serpent: 'giant serpent' }[G.plan];
  const size = G.plan === 'glider' ? `${n(5 * G.h * c.size)} m across the wings` : G.plan === 'crawler' || G.plan === 'serpent' ? `${n(sp.rig.length * c.size)} m long` : `${n(sp.height * c.size)} m tall`;
  return `${c.young ? 'Young ' : ''}${sp.name} (invented species): ${what}, ${size}, about ${n(kg)} kg, ${COUNT[G.eyes]} eyes.${L ? ` In this gravity it walks at ${n(walkSpeed(g, L) * 3.6)} km/h and runs at ${n(runSpeed(g, L) * 3.6)}.` : ''}`;
}
const HUNTER_LAST = ['I only wanted to ask for directions.', 'In my defence, you looked delicious.', 'Tell my prey I said hi.', 'I had one job.', 'So THIS is the food chain.', 'Worth a try.'];
const HUNTER_HELLO = ['It smiles. That is a lot of smile.', 'It has already read the field notes about you. They are short: “crunchy”.', 'It licks its {teeth}. Perhaps now is a good time to walk backwards.', 'You are closer than anyone who wrote this note.'];
const TITAN_HELLO = ['It weighs you with its gaze. The result is not flattering.', 'It has not noticed you. That is the best case.'];
// what one reads after having been caught
export const CAUGHT = {
  stalker: ['You looked away. It noticed. You wake up at your ship, slightly chewed, with a review: “Too much packaging.”', 'It carried you around for a while and then lost interest, like a cat. You wake up at your ship.', 'You were delicious for about four seconds. Then it reached the oxygen tank.'],
  spider: ['You wake up at your ship, neatly wrapped. The silk is of excellent quality. You keep it.', 'It put you in the larder for later, next to a rock and another rover. You wriggled out. It pretended not to see.'],
  serpent: ['It swallowed you whole and changed its mind. You wake up at your ship. You need a shower. Everyone within ten metres agrees.', 'There was light at the end of the tunnel. It was the other end. You wake up at your ship.'],
  titan: ['You were not eaten. You were stepped aside. Aside turned out to be 200 metres away, next to your ship.', 'It did not mean it personally. It did not notice. You wake up at your ship, much flatter.'],
  mother: ['You wake up at your ship with a footprint on your chest and a new respect for family values.', 'Nobody has ever been told off that loudly in a language without consonants. You wake up at your ship.'],
};
export const lastWords = (c, pick) => pick(c.sp.genome?.hunts ? HUNTER_LAST : c.sp.genome ? ALIEN_LAST : FLOATER_LAST);
const eyesOf = (n) => (n === 1 ? 'its one eye' : n === 2 ? 'both eyes' : `all ${COUNT[n]} eyes`);
export const greeting = (c, pick) => pick(c.sp.genome?.hunts ? HUNTER_HELLO : c.sp.genome?.defends ? TITAN_HELLO : c.sp.genome ? ALIEN_HELLO : FLOATER_HELLO).replace('{eyes}', eyesOf(c.sp.genome?.eyes)).replace('{teeth}', c.sp.genome?.plan === 'spider' ? 'fangs' : 'teeth');

// Bones are worked out in creature-motion.js; three.js only has to hand the finished matrices to the graphics card.
export const NOBONE = new THREE.Bone();
export class Pose extends THREE.Skeleton {
  constructor(matrices) { const n = matrices.length / 16; super(Array(n).fill(NOBONE), Array.from({ length: n }, () => new THREE.Matrix4())); this.src = matrices; this.fresh = true; }
  update() { if (!this.fresh) return; this.boneMatrices.set(this.src); if (this.boneTexture) this.boneTexture.needsUpdate = true; this.fresh = false; }
}
export function skinned(geo, mat, pose, r) {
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

// Bodies are sculpted in a worker, one after the other; without one (or if it fails) right here. The finest skins have a
// worker of their own, so that nobody waits for them to become visible; what is no longer wanted is not begun.
const lane = () => ({ worker: null, queue: [], now: null }), lanes = { body: lane(), close: lane() };
function nextJob(L) {
  while (!L.now && L.queue.length) { const j = L.queue.shift(); if (j.wanted()) { L.now = j; L.worker.postMessage({ genome: j.genome, options: j.options }); } }
}
export function sculptLater(genome, options, wanted, done) {
  const here = () => { if (!options.close && wanted()) done(sculpt(genome, options)); };      // (the finest skin is not worth a pause)
  const L = lanes[options.close ? 'close' : 'body'];
  if (typeof Worker === 'undefined' || L.worker === false) { here(); return; }
  if (!L.worker) {
    try { L.worker = new Worker(new URL('./creature-worker.js', import.meta.url), { type: 'module' }); } catch { L.worker = false; here(); return; }
    L.worker.onmessage = ({ data }) => { const j = L.now; L.now = null; nextJob(L); if (j?.wanted()) j.done(data); };
    L.worker.onerror = () => { L.worker = false; const left = [L.now, ...L.queue]; L.now = null; L.queue = []; left.forEach((j) => j?.here()); };
  }
  L.queue.push({ genome, options, wanted, done, here }); nextJob(L);
}

// obstacles: [{ x, z, r }] that nobody walks through (rocks, trees, towers, the ship)
// hf: a view of the ground (terrain.js): with it, there are others of them wherever one goes
// visitor(): { safe, fx, fz }: whether anyone may go for the visitor just now, and where they look; without it nobody does
// tell(what, c): 'stalk', 'charge', 'miss', 'warn' (one of a people) and 'caught'
// mind(): what the people here think of the visitor, { stance, rover } (minds.js): come, apart, away or calm, and whether to keep clear of the rover
export function createCreatures({ spec, H, low, platformR, greet, ok = () => true, atmoU, cloudU, obstacles = [], hf = null, mind = () => null, visitor = () => ({ safe: true }), tell = () => {} }) {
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

  function addSpecies(plan, i, made = null) {
    const G = made ?? genome(kin, i, plan), opt = { low, seed: kin.seed * 11 + i }, s = createSpecies(G, opt), q = rng(kin.seed * 17 + i), pickOf = (a) => a[Math.floor(q() * a.length)];
    s.mat = skinMaterial(s, { atmoU, cloudU, low }); s.name = pickOf(GENUS) + pickOf(ENDING) + ' ' + pickOf(EPITHET); s.color = new THREE.Color(...s.genome.colours.side); s.accent = new THREE.Color(...s.genome.colours.back);
    species.push(s); own.push(s, s.mat);
    const wanted = () => !gone;
    sculptLater(G, opt, wanted, (d) => { s.fill(d); for (const c of list) if (c.sp === s && c.alive) c.obj.visible = true; if (!low) sculptLater(G, { ...opt, close: true }, wanted, (e) => s.refine(e)); }); return s;
  }
  // which of the three skins somebody wears: far, near or close
  function dress(c, level) { if (c.level === level) return; c.level = level; c.mesh.geometry = c.sp.geos[level]; if (c.cloth) c.cloth.geometry = c.sp.cloth[level]; }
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
  } else if (nAliens && spec.kind === 'city') {
    // what lives on crumbs between the towers
    const sp = addSpecies('hopper', 3), herd = { x: greet.alien[0] + 6, z: greet.alien[1] + 6, home: new THREE.Vector2(greet.alien[0] + 6, greet.alien[1] + 6), wait: 20, members: [], spread: 7 };
    for (let i = 0; i < Math.min(9, nAliens); i++) { let x = herd.x, z = herd.z; for (let t = 0; t < 14; t++) { const a = R() * 6.28, d = 2 + R() * (6 + t); x = herd.x + Math.cos(a) * d; z = herd.z + Math.sin(a) * d; if (free(x, z, 0.4)) break; } herd.members.push(addBody(sp, 'alien', x, z, 0.8 + 0.4 * R(), { herd, bold: R() < 0.5, grazer: true })); }
  } else if (nAliens) {
    const eco = ecology(kin, nAliens);
    const air = spec.pressureBar > 0.3 && nAliens >= 8 ? Math.min(4, Math.round(nAliens / 7)) : 0, nG = nAliens - air, kinds = nG < 5 ? 1 : nG < 14 ? 2 : 3;
    for (let i = 0; i < kinds; i++) addSpecies(eco.herds[i], i);
    for (let i = 0, left = nG; i < kinds; i++) {
      const sp = species[i], most = i === kinds - 1 ? left : Math.max(1, Math.round(nG * [0.4, 0.35][i])), n = Math.min(most, { titan: 4, stilt: 5 }[eco.herds[i]] ?? 99); left -= most; const herds = n > 9 ? 2 : 1;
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
    // the young of one kind, smaller than a cat, with a head they have yet to grow into: they stay with the first herd of their kind
    const k = ['strider', 'walker', 'stilt', 'titan', 'crawler'].map((q) => species.findIndex((x) => x.genome.plan === q)).find((q) => q >= 0);
    if (k !== undefined) {
      const herd = list.find((c) => c.sp === species[k])?.herd, sp = addSpecies(null, 40, younger(species[k].genome)); sp.name = species[k].name;
      if (herd) for (let i = 0; i < 3; i++) { let x = herd.x, z = herd.z; for (let t = 0; t < 14; t++) { const a = R() * 6.28, d = 1.5 + species[k].radius + R() * (2 + t * 0.5); x = herd.x + Math.cos(a) * d; z = herd.z + Math.sin(a) * d; if (free(x, z, 0.4)) break; } herd.members.push(addBody(sp, 'alien', x, z, 0.88 + 0.24 * R(), { herd, young: true, bold: R() < 0.6, grazer: true })); }
    }
    // who hunts here: they have a wide range and start out far away
    if (eco.hunter) {
      const sp = addSpecies(eco.hunter, 5);
      for (let i = 0, n = eco.hunter === 'serpent' || nAliens < 9 ? 1 : 2; i < n; i++) for (let t = 0; t < 60; t++) { const a = R() * 6.28, d = (t < 40 ? 62 : 38) + R() * 50, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!free(x, z, 1.5)) continue; addBody(sp, 'alien', x, z, 0.9 + 0.2 * R(), { hunter: true, rest: 0, stalked: 0 }); break; }
    }
    if (air) { const sp = addSpecies('glider', 7); for (let i = 0; i < air; i++) { const a = R() * 6.28, r = 26 + R() * 40; addBody(sp, 'alien', Math.cos(a) * 60, Math.sin(a) * 60, 0.75 + 0.5 * R(), { circle: { x: Math.cos(a) * 45, z: Math.sin(a) * 45, r, dir: i % 2 ? 1 : -1 }, alt: 13 + R() * 22 }); } }
  }
  // ---- the people of a city world
  const folk = peopleOf(kin.name ? kin : spec); let truce = 0, warned = -1;
  const nameOf = (k) => nameIn(folk, rng(kin.seed * 19 + k * 101 + 7)), quarters = hf && !gas && nWise ? createCells(hf, 18) : null, dead = new Set();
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
    const lantern = folk.id === 'lantern' ? lanternParts() : null; if (lantern) own.push(lantern); const robes = [0, 1, 2].slice(0, low ? 1 : 3).map((i) => genome(kin, i, 'person')), base = addSpecies(folk.plan, 20); base.name = folk.one;
    // one body for all, dyed differently
    const mates = [];
    const mats = robes.map((q, i) => { const m = skinMaterial(base, { atmoU, cloudU, low }); if (lantern) m.color.setRGB(...q.colours.cloth.map((v, j) => v / base.genome.colours.cloth[j])); else m.color.setRGB(...[[1, 1, 1], [1.3, 0.95, 0.72], [0.72, 0.9, 1.25]][i]); mates.push(m); own.push(m); return m; });
    for (let i = 0; i < nWise; i++) {
      // one of them comes to every ship, the others live where they live: the same names at the same places on every visit
      const lives = i ? homes(0, 0, 60)[0] : null, who = lives ?? { id: `guest-${i}`, name: nameOf(i) };
      let x, z; if (i === 0) [x, z] = greet.wise; else if (lives) ({ x, z } = lives); else for (let k = 0; k < 12; k++) { const a = R() * Math.PI * 2, d = 7 + R() * 30; x = Math.cos(a) * d; z = Math.sin(a) * d; if (free(x, z, 0.5)) break; }
      const c = addBody(base, 'wise', x, z, 0.93 + 0.13 * R(), { name: who.name, who: who.id, talk: Math.floor(R() * 9), speak: 0, ...(lantern && { radius: 0.45 }) }); (lantern ? c.cloth : c.mesh).material = mats[i % mats.length]; if (c.cloth && !lantern) c.cloth.material = mats[(i + 1) % mats.length]; if (lantern) { c.lantern = lantern.make(); c.obj.add(c.lantern); c.swing = 0; }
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
      if (c.hunter && d(c.obj.position.x, c.obj.position.z) > 300) { for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, x = player.x + Math.cos(a) * 170, z = player.z + Math.sin(a) * 170; if (free(x, z, 2)) { settle(c, x, z); calmDown(c, 5); break; } } continue; }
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
      const p = c.obj.position, y = p.y; move(p); if (c.floater) { move(c.home); continue; } flat(c.home, 'y'); flat(c.goal); flat(c.cause); flat(c.circle); if (c.from) move(c.from); if (c.y !== undefined) c.y += p.y - y;
      const b = c.body; b.x = p.x; b.y = p.y; b.z = p.z; b.yaw += turn; if (b.trail) for (const q of b.trail) { v.set(q[0], hf ? hf.frame.sag(q[0], q[1]) : 0, q[1]); q[0] = m[0][0] * v.x + m[0][1] * v.y + m[0][2] * v.z + m[0][3]; q[1] = m[2][0] * v.x + m[2][1] * v.y + m[2][2] * v.z + m[2][3]; } for (const l of b.legs) { move(l.foot); move(l.from); move(l.to); } c.obj.rotation.y = b.yaw;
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

  // ---- going for the visitor
  let eye = { safe: true }, near = [];
  function calmDown(c, rest = 0) { c.rage = 0; c.windup = 0; c.stalked = 0; c.nerve = 0; c.told = false; c.rest = rest; }
  const snout = (c) => Math.max(0.5, (c.body.P[c.sp.rig.head].z + 0.8 * c.sp.rig.headLen) * c.size + (c.sp.rig.armed ? 0.8 : 0));      // how far the mouth (or the spear) is ahead of it
  // at them, as fast as it goes, for as long as c.rage lasts; whoever has got out of reach when the jaws shut has been lucky
  function attack(c, dt, player, dp, a) {
    const reach = snout(c), v = Math.max(4.4, runSpeed(g, c.body.L) * (c.hunter ? 1.12 : 0.95));
    want.look = look; want.head = 'run'; want.hurry = true; want.gape = 1; want.yaw = a; c.rage -= dt; c.goal = null;
    if (dp < reach + 0.9) c.body.speed *= Math.exp(-14 * dt);      // digs its heels in, nose to nose
    if (c.windup > 0) {
      c.windup -= dt; want.strike = 1; want.speed = dp > reach + 0.8 ? v * 0.8 : 0;
      if (c.windup <= 0) { if (dp < reach + 1.5) { calmDown(c, 30); for (const o of list) if (o.rage > 0 || o.hunter) calmDown(o, 25); warned = -1; c.bit = 0.7; tell('caught', c); } else { c.rest = 2.5; c.windup = 0; tell('miss', c); } }
      return;
    }
    if (dp < reach + 1.9 && Math.abs(wrap(a - c.body.yaw)) < 0.9) { c.windup = 0.34; return; }
    const s = steer(c, a, Math.min(dp, Math.max(3, v * 0.5))); if (s === null) { c.rage -= 3 * dt; return; }
    want.yaw = s; want.speed = v * (Math.abs(wrap(s - c.body.yaw)) > 1 ? 0.4 : 1); if (c.rage <= 0) calmDown(c, c.hunter ? 16 : 6);
  }
  function rage(c, seconds) { if (!(c.rage > 0)) tell('charge', c); c.rage = seconds; c.flee = 0; c.rest = 0; startle(c.obj.position, 26, 5); }
  // a hunter. The stalker freezes while it is looked at, the spider waits where it is, the serpent simply comes
  function hunter(c, dt, player) {
    const p = c.obj.position, b = c.body, dx = player.x - p.x, dz = player.z - p.z, dp = Math.hypot(dx, dz), a = Math.atan2(dx, dz), L = b.L, plan = c.sp.genome.plan, vw = walkSpeed(g, L);
    Object.assign(want, { speed: 0, yaw: b.yaw, head: 'level', look: null, chew: false, hurry: false, low: 0, strike: 0, gape: 0, greet: 0 }); look.set(player.x, player.y + 1.3, player.z);
    if (c.flee > 0) { c.flee -= dt; const f = c.from ?? player, s = steer(c, Math.atan2(p.x - f.x, p.z - f.z), 4); want.yaw = s ?? b.yaw + 2; want.speed = runSpeed(g, L); want.hurry = true; want.head = 'run'; if (c.flee <= 0) calmDown(c, 8); return; }
    if (eye.safe && c.rage > 0) calmDown(c, 4);
    if (c.rest > 0) c.rest -= dt; else if (c.rage > 0) { attack(c, dt, player, dp, a); return; }
    const sees = { stalker: 58, spider: 24, serpent: 40 }[plan], jump = { stalker: 12, spider: 11, serpent: 10 }[plan] + c.radius * 0.5;
    if (dp < sees && !(c.rest > 0)) {
      if (eye.safe) {          // in the ship, in the rover: it has time
        want.look = look; if (dp < 15) { const s = steer(c, a + Math.PI, 3); if (s !== null) { want.yaw = s; want.speed = vw; } } else if (Math.abs(wrap(a - b.yaw)) > 0.4) want.yaw = a; return;
      }
      c.stalked += dt; want.look = look; want.low = 1; want.head = 'stalk'; want.yaw = a;
      if (!c.told && dp < 44) { c.told = true; tell('stalk', c); }
      if (dp < jump * 0.55 || dp < jump && c.stalked > 1.5) { rage(c, plan === 'spider' ? 4 : 8); return; }
      if (plan === 'spider') { want.yaw = Math.abs(wrap(a - b.yaw)) > 0.3 ? a : b.yaw; return; }
      const seen = plan === 'stalker' && (eye.fx ?? 0) * -dx + (eye.fz ?? 0) * -dz > 0.72 * dp; c.nerve = Math.max(0, (c.nerve ?? 0) + (seen ? dt : -0.5 * dt));
      if (seen && c.nerve < 9) { want.yaw = b.yaw; return; }          // it holds quite still. Perhaps it is a rock
      const s = steer(c, a + (seen ? 0.9 * (c.hand ?? 1) : 0), Math.min(dp, 3)); if (s !== null) { want.yaw = s; want.speed = vw * (seen ? 0.8 : 1.5); } return;
    }
    if (dp >= sees) { c.stalked = Math.max(0, c.stalked - dt); if (dp > sees * 1.6) c.told = false; }
    // its round
    c.wait -= dt;
    if (!c.goal) { if (plan === 'spider' ? c.wait < -25 : c.wait <= 0) { const q = Math.random() * 6.28, d = 12 + Math.random() * 45; c.goal = { x: c.home.x + Math.cos(q) * d, z: c.home.y + Math.sin(q) * d }; c.wait = 0; } else want.head = c.wait > 4 ? 'up' : 'level'; return; }
    const gx = c.goal.x - p.x, gz = c.goal.z - p.z, d = Math.hypot(gx, gz), s = d < 1.5 ? null : steer(c, Math.atan2(gx, gz), Math.min(d, 2.5)); if (s === null || c.wait < -60) { c.goal = null; c.wait = 4 + Math.random() * 10; return; }
    want.yaw = s; want.speed = vw * (Math.abs(wrap(s - b.yaw)) > 1 ? 0.4 : 1);
  }
  // whoever has been carried off runs after the visitor from then on, and rather likes it
  function pet(c, dt, player) {
    const p = c.obj.position, b = c.body, dx = player.x - p.x, dz = player.z - p.z, dp = Math.hypot(dx, dz);
    Object.assign(want, { speed: 0, yaw: b.yaw, head: 'level', look: null, chew: false, hurry: false, low: 0, strike: 0, gape: 0, greet: 0 }); look.set(player.x, player.y + 1.6, player.z);
    if (dp > 24) { for (let k = 0; k < 8; k++) { const q = Math.random() * 6.28, x = player.x + Math.cos(q) * 5, z = player.z + Math.sin(q) * 5; if (free(x, z, 0.3) || k === 7) { b.put(x, z, q); b.speed = 0; p.set(x, b.y, z); break; } } return; }      // it knows a short cut
    const go = dp > (c.coming ? 1.7 : 3) + 0.4 * (c.nth ?? 0); c.coming = go; want.look = dp < 6 ? look : null;
    if (go) { const a = steer(c, Math.atan2(dx, dz), Math.min(dp, 1)); if (a !== null) { want.yaw = a; want.speed = Math.min(1.3 * (dp - 1), 7) * (Math.abs(wrap(a - b.yaw)) > 1 ? 0.3 : 1); want.hurry = true; } }
    else if (b.t % 23 > 14) { want.look = null; want.head = 'graze'; want.chew = true; } else if (Math.abs(wrap(Math.atan2(dx, dz) - b.yaw)) > 0.8) want.yaw = Math.atan2(dx, dz);
  }

  function animal(c, dt, player) {
    const p = c.obj.position, b = c.body, dx = player.x - p.x, dz = player.z - p.z, dp = Math.hypot(dx, dz), L = b.L, vw = walkSpeed(g, L), vr = runSpeed(g, L);
    Object.assign(want, { speed: 0, yaw: b.yaw, head: 'level', look: null, chew: false, hurry: false, low: 0, strike: 0, gape: 0, greet: 0 }); look.set(player.x, player.y + 1.6, player.z);
    // mothers whose young is gone, and giants that have been crowded
    if (c.grief > 0) { c.grief -= dt; want.look = look; want.head = 'up'; want.gape = 1; want.yaw = Math.atan2(dx, dz); if (c.grief <= 0 && !eye.safe) { c.rest = 0; rage(c, 10); } return; }      // one long look first
    if (c.rest > 0) c.rest -= dt; else if (c.rage > 0) { if (eye.safe) calmDown(c, 3); else { attack(c, dt, player, dp, Math.atan2(dx, dz)); return; } }
    if (c.sp.genome.defends && !eye.safe && c.flee <= 0) {
      const line = 5.5 + c.radius + 0.3 * c.sp.rig.length * c.size; c.nerve = Math.max(0, (c.nerve ?? 0) + (dp < line ? dt * (last.v > 3 ? 2 : 1) : -0.4 * dt));
      if (dp < line * 1.25 && c.nerve > 0.2 && !(c.rest > 0)) { want.look = look; want.head = 'low'; want.yaw = Math.atan2(dx, dz); want.gape = Math.sin(b.t * 4) > 0 ? 1 : 0; if (!c.told) { c.told = true; tell('stalk', c); } if (c.nerve > 4) { rage(c, 5); } return; }
      if (c.nerve <= 0) c.told = false;
    }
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

  // The Ikkar: whoever comes near and does not say who they are is told once, and then hunted. After a greeting (parley) all is well
  const wild = () => folk.hostile && truce <= 0 && mind()?.stance !== 'come';
  function warrior(c, dt, player) {
    const p = c.obj.position, b = c.body, dx = player.x - p.x, dz = player.z - p.z, dp = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
    if (c.rest > 0) c.rest -= dt; if (eye.safe || !wild()) { if (c.rage > 0) calmDown(c); return false; }
    if (dp > 34 || !near.includes(c)) { c.rage = 0; return false; }
    Object.assign(want, { speed: 0, yaw: Math.abs(wrap(a - b.yaw)) > 0.25 ? a : b.yaw, head: 'up', look, chew: false, hurry: false, low: 0.5, strike: 0, gape: 0, greet: 0, speak: false }); look.set(player.x, player.y + 1.4, player.z);
    if (c.rage > 0 && !(c.rest > 0)) { attack(c, dt, player, dp, a); return true; }
    if (warned < 0 && dp < 17) { warned = 0; c.hello = 1; c.speak = 5; tell('warn', c); }
    if (warned > 9 && dp < 24 && !(c.rest > 0)) { rage(c, 7); return true; }
    if (dp > 9 + 3 * near.indexOf(c)) { const s = steer(c, a, 2.5); if (s !== null) { const [y, k] = crowd(c, s); want.yaw = y; want.speed = walkSpeed(g, b.L) * 1.2 * k; } } return true;
  }
  function parley() { if (!wild()) return false; truce = 600; warned = -1; for (const c of list) if (c.kind === 'wise') calmDown(c); return true; }

  function sage(c, dt, player) {
    const p = c.obj.position, b = c.body, dx = player.x - p.x, dz = player.z - p.z, dp = Math.hypot(dx, dz); c.speak = Math.max(0, (c.speak ?? 0) - dt);
    Object.assign(want, { speed: 0, yaw: b.yaw, head: 'level', look: null, chew: false, hurry: false, greet: 0, speak: false, low: 0, strike: 0, gape: 0 }); look.set(player.x, player.y + 1.6, player.z);
    const m = c.post ? null : mind(), stance = m?.stance ?? 'calm', slow = last.v < 1.7; c.tired = Math.max(0, (c.tired ?? 0) - dt);
    // the rover, or a visitor they are afraid of: off, looking back. Whoever keeps still or comes slowly may come closer after a while
    c.calm = Math.max(0, Math.min(1, c.calm + (dp < 16 && slow ? 0.08 : last.v > 3.2 ? -0.3 : 0) * dt));
    // somebody has planted a flag: over there, to have a word about it (src/game/reign.js)
    if (c.cause) {
      const cx = c.cause.x - p.x, cz = c.cause.z - p.z, d = Math.hypot(cx, cz), s = d > (c.stood ? 1.4 : 0.6) ? steer(c, Math.atan2(cx, cz), Math.min(d, 1.4)) : null; want.look = look; c.goal = null; c.stood = s === null;
      if (s !== null) { const [y, k] = crowd(c, s); want.yaw = y; want.speed = walkSpeed(g, b.L) * k * (d > 8 ? 1.9 : 1.1) * (Math.abs(wrap(y - b.yaw)) > 0.8 ? 0.3 : 1); }
      else { if (Math.abs(wrap(Math.atan2(dx, dz) - b.yaw)) > 0.35) want.yaw = Math.atan2(dx, dz); want.speak = !c.won; want.greet = c.won || b.t % 7 < 3 ? 1 : 0; } return;
    }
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
    eye = visitor() ?? { safe: true }; truce = Math.max(0, truce - dt); if (warned >= 0) { warned += dt; if (warned > 60) warned = -1; }
    if (folk.hostile && nWise) near = list.filter((c) => c.kind === 'wise' && c.alive).map((c) => [c, Math.hypot(player.x - c.obj.position.x, player.z - c.obj.position.z)]).sort((a, b) => a[1] - b[1]).slice(0, 4).map((x) => x[0]);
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
      if (c.held) { Object.assign(want, { speed: 0, yaw: c.body.yaw, head: 'level', look: c.body.t % 9 < 5 ? look.set(player.x, player.y + 1.7, player.z) : null, chew: false, hurry: false, low: 0, strike: 0, gape: 0, greet: 0 }); c.body.update(dt, want); c.pose.fresh = true; continue; }
      const d = Math.hypot(player.x - p.x, player.z - p.z); c.skip += dt; if (d > 110 && c.flee <= 0 && c.skip < 0.05) continue; const step = Math.min(0.12, c.skip); c.skip = 0;
      const b = c.body; b.x = p.x; b.z = p.z;                       // whoever pushed it (a vehicle, say) has moved it
      if (!c.alive) b.dead = true;
      else if (c.bit > 0) { c.bit -= step; b.speed *= 0.5; Object.assign(want, { speed: 0, yaw: b.yaw, strike: 1, gape: 1, head: 'run', look: look.set(player.x, player.y + 1.5, player.z) }); }
      else if (c.kind === 'wise') { if (!folk.hostile || !warrior(c, step, player)) sage(c, step, player); } else if (c.post) sage(c, step, player); else if (c.pet) pet(c, step, player); else if (c.hunter) hunter(c, step, player); else if (c.circle) flyer(c, step, player); else animal(c, step, player);
      b.update(step, want); if (c.circle) { if (!c.alive) { c.vy = (c.vy ?? 0) - g * step * 0.5; c.y += c.vy * step; b.fallT = Math.min(1, b.fallT + step * 0.5); if (!gas && c.y < b.y + 0.3) { c.y = b.y + 0.3; b.settled = true; } if (c.y < -90) c.obj.visible = false, b.settled = true; } p.set(b.x, c.y, b.z); } else p.set(b.x, b.y, b.z);
      if (!c.alive && !c.circle && b.fallT >= 1) { if ((c.still = (c.still ?? 0) + step) > 2.5) b.settled = true; }
      c.obj.rotation.y = b.yaw; c.pose.fresh = true;
      const near = d < (c.near ? 34 : 30) * Math.max(0.8, c.size, c.sp.height * c.size / 2.4) && !!c.sp.geos.near; c.near = near; dress(c, !near ? 'far' : c.sp.geos.close && d < (c.level === 'close' ? 11 : 9) * Math.max(0.6, c.sp.height * c.size / 2) ? 'close' : 'near');
      if (c.lantern) { const arm = c.sp.rig.arms.find((x) => x.side > 0); b.point(arm.hand, c.sp.rig.palm, c.lantern.position); c.swing += (-b.speed * 0.12 - c.swing) * Math.min(1, step * 2); c.lantern.rotation.set(c.swing + 0.05 * Math.sin(b.t * 2.4), 0, 0.04 * Math.sin(b.t * 1.7)); }
    }
  }

  // a loud or fast thing at pos: everyone within r (m) runs from it for about that many seconds, and their herd with them
  function startle(pos, r = 20, seconds = 6) {
    const from = { x: pos.x, y: pos.y, z: pos.z }, herds = new Set();
    for (const c of list) if (c.alive && c.kind === 'alien' && !c.pet && !(c.rage > 0) && Math.hypot(c.obj.position.x - pos.x, c.obj.position.z - pos.z) < r) { c.flee = Math.max(c.flee, seconds * (0.8 + 0.4 * Math.random())); c.from = from; c.calm = 0; if (c.herd) herds.add(c.herd); }
    for (const h of herds) for (const m of h.members) if (m.alive && m.flee <= 0 && !(m.rage > 0) && Math.hypot(m.obj.position.x - pos.x, m.obj.position.z - pos.z) < r * 2.5) { m.flee = seconds * (0.6 + 0.4 * Math.random()); m.from = from; }
  }

  // the parts of a body that can be hit or bumped into, as balls in world space: fn(x, y, z, r)
  function balls(c, fn) {
    const p = c.obj.position; if (c.floater) { fn(p.x, p.y, p.z, c.size); return; }
    const { rig } = c.sp, b = c.body, s = Math.sin(b.yaw), k = Math.cos(b.yaw), at = (q, r, off = 0) => { const z = q.z, y = q.y + off; fn(p.x + (q.x * k + z * s) * c.size, p.y + y * c.size, p.z + (z * k - q.x * s) * c.size, r * c.size); };
    if (rig.snake) { rig.snake.bones.forEach((q, i) => at(b.P[q], Math.max(0.12, rig.snake.rad[i] * 1.1))); at(b.P[rig.head], 0.4 * rig.headLen); return; }
    if (rig.robed) { for (const y of [0.35, 0.8, 1.25, 1.65]) at({ x: 0, z: 0, y }, 0.27); at(b.P[rig.head], 0.17, 0.1); return; }
    const w = c.circle ? 0.3 * c.sp.genome.h : rig.width * 1.15; rig.spine.forEach((q) => at(b.P[q], w)); at(tmp.copy(b.P[rig.spine[0]]).lerp(b.P[rig.spine[2]], 0.75), w);
    at(b.P[rig.head], 0.45 * rig.headLen, 0); rig.neck.forEach((q) => at(b.P[q], 0.3 * rig.headLen)); if (c.circle) for (const wing of rig.wings) for (const q of wing.chain) at(b.P[q], 0.3 * c.sp.genome.h);
  }
  function raycast(ray, maxT) {
    let best = null, bestT = maxT; const cen = new THREE.Vector3();
    for (const c of list) if (c.alive && !c.pet) balls(c, (x, y, z, r) => { const t = raySphere(ray, cen.set(x, y, z), r); if (t !== null && t < bestT) { bestT = t; best = c; } });
    return best ? { c: best, t: bestT } : null;
  }
  // nobody walks through an animal: moves the point p (feet of the walker) out of the bodies
  function collide(p, r = 0.3) {
    for (const c of list) {
      if (!c.alive || c.floater || c.circle || c.pet || Math.hypot(c.obj.position.x - p.x, c.obj.position.z - p.z) > c.radius + c.sp.rig.length * c.size) continue;
      balls(c, (x, y, z, q) => { if (y - q > p.y + 1.8 || y + q < p.y + 0.15) return; const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = q + r; if (d < m) { p.x = x + dx / (d || 1) * m; p.z = z + dz / (d || 1) * m; } });
    }
  }
  function kill(c) { c.alive = false; if (c.kind === 'wise') c.obj.visible = false; else if (c.body) c.body.dead = true; if (c.kind === 'wise' && folk.hostile) { truce = 0; warned = 8; } }

  // ---- the young: carried off, held, put down again. A record { genome, name, seed } is all that is needed to have it along elsewhere
  function kidnap(c) {
    if (!c.young || c.pet || !c.alive) return null; const herd = c.herd; c.pet = { genome: c.sp.genome, name: c.sp.name, size: c.size, seed: kin.seed * 11 + 40 };
    if (herd) { herd.members = herd.members.filter((m) => m !== c); for (const m of herd.members) if (m.alive && !m.young && Math.hypot(m.obj.position.x - c.obj.position.x, m.obj.position.z - c.obj.position.z) < 45) { m.rest = 0; m.flee = 0; m.mother = true; m.grief = 1.6; } }
    c.herd = null; c.flee = 0; tell('kidnap', c); return c;
  }
  function adopt(record, x, z, nth = 0) {
    const sp = addSpecies(null, 41 + nth, record.genome); sp.name = record.name; const c = addBody(sp, 'alien', x, z, record.size ?? 1, { young: true, pet: record, nth, grazer: true }); return c;
  }
  // at: where the hand is (world), yaw: which way it faces; null: down on the ground at (x, z)
  function hold(c, at, yaw = 0, x = 0, z = 0) {
    const b = c.body; c.held = b.held = !!at; if (at) { b.x = at.x; b.y = at.y; b.z = at.z; b.yaw = yaw; b.speed = 0; c.obj.position.copy(at); c.obj.rotation.y = yaw; if (c.sp.geos.near) { c.near = true; dress(c, c.sp.geos.close ? 'close' : 'near'); } c.mesh.frustumCulled = false; } else { b.put(x, z, yaw); c.obj.position.set(x, b.y, z); c.mesh.frustumCulled = true; }
  }
  // after a visitor has been caught, or has just come: whoever hunts begins again from afar
  function scatter(p, r = 70) {
    warned = -1; for (const c of list) { if (c.floater || c.circle || c.pet || !c.alive) continue; if (c.rage > 0 || c.hunter) calmDown(c, 12); const q = c.obj.position; if (!c.hunter && !c.mother || Math.hypot(q.x - p.x, q.z - p.z) > r) continue; c.mother = false; if (!c.hunter) continue; for (let k = 0; k < 20; k++) { const a = Math.random() * 6.28, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (free(x, z, 1.5)) { settle(c, x, z); calmDown(c, 12); break; } } }
  }

  // whoever is after the visitor thinks better of it, for so many seconds, and runs
  function soothe(c, seconds) { calmDown(c, seconds); if (c.kind === 'alien') { c.flee = 5; c.from = { x: last.x, y: 0, z: last.z }; } }

  return { folk: nWise ? folk : null, soothe, kidnap, adopt, hold, scatter, parley, get wild() { return Boolean(nWise && wild()); }, group, list, update, carry, setObstacles, raycast, collide, startle, kill, get ready() { return species.every((s) => s.ready); }, dispose() { gone = true; own.forEach((x) => x.dispose()); } };
}

// a young one of the kind g: a large head with large eyes on a small body
const younger = (g) => { const h = Math.min(0.3, g.h * 0.24), pale = (c, t) => c.map((v) => v + (0.5 - v) * t); return { ...g, h, colours: { ...g.colours, back: pale(g.colours.back, 0.12), side: pale(g.colours.side, 0.22), belly: pale(g.colours.belly, 0.4) }, patternScale: g.patternScale * 1.9, young: true, defends: false, stout: g.stout * 0.95, neck: g.neck * 0.78, head: Math.max(0.95, g.head * 1.65), snout: g.snout * 0.62, eyes: 2, eyeSize: Math.max(1.5, g.eyeSize * 1.35), tail: g.tail * 0.8, horns: g.horns === 3 ? 3 : 0, spikes: 0, sail: 0, club: 0, armour: g.armour * 0.4, crest: g.crest * 0.35, frill: (g.frill ?? 0) * 0.5, tex: 2 }; };

export function raySphere(ray, c, r) {
  const ox = ray.origin.x - c.x, oy = ray.origin.y - c.y, oz = ray.origin.z - c.z;
  const b = ox * ray.direction.x + oy * ray.direction.y + oz * ray.direction.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : (cc < 0 ? 0 : null);
}
