// First-person walking on the surface of a planet or moon (or on a floating platform in a gas giant's clouds).
// API: createSurface({ renderer, hud, low }) -> { enter(spec), leave(), update(dt), render(), resize(), camera, active,
// skyBodyGone(id), inventory, tally }. See the README section in the module docs of src/surface/test.js for a spec example.
import * as THREE from 'three';
import { rng, hash, smooth } from './noise.js';
import { paceAt, pedalsAt } from '../touch.js';
import { heightField, createTerrain, createWater } from './terrain.js';
import { createSky } from './sky.js';
import { createShip, createPistol, createItem } from './ship.js';
import { rockGeometry, boulderGeometry, rockMaterial, rockMaterialHQ, rockUniforms, towerMaterial, createTraffic, createPlatform, createClouds,
  createPlaza, PLATFORM_R, GATE } from './props.js';
import { atmosphereParams, atmosphereUniforms, applyAtmosphere, skyRadianceJS, sunAtGroundJS, gloom, acesToSRGB, CHEAP_ACES_OK } from './atmosphere.js';
import { createPost } from './post.js';
import { groundTextures } from './groundtex.js';
import { createCloudSky } from './clouds.js';
import { createNearMap, createGrass, createStones } from './cover.js';
import { createTrees } from './vegetation.js';
import { createForest, createPlanting } from './trees.js';
import { createCreatures, raySphere, fieldNote, greeting, lastWords, WISE_HELLO, WISE_TALK, WISE_LAST, WISE_MISS, WISE_NAME } from './creatures.js';
import { createParticles, createBeam, createScorches, createFader } from './fx.js';
import * as TX from './texts.js';
import { createCar, carRange } from './car.js';
import { createDescent } from './descent.js';
import { createTown } from '../earth/town.js';
import { COVER } from '../earth/data.js';

const EYE = 1.7;            // m
const JUMP_V = 2.5;         // m/s take-off speed, same legs on every world
const MAX_APEX_T = 5;       // s: longer hops get the "courtesy thrusters" so Phobos/Ceres stay playable
// steps down on slow machines: share of the grass and stones, share of the resolution
const DETAIL_STEPS = [{ cover: 1, scale: 1 }, { cover: 0.6, scale: 1 }, { cover: 0.4, scale: 0.8 }, { cover: 0.25, scale: 0.62 }];
const SHADOW_R = 65;        // m around the player that the shadow map covers
const RUN = 4 / 1.4;        // running is this much faster than walking
const SHIP_R = 1.9;         // m, collision radius around the ship's axis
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

export function createSurface({ renderer, hud, low, texSize = 1024, cloudSize } = {}) {
  const LOW = low ?? detectLow(renderer);
  let sayEnd = 0;           // S.t when the last message has been read; key hints wait for it
  const say = (text, s = 4) => { sayEnd = S.t + s; hud?.say?.(text, s); };

  // ---- persistent scene objects ------------------------------------------------------------------------------------
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 4e5);
  camera.rotation.order = 'YXZ';
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  const hemi = new THREE.HemisphereLight(0x8899aa, 0x332211, 0.5);
  scene.add(sun, hemi, sun.target);
  // Normal quality: HDR target + composite (aerial perspective, bloom, glare) and a sun shadow map around the player.
  // LOW: straight to the screen with exponential fog and no shadows.
  const ext = renderer.extensions;
  const POST = !LOW && renderer.capabilities.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
  const SHADOWS = !LOW;
  // LOW renders straight to the screen with a matrix-free ACES curve (see atmosphere.js); the LOW fog colour matches it
  const CHEAP_TM = LOW && CHEAP_ACES_OK;
  const SUN_I = 3.2;          // sun illuminance in three's light units (sets the overall brightness)
  if (SHADOWS) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(3072, 3072);
    const sc = sun.shadow.camera;
    sc.left = -SHADOW_R; sc.right = SHADOW_R; sc.top = SHADOW_R; sc.bottom = -SHADOW_R; sc.near = 1; sc.far = 1400;
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.05;
  }
  const atmoU = atmosphereUniforms();
  // close-up textures of the ground and the clouds (normal quality only)
  const clouds = LOW ? null : createCloudSky(renderer, atmoU, cloudSize), cloudU = clouds?.uniforms ?? {};
  const env = LOW ? null : { tex: groundTextures(renderer, texSize), cloudU };
  const sky = createSky(LOW, atmoU, cloudU);
  let post = null;
  scene.add(sky.group);
  const ship = createShip(LOW);
  ship.traverse((o) => { if (o.isMesh) { o.castShadow = SHADOWS; o.receiveShadow = SHADOWS; } });
  scene.add(ship);
  const particles = createParticles(LOW ? 1500 : 4000);
  scene.add(particles.obj);
  const beam = createBeam();
  scene.add(beam.group, beam.impact);
  const scorches = createScorches(64);
  scene.add(scorches.mesh);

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
    say, sayOnce: (...a) => sayOnce(...a), puff: (...a) => puff(...a), soundOn: () => !!hud?.soundOn?.(), event: (e) => S.events.push(e),
    fell(t) { t.alive = false; S.world.trees.kill(t); },
  } });

  const S = {
    active: false, spec: null, hf: null, world: null, t: 0, yaw: 0, pitch: 0,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), grounded: true, gEff: 9.81, keys: new Set(), stick: { x: 0, y: 0 }, events: [],
    fireCD: 0, recoil: 0, inventory: [], items: [], done: new Set(), day: 1, sayCD: {}, panel: '', panelT: 0,
    fall: 0, flash: 0, spawn: new THREE.Vector3(), swimming: false, swimSaid: false, scorch: 0, shipZaps: 0,
    tally: { creatures: 0, sages: 0, buildings: 0, rocks: 0, trees: 0, celestial: 0, stars: 0 },
    detail: 0, slow: 0, slowN: 0, talkN: 0, hint: '', edgeSaid: 0, ctrl: null,
  };
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), ray = new THREE.Ray();
  const sayOnce = (key, text, s, cd = 6) => {
    if ((S.sayCD[key] || 0) > S.t) return;
    S.sayCD[key] = S.t + cd; say(text, s);
  };

  // Ground height under (x, z): terrain, the gas platform deck, or "nothing" (falls into the clouds).
  function groundAt(x, z) {
    if (S.spec.kind === 'gas') return Math.hypot(x, z) < PLATFORM_R - 0.05 ? 0 : -1e9;
    return S.hf.H(x, z);
  }
  const waterAt = (x, z) => (S.spec.kind === 'gas' || S.hf.water === null ? -1e9 : S.hf.waterAt(x, z));
  function floorAt(x, z) {
    const h = groundAt(x, z), w = waterAt(x, z);
    return h < w - EYE + 0.25 ? w - EYE + 0.25 : h;   // swimming: eye stays just above the water
  }

  // ---- world building ----------------------------------------------------------------------------------------------
  function colorsFor(spec) {
    const c = spec.colors || {};
    return { sky: c.sky, haze: c.haze, ground: c.ground || [0.5, 0.5, 0.5], ground2: c.ground2 || c.ground || [0.4, 0.4, 0.4] };
  }

  // what the creatures walk around
  function obstaclesOf(world) {
    const out = [{ x: ship.position.x, z: ship.position.z, r: SHIP_R + 1.5 }], near = (o) => Math.hypot(o.x, o.z) < 400;
    for (const r of world.rocks?.list ?? []) if (r.s > 0.35 && near(r)) out.push({ x: r.x, z: r.z, r: r.s });
    for (const t of world.trees?.list ?? []) if (near(t)) out.push({ x: t.x, z: t.z, r: 0.5 });
    for (const b of world.towers?.list ?? []) if (near(b)) out.push({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 });
    return out;
  }

  function buildRocks(world, spec, R, anchors) {
    const cfg = { rock: [170, 1.0], desert: [150, 0.8], ice: [70, 1.2], lava: [120, 0.9], terran: [40, 0.8], ocean: [10, 0.6] }[spec.kind];
    if (!cfg) return;
    const n = Math.round(cfg[0] * (LOW ? 0.55 : 1.3));
    const sharp = spec.kind === 'ice' || spec.kind === 'lava';
    // three shapes per world, one instanced mesh each
    const nv = LOW ? 3 : 5, geos = [], meshes = [];
    const c1 = spec.kind === 'ice' ? spec.colors.ground : spec.colors.ground2, c2 = spec.kind === 'ice' ? spec.colors.ground2 : spec.colors.ground2.map((v) => v * 0.7);
    const mat = !LOW ? rockMaterialHQ(spec, env, false) : rockMaterial(spec.kind === 'ice' ? spec.colors.ground : spec.colors.ground, c1 === c2 ? c1 : c2, LOW, sharp);
    for (let k = 0; k < nv; k++) {
      geos.push(LOW ? rockGeometry(spec.seed * 3 + k * 101, sharp, 1) : boulderGeometry(spec.seed * 3 + k * 101, sharp, 10));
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
    for (const m of meshes) { m.computeBoundingSphere(); world.group.add(m); }
    world.rocks = { meshes, list, geos, mat };
  }

  // Is (x, z) a spot where plants can grow? Returns the ground height there, or null.
  function fertile(x, z, minAbove = 0.6) {
    if (S.spec.place && (S.spec.place.built(x, z) || S.spec.place.cover(x, z) === COVER.water)) return null;
    const h = S.hf.H(x, z), w = S.hf.water === null ? null : waterAt(x, z);
    if (w !== null && h < w + minAbove) return null;
    if (h - S.hf.h0 > 380) return null;                                   // above the tree line
    const e = 1.5, sl = Math.hypot(S.hf.H(x + e, z) - h, S.hf.H(x, z + e) - h) / e;
    return sl > 0.55 ? null : h;
  }

  function buildTrees(world, spec, R) {
    const isOcean = spec.kind === 'ocean';
    const land = spec.place;
    const count = isOcean ? Math.round(22 * (spec.life?.plants ?? 1)) : Math.round((LOW ? 170 : 420) * (spec.life?.plants ?? 1));
    const trees = (LOW ? createTrees : createForest)({
      spec, R, low: LOW, H: S.hf.H, count: Math.round(count * (LOW ? 1 : isOcean ? 2.2 : 22)), windK: windStrength(spec),
      ...(!LOW && { ground: world.terrain.mesh.material.userData.u, cloudU, shade: world.terrain.shadeAt }),
      // where the land-cover map has woods; elsewhere a tree here and there, more of them in gardens
      ...(land && { woods: (x, z, name) => ({ [COVER.trees]: 1, [COVER.town]: 0.09, [COVER.shrubs]: name === 'bush' ? 0.5 : 0.03, [COVER.meadow]: 0.03 })[land.cover(x, z)] ?? 0.004 }),
      placeOk: (x, z) => (Math.hypot(x, z) > 12 ? fertile(x, z, isOcean ? 2.2 : 0.6) : null),
    });
    for (const m of trees.meshes) world.group.add(m);
    world.trees = trees; trees.setDensity?.(DETAIL_STEPS[S.detail].cover);
  }

  // Wind sway scales with air density (none in vacuum, a gentle breeze on Earth, more on thick worlds).
  function windStrength(spec) { return Math.min(1.6, Math.sqrt(Math.max(0, spec.pressureBar)) * 0.9); }

  function buildGroundCover(world, spec) {
    if (LOW) return;
    const living = spec.kind === 'terran' || spec.kind === 'ocean';
    const barren = ['rock', 'desert', 'ice', 'lava'].includes(spec.kind);
    if (!living && !barren) return;
    const clear = living ? 2.6 : 2.4;
    const ok = (x, z) => (spec.place?.cover(x, z) === COVER.town ? null : Math.hypot(x - ship.position.x, z - ship.position.z) < clear ? null
      : living ? fertile(x, z, spec.kind === 'ocean' ? 2.8 : 0.9) : S.hf.H(x, z) < waterAt(x, z) - 0.5 ? null : S.hf.H(x, z));
    const near = createNearMap(S.hf.H, ok, world.terrain.shadeAt);
    const gc = living ? createGrass({ spec, near, ground: world.terrain.mesh.material.userData.u, windK: windStrength(spec), cloudU })
      : createStones({ spec, near, rockU: rockUniforms(spec, env), cloudU, dens: { desert: 0.8, rock: 0.9, lava: 0.9, ice: 0.45 }[spec.kind] });
    gc.mesh.traverse((o) => { o.receiveShadow = SHADOWS; });
    gc.setDensity(DETAIL_STEPS[S.detail].cover);
    world.group.add(gc.mesh);
    world.cover = gc;
  }

  // City: towers are stacks of box parts (see towerMaterial in props.js); part matrices are kept relative to the
  // building so the cartoon crumble can move all of them together.
  function buildCity(world, spec, R) {
    const dens = spec.life?.cityDensity ?? 0.8;
    const inner = LOW ? 700 : 1150, cell = 52, recs = [];
    const lim = Math.ceil(inner / cell);
    for (let i = -lim; i < lim; i++) {
      for (let j = -lim; j < lim; j++) {
        const cx = (i + 0.5) * cell, cz = (j + 0.5) * cell, r = Math.hypot(cx, cz);
        if (r > inner || r < 62 || R() > 0.5 + 0.5 * dens) continue;
        const w = 14 + R() * 24, d = 14 + R() * 24;
        const x = cx + (R() - 0.5) * (40 - w), z = cz + (R() - 0.5) * (40 - d);
        const tall = Math.pow(R(), 3);
        const h = 3.4 * Math.round((12 + 40 * R() + 260 * tall * dens * smooth(60, 400, r) + 40 * dens) / 3.4);
        recs.push([x, z, w, d, h, 0]);
      }
    }
    const nOuter = Math.round((LOW ? 500 : 1300) * (0.5 + 0.5 * dens));
    for (let k = 0; k < nOuter; k++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(inner * inner + R() * (7000 * 7000 - inner * inner));
      const w = 40 + R() * 90, d = 40 + R() * 90, h = 3.4 * Math.round((40 + 500 * Math.pow(R(), 2.5) * dens + 60 * R()) / 3.4);
      recs.push([Math.cos(a) * r, Math.sin(a) * r, w, d, h, 1]);
    }
    // a few mega-spires on the horizon
    for (let k = 0; k < 6; k++) {
      const a = R() * Math.PI * 2, r = 1800 + R() * 4500;
      recs.push([Math.cos(a) * r, Math.sin(a) * r, 110 + R() * 80, 110 + R() * 80, 3.4 * Math.round((900 + 1400 * R()) / 3.4), 2]);
    }
    // Break each building into parts: [ox, oz, y0, y1, sx, sz, top]
    const partsOf = (w, d, h, far, PR) => {
      const P = [], style = PR();
      if (LOW) return [[0, 0, 0, h, w, d, 1]];   // LOW: plain boxes (the facade shader still varies them)
      if (style < 0.45) {                          // setback tower: podium, shaft, one or two setbacks, crown
        const pod = Math.min(h * 0.25, 3.4 * (2 + Math.floor(PR() * 3)));
        P.push([0, 0, 0, pod, w, d, 0]);
        let y = pod, sw = w * 0.82, sd = d * 0.82;
        const steps = h > 80 ? 3 : 2;
        for (let k = 0; k < steps; k++) {
          const y1 = k === steps - 1 ? h : y + (h - y) * (0.55 + 0.15 * PR());
          P.push([0, 0, y, y1, sw, sd, k === steps - 1 ? 1 : 0]);
          y = y1; sw *= 0.72; sd *= 0.72;
        }
      } else if (style < 0.75) {                   // slab with an offset service core sticking out of the roof
        P.push([0, 0, 0, h, w, d, 0]);
        P.push([(PR() - 0.5) * w * 0.4, (PR() - 0.5) * d * 0.4, h, h + 3.4 * (1 + Math.floor(PR() * 2)), w * 0.3, d * 0.3, 1]);
      } else {                                      // twin blades on a shared podium
        const pod = 3.4 * 3;
        P.push([0, 0, 0, pod, w, d, 0]);
        P.push([-w * 0.22, 0, pod, h, w * 0.4, d * 0.85, 1]);
        P.push([w * 0.25, 0, pod, h * (0.6 + 0.3 * PR()), w * 0.38, d * 0.7, 1]);
      }
      if (far !== 1 && !LOW) {                      // rooftop plant and an antenna on tall ones
        const top = P[P.length - 1];
        P.push([top[0] + (PR() - 0.5) * top[4] * 0.4, top[1] + (PR() - 0.5) * top[5] * 0.4, top[3], top[3] + 2.5, top[4] * 0.25, top[5] * 0.2, 0]);
        if (h > 120 && PR() < 0.6) P.push([top[0], top[1], top[3], top[3] + h * 0.12, 0.6, 0.6, 1]);
      }
      return P;
    };
    const all = [];
    recs.forEach(([x, z, w, d, h, far], bi) => {
      const PR = rng(spec.seed + bi * 7919);
      all.push({ x, z, w, d, h, far, parts: partsOf(w, d, h, far, PR), seed: PR(), style: [0, 0.5, 1][Math.floor(PR() * 3)] });
    });
    const nParts = all.reduce((a, b) => a + b.parts.length, 0);
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const c1 = spec.colors.ground2 || [0.6, 0.6, 0.65], c2 = [0.75, 0.78, 0.82];
    const mat = towerMaterial(c1, c2, LOW, atmoU);
    mat.userData.u.uGround.value = S.hf.h0;
    const mesh = new THREE.InstancedMesh(geo, mat, nParts);
    mesh.castShadow = SHADOWS; mesh.receiveShadow = SHADOWS;
    const m4 = new THREE.Matrix4(), list = [], col = new THREE.Color();
    let pi = 0;
    all.forEach((b, i) => {
      const y = Math.min(S.hf.H(b.x - b.w / 2, b.z - b.d / 2), S.hf.H(b.x + b.w / 2, b.z + b.d / 2)) - 1;
      const parts = b.parts.map(([ox, oz, y0, y1, sx, sz, top]) => {
        const k = pi++;
        mesh.setMatrixAt(k, m4.makeScale(sx, y1 - y0, sz).setPosition(b.x + ox, y + y0, b.z + oz));
        mesh.setColorAt(k, col.setRGB(b.seed, sx < 1 ? 0.5 : b.style, top));
        return { k, ox, oz, y0, y1, sx, sz };
      });
      list.push({ x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, y, alive: true, anim: -1, i, parts, name: `${['Azure', 'Gilded', 'Seventh', 'Humming', 'Patient', 'Lantern', 'Orbital'][i % 7]} `
        + `${['Spire', 'Tower', 'Stack', 'Needle', 'Arcology', 'Block'][(i * 7) % 6]}` });
    });
    mesh.computeBoundingSphere();
    world.group.add(mesh);
    world.towers = { mesh, list, mat, geo };
    // sky traffic and the plaza (paving is in the terrain shader; lamps, planters and benches here)
    const traffic = createTraffic(spec.seed, LOW ? 500 : 1200, 2500);
    world.group.add(traffic);
    world.traffic = traffic;
    const plaza = createPlaza(S.hf.H, LOW, spec);
    plaza.traverse((o) => { if (o.isMesh) { o.castShadow = SHADOWS && !o.userData.noShadow; o.receiveShadow = SHADOWS; } });
    world.group.add(plaza);
    world.plaza = plaza;
    if (!LOW) {      // shrubs in the planters, trees around the plaza and along the pavements
      const T = rng(spec.seed + 808), spots = { bush: [], ash: [], birch: [] };
      for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * Math.PI * 2; for (let k = 0; k < 3; k++) { const x = Math.cos(a) * 26 + (T() - 0.5) * 1.5, z = Math.sin(a) * 26 + (T() - 0.5) * 1.5; spots.bush.push([x, S.hf.H(x, z) + 0.45, z, 0.7 + 0.35 * T()]); } }
      for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * Math.PI * 2, x = Math.cos(a) * 40, z = Math.sin(a) * 40; if (Math.min(Math.abs(x), Math.abs(z)) > 8) spots.ash.push([x, S.hf.H(x, z), z, 0.5 + 0.12 * T()]); }
      for (const s of [-1, 1]) for (const side of [-7.6, 7.6]) for (let d = 54; d < 230; d += 13) for (const flip of [0, 1]) {
        const x = flip ? side : s * d, z = flip ? s * d : side; if (Math.abs(((flip ? z : x) + 26 + 5200) % 52 - 26) > 9 && T() < 0.85) spots[flip ? 'birch' : 'ash'].push([x, S.hf.H(x, z), z, 0.45 + 0.15 * T()]);
      }
      world.planting = createPlanting({ seed: spec.seed, leaf: new THREE.Color(0.1, 0.15, 0.045), windK: windStrength(spec), ground: world.terrain.mesh.material.userData.u, cloudU, spots });
      world.group.add(world.planting.group);
    }
  }

  function disposeWorld() {
    const w = S.world;
    if (!w) return;
    scene.remove(w.group);
    w.group.traverse((o) => {
      if (o.userData.shared) return;
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
    if (car.here) car.leave();
    ship.visible = false; S.items = [];
    w.terrain?.dispose(); w.water?.dispose(); w.creatures?.dispose(); w.trees?.dispose(); w.cover?.dispose(); w.town?.dispose();
    S.world = null;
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
    if (S.world) disposeWorld();
    spec = S.spec = { ...spec, colors: colorsFor(spec), g: Math.max(1e-4, spec.g || 9.81), pressureBar: spec.pressureBar || 0 };
    S.hf = heightField(spec);
    S.atm = atmosphereParams(spec); S.air = 1;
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
    S.t = 0; sayEnd = 0;
    resize();
    applyLight();
    clouds?.setup(spec, S.atm, 0, later);
    buildEnvironment();
  }

  // Everything that stands and lives at the landing site, piece by piece, so that it can be made during the approach.
  // now: the ground itself at once, too
  function* buildSite(now = false) {
    const spec = S.spec, R = rng(spec.seed * 13 + 5), world = { group: new THREE.Group(), kind: spec.kind };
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
    // Ship at the origin, player 15 m away with the ship ~35 deg to the right of the view.
    // (where there is a view, ship and rover stand aside)
    const aside = spec.place && spec.view ? 1.35 : 0.6;
    const D = F.clone().multiplyScalar(Math.cos(aside)).addScaledVector(Rt, Math.sin(aside));
    // On a gas giant the player starts in the middle of the platform (so the cloud sea is visible past the rail)
    const gas = spec.kind === 'gas';
    const shipXZ = gas ? D.clone().multiplyScalar(15) : new THREE.Vector3();
    if (gas) { S.pos.set(0, 0, 0); S.pitch = Math.min(S.pitch, -0.2); } else S.pos.copy(D).multiplyScalar(-15);
    const at = (f, r) => [S.pos.x + F.x * f + Rt.x * r, S.pos.z + F.z * f + Rt.z * r];
    const carAt = aside > 1 ? at(8, -8) : at(10, 0.6), anchors = [[shipXZ.x, shipXZ.z], [S.pos.x, S.pos.z], at(3.5, 1.2), carAt];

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
      world.group.add(world.terrain.mesh);
      if (S.hf.water !== null) {
        // deep water: blue-green, nudged towards the sky colour; shallows: the sea floor's colour through clear water
        const sc = new THREE.Color().fromArray(spec.colors.sky || [0.3, 0.4, 0.5]);
        const water = new THREE.Color(0.01, 0.05, 0.08).lerp(sc, 0.12);
        const shallow = new THREE.Color(0.1, 0.32, 0.3).lerp(new THREE.Color().fromArray(spec.colors.ground), 0.25);
        world.water = createWater(spec, S.hf, world.terrain.Rmax, LOW, { water, shallow }, atmoU, cloudU, now);
        world.group.add(world.water.mesh);
      }
      while (!world.terrain.ready || world.water?.ready === false) { world.terrain.follow(0, 0, 6); world.water?.follow(0, 0, 3); yield; }
      buildRocks(world, spec, R, anchors);
      yield;
      if (spec.kind === 'terran' || spec.kind === 'ocean') buildTrees(world, spec, R);
      yield;
      if (spec.kind === 'city') { buildCity(world, spec, R); yield; }
      if (spec.place) { world.town = createTown({ at: spec.place, H: S.hf.H, low: LOW, cloudU, seed: 7 }); world.group.add(world.town.group); yield; }
      const wd = world.terrain.mesh.material.userData.u.uWind.value;
      wd.set(Math.cos(hash(1, 2, spec.seed % 100000) * 6.28), Math.sin(hash(1, 2, spec.seed % 100000) * 6.28));
    }
    ship.position.set(shipXZ.x, gas ? 0 : S.hf.H(0, 0) - 0.05, shipXZ.z);
    ship.visible = now;
    ship.rotation.y = R() * 6.28;
    ship.userData.hull.color.set(0xffffff);
    S.shipZaps = 0;

    world.creatures = createCreatures({
      spec, H: groundAt, low: LOW, platformR: PLATFORM_R,
      greet: { alien: at(9, -2.5), wise: at(7, -1.5), floater: at(14, 2), ahead: (x, z) => (x - S.pos.x) * F.x + (z - S.pos.z) * F.z > 12 },
      ok: (x, z) => S.hf.H(x, z) > waterAt(x, z) + 0.4,
      atmoU, cloudU, obstacles: obstaclesOf(world),
    });
    yield;
    world.group.add(world.creatures.group);
    world.creatures.group.traverse((o) => { if (o.isMesh) { o.castShadow = SHADOWS; o.receiveShadow = SHADOWS; } });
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
    if (spec.kind !== 'gas') buildGroundCover(world, spec);
    yield;
    car.enter({ spec, hf: S.hf, world, ship, x: carAt[0], z: carAt[1], yaw: S.yaw + 2.2 });
    S.spawn.copy(S.pos);
    S.vel.set(0, 0, 0); S.grounded = true; S.gEff = spec.g; S.fall = 0; S.flash = 0;
    S.done = new Set(); S.events = []; S.keys.clear(); S.ctrl = null; S.goal = null; S.swimSaid = false; S.edgeSaid = 0;
    particles.clear(); scorches.clear();

    if (car.here) car.root.visible = now;
  }

  // Out of the ship: from now on one walks. from: the pose of the ship's window, for the camera to come from
  function arrive(from = null) {
    S.active = true; S.hint = ''; S.hintDue = false; S.lift = null;
    ship.visible = !from; S.world.group.visible = true; if (car.here) car.root.visible = true;
    S.glide = from && { t: 0, T: 2.6, pos: from.pos.clone(), quat: from.quat.clone(), fov: from.fov };
    camera.near = 0.05; camera.far = 4e5; camera.fov = from ? from.fov : 70; camera.up.set(0, 1, 0);
    atmoU.uEye.value.set(0, 1, 0, 0); clouds?.more(200); if (clouds) cloudU.uCloudMix.value.z = 1;
    if (scene.fog) scene.fog.density = S.fogDensity;
    sky.group.scale.setScalar(1);
    if (post) { post.uniforms.uFade.value = 1; post.uniforms.uReach.value = 2e5; post.uniforms.uMist.value.w = 0; if (post.volume) post.volume.on = 0; }
    resize();
    S.panel = '';
    updatePanel(true);
    say(TX.welcome(S.spec), 7);
  }

  function leave() {
    if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    descent.close();
    car.leave();
    disposeWorld();
    S.active = false;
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
  function applyLight() {
    const spec = S.spec, sd = sky.sunDir, alive = sky.state.alive, neb = sky.state.nebula, prm = S.atm;
    const sc = spec.sun.color || [1, 1, 1];
    applyAtmosphere(atmoU, prm, sd, sc, alive);
    const atm = prm.on ? Math.min(1, prm.tauR.z + prm.tauMext + 0.3) : 0;
    // the sun's disc sets gradually; in air, twilight lingers a bit longer
    const day = smooth(-0.06 - 0.1 * atm, 0.1, sd.y) * alive;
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
    const night = (spec.kind === 'city' ? 0.035 : 0.03) * (1 - day);
    const floor = 0.004 + 0.01 * alive * sunUp;                           // vacuum: crisp, nearly black shadows
    hemi.color.setRGB(amb[0] + night * 0.55 + floor, amb[1] + night * 0.6 + floor, amb[2] + night * 0.85 + floor);
    if (neb > 0) hemi.color.r += 0.03 * neb, hemi.color.b += 0.04 * neb;  // nebula glow after the star died
    const g = spec.colors.ground, gl = (sunUp * SUN_I * Math.max(0, sd.y)) / Math.PI;
    hemi.groundColor.setRGB(g[0] * (sg[0] * gl + amb[0]), g[1] * (sg[1] * gl + amb[1]), g[2] * (sg[2] * gl + amb[2]));
    hemi.intensity = Math.PI * 0.7;           // ~70% of the sky dome is open above a typical spot
    if (spec.kind === 'gas') hemi.groundColor.copy(new THREE.Color().fromArray(g)).multiplyScalar(gl * 0.8 + lum(amb));
    // exposure: a fixed "sunny 16" by day, opening up by up to ~2.5 stops at night (dark adaptation)
    const thick = smooth(1.6, 3, prm.on ? prm.tauRx.y + prm.tauMext : 0);
    S.exposure = (0.74 + 1.6 * (1 - day)) * (1 + thick * day * (gloom(lum(sg) * SUN_I * sunUp * Math.max(0, sd.y), lum(amb)) - 1) * (S.air ?? 1));
    osun.position.copy(sd).applyQuaternion(camera.quaternion.clone().invert());
    osun.color.copy(sun.color);
    osun.intensity = sun.intensity * 0.9;
    ohemi.color.copy(hemi.color); ohemi.groundColor.copy(hemi.groundColor);
    ohemi.intensity = hemi.intensity * 1.2 + 0.3;
    if (scene.fog) {     // LOW mode: fog fades into the tone-mapped horizon colour (fog is applied after tone mapping)
      const f = acesToSRGB(hor, S.exposure, CHEAP_TM);
      scene.fog.color.setRGB(f[0], f[1], f[2]);
    }
    skyAdd.setRGB(zen[0], zen[1], zen[2]);
    S.starVis = Math.max(0, Math.min(1, 1 - lum(zen) * S.exposure * 25)) * (1 - thick);   // stars vanish once the sky is lit
    sky.setSunColor(new THREE.Color(sc[0] * alive, sc[1] * alive, sc[2] * alive));
    for (const u of [S.world?.terrain?.mesh.material.userData.u, ...descent.materials()]) if (u) {
      u.uDay.value = day; u.uTime.value = S.t;
      u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity); u.uSunDirW.value.copy(sd);
    }
    const tu = S.world?.towers?.mat.userData.u;
    if (tu) tu.uDay.value = day;
    S.world?.town?.setDay(day);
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
    envGround.material.color.copy(hemi.groundColor).multiplyScalar(hemi.intensity / Math.PI);   // the lit ground, seen in shiny metal
    pmrem ??= new THREE.PMREMGenerator(renderer);
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0.03, 0.1, 1000);
    scene.environment = envRT.texture; overlay.environment = envRT.texture;
    old?.dispose();
    S.envDead = sky.state.dead;
  }
  const bodyLight = (dir) => skyRadianceJS(S.atm, sky.sunDir, S.spec.sun.color || [1, 1, 1], sky.state.alive, [dir.x, Math.max(0.01, dir.y), dir.z]);

  // Keep the shadow map centred on the player, snapped to whole shadow texels so the edges do not shimmer.
  const lr = new THREE.Vector3(), lu = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function placeSun() {
    const sd = sky.sunDir;
    if (!SHADOWS) { sun.position.copy(sd); sun.target.position.set(0, 0, 0); return; }
    lr.crossVectors(Math.abs(sd.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : up, sd).normalize();
    lu.crossVectors(sd, lr);
    const texel = 2 * SHADOW_R / sun.shadow.mapSize.x, p = S.pos;
    const a = Math.round(p.dot(lr) / texel) * texel, b = Math.round(p.dot(lu) / texel) * texel, c = p.dot(sd);
    sun.target.position.copy(lr).multiplyScalar(a).addScaledVector(lu, b).addScaledVector(sd, c);
    sun.position.copy(sun.target.position).addScaledVector(sd, 600);
    sun.target.updateMatrixWorld();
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
    if (e.code === 'KeyM') { hud?.toggleSound?.(); return; }
    if (car.driving) {
      car.keyDown();
      switch (e.code) {
        case 'KeyF': fire(); break;
        case 'KeyE': car.getOut(); break;
        case 'KeyC': car.nextView(); break;
        case 'KeyL': car.toggleLights(S.day); break;
        case 'KeyR': car.reset(); break;
        case 'KeyT': takeoff(); break;
        default:
      }
      return;
    }
    switch (e.code) {
      case 'KeyV': callCar(); break;
      case 'KeyF': fire(); break;
      case 'KeyE': interact(); break;
      case 'KeyG': dropItem(); break;
      case 'KeyP': dump(); break;
      case 'KeyH': drink(); break;
      case 'KeyT': takeoff(); break;
      case 'Space': jump(); break;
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
    if (!S.active || !S.grounded || S.fall > 0 || car.driving) return false;
    const g = S.spec.g, vEsc = Math.sqrt(2 * g * S.hf.R);
    const capped = JUMP_V / g > MAX_APEX_T || JUMP_V >= vEsc;
    S.gEff = capped ? JUMP_V / MAX_APEX_T : g;
    S.vel.y = JUMP_V;
    S.grounded = false;
    const txt = TX.jumpText(S.spec, capped && JUMP_V < vEsc, vEsc);
    if (txt) sayOnce('jump', txt, 6, 25);
    return true;
  }

  function nearShip() { return Math.hypot(S.pos.x - ship.position.x, S.pos.z - ship.position.z) < 6 && S.fall === 0; }

  function takeoff() {
    if (!S.active) return false;
    if (!nearShip()) { sayOnce('far', 'Walk back to your ship (within 6 m) to take off.', 3, 3); return false; }
    if (car.driving && S.vel.length() > 2) { sayOnce('far', 'Stop first, then take off.', 3, 3); return false; }
    if (S.lift) return true;
    // back into the seat: the camera goes up to the ship's window, and then the ship takes over
    S.keys.clear(); S.goal = S.ctrl = null; S.glide = null; stick(0, 0);
    if (!descent.canFly) { S.events.push({ type: 'takeoff' }); return true; }
    descent.warm();
    S.lift = { t: 0, T: 1.9, pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov };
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
    if (!S.active || car.driving || car.dist(S.pos) > 3.4 || !car.board()) return false;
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
    if (board()) return true;
    const cl = S.world.creatures.list;
    const w = nearest(cl, 4.5, (c) => c.kind === 'wise');
    if (w) {
      const line = WISE_TALK[(w.talk + S.talkN++) % WISE_TALK.length].replace('{m}', String(S.talkN + 2));
      w.speak = 6;
      say(`${w.name}: “${line}”`, 7);
      return true;
    }
    const a = nearestAnimal();
    if (a) { say(`${fieldNote(a, S.spec.g)} ${greeting(a, pick)}`, 11); return true; }
    if (quiet) return false;
    if (nearShip()) { say('Your trusty ship. Press T to take off.', 3); return false; }
    sayOnce('nothing', 'Nothing to interact with here. Walk up to things (crate, beings) and press E.', 3, 3);
    return false;
  }

  function dropItem() {
    if (!S.active || car.driving) return false;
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
    ray.set(camera.position.clone(), dir);
    const muzzle = car.driving ? car.muzzle(new THREE.Vector3()) : new THREE.Vector3(0.12, -0.1, -0.52).applyMatrix4(camera.matrixWorld);
    let best = { t: 6000, kind: null };
    const consider = (t, kind, ref) => { if (t !== null && t < best.t) best = { t, kind, ref }; };
    const w = S.world;
    const ch = w.creatures.raycast(ray, best.t);
    if (ch) consider(ch.t, ch.c.kind, ch.c);
    if (w.rocks) for (const r of w.rocks.list) if (r.alive) consider(raySphere(ray, tmpV.set(r.x, r.y + r.s * 0.2, r.z), r.s * 0.85), 'rock', r);
    if (w.trees) {
      for (const tr of w.trees.list) {
        if (!tr.alive) continue;
        consider(raySphere(ray, tmpV.set(tr.x, tr.cy, tr.z), tr.cs * 1.2), 'tree', tr);
        consider(raySphere(ray, tmpV.set(tr.x, tr.y + tr.h * 0.5, tr.z), 0.45), 'tree', tr);
      }
    }
    if (w.towers) {
      for (const b of w.towers.list) {
        if (!b.alive || b.anim >= 0) continue;
        consider(rayAABB(ray.origin, dir, b.x - b.w / 2, b.y, b.z - b.d / 2, b.x + b.w / 2, b.y + b.h, b.z + b.d / 2), 'tower', b);
      }
    }
    if (w.town) consider(w.town.raycast(ray.origin, dir, best.t), 'house');
    for (const it of S.items) if (it.alive) consider(raySphere(ray, it.mesh.position, 0.45), 'item', it);
    for (let k = 0; k < 4; k++) consider(raySphere(ray, tmpV.set(ship.position.x, ship.position.y + 1.6 + k * 2.4, ship.position.z), 1.5), 'ship');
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

    const hitP = ray.at(best.kind ? best.t : 3000, new THREE.Vector3());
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
    S.world.creatures.startle(p, r, 6);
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
        say(`${c.name}: “${pick(WISE_LAST)}” *poof*`, 6);
        break;
      }
      case 'rock': {
        const r = best.ref; r.alive = false;
        r.mesh.setMatrixAt(r.i, new THREE.Matrix4().makeScale(0, 0, 0)); r.mesh.instanceMatrix.needsUpdate = true;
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
      case 'house':
        puff(p, [0xffcc66, 0xffffff, 0xff8844], 25, 3, 1.2, 0.3);
        sayOnce('house', `Real people live there. The laser politely switches to “scorch mark”, and ${S.spec.site?.name ?? 'the town'}'s heritage office opens a file.`, 5, 20);
        break;
      case 'tower': {
        const b = best.ref; b.anim = 0;
        T.buildings++;
        say(`The ${b.name} ${pick(TX.TOWER_ZAP)}`, 4);
        puff(p, [0xffcc66, 0xffffff, 0xff8844], 80, 6, 2, 0.3);
        break;
      }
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
        if (w.creatures.list.some((c2) => c2.kind === 'wise' && c2.alive && c2.obj.position.distanceTo(p) < 12)) sayOnce('wisemiss', pick(WISE_MISS), 5, 12);
        break;
      }
      default:
    }
    updatePanel(true);
  }

  function updateTowers(dt) {
    const tw = S.world.towers;
    if (!tw) return;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pm = new THREE.Matrix4();
    let any = false;
    for (const b of tw.list) {
      if (b.anim < 0 || !b.alive) continue;
      b.anim += dt;
      const k = Math.min(1, b.anim / 2.2), e = k * k;
      // cartoon crumble: lean over, squash and sink into its own foundations, puffing dust
      q.setFromAxisAngle(new THREE.Vector3(1, 0, 0.4).normalize(), 0.35 * e);
      m4.compose(new THREE.Vector3(b.x, b.y - b.h * 0.95 * e, b.z), q, new THREE.Vector3(1 + 0.15 * e, 1 - 0.3 * e, 1 + 0.15 * e));
      for (const pt of b.parts) {
        pm.makeScale(pt.sx, pt.y1 - pt.y0, pt.sz).setPosition(pt.ox, pt.y0, pt.oz);
        tw.mesh.setMatrixAt(pt.k, pm.premultiply(m4));
      }
      any = true;
      if (Math.random() < dt * 25) {
        const a = Math.random() * 6.28;
        puff(new THREE.Vector3(b.x + Math.cos(a) * b.w * 0.6, b.y + 2, b.z + Math.sin(a) * b.d * 0.6), [0xbbaa99, 0x998877, 0xddccbb], 25, 3 + b.w * 0.05, 3, 0.5);
      }
      if (k >= 1) { b.alive = false; for (const pt of b.parts) tw.mesh.setMatrixAt(pt.k, m4.makeScale(0, 0, 0)); }
    }
    if (any) tw.mesh.instanceMatrix.needsUpdate = true;
  }

  // ---- per-frame -----------------------------------------------------------------------------------------------------
  function walkSpeed() {
    const g = S.spec.g, run = S.keys.has('ShiftLeft') || S.keys.has('ShiftRight');
    // Walking speed follows roughly the Froude-number trend (slower loping in low g), heavy worlds tire you out.
    const k = g < 9.81 ? Math.max(0.55, Math.pow(g / 9.81, 0.2)) : Math.pow(9.81 / g, 0.35);
    return (run ? 1.4 * RUN : 1.4) * k * (S.swimming ? 0.5 : 1);
  }

  // Too slow for this machine? After two seconds in a row below about 28 pictures a second, take the next step down.
  // It stays there for the visit, also on other worlds: going back up would only start the stutter again.
  function watchSpeed(dt) {
    if (LOW || S.t < 2 || S.detail >= DETAIL_STEPS.length - 1) return;
    S.slow += dt; S.slowN++;
    if (S.slow < 2) return;
    if (S.slow / S.slowN > 0.036) setDetail(S.detail + 1);
    S.slow = S.slowN = 0;
  }
  function setDetail(k) {
    S.detail = Math.max(0, Math.min(DETAIL_STEPS.length - 1, k));
    S.world?.cover?.setDensity(DETAIL_STEPS[S.detail].cover); S.world?.trees?.setDensity?.(DETAIL_STEPS[S.detail].cover);
  }

  function update(dt) {
    if (!S.active) return null;
    watchSpeed(dt);
    dt = Math.min(0.1, Math.max(0, dt));
    S.t += dt;
    S.fireCD -= dt;
    const K = S.keys, spec = S.spec;
    // look with arrow keys (no pointer lock needed)
    const look = 1.6 * dt, riding = car.driving;
    if (riding) {
      car.position(S.pos); car.velocity(S.vel); S.pos.y = groundAt(S.pos.x, S.pos.z); S.yaw = car.yaw(); S.grounded = true; S.swimming = false;
    } else {
    if (K.has('ArrowLeft')) S.yaw += look;
    if (K.has('ArrowRight')) S.yaw -= look;
    if (K.has('ArrowUp')) S.pitch = Math.min(1.5, S.pitch + look);
    if (K.has('ArrowDown')) S.pitch = Math.max(-1.5, S.pitch - look);
    if (S.goal) { // walkTo(): face the goal and walk until close
      const dx = S.goal.x - S.pos.x, dz = S.goal.z - S.pos.z, d = Math.hypot(dx, dz);
      S.goal.t -= dt;
      if (d <= S.goal.stop || S.goal.t <= 0) S.goal = null;
      else { S.yaw = Math.atan2(-dx, -dz); S.ctrl = { forward: 1, right: 0, turn: 0, t: 0.15 }; }
    }
    if (S.ctrl) S.yaw -= S.ctrl.turn * Math.PI / 180 * Math.min(dt, S.ctrl.t);   // positive turn = to the right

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
      const sp = walkSpeed() * (push ? paceAt(push, RUN) : Math.min(1, ml)), tx = ml ? mx / ml * sp : 0, tz = ml ? mz / ml * sp : 0;
      const a = Math.min(1, dt * 8);
      S.vel.x += (tx - S.vel.x) * a; S.vel.z += (tz - S.vel.z) * a;
    }
    // gravity (gEff only differs from g during a "courtesy thruster" low-g hop)
    if (!S.grounded) S.vel.y -= (S.fall > 0 ? spec.g : S.gEff) * dt;
    const ox = S.pos.x, oz = S.pos.z;
    S.pos.addScaledVector(S.vel, dt);
    collide(ox, oz);
    const fl = floorAt(S.pos.x, S.pos.z);
    if (S.pos.y <= fl) {
      if (!S.grounded && S.vel.y < -6 && spec.kind !== 'gas') sayOnce('land', `Thud. You hit the ground at ${TX.num(-S.vel.y)} m/s.`, 3, 5);
      S.pos.y = fl; S.vel.y = 0; S.grounded = true; S.gEff = spec.g;
    } else if (S.grounded) {
      if (S.pos.y - fl < 0.6 && fl > -1e8) S.pos.y = fl;        // stick to the ground walking downhill
      else { S.grounded = false; S.gEff = spec.g; }
    }
    }
    // swimming?
    const w = waterAt(S.pos.x, S.pos.z);
    S.swimming = !riding && groundAt(S.pos.x, S.pos.z) < w - EYE + 0.25 && S.grounded;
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
    } else if (S.flash <= 0) fader.material.uniforms.uA.value = 0;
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
      camera.rotation.set(S.pitch, S.yaw, 0);
      camera.updateMatrixWorld();
    }
    if (car.here) {
      car.update(dt, K, S.pos, { sun, hemi, sunDir: sky.sunDir, day: S.day ?? 1 }, renderer.domElement.height * (POST ? DETAIL_STEPS[S.detail].scale : 1));
      const at = car.done();
      if (at) { S.pos.set(at.x, floorAt(at.x, at.z), at.z); S.vel.set(0, 0, 0); S.yaw = at.yaw; S.pitch = -0.05; S.grounded = true; S.gEff = spec.g; S.keys.clear(); updatePanel(true); }
    }
    moveView(dt);
    pistol.visible = !car.driving && !S.glide && !S.lift;
    liveWorld(dt);
    sky.update(dt, camera, S.starVis, bodyLight, S.t);
    if (sky.state.dead && !S.envDead && sky.state.deadT > 1) { clouds?.repaint(S.t); buildEnvironment(); }   // the star is gone: relight
    ship.userData.flame.material.color.setRGB(0.02, 0.008, 0.004);      // engines off, still a little warm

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
    if (it) hint = `E: pick up the ${it.id}`;
    else if (!car.driving && car.dist(S.pos) >= 3.4) {
      if (nearest(wd.creatures.list, 4.5, (c) => c.kind === 'wise')) hint = 'E: talk';
      else if (nearestAnimal()) hint = 'E: field notes';
    }
    if (hint !== S.hint) { S.hint = hint; S.hintDue = !!hint; updatePanel(true); }
    if (S.hintDue && S.t >= sayEnd) { S.hintDue = false; hud?.say?.(hint, 2.5); }
    // greetings from the Lanternfolk
    for (const c of wd.creatures.list) {
      if (c.kind === 'wise' && c.alive && !c.hello && c.obj.position.distanceTo(S.pos) < 7) {
        c.hello = 1;
        sayOnce('wisehello', `${c.name} (${WISE_NAME}): “${pick(WISE_HELLO).replace('{n}', String(2 + Math.floor(Math.random() * 6)))}”`, 7, 20);
      }
    }
    S.panelT -= dt;
    if (S.panelT <= 0) { S.panelT = 0.5; updatePanel(); }
    return S.events.shift() || null;
  }

  // Everything that moves by itself. alt: how far below it all is (from the ship)
  function liveWorld(dt, alt = 0) {
    const wd = S.world, spec = S.spec;
    placeSun();
    if (wd && alt < 3000) {
      wd.cover?.update(camera.position.x, camera.position.y, camera.position.z, S.t);
      wd.trees?.update(S.t, S.pos.x, S.pos.z);
      wd.creatures.update(dt, S.t, S.pos, spec.g, S.day);
      updateItems(dt);
      updateTowers(dt);
      particles.update(dt, spec.g, spec.pressureBar > 0.001 ? 1.5 * Math.min(2, Math.sqrt(spec.pressureBar)) : 0);
      beam.update(dt);
      wd.planting?.update(S.t);
      if (wd.water) wd.water.mesh.material.userData.u.uTime.value = S.t;
      if (wd.clouds) wd.clouds.update(S.t);
      if (wd.traffic) { wd.traffic.material.uniforms.uTime.value = S.t; wd.traffic.material.uniforms.uScale.value = renderer.domElement.height / 2; }
      if (wd.platform) wd.platform.userData.beacon.color.setRGB(S.t % 1.2 < 0.25 ? 1 : 0.25, 0.05, 0.03);
    }
    applyLight();
    clouds?.update(S.t);
  }
  // the site as a whole, seen or not
  function show(on) { S.world.group.visible = ship.visible = on; if (car.here) car.root.visible = on; }

  // where one sits in the ship, and the view from there
  function cabin(out, yaw = S.yaw) {
    out.pos.set(ship.position.x, ship.position.y + cabin.high, ship.position.z); out.quat.setFromEuler(new THREE.Euler(-0.06, yaw, 0, 'YXZ')); out.fov = 60; return out;
  }
  cabin.high = 8.2;
  const seat = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 60 };
  // getting out and getting in: the camera's way between the ship's window and one's own eyes
  function moveView(dt) {
    const g = S.glide ?? S.lift; if (!g) return;
    if (S.lift) dt = descent.ready || g.t < g.T * 0.9 ? dt : 0;            // (the ground as it is drawn from the air has to be there first)
    g.t += dt; const k = smooth(0, 1, g.t / g.T);
    const end = S.lift ? cabin(seat, new THREE.Euler().setFromQuaternion(g.quat, 'YXZ').y) : { pos: tmpV.copy(camera.position), quat: seat.quat.copy(camera.quaternion), fov: 70 };
    camera.position.lerpVectors(g.pos, end.pos, k); camera.position.y += Math.sin(k * Math.PI) * 1.2;
    camera.quaternion.slerpQuaternions(g.quat, end.quat, k); camera.fov = g.fov + (end.fov - g.fov) * k; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    ship.visible = Math.hypot(camera.position.x - ship.position.x, camera.position.z - ship.position.z) > 2.6;
    if (g.t < g.T) return;
    if (S.lift) { S.events.push({ type: 'takeoff', soft: true }); S.active = false; } else { ship.visible = true; camera.fov = 70; camera.updateProjectionMatrix(); }
    S.glide = null;
  }

  function collide(ox, oz) {
    const p = S.pos;
    // ship
    const dx = p.x - ship.position.x, dz = p.z - ship.position.z, d = Math.hypot(dx, dz);
    if (d < SHIP_R && p.y < ship.position.y + 11) { p.x = ship.position.x + dx / (d || 1) * SHIP_R; p.z = ship.position.z + dz / (d || 1) * SHIP_R; }
    car.block(p);
    const w = S.world;
    w.town?.collide(p);
    w.creatures?.collide(p);
    if (w.rocks) {
      for (const r of w.rocks.list) {
        if (!r.alive || r.s < 0.5) continue;
        const rx = p.x - r.x, rz = p.z - r.z, rr = r.s * 0.8 + 0.3, dd = Math.hypot(rx, rz);
        if (dd < rr && p.y < r.y + r.s * 0.7) { p.x = r.x + rx / (dd || 1) * rr; p.z = r.z + rz / (dd || 1) * rr; }
      }
    }
    if (w.towers) {
      for (const b of w.towers.list) {
        if (!b.alive || b.anim >= 0) continue;
        const hx = b.w / 2 + 0.3, hz = b.d / 2 + 0.3, lx = p.x - b.x, lz = p.z - b.z;
        if (Math.abs(lx) < hx && Math.abs(lz) < hz && p.y < b.y + b.h) {
          if (hx - Math.abs(lx) < hz - Math.abs(lz)) p.x = b.x + Math.sign(lx) * hx; else p.z = b.z + Math.sign(lz) * hz;
        }
      }
    }
    if (S.spec.kind === 'gas') {
      const r = Math.hypot(p.x, p.z), a = Math.atan2(p.z, p.x);
      const inGate = Math.abs(Math.atan2(Math.sin(a - GATE.a), Math.cos(a - GATE.a))) < GATE.half - 0.01;
      const lim = PLATFORM_R - 0.55;
      if (r > lim && p.y > -0.5 && p.y < 1.1 && !inGate && Math.hypot(ox, oz) <= lim + 0.01) { p.x *= lim / r; p.z *= lim / r; }
    } else {
      // keep explorers within a sensible distance of the ship (the terrain patch is finite)
      const lim = car.here ? carRange(S.world.terrain.Rmax) : Math.min(2500, S.world.terrain.Rmax * 0.25), r = Math.hypot(p.x, p.z);
      if (r > lim) {
        p.x *= lim / r; p.z *= lim / r;
        sayOnce('edge', `Your suit's tether to the ship maxes out at ${Math.round(lim)} m. Mission control prefers you within shouting distance.`, 5, 10);
      }
    }
  }

  function updatePanel(force) {
    if (!S.active) return;
    const s = S.spec, T = S.tally;
    const keys = car.driving ? ['WASD drive', 'Shift booster', 'Space handbrake', 'C view', 'L lights', 'R upright', 'M sound', 'F/click zap'] : ['WASD walk', 'Shift run', 'Space jump', 'F/click zap'];
    if (S.hint) keys.unshift(`<b>${S.hint}</b>`);
    if (!car.driving) {
      if (S.inventory.length) keys.push('G drop');
      keys.push('P dump', 'H drink');
      if (car.here && car.dist(S.pos) > 7) keys.push('V call the rover');
    }
    const ms = (s.missions || []).map((m) => `${S.done.has(m.id) ? '&#10003;' : '&#9744;'} ${m.text}`).join('<br>');
    const html = `<b>${s.name}</b>${s.host ? ` · ${s.host}` : ''}<br>`
      + `g ${TX.num(s.g)} m/s² (${TX.num(s.g / 9.81)}×) · ${TX.C(s.tempK)} °C · ${TX.fmtP(s.pressureBar)}<br>`
      + `Carrying: ${S.inventory.length ? S.inventory.join(', ') : 'nothing'}<br>`
      + (ms ? `${ms}<br>` : '')
      + (document.body.classList.contains('touch') ? '' : `<small>${keys.join(' · ')}</small><br>`)
      + `<small>Colonial report: ${T.creatures} creatures, ${T.sages} sages, ${T.buildings} buildings, ${T.rocks + T.trees} rocks/trees, `
      + `${T.celestial} moons/planets, ${T.stars} stars</small>`;
    if (force || html !== S.panel) { S.panel = html; hud?.setPanel?.(html); }
  }

  // ---- rendering -----------------------------------------------------------------------------------------------------
  const cc = new THREE.Color();
  // Everything the surface changes on the shared renderer is put back afterwards (the galaxy/solar views use it too).
  // alone: only the world, without what one holds in one's hands (seen from the ship)
  function render(alone = false) {
    if (!S.active && !alone) return;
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
      post ??= createPost(renderer, atmoU, cloudU, clouds?.field);
      post.scale = DETAIL_STEPS[S.detail].scale;
      post.render(scene, camera, alone ? S.base : S.spec.kind === 'gas' ? 0 : S.hf.h0, sky.sunDir, S.t);
    } else if (alone && descent.fade < 1) descent.blend(() => { renderer.clear(); renderer.render(scene, camera); });
    else {
      renderer.clear();
      renderer.render(scene, camera);
    }
    renderer.shadowMap.enabled = false;
    if (!alone) {
    renderer.clearDepth();
    fader.visible = fader.material.uniforms.uA.value > 0.002;   // a transparent full-screen quad still costs a pass
    renderer.render(overlay, ocam);
    }
    renderer.setClearColor(cc, ca);
    renderer.autoClear = auto;
    renderer.toneMapping = tm; renderer.toneMappingExposure = te;
    renderer.shadowMap.enabled = sh; renderer.shadowMap.type = sht;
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
  function control({ forward = 0, right = 0, turn = 0, jump: jmp = false, seconds = 1 } = {}) {
    if (!S.active) return false;
    if (car.driving) return car.drive({ throttle: forward, steer: right || turn / 45, seconds });
    const cl = (v) => Math.max(-1, Math.min(1, +v || 0));
    S.ctrl = { forward: cl(forward), right: cl(right), turn: +turn || 0, t: Math.max(0, +seconds || 0) };
    if (jmp) jump();
    return true;
  }

  // What is around: the ship, things to pick up, beings – with distance (m) and bearing (degrees, + = to the right)
  function things() {
    const out = [{ what: 'ship', id: 'ship', p: ship.position }];
    if (car.here && !car.driving) out.push({ what: 'rover', id: 'rover', p: car.position(new THREE.Vector3()) });
    for (const it of S.items) if (it.alive && it.resting) out.push({ what: 'item', id: it.id, p: it.mesh.position });
    S.world.creatures.list.forEach((c, k) => { if (c.alive) out.push({ what: c.kind === 'wise' ? 'sage' : 'alien', id: `${c.kind}-${k}`, name: c.name ?? c.sp.name, p: c.obj ? c.obj.position : c.mesh.position }); });
    return out;
  }
  function nearby(max = 200) {
    if (!S.active) return [];
    return things().map((t) => {
      const dx = t.p.x - S.pos.x, dz = t.p.z - S.pos.z, dist = Math.hypot(dx, dz);
      let b = (Math.atan2(-dx, -dz) - S.yaw) * 180 / Math.PI; b = -(((b + 540) % 360) - 180);
      return { what: t.what, id: t.id, ...(t.name ? { name: t.name } : {}), distM: Math.round(dist * 10) / 10, bearingDeg: Math.round(b) };
    }).filter((t) => t.distM <= max).sort((a, b) => a.distM - b.distM);
  }
  // walk straight to a thing (an id or kind from nearby(): 'ship', 'crate', 'sage', 'alien-3' …), stopping next to it
  function walkTo(target) {
    if (!S.active) return false;
    const all = things().map((t) => ({ ...t, d: Math.hypot(t.p.x - S.pos.x, t.p.z - S.pos.z) })).sort((a, b) => a.d - b.d);
    const t = all.find((x) => x.id === target) ?? all.find((x) => x.what === target);
    if (!t) return false;
    if (car.driving) return { id: t.id, ...car.driveTo(t.p.x, t.p.z, t.what === 'ship' ? 5.5 : 5) };
    const stop = t.what === 'ship' ? 4.5 : t.what === 'rover' ? 2.6 : 1.6;
    S.goal = { x: t.p.x, z: t.p.z, stop, t: t.d / Math.max(0.5, walkSpeed()) * 2 + 2 };
    return { id: t.id, distM: Math.round(t.d * 10) / 10, seconds: Math.round(t.d / Math.max(0.5, walkSpeed()) * 10) / 10 };
  }

  // on board: hold the pedals and the wheel for a while, or go to a point (metres east and south of the ship)
  function drive(o = {}) {
    if (!S.active || !car.driving) return false;
    if (o.x !== undefined || o.z !== undefined) return car.driveTo(+o.x || 0, +o.z || 0, 6);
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
      case 'view': return car.driving && !!car.nextView();
      case 'lights': if (!car.driving) return false; car.toggleLights(S.day); return true;
      case 'upright': return car.driving && car.reset();
      case 'jump': return jump();
      case 'drop': return dropItem();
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

  const descent = createDescent({ SUN_I, renderer, scene, camera, low: LOW, atmoU, cloudU, clouds, sky, env, S, ship, setAir, buildSite, disposeWorld, liveWorld, show, bodyLight,
    getPost: () => (POST ? (post ??= createPost(renderer, atmoU, cloudU, clouds?.field)) : null), cabin, arrive, render: () => render(true) });

  const api = {
    enter, leave, descent, update, render, resize, camera, skyBodyGone, control, act, nearby, walkTo, drive, stick, look,
    // what can be done right here: use = what E would do, in a word or two (null: nothing)
    get can() {
      const h = S.hint ?? '', use = car.driving ? 'Get out' : /drive/.test(h) ? 'Drive' : /pick up/.test(h) ? 'Pick up' : /talk/.test(h) ? 'Talk' : /notes/.test(h) ? 'Look' : null;
      return { use, takeoff: nearShip(), callrover: !!car.here && !car.driving && car.dist(S.pos) > 7, drop: !car.driving && S.inventory.length > 0 };
    },
    get rover() { return car.info(); },
    get active() { return S.active; },
    get inventory() { return S.inventory; },
    set inventory(v) { S.inventory = Array.isArray(v) ? v : []; updatePanel(true); },
    get tally() { return S.tally; },
    set tally(v) { Object.assign(S.tally, v); },
    low: LOW,
    // dev/test hooks
    _debug: {
      state: S, fire, jump, interact, dropItem, dump, drink,
      setDetail, car,
      setView(yaw, pitch) { S.yaw = yaw; S.pitch = pitch; },
      info: () => ({ pos: S.pos.toArray(), vel: S.vel.toArray(), grounded: S.grounded, enterMs: S.enterMs, day: S.day,
        alive: S.world?.creatures.list.filter((c) => c.alive).length, tally: { ...S.tally }, inventory: [...S.inventory] }),
    },
  };
  return api;
}
