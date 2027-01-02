// The Solar system as a layer of the one big scene: real gravity between the Sun, the planets and their moons,
// starting from today's positions, with orbits, trails, meteor streams and the satellite swarm.
//
// It is drawn in a second pass with its own camera, in its own units (U per astronomical unit), so that zooming
// onto a moon of Neptune is as precise as looking at the whole system. Near the Sun this layer owns the camera and
// the page's camera follows it; further out the page owns the camera and this layer follows (see the page).
//
// Conventions
//  physics: AU, ecliptic, z = north.   layer: U units per AU, y = north of the ecliptic:  (x, y, z) -> (x, z, -y)
//  The layer's origin is re-centred every frame on the focus point (kept in doubles).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BODIES, AU_KM, G0 } from '../bodies.js';
import { Diagnostics } from './diagnostics.js';
import { elementsToState, orbitOf, Sim } from '../physics.js';
import { createBaker, NOISE_GLSL, TEX } from '../textures.js';
import { createEffects } from './effects.js';
import { createMeteorLayer } from './meteors.js';
import { BESIDE, createBelts, rockAt, rockIndex, rowPlace, solarRows } from './belts.js';
import { createPilot } from './pilot.js';
import { createDots } from './dots.js';
import { trueDistance } from '../galaxy/gravity.js';
import { kindOf, siteOnEarth } from './landing.js';
import { facing, towards, turnAt } from './spin.js';
import { planetOf } from './globemap.js';
import { loadGlobe, loadMars, spaceImage } from '../earth/data.js';
import { marsIn } from './terraform.js';
import { HIGH, LEAN, handOver } from '../common/gfx.js';
import { airFrom, airShell, airUniforms, patchAir } from './air.js';
import { CLOUD_SCALE, cloudUniforms, earthUniforms, patchClouds, patchEarth } from './earthlook.js';
import { createGiants, GIANTS, giantUniforms, isGiant, MOONS, patchGiant } from './giants.js';
import { ringMesh, saturnTable, uranusTable } from './rings.js';
import { createWorlds, hasMap, patchWorld, WORLDS, worldUniforms } from './worlds.js';
import { ODDITIES, oddityIndex, placeOddities } from './oddities.js';
import { createRevenge } from './revenge.js';
import { earthAxes, shadowOf, skyOf } from './eclipse.js';
import { createShade } from './eclipse-shade.js';
import { blackBodyRGB } from '../galaxy/cosmology.js';
import { earthAt, planetsAt, sunAt, TODAY_GYR } from './evolution.js';
import { capture, put } from './parallel.js';
import { createGhost } from './ghost.js';
import { TRACKED, placeOn } from './realities.js';
import { createHistoryView } from './history-view.js';
import { createBilliards } from './billiards.js';
import { createCatShow } from './cat-show.js';
import { createCorona, lightSun, sunMaterial } from './sun-look.js';
import { createPhobosShow, sizeFor as phobosSize } from './phobos.js';

export const U = 1e5;
export const J2000_MS = Date.UTC(2000, 0, 1, 12);
const N = BODIES.length, NO = ODDITIES.length;
const LOG_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n';
const LOG_F = '#include <logdepthbuf_pars_fragment>\n';

// shared: the page's settings this layer reads and writes (paused, labels)
// hud: { dateEl, speedEl, eventEl, infoEl, fps() } – written while this layer owns the camera
// owns: whether it starts with the camera
export function createSolarSystem({ renderer, gui, only = (rule, c) => c, labelRoot, query, LOW, shared, hud, owns = true }) {
  const sim = new Sim(BODIES);
  const epochNow = () => (Date.now() - J2000_MS) / 86400000;
  sim.reset(epochNow(), { datedMoons: true });
  placeOddities(sim);
  let diagnostics = query.has('diagnostics') ? new Diagnostics(sim) : null;
  const EARTH = sim.index.get('Earth'), MOON = sim.index.get('Moon');
  const dateMs = () => J2000_MS + sim.t * 86400000;

  const params = {
    diagnostics: !!diagnostics,
    sunGravity: 1,
    G: 1,
    focusMassExp: 0,
    speedExp: Number(query.get('speed') ?? 0.7),   // 10^x days per second
    reverse: false,
    magnification: Number(query.get('mag') ?? 100),
    orbits: true,
    trails: true,
    belts: true,
    focus: 'Sun',
    swarm: query.has('swarm'),
    over9000: () => { sim.massMult[0] = 9001; applySunMass(); },
    secondSun: () => secondSun(),
    resetSim: () => resetSim(),
    resetParams: () => resetParams(),
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1e-3, 1e10);
  camera.position.set(0, 2.6 * U, 5.6 * U);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.zoomSpeed = 1.6;
  controls.maxDistance = 1e5 * U;    // the page takes over long before this
  controls.enabled = owns;

  const sunLight = new THREE.PointLight(0xffffff, 3.3, 0, 0);
  const starlight = new THREE.AmbientLight(0xffffff, 0.035), SUNLIGHT = sunLight.intensity;
  scene.add(sunLight, starlight);

  // --- body visuals ----------------------------------------------------------------------------
  const sphereGeo = LOW ? new THREE.SphereGeometry(1, 64, 32) : new THREE.SphereGeometry(1, 128, 64);
  const toThree = (v) => new THREE.Vector3(v[0], v[2], -v[1]);
  const Y = new THREE.Vector3(0, 1, 0);
  const timeUniform = { value: 0 };

  function glowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d'), g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.12, 'rgba(255,205,120,0.75)');
    g.addColorStop(0.3, 'rgba(255,150,60,0.22)'); g.addColorStop(0.6, 'rgba(255,110,40,0.05)'); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  const TEX_SCALE = Number(query.get('tex') ?? (LOW ? 0.25 : 1)); // ?tex=0.5 → 1k planets, ?tex=2 → 4k planets
  const bakeQueue = [];
  const bake = createBaker(renderer), shade = createShade(), cloudTurn = { value: 0 };
  // the Earth is painted from real maps; without them (offline, an old browser) with made-up continents
  let earthReady = false;
  const earthMaps = loadGlobe({ sharp: HIGH }).then((g) => bake.setGlobe(g)).catch((e) => console.warn('Real Earth not available, continents are made up:', e)).finally(() => { earthReady = true; });
  // Mars' maps are 3 MB, a third of the first visit, for a dot in the distance: they come after the start (universe.js),
  // or at once when somebody turns to Mars. Until then it is a plain ball, never made-up ground.
  let marsReady = false, marsLoad = null;
  const getMars = () => (marsLoad ??= loadMars().then((g) => bake.setMars(g)).catch((e) => console.warn('Measured Mars not available, it is made up:', e)).finally(() => { marsReady = true; }));
  const rich = HIGH;     // the upper of the two levels of graphics
  // the other worlds somebody has mapped: a small picture each at first, the large maps when one comes near (see nearWorlds)
  const worlds = createWorlds({ renderer, LOW, rich, ...(query.has('maps') && { size: Number(query.get('maps')) }) }); let smallReady = false;
  worlds.preview.catch((e) => console.warn('Maps of the moons not available, they are made up:', e)).finally(() => { smallReady = true; });
  // the giants as Hubble saw them: the same, a small picture first (giants.js)
  const giants = createGiants({ renderer, LOW }); let giantsReady = false;
  giants.preview.catch((e) => console.warn('Maps of the giants not available, they are made up:', e)).finally(() => { giantsReady = true; });
  const toPaint = () => bakeQueue.length - (!marsReady && bakeQueue.some((b) => b.i === MARS));      // what is only waiting for them does not count
  const ORBIT_SEG = 256, MARS = sim.index.get('Mars');
  const tmpSpin = new THREE.Vector3(), qSpin = new THREE.Quaternion();
  // a moon goes round many times on the same path: its trails lie over each other without adding up
  const TRACE = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const bodies = BODIES.map((def, i) => {
    const group = new THREE.Group(), tilt = new THREE.Group();
    group.add(tilt); scene.add(group);
    tilt.quaternion.setFromUnitVectors(Y, toThree(sim.pole[i]).normalize());
    const b = { def, i, group, tilt, spin: 0, color: new THREE.Color(def.color), radiusAU: def.radiusKm / AU_KM };
    if (def.tex === 'sun') {
      b.mesh = new THREE.Mesh(sphereGeo, sunMaterial({ LOG_V, LOG_F, LOW, time: timeUniform }));
      if (!LOW) { b.corona = createCorona({ LOG_V, LOG_F, time: timeUniform }); scene.add(b.corona); }
      b.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      scene.add(b.glow);
    } else {
      // flat-coloured placeholder; the real texture is painted a few frames later (see paintNext)
      b.mesh = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: b.color, roughness: 1 }));
      if (!def.rock) bakeQueue.push(b);
      if (def.shape) b.mesh.scale.set(...def.shape);
      if (def.oblate) tilt.scale.set(1, def.oblate, 1);
      if (def.atmo) {
        b.air = airUniforms(def.atmo); b.atmo = airShell(sphereGeo, b.air, { LOW, LOG_V, LOG_F }); tilt.add(b.atmo);
      }
      if (def.ring) { b.ring = ringMesh(def.ring.style === 0 ? saturnTable(def.radiusKm) : uranusTable(def.ring), { LOG_V, LOG_F }); tilt.add(b.ring); }
    }
    tilt.add(b.mesh);

    // osculating orbit line
    if (i > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ORBIT_SEG + 1) * 3), 3));
      b.orbit = new THREE.Line(g, new THREE.LineBasicMaterial({ color: b.color, transparent: true, opacity: sim.isMoon[i] ? 0.3 : 0.4, depthWrite: false }));
      b.orbit.baseOpacity = b.orbit.material.opacity;
      b.orbit.frustumCulled = false;
      scene.add(b.orbit);
    }
    // trail
    const max = sim.isMoon[i] ? 90 : 260;
    const tg = new THREE.BufferGeometry(), cols = new Float32Array((max + 1) * 3);
    for (let k = 0; k <= max; k++) { const f = Math.pow(1 - k / max, 1.6) * 0.9; cols.set([b.color.r * f, b.color.g * f, b.color.b * f], k * 3); }
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((max + 1) * 3), 3));
    tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    b.trail = { max, buf: new Float64Array(max * 3), head: 0, count: 0, lastT: sim.t,
      line: new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, ...TRACE })) };
    b.trail.line.frustumCulled = false;
    scene.add(b.trail.line);
    return b;
  });

  // --- the ship, flown among the bodies at their true size (see pilot.js) ---------------------------
  // The car and the teapot count on from the last body: index N is ODDITIES[0].
  let sunGone = false; // see oops
  const oddOn = ODDITIES.map(() => true);  // false: shot
  const oddHere = (o) => oddOn[o] && sim.t >= ODDITIES[o].since;
  const alive = (i) => (i < N ? !!sim.alive[i] : oddHere(i - N));
  const pilot = createPilot({ sim, bodies, camera, dom: renderer.domElement, landable: (i) => i !== 0 && !BODIES[i].guest && !billiards.molten(i) && !(i === PHOBOS && tearing()), solid: (i) => i !== 0 || !sunGone,
    extras: { n: NO, on: oddHere, radius: (o) => ODDITIES[o].radiusKm / AU_KM,
      position(o, out) { const p = sim.tracers.pos; out[0] = p[3 * o]; out[1] = p[3 * o + 2]; out[2] = -p[3 * o + 1]; return out; } } });
  const dots = createDots(scene, [...bodies, ...ODDITIES].map((b) => new THREE.Color(b.color)));
  let magBeforePilot = null;
  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const beam = new THREE.Line(beamGeo, new THREE.LineBasicMaterial({ color: 0xff3b2f, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.frustumCulled = false; beam.visible = false; beam.renderOrder = 7; scene.add(beam);
  let beamAge = 9, beamFrom = null, beamTo = null; // AU, layer axes
  function setPilot(on) {
    if (on && magBeforePilot === null) {
      clearTrails(); // at the time-lapse before, a moon's trail was a zigzag right across its planet
      magBeforePilot = params.magnification; params.magnification = 1;
    }
    if (!on && magBeforePilot !== null) { params.magnification = magBeforePilot; magBeforePilot = null; }
    controls.enabled = !on && owning;
    refreshGui();
  }

  // The Earth under an older Sun (see evolution.js): seas gone, plants gone, at last molten. How much of each comes from
  // the sunlight it gets; what the bare sea floor and the lava look like is made up.
  const earthAge = { uDry: { value: 0 }, uMelt: { value: 0 } };
  function agedGround(s) {
    Object.assign(s.uniforms, earthAge);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlobe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlobe = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uDry, uMelt; varying vec3 vGlobe;\n${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (uDry > 0.0) {
          float sea = 1.0 - smoothstep(0.35, 0.75, texture2D(map, vMapUv).a), l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), k = fbm(vGlobe * 6.0, 4);
          vec3 land = mix(vec3(0.30, 0.19, 0.11), vec3(0.62, 0.46, 0.30), clamp(l * 2.2 + 0.25 * k, 0.0, 1.0));
          vec3 salt = mix(vec3(0.33, 0.27, 0.22), vec3(0.72, 0.68, 0.60), smoothstep(-0.1, 0.5, k));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(land, salt, sea), smoothstep(0.35 * k + 0.1, 0.35 * k + 0.75, uDry));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.03), uMelt * 0.9);
        }`)
      .replace('float roughnessFactor = roughness * texture2D( map, vMapUv ).a;', 'float roughnessFactor = mix(roughness * texture2D( map, vMapUv ).a, 1.0, uDry);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uMelt > 0.0) {
          float crack = 1.0 - abs(fbm(vGlobe * 5.0 + 3.0, 5)) * 5.0, pool = smoothstep(0.15, 0.45, fbm(vGlobe * 2.3 - 5.0, 4) + 0.5 * uMelt - 0.25);
          totalEmissiveRadiance += vec3(1.0, 0.24, 0.03) * uMelt * (0.9 * smoothstep(0.2, 1.0, crack) + 0.75 * pool);
        }`);
  }

  // the slopes and the lights of the Earth come when they come: it is there without them
  function spaceMaps(u) {
    const take = (t, on) => (map) => { u[t].value = map; u[on].value = 1; };
    spacePicture(HIGH ? 'slopes-8k.avif' : 'slopes.avif', LOW || LEAN ? 2048 : 0).then(take('tSlope', 'uHasSlope')).catch((e) => console.warn('No slopes for the Earth:', e));
    spacePicture('lights.avif', LOW || LEAN ? 2048 : 0).then(take('tLights', 'uHasLights')).catch((e) => console.warn('No lights for the Earth:', e));
  }
  const spacePicture = async (file, fit) => {
    const t = handOver(new THREE.Texture(await spaceImage(file, fit))); return Object.assign(t, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, flipY: false, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), needsUpdate: true });
  };

  // Paint one body's textures per frame so the page never freezes (matters a lot on CPU rendering).
  const bakeTotal = bakeQueue.length;
  function paintNext() {
    const next = bakeQueue.findIndex((b) => (earthReady || b.i !== EARTH) && (marsReady || b.i !== MARS) && (smallReady || !hasMap(b.def)) && (giantsReady || !isGiant(b.def)));
    if (next < 0) return;
    const [b] = bakeQueue.splice(next, 1), def = b.def;
    if (hasMap(def) && worlds.small(def.name)) { mapWorld(b); return; }
    if (isGiant(def) && giants.small(def.name)) { mapGiant(b); return; }
    const tex = bake(def.tex in TEX ? def : { ...def, tex: 'grayrock' }, (sim.isMoon[b.i] || def.dwarf ? 1024 : b.i === EARTH ? (HIGH ? 8192 : LEAN ? 2048 : 4096) : b.i === MARS ? (LEAN ? 2048 : 4096) : LEAN ? 1024 : 2048) * TEX_SCALE, b.i === EARTH ? { flat: true, clouds: (LEAN ? 2048 : 4096) * TEX_SCALE } : {});
    const mat = new THREE.MeshStandardMaterial({ map: tex.map, metalness: 0, roughness: 1 });
    if (tex.normalMap) mat.normalMap = tex.normalMap;
    // roughness lives in the albedo texture's alpha channel (shiny oceans, matte land)
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>',
        'float roughnessFactor = roughness * texture2D( map, vMapUv ).a;');
      if (b.i === EARTH) agedGround(s);
    };
    if (b.i === EARTH) mat.customProgramCacheKey = () => 'earth'; // or three.js would take the shader of the planet painted before it
    if (b.i === EARTH) { b.look = earthUniforms(); mat.normalMap = null; patchEarth(mat, b.look); shade.patch(mat); spaceMaps(b.look); }
    if (b.i === MARS && !LOW && bake.hasMars()) mapMars(b, mat, tex);
    if (b.air) patchAir(mat, b.air, LOW);
    b.mesh.material.dispose();
    if (def.rock) { b.rt?.dispose(); b.nrt?.dispose(); mat.color.setRGB(...def.tint).multiplyScalar(1.5); }
    b.mesh.material = mat; b.rt = tex.rt; b.nrt = tex.nrt;
    if (tex.clouds) {
      const cm = new THREE.MeshStandardMaterial({ map: tex.clouds, transparent: true, depthWrite: false, roughness: 1 });
      b.clouds = new THREE.Mesh(sphereGeo, cm); b.look.tCloud.value = tex.clouds; b.cloudLook = cloudUniforms(b.look); patchClouds(cm, b.cloudLook, LOW);
      shade.patch(cm, cloudTurn); patchAir(cm, b.air, LOW);
      b.clouds.scale.setScalar(CLOUD_SCALE); b.clouds.renderOrder = 1;
      b.tilt.add(b.clouds);
    }
  }

  // --- worlds as they were mapped (worlds.js) --------------------------------------------------------------
  const fineGeo = LOW ? sphereGeo : new THREE.SphereGeometry(1, 384, 192);        // so that the edge of a globe that fills the picture stays round
  const airy = (b, mat) => (b.air ? patchAir(mat, b.air, LOW) : mat);
  function mapWorld(b) {
    const w = WORLDS[b.def.name], u = worldUniforms(), mat = airy(b, patchWorld(new THREE.MeshStandardMaterial({ map: worlds.small(b.def.name), metalness: 0, roughness: 1 }), u, LOW));
    u.uRough.value = w.rough ?? 0; u.uTexel.value = 2 * Math.PI / 512; u.uSteps.value = rich ? 18 : 10; u.uMoonlike.value = w.dusty ?? 1; u.uPits.value = w.pits ?? 0.5;
    b.mesh.material.dispose(); b.mesh.material = mat; b.world = { u, mat, full: null, version: 0 };
  }
  function mapGiant(b) {
    const u = giantUniforms(GIANTS[b.def.name], b.def.oblate), mat = airy(b, patchGiant(new THREE.MeshStandardMaterial({ map: giants.small(b.def.name), color: new THREE.Color().setScalar(GIANTS[b.def.name].dim ?? 1), metalness: 0, roughness: 1 }), u, LOW));
    if (b.def.ring?.style === 0) { u.tRing = b.ring.material.uniforms.tRing; u.uRing.value = b.ring.material.uniforms.uRing.value; }        // (Uranus' rings are too narrow for a shadow one could see)
    b.mesh.material.dispose(); b.mesh.material = mat; b.giant = { u, mat, full: null, moons: BODIES.map((d, i) => i).filter((i) => BODIES[i].parent === b.def.name).slice(0, MOONS) };
  }
  const moonAt = new THREE.Vector3();
  // the large map when somebody comes near; where the Sun stands, and the moons that may stand before it
  function nearGiant(b, close) {
    const g = b.giant, e = close ? giants.near(b.def.name) : giants.peek(b.def.name), R = radiusOf(b.i);
    if (e?.map && g.full !== e) { g.full = e; g.mat.map = e.map; g.u.uTexel.value = 2 * Math.PI / e.map.image.width; bake.setWorld(b.def.name, { map: e.map }); }
    b.mesh.getWorldQuaternion(invTurn).invert(); moonAt.copy(sunPos).sub(b.group.position); g.u.uSunWide.value = radiusOf(0) / moonAt.length(); g.u.uSunL.value.copy(moonAt).normalize().applyQuaternion(invTurn);
    g.moons.forEach((i, k) => { const m = bodies[i]; moonAt.copy(m.group.position).sub(b.group.position).divideScalar(R).applyQuaternion(invTurn); g.u.uMoons.value[k].set(moonAt.x, moonAt.y, moonAt.z, sim.alive[i] ? radiusOf(i) / R : 0); });
  }
  // Mars keeps the picture the baker paints for it (it may turn green); its slopes and shadows are the measured ones
  function mapMars(b, mat, tex) {
    const u = worldUniforms(); mat.normalMap = null; mat.onBeforeCompile = () => {}; patchWorld(mat, u, false);
    u.uPits.value = WORLDS.Mars.pits; u.uGain.value = WORLDS.Mars.gain; u.uMoonlike.value = 0.6; u.uSteps.value = rich ? 18 : 10; u.uTexel.value = 2 * Math.PI / tex.map.image.width; u.tKm.value = bake.marsKm(); u.uHasKm.value = 1; u.uKmIs.value = 1 / b.def.radiusKm;
    b.world = { u, mat, full: null, version: 0, own: true };
  }
  function dress(b, e) {
    if (b.world.own) { b.world.u.tSlope.value = e?.slope ?? null; b.world.u.uHasSlope.value = e?.slope ? 1 : 0; b.world.full = e; b.world.version = e?.version ?? 0; worlds.settled(e); return; }
    const { u, mat } = b.world, map = e?.map ?? worlds.small(b.def.name);
    mat.map = map; u.uTexel.value = 2 * Math.PI / map.image.width; u.tSlope.value = e?.slope ?? null; u.uHasSlope.value = e?.slope ? 1 : 0; u.tKm.value = e?.km ?? null; u.uHasKm.value = e?.km ? 1 : 0;
    b.world.full = e; b.world.version = e?.version ?? 0; bake.setWorld(b.def.name, e && { map: e.map, km: e.km }); worlds.settled(e);
  }
  const mapsOf = (i) => { const def = BODIES[i]; if (!def || !(def.name in WORLDS)) return null; return worlds.near(def.name, def.radiusKm * 1000); };
  const waiting = (i) => { const g = bodies[i]?.giant; if (g) { const e = giants.peek(BODIES[i].name); return !!e && !e.failed && !g.full; } const e = hasMap(BODIES[i]) ? worlds.peek(BODIES[i].name) : null; return !!e && !e.failed && (!e.ready || bodies[i].world?.full !== e); };
  // resolves once the large maps of a body are there and the ground can be made of them
  async function mapped(i) {
    const e = mapsOf(i), b = bodies[i]; if (!e) return; await e.done; if (!e.ready || e.gone) return;
    if (b.world) { if (b.world.full !== e) dress(b, e); } else if (hasMap(b.def)) bake.setWorld(b.def.name, { map: e.map, km: e.km });
  }
  const invTurn = new THREE.Quaternion();
  function nearWorlds() {
    const pxPerRad = innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360), on = pilot.state.on;
    for (const b of bodies) {
      if (b.i && !b.sun) {
        const px = b.group.visible ? radiusOf(b.i) / Math.max(camera.position.distanceTo(b.group.position), 1e-9) * pxPerRad : 0; b.px = px;
        const geo = px > 200 ? fineGeo : sphereGeo; if (b.mesh.geometry !== geo) { b.mesh.geometry = geo; if (b.clouds) b.clouds.geometry = geo; if (b.atmo) b.atmo.geometry = geo; }
      }
      const close = b.px > 70 || (on && (pilot.state.nearest === b.i && pilot.state.alt < 40 * b.radiusAU || pilot.state.aim === b.i));
      if (b.giant) nearGiant(b, close);
      if (!b.world) continue;
      const e = close ? mapsOf(b.i) : worlds.peek(b.def.name);
      if (e?.ready && (b.world.full !== e || b.world.version !== (e.version ?? 0))) dress(b, e);
      if (e?.ready && b.px > 260) worlds.sharpen(e);
      if (b.world.own) b.world.u.uWet.value = b.def.terra?.wet ? 1 : 0;
      b.world.u.uSunL.value.copy(sunPos).sub(b.group.position).normalize().applyQuaternion(b.mesh.getWorldQuaternion(invTurn).invert());
    }
    worlds.tidy((name) => { const b = bodies[sim.index.get(name)]; return b.px > 40 || (on && pilot.state.nearest === b.i) || hold; }, (e) => dress(bodies[sim.index.get(e.name)], null));
  }

  // --- Mars, made habitable (terraform.js, invented) ---------------------------------------------------
  // The state hangs on the body itself (def.terra), so that its picture, its ground and its air all go by the same year.
  const mars = bodies[MARS], AIR_NOW = mars.def.atmo, terra = { year: 0, run: null, version: 0, wait: 0, count: 0, stale: false };
  let marsClouds = null;
  delete mars.def.terra;
  function setMars(year) {
    terra.year = year; const t = marsIn(year);
    if (t) mars.def.terra = t; else delete mars.def.terra;
    mars.def.atmo = t ? { ...AIR_NOW, ...t.glow } : AIR_NOW; airFrom(mars.def.atmo, mars.air);
    if (t?.clouds > 0 && !marsClouds) {
      marsClouds = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ map: bake.clouds(mars.def, 2048 * TEX_SCALE), transparent: true, depthWrite: false, roughness: 1 }));
      mars.cloudLook = cloudUniforms({ tCloud: { value: marsClouds.material.map } }); patchAir(patchClouds(marsClouds.material, mars.cloudLook, LOW), mars.air, LOW);
      marsClouds.scale.setScalar(CLOUD_SCALE); marsClouds.renderOrder = 1; mars.tilt.add(marsClouds);
    }
    if (marsClouds) { marsClouds.visible = !!t; marsClouds.material.opacity = t?.clouds ?? 0; }
    mars.clouds = t?.clouds > 0 ? marsClouds : null; terra.stale = true;
  }
  function paintMars(relief) { if (!mars.rt) return; terra.stale = false; bake.again(mars.def, mars, relief); }
  // to a year of the story within so many seconds (0: at once). false: Mars is not there, or not as it was measured
  function terraform(year, seconds = 24) {
    if (!bake.hasMars() || !sim.alive[MARS]) return false;
    if (Number(year) > 0) endTear();
    const to = Math.round(Math.min(1000, Math.max(0, Number(year) || 0))); if (to === terra.year && !terra.run) return true;
    terra.run = { from: terra.year, to, t: 0, T: Math.max(0, seconds) };
    if (!terra.run.T) terraTick(0); return true;
  }
  // paint: false while nobody sees the globe
  function terraTick(dt, paint = true) {
    const r = terra.run;
    if (r) {
      r.t += dt; const k = r.T ? Math.min(1, r.t / r.T) : 1, now = Math.round(r.from + (r.to - r.from) * k);
      if (now !== terra.year) setMars(now);
      if (k >= 1) { terra.run = null; terra.version++; if (mars.rt) paintMars(true); return; }
    }
    if (!terra.stale || !paint) return;
    if ((terra.wait -= dt) <= 0) { terra.wait = LOW ? 0.6 : 0.1; paintMars(terra.count++ % 4 === 0); }
  }

  // --- labels ----------------------------------------------------------------------------------
  bodies.forEach((b) => {
    const el = document.createElement('div');
    el.className = 'label' + (sim.isMoon[b.i] ? ' moon' : '');
    el.innerHTML = `<i style="background:${b.def.color}"></i>${b.def.name}`;
    el.style.display = 'none';
    el.addEventListener('click', () => setFocus(b.i));
    labelRoot.appendChild(el);
    b.label = el; b.sx = 0; b.sy = 0; b.onScreen = false;
  });
  const odds = ODDITIES.map((def, o) => {
    const group = new THREE.Group(), label = document.createElement('div');
    group.visible = false; scene.add(group);
    label.className = 'label moon'; label.innerHTML = `<i style="background:${def.color}"></i>${def.title}`; label.style.display = 'none';
    label.addEventListener('click', () => setFocus(N + o)); labelRoot.appendChild(label);
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((ORBIT_SEG + 1) * 3), 3)),
      new THREE.LineBasicMaterial({ color: def.color, transparent: true, opacity: 0.4, depthWrite: false }));
    line.frustumCulled = false; line.visible = false; line.baseOpacity = 0.28; scene.add(line);
    return { def, group, label, orbit: line, spin: 0.6, model: null, at: new THREE.Vector3() };
  });
  let models = null; // oddity-models.js, once it is needed

  // --- collisions --------------------------------------------------------------------------------
  const effects = createEffects({ scene, U, LOG_V, LOG_F, LOW });
  let sunMultBeforeBoom = null;
  const say = (text, seconds = 7) => hud.say(text, seconds);
  // --- the Sun, deleted -------------------------------------------------------------------------------
  let sunShown = 1, sunMultBeforeOops = 1; // sunShown: 1 = shining … 0 = gone
  function oops(on = !sunGone) {
    stopAging(); endTear();
    if (on === sunGone) return sunGone;
    if (on && effects.exploded) { say('There is no Sun left to delete. Press R to put everything back.'); return false; }
    sunGone = on;
    if (on) sunMultBeforeOops = sim.massMult[0];
    sim.massMult[0] = on ? 0 : sunMultBeforeOops;
    sim.radius[0] = on ? 0 : bodies[0].radiusAU; // nothing there to fall into
    applySunMass();
    if (on) { params.speedExp = Math.max(params.speedExp, 1); params.reverse = false; shared.paused = false; refreshGui(); }
    say(on ? 'Oops. The Sun is gone. The planets leave in straight lines, politely, each at the speed it had. (On Earth nobody would know for 8 minutes and 19 seconds.)'
      : 'Found it. The Sun is back where it was. The planets are not.', 14);
    return sunGone;
  }

  // --- Pluto, with a grudge ---------------------------------------------------------------------------
  const grudge = createRevenge(sim), PLUTO = grudge.pluto;
  function revenge() {
    stopAging(); endTear();
    if (grudge.on) { say('Pluto is already on its way.'); return true; }
    if (!grudge.start()) { say(sim.alive[EARTH] ? 'Pluto is gone. So is its grudge. Press R to put everything back.' : 'There is no Earth left to be angry with. Press R to put everything back.'); return false; }
    diagnostics?.reset(sim); clearTrails(); overShoulder = false;
    params.speedExp = Math.max(params.speedExp, 1); params.reverse = false; shared.paused = false;
    if (owning && !pilot.state.on) setFocus(PLUTO);
    refreshGui();
    say('Pluto is back, with the mass of Jupiter and a grudge. It has not forgotten 24 August 2006, when a vote in Prague took it off the list of planets. It is heading for the voters at 150 km/s. (Invented. The gravity is not.)', 16);
    return true;
  }

  function handleCollisions() {
    if (billiards.fallback()) diagnostics?.reset(sim);
    if (!sim.events.length) return;
    if (aging) { sim.events.length = 0; placePlanets(true); sim.updateMasses(); return; } // the table decides who falls in, not a chance near miss
    diagnostics?.collisions(sim);
    for (const hit of sim.events) {
      const { dead, into, kmS } = hit, far = camera.position.length(), text = billiards.hit(hit);
      if (kmS !== undefined) api.onImpact?.({ body: BODIES[dead].name, into: BODIES[into].name, kmS: +kmS.toFixed(1), left: +hit.left.toFixed(3), pieces: hit.pieces });
      const a = BODIES[dead].name, b = BODIES[into].name;
      if (kmS === undefined || into === 0) effects.flash(into, Math.max(radiusOf(dead), radiusOf(into) * 0.25));
      bodies[dead].label.style.display = 'none';
      if (dead === EARTH && into === PLUTO && sim.baseMass[PLUTO] > 0.5 * sim.mass0[sim.index.get('Jupiter')]) {
        bodies[PLUTO].label.lastChild.textContent = 'Pluto (planet)';
        say('Pluto has hit the Earth, and the Earth is now part of Pluto. That clears its neighbourhood, the one thing it was missing in 2006. Pluto is a planet again. Press R to put everything back.', 20);
      } else if (dead === EARTH && into === 0) {
        effects.explode();
        sunMultBeforeBoom = sim.massMult[0];
        sim.massMult[0] = 0; sim.updateMasses();   // nothing holds the planets any more
        params.sunGravity = 0; if (focus === 0) params.focusMassExp = -2;
        refreshGui();
        say('Earth fell into the Sun – and the Sun exploded. Press R to put everything back.', 20);
      } else if (!effects.exploded && text !== '') say(text ?? (into === 0 ? `${a} fell into the Sun.` : `${a} crashed into ${b}.`), text ? 12 : 7);
      if (focus === dead) { setFocus(into); if (billiards.thrown) flyDist = Math.max(far, 6 * radiusOf(into)); }
      if (kmS !== undefined && into !== 0 && !sim.defs[dead].parent) { params.speedExp = Math.min(params.speedExp, -0.25); refreshGui(); } // time to look at it
    }
    sim.events.length = 0;
    diagnostics?.reset(sim);
    clearTrails();
  }
  // A star like the Sun passes through: it comes in from 40 AU at 30 km/s (a typical speed between neighbouring
  // stars), aimed to miss the Sun by a few AU. Real stars come this close perhaps once in the Sun's lifetime.
  const GUEST = sim.index.get('Second Sun');
  // --- one of the many small ones ----------------------------------------------------------------------
  // The dots of the belts are not in the physics. The one somebody wants to go to takes the place of the body kept for that, at
  // the spot where its dot is, and is a body like all others from then on: it falls, has ground, can be landed on or shot.
  const ROCK = sim.index.get('Small body');
  function seatRock(name) {
    const id = rockIndex(name), def = BODIES[ROCK], b = bodies[ROCK]; if (id < 0) return null;
    if (def.id === id && sim.alive[ROCK]) return def.name;
    const st = pilot.state, near = st.on && (st.ref === ROCK || st.nearest === ROCK) ? pilot.position([0, 0, 0]) : null, how = near && { throttle: st.throttle, speed: st.speed };
    if (focus === ROCK && !st.on) setFocus(0, true);
    const old = def.name, x = rockAt(id); sim.index.delete(old); Object.assign(def, x, { guest: false }); sim.index.set(def.name, ROCK);
    sim.radius[ROCK] = b.radiusAU = def.radiusKm / AU_KM; billiards.resized(ROCK); sim.massMult[ROCK] = 1; sim.parent[ROCK] = sim.parent0[ROCK] = 0; sim.isMoon[ROCK] = 0;
    const eps = def.tilt * Math.PI / 180, lon = def.poleLon * Math.PI / 180; sim.pole[ROCK] = [Math.sin(eps) * Math.cos(lon), Math.sin(eps) * Math.sin(lon), Math.cos(eps)];
    b.tilt.quaternion.setFromUnitVectors(Y, toThree(sim.pole[ROCK]).normalize()); b.mesh.scale.set(...def.shape); b.color.set(def.color); b.mesh.material.color.copy(b.color).multiplyScalar(1);
    b.mesh.material.map = null; b.mesh.material.normalMap = null; b.mesh.material.needsUpdate = true; b.trail.count = 0;
    b.label.innerHTML = `<i style="background:${def.color}"></i>${def.name} <span class="kind">invented</span>`;
    const { r, v } = elementsToState(def.el, G0, sim.t); sim.summon(ROCK, r, v); sim.period0[ROCK] = 2 * Math.PI * Math.sqrt(def.el[0] ** 3 / G0);
    if (!bakeQueue.includes(b)) bakeQueue.unshift(b);
    computeDisplay(); if (near) { const q = pilot.quat.clone(), keys = [...pilot.keys]; pilot.enter(near, q, how); for (const k of keys) pilot.keys.add(k); }
    return def.name;
  }
  // far outside, the layer keeps the ship (and the camera) as long as it is with that body: comets are 100,000 AU away
  // (BESIDE: something is always the nearest, so whoever flies on is let go)
  const withRock = () => !!sim.alive[ROCK] && (pilot.state.on ? pilot.state.aim === ROCK || (pilot.state.nearest === ROCK && pilot.state.alt < BESIDE) : focus === ROCK && odd < 0);
  // one of the satellites of the swarm: the place in ODDITIES kept for it follows it
  const SAT = ODDITIES.findIndex((o) => o.sat), satRel = new THREE.Vector3(); let satK = -1;
  function seatSat(k) {
    if (!(k >= 0) || k >= (swarm?.count ?? 0)) return null; const def = ODDITIES[SAT], o = odds[SAT];
    satK = k; def.since = -Infinity; def.title = swarm.nameOf(k); oddOn[SAT] = true; o.label.innerHTML = `<i style="background:${def.color}"></i>${def.title}`; followSat(); computeDisplay(); return def.name;
  }
  function followSat() {
    if (satK < 0) return; if (satK >= (swarm?.count ?? 0)) { satK = -1; ODDITIES[SAT].since = Infinity; if (odd === SAT) setFocus(EARTH); return; }
    const T = sim.tracers, e = 3 * EARTH, j = 3 * SAT, R = bodies[EARTH].radiusAU; swarm.satAt(satK, satRel).multiplyScalar(R);
    const p = [satRel.x, -satRel.z, satRel.y]; for (let k = 0; k < 3; k++) { T.pos[j + k] = sim.pos[e + k] + p[k]; T.vel[j + k] = sim.vel[e + k]; }
  }
  const guestLight = new THREE.PointLight(0xffd9b0, 3.3, 0, 0); guestLight.visible = false; scene.add(guestLight);
  function secondSun() {
    stopAging();
    const ang = Math.random() * 2 * Math.PI, miss = 2 + 5 * Math.random(), tilt = (Math.random() - 0.5) * 0.5;
    const from = [40 * Math.cos(ang), 40 * Math.sin(ang), 40 * Math.sin(tilt)];
    const side = [-Math.sin(ang) * miss, Math.cos(ang) * miss, 0];
    const dir = from.map((x, k) => side[k] - x), len = Math.hypot(...dir), speed = 30 / 1731.46;   // km/s -> AU/day
    sim.summon(GUEST, from, dir.map((x) => (x / len) * speed));
    diagnostics?.reset(sim);
    bodies[GUEST].trail.count = 0; bodies[GUEST].trail.head = 0; bodies[GUEST].trail.lastT = sim.t;
    params.speedExp = Math.max(params.speedExp, 2); shared.paused = false; refreshGui();
    say(`A second Sun is coming in from beyond Neptune at 30 km/s. It will pass about ${miss.toFixed(0)} AU from the Sun in ${(40 / speed / 365.25).toFixed(0)} years. Press R to put everything back.`, 16);
  }
  function applySunMass() {
    if (aging) { sim.massMult[0] = aging.mass / start.mass; sim.updateMasses(); params.sunGravity = 1; if (focus === 0) params.focusMassExp = 0; refreshGui(); say('Its mass follows from its age now. Close “Life of the Sun” to change it yourself.'); return; }
    if (sunGone && sim.massMult[0]) { sim.massMult[0] = 0; say('There is no Sun to make heavier. Put it back first.'); }
    if (effects.exploded) { sim.massMult[0] = 0; say('There is no Sun left to make heavier. Press R to put everything back.'); }
    sim.updateMasses();
    diagnostics?.reset(sim);
    params.sunGravity = Math.min(10, sim.massMult[0]);
    if (focus === 0 && odd < 0) params.focusMassExp = Math.log10(Math.max(sim.massMult[0], 0.01));
    refreshGui();
  }

  // --- the Sun's life (evolution.js) ------------------------------------------------------------------
  // The planets keep going round by real gravity, but their orbits are set: as wide as the Sun's lost mass makes them.
  // start: every body as it was when this began; the orbits at any age are made from that, so one can go back and forth.
  let aging = null, start = null, asBefore = null;
  const zone = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uInner: { value: 0.7 }, uOpacity: { value: 0 } },
    vertexShader: `${LOG_V} varying vec2 vXZ; void main(){ vXZ=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `${LOG_F} uniform float uInner, uOpacity; varying vec2 vXZ; void main(){
      #include <logdepthbuf_fragment>
      float r=length(vXZ), w=max(fwidth(r),1e-4); if(r>1.0||r<uInner) discard;
      float edge=max(smoothstep(uInner+2.5*w,uInner+w,r),smoothstep(1.0-2.5*w,1.0-w,r));
      gl_FragColor=vec4(0.18,0.75,0.42,uOpacity*(0.16+0.6*edge)); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  zone.visible = false; zone.frustumCulled = false; zone.renderOrder = -1; scene.add(zone);

  function placePlanets(all = false) {
    const mass = aging.mass / start.mass, k = 1 / mass, gone = new Set(planetsAt(aging.age).filter((p) => p.state === 'swallowed').map((p) => sim.index.get(p.name)));
    const step = sim.massMult[0] > 0 ? sim.massMult[0] / mass : 1, { pos, vel } = sim, was = Uint8Array.from(sim.alive);
    const top = (i) => (sim.isMoon0[i] ? sim.parent0[i] : i);
    if (all) { sim.parent.set(sim.parent0); sim.isMoon.set(sim.isMoon0); sim.baseMass.set(sim.mass0); sim.mergedInto.fill(-1); }
    for (let i = 1; i < N; i++) {
      if (BODIES[i].guest) continue;
      sim.alive[i] = gone.has(top(i)) ? 0 : 1;
      if (!sim.alive[i]) vel.fill(0, 3 * i, 3 * i + 3);
    }
    // a planet with its moons is moved as one: the way from the Sun grows by 1/M, the speed shrinks by M
    for (let i = 1; i < N; i++) {
      if (sim.isMoon0[i] || !sim.alive[i]) continue;
      const back = all || !was[i], P = back ? start.pos : pos, V = back ? start.vel : vel, f = back ? k : step, ds = [0, 0, 0], dv = [0, 0, 0];
      for (let c = 0; c < 3; c++) { ds[c] = pos[c] + (P[3 * i + c] - P[c]) * f - P[3 * i + c]; dv[c] = vel[c] + (V[3 * i + c] - V[c]) / f - V[3 * i + c]; }
      for (let m = 1; m < N; m++) if (top(m) === i && !BODIES[m].guest) for (let c = 0; c < 3; c++) { pos[3 * m + c] = P[3 * m + c] + ds[c]; vel[3 * m + c] = V[3 * m + c] + dv[c]; }
    }
    // (the car and the teapot move out as well)
    const T = sim.tracers; for (let o = 0; o < 3 * NO; o++) { T.pos[o] = pos[o % 3] + (T.pos[o] - pos[o % 3]) * step; T.vel[o] = vel[o % 3] + (T.vel[o] - vel[o % 3]) / step; }
  }
  // The Sun at so many billion years. Throws a RangeError outside the table.
  function setAge(age) {
    const s = sunAt(age), first = !aging;
    if (first) {
      billiards.turn(false); resetSim(); // from the planets as they really stand, with the real masses
      sim.massMult.fill(1); sim.gMult = 1; Object.assign(params, { sunGravity: 1, G: 1, focusMassExp: 0 });
      asBefore = { magnification: params.magnification, speedExp: params.speedExp, reverse: params.reverse, trails: params.trails };
      Object.assign(params, { magnification: 1, reverse: false, trails: false });
      start = { mass: sunAt(TODAY_GYR).mass, pos: sim.pos.slice(), vel: sim.vel.slice() };
    }
    const lost = first ? [] : planetsAt(aging.age).filter((p) => p.state !== 'swallowed').map((p) => p.name);
    const old = aging; aging = { ...s, earth: earthAt(age) };
    if (first || old.age !== age) {
      placePlanets(first);
      sim.massMult[0] = s.mass / start.mass; sim.radius[0] = bodies[0].radiusAU = s.radiusAU; sim.updateMasses(); clearTrails(); diagnostics?.reset(sim);
      const c = blackBodyRGB(s.tempK), c0 = blackBodyRGB(5772), u = bodies[0].mesh.material.uniforms;
      u.uTint.value.set(...c.map((x, k) => Math.min(1.15, (x / c0[k]) ** 1.6)));
      u.uGiant.value = Math.min(1, Math.max(0, Math.log10(s.radius) / 1.5));
      bodies[0].glow.material.color.setRGB(...u.uTint.value.toArray()); sunLight.color.setRGB(...c.map((x, k) => Math.min(1, x / c0[k])));
      const f = aging.earth.flux, ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      earthAge.uDry.value = ramp(1.1, 1.6, f); earthAge.uMelt.value = ramp(1200, 1900, aging.earth.noonK);
    }
    const eaten = planetsAt(age).filter((p) => p.state === 'swallowed' && lost.includes(p.name)).map((p) => p.name);
    for (const p of planetsAt(age)) bodies[sim.index.get(p.name)].label.lastChild.textContent = p.name + (p.state === 'unsure' ? ' (probably gone)' : '');
    if (!sim.alive[focus]) setFocus(0);
    refreshGui(); infoTick = 0;
    return { ...aging, eaten };
  }
  function stopAging(reset = true) {
    if (!aging) return;
    aging = null; start = null; zone.visible = false;
    sim.massMult[0] = 1; sim.radius[0] = bodies[0].radiusAU = BODIES[0].radiusKm / AU_KM;
    const u = bodies[0].mesh.material.uniforms; u.uTint.value.set(1, 1, 1); u.uGiant.value = 0;
    bodies[0].glow.material.color.set(0xffffff); sunLight.color.set(0xffffff);
    earthAge.uDry.value = earthAge.uMelt.value = 0;
    for (const b of bodies) b.label.lastChild.textContent = b.def.name;
    Object.assign(params, asBefore); params.sunGravity = 1; if (focus === 0) params.focusMassExp = 0;
    if (reset) setDate(Date.now());
    refreshGui(); api?.onYoung?.();
  }

  // --- Phobos becomes a ring (phobos.js) ---------------------------------------------------------------------------
  const PHOBOS = sim.index.get('Phobos'), axes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], tearAt = [0, 0, 0];
  let tear = null, tearDist = 0, tearAngle = 0;
  const kmU = () => U * params.magnification / AU_KM, tearing = () => !!tear?.state.on;
  // the planets wait while it goes on. Whatever else wants them puts Phobos back first; the finished ring may stay
  const tearBusy = () => tearing() && !(tear.state.act === 'ring' && tear.state.x >= 1), endTear = () => { if (tearBusy()) resetSim(); };
  function phobos(on = true) {
    if (!on) { if (!tearing()) return false; resetSim(); return true; }
    if (!sim.alive[MARS] || !sim.alive[PHOBOS] || aging) return false;
    const sunward = new THREE.Vector3(-sim.pos[3 * MARS], -sim.pos[3 * MARS + 2], sim.pos[3 * MARS + 1]);
    tear ??= createPhobosShow({ parent: scene, amount: phobosSize({ low: LOW, high: HIGH }), LOG_V, LOG_F, onEvent: tearEvent });
    billiards.turn(false);
    const rel = (A, k) => A[3 * PHOBOS + k] - A[3 * MARS + k], v3 = (A) => new THREE.Vector3(rel(A, 0), rel(A, 2), -rel(A, 1));
    axes[0].copy(v3(sim.pos)).normalize(); axes[2].copy(axes[0]).cross(v3(sim.vel)).normalize(); axes[1].copy(axes[2]).cross(axes[0]);
    tear.start(Math.atan2(sunward.dot(axes[1]), sunward.dot(axes[0]))); bodies[PHOBOS].trail.count = 0; tearDist = 0;
    look(MARS, 24000, [0.35, 0.8, 0.42]);
    return true;
  }
  // the camera flies to body i, `km` away, on the side given by shares of: away from Mars, towards the Sun, up from the orbit
  function look(i, km, [out, sunny, up]) {
    if (!owning || pilot.state.on) return;
    setFocus(i); flyDist = km * kmU() * Math.max(1, 1.1 / camera.aspect);
    const p = sim.pos, s = new THREE.Vector3(-p[3 * MARS], -p[3 * MARS + 2], p[3 * MARS + 1]).normalize(); s.addScaledVector(axes[2], -s.dot(axes[2]));
    tear.at(tearAt); flyDir = axes[0].clone().multiplyScalar(tearAt[0]).addScaledVector(axes[1], tearAt[1]).normalize().multiplyScalar(out).addScaledVector(s, sunny).addScaledVector(axes[2], up).normalize();
  }
  function tearEvent(e) {
    // (whoever has gone to look at something else meanwhile, or flies a ship, is left alone)
    if (e.what === 'heap') { if (focus === MARS || focus === PHOBOS) look(PHOBOS, 52, [0.75, 0.5, 0.42]); tearAngle = Math.atan2(tear.at(tearAt)[1], tearAt[0]); }
    if (e.what === 'ring') { const held = focus === PHOBOS; sim.destroy(PHOBOS); bodies[PHOBOS].label.style.display = 'none'; if (held) { setFocus(MARS); look(MARS, 17000, [0.15, 0.75, 0.5]); } diagnostics?.reset(sim); }
    if (e.what === 'failed') resetSim();
    api.onPhobos?.(e);
  }
  // one picture further. Returns whether the planets have to wait meanwhile
  function tearStep(dt) {
    if (!tearing()) return false;
    tear.step(dt); const S = tear.state; if (!S.on) return false;
    if (S.act !== 'ring') {
      tear.at(tearAt); const w = Math.sqrt(42828.37 / S.a ** 3) * 86400, conv = (a, b, c) => axes[0].clone().multiplyScalar(a).addScaledVector(axes[1], b).addScaledVector(axes[2], c).divideScalar(AU_KM), p = conv(...tearAt), v = conv(-tearAt[1] * w, tearAt[0] * w, 0);
      [p.x, -p.z, p.y].forEach((x, k) => { sim.pos[3 * PHOBOS + k] = sim.pos[3 * MARS + k] + x; }); [v.x, -v.z, v.y].forEach((x, k) => { sim.vel[3 * PHOBOS + k] = sim.vel[3 * MARS + k] + x; });
    }
    if (S.act === 'heap' && focus === PHOBOS && owning && !pilot.state.on) {
      // Mars stays where it is in the picture, and the camera steps back while the pieces spread
      const a = Math.atan2(tearAt[1], tearAt[0]), d = Math.atan2(Math.sin(a - tearAngle), Math.cos(a - tearAngle)); tearAngle = a;
      camera.position.applyAxisAngle(axes[2], d); flyDir?.applyAxisAngle(axes[2], d);
      const far = [[0.95, 1100], [0.75, 420], [0.4, 200], [0.1, 110], [0.01, 72]].find(([l]) => S.loose > l)?.[1] ?? 0;
      if (far > tearDist) { tearDist = far; flyDist = Math.max(camera.position.length(), far * kmU() * Math.max(1, 1.1 / camera.aspect)); flying = true; }
    }
    return S.act !== 'ring' || S.x < 1;
  }

  // --- planet billiards ---------------------------------------------------------------------------------------------
  const billiards = createBilliards({ scene, camera, dom: renderer.domElement, labelRoot, sim, bodies, U, LOG_V, LOG_F, LOW, host: {
    params, shared, refresh: () => refreshGui(), magOf: (i) => magOf(i), radiusOf: (i) => radiusOf(i), playing: () => owning && !aging && !pilot.state.on && !swarm?.active && !twin,
    focusOn(i, dist) { setFocus(i); if (dist) flyDist = dist; }, flung(i) { if (i === PLUTO) grudge.stop(); diagnostics?.reset(sim); clearTrails(); }, threw: (shot) => api.onThrow?.(shot),
  } });
  // --- the cat (cat.js) ----------------------------------------------------------------------------------------------
  const cat = createCatShow({ scene, camera, renderer, sim, bodies, U, LOG_V, LOG_F, LOW, HIGH, host: {
    params, shared, refresh: () => refreshGui(), radiusOf: (i) => radiusOf(i), pxPerRad: () => innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360),
    playing: () => owning && !aging && !pilot.state.on && !swarm?.active && !tearing() && !twin,
    focusOn(i, dist, dir) { setFocus(i); flyDist = dist; flyDir = dir; flying = recentering = true; },
    shove: (i, v) => billiards.shove(i, v), tell: (what, more) => api?.onCat?.({ what, ...more }),
    prepare() {
      getMars();      // she begins with it, and it should have its face by then
      billiards.turn(false); if (sunGone || effects.exploded || sim.gMult !== 1 || sim.massMult[0] !== 1) resetParams();
      if (params.magnification < 50 || params.magnification > 150) params.magnification = 100; shared.paused = false; params.speedExp = Math.min(params.speedExp, 0.7); params.reverse = false; refreshGui();
    } } });
  // the inner planets from above, filling the picture. raise: this share of the picture's height above its middle
  function table(raise = 0) {
    stopAging(); endTear();
    if (params.magnification < 50) { params.magnification = 100; refreshGui(); }
    setFocus(0); flyDist = (1.9 * U) / (Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect)); flyDir = new THREE.Vector3(0, 0.82, 0.57);
    if (raise) { const up = 2 * flyDist * Math.tan((camera.fov * Math.PI) / 360) * raise; pan[0] = 0; pan[1] = -0.57 * up; pan[2] = 0.82 * up; recentering = false; }
  }

  // --- display state ---------------------------------------------------------------------------
  const disp = new Float64Array(3 * N);   // layer positions (doubles, not yet re-centred)
  const origin = [0, 0, 0];
  const pan = [0, 0, 0];                  // offset of the view centre from the focused body
  let odd = -1;                           // the car or the teapot, if that is what the camera is with (focus is then 0)
  let overShoulder = false;               // Pluto's revenge: the camera has gone round behind Pluto
  let flyDir = null;                      // flying: also swing round to this side
  let focus = 0, flying = false, recentering = false, flyDist = 6 * U, owning = owns;

  const magOf = (i) => (i === 0 && aging ? 1 : i === 0 ? Math.min(params.magnification, 20) : params.magnification);
  const radiusOf = (i) => (i < N ? bodies[i].radiusAU : ODDITIES[i - N].radiusKm / AU_KM) * U * magOf(i);
  // what the camera is with: a body, or one of the oddities
  const oddDisp = new Float64Array(3 * NO);
  const target = () => (odd >= 0 ? N + odd : focus);
  const targetAt = (k) => (odd >= 0 ? oddDisp[3 * odd + k] : disp[3 * focus + k]);

  function computeDisplay() {
    const p = sim.pos, mag = params.magnification, T = sim.tracers.pos;
    for (let o = 0; o < NO; o++) { oddDisp[3 * o] = T[3 * o] * U; oddDisp[3 * o + 1] = T[3 * o + 2] * U; oddDisp[3 * o + 2] = -T[3 * o + 1] * U; }
    for (let i = 0; i < N; i++) {
      if (sim.isMoon[i]) continue;
      const q = twin?.has?.[i] ? twin.pos : p;
      disp[3 * i] = q[3 * i] * U; disp[3 * i + 1] = q[3 * i + 2] * U; disp[3 * i + 2] = -q[3 * i + 1] * U;
    }
    // a planet's whole moon system is magnified about the planet, together with the planet itself
    for (let i = 0; i < N; i++) {
      if (!sim.isMoon[i]) continue;
      const j = sim.parent[i], s = U * mag;
      disp[3 * i] = disp[3 * j] + (p[3 * i] - p[3 * j]) * s;
      disp[3 * i + 1] = disp[3 * j + 1] + (p[3 * i + 2] - p[3 * j + 2]) * s;
      disp[3 * i + 2] = disp[3 * j + 2] - (p[3 * i + 1] - p[3 * j + 1]) * s;
    }
    // the satellite is as high above the drawn globe as its dot is, however large that is drawn (its place in the physics is the true one)
    if (satK >= 0) { const g = radiusOf(EARTH); for (let k = 0; k < 3; k++) oddDisp[3 * SAT + k] = disp[3 * EARTH + k] + satRel.getComponent(k) / bodies[EARTH].radiusAU * g; }
  }

  let infoTick = 0;
  // i: a name or an index; from N on: the car and the teapot
  function setFocus(i, instant = false) {
    if (typeof i === 'string') i = sim.index.get(i) ?? (oddityIndex(i) >= 0 ? N + oddityIndex(i) : undefined);
    if (i === undefined) return;
    if (i === MARS) getMars();
    if (i >= N && !alive(i)) {
      say(ODDITIES[i - N].sat ? 'Switch on the satellite swarm first, then click one of its dots.' : oddOn[i - N] ? 'Not launched yet: on this date the Roadster is still a car.' : 'It is gone. You shot it. Press R to put everything back.');
      return;
    }
    if (twin?.has && !seen(i)) { say('The moons and the small things are left out while two realities are compared.', 5); if (i >= N || !sim.isMoon[i]) return; i = sim.parent[i]; }
    if (pilot.state.on) { if (alive(i)) { pilot.aimAt(i, i >= N ? 5 * ODDITIES[i - N].radiusKm / AU_KM : 0); if (i < N) params.focus = BODIES[i].name; refreshGui(); } return; }
    if (i < N) while (!sim.alive[i]) { i = sim.mergedInto[i]; if (i < 0) return; }   // a guest that has not been called yet
    if (i !== target()) {
      bodies[focus].label.classList.remove('focus'); if (odd >= 0) odds[odd].label.classList.remove('focus');
      focus = i < N ? i : 0; odd = i < N ? -1 : i - N;
      for (let k = 0; k < 3; k++) pan[k] = origin[k] - targetAt(k);
    }
    (odd >= 0 ? odds[odd] : bodies[i]).label.classList.add('focus');
    flyDist = i === 0 ? Math.max(aging ? 4 * U : 6 * U, 3.5 * radiusOf(0)) : radiusOf(i) * 5;
    flyDir = odd >= 0 || i === ROCK || (i === PLUTO && grudge.on) ? sunnySide(i) : null;
    if (odd >= 0) odds[odd].spin = Math.atan2(-flyDir.z, flyDir.x) - 0.75; // nose (or spout) towards the camera, a little aside
    flying = recentering = true;
    if (instant) { pan.fill(0); if (flyDir) camera.position.copy(flyDir); camera.position.setLength(flyDist); flying = recentering = false; }
    params.focus = odd >= 0 ? odds[odd].def.name : BODIES[i].name;
    params.focusMassExp = odd >= 0 ? 0 : Math.log10(Math.max(sim.massMult[focus], 0.01));
    refreshGui();
    infoTick = 0;
    if (i === N) say('Starman, in Elon Musk’s Tesla Roadster, still bolted to the rocket stage that threw it out here on 6 February 2018. The orbit is the real one (JPL). The radio is said to be playing “Space Oddity”. You cannot hear it.', 14);
    if (i === N + 1) say('You found Russell’s teapot! He said in 1952 that nobody could prove it is not here, and he was careful to add that it is too small to be seen. The orbit is invented. So, strictly speaking, is the teapot.', 14);
  }
  // 40° off the line to the Sun, a little from above: lit, but with some shadow
  function sunnySide(i) {
    const d = new THREE.Vector3(...[0, 1, 2].map((k) => disp[k] - (i < N ? disp[3 * i + k] : oddDisp[3 * (i - N) + k]))).normalize();
    return d.applyAxisAngle(Y, 0.7).addScaledVector(Y, 0.3).normalize();
  }
  controls.addEventListener('start', () => { flying = false; });

  // --- orbits & trails -------------------------------------------------------------------------
  let fadeNow = 1;
  function updateOrbit(b) {
    drawOrbit(b.orbit, sim.osculating(b.i), sim.parent[b.i], sim.isMoon[b.i]);
  }
  function drawOrbit(line, el, j, moon) {
    if (!params.orbits || !el || el.a === undefined || fadeNow < 0.003) { line.visible = false; return; }
    line.visible = true;
    line.material.opacity = line.baseOpacity * fadeNow;
    const s = U * (moon ? params.magnification : 1);
    const bx = disp[3 * j] - origin[0], by = disp[3 * j + 1] - origin[1], bz = disp[3 * j + 2] - origin[2];
    const { a, e, P, Q, r } = el, arr = line.geometry.attributes.position.array, n = ORBIT_SEG;
    const x0 = r[0] * P[0] + r[1] * P[1] + r[2] * P[2], y0 = r[0] * Q[0] + r[1] * Q[1] + r[2] * Q[2];
    let A, B, E0, span, hyper = e >= 1;
    if (!hyper) { A = a; B = a * Math.sqrt(1 - e * e); E0 = Math.atan2(y0 / B, x0 / A + e); span = 2 * Math.PI; }
    else {
      A = -a; B = A * Math.sqrt(e * e - 1);
      const rmax = moon ? el.dist * 30 + 0.01 : Math.max(400, el.dist * 3);
      const hm = Math.acosh(Math.max((rmax / A + 1) / e, 1.0001));
      E0 = -hm; span = 2 * hm;
    }
    for (let k = 0; k <= n; k++) {
      const E = E0 + (span * k) / n;
      const x = hyper ? A * (e - Math.cosh(E)) : A * (Math.cos(E) - e);
      const y = hyper ? B * Math.sinh(E) : B * Math.sin(E);
      const px = x * P[0] + y * Q[0], py = x * P[1] + y * Q[1], pz = x * P[2] + y * Q[2];
      arr[3 * k] = bx + px * s; arr[3 * k + 1] = by + pz * s; arr[3 * k + 2] = bz - py * s;
    }
    line.geometry.attributes.position.needsUpdate = true;
  }

  let frameAdvance = 0;
  function updateTrail(b) {
    if (twin) { b.trail.line.visible = false; return; }
    const i = b.i, tr = b.trail, p = sim.pos, moon = sim.isMoon[i], j = sim.parent[i];
    const rel = (k) => (moon ? p[3 * i + k] - p[3 * j + k] : p[3 * i + k]);
    const interval = i === 0 ? 4 : sim.period0[i] / (moon ? 80 : 130);
    if (Math.abs(sim.t - tr.lastT) >= interval) {
      tr.buf.set([rel(0), rel(1), rel(2)], tr.head * 3);
      tr.head = (tr.head + 1) % tr.max; tr.count = Math.min(tr.count + 1, tr.max); tr.lastT = sim.t;
    }
    // in fast time-lapse a body moves a large part of its orbit per frame: a trail would be a zigzag, and is forgotten
    if (i !== 0 && Math.abs(frameAdvance) > sim.period0[i] / 40) tr.count = 0;
    tr.line.visible = params.trails && fadeNow > 0.003 && tr.count > 0;
    if (!tr.line.visible) return;
    tr.line.material.color.setScalar(fadeNow);
    const s = U * (moon ? params.magnification : 1);
    const bx = (moon ? disp[3 * j] : 0) - origin[0], by = (moon ? disp[3 * j + 1] : 0) - origin[1], bz = (moon ? disp[3 * j + 2] : 0) - origin[2];
    const arr = tr.line.geometry.attributes.position.array;
    const put = (slot, x, y, z) => { arr[3 * slot] = bx + x * s; arr[3 * slot + 1] = by + z * s; arr[3 * slot + 2] = bz - y * s; };
    put(0, rel(0), rel(1), rel(2));
    for (let k = 0; k < tr.count; k++) {
      const q = ((tr.head - 1 - k + tr.max) % tr.max) * 3;
      put(k + 1, tr.buf[q], tr.buf[q + 1], tr.buf[q + 2]);
    }
    tr.line.geometry.setDrawRange(0, tr.count + 1);
    tr.line.geometry.attributes.position.needsUpdate = true;
  }
  const clearTrails = () => bodies.forEach((b) => { b.trail.count = 0; b.trail.head = 0; b.trail.lastT = sim.t; });

  // --- GUI -------------------------------------------------------------------------------------
  const fSolar = only('solar', gui.addFolder('Solar system'));
  const refreshGui = () => gui.controllersRecursive().forEach((c) => c.updateDisplay());
  only('size', fSolar.add(params, 'magnification', 1, 1000, 1)).name('Body size ×').onChange(() => {
    if (owning && target() !== 0) camera.position.setLength(Math.max(camera.position.length(), radiusOf(target()) * 1.5));
  });
  fSolar.add(params, 'orbits').name('Orbit lines');
  fSolar.add(params, 'trails').name('Trails');
  fSolar.add(params, 'resetSim').name('Back to today (keep gravity and masses)');
  fSolar.add(params, 'resetParams').name('Reset everything');
  const fPhys = fSolar.addFolder('Physics').close();
  fPhys.add(params, 'sunGravity', 0, 10, 0.01).name('Sun gravity ×').onChange((v) => { sim.massMult[0] = v; applySunMass(); });
  const setG = (v) => { params.G = sim.gMult = v; sim.computeAcc(); diagnostics?.reset(sim); };
  fPhys.add(params, 'G', -1, 5, 0.01).name('Gravitational constant ×').onChange(setG);
  fPhys.add(params, 'focusMassExp', -2, 4, 0.01).name('Mass of the selected body × 10^').onChange((v) => {
    if (odd >= 0) { params.focusMassExp = 0; refreshGui(); say(`${odds[odd].def.name} weighs nothing in this simulation, and ten times nothing is nothing.`); return; }
    sim.massMult[focus] = Math.pow(10, v);
    if (focus === 0) applySunMass();
    else { sim.updateMasses(); diagnostics?.reset(sim); }
  });
  fPhys.add(params, 'diagnostics').name('Physics diagnostics').onChange(enabled => {
    diagnostics = enabled ? new Diagnostics(sim) : null;
  });
  only('drift', fPhys.add({ rebase: () => diagnostics?.reset(sim) }, 'rebase')).name('Reset drift baseline');

  // Jump to a date: the real solar system at that moment (collisions are undone, parameters are kept).
  function setDate(ms) {
    stopAging(false);
    tidy();
    if (branch) { // from a parallel universe back into the ordinary one, with the masses it had
      sim.massMult.set(branch.massMult); sim.gMult = branch.gMult; branch = null; readMasses();
    }
    api.onDate?.();
    sim.reset((ms - J2000_MS) / 86400000, { datedMoons: true });
    settle();
    placeOddities(sim); oddOn.fill(true);
    if (odd >= 0 && !oddHere(odd)) setFocus(0);
    if (diagnostics) diagnostics = new Diagnostics(sim);
    clearTrails();
    bodies.forEach((b) => { b.label.style.display = ''; });
  }
  // The system at a date (days since J2000) with what a recipe of ../net/fork.js says is different. From there it runs on by itself
  function remake(days, { g = 1, mass = {}, gone = [], mars: year = 0 } = {}) {
    billiards.turn(false); stopAging(false); branch = null; terraform(0, 0); setDate(J2000_MS + days * 86400000);
    sim.massMult.fill(1); for (const [name, f] of Object.entries(mass)) { const i = sim.index.get(name); if (i !== undefined) sim.massMult[i] = f; } sim.gMult = g;
    for (const name of gone) { const i = sim.index.get(name); if (i > 0 && !BODIES[i].guest) { sim.destroy(i); bodies[i].label.style.display = 'none'; } }
    sim.updateMasses(); sim.computeAcc(); if (year) terraform(year, 0); readMasses(); computeDisplay(); if (diagnostics) diagnostics = new Diagnostics(sim);
    if (!sim.alive[focus]) setFocus(0);
  }
  // what such a recipe would have to say about the system as it is now; null: more has happened than it can say
  function changes() {
    if (sunGone || aging || grudge.on || effects.exploded || billiards.thrown || cat.on || tearing() || branch || terra.run || !(sim.massMult[0] > 0)) return null;
    const out = { g: sim.gMult, mass: {}, gone: [], mars: terra.year };
    BODIES.forEach((d, i) => { if (d.guest) return; if (!sim.alive[i]) out.gone.push(d.name); else if (sim.massMult[i] !== 1) out.mass[d.name] = sim.massMult[i]; }); return out;
  }
  // undo what pranks and explosions have left behind
  function tidy() {
    grudge.stop(); bodies[PLUTO].label.lastChild.textContent = 'Pluto';
    if (sunGone) { sunGone = false; sim.radius[0] = bodies[0].radiusAU; sim.massMult[0] = 1; params.sunGravity = 1; if (focus === 0) params.focusMassExp = 0; refreshGui(); }
    // after an explosion the Sun comes back with normal gravity, or the Earth would fall straight back in
    if (sunMultBeforeBoom !== null) { sim.massMult[0] = 1; sunMultBeforeBoom = null; params.sunGravity = 1; if (focus === 0) params.focusMassExp = 0; refreshGui(); }
    cat.stop('reset'); effects.reset(); billiards.reset(); tear?.stop(); bodies[PHOBOS].mesh.visible = true;
  }
  function readMasses() {
    params.G = sim.gMult; params.sunGravity = Math.min(10, sim.massMult[0]); params.focusMassExp = odd >= 0 ? 0 : Math.log10(Math.max(sim.massMult[focus], 0.01));
    refreshGui();
  }

  // --- parallel universes (parallel.js, src/galaxy/lateral.js) ----------------------------------------------------------
  let branch = null;        // in one: the masses at home, for "Back to today"
  const ghost = createGhost({ scene, labelRoot, U });
  let past = null;          // the Earth of another history (history-view.js), made when it is first looked at
  // nothing has been blown up, swallowed, called in or made heavier: the system can be followed back in time
  const pristine = () => !branch && !tearing() && !billiards.thrown && !cat.on && !aging && !sunGone && !grudge.on && !effects.exploded && sim.gMult === 1
    && BODIES.every((d, i) => (d.guest ? !sim.alive[i] : sim.alive[i] && sim.massMult[i] === 1));
  const checkpoint = () => ({ state: capture(sim), odd: [...oddOn], t: sim.t });
  // home: the checkpoint this is to come back to, or null: this is home
  function install(state, home, shot = oddOn) {
    const t = sim.t;
    tidy(); put(sim, state);
    shot.forEach((on, o) => { oddOn[o] = on; });
    branch = home ? { massMult: Float64Array.from(home.state.massMult), gMult: home.state.gMult } : null;
    if (home && t !== sim.t) sim.advance(t - sim.t); // the moments since it was worked out
    if (!sim.alive[focus]) {
      let to = sim.mergedInto[focus]; while (to >= 0 && !sim.alive[to]) to = sim.mergedInto[to];
      bodies[focus].label.classList.remove('focus'); focus = Math.max(0, to); params.focus = BODIES[focus].name; bodies[focus].label.classList.add('focus');
    }
    settle(); clearTrails(); readMasses(); computeDisplay();
    if (diagnostics) diagnostics = new Diagnostics(sim);
  }

  // --- two realities in one sky (realities.js) ---------------------------------------------------------------------------
  // The simulation is held and never written to. Only where the planets are drawn comes from the tracks.
  let twin = null;          // { pos: AU from the Sun, has: which bodies are in the tracks (null: still being worked out), t }
  const seen = (i) => !twin?.has || (i < N && !!twin.has[i]);
  function twins(tracks, day = 0, gain = 1) {      // null: the simulation again; true: hold it
    if (!tracks) { twin = null; ghost.hide(); computeDisplay(); infoTick = 0; return; }
    if (tracks === true) { twin = { pos: null, has: null, t: sim.t }; return; }
    twin = { pos: new Float64Array(3 * N), has: new Uint8Array(N), t: tracks.recipe.epochDays + day };
    TRACKED.forEach((name, b) => { const i = BODIES.findIndex((d) => d.name === name), p = placeOn(tracks, 'here', b, day); if (p) { twin.has[i] = 1; twin.pos.set(p, 3 * i); } });
    if (!seen(target())) setFocus(odd >= 0 || !sim.isMoon[focus] ? 0 : sim.parent[focus]);
    ghost.track(tracks, day, gain); computeDisplay(); infoTick = 0;
  }
  // the camera, to put it back later just so
  const view = () => ({ focus, odd, pan: [...pan], at: camera.position.clone(), quat: camera.quaternion.clone(), flying, recentering, flyDist, flyDir: flyDir?.clone() ?? null, overShoulder,
    magnification: params.magnification, massExp: params.focusMassExp, name: params.focus });
  function setView(v) {
    [...bodies, ...odds].forEach((b) => b.label.classList.remove('focus'));
    ({ focus, odd, flying, recentering, flyDist, overShoulder } = v); flyDir = v.flyDir?.clone() ?? null; v.pan.forEach((x, k) => { pan[k] = x; });
    (odd >= 0 ? odds[odd] : bodies[focus]).label.classList.add('focus');
    Object.assign(params, { magnification: v.magnification, focusMassExp: v.massExp, focus: v.name });
    camera.position.copy(v.at); camera.quaternion.copy(v.quat); controls.target.set(0, 0, 0);
    controls._sphericalDelta?.set(0, 0, 0); controls._panOffset?.set(0, 0, 0);      // what is left of the last drag
    refreshGui(); computeDisplay(); infoTick = 0;
  }

  // --- layers: meteor showers and the satellite swarm ----------------------------------------------
  const before = new Set(scene.children);
  const meteors = createMeteorLayer({ scene, gui: fSolar, labelRoot, U, LOW, query, getDateMs: dateMs, setDateMs: setDate, refreshGui });
  const meteorObjects = scene.children.filter((o) => !before.has(o));
  const belts = createBelts({ scene, U, LOW });
  const fSwarm = fSolar.addFolder('Satellite swarm');
  let swarm = null; // loaded on first use
  let busyText = '';
  const swarmHost = {
    scene, folder: fSwarm, labelRoot, query, refreshGui,
    getDateMs: dateMs, setDateMs: setDate,
    setSpeedExp: (v) => { params.speedExp = v; params.reverse = false; },
    setPaused: (v) => { shared.paused = v; },
    status: (text) => { busyText = text; infoTick = 0; },
    saveTime: () => ({ ms: dateMs(), speedExp: params.speedExp, focus }),
    restoreTime: (t) => { if (!t) return; setDate(Date.now()); params.speedExp = t.speedExp; setFocus(t.focus); refreshGui(); },
    // fly to the Earth and look from `radii` Earth radii away
    lookAtEarth: (radii) => { if (!owning) api.onPick?.('Earth'); setFocus(EARTH); flyDist = radiusOf(EARTH) * radii; flying = recentering = true; },
  };
  // Loading and switching on take a moment; if the box is toggled again meanwhile, the latest choice wins.
  let swarmSwitching = false;
  async function toggleSwarm() {
    if (swarmSwitching) return;
    swarmSwitching = true;
    try {
      while (!!swarm?.active !== params.swarm) {
        if (params.swarm && !swarm) {
          busyText = 'Loading the satellite swarm…';
          swarm = (await import('./swarm.js')).createSwarmLayer(swarmHost);
          busyText = '';
        } else if (params.swarm) await swarm.enable();
        else swarm.disable();
      }
    } finally { swarmSwitching = false; }
    hud.infoEl.hidden = params.swarm;
    fSwarm.controllers.forEach((c) => { if (c.property !== 'swarm') c.show(params.swarm); });      // the rest is about the one that is shown
    refreshGui();
  }
  fSwarm.add(params, 'swarm').name('Show the swarm').onChange(() => { if (params.swarm && !owning) api.onPick?.('Earth'); toggleSwarm(); });
  if (!params.swarm) fSwarm.close();


  function resetSim() { setDate(Date.now()); }
  function resetParams() {
    terraform(0, 0);
    stopAging(false);
    sim.massMult.fill(1); sim.gMult = 1; sunMultBeforeBoom = null;
    Object.assign(params, { sunGravity: 1, G: 1, focusMassExp: 0, speedExp: 0.7, reverse: false });
    shared.paused = false;
    resetSim();
    refreshGui();
  }

  // --- HUD -------------------------------------------------------------------------------------
  let lagging = false, effSpeed = 0;
  const fmt = (x, d = 3) => (Math.abs(x) >= 1e5 || (Math.abs(x) < 1e-3 && x !== 0) ? x.toExponential(2) : x.toFixed(d));
  const fmtDays = (d) => (d > 800 ? `${fmt(d / 365.25, 2)} yr` : d > 2 ? `${fmt(d, 1)} d` : `${fmt(d * 24, 1)} h`);
  function whenText(gyr) {
    if (Math.abs(gyr) < 5e-4) return 'Today';
    return `${Math.abs(gyr).toFixed(Math.abs(gyr) < 6.9 ? 2 : 4)} billion years ${gyr > 0 ? 'from now' : 'ago'}`;
  }
  function updateHud() {
    const ms = dateMs(), later = aging && aging.age - TODAY_GYR;
    const slow = params.speedExp < -0.5; // slow enough for the time of day to matter
    hud.dateEl.textContent = Math.abs(ms) < 8e15 ? (slow ? `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC` : new Date(ms).toISOString().slice(0, 10))
      : `year ${fmt(2000 + sim.t / 365.25, 0)}`;
    if (aging) hud.dateEl.textContent = whenText(later);
    if (twin) hud.dateEl.textContent = new Date(J2000_MS + twin.t * 86400000).toISOString().slice(0, 10);
    const sp = Math.pow(10, params.speedExp);
    const lag = !shared.paused && lagging ? `  (running at ${fmtDays(Math.abs(effSpeed))}/s – integrator limit)` : '';
    const paint = toPaint() ? ` · painting textures ${bakeTotal - bakeQueue.length}/${bakeTotal}` : '';
    hud.speedEl.textContent = (twin ? 'your Solar system waits' : shared.paused ? 'paused' : `${params.reverse ? '−' : ''}${fmtDays(sp)} per second${lag}`) + ` · ${hud.fps().toFixed(0)} fps` + paint
      + meteors.hud() + (swarm ? swarm.hud() : '') + (busyText ? ` · ${busyText}` : '');
    if (odd >= 0) { oddHud(); return; }
    const d = BODIES[focus], rows = [];
    const mult = sim.massMult[focus];
    rows.push(['Radius', `${Math.round(bodies[focus].radiusAU * AU_KM).toLocaleString('en')} km`]);
    if (d.rock) rows.push(['What', `${d.type}, invented`]);
    rows.push(['Mass', `${(d.rock ? d.massKg : sim.mass[focus] * 1.98847e30).toExponential(2)} kg${mult !== 1 ? ` (×${fmt(mult, 2)})` : ''}`]);
    const el = sim.osculating(focus);
    if (el) {
      const ref = BODIES[sim.parent[focus]].name;
      rows.push([`Distance to ${ref}`, sim.isMoon[focus] ? `${Math.round(el.dist * AU_KM).toLocaleString('en')} km` : `${fmt(el.dist)} AU`]);
      rows.push(['Speed', `${fmt((el.speed * AU_KM) / 86400, 2)} km/s`]);
      if (el.a !== undefined) rows.push(['Eccentricity', fmt(el.e)]);
      rows.push(['Orbital period', el.bound ? fmtDays(el.period) : 'unbound – escaping']);
    }
    if (diagnostics) {
      const drift = diagnostics.drift(sim);
      const relative = value => value == null ? 'undefined' : value.toExponential(2);
      rows.push(['ΔE / |E₀|', relative(drift.energy)], ['|ΔL| / |L₀|', relative(drift.angular)]);
      for (const event of diagnostics.events.slice(-3)) {
        rows.push(['J2000 ' + event.t.toFixed(2) + ' d', event.body + ' · ' + event.kind]);
      }
    }
    hud.infoEl.innerHTML = `<h2>${d.name}${sunGone && focus === 0 ? ' (deleted)' : ''}</h2><table>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
  }

  function oddHud() {
    const d = ODDITIES[odd], el = oddOrbit(odd), T = sim.tracers.pos, km = (x) => `${Math.round(x * AU_KM).toLocaleString('en')} km`;
    const e = 3 * EARTH, toEarth = Math.hypot(...[0, 1, 2].map((k) => T[3 * odd + k] - sim.pos[e + k]));
    const rows = [['Distance to Sun', `${fmt(el.dist)} AU`], ['Distance to Earth', sim.alive[EARTH] ? (toEarth < 0.05 ? km(toEarth) : `${fmt(toEarth)} AU`) : 'there is no Earth'], ['Speed', `${fmt((el.speed * AU_KM) / 86400, 2)} km/s`]];
    if (el.a !== undefined) rows.push(['Eccentricity', fmt(el.e)]);
    rows.push(['Orbital period', el.bound ? fmtDays(el.period) : 'unbound – escaping']);
    if (odd === 0) rows.push(['Mileage', `${((sim.t - d.since) * 86400 * 25.4 / 1e9).toFixed(1)} billion km (the warranty covered 58,000)`], ['Orbit', 'real: JPL Horizons']);
    else if (odd === 1) rows.push(['Tea', 'cold'], ['Orbit', 'invented']);
    else rows.push(['Orbit', 'as in the satellite swarm']);
    hud.infoEl.innerHTML = `<h2>${d.title}</h2><table>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
  }
  function oddOrbit(o) {
    const T = sim.tracers, d = (a, b) => [0, 1, 2].map((k) => a[3 * o + k] - b[k]);
    return orbitOf(d(T.pos, sim.pos), d(T.vel, sim.vel), G0 * sim.gMult * sim.mass[0]);
  }

  // --- each frame ------------------------------------------------------------------------------
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), sunPos = new THREE.Vector3();
  let catOffset = null, lookOffset = null, pilotEvent = null, hold = false, cloudTime = 0;

  // physics, and the camera if this layer owns it. run: whether the clock is running here
  // fov: the page's field of view (it widens on board)
  // the Earth's axis at this date: it goes round once in 26,000 years
  function tiltEarth() {
    const p = sim.pole[EARTH] = earthAxes(dateMs())[2];
    bodies[EARTH].tilt.quaternion.setFromUnitVectors(Y, tmpSpin.set(p[0], p[2], -p[1]).normalize());
  }
  function earthSpin() {
    const v = tmpSpin.fromArray(siteOnEarth(dateMs(), 0, 0)).applyQuaternion(qSpin.copy(bodies[EARTH].tilt.quaternion).invert());
    return Math.atan2(-v.z, v.x);
  }
  const periodOf = (b) => (b.def.rotH ? b.def.rotH / 24 : sim.period0[b.i]);
  // how body b is turned at the current date: the Earth by its real map, a moon with its near side towards its planet
  function spinNow(b) {
    const i = b.i, j = sim.parent[i], p = sim.pos;
    if (i === EARTH) return earthSpin();
    if (!b.def.rotH && sim.isMoon[i] && sim.alive[j]) {
      tmpSpin.set(p[3 * j] - p[3 * i], p[3 * j + 2] - p[3 * i + 2], p[3 * i + 1] - p[3 * j + 1]).applyQuaternion(qSpin.copy(b.tilt.quaternion).invert());
      return facing(tmpSpin.x, tmpSpin.z);
    }
    return turnAt(sim.t, periodOf(b));
  }
  // ---- the Moon's shadow (eclipse.js) ------------------------------------------------------------------------------------
  // Sun and Moon as they stand in this simulation, seen from the Earth's centre: { sun, moon } in the Earth's own axes, km;
  // ahead: seconds from now. Null while the Moon is nowhere near the Sun, or one of them is gone.
  function eclipseSky(ahead = 0) {
    if (sunGone || aging || effects.exploded || !sim.alive[MOON] || !sim.alive[EARTH] || sim.parent[MOON] !== EARTH) return null;
    const p = sim.pos, v = sim.vel, h = ahead / 86400, to = (j) => [0, 1, 2].map((k) => (p[3 * j + k] - p[3 * EARTH + k] + h * (v[3 * j + k] - v[3 * EARTH + k])) * AU_KM);
    const s = to(0), m = to(MOON), A = [s, m].map((a) => Math.hypot(...a));
    if ((s[0] * m[0] + s[1] * m[1] + s[2] * m[2]) / A[0] / A[1] < 0.9993) return null;          // (2.1 degrees)
    const R = earthAxes(dateMs() + 1000 * ahead), turn = (a) => R.map((r) => r[0] * a[0] + r[1] * a[1] + r[2] * a[2]);
    return { sun: turn(s), moon: turn(m) };
  }
  // the middle of the shadow on the ground now, with its speed over the ground (km/s) and where it is going (degrees from north), or null
  function shadowNow() {
    const at = (s) => { const sky = eclipseSky(s); return sky && shadowOf(sky).hit; }, hit = at(0); if (!hit) return null;
    const on = at(10), next = on ?? at(-10); if (!next) return { ...hit, kmS: null, heading: null };
    const s = on ? 1 : -1, east = ((next.lon - hit.lon + 540) % 360 - 180) * Math.cos(hit.lat * Math.PI / 180);
    return { ...hit, kmS: Math.hypot(...hit.p.map((x, k) => x - next.p[k])) / 10, heading: (Math.atan2(s * east, s * (next.lat - hit.lat)) * 180 / Math.PI + 360) % 360 };
  }
  // the camera goes along with it. chase: { up: where the shadow was in the last picture (layer axes) }
  let chase = null;
  const upAt = (lat, lon, out) => {       // (by the globe as it is drawn)
    const a = lat * Math.PI / 180, o = lon * Math.PI / 180;
    return out.set(Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o)).applyAxisAngle(Y, bodies[EARTH].spin).applyQuaternion(bodies[EARTH].tilt.quaternion);
  };
  const chaseTo = new THREE.Vector3();
  function goAlong() {
    if (!chase) return; if (!owning || focus !== EARTH || odd >= 0) { chase = null; return; }
    const hit = shadowNow(); if (!hit) return;
    upAt(hit.lat, hit.lon, chaseTo);
    if (!chase.up) { flyDir = chaseTo.clone().addScaledVector(Y, 0.25).normalize(); flying = true; flyDist = radiusOf(EARTH) * 3.1 * Math.max(1, 0.9 / camera.aspect); chase.up = new THREE.Vector3(); }
    else { tmpQ.setFromUnitVectors(chase.up, chaseTo); camera.position.applyQuaternion(tmpQ); flyDir?.applyQuaternion(tmpQ); }
    chase.up.copy(chaseTo);
  }
  // the way of the shadow's middle, minute by minute, for the eclipse at ms
  function markEclipse(ms) {
    if (!ms) { shade.drawPath(null, null, null); return; }
    const way = []; for (let t = ms - 9000000; t <= ms + 9000000; t += 60000) { const { hit } = shadowOf(skyOf(t)); if (hit) way.push({ lat: hit.lat, lon: hit.lon }); }
    shade.drawPath(bodies[EARTH].mesh, way, ms);
  }
  function settle() { tiltEarth(); for (const b of bodies) b.spin = b.mesh.rotation.y = spinNow(b); }
  settle();
  function step(dtReal, run, fov = camera.fov) {
    if (owning && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    terraTick(twin ? 0 : dtReal); timeUniform.value += dtReal; if (!hold) cloudTime += dtReal;
    let advanced = 0;
    // on board the planets move in real time: at the usual time-lapse they would not be there when the ship arrives
    billiards.before(pilot.state.on);
    if (hold || billiards.aiming || twin) run = false;   // while aiming, too; close over a planet: everything stands still, or the ground would slide away below
    if (tearStep(run ? dtReal : 0)) run = false;
    if (cat.step(run ? dtReal : 0, target())) run = false;
    const days = pilot.state.on ? dtReal / 86400 : dtReal * Math.pow(10, params.speedExp) * (params.reverse ? -1 : 1);
    const angry = run && grudge.on && days > 0 && !!sim.alive[PLUTO] && !!sim.alive[EARTH];
    if (grudge.on && !(sim.alive[PLUTO] && sim.alive[EARTH])) grudge.stop();
    if (run) advanced = angry ? grudge.advance(days, dtReal) : sim.advance(days);
    if (angry && !overShoulder && grudge.daysLeft < 12 && owning && focus === PLUTO && odd < 0) { // for the end, look over Pluto's shoulder at the Earth
      const p = sim.pos, a = 3 * EARTH, c = 3 * PLUTO;
      overShoulder = true; flying = true;
      flyDir = new THREE.Vector3(p[c] - p[a], p[c + 2] - p[a + 2], p[a + 1] - p[c + 1]).normalize();
      flyDir.addScaledVector(tmp.crossVectors(flyDir, Y).normalize(), 0.32).addScaledVector(Y, 0.25).normalize();
    }
    if (angry) diagnostics?.reset(sim); // it steers: nothing is conserved
    const target01 = sunGone ? 0 : 1;
    sunShown += (target01 - sunShown) * (1 - Math.exp(-6 * dtReal)); if (Math.abs(sunShown - target01) < 0.004) sunShown = target01;
    frameAdvance = advanced;
    handleCollisions();
    if (advanced) diagnostics?.observe(sim);
    const swarmReady = swarm ? swarm.step() : false; // may jump the date, so it runs before the layout
    followSat();
    if (dtReal > 0 && run) {
      lagging = !angry && Math.abs(advanced) < 0.9 * dtReal * Math.pow(10, params.speedExp);
      effSpeed += (advanced / dtReal - effSpeed) * 0.1;
    }
    const spinCap = 0.5 * dtReal; // keep rotation watchable at high time-lapse
    // Every globe is turned the way it is at this date and time, unless it would spin too fast to watch. Back from there
    // it catches up within a few seconds, but never while someone is about to land on it.
    if (!hold) tiltEarth();
    if (!hold) for (const b of bodies) {
      const turn = (2 * Math.PI * advanced) / periodOf(b);
      b.spin += Math.max(-spinCap, Math.min(spinCap, turn));
      if (Math.abs(turn) <= spinCap) b.spin = towards(b.spin, spinNow(b), 1.5 * dtReal);
    }
    for (const o of odds) o.spin += Math.max(-0.5 * spinCap, Math.min(0.5 * spinCap, (2 * Math.PI * advanced * 86400) / o.def.spinS));
    if (grudge.on) { // the heart (at +x of the made-up globe; on the real one opposite Charon, at -x) looks at the Earth all the way
      const p = sim.pos, a = 3 * EARTH, c = 3 * PLUTO;
      tmp.set(p[a] - p[c], p[a + 2] - p[c + 2], p[c + 1] - p[a + 1]).applyQuaternion(tmpQ.copy(bodies[PLUTO].tilt.quaternion).invert());
      bodies[PLUTO].spin = Math.atan2(-tmp.z, tmp.x) + (bodies[PLUTO].world ? Math.PI : 0);
    }
    computeDisplay(); goAlong();
    if (pilot.state.on) {
      pilotEvent = pilot.update(dtReal);
      const P = pilot.position([0, 0, 0]);
      for (let k = 0; k < 3; k++) origin[k] = P[k] * U;
      camera.position.set(0, 0, 0); camera.quaternion.copy(pilot.quat);
      camera.near = Math.max(1e-10, Math.min(1e-3, pilot.state.alt * U * 0.3)); camera.far = 1e10;
      camera.updateProjectionMatrix();
    } else if (owning) {
      // camera: fold any panning into the double-precision origin, keep OrbitControls' target at 0
      const wasOffset = catOffset; catOffset = cat.offset(disp, tmp2);
      if (catOffset && !wasOffset) for (let k = 0; k < 3; k++) pan[k] -= tmp2.getComponent(k);     // (the camera glides there: see recentering)
      lookOffset = catOffset ?? (focus === EARTH && swarm ? swarm.followOffset(radiusOf(EARTH), tmp2) : null);
      controls.minDistance = radiusOf(target()) * (catOffset ? 8 : lookOffset ? 0.02 : 1.15);      // (not into her fur)
      controls.update();
      const tg = controls.target;
      if (tg.lengthSq() > 0) {
        if (tg.length() > 1e-5 * camera.position.length()) recentering = false; // user is panning
        pan[0] += tg.x; pan[1] += tg.y; pan[2] += tg.z;
        camera.position.sub(tg); tg.set(0, 0, 0);
      }
      if (recentering) {
        const f = Math.exp((odd >= 0 ? -10 : -5) * dtReal); // the smaller the thing, the longer the way there
        pan[0] *= f; pan[1] *= f; pan[2] *= f;
        if (Math.hypot(pan[0], pan[1], pan[2]) < 1e-4 * flyDist) { pan.fill(0); recentering = false; }
      }
      if (flying) {
        const d = camera.position.length();
        const nd = d * Math.pow(flyDist / d, 1 - Math.exp(-4 * dtReal));
        if (flyDir) {
          camera.position.divideScalar(d).lerp(flyDir, 1 - Math.exp(-3 * dtReal));
          if (camera.position.lengthSq() < 1e-6) camera.position.set(flyDir.z, 0.1, -flyDir.x);
        }
        camera.position.setLength(nd);
        if (Math.abs(Math.log(nd / flyDist)) < 0.01 && !(flyDir && tmp.copy(camera.position).normalize().dot(flyDir) < 0.9999)) flying = false;
      }
      for (let k = 0; k < 3; k++) origin[k] = targetAt(k) + pan[k] + (lookOffset ? lookOffset.getComponent(k) : 0);
      camera.lookAt(0, 0, 0);
    } else {
      for (let k = 0; k < 3; k++) origin[k] = disp[k];   // following the page: the layer is centred on the Sun
    }
    camera.updateMatrixWorld();
    return swarmReady;
  }

  // place everything relative to the origin. fade: how much of the layer is shown (orbits, streams, names)
  const turnBack = new THREE.Quaternion();
  function layout(dtReal, { fade, beltFade = fade, labels, swarmReady, paused }) {
    fadeNow = fade;
    sunPos.set(disp[0] - origin[0], disp[1] - origin[1], disp[2] - origin[2]);
    sunLight.position.copy(sunPos); sunLight.intensity = SUNLIGHT * sunShown;
    starlight.intensity = 0.035 + 0.045 * (1 - sunShown); // brighter than real starlight, or there would be nothing to see
    const dAU = camera.position.distanceTo(sunPos) / U;
    // far out the page's star takes over from the Sun's own glow
    const glowFade = 1 - Math.min(1, Math.max(0, (dAU - 150) / 450));
    const sunLeft = effects.sunLeft * sunShown, swarmOn = !!swarm?.active;
    bodies.forEach((b) => {
      const i = b.i, R = radiusOf(i);
      const there = !!sim.alive[i] && seen(i);
      b.group.visible = there;
      if (i === GUEST) { guestLight.visible = !!sim.alive[i]; guestLight.position.set(disp[3 * i] - origin[0], disp[3 * i + 1] - origin[1], disp[3 * i + 2] - origin[2]); }
      if (!there) b.group.position.set(disp[3 * i] - origin[0], disp[3 * i + 1] - origin[1], disp[3 * i + 2] - origin[2]); // its flash stays put
      if (!there) { if (b.orbit) b.orbit.visible = false; b.trail.line.visible = false; if (b.glow) b.glow.visible = false; if (b.corona) b.corona.visible = false; return; }
      if (i === 0) b.mesh.visible = sunLeft > 0;
      if (i === EARTH) { b.mesh.visible = !swarmOn; if (b.clouds) b.clouds.visible = !swarmOn; }
      b.group.position.set(disp[3 * i] - origin[0], disp[3 * i + 1] - origin[1], disp[3 * i + 2] - origin[2]);
      b.group.scale.setScalar(R);
      b.mesh.rotation.y = b.spin;
      if (i === PHOBOS && tear) b.mesh.visible = tear.state.act !== 'heap';
      if (b.clouds) { b.clouds.rotation.y = b.spin + cloudTime * 0.004; if (i === EARTH) { cloudTurn.value = cloudTime * 0.004; b.clouds.material.opacity = 1 - earthAge.uDry.value; b.clouds.visible &&= earthAge.uDry.value < 1; } }
      if (b.air) b.air.uStrength.value = sunShown * (i === EARTH ? 1 - 0.75 * earthAge.uDry.value : 1);
      if (b.look) { b.look.uTurn.value = cloudTurn.value; b.look.uThin.value = b.clouds.visible ? 1 - earthAge.uDry.value : 0; b.look.uHasLights.value = b.look.tLights.value && !aging && !earthAge.uDry.value ? 1 : 0; }
      for (const [m, w] of [[b.mesh, b.look], [b.clouds, b.cloudLook]]) if (m && w) w.uSunL.value.copy(sunPos).sub(b.group.position).normalize().applyQuaternion(m.getWorldQuaternion(turnBack).invert());
      if (b.air) b.air.uSunDir.value.copy(sunPos).sub(b.group.position).normalize();
      if (b.ring) {
        const u = b.ring.material.uniforms;
        u.uSunPos.value.copy(sunPos); u.uLight.value = sunShown;
      }
      if (b.glow) {
        const fg = i === 0 ? glowFade : 1;
        b.glow.visible = fg > 0.003 && !(i === 0 && sunShown === 0);
        b.glow.position.copy(b.group.position);
        b.glow.scale.setScalar(Math.max(R * (i === 0 && aging ? 3.4 + 5.6 / Math.sqrt(aging.radius) : 9), camera.position.distanceTo(b.group.position) * 0.07) * (0.12 + 0.88 * sunLeft));
        b.glow.material.opacity = fg;
        if (i === 0) { if (b.corona) b.corona.visible = false; if (b.glow.visible) lightSun({ mesh: b.mesh, glow: b.glow, corona: b.corona, camera, at: b.group.position, R, axis: tmpSpin.set(0, 1, 0).applyQuaternion(b.tilt.quaternion), k: fg * sunLeft, aging: !!aging }); }
      }
      if (b.orbit) updateOrbit(b);
      updateTrail(b);
    });

    shade.set(sim.alive[EARTH] && !twin ? eclipseSky() : null);
    // layers and effects, placed relative to the same origin
    const e3 = 3 * EARTH;
    const sunLon = Math.atan2(sim.pos[1] - sim.pos[e3 + 1], sim.pos[0] - sim.pos[e3]) * 180 / Math.PI; // Sun seen from Earth
    const streams = fade > 0.15;
    meteors.update({ sunRel: sunPos, simDays: sim.t, real: timeUniform.value, dateMs: dateMs(), sunLon, camera, labels: labels && streams && fade > 0.6 });
    meteorObjects.forEach((o) => { o.visible = streams && meteors.params.show !== 'none'; });
    if (beamAge < 0.3 && beamFrom) {
      beamAge += dtReal;
      const a = beam.geometry.attributes.position.array, P = pilot.position([0, 0, 0]);
      // the beam leaves from just below the nose and stays fixed in space while it fades
      for (let k = 0; k < 3; k++) { a[k] = (beamFrom[k] - P[k]) * U; a[3 + k] = (beamTo[k] - P[k]) * U; }
      beam.geometry.attributes.position.needsUpdate = true;
      beam.material.opacity = 1 - beamAge / 0.3; beam.visible = true;
    } else beam.visible = false;
    belts.update({ t: sim.t, sun: sunPos, dist: dAU, fade: beltFade, pixelRatio: renderer.getPixelRatio(), show: params.belts });
    const pxPerRad = innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360);
    bodies.forEach((b) => {
      const i = b.i, j = sim.parent[i], moon = sim.isMoon[i];
      const orbit = i === 0 ? 0 : b.group.position.distanceTo(moon ? bodies[j].group.position : sunPos);
      dots.set(i, b.group.position, { orbit, radius: radiusOf(i), dist: camera.position.distanceTo(b.group.position), pxPerRad, on: i > 0 && !!sim.alive[i] && seen(i) && !(i === EARTH && swarmOn) && !(i === PHOBOS && tear?.state.act === 'heap') });
    });
    zone.visible = !!aging && fade > 0.02;
    tear?.place(bodies[MARS].group.position, ...axes, kmU(), sunPos, pxPerRad * renderer.getPixelRatio(), fade);
    if (zone.visible) { zone.position.copy(sunPos); zone.scale.setScalar(aging.hz[1] * U); zone.material.uniforms.uInner.value = aging.hz[0] / aging.hz[1]; zone.material.uniforms.uOpacity.value = fade * Math.min(1, Math.max(0, camera.position.length() / (0.25 * aging.hz[0] * U) - 0.2)); }   // (next to a planet it would fill the whole sky)
    placeOdds(pxPerRad);
    past?.update(dtReal, sunPos);
    ghost.update(sunPos, camera, (i) => bodies[i].group.position);
    dots.commit(renderer.getPixelRatio());
    if (swarm) swarm.place(bodies[EARTH].group.position, radiusOf(EARTH), camera, labels, swarmReady);
    cat.draw(origin, dtReal);
    effects.update(paused ? 0 : dtReal, (i) => bodies[i].group.position, radiusOf(0));
    billiards.update(paused ? 0 : dtReal, { sim, camera, origin, mag: params.magnification, posOf: (i) => bodies[i].group.position, sunPos, pixelRatio: renderer.getPixelRatio(), height: innerHeight, live: fade > 0.05 });
    return dAU;
  }

  // Something four metres long among planets: too small for the depth buffer. It is drawn farther away and larger by the
  // same factor, which looks the same.
  const DRAWN_AT = 10;
  function placeOdds(pxPerRad) {
    odds.forEach((o, k) => {
      const R = radiusOf(N + k), here = oddHere(k) && seen(N + k);
      o.at.set(oddDisp[3 * k] - origin[0], oddDisp[3 * k + 1] - origin[1], oddDisp[3 * k + 2] - origin[2]);
      const dist = camera.position.distanceTo(o.at), px = (R / dist) * pxPerRad;
      dots.set(N + k, o.at, { orbit: o.at.distanceTo(sunPos), radius: R, dist, pxPerRad, on: here && o.def.dot && fadeNow > 0.5 });
      if (here && o.def.listed) drawOrbit(o.orbit, oddOrbit(k), 0, false); else o.orbit.visible = false;
      o.px = here ? px : 0;
      o.group.visible = here && px > 0.4;
      if (!o.group.visible) return;
      if (!o.model) {
        if (!models) { models = 'loading'; import('./oddity-models.js').then((m) => { models = m.BUILD; }, () => { models = null; }); }
        if (!Array.isArray(models)) return;
        o.model = models[k](); o.group.add(o.model);
        o.group.rotation.set(k ? 0.35 : 0.25, 0, k ? 0.3 : -0.2, 'ZXY');
      }
      const f = Math.max(1, DRAWN_AT / dist);
      o.group.position.copy(o.at).sub(camera.position).multiplyScalar(f).add(camera.position);
      o.group.scale.setScalar((R / (o.def.radiusKm * 1000)) * f);
      o.group.rotation.y = o.spin;
    });
  }

  function placeLabels(show) {
    const w = innerWidth, h = innerHeight;
    bodies.forEach((b) => {
      tmp.copy(b.group.position).applyMatrix4(camera.matrixWorldInverse);
      const front = tmp.z < 0;
      tmp.applyMatrix4(camera.projectionMatrix);
      b.sx = (tmp.x * 0.5 + 0.5) * w; b.sy = (-tmp.y * 0.5 + 0.5) * h;
      b.onScreen = front && b.sx > -50 && b.sx < w + 50 && b.sy > -20 && b.sy < h + 20;
      b.depth = -tmp.z;
    });
    const near = discs([]);
    bodies.forEach((b) => {
      let ok = show && b.onScreen && !!sim.alive[b.i] && seen(b.i);
      // a moon or planet behind a nearer body's disc keeps its name hidden too
      if (ok && near.some((d) => d[3] !== b.i && d[4] < b.depth && Math.hypot(b.sx - d[0], b.sy - d[1]) < d[2])) ok = false;
      const j = sim.parent[b.i];
      if (ok && j >= 0 && b.i !== focus) {
        const pb = bodies[j];
        if (Math.hypot(b.sx - pb.sx, b.sy - pb.sy) < (sim.isMoon[b.i] ? 26 : 12)) ok = false;
      }
      if (b.i === PHOBOS && tear?.state.act === 'heap') ok = false;
      b.label.style.display = ok ? '' : 'none';
      if (ok) b.label.style.transform = `translate(${b.sx.toFixed(1)}px,${b.sy.toFixed(1)}px)`;
    });
    if (sunGone) bodies[0].label.style.display = 'none';
    odds.forEach((o, k) => {
      tmp.copy(o.at).applyMatrix4(camera.matrixWorldInverse);
      const front = tmp.z < 0, depth = -tmp.z; tmp.applyMatrix4(camera.projectionMatrix);
      const x = (tmp.x * 0.5 + 0.5) * w, y = (-tmp.y * 0.5 + 0.5) * h;
      o.sx = x; o.sy = y; o.depth = depth;
      const ok = show && front && !(o.px > 20) && oddHere(k) && seen(N + k) && (odd === k || (o.def.listed && Math.hypot(x - bodies[0].sx, y - bodies[0].sy) > 26))
        && x > -50 && x < w + 50 && y > -20 && y < h + 20 && !near.some((d) => d[4] < depth && Math.hypot(x - d[0], y - d[1]) < d[2]);
      o.label.style.display = ok ? '' : 'none';
      if (ok) o.label.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    });
  }

  // the bodies big enough on screen to hide what is behind them: [x, y, radius px, index, distance]
  function discs(out) {
    const w = innerWidth, h = innerHeight, k = h / 2 / Math.tan((camera.fov * Math.PI) / 360);
    bodies.forEach((b) => {
      if (!sim.alive[b.i] || !seen(b.i)) return;
      tmp.copy(b.group.position).applyMatrix4(camera.matrixWorldInverse);
      const dist = tmp.length();
      if (tmp.z >= 0 && dist > radiusOf(b.i)) return;
      const r = dist > radiusOf(b.i) ? (k * radiusOf(b.i)) / Math.sqrt(dist * dist - radiusOf(b.i) ** 2) : Infinity;
      if (r < 4) return;
      tmp.applyMatrix4(camera.projectionMatrix);
      const x = (tmp.x * 0.5 + 0.5) * w, y = (-tmp.y * 0.5 + 0.5) * h;
      if (x + r < 0 || x - r > w || y + r < 0 || y - r > h) return;
      out.push([x, y, r, b.i, dist]);
    });
    odds.forEach((o, i) => { if (o.px > 4 && o.depth > 0) out.push([o.sx, o.sy, o.px * 0.8, N + i, o.depth]); });
    return out;
  }

  computeDisplay();
  const startFocus = sim.index.get(query.get('focus') ?? '') ?? (oddityIndex(query.get('focus') ?? '') >= 0 ? N + oddityIndex(query.get('focus')) : 0);
  if (owning) setFocus(startFocus, true);
  bakeQueue.sort((a, b) => (b.i === startFocus) - (a.i === startFocus));
  if (owning && query.has('dist')) camera.position.setLength(Number(query.get('dist')) * U);
  if (query.has('sun2')) secondSun();
  if (query.has('oops')) oops(true);
  if (query.has('revenge')) revenge();
  if (query.has('terraform')) getMars().then(() => terraform(query.get('terraform') || 1000, 0));
  if (params.swarm) toggleSwarm();

  const planetKey = (i) => `sun/${i}${i === ROCK ? `/${BODIES[ROCK].name}` : i === MARS ? `@${bake.hasMars() ? terra.version : 'made up'}` : (hasMap(BODIES[i]) && bodies[i].world?.full) || bodies[i].giant?.full ? '@mapped' : ''}`;       // (another ground after every change)
  const api = {
    scene, camera, controls, sim, params, bodies, U, EARTH,
    onPick: null,          // set by the page: a body was chosen in the menu (the page brings the camera here first)
    get owns() { return owning; },
    get focus() { return focus; },
    get focusName() { return odd >= 0 ? odds[odd].def.name : BODIES[focus].name; },
    get focusOdd() { return odd; },
    get sunGone() { return sunGone; },
    get angry() { return grudge.on; },
    terraform, terraTick, MARS,
    get marsMaps() { return getMars(); }, get marsReady() { return marsReady; },      // marsMaps: asking for them loads them
    // the year Mars is in, or null: as it is today. running: the year it is on the way to
    get terra() { return mars.def.terra ?? null; }, get terraTo() { return terra.run?.to ?? null; }, get canTerraform() { return bake.hasMars() && !!sim.alive[MARS]; },
    phobos, get phobosShow() { return tear; }, get tearing() { return tearing(); }, get tearBusy() { return tearBusy(); },
    onPhobos: null,        // set by the page: something has happened to it
    oops, revenge, alive, setAge, stopAging, whenText,
    get aging() { return aging; },
    onYoung: null,         // set by the page: the Sun is as today again
    cat, onCat: null,      // the second set by the page: the cat has done something
    billiards, table, onThrow: null, onImpact: null, // the last two set by the page: a planet has been thrown, has hit something
    indexOf: (name) => sim.index.get(name) ?? (oddityIndex(name) >= 0 ? N + oddityIndex(name) : undefined),
    // the small ones: seatRock(name), seatSat(k) → the name to fly to; withRock: the layer goes along, however far out
    seatRock, seatSat, get withRock() { return withRock(); },
    // for picking.js: AU from the Sun, in the layer's axes; the camera's distance: AU
    rocks(dist) { const s = belts.source(), v = [0, 0, 0]; return { n: s.n, id: s.id, light: (k) => s.light(k, dist), at(k, out) { s.at(k, v); out[0] = v[0]; out[1] = v[2]; out[2] = -v[1]; } }; },
    rockPlace(id, out) { const v = rowPlace(solarRows()[id], sim.t); out[0] = v[0]; out[1] = v[2]; out[2] = -v[1]; return out; },
    // (as drawn: the Earth is drawn larger from afar)
    satellites() { const d = 3 * EARTH, R = radiusOf(EARTH), v = new THREE.Vector3(); return { n: swarm?.count ?? 0, nameOf: (k) => swarm.nameOf(k), at(k, out) { swarm.satAt(k, v).multiplyScalar(R); for (let c = 0; c < 3; c++) out[c] = (disp[d + c] - disp[c] + v.getComponent(c)) / U; return out; } }; },
    // the car or the teapot, shot
    shootOdd(o) { oddOn[o] = false; },
    get swarmActive() { return !!swarm?.active; },
    noSwarm() { if (!params.swarm) return; params.swarm = false; toggleSwarm(); refreshGui(); },   // (also one that is still loading)
    get painting() { return toPaint(); },
    remake, changes, setG, dateMs, setDate, setFocus, resetSim, resetParams, updateHud,
    get histories() { return (past ??= createHistoryView({ earth: bodies[EARTH], camera, LOW })); },
    twins, view, setView, get twin() { return !!twin; },      // see realities.js
    pristine, checkpoint, install, ghost, onDate: null,   // onDate: set by the page: another date has been set, which also ends a parallel universe
    // Take the camera, standing `rel` (layer units, from the Sun) away from the Sun, looking at the Sun
    take(rel) {
      owning = true; controls.enabled = true;
      if (odd >= 0) { odds[odd].label.classList.remove('focus'); odd = -1; params.focus = 'Sun'; }
      if (focus !== 0) { bodies[focus].label.classList.remove('focus'); focus = 0; params.focus = 'Sun'; bodies[0].label.classList.add('focus'); }
      pan.fill(0); flying = recentering = false;
      camera.position.copy(rel); controls.target.set(0, 0, 0); controls.update();
      for (let k = 0; k < 3; k++) origin[k] = disp[k];
      refreshGui();
    },
    release() { owning = false; controls.enabled = false; flying = recentering = false; [...bodies, ...odds].forEach((b) => { b.label.style.display = 'none'; }); },
    // the camera, relative to the Sun, in layer units; and the point it orbits (the focus), relative to the Sun
    // the Sun as it is drawn, for its glare in the picture: { at, R } in this layer's units, or null when there is none to see
    glare: () => (sim.alive[0] && sunShown > 0 && fadeNow > 0.3 && !effects.exploded ? { at: bodies[0].group.position, R: radiusOf(0) } : null),
    cameraFromSun: (out) => out.copy(camera.position).sub(sunPos.set(disp[0] - origin[0], disp[1] - origin[1], disp[2] - origin[2])),
    targetFromSun: (out) => out.set(origin[0] - disp[0], origin[1] - disp[1], origin[2] - disp[2]),
    // following the page's camera: its place relative to the Sun (layer units) and its orientation (layer axes)
    follow(rel, quat, fov, aspect) {
      camera.position.copy(rel); camera.quaternion.copy(quat);
      if (camera.fov !== fov || camera.aspect !== aspect) { camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix(); }
    },
    step, layout,
    get hold() { return hold; }, set hold(v) { hold = v; },
    // body i for src/surface/descent.js
    planetKey,
    planet: (i, more) => planetOf({ bake, b: bodies[i], key: planetKey(i), kind: kindOf(BODIES[i]), ...more }),
    pilot,
    get pilotEvent() { const e = pilotEvent; pilotEvent = null; return e; },
    // where the camera is (AU, layer axes, same origin as bodyAU), with bodies drawn enlarged taken back to true size
    truePosition(out) {
      if (pilot.state.on) return out.fromArray(pilot.position([0, 0, 0]));
      const f = owning ? target() : 0;
      for (let k = 0; k < 3; k++) out.setComponent(k, origin[k] + camera.position.getComponent(k) - (owning ? targetAt(k) : disp[k]));
      const d = out.length();
      if (d > 0) out.multiplyScalar(trueDistance(d, radiusOf(f), magOf(f)) / d / U);
      const p = f < N ? sim.pos : sim.tracers.pos, q = 3 * (f < N ? f : f - N);
      out.x += p[q]; out.y += p[q + 2]; out.z -= p[q + 1];
      return out;
    },
    // fly from where the camera is (rel: from the Sun, layer units; quat: layer axes; carry: see pilot.js)
    startPilot(rel, quat, carry) {
      owning = true; setPilot(true); computeDisplay();
      const P = [0, 0, 0]; for (let k = 0; k < 3; k++) P[k] = disp[k] / U + rel.getComponent(k) / U;
      pilot.enter(P, quat, carry);
    },
    // straight up from the surface of body i (up: unit vector, layer axes)
    takeoffFrom(i, up, km) { owning = true; setPilot(true); computeDisplay(); pilot.takeoff(i, up, km); },
    stopPilot() { pilot.leave(); setPilot(false); if (owning) { camera.position.set(0, 0, 3 * radiusOf(target()) || U); controls.target.set(0, 0, 0); } },
    // at a place next to body i (rel: AU from its centre, layer axes)
    placeShip(i, rel, quat, o) { owning = true; setPilot(true); computeDisplay(); pilot.place(i, rel, quat, o); },
    // the Moon's shadow: see eclipse.js. chaseShadow: the camera goes along with it
    eclipseSky, shadowNow, markEclipse, chaseShadow(on = true) { chase = on ? { up: null } : null; }, get chasing() { return !!chase; },
    // the clock alone goes on by so many seconds while someone stands on the ground (the globe is turned again on leaving)
    pass(seconds) { sim.advance(seconds / 86400); handleCollisions(); },
    mapped, waiting,      // the large maps of a world: a promise; are they on their way?
    settle,                // every globe turned to where it is at the current date, at once
    earthMaps,             // settled when the Earth's maps are there, or are known not to come
    // a laser shot from the ship: returns the body hit (or -1); the beam is drawn for a moment
    // body i is blown up (the Sun: the same unscientific explosion as when the Earth falls in)
    blowUp(i) {
      if (i === 0) {
        if (sim.massMult[0] === 0) return;
        effects.explode(); sunMultBeforeBoom = sim.massMult[0];
        sim.massMult[0] = 0; sim.updateMasses(); params.sunGravity = 0; refreshGui();
        return;
      }
      const moons = [];
      for (let m = 0; m < N; m++) if (sim.parent[m] === i && sim.alive[m]) moons.push(BODIES[m].name);
      effects.flash(i, Math.max(radiusOf(i) * 8, 1e-3));
      sim.destroy(i);
      bodies[i].label.style.display = 'none';
      return moons;
    },
    fireLaser() {
      const r = pilot.fire(), P = pilot.position([0, 0, 0]), f = pilot.forward(new THREE.Vector3());
      const len = r.body >= 0 ? r.dist - (bodies[r.body]?.radiusAU ?? 0) : 2 * Math.max(pilot.state.alt, 1e-6);
      const down = new THREE.Vector3(0, -1, 0).applyQuaternion(pilot.quat).multiplyScalar(4e-9 + 0.02 * Math.min(pilot.state.alt, 1e-4));
      beamFrom = [0, 1, 2].map((k) => P[k] + down.getComponent(k));
      beamTo = [0, 1, 2].map((k) => P[k] + f.getComponent(k) * len);
      beamAge = 0;
      return r.body;
    },
    // where a body is, and how big, relative to the ship (AU, layer axes) – for the landing and the sky
    bodyAU(i, out) { const p = i < N ? sim.pos : sim.tracers.pos; if (i >= N) i -= N; return out.set(p[3 * i], p[3 * i + 2], -p[3 * i + 1]); },
    radiusAU: (i) => (i < N ? bodies[i].radiusAU : ODDITIES[i - N].radiusKm / AU_KM),
    labels(show) { placeLabels(show); },
    discs,
    // the layer is not drawn: its streams' and the swarm's names must not stay frozen on screen
    hideLabels() { placeLabels(false); meteors.hideLabels(); swarm?.hideLabels(); },
    paint() {
      if (!marsLoad && pilot.state.on && (pilot.state.nearest === MARS || pilot.state.aim === MARS)) getMars();
      if (bakeQueue.length) paintNext();
      nearWorlds();
    },
    hudTick() { if (infoTick-- <= 0) { updateHud(); infoTick = 8; } },
    key(e) {
      if (swarm?.active && e.key === 'ArrowRight') swarm.stepSnapshot(1);
      else if (swarm?.active && e.key === 'ArrowLeft') swarm.stepSnapshot(-1);
      else if (e.key === ',') params.speedExp = Math.max(-2, params.speedExp - 0.15);
      else if (e.key === '.') params.speedExp = Math.min(3.3, params.speedExp + 0.15);
      else if (e.key === 'r' || e.key === 'R') resetSim();
      else return false;
      refreshGui();
      return true;
    },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
  };
  return api;
}
