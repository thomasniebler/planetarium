// First-person walking on the surface of a planet or moon (or on a floating platform in a gas giant's clouds).
// API: createSurface({ renderer, hud, low }) -> { enter(spec), leave(), update(dt), render(), resize(), camera, active,
// skyBodyGone(id), inventory, tally }. See the README section in the module docs of src/surface/test.js for a spec example.
import * as THREE from 'three';
import { along } from '../earth/ways.js';
import { rng, hash, noise, smooth } from './noise.js';
import { paceAt, pedalsAt } from '../touch.js';
import { heightField, createTerrain, createWater, terrainMaterial, zoneTo, natural, planOf, ALBEDO } from './terrain.js';
import { siteLatLon } from '../solar/site.js';
import { createSky } from './sky.js';
import { createPistol, createItem } from './ship.js';
import { createCraft, pushOut } from './gliders.js';
import { rockGeometry, boulderGeometry, rockMaterial, rockMaterialHQ, rockUniforms, createPlatform, createClouds,
  createPlaza, PLATFORM_R, GATE } from './props.js';
import { atmosphereParams, mixAtmosphere, atmosphereUniforms, applyAtmosphere, skyRadianceJS, sunAtGroundJS, gloom, acesToSRGB, CHEAP_ACES_OK } from './atmosphere.js';
import { HIGH, LEAN, TOUCH, query } from '../common/gfx.js';
import { createPace } from '../common/performance.js';
import { createPost } from './post.js';
import { createSun } from './sun-shadow.js';
import { groundTextures } from './groundtex.js';
import { createCloudSky } from './clouds.js';
import { coronaShown, DARK, viewFrom } from './eclipse-sky.js';
import { createNearMap, createGrass, createStones } from './cover.js';
import { lightLamps, lightSpots, lampHere } from './lamps.js';
import { createBoulders } from './boulders.js';
import { createCity } from './city.js';
import { createAirTraffic } from './city-traffic.js';
import { createSigns } from './city-signs.js';
import { createPort } from './port.js';
import { createPortVisit } from './port-visit.js';
import { PARKED, rayIn, intoPort } from './port-plan.js';
import { createStreets } from './city-streets.js';
import { createBustle } from './bustle.js';
import { mannerWords } from './city-manner.js';
import { DODGE, CUSTOMS } from './bustle-words.js';
import { peopleOf } from './peoples.js';
import { HOLD_UP, DENTED } from './street-words.js';
import { frameStep, nextFrame, placeUnder, carry, way } from './travel.js';
import { createFrame } from './frame.js';
import { inPlace } from './localground.js';
import { ZONES } from './zones.js';
import { createForest, createPlanting } from './trees.js';
import { createCreatures, raySphere, fieldNote, greeting, lastWords, CAUGHT } from './creatures.js';
import { createPets } from './pets.js';
import { createMinds, recall } from './minds.js';
import { createReign } from '../game/reign.js';
import { createEmpire } from '../game/empire.js';
import { createParticles, createBeam, createScorches, createFader } from './fx.js';
import * as TX from './texts.js';
import { createCar } from './car.js';
import { createLowFlight } from '../game/lowflight.js';
import { createSpeedTrap } from './speedtrap.js';
import { createSlowTown } from './slowtown.js';
import { createSlowView } from './slowview.js';
import { C as SLOW_C, townwards, supportsWarp } from './slowlight.js';
import { createDescent } from './descent.js';
import { createHand } from '../game/hand.js';
import { createWake } from '../game/wake.js';
import { createCourse } from '../game/course-view.js';
import { buzz } from '../game/feel.js';
import { createSfx } from '../game/sfx.js';
import { createOuting } from '../game/outing.js';
import { createTrophies } from '../game/trophies.js';
import { NO_ROOM } from '../game/words.js';
import { airDensity } from './car-physics.js';
import { createOthers, HULL } from './others.js';
import { berth } from './raft.js';
import { toGlobe } from '../net/place.js';
import { AFTER } from './waves.js';
import { swimFloor, diveStep } from './dive.js';
import { wallTextures } from './walltex.js';
import { createTown } from '../earth/town.js';
import { createRoads } from '../earth/road.js';
import { summitIn, squaresNear, summitText, createCross } from './summits.js';
import { createLife, waysFor } from '../earth/life.js';
import { COVER, loadHouses, loadShapes, loadGardens } from '../earth/data.js';
import { createGardens, plantsIn, treeOf, gardened, fenceSolids, keepOff } from '../earth/gardens.js';
import { signpost, townAt } from '../earth/towns.js';
import { yardAt, moreYards, pictureAt } from '../earth/yards.js';
import { LAND, PLANT } from '../earth/land.js';
import { createVines } from '../earth/vines.js';
import { createCrops, cropOf } from '../earth/crops.js';
import { createTube, PIECE, ROUND } from './tube.js';
import { createMinimap, scalesFor, nextScale, COVERS } from './minimap.js';

const EYE = 1.7;            // m
const TRAP_DOWN = 'That was a speed camera. In Germany this is a criminal offence (§ 316b), and the next one is already being put up.';
const JUMP_V = 2.5;         // m/s take-off speed, same legs on every world
const MAX_APEX_T = 5;       // s: longer hops get the "courtesy thrusters" so Phobos/Ceres stay playable
const STEADY = query.get('steady') !== '0';           // ?steady=0: every picture by itself, to compare (steady.js)
// steps down on slow machines: share of the grass and stones, share of the resolution
// cover: share of the grass, stones and trees; scale: share of the resolution, last of all, as a coarse picture is what one sees first
const DETAIL_STEPS = [{ cover: 1, scale: 1 }, { cover: 0.6, scale: 1 }, { cover: 0.4, scale: 0.85 }, { cover: 0.25, scale: 0.7 }];
// ms per picture that are too slow for a step. Thinner grass from about 42 pictures a second, a coarser picture only from 28. A
// telephone that saves its battery is held at 30 by the system, so there nothing happens above 28
const TOO_SLOW = [TOUCH ? 36 : 24, 36, 36];
const THINK = { come: 'are glad to see you.', calm: 'have no fixed opinion of you.', away: 'turn their backs on you.', apart: 'keep their distance from you.' };
const RUN = 4 / 1.4;        // running is this much faster than walking
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function detectLow(renderer) {
  try {
    const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    return /llvmpipe|swiftshader|softpipe|software|basic render/i.test(name);
  } catch { return false; }
}

function rayAABB(o, d, minX, minY, minZ, maxX, maxY, maxZ) {
  let t0 = 0, t1 = Infinity;
  const lo = [minX, minY, minZ], hi = [maxX, maxY, maxZ], oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < lo[a] || oo[a] > hi[a]) return null; continue; }
    let ta = (lo[a] - oo[a]) / dd[a], tb = (hi[a] - oo[a]) / dd[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  return t0;
}

export function createSurface({ renderer, hud, low, texSize = 1024, cloudSize, minds = createMinds(), voice = null, visitors = null, expedition = null, empire = createEmpire() } = {}) {
  const LOW = low ?? detectLow(renderer);
  let sayEnd = 0;           // S.t when the last message has been read; key hints wait for it
  const say = (text, s = 4) => { sayEnd = S.t + s; hud?.say?.(text, s); };

  // ---- persistent scene objects ------------------------------------------------------------------------------------
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 4e5);
  camera.rotation.order = 'YXZ'; camera.layers.enable(AFTER);
  const hemi = new THREE.HemisphereLight(0x8899aa, 0x332211, 0.5);
  scene.add(hemi);
  scene.onBeforeRender = (r, s, cam) => { const L = S.back ? null : S.world?.life ?? S.world?.bustle; lightLamps(L?.lamps ?? [], L?.town ?? L?.group, cam, 8 * (1 - smooth(0.1, 0.5, S.day ?? 1))); lightSpots(ownLights(), cam); };
  // Normal quality: HDR target + composite (aerial perspective, bloom, glare) and a sun shadow map around the player.
  // LOW: straight to the screen with exponential fog and no shadows.
  const ext = renderer.extensions;
  const POST = !LOW && renderer.capabilities.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
  const SHADOWS = !LOW;
  // LOW renders straight to the screen with a matrix-free ACES curve (see atmosphere.js); the LOW fog colour matches it
  const CHEAP_TM = LOW && CHEAP_ACES_OK;
  // Sun illuminance in three's light units. The sky's model gives radiance for a Sun of about 20 (SKY_E × 4π); at 3.2 the sky was
  // several times brighter than the sunlight that makes it, and shadows could hardly be seen. The exposure makes up for it (applyLight).
  const SUN_BASE = 3.2, SUN_I = LOW ? SUN_BASE : 11, DOME = Math.PI * 0.7;    // DOME: ~70 % of the sky is open above a typical spot
  const SHADOW = HIGH ? { size: 3072, near: 42, far: 700 } : { size: 2048, near: 28, far: 260 };
  const sun = SHADOWS ? createSun(SHADOW) : new THREE.DirectionalLight(0xffffff, 2.5);
  scene.add(sun); if (sun.target) scene.add(sun.target);
  const atmoU = atmosphereUniforms();
  // close-up textures of the ground and the clouds (normal quality only)
  const clouds = LOW ? null : createCloudSky(renderer, atmoU, cloudSize), cloudU = clouds?.uniforms ?? {};
  const env = LOW ? null : { tex: groundTextures(renderer, LEAN ? Math.min(256, texSize) : texSize), relief: { value: 1 }, cloudU };
  const sky = createSky(LOW, atmoU, cloudU);
  let post = null;
  scene.add(sky.group);
  const ship = createCraft({ renderer, low: LOW, layer: AFTER, shadows: SHADOWS }), shipAt = (x, z) => { const s = Math.sin(ship.rotation.y), c = Math.cos(ship.rotation.y); return [ship.position.x + x * c + z * s, ship.position.z - x * s + z * c]; };
  scene.add(ship);
  const particles = createParticles(LOW ? 1500 : 4000);
  scene.add(particles.obj);
  const beam = createBeam();
  scene.add(beam.group, beam.impact);
  const scorches = createScorches(64);
  scene.add(scorches.mesh);

  // (the state S is made below)
  let tube = null;

  // overlay pass: the pistol (own camera so it never clips into the world) and the full-screen fader
  const overlay = new THREE.Scene();
  const ocam = new THREE.PerspectiveCamera(70, 1, 0.01, 10);
  const pistol = createPistol(LOW);
  pistol.scale.setScalar(0.36);
  const osun = new THREE.DirectionalLight(0xffffff, 2.2), ohemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.8);
  overlay.add(pistol, osun, ohemi, osun.target);
  const fader = createFader();
  overlay.add(fader);
  const car = createCar({ scene, low: LOW, camera, hooks: {
    say, sayOnce: (...a) => sayOnce(...a), puff: (...a) => puff(...a), soundOn: () => !!hud?.soundOn?.(), event: (e) => S.events.push(e), pushed: (c) => pushed(c),
    fell(t) { t.alive = false; S.world.trees.kill(t); }, crush: (r) => crush(r), houses: (x, z, r, y) => [...town.solids(x, z, r), ...fences(x, z, r), ...(S.world.life?.solids(x, z, r, y) ?? []), ...(S.world.streets?.solids(x, z, r) ?? []), ...(S.world.bustle?.solids(x, z, r) ?? []), ...(outing?.solids(x, z, r) ?? []), ...reign.solids(x, z, r)], flat: (o) => flatten(o), rammed(e) { S.world.life?.rammed(e.solid.ref); if (S.world.streets) sayOnce('streetram', pick(DENTED), 6, 20); S.events.push({ type: 'rammed', car: e.solid.ref.kind, speedKmh: Math.round(e.speed * 3.6) }); }, trap: () => trap.at, ranOver() { trap.destroy(); say(TRAP_DOWN, 6); },
    deck: (x, z, y) => (S.back ? null : S.world.life?.deck(x, z, y) ?? null),
  } });
  const trap = createSpeedTrap({ scene, low: LOW, hooks: { say, puff: (...a) => puff(...a), H: (x, z) => S.world.terrain.meshAt(x, z), photo, event: (e) => S.events.push(e) } });

  // light at 30 km/h (slowtown.js): only on foot, in Würzburg
  const slow = createSlowTown({ scene, low: LOW, hooks: { say, event: (e) => S.events.push(e), photo, H: (x, z) => S.world.terrain.meshAt(x, z), free: (x, z) => S.hf.H(x, z) > waterAt(x, z) && !town.solids(x, z, 0.6).length } });
  let slowView = null, still = false;       // still: a picture as it is without all that
  // from the middle of the measured country, m; null: not in Würzburg
  const inTown = () => { const p = S.world?.place; return p?.place.wide && !S.back ? Math.hypot(S.pos.x + p.ox, S.pos.z + p.oz) : null; };
  function slowLight(want) {
    if (!want) return slow.stop(); const d = inTown(); if (!S.active || S.lift || d === null || d > 4500 || renderer.xr.isPresenting) return false; if (car.driving) car.getOut();
    if (tube.on || tube.busy) tube.roll(false, true); return slow.start();       // (one thing at a time: the town is bent already)
  }

  const others = visitors && createOthers({ scene, low: LOW, net: visitors.live, H: (x, z) => bareAt(x, z), within: (x, z) => S.spec.kind !== 'gas' || Math.hypot(x, z) < 300, deck: (x, z, y) => S.world?.towers?.deck(x, z, y) ?? (S.back ? null : S.world?.life?.deck(x, z, y)) ?? -Infinity });      // the other visitors, if one has agreed to that

  const S = {
    active: false, spec: null, hf: null, world: null, t: 0, yaw: 0, pitch: 0,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), grounded: true, gEff: 9.81, keys: new Set(), stick: { x: 0, y: 0 }, events: [],
    fireCD: 0, recoil: 0, inventory: [], items: [], done: new Set(), day: 1, sayCD: {}, panel: '', panelT: 0,
    fall: 0, flash: 0, dive: 0, spawn: new THREE.Vector3(), swimming: false, swimSaid: false, scorch: 0, shipZaps: 0,
    tally: { creatures: 0, sages: 0, buildings: 0, rocks: 0, trees: 0, celestial: 0, stars: 0 },
    detail: 0, talkN: 0, hint: '', ctrl: null,
  };
  tube = createTube({ renderer, scene, camera, sun, S, low: LOW, layer: AFTER, straight: [sky.group, beam.group, beam.impact] });      // Würzburg, rolled up
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), ray = new THREE.Ray();
  const sayOnce = (key, text, s, cd = 6) => {
    if ((S.sayCD[key] || 0) > S.t) return;
    S.sayCD[key] = S.t + cd; say(text, s);
  };

  // Ground height under (x, z): terrain, the gas platform deck, or "nothing" (falls into the clouds).
  function groundAt(x, z) {
    if (S.spec.kind === 'gas') return Math.hypot(x, z) < PLATFORM_R - 0.05 ? 0 : -1e9;
    const h = S.hf.H(x, z), city = S.world?.towers; return city ? Math.max(h, city.deck(x, z, S.pos.y)) : h;
  }
  // the ground itself, without what is built over it. Heights of other visitors count from there
  // (over a gas giant: from the deck, also for whoever has just stepped off it)
  const bareAt = (x, z) => (S.spec.kind === 'gas' ? 0 : S.hf.H(x, z));
  const waterAt = (x, z) => (S.spec.kind === 'gas' || S.hf.water === null ? -1e9 : S.hf.waterAt(x, z));
  function floorAt(x, z) {
    const h = groundAt(x, z), w = waterAt(x, z), deck = S.back ? null : S.world?.life?.deck(x, z, S.pos.y); if (typeof deck === 'number' && deck > Math.max(h, w)) return deck;       // on a bridge
    if (h >= w - EYE + 0.25) return h;
    // swimming: the eye rides on the waves, or is S.dive metres under them, but keeps off the bottom
    return swimFloor(w - EYE + 0.25, h, renderer.xr.isPresenting ? 0 : S.world?.water?.lift?.(x, z) ?? 0, S.dive, EYE);
  }

  // ---- world building ----------------------------------------------------------------------------------------------
  function colorsFor(spec) {
    const c = spec.colors || {};
    return { sky: c.sky, haze: c.haze, ground: c.ground || [0.5, 0.5, 0.5], ground2: c.ground2 || c.ground || [0.4, 0.4, 0.4] };
  }

  const rocksOf = (w) => [...(w.rocks?.list ?? []), ...(w.boulders ?? []).flatMap((b) => b.list)];
  function crush(r) {
    r.alive = false; const own = S.world.boulders?.find((b) => b.meshes.includes(r.mesh)); if (own) { own.kill(r); return; }
    r.mesh.setMatrixAt(r.i, new THREE.Matrix4().makeScale(0, 0, 0)); r.mesh.instanceMatrix.needsUpdate = true;
  }
  // what the creatures walk around
  function obstaclesOf(world) {
    const out = ship.userData.spec.solid.map(([x, z, r]) => { const p = shipAt(x, z); return { x: p[0], z: p[1], r: r + 1.5 }; }), near = (o) => Math.hypot(o.x - S.pos.x, o.z - S.pos.z) < 420;
    for (const r of rocksOf(world)) if (r.s > 0.35 && near(r)) out.push({ x: r.x, z: r.z, r: r.s });
    for (const t of world.trees?.list ?? []) if (near(t)) out.push({ x: t.x, z: t.z, r: 0.5 });
    for (const t of world.towers?.parks?.list ?? []) if (near(t)) out.push({ x:t.x,z:t.z,r:t.r+0.2 });
    const port = world.port?.at; if (port) for (const [x, z, r] of [[-12, 1, 19], [12, 1, 19], [-14, -32, 8], [3, -34, 8], [17, -31, 8]]) { const p = world.towers.port.out(port, x, z), o = { x: p[0], z: p[1], r }; if (near(o)) out.push(o); }
    for (const o of world.bustle?.solidsHere ?? []) if (near(o)) out.push({ x: o.x, z: o.z, r: o.r ?? Math.min(2.5, Math.hypot(o.hx, o.hz)) });
    for (const b of world.towers?.list ?? []) if (b.alive && near(b)) out.push({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 });
    return out;
  }

  // ---- kinds of ground --------------------------------------------------------------------------------------------------
  // A world is of one kind where one lands, but on the way round it one gets from the green into the desert or onto ice.
  // So there can be a second ground, drawn over the same hills (terrain.dress), and what belongs to it: boulders, stones or
  // grass. The planet's map says where which one is; where they meet they lie in patches among one another.
  function addSkin(world, id, spec, mesh, slot = 0) {
    const sharp = spec.kind === 'ice' || spec.kind === 'lava', nv = LOW ? 3 : 5, c = spec.colors, seed = Math.abs((S.hf.field.p.seed | 0) % 100000);
    const u = LOW ? null : rockUniforms(spec, env), geos = Array.from({ length: nv }, (_, k) => (LOW ? rockGeometry(seed * 3 + k * 101, sharp, 1) : boulderGeometry(seed * 3 + k * 101, sharp, 10)));
    const mat = LOW ? rockMaterial(c.ground, spec.kind === 'ice' ? c.ground2 : c.ground2.map((v) => v * 0.7), true, sharp) : rockMaterialHQ(spec, env, false, u);
    const skin = { id, spec, slot, mesh, ground: mesh.material, stones: { geos, mat, u }, cover: null, map: spec.site?.map ? { ...spec.site.map, x: S.hf.frame.x0, z: S.hf.frame.z0 } : null, drift: null };
    if (slot === 0 && !world.skins.length) { skin.map = spec.site?.map ? { ...spec.site.map, x: 0, z: 0 } : null; }
    world.skins.push(skin);
    skin.boulders = createBoulders({
      geos, mat, hf: S.hf, kind: spec.kind, low: LOW, share: (x, z) => shareOf(skin, x, z) * (LOW ? 1 : ZONES[skin.spec.site?.zone]?.stones ?? 1), shade: world.terrain.shadeAt,
      clear: (x, z) => { const [hx, hz] = S.origin; return Math.hypot(x - hx, z - hz) > 420 && Math.hypot(x - ship.position.x, z - ship.position.z) > 6 && coverAt(x, z) !== COVER.town; },
    });
    world.boulders.push(skin.boulders); for (const m of skin.boulders.meshes) { m.userData.shared = true; world.group.add(m); }
    return skin;
  }
  function dropSkin(world, skin) {
    world.skins.splice(world.skins.indexOf(skin), 1); world.boulders.splice(world.boulders.indexOf(skin.boulders), 1); skin.boulders.dispose();
    if (skin.cover) { skin.cover.mesh.removeFromParent(); skin.cover.dispose(); }
    if (world.rocks?.meshes[0]?.geometry === skin.stones.geos[0]) { for (const m of world.rocks.meshes) { m.removeFromParent(); m.dispose(); } world.rocks = null; }
    skin.stones.geos.forEach((g) => g.dispose()); skin.stones.mat.dispose();
    if (world.terrain && world.terrain.meshes.length > 1) world.terrain.undress(skin.mesh);
  }
  // what is there at (x, z), as shares; h: height above the globe, if it is known already
  const lies = { place: 0, terran: 0, desert: 0, ice: 0, ocean: 0, rock: 0, lava: 0, city: 0 }, onMap = { sea: 0, ice: 0, dry: 0, rugged: 0, high: 0 };
  const soil = (x, z, h = null) => soilAt(placeUnder(S.hf.frame, x, z), h, x, z);
  function soilAt(u, h, x, z) {
    const f = S.hf.field, k = f.p.kind, w = lies; for (const i in w) w[i] = 0;
    const c = f.cover(u, onMap);
    if (!c) { onMap.rugged = 0; w[S.world.skins[0]?.id ?? k] = 1; return w; }
    if (!f.p.living) { w[k] = 1; w.ice = k === 'ice' ? 1 : c.ice; if (k !== 'ice') w[k] -= c.ice; return w; }
    const snow = S.spec.site?.real ? S.spec.site.snowM : 0, white = snow ? Math.max(c.ice, smooth(snow - 150, snow - 50, h ?? S.hf.H(x, z) - S.hf.frame.sag(x, z))) : c.ice, rest = 1 - white;
    w.ice = white; w.desert = Math.min(rest, c.dry); w.ocean = Math.min(rest - w.desert, c.sea); w.terran = Math.max(0, rest - w.desert - w.ocean);
    if (f.local) { const p = f.local.weight(u); if (p > 0) { for (const i in w) w[i] *= 1 - p; w.place = p; } }
    return w;
  }
  function shareOf(skin, x, z, h = null) {
    const all = S.world.skins; if (all.length < 2) return 1;
    const w = soil(x, z, h), other = all[0] === skin ? all[1] : all[0], a = w[skin.id], b = w[other.id]; return a + b > 1e-3 ? a / (a + b) : skin === all[0] ? 1 : 0;
  }
  const dice = (x, z) => hash(Math.round(x * 8), Math.round(z * 8), 77);
  // how readily trees grow
  function greenAt(x, z, y) {
    const w = soil(x, z, y - S.hf.frame.sag(x, z)); if (w.place > 0.5) return 1;
    if (S.hf.field.p.kind === 'ocean' && !S.hf.field.hasMap) return S.spec.life?.plants ?? 1;
    return Math.max(w.ocean * (S.world.skins[0]?.spec.life?.plants ?? 1), S.hf.field.hasMap ? w.terran * Math.max(0, 1 - 0.8 * onMap.rugged - 0.8 * onMap.dry) : S.spec.life?.plants ?? 1);
  }

  // Once a second: what is around here and ahead?
  const LOOK = [[0, 0]]; for (const d of [700, 2600, 4500]) for (let k = 0; k < 8; k++) LOOK.push([d * Math.cos(k * 0.785 + d), d * Math.sin(k * 0.785 + d)]);
  function explore() {
    const w = S.world, f = S.hf.field, planet = descent.planet, p = S.pos; if (!w?.terrain || !planet || !S.spec.ground) return;
    descent.explore(placeUnder(S.hf.frame, p.x, p.z)); if (!f.hasMap || w.busy) return;
    const most = {}, spot = {}, lim = Math.min(1, S.hf.R / 60000), here = { ...soil(p.x, p.z) };
    LOOK.forEach(([x, z], n) => { const s = soil(p.x + x * lim, p.z + z * lim); for (const i in s) { if (s[i] > (most[i] ?? 0)) { most[i] = s[i]; if (n < 17 && s[i] > 0.04) spot[i] = [p.x + x * lim, p.z + z * lim]; } } });
    const [a, b] = w.skins, other = b;
    if (b && !(most[b.id] > 0.01)) { merge(a, b); return; }
    if (b && !(most[a.id] > 0.01)) { merge(b, a); return; }
    if (!b) {
      const next = Object.keys(spot).filter((i) => i !== a.id && i !== 'ocean' && i !== 'place').sort((i, j) => most[j] - most[i])[0]; if (next) { meet(next, spot[next]); return; }
    }
    // which of them one stands on; and the colours of the region
    const on = other && here[other.id] > here[a.id] ? other : a; if (S.spec.kind !== on.spec.kind) standOn(on);
    for (const k of w.skins) if (k.map && !k.drift && Math.hypot(p.x - k.map.x, p.z - k.map.z) > 0.25 * k.map.half && (here[k.id] > 0.4 || !other)) { recolour(k); return; }
    if (!w.trees && !w.busy && S.hf.field.p.living && here.terran > 0.02 && w.skins.some((k) => k.id === 'terran')) { buildTrees(w, w.skins.find((k) => k.id === 'terran').spec); w.near?.refresh(); }
  }
  const specFrom = (frame) => { const s = descent.planet.specAt(frame, false); s.colors = colorsFor(s); s.ground = S.spec.ground; return s; };
  function standOn(skin) { const { kind, tempK, site, life } = skin.spec; S.spec = { ...S.spec, kind, tempK, site, life: { ...S.spec.life, plants: life?.plants } }; car.ground({ ...S.spec, colors: skin.spec.colors }); }
  // another kind of ground comes in sight
  function meet(id, [x, z]) {
    const w = S.world, a = w.skins[0], spec = specFrom(nextFrame(descent.planet.globe, S.hf.frame, x, z)); if (spec.kind !== id) return;
    const { uTime, uDay, uSunCol, uSunDirW, uWind } = a.ground.userData.u, mat = terrainMaterial(spec, LOW, env, { share: { uTime, uDay, uSunCol, uSunDirW, uWind } }), mesh = w.terrain.dress(mat);
    w.busy = true; mat.userData.u.uSkin.value = 1; mat.userData.u.uMapO.value.set(x, z);
    const holder = new THREE.Scene(); for (const o of scene.children) if (o.isLight) holder.add(o.clone()); holder.environment = scene.environment; holder.fog = scene.fog; mesh.visible = true; holder.add(mesh);
    (renderer.compileAsync ? renderer.compileAsync(holder, camera).catch(() => {}) : Promise.resolve()).then(() => {
      if (S.world !== w) { mat.dispose(); return; }
      const b = addSkin(w, id, spec, mesh, 1 - a.slot); if (b.map) { b.map.x = x; b.map.z = z; }
      w.terrain.second = (X, Z, h) => shareOf(b, X, Z, h);
      w.terrain.again(() => { w.group.add(mesh); w.busy = false; buildGroundCover(w, b); w.near?.refresh(); a.boulders.again(); b.boulders.update(S.pos.x, S.pos.z); });
    });
  }
  // only one of the two is left
  function merge(stays, goes) {
    const w = S.world; w.busy = true; w.terrain.second = null; if (S.spec.kind !== stays.spec.kind) standOn(stays);
    w.terrain.again(() => { stays.ground.userData.u.uSkin.value = 0; w.terrain.mesh = stays.mesh; dropSkin(w, goes); w.near?.refresh(); stays.boulders.again(); w.busy = false; });
  }
  // the region's colours change on the way: slowly, over some seconds
  function recolour(skin) {
    const f = nextFrame(descent.planet.globe, S.hf.frame, S.pos.x, S.pos.z), spec = specFrom(f), was = skin.map, map = spec.site?.map; if (!map || spec.kind !== skin.spec.kind) { was.x = S.pos.x; was.z = S.pos.z; return; }
    const { n, half } = map, from = new Float32Array(3 * n * n), u = skin.ground.userData.u, N = was.n;
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = S.pos.x + ((i + 0.5) / n * 2 - 1) * half - was.x, z = was.z - (S.pos.z - ((j + 0.5) / n * 2 - 1) * half), a = Math.min(N - 1, Math.max(0, Math.round((x / was.half + 1) / 2 * N - 0.5))), b = Math.min(N - 1, Math.max(0, Math.round((z / was.half + 1) / 2 * N - 0.5)));
      for (let c = 0; c < 3; c++) from[k++] = was.tint[3 * (b * N + a) + c];
    }
    const fit = LOW ? (v) => v : natural, c = spec.colors, rocks = LOW ? null : rockUniforms(spec, env), col = (v) => new THREE.Color().fromArray(v);
    const pairs = [[u.uC1.value, col(fit(c.ground))], [u.uC2.value, col(spec.kind === 'ocean' ? fit(c.ground2) : c.ground2)], ...(rocks ? [[skin.stones.u.uC1.value, rocks.uC1.value], [skin.stones.u.uC2.value, rocks.uC2.value]] : [])];
    skin.map = { ...map, x: S.pos.x, z: S.pos.z }; u.uMapO.value.set(S.pos.x, S.pos.z); u.uMapHalf.value = half;
    skin.drift = { t: 0, from, pairs: pairs.map(([to, b]) => [to, to.clone(), b]), snow: [u.uSnow.value, spec.site.snowM ?? u.uSnow.value], tex: skin.ground.userData.tint, zone: !LOW && skin.spec.site?.zone !== spec.site.zone && [skin.spec, spec] };
    skin.spec = { ...skin.spec, colors: spec.colors, site: spec.site, tempK: spec.tempK, life: spec.life }; if (S.spec.kind === spec.kind) standOn(skin); drift(skin, 0);
  }
  function drift(skin, dt) {
    const d = skin.drift; if (!d) return; d.t += dt / 6; const k = smooth(0, 1, d.t), px = d.tex.image.data, to = skin.map.tint;
    for (let i = 0, o = 0; o < d.from.length; i++) for (let c = 0; c < 3; c++, o++) px[4 * i + c] = Math.round(85 * (d.from[o] + (to[o] - d.from[o]) * k));
    d.tex.needsUpdate = true; for (const [c, a, b] of d.pairs) c.lerpColors(a, b, k); skin.ground.userData.u.uSnow.value = d.snow[0] + (d.snow[1] - d.snow[0]) * k;
    if (d.zone) zoneTo(skin.ground.userData.u, env, ...d.zone, k);
    if (d.t >= 1) skin.drift = null;
  }

  // ---- going round the planet (travel.js) --------------------------------------------------------------------------------
  const atHome = (x, z) => { if (!S.back) return [x, z]; const v = tmpH.set(x, S.hf.frame.sag(x, z), z).applyMatrix4(S.back); return [v.x, v.z]; };
  const tmpH = new THREE.Vector3();
  // the houses stand where they stood when one landed
  const town = {
    collide(p) { if (!S.back) { S.world.town.collide(p); return; } p.applyMatrix4(S.back); S.world.town.collide(p); p.applyMatrix4(S.there); },
    raycast(o, d, max) { return S.back ? S.world.town.raycast(o.clone().applyMatrix4(S.back), d.clone().transformDirection(S.back), max) : S.world.town.raycast(o, d, max); },
    solids(x, z, reach) {
      if (!S.world.town) return []; if (!S.back) return S.world.town.solids(x, z, reach); const q = atHome(x, z), v = new THREE.Vector3();
      return S.world.town.solids(q[0], q[1], reach).map((o) => { v.set(o.x, o.top, o.z).applyMatrix4(S.there); return { ...o, x: v.x, z: v.z, top: v.y }; });
    },
  };
  const globe = () => descent.planet?.globe ?? [[S.hf.R, 0, 0], [0, S.hf.R, 0], [0, 0, S.hf.R]];
  function travel() {
    const f = S.hf.frame, w = S.world; if (!w.terrain || S.glide || S.lift) return;
    // in measured country the frame of the houses and streets goes along: x and z stay what they are, only up is up again
    if (w.place) {
      const p = placeUnder(f, S.pos.x, S.pos.z), ax = S.hf.field.local?.axes, q = ax && inPlace(ax, S.hf.R, p);
      if (q && w.place.holds(q[0] - w.place.ox, q[1] - w.place.oz) && (f !== S.home || Math.hypot(S.pos.x - f.x0, S.pos.z - f.z0) > frameStep(S.hf.R))) {
        const g = globe(), was = S.home; S.home = createFrame(g, p, g.map((r) => r[0] * ax.e[0] + r[1] * ax.e[1] + r[2] * ax.e[2]), [q[0] - w.place.ox, q[1] - w.place.oz]); reframe(S.home, was); return;
      }
    }
    const step = frameStep(S.hf.R), reach = w.place ? 8000 : step, d = Math.hypot(S.pos.x - f.x0, S.pos.z - f.z0); if (d < (f === S.home ? reach : step)) return;
    const u = placeUnder(f, S.pos.x, S.pos.z), h = S.home.u0, far = Math.hypot(u[0] - h[0], u[1] - h[1], u[2] - h[2]) * S.hf.R;
    reframe(f !== S.home && far < 0.8 * reach ? S.home : nextFrame(globe(), f, S.pos.x, S.pos.z));
  }
  // was: the frame that the houses and streets were in, if `to` is their new one
  function reframe(to, was = null) {
    const w = S.world, from = S.hf.frame, m = carry(from, to), M = new THREE.Matrix4().set(...m[0], ...m[1], ...m[2], 0, 0, 0, 1), Q = new THREE.Quaternion().setFromRotationMatrix(M);
    const go = (p) => m.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3]), far = Math.hypot(m[0][3], m[2][3]) > 20;
    const seen = new THREE.Quaternion().setFromEuler(new THREE.Euler(S.pitch, S.yaw, 0, 'YXZ')), ahead = new THREE.Vector3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)).applyQuaternion(Q), yaw = Math.atan2(-ahead.x, -ahead.z), turned = yaw - S.yaw;
    const level = (p) => { const y = S.hf.frame.sag(p.x, p.z); [p.x, , p.z] = go([p.x, y, p.z]); };       // (things without a height)
    if (S.goal) level(S.goal); level(S.fresh ?? (S.fresh = { x: 0, z: 0 }));
    for (const k of w.skins) { if (k.map) level(k.map); const o = k.ground.userData.u.uMapO.value, q = go([o.x, from.sag(o.x, o.y), o.y]); o.set(q[0], q[2]); }
    S.hf.use(to); S.back = S.there = null;
    if (to !== S.home) { const b = carry(to, S.home); S.back = new THREE.Matrix4().set(...b[0], ...b[1], ...b[2], 0, 0, 0, 1); S.there = S.back.clone().invert(); }
    S.origin = to === S.home && !was ? [to.x0, to.z0] : far ? [S.origin[0] + Math.round(m[0][3]), S.origin[1] + Math.round(m[2][3])] : S.origin;
    for (const v of [S.pos, S.spawn, camera.position]) v.applyMatrix4(M); S.vel.applyQuaternion(Q); S.yaw = yaw;
    S.lean = (S.lean ?? new THREE.Quaternion()).premultiply(Q.clone().multiply(seen).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(S.pitch, S.yaw, 0, 'YXZ')).invert()));
    for (const o of [ship, w.life?.town, w.roads, ...tops.list.map((t) => t.cross), ...S.items.map((i) => i.mesh)]) if (o) { o.position.applyMatrix4(M); o.quaternion.premultiply(Q); o.updateMatrixWorld(true); }
    w.planted?.forEach((r) => r.carry(M, Q, !!was)); w.town?.carry(M, Q, was && carry(was, to)); tube.carry(M, Q); if (was) { const b = carry(was, to); w.life?.level((x, z) => { const y = was.sag(x, z); return b[1][0] * x + b[1][1] * y + b[1][2] * z + b[1][3] - y; }); }
    if (S.incoming) S.incoming.to.applyMatrix4(M);
    sky.turn(Q); S.spec.sun = { ...S.spec.sun, dir: sky.sunDir.toArray() };
    w.terrain.carry(m); w.terrain.setSun(S.spec.sun.dir); w.water?.carry(m); w.trees?.carry(m); w.near?.carry(m, far); w.towers?.carry(S.pos.x, S.pos.z); w.streets?.carry(m, turned);
    if (w.rocks) { const p = new THREE.Vector3(), x = new THREE.Matrix4(); for (const r of w.rocks.list) { p.set(r.x, r.y, r.z).applyMatrix4(M); r.x = p.x; r.y = p.y; r.z = p.z; if (r.alive) { r.mesh.getMatrixAt(r.i, x); r.mesh.setMatrixAt(r.i, x.setPosition(p)); } } for (const o of w.rocks.meshes) { o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); } }
    for (const b of w.boulders) b.carry(m);
    w.creatures.carry(m, turned); w.life?.carry(m, turned); particles.carry(go); scorches.carry(M); beam.hide(); car.carry(m, Q); trap.carry(M, Q); slow.carry(M, Q);
    for (const k of w.skins) { const u = k.ground.userData.u; if (u.uPhoto) { const q = atHome(S.pos.x, S.pos.z); u.uPhoto.value.x = w.place.ox + q[0] - S.pos.x; u.uPhoto.value.y = w.place.oz + q[1] - S.pos.z; } }
    outing?.carry(M, Q); trophies?.carry(M, Q); reign.carry(M, Q); hand.clear(); descent.reframe(to);
    S.sunTurned += 2 * Math.acos(Math.min(1, Math.abs(Q.w)));
  }

  // ---- the ship, wherever it is --------------------------------------------------------------------------------------------
  // how far it is over the ground, m, and in which direction (radians to the left of where one looks)
  const turn = (x, z) => { const a = Math.atan2(-x, -z) - (car.driving ? car.yaw() : S.yaw); return Math.atan2(Math.sin(a), Math.cos(a)); };   // how far to the left (x, z) from here is
  function shipWay() {
    const s = ship.position, dx = s.x - S.pos.x, dz = s.z - S.pos.z, d = Math.hypot(dx, dz);
    if ((d < 0.05 * S.hf.R && s.y > S.pos.y - S.hf.R) || S.spec.kind === 'gas') return { m: d, left: turn(dx, dz) };
    const u = S.hf.frame.place(s.x, s.y, s.z), l = Math.hypot(...u), t = way(S.hf.frame, placeUnder(S.hf.frame, S.pos.x, S.pos.z), u.map((v) => v / l)); return { m: t.m, left: turn(t.x, t.z) };
  }
  // the measured country round Würzburg: the town one is in, and the way to the others (only in walking distance of the ground)
  function towns() {
    const p = S.world?.place; if (!p?.place.wide || S.back) return null;
    const X = S.pos.x + p.ox, Z = S.pos.z + p.oz; return p.mapped(S.pos.x, S.pos.z) ? { town: townAt(p.place, X, Z), ways: signpost(p.place, X, Z) } : null;
  }
  // the yellow sign at the entrance of a town, once each time one comes from somewhere else
  function townSign() {
    if (S.t < sayEnd && S.town !== undefined) return;
    const t = towns()?.town ?? null; if (S.town === undefined) S.town = t;
    if (t && t !== S.town) { S.town = t; say(`${t}, says the yellow sign.`, 4); }
  }
  const farAs = (m) => (m < 1000 ? `${Math.round(m)} m` : `${m < 1e5 ? (m / 1000).toFixed(1) : Math.round(m / 1000).toLocaleString('en')} km`);
  // ---- the map in the corner (minimap.js) ------------------------------------------------------------------------------------
  // m to its rim: one for walking and one for driving, each as it was last chosen
  const mapR = { walk: 200, drive: 800 }, onFoot = () => (car.driving ? 'drive' : 'walk'), minimap = createMinimap({ tap: () => zoomMap() });
  const mapScale = () => { const all = scalesFor(S.hf.R), r = mapR[onFoot()]; return all.findLast((q) => q <= r) ?? all[0]; };
  const mapOn = () => hud?.mapOn?.() ?? true;
  function zoomMap(r = null) {
    if (!S.active || S.spec.kind === 'gas' || !mapOn()) return false;
    mapR[onFoot()] = r === null ? nextScale(S.hf.R, mapScale()) : scalesFor(S.hf.R).reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a)); return true;
  }
  // What is marked. Who might attack is left out (they would not be much of a surprise), and so is the speed camera:
  // in Germany a device that warns of them must not be used at the wheel (§ 23 StVO).
  let marked = [], markT = 0;
  function mapMarks(dt) {
    if ((markT -= dt) <= 0) {
      markT = 0.25; const kind = { ship: 'ship', rover: 'rover', item: 'item', find: 'find', ruin: 'ruin', visitor: 'visitor', sage: 'folk', demigod: 'folk', flag: 'sight', alien: 'animal', animal: 'animal' };
      marked = things().filter((t) => kind[t.what] && !t.dangerous && t.what !== 'ship').map((t) => ({ what: kind[t.what], name: t.what === 'visitor' || t.what === 'flag' ? t.name : null, p: t.p }));
      if (S.spec.kind !== 'gas') marked.unshift(...tops.list.map((t) => ({ what: 'summit', name: t.name, p: t.cross?.position ?? t })));
      marked.unshift(...(S.world.towers?.marks.list ?? []).map((m) => ({ what: 'sight', name: m.name, p: m })));
      if (S.world.bustle?.market) marked.unshift({ what: 'sight', name: S.world.bustle.market.name, p: S.world.bustle.market });
      if (S.world.port?.at) marked.unshift({ what: 'sight', name: S.world.port.name, p: S.world.port.at });
      marked.unshift(...(towns()?.ways ?? []).map((w) => ({ what: 'town', name: w.name, p: { x: S.pos.x + w.x, z: S.pos.z + w.z } })));
    }
    const out = marked.map(({ what, name, p }) => { const dx = p.x - S.pos.x, dz = p.z - S.pos.z; return { what, name, m: Math.hypot(dx, dz), left: turn(dx, dz) }; });
    if (!S.incoming) out.push({ what: 'ship', ...shipWay() }); return out;
  }
  // the colour or the kinds of the ground at a place of the globe
  const CITY = [0.2, 0.21, 0.24];
  function landAt(u, h) {
    const p = S.world.place, ax = p && S.hf.field.local?.axes, q = ax && inPlace(ax, S.hf.R, u); if (q && p.mapped(q[0] - p.ox, q[1] - p.oz)) return COVERS[p.cover(q[0] - p.ox, q[1] - p.oz)] ?? COVERS[COVER.field];
    return S.spec.kind === 'city' ? CITY : soilAt(u, h);
  }
  function drawMap(dt) {
    if (S.glide || S.lift || !mapOn() || renderer.xr.isPresenting) { minimap.hide(); return; }
    const w = S.world, f = S.hf.frame, { x, z } = S.pos, yaw = car.driving ? car.yaw() : S.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), gas = S.spec.kind === 'gas', local = S.hf.field.local, city = w.towers, ways = w.life?.ways ?? null;
    minimap.update(dt, {
      world: w, field: gas ? null : S.hf.field, frame: f, globe: globe(), u: placeUnder(f, x, z), ahead: placeUnder(f, x + 10 * fx, z + 10 * fz), x, z, lead: S.vel.x ** 2 + S.vel.z ** 2 > 25 ? [fx, fz] : null,
      r: gas ? 200 : mapScale(), skins: () => w.skins.map((k) => ({ id: k.id, colors: k.spec.colors })), land: landAt, look: w.skins.map((k) => k.id).join(), ink: `${w.place?.place.tiles.size}|${!!ways}|${S.tally.buildings}`,
      town: w.place && local ? { place: w.place.place, ways, axes: local.axes, R: S.hf.R } : null, city: city ? { city, where: (a, b) => placeUnder(f, a, b), x, z, dens: S.spec.life?.cityDensity ?? 0.8 } : null,
      deck: gas ? { m: Math.hypot(x, z), left: turn(-x, -z), r: PLATFORM_R } : null, marks: () => mapMarks(0.03), back: gas ? `#${new THREE.Color().fromArray(S.spec.colors.ground).multiplyScalar(0.45).getHexString()}` : '#1b212c',
    });
  }
  // ---- summits (summits.js) --------------------------------------------------------------------------------------------------
  // Once a second: which are near, a cross on each, and who has just arrived on one. One square is searched at a time.
  const tops = { at: null, todo: [], list: [], near: null, been: new Set() };
  const fell = (t) => { t.cross?.removeFromParent(); t.cross?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); t.cross = null; };
  function clearTops() { tops.list.forEach(fell); tops.at = tops.near = null; tops.todo = []; tops.list = []; tops.been.clear(); }
  function topsNear() {
    const f = S.hf.frame, field = S.hf.field, u = placeUnder(f, S.pos.x, S.pos.z), away = (v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) * S.hf.R;
    if (!tops.at || away(tops.at) > 1500) {
      tops.at = u; const p = field.local?.weight(u) > 0.5 ? field.local.place : null, ax = p && field.local.axes;
      const known = p ? (p.peaks ?? []).map((q) => ({ ...q, id: q.name, page: q.name.length % 12, u: unitOf(ax.c.map((c, k) => c + (q.x * ax.e[k] - q.y * ax.s[k]) / S.hf.R)) })) : null;
      const keep = known ?? squaresNear(u, S.hf.R, 9000), ids = new Set(keep.map((q) => q.id ?? q.slice(0, 3).join('/')));
      tops.list.filter((t) => !ids.has(t.id)).forEach(fell); tops.list = tops.list.filter((t) => ids.has(t.id)); const have = new Set(tops.list.map((t) => t.id));
      if (known) { tops.list.push(...known.filter((q) => !have.has(q.id))); tops.todo = []; } else tops.todo = keep.filter((q) => !have.has(q.slice(0, 3).join('/')));
    }
    const q = tops.todo.shift(); if (q) { const t = summitIn(field, q[0], q[1], q[2]); if (t) tops.list.push(t); }
    tops.near = null;
    for (const t of tops.list) {
      t.d = away(t.u); const [x, , z] = f.at(t.u); t.x = x; t.z = z; if (!tops.near || t.d < tops.near.d) tops.near = t;
      if (t.d < 4000 && !t.cross) t.cross = createCross(); if (!t.cross) continue;
      t.cross.visible = t.d < 6000; if (!t.cross.parent) { S.world.group.add(t.cross); } t.cross.position.set(x, S.hf.H(x, z) - 0.05, z);
    }
    const t = tops.near; if (!t || t.d > 7 || tops.been.has(t.id)) return;
    tops.been.add(t.id); say(summitText(S.spec, t), 11); S.events.push({ type: 'summit', name: t.name, heightM: Math.round(t.m), invented: !!t.made });
  }
  const unitOf = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const heightHere = () => S.hf.H(S.pos.x, S.pos.z) - S.hf.frame.sag(S.pos.x, S.pos.z);
  function summitWay() {
    const t = tops.near; if (!t || S.spec.kind === 'gas') return null;
    const a = Math.atan2(-(t.x - S.pos.x), -(t.z - S.pos.z)) - (car.driving ? car.yaw() : S.yaw); return { name: t.name, invented: !!t.made, heightM: Math.round(t.m), distM: Math.round(t.d), left: Math.atan2(Math.sin(a), Math.cos(a)), x: t.x, z: t.z };
  }

  // S.far: what has been said already
  function milestones(m) {
    const half = Math.PI * S.hf.R; if (S.spec.kind === 'gas' || S.incoming) return;
    if (S.far < 2 && m > 0.95 * half) { S.far = 2; say('The far side of the world. You could not be further from the ship, and every direction is the way back.', 6); }
    else if (S.far < 1 && m > Math.min(10000, 0.3 * half)) { S.far = 1; say(`Your suit's tether to the ship maxed out at ${farAs(m)} and has quietly let go. Mission control prefers you within shouting distance. B calls the ship.`, 6); }
  }
  // level, dry and free ground close by: where the ship stands on it, or null
  function parking() {
    let best = null, score = 0.35;
    const rocks = rocksOf(S.world).filter((r) => r.alive && r.s > 0.35), H = S.hf.H, town_ = S.world.town;
    for (let k = 0; k < 90; k++) {
      const a = S.yaw + (k % 2 ? -1 : 1) * (0.25 + k * 0.035), e = 24 + (k * 7) % 26, x = S.pos.x - Math.sin(a) * e, z = S.pos.z - Math.cos(a) * e, h = H(x, z); if (h < waterAt(x, z) + 0.4) continue;
      const near = (o, r) => Math.hypot(o.x - x, o.z - z) < r; if (rocks.some((r) => near(r, r.s + 3)) || S.world.trees?.list.some((t) => near(t, 5)) || car.dist({ x, z }) < 7 || (S.world.towers && !(S.world.towers.free(x, z, 5) && S.world.towers.edge(x, z) > 24)) || (town_ && town.solids(x, z, 7).length)) continue;
      const lean = Math.max(...[[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].map(([p, q]) => Math.abs(H(x + p, z + q) - h))) / 2.5; if (lean < score) { score = lean; best = [x, h, z]; if (lean < 0.06) break; }
    }
    return best && new THREE.Vector3(best[0], Math.max(...[[2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].map(([p, q]) => H(best[0] + p, best[2] + q))) - 0.02, best[2]);
  }
  // it comes by itself and lands close by
  function callShip() {
    if (!S.active || S.lift || S.glide || S.incoming) return false;
    if (S.spec.kind === 'gas') { sayOnce('shiphere', 'The ship stays put: this platform has one parking space.', 3, 4); return false; }
    const d = shipWay().m; if (d < 40) { sayOnce('shiphere', 'The ship is right here. It is the one with the engines.', 2.5, 3); return false; }
    const to = parking();
    if (!to) { sayOnce('shipno', 'The ship finds nowhere level and dry to land here. Try a little further on.', 4, 4); return false; }
    outing?.on && expedition.called();
    say(`You press the remote. ${farAs(d)} away, two lights blink, and the ship is on its way.`, 5);
    S.incoming = { t: 0, T: 7, to, high: Math.min(600, 0.05 * S.hf.R) }; ship.position.copy(S.incoming.to); ship.position.y += S.incoming.high; ship.quaternion.setFromEuler(new THREE.Euler(0, S.yaw + 0.6, 0)); ship.visible = true; car.again();
    return { distM: Math.round(d), seconds: S.incoming.T };
  }
  function landShip(dt) {
    const c = S.incoming; if (!c) return; c.t += dt; const k = Math.min(1, c.t / c.T), up = c.high * (1 - k) ** 2.4; ship.position.copy(c.to); ship.position.y += up;
    if (up < 14 && Math.random() < dt * 30) { const a = Math.random() * 6.28, g = new THREE.Color().fromArray(S.spec.colors.ground); puff(new THREE.Vector3(c.to.x + Math.cos(a) * 2, c.to.y + 0.3, c.to.z + Math.sin(a) * 2), [g, g.clone().multiplyScalar(0.7)], 14, 5, 2, 0.2); }
    if (!c.near && up < 60) { c.near = true; scare(c.to, 45); }
    if (k >= 1) { S.incoming = null; car.again(); S.fresh = null; say('The ship has landed. It found the parking space by itself and will not stop talking about it.', 5); updatePanel(true); }
  }

  function buildRocks(world, spec, R, anchors) {
    const cfg = { rock: [170, 1.0], desert: [150, 0.8], ice: [70, 1.2], lava: [120, 0.9], terran: [40, 0.8], ocean: [10, 0.6] }[spec.kind];
    if (!cfg) return;
    const n = Math.round(cfg[0] * (LOW ? 0.55 : 1.3 * (ZONES[spec.site?.zone]?.stones ?? 1))), { geos, mat } = world.skins[0].stones, nv = geos.length, meshes = [];
    for (let k = 0; k < nv; k++) {
      const m = new THREE.InstancedMesh(geos[k], mat, n);
      m.count = 0; m.castShadow = SHADOWS; m.receiveShadow = SHADOWS;
      meshes.push(m);
    }
    const list = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let x, z, tries = 0;
      do {
        const a = R() * Math.PI * 2, d = 6 + Math.pow(R(), 0.7) * (i < n * 0.8 ? 250 : 1200);
        x = Math.cos(a) * d; z = Math.sin(a) * d; tries++;
      } while (tries < 10 && (Math.hypot(x, z) < 5 || anchors.some(([ax, az]) => Math.hypot(x - ax, z - az) < 4)
        || S.hf.H(x, z) < waterAt(x, z) + 0.3));
      const s = cfg[1] * (0.15 + Math.pow(R(), 3) * 2.6) * (Math.hypot(x, z) > 300 ? 3 : 1);
      const y = S.hf.H(x, z) - s * 0.25;
      q.setFromEuler(new THREE.Euler(R() * 0.5, R() * 6.28, R() * 0.5));
      const mesh = meshes[i % nv], j = mesh.count++;
      mesh.setMatrixAt(j, m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s * (0.8 + 0.4 * R()), s, s * (0.8 + 0.4 * R()))));
      const k = (0.75 + 0.35 * R()) * (0.45 + 0.55 * world.terrain.shadeAt(x, z));
      mesh.setColorAt(j, col.setRGB(k, k, k));
      list.push({ x, y, z, s, alive: true, i: j, mesh });
    }
    for (const m of meshes) { m.computeBoundingSphere(); m.userData.shared = true; world.group.add(m); }
    world.rocks = { meshes, list };
  }

  // Is (x, z) a spot where plants can grow? Returns the ground height there, or null.
  function fertile(x, z, minAbove = 0.6) {
    const lies = coverAt(x, z); if (lies === COVER.water || lies === COVER.ice || (lies === COVER.other && !S.world.place.place.houses.length) || (lies !== null && builtAt(x, z))) return null;
    const h = S.hf.H(x, z), w = S.hf.water === null ? null : waterAt(x, z);
    if (w !== null && h < w + minAbove) return null;
    if (S.world.life && !S.back && S.world.life.paved(x, z)) return null;
    if (h - S.hf.frame.sag(x, z) > 0.75 * (S.spec.site?.snowM ?? 2600)) return null;       // above the tree line
    const e = 1.5, sl = Math.hypot(S.hf.H(x + e, z) - h, S.hf.H(x, z + e) - h) / e;
    return sl > 0.55 ? null : h;
  }

  // the measured ground round a real place knows what grows where (createTown, placeAt: metres from where one started)
  const coverAt = (x, z) => { const p = S.world?.place; if (!p) return null; const q = atHome(x, z); return p.mapped(q[0], q[1]) ? p.cover(q[0], q[1]) : null; };
  const yard = (x, z) => { const p = S.world?.place; if (!p?.place.houses.length) return null; const q = atHome(x, z); return yardAt(p.place, q[0] + p.ox, q[1] + p.oz); };
  const builtAt = (x, z) => { const q = atHome(x, z); return S.world.place.built(q[0], q[1]); };
  // the trees and hedges on the map round (x, z), and orchards, whose trees stand in rows
  function planted(x, z, reach) {
    const p = S.world.place, { land } = p.place, q = atHome(x, z), X = q[0] + p.ox, Z = q[1] + p.oz, out = [], box = [X - reach, Z - reach, X + reach, Z + reach];
    const add = (tx, tz, name, high, scale, far) => {
      let a = tx - p.ox, b = tz - p.oz; if (S.there) { const v = tmpH.set(a, S.home.sag(a, b), b).applyMatrix4(S.there); a = v.x; b = v.z; }
      out.push({ x: a, z: b, name, high, scale, far, seed: Math.abs(Math.round(tx * 4) * 7919 + Math.round(tz * 4)) % 2147483647 });
    };
    for (const t of land.plants(...box)) { const d = dice(t.x, t.z); add(t.x, t.z, t.kind === PLANT.hedge ? 'bush' : t.kind === PLANT.needles ? 'conifer' : t.kind === PLANT.fruit ? 'oak' : d < 0.45 ? 'ash' : d < 0.86 ? 'oak' : 'birch', t.high, t.kind === PLANT.hedge ? 0.8 : t.kind === PLANT.fruit ? 0.42 : 0.72); }
    land.rows(LAND.orchard, ...box, 8, 8, (tx, tz) => { if (dice(tx, tz) < 0.85) add(tx + dice(tz, tx) - 0.5, tz + dice(tx + 9, tz) - 0.5, 'oak', 0, 0.36); });
    if (!LOW) plantsIn(p.place, ...box, (t) => { const q = treeOf(t, dice(t.x, t.z), HIGH); add(t.x, t.z, q.name, q.high, q.scale, q.far); });
    return out;
  }
  // rows of vines and fields, but not on the ways through them, at the ship, or where the wine tasting is (life.js)
  function plantRows(world, spec) {
    const p = spec.place, s = p.place.start, tx = s.x - p.ox, tz = -s.y - p.oz;
    const o = {
      at: p, H: S.hf.H, windK: windStrength(spec), ground: world.terrain.mesh.material.userData.u, cloudU, reach: HIGH ? 520 : 330, shadows: SHADOWS,
      free: (x, z) => !p.built(x, z) && Math.hypot(x - tx, z - tz) > 19 && Math.hypot(x - ship.position.x, z - ship.position.z) > 9 && !world.life?.paved(x, z, 1.1) && H0(x, z) > p.water + 1,
    };
    world.planted = [createVines({ ...o, leaf: world.trees.leaf.clone().multiply(new THREE.Color(1.25, 1.2, 0.8)) }), createCrops({ ...o, colour: (X, Z) => pictureAt(p.place, X, Z) })];
    if (p.place.plots) world.planted.push(world.fences = createGardens({ ...o, high: HIGH, leaf: world.trees.leaf, free: (x, z) => Math.hypot(x - tx, z - tz) > 19 && Math.hypot(x - ship.position.x, z - ship.position.z) > 9 && !world.life?.paved(x, z, 0.1, false) && H0(x, z) > p.water + 0.5 }));
    // the picture of the wider country may come after the first fields: then those without a colour are planted, too
    const late = p.place.wide?.photo, crops = world.planted[1]; late?.then((img) => { if (img && S.world === world) { crops.again(); world.near?.refresh(); } });
    for (const r of world.planted) { world.group.add(r.group); r.setDensity(DETAIL_STEPS[S.detail].cover); }
  }
  const gardenMapped = (x, z) => { if (LOW) return false; const p = S.world.place, q = atHome(x, z); return gardened(p.place, q[0] + p.ox, q[1] + p.oz); };
  // more of the gardens have arrived: their trees, drives and fences
  function moreGardens(w) {
    const { place, ox, oz } = w.place, had = w.plots; if (LOW || place.gardens.size === had.size) return; w.plots = new Set(place.gardens.keys()); const T = place.plots.tileM, key = (x, z) => `${Math.floor(x / T)},${Math.floor(z / T)}`;
    w.trees?.again((x, z) => [-180, 180].some((a) => [-180, 180].some((b) => { const k = key(x + ox + a, z + oz + b); return w.plots.has(k) && !had.has(k); })));
    w.fences?.again(); w.life?.paving?.again(); w.near?.refresh();
  }
  const H0 = (x, z) => S.world.place.height(x, z);
  const cropAt = (x, z) => { const p = S.world.place, q = atHome(x, z), c = pictureAt(p.place, q[0] + p.ox, q[1] + p.oz); return c && cropOf(...c); };
  function buildTrees(world, spec) {
    const isOcean = spec.kind === 'ocean', count = isOcean ? (LOW ? 200 : 2600) : Math.round(LOW ? 330 : 420 * 22);
    const trees = createForest({
      spec, hf: S.hf, low: LOW, count, windK: windStrength(spec), at: [S.pos.x, S.pos.z],
      ...(!LOW && { ground: world.terrain.mesh.material.userData.u, cloudU, shade: world.terrain.shadeAt }),
      // where the land-cover map has woods; elsewhere a tree here and there, more of them in gardens
      woods: (x, z, name) => { const c = coverAt(x, z), y = yard(x, z); return y === 'garden' && gardenMapped(x, z) ? 0 : y === 'paved' ? (name === 'bush' ? 0 : 0.035) : y === 'garden' ? (name === 'bush' ? 0.5 : name === 'conifer' ? 0.09 : 0.2) : c === null ? null : { [COVER.trees]: 1, [COVER.town]: 0.09, [COVER.shrubs]: name === 'bush' ? 0.5 : 0.03, [COVER.meadow]: 0.012, [COVER.vines]: 0, [COVER.orchard]: 0 }[c] ?? (world.place.place.houses.length ? 0.004 : 0); },
      planted: world.place?.place.land ? planted : null,
      placeOk(x, z, known = false) {
        if (Math.hypot(x - ship.position.x, z - ship.position.z) < 12) return null;
        const y = fertile(x, z, isOcean ? 2.2 : 0.6); return y !== null && (known || dice(x, z) < greenAt(x, z, y)) ? y : null;
      },
    });
    for (const m of trees.meshes) world.group.add(m);
    world.trees = trees; if (world.place) world.plots = new Set(world.place.place.gardens.keys()); trees.setDensity?.(DETAIL_STEPS[S.detail].cover);
  }

  // Wind sway scales with air density (none in vacuum, a gentle breeze on Earth, more on thick worlds).
  function windStrength(spec) { return Math.min(1.6, Math.sqrt(Math.max(0, spec.pressureBar)) * 0.9); }

  // green in the satellite's picture: banks, verges and parks inside a town that no map calls a garden
  const looksGreen = (x, z) => { const p = S.world.place, q = atHome(x, z), c = p.place.houses.length ? pictureAt(p.place, q[0] + p.ox, q[1] + p.oz) : null; return !!c && c[1] > c[0] && c[1] > c[2]; };
  // most lawns are mown, and so is the green between the houses
  const mownAt = (x, z) => { const y = yard(x, z); return y === 'garden' ? gardenMapped(x, z) && noise(x / 11, z / 11, 23) < 0.72 : coverAt(x, z) === COVER.town; };
  // what lies or grows on one kind of ground close by. n: 0 the kind one landed on, 1 the one it passes into
  const LIVING = ['terran', 'place', 'ocean'], BARREN = ['rock', 'desert', 'ice', 'lava'];
  function buildNear(world) {
    if (LOW) return;
    const one = (n) => (x, z) => {
      const k = world.skins.find((s) => s.slot === n), spec = k?.spec; if (!k || yard(x, z) === 'paved' || (coverAt(x, z) === COVER.town && yard(x, z) !== 'garden' && !looksGreen(x, z)) || Math.hypot(x - ship.position.x, z - ship.position.z) < 2.6) return null;
      if (world.planted && coverAt(x, z) === COVER.field && cropAt(x, z) !== null) return null;            // (no grass in the corn)
      const share = shareOf(k, x, z); if (share < 1 && share < 0.15 + 0.7 * (0.5 + 0.5 * noise(x / 9, z / 9, 5))) return null;
      return LIVING.includes(k.id) ? fertile(x, z, spec.kind === 'ocean' ? 2.8 : 0.9) : S.hf.H(x, z) < waterAt(x, z) - 0.5 ? null : S.hf.H(x, z);
    };
    world.near = createNearMap(S.hf.H, one(0), world.terrain.shadeAt, one(1), world.place ? mownAt : undefined);
  }
  function buildGroundCover(world, skin) {
    const living = LIVING.includes(skin.id), spec = skin.spec; if (LOW || !(living || BARREN.includes(skin.id))) return;
    const second = skin.slot === 1, near = world.near;
    const gc = living ? createGrass({ spec, near, second, ground: skin.ground.userData.u, windK: windStrength(spec), cloudU })
      : createStones({ spec, near, second, rockU: skin.stones.u, cloudU, count: Math.round(9000 * (ZONES[spec.site?.zone]?.stones ?? 1)), dens: { desert: 0.8, rock: 0.9, lava: 0.9, ice: 0.45 }[skin.id] });
    gc.mesh.traverse((o) => { o.receiveShadow = SHADOWS; });
    gc.setDensity(DETAIL_STEPS[S.detail].cover);
    world.group.add(gc.mesh);
    skin.cover = gc;
  }

  // a round thing of radius r, pushed out of a building
  function outOf(b, p, r) {
    const dx = p.x - b.x, dz = p.z - b.z, x = b.c * dx + b.s * dz, z = -b.s * dx + b.c * dz, X = b.w / 2 + r - Math.abs(x), Z = b.d / 2 + r - Math.abs(z); if (X <= 0 || Z <= 0) return;
    if (X < Z) { const m = X * Math.sign(x || 1); p.x += b.c * m; p.z += b.s * m; } else { const m = Z * Math.sign(z || 1); p.x -= b.s * m; p.z += b.c * m; }
  }
  function* buildCity(world, spec, now) {
    const city = createCity({ spec, hf: S.hf, low: LOW, atmoU, shadows: SHADOWS, walls: LOW ? null : wallTextures(renderer, 'city') }), { map } = city, more = { map, hf: S.hf, low: LOW, shadows: SHADOWS }; world.towers = city; world.group.add(city.group);
    planOf(S.hf.field).update(S.hf.frame, S.pos.x, S.pos.z);
    for (const _ of city.build(S.pos.x, S.pos.z)) if (!now) yield;
    world.air = createAirTraffic({ ...more, seed: spec.seed }); world.signs = createSigns({ ...more, city }); world.group.add(world.air.group, world.signs.group); yield;
    world.port = createPort({ spec, hf: S.hf, low: LOW, shadows: SHADOWS, atmoU, cloudU, flights: () => hud?.departures?.() ?? [] }); world.group.add(world.port.group); yield;
    world.streets = createStreets({ ...more, dens: spec.life?.cityDensity ?? 0.8, blocked: (b, x, z) => city.blocked(b, x, z, 3), deck: city.deck, walls: (p, r) => { for (const b of city.list) if (b.alive && Math.abs(b.x - p.x) + Math.abs(b.z - p.z) < 130) outOf(b, p, r); } }); world.streets.lay(S.pos.x, S.pos.z); world.group.add(world.streets.group); yield;
    { const kin = spec.species ? { ...spec, seed: spec.species.seed ?? spec.seed, colors: spec.species.colors ?? spec.colors } : spec; world.bustle = createBustle({ kin, local: peopleOf(spec).id, city, hf: S.hf, low: LOW, lean: LEAN, shadows: SHADOWS, atmoU, cloudU }); world.group.add(world.bustle.group); } yield;
    furnish(world); yield;
  }
  // What goes with the borough one is in: the plaza's lamps, planters and benches (the paving is in the terrain shader),
  // trees along the boulevards, the traffic round about. Again whenever the frame or the borough changes.
  function furnish(world) {
    const city = world.towers, b = city.borough, { map } = city, all = map.near(S.pos.x, S.pos.z, 9000), spec = S.spec; world.fitted = { b, frame: S.hf.frame, version: city.version };
    world.air.update(all); world.signs.update(all, S.pos.x, S.pos.z); world.port.update(city.port.near(S.pos.x, S.pos.z, 7000));
    if (world.plaza?.userData.b === b) { const [x, z] = map.put(b, 0, 0); world.plaza.position.set(x, S.hf.H(x, z), z); }
    else {
      if (world.plaza) { world.plaza.removeFromParent(); world.plaza.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
      const [x, z] = map.put(b, 0, 0), y = S.hf.H(x, z), plaza = world.plaza = createPlaza((a, c) => S.hf.H(x + a, z + c) - y, LOW, spec); plaza.position.set(x, y, z); plaza.userData.b = b;
      plaza.traverse((o) => { if (o.isMesh) { o.castShadow = SHADOWS && !o.userData.noShadow; o.receiveShadow = SHADOWS; } }); world.group.add(plaza);
    }
    if (LOW) return;
    if (world.planting) { world.planting.group.removeFromParent(); world.planting.dispose(); }
    const T = rng(b.seed + 808), spots = { bush: [], ash: [], birch: [] }, put = (list, lx, lz, k, up = 0) => { const [x, z] = map.put(b, lx, lz); list.push([x, S.hf.H(x, z) + up, z, k]); }, [ox, oz] = map.put(b, 0, 0);
    for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * Math.PI * 2; for (let k = 0; k < 3; k++) { const x = ox + Math.cos(a) * 26 + (T() - 0.5) * 1.5, z = oz + Math.sin(a) * 26 + (T() - 0.5) * 1.5; spots.bush.push([x, S.hf.H(x, z) + 0.45, z, 0.7 + 0.35 * T()]); } }
    const ways = map.boroughs.links(b), clear = (x, z) => ways.every((l) => l.dir[0] * x + l.dir[1] * z < 0 || Math.abs(l.dir[0] * z - l.dir[1] * x) > 14);
    for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * Math.PI * 2, x = Math.cos(a) * 43, z = Math.sin(a) * 43; if (clear(x, z)) put(spots.ash, x, z, 0.5 + 0.12 * T()); }
    ways.forEach((l, i) => { for (let d = 58; d < 430; d += 14) for (const o of [-10.8, 10.8]) { const k = 0.5 + 0.2 * T(); if (T() < 0.93) put(spots[i % 2 ? 'birch' : 'ash'], l.dir[0] * d - l.dir[1] * o, l.dir[1] * d + l.dir[0] * o, k); } });
    world.planting = createPlanting({ seed: b.seed, leaf: new THREE.Color(0.1, 0.15, 0.045), windK: windStrength(spec), ground: world.terrain.mesh.material.userData.u, cloudU, spots }); world.group.add(world.planting.group);
  }

  // ---- the lift beside a landmark, and out of the canal again ----------------------------------------------------------
  // what E would do here: { to: [x, y, z], up, text } or null
  function ride() {
    const city = S.world?.towers; if (!city || S.ride || car.driving) return null; const p = S.pos, m = city.marks.list.find((q) => Math.hypot(p.x - q.lift.x, p.z - q.lift.z) < 4.5);
    if (m && Math.abs(p.y - m.lift.y) < 6) return { m, up: true, x: m.lift.x, z: m.lift.z, to: m.lift.top, hint: `E: take the lift up the ${m.name}` };
    if (m && Math.abs(p.y - m.lift.top) < 2) return { m, x: m.lift.x, z: m.lift.z, to: m.lift.y, hint: 'E: take the lift down' };
    const w = city.map.where(p.x, p.z); if (w.edge < 4 && p.y < S.hf.frame.sag(p.x, p.z) + 12) { return { x: p.x, z: p.z, canal: true, to: w.b.level + S.hf.frame.sag(p.x, p.z) + 9, hint: 'E: call the canal rescue' }; }
    return null;
  }
  function takeLift() {
    const r = ride(); if (!r) return false; const p = S.pos; S.vel.set(0, 0, 0); S.dive = 0; S.ride = { ...r, from: p.clone(), t: 0, T: Math.max(4, Math.abs(r.to - p.y) / 24) };
    if (r.canal) { const [x, z] = S.world.towers.rim(p.x, p.z); S.ride.end = { x, z }; say(`The Order's canal rescue has you by the collar. You are number ${(41000 + Math.floor(Math.random() * 900)).toLocaleString('en')} this year. Most of them were also “only looking”.`, 7); }
    else say(pick(r.up ? TX.LIFT_UP : TX.LIFT_DOWN), 6);
    S.events.push({ type: 'lift', to: r.canal ? 'rim' : r.up ? 'platform' : 'plaza' }); return true;
  }
  // ---- the spaceport (port-visit.js) ---------------------------------------------------------------------------------------
  const visit = createPortVisit({ S, say, sayOnce, departures: () => hud?.departures?.() ?? [], board: () => hud?.board?.(), changed: () => updatePanel(true), turn });
  function rideOn(dt) {
    const r = S.ride, p = S.pos, c = S.world.towers.marks.cabin; r.t += dt; const k = smooth(0, 1, r.t / r.T), in_ = smooth(0, 0.8, r.t); p.y = r.from.y + (r.to - r.from.y) * k;
    if (r.canal) { const e = smooth(0.8, 1, r.t / r.T); p.x = r.from.x + (r.end.x - r.from.x) * e; p.z = r.from.z + (r.end.z - r.from.z) * e; } else { p.x = r.from.x + (r.x - r.from.x) * in_; p.z = r.from.z + (r.z - r.from.z) * in_; }
    S.vel.set(0, 0, 0); S.grounded = true; c.visible = true; c.position.set(p.x, p.y, p.z); if (r.t < r.T) return; S.ride = null; c.visible = false; p.y = r.canal ? floorAt(p.x, p.z) : r.to; S.grounded = true;
  }

  function disposeWorld() {
    const w = S.world;
    if (!w) return;
    scene.remove(w.group); for (const k of [...w.skins ?? []]) dropSkin(w, k);
    w.group.traverse((o) => {
      if (o.userData.shared) return;
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
    if (car.here) car.leave();
    tube.forget(); clearTops(); outing?.leave(); trophies?.clear(); others?.clear(); trap.stop(); slow.stop(null); slowView?.free(); ship.visible = false; S.items = [];
    w.terrain?.dispose(); w.water?.dispose(); w.creatures?.dispose(); w.trees?.dispose(); w.planted?.forEach((r) => r.dispose()); w.near?.dispose(); w.town?.dispose(); w.life?.dispose(); w.towers?.dispose(); w.air?.dispose(); w.streets?.dispose(); w.bustle?.dispose(); w.signs?.dispose(); w.port?.dispose(); w.planting?.dispose(); S.ride = null;
    S.world = S.mind = S.folk = null;
  }

  // On foot at once: the whole site is built before the next picture.
  function enter(spec) {
    const t0 = performance.now();
    if (!spec.ground || spec.ground.planet !== descent.planet) descent.close();
    setAir(spec);
    for (const _ of buildSite(true));
    arrive();
    return (S.enterMs = performance.now() - t0);
  }

  // The air, the sky and the light over a place, and the view of the ground from there. later: the clouds' panorama is
  // painted bit by bit (clouds.more)
  function setAir(spec, later = false) {
    if (S.world) disposeWorld(); S.glass = false; S.turning = null;
    spec = S.spec = { ...spec, clear: S.clear, colors: colorsFor(spec), g: Math.max(1e-4, spec.g || 9.81), pressureBar: spec.pressureBar || 0 };
    S.hf = heightField(spec); S.home = S.hf.frame; S.back = null; S.origin = [0, 0]; S.sunTurned = 0; S.lean = null; S.incoming = null; S.fresh = null; S.asked = null;
    S.atm = atmosphereParams(spec); S.air = 1; waysFor(spec);
    sky.setup(spec, spec.colors);
    atmoU.uEye.value.set(0, 1, 0, 0); atmoU.uRp.value = S.hf.R;
    // fog (aerial perspective) only where there is real air
    const p = spec.pressureBar;
    if (!POST && spec.colors.sky && p > 0.001) {
      let dens = 2.2e-5 + 3.5e-5 * Math.sqrt(Math.min(p, 1)) + 1.2e-4 * Math.min(1, Math.max(0, p - 1) / 60);
      if (spec.kind === 'desert') dens *= 1.6;
      if (spec.kind === 'city') dens *= 1.5;
      if (spec.kind === 'gas') dens *= 0.8;
      scene.fog = new THREE.FogExp2(0x000000, dens); S.fogDensity = dens;
    } else scene.fog = null;
    S.t = 0; sayEnd = 0; S.breath = S.grow = S.soil = S.soilLit = null;
    resize();
    applyLight();
    clouds?.setup(spec, S.atm, 0, later);
    buildEnvironment();
  }

  // ---- a world that changes while one stands on it (Mars, src/solar/terraform.js) -----------------------------------------
  // The air first: k: 0..1 on the way to what `to` (a spec like this one) says
  function breathe(to, k) {
    if (!S.active) return; if (S.breath?.goal !== to) S.breath = null; const from = S.breath ??= { goal: to, atm: S.atm, p: S.spec.pressureBar, T: S.spec.tempK, to: atmosphereParams({ ...to, airKind: to.kind }) };
    S.atm = mixAtmosphere(from.atm, from.to, k); S.spec = { ...S.spec, pressureBar: from.p + (to.pressureBar - from.p) * k, tempK: from.T + (to.tempK - from.T) * k };
    if (k >= 1) { S.breath = null; clouds?.setup(S.spec, S.atm); buildEnvironment(); }
  }
  // Then the ground, once it has been built anew: from bare soil of a colour to what grows there now, and water coming in
  // from `water` metres lower
  function sprout({ soil, water = 0, seconds = 10 }) {
    const w = S.world; if (!w?.terrain) return; const c = new THREE.Color().fromArray(LOW ? soil : natural(soil));
    S.grow = { t: 0, T: seconds, w, water, tint: w.skins.filter((k) => LIVING.includes(k.id)).flatMap((k) => { const u = k.ground.userData.u; return [u.uC1.value, u.uC2.value].map((v) => [v, c.clone().multiplyScalar(0.9), v.clone()]); }) }; grow(0);
  }
  function grow(dt) {
    const g = S.grow; if (!g) return; if (g.w !== S.world) { S.grow = null; return; }
    g.t += dt; const k = smooth(0, 1, g.t / g.T), full = DETAIL_STEPS[S.detail].cover, late = smooth(0.35, 1, g.t / g.T);
    for (const [v, a, b] of g.tint) v.lerpColors(a, b, k);
    for (const s of g.w.skins) if (LIVING.includes(s.id)) s.cover?.setDensity(full * k);
    for (const m of g.w.trees?.meshes ?? []) m.visible = late > 0.02; for (const r of g.w.planted ?? []) r.group.visible = late > 0.02; if (late >= 1 || Math.floor(g.t * 4) !== Math.floor((g.t - dt) * 4)) g.w.trees?.setDensity?.(full * late);
    if (g.w.water) g.w.water.mesh.position.y = -g.water * (1 - k);
    if (g.t >= g.T) S.grow = null;
  }

  // Everything that stands and lives at the landing site, piece by piece, so that it can be made during the approach.
  // now: the ground itself at once, too
  function* buildSite(now = false) {
    const spec = S.spec, R = rng(spec.seed * 13 + 5), world = { group: new THREE.Group(), kind: spec.kind, place: spec.place ?? null, skins: [], boulders: [] };
    S.world = world; world.group.visible = now;
    scene.add(world.group);
    const sd = sky.sunDir;
    // Face the most prominent body above the horizon (Jupiter from Io, Earth from the Moon...), else look across the sunlight.
    let face = null, best = 0;
    for (const b of spec.sky?.bodies || []) {
      const d = new THREE.Vector3().fromArray(b.dir).normalize();
      if (d.y > 0.03 && d.y < 0.8 && (b.angularDiameterDeg || 0) > best) { best = b.angularDiameterDeg; face = d; }
    }
    if (face) {
      S.yaw = Math.atan2(-face.x, -face.z);
      S.pitch = Math.min(0.5, Math.max(0, Math.asin(face.y) * 0.75 - 0.05));
    } else {
      S.yaw = Math.atan2(-sd.z, sd.x) + (sd.y < 0 ? 0 : 0.3);
      S.pitch = -0.04;
    }
    if (spec.view) { S.yaw = spec.view.yaw ?? S.yaw; S.pitch = spec.view.pitch ?? S.pitch; }
    const F = new THREE.Vector3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)), Rt = new THREE.Vector3(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    // Ship at the origin, player 15 to 18 m away with the ship ~35 deg to the right of the view.
    // (where there is a view, ship and rover stand aside)
    const aside = spec.place && spec.view ? 1.35 : 0.45;
    const D = F.clone().multiplyScalar(Math.cos(aside)).addScaledVector(Rt, Math.sin(aside));
    // On a gas giant the player starts in the middle of the platform (so the cloud sea is visible past the rail)
    const gas = spec.kind === 'gas';
    const slot = berth(Math.atan2(D.z, D.x)), shipXZ = gas ? new THREE.Vector3(15 * Math.cos(slot), 0, 15 * Math.sin(slot)) : new THREE.Vector3();
    if (gas) { S.pos.set(0, 0, 0); if (visitors?.live.on) { const a = Math.random() * 6.28; S.pos.set(4 * Math.cos(a), 0, 4 * Math.sin(a)); }      // (others begin in the middle, too)
      S.pitch = Math.min(S.pitch, -0.2); } else S.pos.copy(D).multiplyScalar(ship.userData.spec.turn ? -15 : -18);
    const at = (f, r) => [S.pos.x + F.x * f + Rt.x * r, S.pos.z + F.z * f + Rt.z * r];
    const carAt = aside > 1 ? at(8, -8) : at(8.5, -4), anchors = [[shipXZ.x, shipXZ.z], [S.pos.x, S.pos.z], at(3.5, 1.2), carAt];

    // ground / platform
    if (spec.kind === 'gas') {
      world.platform = createPlatform(LOW);
      world.platform.userData.pad.position.set(shipXZ.x, 0.03, shipXZ.z);
      world.group.add(world.platform);
      world.clouds = createClouds(spec, LOW, atmoU);
      world.group.add(world.clouds.group);
      yield;
    } else {
      world.terrain = createTerrain(spec, S.hf, LOW, env, now);
      world.terrain.mesh.receiveShadow = SHADOWS;
      world.group.add(world.terrain.mesh); addSkin(world, spec.place ? 'place' : spec.kind, spec, world.terrain.mesh);
      if (S.hf.water !== null) {
        // deep water: blue-green, nudged towards the sky colour; shallows: the sea floor's colour through clear water
        const sc = new THREE.Color().fromArray(spec.colors.sky || [0.3, 0.4, 0.5]);
        const water = new THREE.Color(0.01, 0.05, 0.08).lerp(sc, 0.12);
        const shallow = new THREE.Color(0.1, 0.32, 0.3).lerp(new THREE.Color().fromArray(spec.colors.ground), 0.25);
        world.water = createWater(spec, S.hf, world.terrain.Rmax, LOW, { water, shallow }, atmoU, cloudU, now);
        world.group.add(world.water.mesh);
      }
      while (!world.terrain.isReady() || world.water?.ready === false) { world.terrain.follow(0, 0, 6); world.water?.follow(0, 0, 3); yield; }
      buildRocks(world, spec, R, anchors);
      yield;
      if (spec.kind === 'terran' || spec.kind === 'ocean') buildTrees(world, spec);
      yield;
      if (spec.kind === 'city') { yield* buildCity(world, spec, now); yield; }
      if (spec.place) { world.town = createTown({ at: spec.place, H: S.hf.H, low: LOW, cloudU, seed: 7, walls: LOW ? null : wallTextures(renderer, 'town'), near: HIGH ? 1400 : 900, far: tube.far }); world.group.add(world.town.group); yield; }
      if (spec.place?.place.roads) { world.roads = createRoads({ at: spec.place, H: S.hf.H, low: LOW, cloudU }); world.group.add(world.roads); yield; }
      if (spec.name === 'Earth') { world.life = createLife({ spec, low: LOW, cloudU, shadows: SHADOWS, site: whereOnEarth, collide: spec.place ? (p, r) => { if (!S.back) S.world.town.collide(p, r); } : null, seed: 11 + Math.floor(Math.random() * 1e6) }); world.group.add(world.life.group); }
      if (spec.place?.place.land && !LOW) { plantRows(world, spec); yield; }
      const wd = world.terrain.mesh.material.userData.u.uWind.value;
      wd.set(Math.cos(hash(1, 2, spec.seed % 100000) * 6.28), Math.sin(hash(1, 2, spec.seed % 100000) * 6.28));
    }
    ship.position.set(shipXZ.x, gas ? 0 : S.hf.H(0, 0) - 0.05, shipXZ.z);
    ship.visible = now;
    ship.rotation.set(0, S.yaw + Math.PI + 0.7 - aside, 0);          // half towards whoever gets out
    ship.userData.hull.color.set(0xffffff);
    S.shipZaps = 0;

    world.creatures = createCreatures({
      spec, H: groundAt, low: LOW, platformR: PLATFORM_R,
      greet: { alien: at(9, -2.5), wise: at(7, -1.5), floater: at(14, 2), ahead: (x, z) => (x - S.pos.x) * F.x + (z - S.pos.z) * F.z > 12 },
      ok: (x, z) => S.hf.H(x, z) > waterAt(x, z) + 0.4 && !(world.towers && world.towers.edge(x, z) < 24),
      atmoU, cloudU, obstacles: obstaclesOf(world), hf: gas ? null : S.hf, mind: () => S.mind, visitor, tell: heard,
    });
    yield;
    world.group.add(world.creatures.group);
    world.creatures.group.traverse((o) => { if (o.isMesh) { o.castShadow = SHADOWS; o.receiveShadow = SHADOWS; } });
    S.sill = gas ? 0 : S.hf.h0;
    if (world.platform) world.platform.traverse((o) => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = SHADOWS; o.receiveShadow = SHADOWS; } });

    // items to pick up here (unless already carried)
    S.items = [];
    for (const id of spec.pickups || []) {
      if (S.inventory.includes(id)) continue;
      const [x, z] = at(3.5, 1.2 + S.items.length * 0.9);
      addItem(id, new THREE.Vector3(x, groundAt(x, z) + 0.3, z), true);
    }

    // player
    S.pos.y = floorAt(S.pos.x, S.pos.z);
    if (spec.kind !== 'gas') { buildNear(world); buildGroundCover(world, world.skins[0]); for (const b of world.boulders) b.update(S.pos.x, S.pos.z); }
    yield;
    car.enter({ spec, hf: S.hf, world, ship, x: carAt[0], z: carAt[1], yaw: S.yaw + 2.2 });
    trap.start(spec.name === 'Mars', spec.earthLightS === undefined ? 750 : spec.earthLightS);      // (750 s: the mean, for the test page)
    S.spawn.copy(S.pos);
    S.vel.set(0, 0, 0); S.grounded = true; S.gEff = spec.g; S.fall = 0; S.flash = 0;
    S.done = new Set(); S.events = []; S.keys.clear(); S.ctrl = null; S.goal = null; S.swimSaid = false; S.far = 0; S.town = undefined; S.look = 0;
    particles.clear(); scorches.clear();

    if (car.here) car.root.visible = now;
  }

  // Out of the ship: from now on one walks. from: the pose of the ship's window, for the camera to come from
  function arrive(from = null, verdict = null) {
    S.active = true; S.hint = ''; S.hintDue = false; S.lift = null;
    ship.visible = !from; S.world.group.visible = true; if (car.here) car.root.visible = true;
    S.glide = from && { t: 0, T: 2.6, pos: from.pos.clone(), quat: from.quat.clone(), fov: from.fov };
    camera.near = 0.05; camera.far = 4e5; camera.fov = from ? from.fov : 70; camera.up.set(0, 1, 0);
    atmoU.uEye.value.set(0, 1, 0, 0); clouds?.more(200); if (clouds) cloudU.uCloudMix.value.z = 1;
    if (scene.fog) scene.fog.density = S.fogDensity;
    sky.group.scale.setScalar(1);
    if (post) { post.uniforms.uFade.value = 1; post.uniforms.uReach.value = 2e5; post.uniforms.uMist.value.w = 0; if (post.volume) post.volume.on = 0; }
    resize();
    outing?.enter(ship.position, { seed: S.spec.seed, kind: S.spec.kind, R: S.hf.R, deck: S.spec.kind === 'gas' ? PLATFORM_R : null });
    if (S.spec.home) trophies?.enter(S.pos, S.yaw); else trophies?.clear();
    S.panel = '';
    updatePanel(true);
    S.later = verdict ? TX.welcome(S.spec) : null; say(verdict ?? TX.welcome(S.spec), 7);
    S.peace = 14; S.woken = null; pets.arrive(); reign.arrive();
    S.folk = S.spec.kind === 'city' ? { before: minds.visit(worldKey()), said: false, met: new Set(), told: 0 } : null; judge();
  }

  // ---- those who hunt (creatures.js) -----------------------------------------------------------------------------------
  const people = () => S.world.creatures.folk;
  // nobody is attacked on the way in or out, at the ship, in the rover, under water or right after the last time
  function visitor() {
    return { safe: !S.active || Boolean(S.glide || S.lift || S.woken || reign.busy || S.incoming || car.driving || S.fall > 0) || S.dive > 0.05 || S.swimming || S.peace > 0 || nearShip(), fx: -Math.sin(S.yaw), fz: -Math.cos(S.yaw) };
  }
  function heard(what, c) {
    const kg = Math.round(c.sp.massKg * c.size ** 3), who = c.sp.name;
    if (what === 'stalk') sayOnce('stalk', c.sp.genome.defends ? `The ${who} has noticed you. It weighs ${kg} kg and you are standing in its living room. Back off slowly.` : c.sp.genome.plan === 'stalker' ? `Something is watching you: ${who}, ${kg} kg, no hobbies. It only comes closer while you look away.` : `You are not alone. ${who}, ${kg} kg, has not had breakfast.`, 5, 25);
    else if (what === 'charge') sayOnce('charge', c.kind === 'wise' ? `${c.name}: “Time is up!” RUN!` : c.mother ? `The ${who} wants its baby back. RUN!` : `The ${who} is coming. RUN! (Or the ship, or the rover, or the laser.)`, 3, 8);
    else if (what === 'miss') sayOnce('miss', c.kind === 'wise' ? `${c.name}: “Hold still, please.”` : 'Snap! That was the air next to you. The air did not survive.', 2.5, 4);
    else if (what === 'warn') { S.folk?.met.add('warned'); if (S.folk) S.folk.said = true; say(pick(people().warn), 6); }
    else if (what === 'kidnap') S.peace = 0;      // that settles it
    else if (what === 'caught') caught(c);
  }
  // no health bar and no game over: it goes dark, and one wakes up at the ship with something to think about
  function caught(c) {
    if (S.woken) return; const kind = c.kind === 'wise' ? 'wise' : c.mother ? 'mother' : c.sp.genome.plan;
    reign.caught(); S.woken = { t: 0, text: pick(kind === 'wise' ? people().caught : CAUGHT[kind] ?? CAUGHT.stalker), by: c }; S.keys.clear(); S.goal = S.ctrl = null; S.vel.set(0, 0, 0);
    S.events.push({ type: 'caught', by: c.name ?? c.sp.name });
  }
  // out of air on an expedition: the same way back, from wherever one is
  function faint() {
    if (S.woken) return; if (car.driving) { car.getOut(); }
    if (S.spec.kind !== 'gas' && !S.incoming && shipWay().m >= 1500) { const to = parking(); if (to) { ship.position.copy(to); ship.visible = true; car.again(); } }
    reign.caught(); S.woken = { t: 0.65, text: S.gasped ?? '', by: null, faint: true }; S.keys.clear(); S.goal = S.ctrl = null; S.vel.set(0, 0, 0);
  }
  function wake(dt) {
    const w = S.woken; if (!w) return; const was = w.t; w.t += dt; S.keys.clear(); S.vel.x = S.vel.z = 0;
    const u = fader.material.uniforms; u.uCol.value.setRGB(0.05 * Math.max(0, 1 - 2 * w.t), 0, 0); u.uA.value = w.t < 1.6 ? THREE.MathUtils.clamp((w.t - 0.35) / 0.3, 0, 1) : Math.max(0, 1 - (w.t - 1.6) / 1.4);
    if (w.t < 0.65 && w.by) { const b = w.by.body, p = b.toWorld(b.P[w.by.sp.rig.head], new THREE.Vector3()), dx = S.pos.x - p.x, dz = S.pos.z - p.z, a = Math.atan2(dx, dz) - S.yaw, k = Math.min(1, dt * 12); S.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * k; S.pitch += (THREE.MathUtils.clamp(Math.atan2(p.y - S.pos.y - EYE, Math.max(0.5, Math.hypot(dx, dz))), -1, 0.8) - S.pitch) * k; }      // one looks it in the eye
    if (was < 0.9 && w.t >= 0.9) {
      // to the ship, if that is within walking distance; otherwise whoever it was has simply gone
      const d = shipWay().m; if (S.spec.kind === 'gas') S.pos.copy(S.spawn);
      else if (d > 11 && d < 1500) { const a = Math.atan2(S.pos.x - ship.position.x, S.pos.z - ship.position.z); for (let k = 0; k < 16; k++) { const b = a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.4, x = ship.position.x + Math.sin(b) * 9.5, z = ship.position.z + Math.cos(b) * 9.5; if (S.hf.H(x, z) > waterAt(x, z) + 0.2) { S.pos.set(x, floorAt(x, z), z); break; } } S.yaw = Math.atan2(S.pos.x - ship.position.x, S.pos.z - ship.position.z) + 2.4; }
      S.grounded = true; S.pitch = 0.5; S.peace = 15; S.world.creatures.scatter(S.pos); say(w.text + (outing?.on && !w.faint && expedition.dropAll() ? ' Your bag is still out there. It had finds in it.' : ''), 9);
    }
    if (w.t > 0.9) S.pitch += (0 - S.pitch) * Math.min(1, dt * 1.2);
    if (w.t > 3) { S.woken = null; u.uA.value = 0; updatePanel(true); }
  }
  // the young one has carried off (pets.js)
  const pets = createPets({ S, say, sayOnce, pick, floor: (x, z) => floorAt(x, z), eye: EYE, changed: () => updatePanel(true), driving: () => car.driving, free: (x, z) => S.spec.kind === 'gas' ? Math.hypot(x, z) < PLATFORM_R - 1 : S.hf.H(x, z) > waterAt(x, z) + 0.2 && !(S.world.towers?.edge?.(x, z) < 1) });

  // ---- what the Lanternfolk remember (minds.js) ----------------------------------------------------------------------
  const worldKey = () => `${S.spec.host ?? ''}/${S.spec.name}`;
  function judge() { S.mind = S.folk ? minds.mood(worldKey()) : null; if (S.mind) { S.mind.driving = !!car.driving; S.mind.rover = car.driving && S.mind.beliefs.some((b) => b.id === 'rovers'); } }
  function deed(what, who, once = false) {       // once: for each of them only once per visit
    if (!S.folk || once && S.folk.met.has(`${what} ${who}`)) return;
    S.folk.met.add(`${what} ${who}`); minds.deed(worldKey(), what, who); judge(); updatePanel(true);
    if (what === 'shot' || what === 'tower' || what === 'rover' || what === 'gentle') comment(what);
  }
  function pushed(c) { deed('rover', c.name, true); }
  function remark(c, text, about, ai = false) { S.events.push({ type: 'remark', name: c.name, text, about, stance: S.mind?.stance ?? 'calm', ...(ai && { ai }) }); return text; }
  // (it only knows the Lanternfolk: server/remarks.js)
  const talks = () => Boolean(voice?.ready && people()?.id === 'lantern');
  // the same from a language model, if the visitor has agreed to that (voice.js): otherwise() has the fixed sentence for when nothing comes
  function aloud(c, event, otherwise = null) {
    if (!S.folk || !talks()) { otherwise?.(); return; }
    const folk = S.folk, w = minds.list().find((x) => x.world === worldKey()), days = folk.before ? Math.min(90, Math.max(0, Math.floor((Date.now() - folk.before.last) / 864e5))) : null;
    voice.remark({ event, name: c.name, stance: S.mind.stance, visits: w?.visits ?? 1, days, deeds: w?.deeds ?? {}, beliefs: S.mind.beliefs.map((b) => b.id) }).then((text) => {
      if (S.folk !== folk || !S.active || !c.alive) return;           // gone in the meantime
      if (!text) { otherwise?.(); return; }
      folk.next = { c, text, event }; if (otherwise) speakUp();
    });
  }
  // (last words and the like are read to the end first)
  function speakUp() {
    const n = S.folk?.next; if (!n) return; S.folk.next = null; if (!n.c.alive) return;
    n.c.speak = 7; say(`${n.c.name} (AI-generated): “${remark(n.c, n.text, n.event, true)}”`, 8);
  }
  // whoever stands nearest has something to say about what just happened, a moment later
  function comment(event, but = null) {
    if (!talks()) return;
    const c = S.world.creatures.list.filter((q) => q.kind === 'wise' && q.alive && q !== but && q.obj.position.distanceTo(S.pos) < 30).sort((a, b) => a.obj.position.distanceTo(S.pos) - b.obj.position.distanceTo(S.pos))[0];
    if (c) aloud(c, event);
  }
  // driving past at walking pace: they notice that too
  function passing() {
    if (!S.folk || !car.driving) return;
    const v = car.info().speedKmh; if (v < 3 || v > 15) return;
    for (const c of S.world.creatures.list) if (c.kind === 'wise' && c.alive && !S.folk.met.has(`rover ${c.name}`) && c.obj.position.distanceTo(S.pos) < 8) deed('gentle', c.name, true);
  }
  function forgotten() { if (S.folk) { S.folk = { before: null, said: false, met: new Set(), told: 0 }; judge(); updatePanel(true); } }

  function leave() {
    if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    descent.close();
    reign.leave();
    car.leave();
    disposeWorld();
    S.active = false; minimap.clear();
    camera.fov = 70;
    scene.fog = null;
    sky.clear();
    S.items = [];
    hud?.setPanel?.('');
  }

  // ---- light & atmosphere --------------------------------------------------------------------------------------------
  // All light colours come from the atmosphere model: the sun after extinction along its air mass, the sky's own
  // radiance as ambient (hemisphere: sky above, sunlit ground below), and for airless worlds the light reflected by
  // big bodies in the sky ("earthshine"). Exposure adapts a little to night, like an eye.
  const skyAdd = new THREE.Color();
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  // An eclipse (eclipse-sky.js). heavens: Sun and Moon in the Earth's axes, or null; u: the place it is seen from
  const eSun = new THREE.Vector3(), eMoon = new THREE.Vector3();
  function setEclipse(heavens, u) {
    const f = S.hf?.frame;
    if (!heavens || !u || !f || sky.state.dead) { if (S.ecl) { S.ecl = S.dimAir = null; atmoU.uUmbHere.value = 0; sky.eclipse(null, null, 0, 0, null); } return null; }
    const e = S.ecl = viewFrom(heavens, u), turn = (v) => [f.bx, f.by, f.bz].map((b) => (b[0] * v[0] + b[1] * v[1] + b[2] * v[2]) * f.R);
    eSun.fromArray(turn(e.sun)).normalize(); eMoon.fromArray(turn(e.moon)).normalize();
    S.sunTurned += eSun.angleTo(sky.sunDir); e.up = eSun.y;
    // 1 in the shadow, 0 from a tenth of the light on. The world is lit as the eye sees it (e.seen), so lamps and corona stay as bright as they are
    const dark = e.dark = Math.min(1, Math.max(0, 1 - Math.log(e.light / DARK) / Math.log(60)));
    sky.eclipse(eSun, eMoon, e.rs, e.rm, { glass: S.glass, corona: (S.glass ? 2.6 : 4) * coronaShown(e), bead: e.total ? 0 : 4 * Math.exp(-(1 - e.share) / 0.004), dark, disc: e.total ? 0 : (0.12 + 0.88 * smooth(0.002, 0.2, e.light)) / e.seen });
    // no sunlight comes down here to make the haze shine round the Sun
    S.dimAir = { ...S.atm, tauMsca: S.atm.tauMsca.clone().multiplyScalar(1 - 0.94 * dark) };
    S.spec.sun = { ...S.spec.sun, dir: eSun.toArray() }; S.world?.terrain?.setSun(S.spec.sun.dir);
    const s = e.shadow; atmoU.uUmbHere.value = s ? Math.max(s.floor, e.light) : 0;
    if (s) {
      const to = turn(s.to), l = Math.hypot(eSun.x, eSun.z) || 1;
      atmoU.uUmb.value.set(to[0], to[2], s.radius, s.fall); atmoU.uUmbAx.value.set(eSun.x / l, eSun.z / l, s.stretch, s.floor);
    }
    return e;
  }
  function face(yaw, pitch, gently) { if (gently) S.turning = { yaw, pitch, at: [S.yaw, S.pitch] }; else { S.yaw = yaw; S.pitch = pitch; S.turning = null; } }
  function turnOn(dt) {
    const t = S.turning; if (!t) return; if (car.driving || S.yaw !== t.at[0] || S.pitch !== t.at[1]) { S.turning = null; return; }
    const a = Math.atan2(Math.sin(t.yaw - S.yaw), Math.cos(t.yaw - S.yaw)), b = t.pitch - S.pitch, k = Math.min(1, dt * 1.1); S.yaw += a * k; S.pitch += b * k; t.at = [S.yaw, S.pitch];
    if (Math.abs(a) + Math.abs(b) < 0.004) S.turning = null;
  }
  // What the ground here throws back up at walls and undersides: the colour it is painted with, not the one of the globe's picture;
  // between the houses of an old centre it is setts, half of them in the shade
  const SETTS = [0.115, 0.108, 0.1];
  function soilHere() {
    const { colors, kind } = S.spec, c = colors.ground; if (LOW || kind === 'gas') return c.slice();
    if (S.world?.place && yard(S.pos.x, S.pos.z) === 'paved') return SETTS.slice();
    const k = natural(c) === c ? 1 : ALBEDO[kind] ?? 0.8; return natural(c).map((v) => v * k);
  }
  // once a second: into a town or out of it. The picture of the surroundings is only made anew when one could see the difference
  function soilNow() {
    if (LOW || LEAN || !S.soil) return; const to = soilHere(); let off = 0; for (let c = 0; c < 3; c++) { S.soil[c] += (to[c] - S.soil[c]) * 0.35; off = Math.max(off, Math.abs(S.soil[c] - (S.soilLit?.[c] ?? S.soil[c]))); }
    if (!S.soilLit) S.soilLit = S.soil.slice(); else if (off > 0.02) { S.soilLit = S.soil.slice(); buildEnvironment(); }
  }
  // In the dark: the ship's landing light, bright enough for the height one is at, later its floodlight over the landing site;
  // and a small lamp on the helmet, where no other light is near. All of it goes on and off by itself
  const flood = { at: new THREE.Vector3(), dir: new THREE.Vector3(), rim: 0.45, power: 0 }, own = { at: new THREE.Vector3(), dir: new THREE.Vector3(), rim: 0.8, power: 0 };
  function ownLights() {
    flood.power = own.power = lampHere.own = 0; const dark = 1 - smooth(0.05, 0.35, S.day ?? 1); if (LOW || LEAN || !dark || !S.hf || S.spec.kind === 'gas' || S.ecl) return [];
    const c = camera.position, up = descent.flying ? descent.alt : c.y - Math.max(S.hf.H(c.x, c.z), S.hf.water === null ? -1e9 : waterAt(c.x, c.z)); own.at.copy(c); camera.getWorldDirection(own.dir);
    if (up > 4 && !car.driving) { own.dir.y -= 0.7; own.dir.normalize(); own.rim = 0.55; own.power = dark * 0.15 * (6 + 5 * own.dir.y) * (up * up + 90) * (1 - smooth(1200, 2500, up)); }
    else if (!car.driving && S.spec.kind !== 'city') { own.at.y += 0.15; own.dir.y -= 0.12; own.dir.normalize(); own.rim = 0.8; own.power = 3.2 * dark * (1 - Math.min(1, lampHere.v * 12)); lampHere.own = 0.04 * own.power; }
    if (ship.visible && !descent.flying && !S.glide && !S.lift) { flood.at.set(0, 3.2, -4).applyQuaternion(ship.quaternion).add(ship.position); flood.dir.set(0, -0.3, -0.95).normalize().applyQuaternion(ship.quaternion); flood.power = 14 * dark; }
    return [own, flood];
  }
  function applyLight() {
    const ecl = S.ecl?.seen ?? 1, spec = S.spec, sd = sky.sunDir, full = sky.state.alive, alive = full * ecl, neb = sky.state.nebula, prm = S.dimAir ?? S.atm;
    const sc = spec.sun.color || [1, 1, 1];
    applyAtmosphere(atmoU, prm, sd, sc, alive);
    const atm = prm.on ? Math.min(1, prm.tauR.z + prm.tauMext + 0.3) : 0;
    // the sun's disc sets gradually; in air, twilight lingers a bit longer
    const day = smooth(-0.06 - 0.1 * atm, 0.1, sd.y) * full * (S.ecl ? 1 - S.ecl.dark : 1);
    S.day = day;
    const sg = sunAtGroundJS(prm, sd, sc);
    const sunUp = smooth(-0.03, 0.06, sd.y) * alive;
    sun.color.setRGB(sg[0], sg[1], sg[2]);
    sun.intensity = SUN_I * sunUp;
    atmoU.uSunG.value.setRGB(sg[0] * SUN_I * sunUp, sg[1] * SUN_I * sunUp, sg[2] * SUN_I * sunUp);
    // sky radiance: zenith, horizon (averaged around), and the mean as ambient
    const [zen] = skyRadianceJS(prm, sd, sc, alive, [0, 1, 0], true);
    const hor = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, [L] = skyRadianceJS(prm, sd, sc, alive, [Math.cos(a) * 0.995, 0.1, Math.sin(a) * 0.995], true);
      for (let c = 0; c < 3; c++) hor[c] += L[c] / 4;
    }
    const amb = zen.map((v, c) => 0.45 * v + 0.55 * hor[c]);
    // reflected light from large bodies in the sky (Mars from Phobos, Jupiter from Io, Earth from the Moon)
    for (const b of sky.bodies()) {
      if (b.gone) continue;
      const dy = b.dir.y; if (dy <= 0) continue;
      const om = 2 * Math.PI * (1 - Math.cos(b.angRad));                 // solid angle (sr)
      const phase = 0.5 + 0.5 * -b.dir.dot(sd);                           // lit fraction seen from here
      const col = b.mesh.material.uniforms.uCol.value;
      const k = SUN_I * alive * om * phase * dy * 0.25 / Math.PI;
      amb[0] += col.r * sc[0] * k; amb[1] += col.g * sc[1] * k; amb[2] += col.b * sc[2] * k;
    }
    atmoU.uSkyZen.value.setRGB(zen[0], zen[1], zen[2]);
    atmoU.uSkyHor.value.setRGB(hor[0], hor[1], hor[2]);
    atmoU.uSkyAmb.value.setRGB(amb[0], amb[1], amb[2]);
    // Night: a little starlight/airglow (more over a lit city) so the world does not drop to pure black.
    const night = S.ecl ? 0 : (spec.kind === 'city' ? 0.035 : 0.03) * (1 - day);
    const floor = 0.004 * ecl + 0.01 * alive * sunUp;                           // vacuum: crisp, nearly black shadows
    hemi.color.setRGB(amb[0] + night * 0.55 + floor, amb[1] + night * 0.6 + floor, amb[2] + night * 0.85 + floor);
    if (S.ecl) { const k = 0.05 * S.ecl.dark; hemi.color.r += 1.1 * k; hemi.color.g += 0.75 * k; hemi.color.b += k; }     // the sunset all the way round
    if (neb > 0) hemi.color.r += 0.03 * neb, hemi.color.b += 0.04 * neb;  // nebula glow after the star died
    const g = S.soil ??= soilHere(), gl = (sunUp * SUN_I * Math.max(0, sd.y)) / Math.PI;
    hemi.groundColor.setRGB(g[0] * (sg[0] * gl + amb[0]), g[1] * (sg[1] * gl + amb[1]), g[2] * (sg[2] * gl + amb[2]));
    // Where there is a picture of the sky (scene.environment), three lights everything with it, the ground too: the hemisphere light
    // only fills in what the picture lacks, above all at night. Both in full lit every shadow twice.
    hemi.intensity = LOW ? DOME : DOME * (1 - 0.8 * day);
    if (spec.kind === 'gas') hemi.groundColor.copy(new THREE.Color().fromArray(g)).multiplyScalar(gl * 0.8 + lum(amb));
    // exposure: a fixed "sunny 16" by day, opening up by up to ~2.5 stops at night (dark adaptation)
    const thick = smooth(1.6, 3, prm.on ? prm.tauRx.y + prm.tauMext : 0);
    S.exposure = (0.74 + 1.6 * (1 - day)) * (1 + thick * day * (gloom(lum(sg) * SUN_BASE * sunUp * Math.max(0, sd.y), lum(amb)) - 1) * (S.air ?? 1));
    if (S.ecl) S.exposure = 0.74;
    // as bright as ever on level ground, with more of it from the Sun and less from the sky
    const flat = lum(sg) * sunUp * Math.max(0, sd.y), dome = lum(amb) * Math.PI;
    // The sky can only give what the air took from the Sun: about half of that comes down, the rest goes back out. Its picture is brighter (made for the eye)
    const share = LOW ? 1 : Math.min(1, 0.45 * SUN_I * (lum(sc) * alive * Math.max(0, sd.y + 0.12) - flat) / Math.max(dome, 1e-6)), lit = S.ecl ? 1 : 1 + (Math.max(0.25, share) - 1) * day;
    if (!LOW) S.exposure *= (flat * SUN_BASE + dome * 1.7 + 0.02) / (flat * SUN_I + dome * (1.7 - 0.56 * day) * lit + 0.02);
    overlay.environmentIntensity = S.ecl && S.envLight ? Math.min(20, alive / S.envLight) : 1; scene.environmentIntensity = overlay.environmentIntensity * lit;
    if (!LOW) hemi.intensity *= lit;
    osun.position.copy(sd).applyQuaternion(camera.quaternion.clone().invert());
    osun.color.copy(sun.color);
    osun.intensity = sun.intensity * 0.9;
    ohemi.color.copy(hemi.color); ohemi.groundColor.copy(hemi.groundColor);
    ohemi.intensity = DOME * 1.2 + 0.3;
    if (lampHere.v) { const k = Math.PI * lampHere.v / ohemi.intensity; for (const c of [ohemi.color, ohemi.groundColor]) { c.r += k; c.g += 0.7 * k; c.b += 0.4 * k; } }      // street lamps close by
    if (lampHere.own) { const k = Math.PI * lampHere.own / ohemi.intensity; ohemi.color.r += k; ohemi.color.g += k; ohemi.color.b += k; }
    if (scene.fog) {     // LOW mode: fog fades into the tone-mapped horizon colour (fog is applied after tone mapping)
      const f = acesToSRGB(hor, S.exposure, CHEAP_TM);
      scene.fog.color.setRGB(f[0], f[1], f[2]);
    }
    skyAdd.setRGB(zen[0], zen[1], zen[2]);
    S.starVis = Math.max(0, Math.min(1, 1 - lum(zen) * S.exposure * 25)) * (1 - thick);   // stars vanish once the sky is lit
    if (S.ecl) S.starVis = 0.28 * smooth(0.6, 1, S.ecl.dark);                                // (only the brightest, and only for minutes)
    sky.setSunColor(new THREE.Color(sc[0] * full, sc[1] * full, sc[2] * full));
    for (const u of [...(S.world?.terrain?.meshes ?? []).map((m) => m.material.userData.u), ...descent.materials()]) if (u) {
      u.uDay.value = day; u.uTime.value = S.t;
      u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity); u.uSunDirW.value.copy(sd);
    }
    const tu = S.world?.towers?.mat.userData.u;
    if (tu) tu.uDay.value = day;
    S.world?.town?.setDay(day, 1 / lit); S.world?.life?.setDay(day);
    if (S.world?.plaza) S.world.plaza.userData.setNight(1 - day);
  }
  // Image-based light for the shiny things (ship, pistol, deck): the current sky, pre-filtered (normal quality only).
  let pmrem = null, envRT = null;
  const envScene = new THREE.Scene(); let envGround = null;
  function buildEnvironment() {
    if (LOW) return;
    if (!envScene.children.length) {
      envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), sky.domeMaterial));
      envGround = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
      envScene.add(envGround);
    }
    envGround.material.color.copy(hemi.groundColor).multiplyScalar(DOME / Math.PI);   // the lit ground, seen in shiny metal
    pmrem ??= new THREE.PMREMGenerator(renderer);
    const old = envRT;
    const asLight = sky.domeMaterial.uniforms.uAsLight; asLight.value = 1;
    envRT = pmrem.fromScene(envScene, 0.03, 0.1, 1000); asLight.value = 0;
    scene.environment = envRT.texture; overlay.environment = envRT.texture;
    old?.dispose();
    S.envDead = sky.state.dead; S.envLight = sky.state.alive * (S.ecl?.seen ?? 1);
  }
  const bodyLight = (dir) => skyRadianceJS(S.dimAir ?? S.atm, sky.sunDir, S.spec.sun.color || [1, 1, 1], sky.state.alive * (S.ecl ? S.ecl.seen * (1 - 0.8 * S.ecl.dark) : 1), [dir.x, Math.max(0.01, dir.y), dir.z]);

  // (the maps follow the camera by themselves, sun-shadow.js; without direct sunlight the last one will do)
  function placeSun() {
    sun.position.copy(sky.sunDir);
    if (SHADOWS) { sun.shadow.autoUpdate = sun.intensity > 0; const size = S.detail > 1 ? SHADOW.size / 2 : SHADOW.size; sun.shadow.mapSize.set(size, size); }
  }

  // ---- items ---------------------------------------------------------------------------------------------------------
  function addItem(id, p, resting, vel) {
    const m = createItem(id);
    m.position.copy(p);
    m.rotation.y = Math.random() * 6;
    S.world.group.add(m);
    S.items.push({ id, mesh: m, vel: vel ? vel.clone() : new THREE.Vector3(), resting, alive: true });
  }
  function updateItems(dt) {
    for (const it of S.items) {
      if (!it.alive || it.resting) continue;
      // honest ballistic fall under the real surface gravity (no drag for a dense crate)
      it.vel.y -= S.spec.g * dt;
      it.mesh.position.addScaledVector(it.vel, dt);
      it.mesh.rotation.x += it.vel.length() * dt * 0.3;
      const gY = groundAt(it.mesh.position.x, it.mesh.position.z) + 0.3;
      if (it.mesh.position.y <= gY) {
        it.mesh.position.y = gY; it.resting = true; it.vel.set(0, 0, 0);
        it.mesh.rotation.x = 0;
      }
      if (it.mesh.position.y < -300) {         // fell off the gas platform
        it.alive = false; it.mesh.visible = false;
        sayOnce('itemfall', `The ${it.id} tumbles into ${S.spec.name}'s clouds. Delivered — to the core, eventually.`, 5);
      }
    }
  }

  // ---- input ---------------------------------------------------------------------------------------------------------
  const canvas = renderer.domElement;
  const locked = () => document.pointerLockElement === canvas;
  function onKey(e) {
    if (!S.active) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const down = e.type === 'keydown';
    if (down) S.keys.add(e.code); else S.keys.delete(e.code);
    if (/^(Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(e.code)) e.preventDefault();
    if (!down || e.repeat) return;
    if (e.code === 'KeyO' && trap.object()) return;
    if (e.code === 'KeyM') { hud?.toggleSound?.(); return; }
    if (e.code === 'KeyK' && !e.ctrlKey && !e.metaKey) { zoomMap(); return; }
    if (e.code === 'KeyX' && outing?.on) { outing.scan(); return; }
    if (e.code === 'KeyN') { S.events.push({ type: 'mountains' }); return; }
    if (visitors?.key(e.code)) return;
    if (car.driving) {
      car.keyDown();
      switch (e.code) {
        case 'KeyF': fire(); break;
        case 'KeyE': car.getOut(); break;
        case 'KeyC': car.nextView(); break;
        case 'KeyL': car.toggleLights(S.day); break;
        case 'KeyR': car.reset(); break;
        case 'KeyQ': hud?.nextStation?.(); break;
        case 'KeyT': takeoff(); break;
        case 'KeyB': callShip(); break;
        case 'KeyU': if (tube.possible || tube.on) roll(); break;
        default:
      }
      return;
    }
    switch (e.code) {
      case 'KeyV': callCar(); break;
      case 'KeyB': callShip(); break;
      case 'KeyF': fire(); break;
      case 'KeyE': interact(); break;
      case 'KeyG': dropItem(); break;
      case 'KeyP': dump(); break;
      case 'KeyH': drink(); break;
      case 'KeyT': takeoff(); break;
      case 'KeyU': if (tube.possible || tube.on) roll(); else reign.conquer(); break;      // (the tube is in Würzburg, flags are everywhere else)
      case 'Space': jump(); break;
      case 'KeyL': if (slow.on) slow.flash(); else reign.court(); break;
      default:
    }
  }
  function onMouseMove(e) {
    if (!S.active || !locked()) return;
    if (car.driving) { car.mouse(e.movementX, e.movementY); return; }
    S.yaw -= e.movementX * 0.0022;
    S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch - e.movementY * 0.0022));
  }
  function onMouseDown(e) {
    if (!S.active || e.button !== 0 || document.body.classList.contains('touch')) return;   // fingers: src/touch.js
    if (locked()) fire();
    else if (e.target === canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('blur', () => { S.keys.clear(); stick(0, 0); });
  // the thumb stick (-1 to 1, y: forwards), and looking around with a finger (pixels)
  function stick(x, y) {
    S.stick.x = x; S.stick.y = y;
    if (x || y) S.goal = S.ctrl = null;
    car.stick(pedalsAt(S.stick));
  }
  function look(dx, dy) {
    if (!S.active) return;
    if (car.driving) { car.mouse(dx * 2, dy * 2); return; }
    S.yaw -= dx * 0.0052;
    S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch - dy * 0.0045));
  }

  // ---- actions -------------------------------------------------------------------------------------------------------
  function jump() {
    if (!S.active || !S.grounded || S.fall > 0 || car.driving || S.dive > 0.05) return false;
    const g = S.spec.g, vEsc = Math.sqrt(2 * g * S.hf.R);
    const capped = JUMP_V / g > MAX_APEX_T || JUMP_V >= vEsc;
    S.gEff = capped ? JUMP_V / MAX_APEX_T : g;
    S.vel.y = JUMP_V * reign.leap();
    S.grounded = false;
    const txt = TX.jumpText(S.spec, capped && JUMP_V < vEsc, vEsc);
    if (txt) sayOnce('jump', txt, 6, 25);
    return true;
  }

  function nearShip() { return !S.incoming && Math.hypot(S.pos.x - ship.position.x, S.pos.z - ship.position.z) < ship.userData.spec.reach && S.fall === 0; }

  // now: from wherever one is (the Spaceship button); a ship that is far away is fetched
  function takeoff(now = false) {
    if (!S.active) return false;
    if (now && !S.lift && S.spec.kind !== 'gas' && (S.incoming || shipWay().m > (now === 'port' ? 600 : 60))) {      // (from the spaceport it may stand on the plaza)
      const to = parking() ?? S.incoming?.to ?? new THREE.Vector3(S.pos.x, Math.max(S.hf.H(S.pos.x, S.pos.z), waterAt(S.pos.x, S.pos.z)), S.pos.z);
      outing?.on && expedition.called(); S.incoming = null; ship.position.copy(to); ship.quaternion.setFromEuler(new THREE.Euler(0, S.yaw + 0.6, 0)); ship.visible = true;
    }
    if (!now && !nearShip()) { sayOnce('far', 'Walk back to your ship to take off.', 3, 3); return false; }
    if (!now && car.driving && S.vel.length() > 2) { sayOnce('far', 'Stop first, then take off.', 3, 3); return false; }
    if (S.lift) return true; if (reign.busy) return false;
    if (tube.busy && !tube.on) tube.roll(false, true);       // (still being prepared: called off)
    if (tube.on) { tube.roll(false, true); say('Würzburg is let go and snaps flat. Everybody was told to hold on to something.', 5); S.events.push({ type: 'tube', what: 'flat' }); }      // (one flies over the flat map)
    slow.stop(null);
    // back into the seat: the camera goes up to the ship's window, and then the ship takes over
    S.keys.clear(); S.goal = S.ctrl = null; S.glide = null; stick(0, 0);
    if (Math.hypot(ship.position.x - S.hf.frame.x0, ship.position.z - S.hf.frame.z0) > 1 && S.world.terrain) { S.lift = null; reframe(nextFrame(globe(), S.hf.frame, ship.position.x, ship.position.z)); }     // the air counts from there
    if (!descent.canFly) { S.events.push({ type: 'takeoff' }); return true; }
    descent.warm();
    S.lift = { t: 0, T: 1.9 + Math.min(2.6, shipWay().m / 60), pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov };
    return true;
  }

  // drifters never come down to the platform, so they are read from further away
  const nearestAnimal = () => nearest(S.world.creatures.list, 7, (c) => c.kind === 'alien') ?? nearest(S.world.creatures.list, 25, (c) => c.floater);
  function nearest(list, maxD, filter = () => true) {
    let best = null, bd = maxD;
    for (const c of list) {
      if (!c.alive || !filter(c)) continue;
      const p = c.obj ? c.obj.position : c.mesh.position;
      const d = Math.hypot(p.x - S.pos.x, p.z - S.pos.z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  function board() {
    if (!S.active || car.driving || car.dist(S.pos) > 3.4) return false;
    if (slow.on) { sayOnce('slowcar', 'The rover stays parked. Its brake lights would arrive after the crash.', 5, 5); return true; }
    if (!car.board()) return false;
    S.keys.clear(); S.goal = S.ctrl = null; S.vel.set(0, 0, 0); updatePanel(true);
    return true;
  }
  // the car comes by itself
  function callCar() {
    if (!S.active || !car.here || car.driving) return false;
    if (car.dist(S.pos) < 7) { sayOnce('carhere', 'The rover is right here. E gets in.', 2.5, 3); return false; }
    say(`You whistle. ${Math.round(car.dist(S.pos))} m away, the rover pricks up its antenna.`, 4);
    return car.driveTo(S.pos.x, S.pos.z, 5, true);
  }

  const talked = (who, name = null) => S.events.push({ type: 'talk', who, name });
  function interact(quiet = false) {
    if (!S.active) return false;
    if (car.driving) return car.getOut();
    const it = nearest(S.items, 2.6, (i) => i.resting);
    if (it) {
      it.alive = false; it.mesh.visible = false;
      S.inventory.push(it.id);
      say(it.id === 'crate' ? `You pick up the crate. On ${S.spec.name} it weighs ${TX.num(20 * S.spec.g / 9.81)} kg-Earth (20 kg of mass, as always).`
        : `You pick up: ${it.id}.`, 4);
      updatePanel(true);
      return true;
    }
    if (reign.plead()) return true;      // (whoever objects to a flag comes first)
    if (outing?.use()) { updatePanel(true); return true; }
    if (!car.driving && trophies?.use()) return true;
    if (board()) return true;
    if (pets.use()) return true;
    if (reign.use()) return true;
    const cl = S.world.creatures.list, folk = people();
    if (S.world.creatures.wild && nearest(cl, 20, (c) => c.kind === 'wise') && S.world.creatures.parley()) { const c = nearest(cl, 20, (q) => q.kind === 'wise'); c.speak = 6; say(remark(c, pick(folk.truce), 'talk'), 7); talked('folk', c.name); deed('greeted', c.name, true); return true; }
    const w = nearest(cl, 4.5, (c) => c.kind === 'wise');
    if (w) {
      // every third time what they have learnt from this visitor, otherwise what they say to everyone
      const learnt = S.folk ? minds.lessons(worldKey(), folk.lessons) : [], k = (w.talk + S.talkN) % folk.talk.length, own = learnt.length > 0 && S.talkN % 3 === 1;
      const line = own ? learnt[S.folk.told++ % learnt.length] : folk.talk[k].replace('{m}', String(S.talkN + 3));
      const plain = () => { w.speak = 6; say(`${w.name}: “${remark(w, line, own ? 'lesson' : 'talk')}”`, 7); };
      S.talkN++; w.speak = 4;
      // (tea and lessons stay what they are)
      if (own || k === 0 || !talks()) plain(); else { say(`${w.name} lifts the lantern and considers you.`, 3.5); aloud(w, 'talk', plain); }
      talked('folk', w.name); outing?.note(folk.name, true); deed('greeted', w.name, true); if (!own && k === 0) deed('tea', w.name, true);
      return true;
    }
    const a = nearestAnimal();
    if (a) { talked('animal', a.sp.name); outing?.note(a.sp.name); say(`${fieldNote(a, S.spec.g)} ${greeting(a, pick)}`, 11); return true; }
    const local = S.world.life?.near(S.pos); if (local) { S.met = (S.met ?? 0) + 1; talked(local.kind); say(`${S.world.life.talk(local)}${S.met === 1 && local.kind === 'person' ? ' (The streets, rails, benches and bridges here are real. The people and what they say are made up.)' : ''}`, local.kind === 'animal' ? 11 : 8); return true; }
    const soul = S.world.bustle?.near(S.pos); if (soul) { talked(soul.sells ? 'seller' : 'passer-by', soul.sells); say(S.world.bustle.talk(soul), 7); return true; }
    if (takeLift()) return true;
    if (visit.use()) return true;
    if (quiet) return false;
    if (nearShip()) { say('Your trusty ship. Press T to take off.', 3); return false; }
    sayOnce('nothing', 'Nothing to interact with here. Walk up to things (crate, beings) and press E.', 3, 3);
    return false;
  }

  function dropItem() {
    if (!S.active || car.driving) return false;
    if (pets.drop()) return true;
    if (!S.inventory.length) { sayOnce('noitem', 'You are not carrying anything.', 2, 2); return false; }
    const id = S.inventory.pop();
    const fwd = new THREE.Vector3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
    const p = S.pos.clone().addScaledVector(fwd, 0.9); p.y += 1.2;
    const gY = groundAt(p.x, p.z) + 0.3;
    addItem(id, p, false, new THREE.Vector3(S.vel.x, 0, S.vel.z).addScaledVector(fwd, 0.3));
    const m = (S.spec.missions || []).find((x) => x.action === 'drop' && (!x.item || x.item === id) && !S.done.has(x.id));
    if (m) {
      S.done.add(m.id);
      S.events.push({ type: 'mission', id: m.id });
      say(`${TX.dropText(S.spec, id, Math.max(0.1, p.y - gY))} ${TX.deliverText(S.spec, id)}`, 8);
    } else say(TX.dropText(S.spec, id, Math.max(0.1, p.y - gY)), 5);
    updatePanel(true);
    return true;
  }

  function puff(p, colors, n, speed, life = 3, up = 0.8) { particles.burst(p, n, speed, colors, groundAt(p.x, p.z), life, up); }

  function dump() {
    if (!S.active || S.fall > 0 || car.driving) return false;
    if (S.spec.kind === 'gas' && Math.hypot(S.pos.x, S.pos.z) > PLATFORM_R) return false;
    const m = (S.spec.missions || []).find((x) => x.action === 'poop' && !S.done.has(x.id));
    const text = TX.poopText(S.spec, { swimming: S.swimming });
    say(text, 9);
    const p = S.pos.clone(); p.y += 0.3;
    const T = S.spec.tempK, cold = T < 250;
    if (S.spec.kind === 'gas') particles.burst(p, 12, 0.3, [0x5a3a1a, 0x6b4a2a], -1e5, 8, -1);
    else if (S.spec.kind !== 'city' && !S.swimming) puff(p, cold ? [0xddeeff, 0xffffff] : [0xeeeeee, 0xcccccc], 30, 0.8, 2.5);
    if (m && !S.swimming && S.spec.kind !== 'city') { S.done.add(m.id); S.events.push({ type: 'mission', id: m.id }); updatePanel(true); }
    return true;
  }

  function drink() {
    if (!S.active || S.fall > 0 || car.driving) return false;
    const m = (S.spec.missions || []).find((x) => x.action === 'drink' && !S.done.has(x.id));
    say(TX.drinkText(S.spec), 9);
    const p = camera.position.clone().add(new THREE.Vector3(0, -0.25, 0).addScaledVector(camera.getWorldDirection(tmpV), 1.0));
    const pr = S.spec.pressureBar, T = S.spec.tempK;
    if (pr < 0.0075) puff(p, [0xffffff, 0xcfe8ff, 0x99ccff], 140, 0.9, 6, 0.3);   // boiling + freezing: ice-crystal cloud
    else if (T >= TX.boilK(pr)) puff(p, [0xffffff, 0xdddddd], 60, 0.8, 2, 1.5);
    if (m) { S.done.add(m.id); S.events.push({ type: 'mission', id: m.id }); updatePanel(true); }
    return true;
  }

  // ---- the laser pistol ----------------------------------------------------------------------------------------------
  function fire() {
    if (S.fireCD > 0 || !S.active) return false;
    S.fireCD = 0.18; S.recoil = 1;
    if (!car.driving) {
      camera.position.set(S.pos.x, S.pos.y + EYE, S.pos.z);   // keys arrive between frames: aim where the player looks now
      camera.rotation.set(S.pitch, S.yaw, 0);
    }
    camera.updateMatrixWorld();
    const dir = camera.getWorldDirection(new THREE.Vector3());
    if (warped()) dir.fromArray(townwards(dir.toArray(), slow.beta.toArray()));       // what is seen there is elsewhere: the pistol knows (invented)
    ray.set(camera.position.clone(), dir);
    const muzzle = car.driving ? car.muzzle(new THREE.Vector3()) : new THREE.Vector3(0.12, -0.1, -0.52).applyMatrix4(camera.matrixWorld);
    let best = { t: tube.closed ? 60 : 6000, kind: null };       // (further off the flat map is not what one sees)
    const consider = (t, kind, ref) => { if (t !== null && t < best.t) best = { t, kind, ref }; };
    const w = S.world;
    const ch = w.creatures.raycast(ray, best.t);
    if (ch) consider(ch.t, ch.c.kind, ch.c);
    for (const r of rocksOf(w)) if (r.alive) consider(raySphere(ray, tmpV.set(r.x, r.y + r.s * 0.2, r.z), r.s * 0.85), 'rock', r);
    if (w.trees) {
      for (const tr of w.trees.list) {
        if (!tr.alive) continue;
        consider(raySphere(ray, tmpV.set(tr.x, tr.cy, tr.z), tr.cs * 1.2), 'tree', tr);
        consider(raySphere(ray, tmpV.set(tr.x, tr.y + tr.h * 0.5, tr.z), 0.45), 'tree', tr);
      }
    }
    if (w.towers) {
      const o = new THREE.Vector3(), d = new THREE.Vector3();       // (in the building's own axes)
      for (const m of w.towers.marks.list) for (const f of m.feet) consider(rayAABB(ray.origin, dir, f.x - f.r * 0.7, m.y, f.z - f.r * 0.7, f.x + f.r * 0.7, m.y + m.h * 0.55, f.z + f.r * 0.7), 'landmark', m);
      for (const b of w.towers.all) {
        if (!b.alive || b.anim >= 0) continue;
        const X = ray.origin.x - b.x, Z = ray.origin.z - b.z; if (X * dir.x + Z * dir.z > 60) continue; o.set(b.c * X + b.s * Z, ray.origin.y, -b.s * X + b.c * Z); d.set(b.c * dir.x + b.s * dir.z, dir.y, -b.s * dir.x + b.c * dir.z);
        consider(rayAABB(o, d, -b.w / 2, b.y, -b.d / 2, b.w / 2, b.y + b.h, b.d / 2), 'tower', b);
      }
    }
    const port = w.port?.at; if (port && Math.hypot(port.x - S.pos.x, port.z - S.pos.z) < 1200) {
      const [x, z] = intoPort(port, ray.origin.x, ray.origin.z), o = { x, y: ray.origin.y - port.y, z }, d = { x: port.c * dir.x + port.s * dir.z, y: dir.y, z: -port.s * dir.x + port.c * dir.z };
      consider(rayIn(o, d, best.t), 'port'); for (const q of PARKED) { const [X, Z] = w.towers.port.out(port, q.x, q.z); consider(raySphere(ray, tmpV.set(X, port.y + 3, Z), q.r * 0.6), 'parked'); }
    }
    if (trap.at) consider(raySphere(ray, tmpV.copy(trap.at).setY(trap.at.y + 2.3), 0.5), 'trap');
    if (slow.at) consider(raySphere(ray, tmpV.copy(slow.at).setY(slow.at.y + 2.3), 0.5), 'slowtrap');
    if (w.town) consider(town.raycast(ray.origin, dir, best.t), 'house');
    const soul = w.life?.raycast(ray, best.t); if (soul) consider(soul.t, 'local', soul);
    if (w.bustle) { const o = w.bustle.raycast(ray, best.t), h = w.bustle.hit(ray, best.t); if (o) consider(o.t, 'passer', o.o); if (h) consider(h.t, 'stall', h.o); }
    for (const it of S.items) if (it.alive) consider(raySphere(ray, it.mesh.position, 0.45), 'item', it);
    if (ship.userData.spec.turn) for (let k = 0; k < 4; k++) consider(raySphere(ray, tmpV.set(ship.position.x, ship.position.y + 1.6 + k * 2.4, ship.position.z), 1.5), 'ship');
    else for (const [x, z, r] of ship.userData.spec.solid) { const p = shipAt(x, z); consider(raySphere(ray, tmpV.set(p[0], ship.position.y + ship.userData.spec.middle[1], p[1]), Math.min(1.2, r)), 'ship'); }
    if (S.spec.kind === 'gas') {
      if (dir.y < 0) {
        const t = -ray.origin.y / dir.y;
        tmpV.copy(ray.origin).addScaledVector(dir, t);
        if (Math.hypot(tmpV.x, tmpV.z) < PLATFORM_R) consider(t, 'deck');
        else consider((-70 - ray.origin.y) / dir.y, 'clouds');
      }
      consider(raySphere(ray, tmpV.set(0, 62, 0), 14), 'balloon');
    } else {
      const tg = marchTerrain(ray, best.t);
      if (tg !== null) consider(tg.t, tg.water ? 'water' : 'ground');
    }

    if (!best.kind && tube.closed && acrossTube(muzzle, dir)) return true;
    const hitP = ray.at(best.kind ? best.t : 3000, new THREE.Vector3());
    if (slow.on) {        // a laser is light: it crawls there, and what it does crawls back
      if (!best.kind) { sayOnce('slowlaser', 'The beam has left. At 30 km/h it would reach the Moon in a year and a half.', 5, 6); return true; }
      const w0 = S.world; slow.later(best.t, () => { if (S.world === w0 && S.active && (best.ref?.alive ?? true)) hit(best, hitP, dir); }); if (best.t > 6) sayOnce('slowlaser', `The laser beam is on its way. You will see the hit in ${Math.round(2 * best.t / SLOW_C)} s.`, 4, 6); return true;
    }
    beam.fire(muzzle, hitP);
    if (!best.kind) {
      const target = sky.pick(dir);
      if (target) {
        S.events.push({ type: 'shootSky', target });
        const b = sky.bodies().find((x) => x.id === target);
        sayOnce('sky' + target, target === 'star' ? `You take aim at ${S.spec.sun.name || S.spec.host || 'the star'} and pull the trigger. Bold.`
          : `Pew! A beam heads for ${b?.name || target}.`, 4, 2);
      }
      return true;
    }
    hit(best, hitP, dir);
    return true;
  }

  function marchTerrain(r, maxT) {
    const o = r.origin, d = r.direction;
    const f = (t) => {
      const x = o.x + d.x * t, z = o.z + d.z * t, y = o.y + d.y * t;
      const h = S.hf.H(x, z), hw = waterAt(x, z);
      return { below: y < Math.max(h, hw), water: hw > h };
    };
    let t = 0.3, prev = 0;
    while (t < Math.min(maxT, 5000)) {
      const s = f(t);
      if (s.below) {
        let a = prev, b = t;
        for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (f(m).below) b = m; else a = m; }
        return { t: b, water: f(b).water };
      }
      prev = t;
      t += Math.max(0.3, t * 0.012);
    }
    return null;
  }

  function scare(p, r) {
    S.world.creatures.startle(p, r, 6); S.world.life?.scare(p, r); S.world.bustle?.startle(p, r);
  }

  function hit(best, p, dir) {
    const T = S.tally, w = S.world;
    switch (best.kind) {
      case 'alien': {
        const c = best.ref; w.creatures.kill(c);
        const cp = p.clone();
        puff(cp, [c.sp.color, c.sp.accent, 0xffffff, 0xffee55, 0xff66cc, 0x66ddff], 160, 4, 4, 0.9); // confetti
        T.creatures++;
        say(`“${lastWords(c, pick)}” *poof*`, 4);
        scare(cp, 30);
        break;
      }
      case 'wise': {
        const c = best.ref; w.creatures.kill(c);
        const cp = c.obj.position.clone(); cp.y += 1.4;
        puff(cp, [0xfff4d6, 0xffd27a, 0xbfe6ff, 0xffffff], 220, 2.2, 5, 1.2);
        T.sages++;
        say(`${c.name}: “${remark(c, pick(people().gone), 'shot')}” *poof*`, 6);
        deed('shot', c.name); reign.shot(c);
        break;
      }
      case 'rock': {
        const r = best.ref; crush(r);
        const c = new THREE.Color().fromArray(S.spec.colors.ground2);
        puff(p, [c, c.clone().multiplyScalar(0.6), 0xffaa55], 40 + Math.round(r.s * 40), 3 + r.s, 3, 0.8);
        T.rocks++;
        if (Math.random() < 0.5 || T.rocks === 1) sayOnce('rock', pick(TX.ROCK_ZAP), 3, 4);
        scare(p, 15);
        break;
      }
      case 'tree': {
        const tr = best.ref; tr.alive = false;
        w.trees.kill(tr);
        const c = new THREE.Color().fromArray(S.spec.colors.ground);
        puff(new THREE.Vector3(tr.x, tr.cy, tr.z), [c, c.clone().multiplyScalar(0.6), 0x6b4a2a, 0xffee88], 120, 3, 5, 0.5);
        T.trees++;
        sayOnce('tree', pick(TX.TREE_ZAP), 3, 4);
        scare(p, 20);
        break;
      }
      case 'local': puff(p, [0xffffff, 0xffee88, 0x99ddff], 30, 2, 1.2, 0.3); say(w.life.shot(best.ref, p), 6); break;
      case 'passer': puff(p, [0xffffff, 0xffee88, 0xff99dd, 0x99ddff], 60, 2.5, 1.4, 0.4); say(w.bustle.shot(best.ref, pick), 6); break;
      case 'stall': puff(p, [0xffcc66, 0xffffff, 0xff8844], 25, 3, 1.2, 0.3); sayOnce('stall', CUSTOMS, 5, 20); break;
      case 'trap': trap.destroy(); say(TRAP_DOWN, 6); break;
      case 'slowtrap': puff(p, [0x7d8580, 0x3a3f42, 0xffcc66], 90, 4); slow.hit(); say(TRAP_DOWN, 6); break;
      case 'house':
        puff(p, [0xffcc66, 0xffffff, 0xff8844], 25, 3, 1.2, 0.3);
        sayOnce('house', `Real people live there. The laser politely switches to “scorch mark”, and ${S.spec.site?.name ?? 'the town'}'s heritage office opens a file.`, 5, 20);
        break;
      case 'port': puff(p, [0xffcc66, 0xffffff, 0xff8844], 25, 3, 1.2, 0.3); sayOnce('port', 'The wall is rated for incoming asteroids. A voice asks you not to redecorate.', 5, 20); break;
      case 'parked': puff(p, [0xffcc66, 0xffffff, 0xff8844], 25, 3, 1.2, 0.3); sayOnce('parked', 'Somebody’s car alarm goes off, in four dimensions.', 5, 20); break;
      case 'tower': {
        const b = best.ref; b.anim = 0;
        T.buildings++;
        say(`The ${b.name} ${pick(TX.TOWER_ZAP)}`, 4);
        deed('tower', b.name);
        puff(p, [0xffcc66, 0xffffff, 0xff8844], 80, 6, 2, 0.3);
        break;
      }
      case 'landmark':
        puff(p, [0xffcc66, 0xffffff, 0xff8844], 40, 4, 1.6, 0.3);
        sayOnce('landmark', pick(TX.LANDMARK_ZAP).replace('{name}', best.ref.name), 6, 6);
        break;
      case 'item': {
        const it = best.ref; it.alive = false; it.mesh.visible = false;
        puff(it.mesh.position, [0x8b8f90, 0x5a5d60, 0xc8cac8, 0xffcc66], 90, 3.5, 4, 1);
        say(it.id === 'crate' ? 'The case bursts into sheet metal and packing peanuts. Well, that\'s one way to deliver it.' : `The ${it.id} goes poof.`, 5);
        break;
      }
      case 'ship': {
        const hull = ship.userData.hull;
        hull.color.multiplyScalar(0.85);
        if (hull.color.r < 0.25) hull.color.setRGB(0.25, 0.25, 0.27);
        puff(p, [0xffcc66, 0xffffff, 0x333333], 40, 2.5, 1.5);
        say(TX.SHIP_ZAP[S.shipZaps++ % TX.SHIP_ZAP.length], 4);
        break;
      }
      case 'balloon':
        sayOnce('balloon', 'The beam fizzles on the lift balloon: reinforced hot-hydrogen-proof fabric. The engineers anticipated you.', 5, 8);
        break;
      case 'deck':
        scorches.add(p, new THREE.Vector3(0, 1, 0), 0.5);
        puff(p, [0xffcc66, 0xffffff], 20, 2, 1);
        break;
      case 'clouds':
        sayOnce('clouds', `The beam vanishes into ${S.spec.name}'s clouds. Somewhere below, a hydrogen molecule feels slightly warmer.`, 4, 10);
        break;
      case 'water':
        puff(p, [0xffffff, 0xddeeff], 40, 2, 1.5, 1.5);
        sayOnce('water', `Pssst. You boiled about 3 ml of ${S.spec.name}'s ${S.spec.kind === 'ocean' ? 'ocean' : 'lake'}.`, 3, 15);
        scare(p, 15);
        break;
      case 'ground': {
        const e = 0.3, n = new THREE.Vector3(S.hf.H(p.x - e, p.z) - S.hf.H(p.x + e, p.z), 2 * e, S.hf.H(p.x, p.z - e) - S.hf.H(p.x, p.z + e)).normalize();
        scorches.add(p, n, 0.35 + best.t * 0.004);
        const c = new THREE.Color().fromArray(S.spec.colors.ground);
        puff(p, [c, c.clone().multiplyScalar(0.7), 0xffaa44], 25, 1.8, 2, 1);
        scare(p, 15);
        if (w.creatures.list.some((c2) => c2.kind === 'wise' && c2.alive && c2.obj.position.distanceTo(p) < 12)) sayOnce('wisemiss', pick(people().miss), 5, 12);
        break;
      }
      default:
    }
    updatePanel(true);
  }

  function updateTowers(dt) {
    const tw = S.world.towers, w = S.world;
    if (!tw) return;
    planOf(S.hf.field).update(S.hf.frame, S.pos.x, S.pos.z);
    if (w.fitted && (w.fitted.b !== tw.borough || w.fitted.frame !== S.hf.frame)) furnish(w); else if (w.fitted && w.fitted.version !== tw.version) { w.fitted.version = tw.version; w.signs.update(tw.map.near(S.pos.x, S.pos.z, 9000), S.pos.x, S.pos.z); }
    w.port?.move(dt, S.t, S.pos, S.day, S.exposure);
    w.air?.move(S.t, camera.position, S.day, renderer.domElement.height / 2); w.signs?.move(S.t, S.day);
    if (w.streets) {
      const p = S.pos, close = [ship.visible && ship.position, ...w.creatures.list.map((c) => c.alive && c.obj.position), ...(others?.list() ?? []).map((o) => o.p)].filter((q) => q && Math.abs(q.x - p.x) + Math.abs(q.z - p.z) < 250);
      w.streets.update(dt, { x: p.x, y: p.y, z: p.z, driving: car.driving }, close.map((q) => ({ x: q.x, y: q.y, z: q.z, r: q === ship.position ? 4 : 0.5 })), camera.position, S.day, renderer.domElement.height / 2);
      if (w.bustle) { const v = car.driving ? car.velocity(new THREE.Vector3()) : null; w.bustle.update(dt, { x: p.x, y: p.y, z: p.z, driving: car.driving, speed: v ? Math.hypot(v.x, v.z) : 0 }, camera.position, S.day, S.exposure, (others?.list() ?? []).map((o) => o.p), renderer.xr.isPresenting ? null : camera); if (w.bustle.dodged) sayOnce('dodge', pick(DODGE), 5, 25); }
      if (w.streets.patient) sayOnce('streets', pick(HOLD_UP), 6, 90);
    }
    for (const b of tw.all) {
      if (b.anim < 0 || !b.alive) continue;
      b.anim += dt;
      // cartoon crumble: lean over, squash and sink into its own foundations, puffing dust
      const k = Math.min(1, b.anim / 2.2); tw.fell(b, k * k);
      if (Math.random() < dt * 25) {
        const a = Math.random() * 6.28;
        puff(new THREE.Vector3(b.x + Math.cos(a) * b.w * 0.6, b.y + 2, b.z + Math.sin(a) * b.d * 0.6), [0xbbaa99, 0x998877, 0xddccbb], 25, 3 + b.w * 0.05, 3, 0.5);
      }
    }
  }

  // ---- per-frame -----------------------------------------------------------------------------------------------------
  function walkSpeed() {
    const g = S.spec.g, run = S.keys.has('ShiftLeft') || S.keys.has('ShiftRight');
    // Walking speed follows roughly the Froude-number trend (slower loping in low g), heavy worlds tire you out.
    const k = g < 9.81 ? Math.max(0.55, Math.pow(g / 9.81, 0.2)) : Math.pow(9.81 / g, 0.35);
    return (run ? 1.4 * RUN : 1.4) * k * (S.swimming ? 0.5 : 1);
  }

  // Too slow for this machine? Then less detail, and more again when there is time for it (createPace)
  const pace = createPace({ limits: TOO_SLOW });
  function watchSpeed(dt) {
    if (LOW || S.t < 2) return; const way = pace.tick(dt * 1000, S.detail); if (way) setDetail(S.detail - way);
  }
  function setDetail(k) {
    S.detail = Math.max(0, Math.min(DETAIL_STEPS.length - 1, k)); if (env) env.relief.value = S.detail ? 0 : 1;
    for (const k of S.world?.skins ?? []) k.cover?.setDensity(DETAIL_STEPS[S.detail].cover); S.world?.trees?.setDensity?.(DETAIL_STEPS[S.detail].cover); S.world?.planted?.forEach((r) => r.setDensity(DETAIL_STEPS[S.detail].cover)); S.world?.life?.setDensity(DETAIL_STEPS[S.detail].cover);
  }

  // took: seconds the last picture really took; dt may be cut short so that nothing jumps
  function update(dt, took = dt) {
    if (!S.active) return null;
    travel();
    watchSpeed(took);
    dt = Math.min(0.1, Math.max(0, dt));
    S.t += dt;
    S.fireCD -= dt;
    const K = S.keys, spec = S.spec;
    // look with arrow keys (no pointer lock needed)
    const look = 1.6 * dt, riding = car.driving;
    if (riding) {
      car.position(S.pos); car.velocity(S.vel); S.pos.y = Math.max(groundAt(S.pos.x, S.pos.z), (S.back ? null : S.world?.life?.deck(S.pos.x, S.pos.z, S.pos.y)) ?? -1e9) /* on a bridge */; S.yaw = car.yaw(); S.grounded = true; S.swimming = false;
    } else {
    if (K.has('ArrowLeft')) S.yaw += look;
    if (K.has('ArrowRight')) S.yaw -= look;
    if (K.has('ArrowUp')) S.pitch = Math.min(1.5, S.pitch + look);
    if (K.has('ArrowDown')) S.pitch = Math.max(-1.5, S.pitch - look);
    if (S.goal) { // walkTo(): face the goal and walk until close
      const dx = S.goal.x - S.pos.x, dz = S.goal.z - S.pos.z, d = Math.hypot(dx, dz);
      S.goal.t -= dt;
      if (d <= S.goal.stop || S.goal.t <= 0) S.goal = null;
      else {
        // something in the way (the ship, the rover, a wall): a few steps to one side, then to the other, further each time; after eight tries only the time left counts
        const g = S.goal; g.from ??= d; g.turn ??= 0; g.wait = (g.wait ?? 0) + dt;
        if (g.wait >= (g.turn ? 0.8 + 0.5 * g.tries : 1)) { const got = g.from - d; if (g.turn) g.turn = 0; else if (got < 0.25 * walkSpeed() && (g.tries ?? 0) < 8) { g.tries = (g.tries ?? 0) + 1; g.turn = g.tries % 2 ? 1.4 : -1.4; g.t += 2 * (1.8 + 0.5 * g.tries); } g.from = d; g.wait = 0; }
        S.yaw = Math.atan2(-dx, -dz) + g.turn; S.ctrl = { forward: 1, right: 0, turn: 0, t: 0.15 }; }
    }
    if (S.ctrl) S.yaw -= S.ctrl.turn * Math.PI / 180 * Math.min(dt, S.ctrl.t);   // positive turn = to the right

    if (S.ride) rideOn(dt); else {
    // walking
    const fwd = tmpV.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)), right = tmpV2.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    let mx = 0, mz = 0;
    if (K.has('KeyW')) { mx += fwd.x; mz += fwd.z; }
    if (K.has('KeyS')) { mx -= fwd.x; mz -= fwd.z; }
    if (K.has('KeyD')) { mx += right.x; mz += right.z; }
    if (K.has('KeyA')) { mx -= right.x; mz -= right.z; }
    const C = S.ctrl;                      // scripted input (control()): same path as held keys
    if (C) {
      mx += fwd.x * C.forward + right.x * C.right; mz += fwd.z * C.forward + right.z * C.right;
      C.t -= dt;
      if (C.t <= 0) S.ctrl = null;
    }
    const push = Math.hypot(S.stick.x, S.stick.y);
    if (push) { mx += fwd.x * S.stick.y + right.x * S.stick.x; mz += fwd.z * S.stick.y + right.z * S.stick.x; }
    const ml = Math.hypot(mx, mz);
    if (S.grounded && S.fall === 0) {
      let sp = walkSpeed() * (push ? paceAt(push, RUN) : C?.run ? RUN : Math.min(1, ml)); if (slow.on) sp = slow.stride(ml ? sp : 0, dt);
      const tx = ml ? mx / ml * sp : 0, tz = ml ? mz / ml * sp : 0;
      const a = Math.min(1, dt * 8);
      S.vel.x += (tx - S.vel.x) * a; S.vel.z += (tz - S.vel.z) * a;
    }
    // gravity (gEff only differs from g during a "courtesy thruster" low-g hop)
    if (!S.grounded) S.vel.y -= (S.fall > 0 ? spec.g : S.gEff) * dt;
    const ox = S.pos.x, oz = S.pos.z;
    S.pos.addScaledVector(S.vel, dt);
    collide(ox, oz);
    if (S.swimming && POST && !renderer.xr.isPresenting) {      // (elsewhere there is no picture of what is under water)
      S.dive = diveStep(S.dive, { keys: (K.has('KeyC') ? 1 : 0) - (K.has('Space') ? 1 : 0) + (S.ctrl?.dive ?? 0), pitch: S.pitch, ahead: S.vel.x * fwd.x + S.vel.z * fwd.z, depth: waterAt(S.pos.x, S.pos.z) - groundAt(S.pos.x, S.pos.z), dt });
      if (S.dive > 0.6) sayOnce('dive', `You are holding your breath. ${spec.g > 1 ? `Every ${TX.num(1.01e5 / (1000 * spec.g))} m down add the pressure of Earth's whole atmosphere.` : 'There is hardly any pressure down here.'}`, 6, 120);
    } else S.dive = 0;
    const fl = floorAt(S.pos.x, S.pos.z);
    if (S.pos.y <= fl) {
      if (!S.grounded && S.vel.y < -6 && spec.kind !== 'gas') sayOnce('land', `Thud. You hit the ground at ${TX.num(-S.vel.y)} m/s.`, 3, 5);
      S.pos.y = fl; S.vel.y = 0; S.grounded = true; S.gEff = spec.g;
    } else if (S.grounded) {
      if ((S.pos.y - fl < 0.6 || S.swimming) && fl > -1e8) S.pos.y = fl;        // stick to the ground walking downhill
      else { S.grounded = false; S.gEff = spec.g; }
    }
    }
    }
    // swimming?
    const w = waterAt(S.pos.x, S.pos.z);
    S.swimming = !riding && groundAt(S.pos.x, S.pos.z) < w - EYE + 0.25 && S.grounded && S.pos.y < w + 0.5;       // (not on a bridge)
    if (S.swimming && !S.swimSaid) {
      S.swimSaid = true;
      say(`You're swimming in ${spec.name}'s ${spec.kind === 'ocean' ? 'ocean' : 'lake'}. Water temperature: ${TX.C(spec.tempK)} °C.`, 5);
    }
    // gas giant: falling off the platform
    if (spec.kind === 'gas' && S.pos.y < -1) {
      S.fall += dt;
      if (S.fall < dt * 1.5) sayOnce('fall', 'Aaaaaaaaa—', 3, 3);
      fader.material.uniforms.uCol.value.setRGB(0, 0, 0);
      fader.material.uniforms.uA.value = Math.min(1, Math.max(0, (-S.pos.y - 8) / 55));
      if (S.pos.y < -66) {
        const v = Math.sqrt(2 * spec.g * 66);
        say(`You fell into ${spec.name}'s clouds at ${Math.round(v * 3.6)} km/h. A rescue drone fished you out and returned you, `
          + 'damp and smelling faintly of ammonia. Please mind the gap: the next stop is the core, and it doesn\'t do returns.', 9);
        S.pos.copy(S.spawn); S.vel.set(0, 0, 0); S.grounded = true; S.fall = 0;
        fader.material.uniforms.uA.value = 0;
      }
    } else if (S.flash <= 0 && !S.woken) fader.material.uniforms.uA.value = 0;
    // star death flash
    if (S.flash > 0) {
      S.flash -= dt;
      fader.material.uniforms.uCol.value.setRGB(1, 1, 1);
      fader.material.uniforms.uA.value = Math.min(1, Math.max(0, S.flash / 2.5));
    }

    const wd = S.world;
    if (riding) {               // the fine ground has to be ready where the car will be
      const v = car.ahead(tmpV);
      wd.terrain?.follow(tmpV.x, tmpV.z, 2.5 + Math.min(2, v * 0.05), 30 - Math.min(20, v * 0.5));
      wd.water?.follow(tmpV.x, tmpV.z);
    } else {
      wd.terrain?.follow(S.pos.x, S.pos.z);
      wd.water?.follow(S.pos.x, S.pos.z);
      camera.position.set(S.pos.x, S.pos.y + EYE, S.pos.z);
      turnOn(dt); camera.rotation.set(S.pitch, S.yaw, 0);
      if (S.glass && S.ecl) camera.lookAt(tmpV.copy(camera.position).add(sky.sunDir));
      const fov = S.glass && S.ecl ? 8 : 70;
      if (!S.glide && !S.lift && camera.fov !== fov) { camera.fov = Math.abs(camera.fov - fov) < 0.3 ? fov : camera.fov + (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
      if (S.lean) { camera.quaternion.premultiply(S.lean); S.lean.slerp(tmpQ.identity(), Math.min(1, dt * 1.5)); if (S.lean.w > 0.9999999) S.lean = null; }     // (up has changed a little: one gets used to it slowly)
      camera.updateMatrixWorld();
    }
    if (car.here) {
      car.update(dt, K, S.pos, { sun, hemi, sunDir: sky.sunDir, day: S.day ?? 1 }, renderer.domElement.height * (POST ? DETAIL_STEPS[S.detail].scale : 1));
      const at = car.done();
      if (at) { S.pos.set(at.x, floorAt(at.x, at.z), at.z); S.vel.set(0, 0, 0); S.yaw = at.yaw; S.pitch = -0.05; S.grounded = true; S.gEff = spec.g; S.keys.clear(); updatePanel(true); }
      trap.update(dt, car.driving ? car.motion() : null);
    }
    aroundTube(dt); landShip(dt); for (const k of wd.skins) drift(k, dt);
    if ((S.look -= dt) < 0) { S.look = 1; explore(); soilNow(); if (S.world?.terrain && !S.glide && !S.lift) topsNear(); if (!S.glide && !S.lift) { const m = shipWay().m; ship.visible = m < 60000; milestones(m); } }
    if (!S.fresh || Math.hypot(S.pos.x - S.fresh.x, S.pos.z - S.fresh.z) > 60) { S.fresh = { x: S.pos.x, z: S.pos.z }; wd.creatures.setObstacles(obstaclesOf(wd)); }
    if (spec.kind !== 'gas') S.hf.h0 += (groundAt(S.pos.x, S.pos.z) - S.hf.h0) * Math.min(1, dt / 8);     // (heights of the air count from the ground around)
    moveView(dt); hand.after(dt, camera); meet(dt);
    if (S.film) { K.clear(); S.film(camera, dt); }       // somebody else holds the camera (src/glass)
    if (S.later && S.t >= sayEnd) { const text = S.later; S.later = null; say(text, 7); }
    pistol.visible = !S.film && !car.driving && !S.glide && !S.lift && !(S.glass && S.ecl);
    S.peace = Math.max(0, S.peace - dt); wake(dt); pets.update(camera); reign.update(dt, S.t);
    liveWorld(slow.on ? dt * slow.update(dt, camera.position, S.vel, inTown() ?? 1e9) : dt);      // (the town's clocks go faster than a runner's)
    if (S.sunTurned > 0.035 || (S.ecl && S.envLight && !(S.ecl.seen / S.envLight > 0.3))) { S.sunTurned = 0; clouds?.sunMoved(); buildEnvironment(); }
    sky.update(dt, camera, S.starVis, bodyLight, S.t);
    if (sky.state.dead && !S.envDead && sky.state.deadT > 1) { clouds?.repaint(S.t); buildEnvironment(); }   // the star is gone: relight
    if (S.incoming) ship.userData.flame.material.color.setRGB(3, 1.6, 0.7); else ship.userData.flame.material.color.setRGB(0.02, 0.008, 0.004);      // engines off, still a little warm

    // pistol: walk bob + recoil
    S.recoil = Math.max(0, S.recoil - dt * 6);
    const bob = S.grounded ? Math.hypot(S.vel.x, S.vel.z) : 0;
    pistol.position.set(0.15 + Math.sin(S.t * 6) * 0.004 * bob, -0.128 + Math.abs(Math.cos(S.t * 6)) * 0.005 * bob - S.recoil * 0.006, -0.4 + S.recoil * 0.03);
    pistol.rotation.set(0.1 + S.recoil * 0.25, 0.2, 0);
    pistol.userData.tipMat.color.setRGB(0.05 + S.recoil, 0.16 + 1.4 * S.recoil, 0.13 + 1.1 * S.recoil);

    // hints
    let hint = '';
    if (nearShip()) hint = 'T: take off';
    if (car.driving) hint = 'E: get out'; else if (car.dist(S.pos) < 3.4) hint = 'E: drive the rover';
    const it = car.driving ? null : nearest(S.items, 2.6, (i) => i.resting);
    const found = outing?.hint(car.driving) ?? (car.driving ? null : trophies?.hint()); if (it) hint = `E: pick up the ${it.id}`; else if (reign.pleading) hint = 'E: win them over'; else if (found) hint = found;
    else if (!car.driving && car.dist(S.pos) >= 3.4) {
      if (pets.hint()) hint = pets.hint();
      else if (reign.hint()) hint = reign.hint();
      else if (wd.creatures.wild && nearest(wd.creatures.list, 20, (c) => c.kind === 'wise')) hint = 'E: say hello, politely';
      else if (nearest(wd.creatures.list, 4.5, (c) => c.kind === 'wise')) hint = 'E: talk';
      else if (nearestAnimal()) hint = 'E: field notes';
      else { const local = wd.life?.near(S.pos); hint = local ? (local.kind === 'animal' ? 'E: field notes' : 'E: talk') : wd.bustle?.hint(S.pos) ?? ride()?.hint ?? visit.hint() ?? hint; }
    }
    if (hint !== S.hint) { S.hint = hint; S.hintDue = !!hint; updatePanel(true); }
    if (S.hintDue && S.t >= sayEnd) { S.hintDue = false; hud?.say?.(hint, 2.5); }
    // greetings from the Lanternfolk (whoever keeps away calls across)
    const earshot = S.mind?.stance === 'apart' ? 15 : 7;
    for (const c of wd.creatures.list) {
      if (c.kind === 'wise' && c.alive && !c.hello && c.obj.position.distanceTo(S.pos) < earshot) {
        c.hello = 1; if ((S.sayCD.wisehello || 0) > S.t) continue;
        const known = S.folk && !S.folk.said ? recall(S.folk.before, { now: Date.now(), name: c.name, pick, lines: people().remarks }) : null; if (S.folk) S.folk.said = true;
        sayOnce('wisehello', `${c.name} (${people().name}): “${remark(c, known ?? pick(people().hello).replace('{n}', String(2 + Math.floor(Math.random() * 6))), known ? 'memory' : 'hello')}”`, 7, 20);
      }
    }
    if (outing) goOut(dt);
    drawMap(dt);
    S.panelT -= dt;
    if (S.panelT <= 0) { S.panelT = 0.5; passing(); judge(); townSign(); if (S.t >= sayEnd) speakUp(); updatePanel(); }
    return S.events.shift() || null;
  }

  // ---- Würzburg in the tube (tube.js) ------------------------------------------------------------------------------------
  // up: roll it up round oneself, or flat again; nothing: the other of the two. → false if that cannot be done here
  function roll(up = !tube.on, fast = false) {
    if (!S.active || S.film || S.lift || S.glide || S.incoming || renderer.xr.isPresenting) return false;
    if (!up) { if (!tube.on && !tube.busy) return false; tube.roll(false, fast); say('And unroll. Please stand clear of the horizon.', 5); return true; }
    if (!tube.possible) return false; if (tube.on || tube.busy) return true; slow.stop(null);
    say('The land surveyors are creasing the map. Please keep your arms inside Würzburg.', 6); const [dx, dz] = tube.along;
    if (!LOW) loadShapes(S.spec.place.place, ...PIECE.fortress, 500);
    tube.roll(true, fast).then((ok) => { if (ok && !car.driving) face(Math.atan2(-dx, -dz), 0.3, !fast); if (ok) S.events.push({ type: 'tube', what: 'rolling' }); });
    return true;
  }
  function aroundTube(dt) {
    const news = tube.update(dt); if (news) S.events.push({ type: 'tube', what: news });
    if (news === 'closed') say(`Würzburg is a tube now (invented): ${(ROUND / 1000).toFixed(1)} km once round, the fortress included. The Main flows in a circle and has stopped asking where the sea is.`, 9);
    if (!tube.closed) return; const p = S.pos, e = tube.keep(p.x, p.z); if (!e) return; const [dx, dz, over, end] = e, x = p.x, z = p.z, was = floorAt(x, z);
    p.x += dx; p.z += dz; const dy = floorAt(p.x, p.z) - was; p.y += dy;
    if (car.driving) car.carry([[1, 0, 0, dx], [0, 1, 0, dy], [0, 0, 1, dz]], tmpQ.identity()); camera.position.x += dx; camera.position.y += dy; camera.position.z += dz; camera.updateMatrixWorld();
    if (over) { S.world.terrain.follow(p.x, p.z); S.world.water?.follow(p.x, p.z); S.events.push({ type: 'tube', what: 'round' }); sayOnce('seam', pick(['You step over the seam. Somewhere a cartographer has to sit down.', 'Edge A, edge B. The glue is still a little tacky.', 'Once round, or nearly. Columbus would have been home for lunch.']), 6, 20); }
    if (end) { S.vel.set(0, 0, 0); if (car.driving) car.drive({ brake: 1, seconds: 0.4 }); sayOnce('tubeend', 'Würzburg ends here. Beyond it there is only sky, and the city does not insure visitors against sky.', 5, 12); }
  }
  // the laser goes straight, and so it hits the roofs overhead
  function acrossTube(muzzle, dir) {
    const g = tube.look(ray.origin, dir, (x, z) => Math.max(S.hf.H(x, z), waterAt(x, z)) + (coverAt(x, z) === COVER.town ? 7 : 0), 60); if (!g) return false;
    beam.fire(muzzle, g.seen); const wet = waterAt(g.flat.x, g.flat.z) > S.hf.H(g.flat.x, g.flat.z);
    puff(g.flat, wet ? [0xffffff, 0xddeeff] : [0xffcc66, 0xffffff, 0xff8844], 40, 14, 3, 1); scare(g.flat, 30); S.events.push({ type: 'tube', what: 'shot', distM: Math.round(g.m) });
    sayOnce('across', wet ? `Pssst. That was the Main, ${Math.round(g.m)} m above you.` : pick([`Hit, ${Math.round(g.m)} m away, on the other side of town. Somebody up there is shaking a fist down at you.`, 'You have shot at the ceiling. The ceiling has a postcode.']), 5, 6); return true;
  }

  // an expedition (src/game): air, finds, and what there is to say about them
  function goOut(dt) {
    const still = expedition.hold || S.glide || S.lift || S.woken || S.incoming || S.fall > 0, v = Math.hypot(S.vel.x, S.vel.z), end = outing.update(dt, { free: !!still, ship: nearShip(), ride: car.driving, run: v > 2.2 * walkSpeed() / (S.keys.has('ShiftLeft') || S.keys.has('ShiftRight') ? RUN : 1) });
    for (let e; (e = expedition.next());) {
      const text = outing.words(e); if (e.what === 'faint') S.gasped = text; else if (text) say(text, e.what === 'air' ? 4 : 5);
      if (e.what === 'air') { sfx.gasp(); buzz(e.left < 60 ? [60, 60, 60] : 40); } S.events.push({ type: 'expedition', ...e });
    }
    if (end === 'faint') faint();
  }
  // Everything that moves by itself. alt: how far below it all is (from the ship)
  function liveWorld(dt, alt = 0) {
    const wd = S.world, spec = S.spec;
    placeSun();
    if (wd && alt < 3000) {
      for (const k of wd.skins) k.cover?.update(camera.position.x, camera.position.y, camera.position.z, S.t);
      for (const b of wd.boulders) b.update(S.pos.x, S.pos.z);
      wd.towers?.update(S.pos.x, S.pos.z);
      wd.trees?.update(S.t, S.pos.x, S.pos.z);
      if (wd.town && !S.back) { const p = wd.place, x = S.pos.x, z = S.pos.z; if (p.place.wide && !(Math.hypot(x - S.asked?.x, z - S.asked?.z) < 300)) { S.asked = { x, z }; loadHouses(p.place, x + p.ox, z + p.oz, LOW ? 3500 : 7000); if (!LOW) { loadShapes(p.place, x + p.ox, z + p.oz, 2200); loadGardens(p.place, x + p.ox, z + p.oz, 2400); } } moreGardens(wd); wd.town.update(x, z); wd.planted?.forEach((r) => r.update(S.t, x, z)); if (p.place.wide) moreYards(p.place); }
      wd.creatures.update(dt, S.t, S.pos, spec.g, S.day); if (wd.life) for (let n = slow.on ? Math.max(1, Math.ceil(dt * 10 - 1e-6)) : 1, i = 0; i < n; i++) liven(dt / n, alt);      // (takes 0.1 s at most at once, a runner's picture can last longer for the town)
      updateItems(dt);
      updateTowers(dt); visit.update(dt);
      particles.update(dt, spec.g, spec.pressureBar > 0.001 ? 1.5 * Math.min(2, Math.sqrt(spec.pressureBar)) : 0);
      beam.update(dt);
      wd.planting?.update(S.t);
      if (wd.water) wd.water.mesh.material.userData.u.uTime.value = S.t;
      if (wd.clouds) wd.clouds.update(S.t);
      if (wd.platform) wd.platform.userData.beacon.color.setRGB(S.t % 1.2 < 0.25 ? 1 : 0.25, 0.05, 0.03);
    }
    grow(dt); applyLight();
    clouds?.update(S.t);
  }
  // Life on Earth (earth/life.js). Its streets arrive a little later than the ground, which then gets a picture of them
  const whereOnEarth = () => { const h = here() ?? S.spec.at ?? (S.spec.place ? { lat: 49.79, lon: 9.93 } : null); return h && { lat: h.lat, lon: h.lon, kind: S.world?.skins[0]?.spec.kind ?? S.spec.kind }; };
  function liven(dt, alt) {
    const w = S.world, L = w.life, v = car.driving ? car.motion() : null, note = L.update(dt, { x: S.pos.x, y: S.pos.y, z: S.pos.z, yaw: S.yaw, driving: car.driving }, { H: S.hf.H, waterAt, eye: camera.position, gaze: camera.getWorldDirection(tmpV2), home: !S.back, ship: alt < 5 && !S.incoming && !S.lift && ship.visible ? ship.position : null, speed: v ? Math.hypot(...v.v) : 0, day: S.day, light: slow.on ? SLOW_C : 0 });
    if (note && S.active && S.t >= sayEnd) say(note, 6);
    if (L.pave(renderer)) {
      const first = !L.painted; L.painted = true; for (const k of w.skins) { const u = k.ground.userData.u; if (!u.tPave) continue; u.tPave.value = L.paving.tex; u.uPave.value = L.paving.at; }
      if (first) { w.near?.refresh(); for (const r of w.planted ?? []) r.again(); }
      for (const tr of w.trees?.list ?? []) if (tr.alive && Math.hypot(tr.x - S.pos.x, tr.z - S.pos.z) < 420 && L.paved(tr.x, tr.z, 0.8)) { tr.alive = false; w.trees.kill(tr); }
    }
  }
  // Other visitors: tell them where I am, and draw them where they are. Heights count from the ground, which is the same
  // for all but for the levelled spot under everyone's own ship.
  function meet(dt) {
    if (!others) return; const net = visitors.live; if (!net.on || !net.room) { if (others.size) others.clear(); return; }
    const f = S.hf.frame, driving = car.driving, p = driving ? car.position(tmpV) : S.pos, at = toGlobe(f, p.x, p.z, driving ? car.yaw() : S.yaw), s = f.place(ship.position.x, ship.position.y, ship.position.z), l = Math.hypot(...s), mine = s.map((v) => v / l);
    if (!S.glide && !S.lift) net.move({ ...at, h: Math.max(S.spec.kind === 'gas' ? -70 : 0, p.y - bareAt(p.x, p.z) - (driving ? HULL : 0)), doing: driving ? 'drive' : 'walk', ...(!S.incoming && { ship: mine }) });
    others.update(dt, { frame: f, g: S.spec.g, camera, mine: { u: at.u, ship: mine }, headset: renderer.xr.isPresenting });
  }
  // the site as a whole, seen or not
  // own: with what one brought along (not in a landscape one only flies over)
  function show(on, own = true) { S.world.group.visible = ship.visible = on; if (car.here) car.root.visible = on && own; if (!own) for (const i of S.items) i.mesh.visible = false; }

  // where one sits in the ship, and the view from there
  function cabin(out, yaw = S.yaw) {
    out.pos.set(ship.position.x, ship.position.y + cabin.high, ship.position.z); out.quat.setFromEuler(new THREE.Euler(-0.06, yaw, 0, 'YXZ')); out.fov = 60; return out;
  }
  Object.defineProperty(cabin, 'high', { get: () => ship.userData.spec.high });
  const seat = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 60 };
  // getting out and getting in: the camera's way between the ship's window and one's own eyes
  function moveView(dt) {
    const g = S.glide ?? S.lift; if (!g) return;
    if (S.lift) dt = descent.ready || g.t < g.T * 0.9 ? dt : 0;            // (the ground as it is drawn from the air has to be there first)
    g.t += dt; const k = smooth(0, 1, g.t / g.T);
    const end = S.lift ? cabin(seat, new THREE.Euler().setFromQuaternion(g.quat, 'YXZ').y) : { pos: tmpV.copy(camera.position), quat: seat.quat.copy(camera.quaternion), fov: 70 };
    camera.position.lerpVectors(g.pos, end.pos, k); camera.position.y += Math.sin(k * Math.PI) * 1.2;
    camera.quaternion.slerpQuaternions(g.quat, end.quat, k); camera.fov = g.fov + (end.fov - g.fov) * k; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    ship.visible = Math.hypot(camera.position.x - ship.position.x, camera.position.z - ship.position.z) > (ship.userData.spec.turn ? 2.6 : 8);
    if (g.t < g.T) return;
    if (S.lift) { S.events.push({ type: 'takeoff', soft: true }); reign.leave(); S.active = false; minimap.clear(); } else { ship.visible = true; camera.fov = 70; camera.updateProjectionMatrix(); }
    S.glide = null;
  }

  // fences and hedges in the rover's way (earth/gardens.js), and what is left of them
  const fences = (x, z, r) => { const w = S.world, p = w.place; return w.fences && !S.back ? fenceSolids(p.place, x + p.ox, z + p.oz, r, (X, Z) => S.hf.H(X - p.ox, Z - p.oz)).map((o) => Object.assign(o, { x: o.x - p.ox, z: o.z - p.oz })) : []; };
  function flatten(o) {
    S.world.fences.mend(o.x, o.z); S.flattened = (S.flattened ?? 0) + 1; S.events.push({ type: 'flattened', what: o.what });
    puff(new THREE.Vector3(o.x, o.top - 0.4, o.z), o.what === 'hedge' ? [0x3f5a2a, 0x2c421d, 0x6b4a2a] : [0x8a7a64, 0x55504a, 0xb0a48e], 30, 3, 3, 0.4);
    sayOnce('flattened', S.flattened > 12 ? `${S.flattened} pieces of garden. The allotment association has formed a committee.` : pick(o.what === 'hedge' ? ['That hedge took eleven years to grow. It has now stopped.', 'A drive-through hedge. Franconia is modernising.'] : ['The fence has changed sides.', '“Privat” was written on it. In both halves.', 'A new way through the garden. The neighbours have been asking for one.']), 4, 14);
  }
  function collide(ox, oz) {
    const p = S.pos;
    // ship
    const by = Math.hypot(p.x - ship.position.x, p.z - ship.position.z) < 12 && p.y < ship.position.y + ship.userData.spec.top && pushOut(ship.userData.spec, ship.position.x, ship.position.z, ship.rotation.y, p.x, p.z);
    if (by) { p.x += by[0]; p.z += by[1]; }
    car.block(p);
    const w = S.world;
    if (w.fences && !S.back && S.grounded) { const q = { x: p.x + w.place.ox, z: p.z + w.place.oz }, hit = keepOff(w.place.place, q); if (hit) { p.x = q.x - w.place.ox; p.z = q.z - w.place.oz; sayOnce('fence', `Somebody’s ${hit}. Jump to climb over. The gnomes are watching.`, 4, 90); } }
    if (w.town) town.collide(p);
    w.life?.push(p); for (const o of [...outing?.solids(p.x, p.z, 3) ?? [], ...trophies?.solids(p.x, p.z, 3) ?? [], ...reign.solids(p.x, p.z, 3)]) { const rx = p.x - o.x, rz = p.z - o.z, dd = Math.hypot(rx, rz), rr = o.r + 0.3; if (dd < rr && p.y < o.top) { p.x = o.x + rx / (dd || 1) * rr; p.z = o.z + rz / (dd || 1) * rr; } }
    w.creatures?.collide(p);
    {
      for (const r of rocksOf(w)) {
        if (!r.alive || r.s < 0.5) continue;
        const rx = p.x - r.x, rz = p.z - r.z, rr = r.s * 0.8 + 0.3, dd = Math.hypot(rx, rz);
        if (dd < rr && p.y < r.y + r.s * 0.7) { p.x = r.x + rx / (dd || 1) * rr; p.z = r.z + rz / (dd || 1) * rr; }
      }
    }
    if (w.towers) {
      for (const t of w.towers.parks?.list ?? []) {
        const dx=p.x-t.x, dz=p.z-t.z, d=Math.hypot(dx,dz), r=t.r+0.3;
        if(d<r && p.y<t.y+t.h) {
          p.x=t.x+(d>1e-6?dx/d:1)*r; p.z=t.z+(d>1e-6?dz/d:0)*r;
        }
      }
      w.streets?.push(p); w.bustle?.keep(p); w.towers.keep(p, ox, oz); { const top = w.towers.headroom(p.x, p.z, p.y); if (p.y > top) { p.y = top; if (S.vel.y > 0) S.vel.y = 0; } }
      // nobody walks up the walls of the canals
      const step = Math.hypot(p.x - ox, p.z - oz); if (step > 1e-5 && S.hf.H(p.x, p.z) - Math.max(p.y, S.hf.H(ox, oz)) > 1.3 * step + 0.02 && w.towers.deck(p.x, p.z, p.y) < -1e8) { p.x = ox; p.z = oz; }
    }
    if (S.spec.kind === 'gas') {
      const r = Math.hypot(p.x, p.z), a = Math.atan2(p.z, p.x);
      const inGate = Math.abs(Math.atan2(Math.sin(a - GATE.a), Math.cos(a - GATE.a))) < GATE.half - 0.01;
      const lim = PLATFORM_R - 0.55;
      if (r > lim && p.y > -0.5 && p.y < 1.1 && !inGate && Math.hypot(ox, oz) <= lim + 0.01) { p.x *= lim / r; p.z *= lim / r; }
    }
  }

  // the place one is at, on the planet's map: degrees (on the Earth east of Greenwich, elsewhere from the map's left edge)
  function here() {
    if (!S.active || !descent.planet) return null;
    const { lat, lon } = siteLatLon(placeUnder(S.hf.frame, S.pos.x, S.pos.z)), real = S.spec.site?.east, o = real ? ((lon + 360) % 360) - 180 : lon;
    return { lat, lon: o, text: `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(o).toFixed(2)}°${real ? (o < 0 ? ' W' : ' E') : ''}` };
  }
  function updatePanel(force) {
    if (!S.active) return;
    const s = S.spec, T = S.tally;
    const keys = car.driving ? ['WASD drive', 'E get out', 'Shift booster', 'Space brake', 'C view', 'L lights', 'R upright', 'Q radio', 'M sound', 'F/click zap'] : S.swimming && POST ? ['WASD swim', 'C dive', 'Space up', 'F/click zap'] : ['WASD walk', 'Shift run', 'Space jump', 'F/click zap'];
    if (outing?.on) keys.unshift('X scan'); if (S.hint) keys.unshift(`<b>${S.hint}</b>`);
    if (!car.driving) {
      if (S.inventory.length) keys.push('G drop');
      const r = reign.can; if (r.court) keys.unshift(`<b>L ${r.court.toLowerCase()}</b>`); if (r.conquer) keys.push(`U ${r.conquer.toLowerCase()}`);
      keys.push('P dump', 'H drink');
      if (car.here && car.dist(S.pos) > 7) keys.push('V call the rover');
    }
    const to = shipWay(), away = to.m > 60 && !S.incoming; if (away) keys.push('B call the ship'); else if (!car.driving) keys.push('T take off'); if (tube.on || tube.possible) keys.push(tube.on ? 'U unroll Würzburg' : 'U roll up Würzburg'); if (s.kind !== 'gas' && s.kind !== 'city') keys.push('N high mountains'); keys.push('K map scale', '? every key');
    const pad = hud?.pad?.(); if (pad) keys.splice(0, keys.length, ...(S.hint ? [`<b>${pad.words(S.hint)}</b>`] : []), S.hint.startsWith('E:') ? pad.help.replace(/ · X: [^·]+(?= ·)/, '') : pad.help);
    const at = here(), top = summitWay(), signs = towns(), arrow = (left) => '↑↖←↙↓↘→↗'[(Math.round(left / (Math.PI / 4)) + 8) % 8];
    const ms = (s.missions || []).map((m) => `${S.done.has(m.id) ? '&#10003;' : '&#9744;'} ${m.text}`).join('<br>');
    const other = hud?.elsewhere?.();
    const html = `<b>${s.name}</b>${s.host ? ` · ${s.host}` : ''}<br>`
      + (other ? `<b style="color:#c79bff">${other}</b><br>` : '')
      + `g ${TX.num(s.g)} m/s² (${TX.num(s.g / 9.81)}×) · ${TX.C(s.tempK)} °C · ${TX.fmtP(s.pressureBar)}<br>`
      + `Carrying: ${S.inventory.length ? S.inventory.join(', ') : 'nothing'}<br>`
      + (reign.panel ? `<b>${reign.panel}</b><br>` : '')
      + (pets.count ? `Kidnapped: ${pets.names()}<br>` : '')
      + (away ? `Ship: ${farAs(to.m)} ${arrow(to.left)}${at ? ` · ${at.text}` : ''}<br>` : '')
      + (top && top.distM < 12000 ? `Height ${(10 * Math.round(heightHere() / 10)).toLocaleString('en')} m · ${top.name}${top.invented ? ' (invented)' : ''} ${top.heightM.toLocaleString('en')} m${top.distM > 7 ? `, ${farAs(top.distM)} ${arrow(top.left)}` : ''}<br>` : '')
      + (signs?.ways.length ? `${signs.town ? `In ${signs.town} · ` : ''}straight to ${signs.ways.map((w) => `${w.name} ${farAs(w.distM)} ${arrow(turn(w.x, w.z))}`).join(', ')}<br>` : '')
      + (ms ? `${ms}<br>` : '')
      + (S.world.towers?.manner ? `<small>${mannerWords(S.world.towers.manner)} (invented)</small><br>` : '')
      + (S.mind && people() ? `<small>${people().folk} (invented) ${THINK[S.mind.stance]}</small><br>` : '')
      + (document.body.classList.contains('touch') ? '' : `<small>${keys.join(' · ')}</small><br>`)
      + (T.creatures + T.sages + T.buildings + T.rocks + T.trees + T.celestial + T.stars ? `<small>Colonial report: ${T.creatures} creatures, ${T.sages} sages, ${T.buildings} buildings, ${T.rocks + T.trees} rocks/trees, `
        + `${T.celestial} moons/planets, ${T.stars} stars</small>` : '');
    if (force || html !== S.panel) { S.panel = html; hud?.setPanel?.(html); }
  }

  // what a camera with a flash sees from over there right now: rendered between two pictures, so the canvas holds it only until the next
  function photo(eye, target) {
    if (renderer.xr.isPresenting) return null;
    const p = camera.position.clone(), q = camera.quaternion.clone(), up = camera.up.clone(), fov = camera.fov;
    camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(target); camera.fov = 2 * Math.atan(2.1 / eye.distanceTo(target)) * 180 / Math.PI; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const c = hemi.color.clone(), k = 0.5 * (1 - S.day); hemi.color.addScalar(k);
    still = true; try { render(); } finally { still = false; }
    hemi.color.copy(c); camera.position.copy(p); camera.quaternion.copy(q); camera.up.copy(up); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    return renderer.domElement;
  }

  // ---- rendering -----------------------------------------------------------------------------------------------------
  const cc = new THREE.Color();
  // Everything the surface changes on the shared renderer is put back afterwards (the galaxy/solar views use it too).
  // alone: only the world, without what one holds in one's hands (seen from the ship)
  function render(alone = false) {
    if ((!S.active && !alone) || tube.wait) return;
    tube.prepare();
    const auto = renderer.autoClear, ca = renderer.getClearAlpha();
    const tm = renderer.toneMapping, te = renderer.toneMappingExposure, sh = renderer.shadowMap.enabled, sht = renderer.shadowMap.type;
    renderer.getClearColor(cc);
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = CHEAP_TM ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = S.exposure || 1;
    renderer.shadowMap.enabled = SHADOWS;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    if (POST) {
      post ??= createPost(renderer, atmoU, cloudU, clouds?.field, HIGH || query.has('beams') ? sun : null); post.beams = S.detail < 2 && !tube.on;
      post.scale = DETAIL_STEPS[S.detail].scale;
      const wm = S.world?.water, e = camera.position, over = wm && !alone && S.swimming ? waterAt(e.x, e.z) + wm.lift(e.x, e.z) - e.y : -1, pu = post.uniforms;
      post.water = wm ? wm.mesh : null; post.clear = S.detail < 2 || S.dive > 0;
      pu.uSub.value = over > 0 ? over : -1; pu.uSwim.value = S.t;
      if (over > 0) { pu.uSea.value.copy(wm.mesh.material.userData.u.uDeep.value).multiplyScalar(2); pu.uEyeXZ.value.set(e.x, e.z); }
      const ground = S.spec.kind === 'gas' ? 0 : S.hf.h0; pu.uEchoOn.value = slow.on && slow.echoes.length && !still ? 1 : 0;
      if (pu.uEchoOn.value) for (let k = 0; k < 3; k++) { const q = slow.echoes[k], w = pu.uEcho.value[k]; w.w = -1; if (q) { w.set(q.at.x - e.x, q.at.y - e.y, q.at.z - e.z, q.s); pu.uEchoC.value[k].fromArray(q.colour).multiplyScalar(2.2 / (S.exposure || 1)); } }
      if (!alone && slowly()) { const share = post.scale; slowView.render(camera, slow.beta.toArray(), S.t, (cam, to, scale) => { post.scale = scale; post.render(scene, cam, ground, sky.sunDir, S.t, false, to); }, share); post.scale = share; }
      else post.render(scene, camera, alone ? S.base : S.spec.kind === 'gas' ? 0 : S.hf.h0, sky.sunDir, S.t, alone && STEADY);
    } else if (alone && descent.fade < 1) descent.blend(() => { renderer.clear(); renderer.render(scene, camera); });
    else if (!alone && slowly()) slowView.render(camera, slow.beta.toArray(), S.t, (cam, to) => { renderer.setRenderTarget(to); renderer.clear(); renderer.render(scene, cam); }, 0.6);
    else {
      renderer.clear();
      renderer.render(scene, camera);
    }
    renderer.shadowMap.enabled = false;
    if (!alone && !still) {
    renderer.clearDepth();
    fader.visible = fader.material.uniforms.uA.value > 0.002;   // a transparent full-screen quad still costs a pass
    renderer.render(overlay, ocam);
    }
    renderer.setClearColor(cc, ca);
    renderer.autoClear = auto;
    renderer.toneMapping = tm; renderer.toneMappingExposure = te;
    renderer.shadowMap.enabled = sh; renderer.shadowMap.type = sht;
  }

  // does one move fast enough for the picture to change?
  function warped() {
    return slow.on && !still && slow.beta.length() >= 0.02 && !renderer.xr.isPresenting && supportsWarp(ext);
  }

  function slowly() {
    if (!warped()) return false;
    slowView ??= createSlowView(renderer, { hdr: POST }); return true;
  }

  function resize() {
    const v = renderer.getSize(new THREE.Vector2());
    camera.aspect = ocam.aspect = v.x / Math.max(1, v.y);
    camera.updateProjectionMatrix(); ocam.updateProjectionMatrix();
    sky.setPixelScale(renderer.getPixelRatio());
  }

  function skyBodyGone(id) {
    if (!S.active) return;
    if (id === 'star') {
      if (sky.state.dead) return;
      sky.bodyGone('star');
      S.flash = 2.5; S.tally.stars++;
      const the = (n) => (/^(Sun|Moon)$/.test(n) ? 'The ' + n : n);
      setTimeout(() => S.active && say(`${the(S.spec.sun.name || 'Star')} is gone. What's left is a glowing nebula and a very long night. `
        + `${the(S.spec.name)} will now slowly freeze. Was it worth it, God?`, 8), 1800);
    } else {
      sky.bodyGone(id);
      S.tally.celestial++;
    }
    updatePanel(true);
  }

  // Scripting API (window.planetarium): walk as if keys were held, for `seconds`, then stop by itself.
  function control({ forward = 0, right = 0, turn = 0, dive = 0, jump: jmp = false, run = false, seconds = 1 } = {}) {
    if (!S.active) return false;
    if (car.driving) return car.drive({ throttle: forward, steer: right || turn / 45, seconds });
    const cl = (v) => Math.max(-1, Math.min(1, +v || 0));
    S.ctrl = { forward: cl(forward), right: cl(right), turn: +turn || 0, dive: cl(dive), run: !!run, t: Math.max(0, +seconds || 0) };
    if (jmp) jump();
    return true;
  }

  // What is around: the ship, things to pick up, beings – with distance (m) and bearing (degrees, + = to the right)
  function things() {
    const out = [{ what: 'ship', id: 'ship', p: ship.position }];
    if (car.here && !car.driving) out.push({ what: 'rover', id: 'rover', p: car.position(new THREE.Vector3()) });
    for (const it of S.items) if (it.alive && it.resting) out.push({ what: 'item', id: it.id, p: it.mesh.position });
    if (S.world.bustle?.market) { const m = S.world.bustle.market; out.push({ what: 'market', id: 'market', name: m.name, p: m }); }
    for (const o of S.world.bustle?.shown ?? []) if (o.far < 40) out.push({ what: o.sells ? 'seller' : 'passer-by', id: `folk-${o.id}`, ...(o.sells && { name: o.sells }), p: o.front ?? o.at });
    if (S.world.port?.at) out.push({ what: 'spaceport', id: 'spaceport', name: S.world.port.name, p: visit.door });
    if (outing?.on) out.push(...outing.marks()); if (trophies) out.push(...trophies.marks());
    if (trap.at) out.push({ what: 'speed camera', id: 'speedcamera', p: trap.at });
    if (reign.view.flag) out.push({ what: 'flag', id: 'flag', name: 'Your flag', p: reign.view.flag });
    out.push(...S.world.life?.around() ?? []); for (const o of S.world.streets?.cars ?? []) out.push({ what: 'car', id: `car-${o.id}`, name: o.kind, p: new THREE.Vector3(o.x, o.y, o.z) });
    S.world.creatures.list.forEach((c, k) => { if (c.alive) out.push({ what: c.kind === 'wise' ? 'sage' : c.kind === 'god' ? 'demigod' : 'alien', id: `${c.kind}-${k}`, name: c.name ?? c.sp.name, ...(c.young && { young: true }), ...(c.pet && { yours: true }), ...((c.hunter || c.sp.genome?.defends || c.kind === 'wise' && S.world.creatures.wild) && { dangerous: true }), p: c.obj ? c.obj.position : c.mesh.position }); });
    for (const o of others?.list() ?? []) out.push({ what: 'visitor', id: `visitor-${o.id}`, name: o.name, p: o.p });
    return out;
  }
  function nearby(max = 200) {
    if (!S.active) return [];
    return things().map((t) => {
      const dx = t.p.x - S.pos.x, dz = t.p.z - S.pos.z, dist = Math.hypot(dx, dz);
      let b = (Math.atan2(-dx, -dz) - S.yaw) * 180 / Math.PI; b = -(((b + 540) % 360) - 180);
      return { what: t.what, id: t.id, ...(t.name ? { name: t.name } : {}), ...(t.dangerous && { dangerous: true }), ...(t.young && { young: true }), ...(t.yours && { yours: true }), distM: Math.round(dist * 10) / 10, bearingDeg: Math.round(b) };
    }).filter((t) => t.distM <= max).sort((a, b) => a.distM - b.distM);
  }
  // walk straight to a thing (an id or kind from nearby(): 'ship', 'crate', 'sage', 'alien-3' …), stopping next to it
  function walkTo(target) {
    if (!S.active) return false;
    const all = things().map((t) => ({ ...t, d: Math.hypot(t.p.x - S.pos.x, t.p.z - S.pos.z) })).sort((a, b) => a.d - b.d);
    const t = all.find((x) => x.id === target) ?? all.find((x) => x.what === target);
    if (!t) return false;
    if (car.driving) return { id: t.id, ...car.driveTo(t.p.x, t.p.z, t.what === 'ship' ? 5.5 : 5) };
    const stop = t.what === 'ship' ? 4.5 : t.what === 'rover' ? 3.2 : t.what === 'seller' ? 0.75 : 1.6;      // (a seller's place is where the customers stand)
    S.goal = { x: t.p.x, z: t.p.z, stop, t: t.d / Math.max(0.5, walkSpeed()) * 2 + 2 };
    return { id: t.id, distM: Math.round(t.d * 10) / 10, seconds: Math.round(t.d / Math.max(0.5, walkSpeed()) * 10) / 10 };
  }

  // on board: hold the pedals and the wheel for a while, or go to a point (metres east and south of the ship)
  function drive(o = {}) {
    if (!S.active || !car.driving) return false;
    if (o.x !== undefined || o.z !== undefined) return car.driveTo(ship.position.x + (+o.x || 0), ship.position.z + (+o.z || 0), 6);
    return car.drive(o);
  }

  // Same actions as the keys/click. 'use' = E, falling back to whatever completes a mission here, then G (drop).
  function act(what) {
    if (!S.active) return false;
    switch (what) {
      case 'shoot': return fire();
      case 'takeoff': return takeoff();
      case 'board': return board();
      case 'getout': return car.getOut();
      case 'callrover': return !!callCar();
      case 'callship': return !!callShip();
      case 'view': return car.driving && !!car.nextView();
      case 'lights': if (!car.driving) return false; car.toggleLights(S.day); return true;
      case 'upright': return car.driving && car.reset();
      case 'ram': { const all = S.world.streets?.cars ?? S.world.life?.cars ?? [], at = S.spec.place, [ox, oz] = [at?.ox ?? 0, at?.oz ?? 0], d = (o) => Math.hypot(o.x - ox - S.pos.x, o.z - oz - S.pos.z), o = all.filter((k) => !k.wreck).sort((a, b) => d(a) - d(b)).find((k, i) => !S.world.streets || (i < 30 && S.world.streets.clear(S.pos, k))); return !!o && d(o) < 400 && car.ram({ get x() { return o.x - ox; }, get z() { return o.z - oz; } }); }
      case 'object': return trap.object();
      case 'flash': return slow.flash();
      case 'lift': return takeLift();
      case 'roll': return roll();
      case 'scan': return !!outing?.scan();
      case 'jump': return jump();
      case 'drop': return dropItem();
      case 'kidnap': return pets.use();
      case 'putdown': return pets.drop();
      case 'conquer': case 'decree': return reign.conquer();
      case 'court': return reign.court();
      case 'poop': case 'dump': return dump();
      case 'drink': return drink();
      case 'interact': case 'talk': case 'pickup': return interact();
      case 'use': {
        if (interact(true)) return true;
        const open = (S.spec.missions || []).filter((m) => !S.done.has(m.id));
        if (open.some((m) => m.action === 'drop' && S.inventory.includes(m.item || S.inventory[S.inventory.length - 1]))) {
          const m = open.find((x) => x.action === 'drop');
          if (m.item && S.inventory.includes(m.item)) { S.inventory.splice(S.inventory.lastIndexOf(m.item), 1); S.inventory.push(m.item); }
          return dropItem();
        }
        if (open.some((m) => m.action === 'poop')) return dump();
        if (open.some((m) => m.action === 'drink')) return drink();
        if (S.inventory.length) return dropItem();
        return interact();
      }
      default: return false;
    }
  }

  // landing by hand (src/game): what it has to know about the ground here
  const sfx = createSfx({ on: () => !!hud?.soundOn?.() });
  const hosts = { scene, ship, low: LOW, sfx, calm: () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    ground: () => ({ g: S.spec.g, air: airDensity(S.spec), colour: S.spec.kind === 'gas' || S.spec.kind === 'city' ? null : [...S.spec.colors.ground] }), day: () => S.day ?? 1, pixels: () => renderer.domElement.height,
    floor: (x, z) => (S.spec.kind === 'gas' ? (Math.hypot(x, z) < PLATFORM_R ? 0 : -14) : Math.max(S.hf.H(x, z), waterAt(x, z)) - 0.05),
    clear(x, z) {
      const far = (p, r) => Math.hypot(p.x - x, p.z - z) > r;
      if (S.spec.kind === 'gas' ? Math.hypot(x, z) > PLATFORM_R - 3 : S.hf.H(x, z) < waterAt(x, z)) return false;
      return far(S.spawn, 3.6) && !(car.here && car.dist({ x, z }) < 5) && S.items.every((i) => !i.alive || far(i.mesh.position, 3.4)) && !(S.world.towers?.edge?.(x, z) < 3) && !((o) => o && Math.abs(o.x) < 32 && o.z > -55 && o.z < 21)(S.world.towers?.port.here(x, z));
    },
    bump: () => say(pick(NO_ROOM), 4),
    boom(at) {
      const p = at.clone(); p.y += 2; ship.userData.hull.color.set(0x55504a);
      particles.burst(p, LOW ? 160 : 420, 17, [0xfff2c0, 0xffb347, 0xff6a1f, 0x8a3a1a], at.y, 3.2, 0.9); particles.burst(p, LOW ? 40 : 90, 9, [0xff4fa3, 0x45c8ff, 0xffe14d, 0x57e06c], at.y, 5, 1.4);
    }  };
  ship.userData.changed = () => car.again();      // (another ship, another shape to drive round)
  const hand = createHand(hosts);
  const gameHost = expedition && { scene, low: LOW, sfx, say, pos: S.pos, keys: () => !document.body.classList.contains('touch'), changed: () => updatePanel(true),
    H: (x, z) => (S.spec.kind === 'gas' ? 0 : Math.max(S.hf.H(x, z), waterAt(x, z))), burst: (x, z, colour) => puff(tmpV.set(x, S.pos.y + 0.6, z), [colour, 0xffffff], LOW ? 20 : 50, 1.8, 1.6, 0.6),
    spot(x, z, room) {
      if (Math.hypot(x - S.spawn.x, z - S.spawn.z) < room + 2 || Math.hypot(x - ship.position.x, z - ship.position.z) < room + 3 || car.dist({ x, z }) < room + 3) return false; if (S.spec.kind === 'gas') return Math.hypot(x, z) < PLATFORM_R - 2;        // (the ship is not in the middle)
      const h = S.hf.H(x, z); if (h < waterAt(x, z) + 0.4 || S.world.town && town.solids(x, z, room + 3).length || S.world.towers && !(S.world.towers.free(x, z, room + 2) && S.world.towers.edge(x, z) > 24)) return false;
      const e = Math.max(1.5, 0.7 * room); return [[e, 0], [-e, 0], [0, e], [0, -e]].every(([p, q]) => Math.abs(S.hf.H(x + p, z + q) - h) < (room > 4 ? 0.22 : 0.5) * e) && rocksOf(S.world).every((r) => !r.alive || r.s < 0.4 || Math.hypot(r.x - x, r.z - z) > r.s + Math.min(room, 4));
    } }, outing = expedition && createOuting({ exp: expedition, host: gameHost }), trophies = expedition && createTrophies({ kept: expedition.kept, host: gameHost });
  const reign = createReign({ empire, host: { S, scene, low: LOW, shadows: SHADOWS, ship, sfx, puff, H: groundAt, say, quiet: () => S.t >= sayEnd, driving: () => car.driving, people, changed: () => updatePanel(true), event: (e) => S.events.push(e), bolted: (p) => scare(p, 14),
    met: (who) => S.folk?.met.has(`greeted ${who}`) || S.mind?.stance === 'come', curtain: (on, text) => hud?.curtain?.(on, text), gauge: (g) => hud?.siege?.(g),
    free: (x, z) => (S.spec.kind === 'gas' ? Math.hypot(x, z) < PLATFORM_R - 2 : S.hf.H(x, z) > waterAt(x, z) + 0.2 && !(S.world.towers?.edge?.(x, z) < 3) && !(S.world.towers && !S.world.towers.free(x, z, 2)) && !(S.world.town && town.solids(x, z, 3).length)) && Math.hypot(x - ship.position.x, z - ship.position.z) > 6 && !(car.here && car.dist({ x, z }) < 3) } });
  // for low flight: how high whatever stands at (x, z) is, m
  function tall(x, z) {
    const w = S.world; if (!w) return 0; let top = 0;
    if (w.towers) for (const b of w.towers.list) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) + Math.abs(dz) < 160 && Math.abs(b.c * dx + b.s * dz) < b.w / 2 + 9 && Math.abs(-b.s * dx + b.c * dz) < b.d / 2 + 9) top = Math.max(top, b.h); }
    if (w.towers && !w.towers.free(x, z, 9)) { const o = w.towers.port.here(x, z); if (o) top = Math.max(top, o.x < -8 ? 45 : 17); }
    if (w.towers) for (const m of w.towers.marks.list) if (Math.hypot(x - m.lift.x, z - m.lift.z) < 60) top = Math.max(top, m.lift.top - m.lift.y + 30);
    if (w.town) { const g = S.hf.H(x, z); for (const o of town.solids(x, z, 8)) top = Math.max(top, o.top - g); }
    return Math.max(top, coverAt(x, z) === COVER.trees ? 17 : 0);
  }
  const lowFlight = createLowFlight({ ship, wake: createWake({ ...hosts, wet: (x, z) => S.spec.kind !== 'gas' && waterAt(x, z) > S.hf.H(x, z) }), course: createCourse({ scene, low: LOW, tell: (e) => { if (e.what === 'flash') sfx.shutter(); else sfx.gate(e); raced?.(e); } }) }); let raced = null;
  const descent = createDescent({ hand, lowFlight, tall, SUN_I, renderer, scene, camera, low: LOW, atmoU, cloudU, clouds, sky, env, S, ship, setAir, buildSite, disposeWorld, liveWorld, show, bodyLight,
    getPost: () => (POST ? (post ??= createPost(renderer, atmoU, cloudU, clouds?.field)) : null), cabin, arrive, render: () => render(true) });

  const api = {
    enter, leave, forgotten, set raced(f) { raced = f; }, get others() { return others?.list() ?? []; }, alone() { others?.clear(); },
    // the place where one stands, as a direction on the globe
    get globeR() { return S.active ? S.hf.frame.R : null; },       // m
    get spot() { return S.active ? placeUnder(S.hf.frame, S.pos.x, S.pos.z) : null; },
    // an eclipse: see setEclipse; clearSky: no clouds from the next landing on; glass: the Sun through a telescope
    setEclipse, get eclipse() { return S.ecl ?? null; }, set clearSky(v) { S.clear = !!v; }, get glass() { return !!S.glass; }, set glass(v) { S.glass = !!v; },
    // look towards the Sun, with the land below it in the picture, or to where the shadow comes from. gently: turn there, unless one looks around oneself
    faceSun(gently) { const d = sky.sunDir; face(Math.atan2(-d.x, -d.z), Math.max(-0.05, Math.min(1.3, Math.asin(d.y) - 0.28)), gently); },
    faceShadow() { const q = atmoU.uUmb.value; if (atmoU.uUmbHere.value) face(Math.atan2(-q.x, -q.y), 0.14); },
    get gaze() { return { yaw: S.yaw, pitch: S.pitch }; },
    roll, get tube() { return S.active ? { on: tube.on, closed: tube.closed, share: +tube.k.toFixed(3), busy: tube.busy, possible: tube.possible } : null; },
    slowLight, get slow() { return slow.info(); },
    // for src/glass: f(camera, dt) holds the camera until film(null); the middle of the fourth arch of the old bridge, at the
    // parapet on the side of the fortress, or null as long as there is none; put something there; stand on the deck beside it
    film(f) { if (!f && S.film) { camera.near = 0.05; camera.fov = 70; camera.updateProjectionMatrix(); } if (f) slow.stop(null); S.film = f; },
    get parapet() {
      const L = S.active && !S.back && S.world?.life, e = L && L.bridges?.old; if (!e) return null;
      const o = along(e, e.len * 3.5 / 8, {}), w = (e.width + 0.7) / 2 - 0.2, at = S.world.place, k = -Math.sign(o.dz) || 1, nx = -o.dz * k, nz = o.dx * k;
      return { x: o.x + nx * w - at.ox, y: o.y + 1.03, z: o.z + nz * w - at.oz, yaw: Math.atan2(nx, nz), deck: { x: o.x + nx * (w - 1.1) - at.ox, y: o.y + 0.03, z: o.z + nz * (w - 1.1) - at.oz } };
    },
    place(object) { S.world.group.add(object); },
    stand({ x, y, z }, yaw, pitch = 0) { S.pos.set(x, y, z); S.vel.set(0, 0, 0); S.grounded = true; S.yaw = yaw; S.pitch = pitch; S.goal = null; },
    // a person on the old bridge in Würzburg who looks at the Sun, and the visitor beside them (earth/life.js): { eye, sun } or null
    tourist(late) {
      const d = sky.sunDir, w = S.active ? S.world?.life?.tourist?.([d.x, d.y, d.z], late) : null; if (!w) return null; const l = Math.hypot(d.x, d.z) || 1, [x, y, z] = w.feet;
      S.pos.set(x - 1.6 * d.x / l - 1.1 * d.z / l, y, z - 1.6 * d.z / l + 1.1 * d.x / l); S.vel.set(0, 0, 0); S.grounded = true; S.yaw = Math.atan2(-d.x, -d.z) - 0.5; S.pitch = 0.02; return { eye: w.eye, dark: w.dark, sun: [d.x, d.y, d.z] };
    },
    descent, breathe, sprout, update, render, resize, takeoff, camera, skyBodyGone, control, act, nearby, walkTo, drive, stick, look,
    // what can be done right here: use = what E would do, in a word or two (null: nothing)
    get detail() { return S.detail; }, get placeName() { return S.spec?.name; },
    get can() {
      const h = S.hint ?? '', use = car.driving ? 'Get out' : /drive/.test(h) ? 'Drive' : /pick up/.test(h) ? 'Pick up' : /talk|wares/.test(h) ? 'Talk' : /notes/.test(h) ? 'Look' : /lift/.test(h) ? 'Lift' : /rescue/.test(h) ? 'Rescue' : /win them/.test(h) ? 'Persuade' : / rule$/.test(h) ? 'Appoint' : /^E: take .* along/.test(h) ? 'Recall' : /read the/.test(h) ? 'Read' : /order/.test(h) ? 'Order' : /bag is full/.test(h) ? 'Bag full' : null;
      const roll = tube.on ? 'Unroll' : tube.possible ? 'Roll up' : null, mine = reign.can;
      return { use, ...mine, conquer: roll ? null : mine.conquer, flash: slow.on, scan: !!outing?.on, takeoff: nearShip(), callrover: !!car.here && !car.driving && car.dist(S.pos) > 7, roll, callship: S.active && S.spec.kind !== 'gas' && !S.incoming && shipWay().m > 60, drop: !car.driving && S.inventory.length > 0 };
    },
    // the spaceport (api.js): what there is, or go there
    get architecture() { const m = S.active && S.world.towers?.manner; return m ? { style: m.taste, roof: m.roof, tall: +m.tall.toFixed(2), words: mannerWords(m) } : null; },
    get port() { return S.active ? visit.state : null; }, toPort: () => S.active && !car.driving && visit.go(), depart: () => !!visit.state?.onSite && !car.driving && takeoff('port'),
    // for the radio in it: who hears it, from how far, through how much air
    get radio() { return S.active && car.here ? { driving: car.driving, dist: car.dist(S.pos), air: car.air } : null; },
    // the way from here to a place on this world (u: as in frame.js): metres, and degrees to the right
    wayTo(u) { if (!S.active) return null; const [x, , z] = S.hf.frame.at(u); return { distM: Math.hypot(x - S.pos.x, z - S.pos.z), bearingDeg: Math.round(-turn(x - S.pos.x, z - S.pos.z) * 180 / Math.PI) }; },
    get rover() { const i = car.info(), f = trap.record; return i && f.count ? { ...i, fines: f } : i; },
    // where one is on the planet (degrees), and the ship from here: metres over the ground, degrees to the right
    get at() { const h = here(); if (!S.active) return null; const w = shipWay(), t = summitWay(); return { ...(h && { lat: +h.lat.toFixed(4), lon: +h.lon.toFixed(4) }), what: S.spec.site?.what ?? S.spec.kind, ...(S.spec.kind !== 'gas' && { heightM: Math.round(heightHere()), summit: t && { name: t.name, invented: t.invented, heightM: t.heightM, distM: t.distM, bearingDeg: Math.round(-t.left * 180 / Math.PI), x: Math.round(t.x), z: Math.round(t.z) } }), ship: { distM: Math.round(w.m), bearingDeg: Math.round(-w.left * 180 / Math.PI) }, ...((q) => q && { town: q.town, towns: q.ways.map((v) => ({ name: v.name, distM: v.distM, bearingDeg: Math.round(-turn(v.x, v.z) * 180 / Math.PI), x: Math.round(S.pos.x + v.x), z: Math.round(S.pos.z + v.z) })) })(towns()) }; },
    get active() { return S.active; },
    // the map in the corner: metres from the middle to the rim, or null; zoomMap(m): the nearest scale, without a number the next one
    get map() { return S.active && mapOn() ? { radiusM: S.spec.kind === 'gas' ? 200 : mapScale() } : null; }, zoomMap,
    get inventory() { return S.inventory; },
    set inventory(v) { S.inventory = Array.isArray(v) ? v : []; updatePanel(true); },
    get tally() { return S.tally; },
    get pets() { return pets.list(); },
    set tally(v) { Object.assign(S.tally, v); },
    low: LOW,
    // dev/test hooks
    _debug: {
      state: S, fire, jump, interact, dropItem, dump, drink,
      setDetail, car, trap, deed, tube, minimap, outing, reign,
      setView(yaw, pitch) { S.yaw = yaw; S.pitch = pitch; },
      info: () => ({ pos: S.pos.toArray(), vel: S.vel.toArray(), grounded: S.grounded, enterMs: S.enterMs, day: S.day,
        alive: S.world?.creatures.list.filter((c) => c.alive).length, tally: { ...S.tally }, inventory: [...S.inventory] }),
    },
  };
  return api;
}
