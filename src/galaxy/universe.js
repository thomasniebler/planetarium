import { createModeExits } from './mode-exits.js';
import { createSettings } from './settings.js';
// The one page: from the moons of Jupiter out to the edge of the observable universe in one zoom.
//  - the Solar system (real gravity, orbits, meteor streams, satellites) is a layer drawn in its own precise units:
//    near the Sun it drives the camera, further out it follows (see "Solar system" below)
//  - the real sky of today: stars, nebulae, clusters, exoplanets, nearby galaxies, the Sloan galaxies
//  - the Local Group simulated over billions of years: Milky Way, Andromeda, Triangulum and the Magellanic Clouds
import { createTouch, forFingers } from '../touch.js';
import { createGamepad, forPad, padHelp } from '../gamepad.js';
import { helm } from '../solar/helm.js';
import { createShipView } from './ship-view.js';
import { COURSES, courseOf, clock as raceClock, verdict as raceVerdict, PENALTY, RING } from '../game/course.js';
import { fineFor } from '../surface/speedtrap.js';
import { SHIPS, chooseShip, nextShip, shipKind, shipNow as craftNow } from '../surface/gliders.js';
import { createPizza } from './pizza-view.js';
import { LAPSE as PIZZA_LAPSE } from './pizza.js';
import { createPhoton } from './photon-view.js';
import { aimGalaxy, createGalaxyBursts } from './galaxy-burst.js';
import { discoverWorlds } from '../world-discovery.js';
import { distanceText, planetName } from '../catalogue-search.js';
import { installCommands } from '../commands.js';
import { IDEAS, createIdeas, firstVisit } from '../ideas.js';
import { createGuide } from '../guide.js';
import { createGlassRun } from '../glass/run.js';
import { createChase, ECLIPSES } from './eclipse-chase.js';
import { openExperiment } from '../solar/experiment-panel.js';
import { createSunPanel } from '../solar/sun-panel.js';
import { END_GYR, START_GYR, TODAY_GYR } from '../solar/evolution.js';
import { createEarthBeacon } from './earth-beacon.js';
import { LIGHT_RANGE_LY } from './lightcone.js';
import { cameraPause, orbitOwner, novaYears, flightYears } from './clocks.js';
import { evidence } from './evidence.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { query, LOW, createRenderer, WORKERS, fpsMeter, glName, HIGH, LEAN, LEVEL, TOUCH, MISHAP, chooseLevel } from '../common/gfx.js';
import { keepWatch, tellMishap } from '../common/mishap.js';
import { createPerformance } from '../common/performance.js';
import { createPicture, HDR } from '../common/picture.js';
import { GALAXIES, Halos, initialHalos, buildStars, m31Velocity } from './lgmodel.js';
import { KMS } from './units.js';
import { Pool, sliceArrays } from './pool.js';
import { particleMaterial, pointScale } from './points.js';
import { createRealSky } from './realsky.js';
import { createEarthView } from './earthview.js';
import { createShip } from './spaceship.js';
import { createPace } from './pace.js';
import { relUniforms } from './relativity.js';
import { createSupernova } from './supernova.js';
import { createExoplanets } from './exoplanets.js';
import { createCosmos } from './cosmos.js';
import { createBackstage, TEAR_NAME } from '../workshop/backstage.js';
import { createDeepView } from './deepview.js';
import { assumeDistance, bestWorld } from './deepfield.js';
import { pickPoint, projector } from './picking.js';
import { createPickCard, originOf } from './pick-card.js';
import { ageGyr, temperatureK, epoch, blackBodyRGB } from './cosmology.js';
import { createBlackHole, SGR_A, hoverDilation, shadowAngle } from './blackhole.js';
import { lookback, travelYears, brightnessWords } from './timetravel.js';
import { createSound, PULSARS } from './sound.js';
import { createMusic } from '../music/player.js';
import { MUSIC, licenceUrl } from '../music/tracks.js';
import { createCollision } from '../nbody/collision.js';
import { createPhobosPanel } from './phobos-panel.js';
import { createCatPanel } from './cat-panel.js';
import { createProgress } from '../game/progress.js';
import { fastest } from '../game/skim.js';
import { createExpedition, legCost, liftCost } from '../game/expedition.js';
import { createExpeditionPanel } from '../game/expedition-panel.js';
import { createEmpire } from '../game/empire.js';
import { createEmpirePanel } from '../game/empire-panel.js';
import { createDepartures, listOf } from '../game/departures.js';
import { crownWorlds } from '../solar/crown.js';
import { createLanderPanel } from '../game/lander-panel.js';
import { verdict } from '../game/words.js';
import { createVR } from './vr.js';
import { SUN_SCENE, PC_LY, LY_KPC, sceneToEq, eqToScene, aberrateView, eqDir, solarToScene, apparentMag, EQ2SCENE } from './skymath.js';
import { createSolarSystem, U as SOLAR_U } from '../solar/system.js';
import { entryOf, isOutdated, walkAddress, watchParts } from '../outdated.js';
import { daylightAt, solarSpec } from '../solar/landing.js';
import { roundTo, roundToDay } from '../solar/approach.js';
import { siteLatLon } from '../solar/site.js';
import { from as readyFrom, waitAt } from '../surface/descent-limits.js';
import { invertRows, heightAbove } from '../surface/frame.js';
import { PIECE } from '../surface/tube.js';
import { loadPlace, placeAt, placeNear, placeInReach, placeStart, offsetFrom, pointAt, loadHouses, loadShapes, loadGardens, PLACES } from '../earth/data.js';
import { createExoLayer } from '../solar/exolayer.js';
import { cityWorlds, worldOf } from './exoworlds.js';
import { inventSystem } from './starsystems.js';
import { BODIES, untouched } from '../bodies.js';
import { WORLDS } from '../solar/worlds.js';
import { createGalaxyViews } from './galaxyviews.js';
import { createSStars } from './sstars.js';
import { createStarViews } from './starviews.js';
import { cruiseLimit, glideStep, sweep } from './journey.js';
import { createGravityPanel } from './gravitypanel.js';
import { beltText, beltsOf } from './debris.js';
import { luminosity, starMass } from './starsystems.js';
import * as gravity from './gravity.js';
import { createMilkyWayDetail } from './mwdetail.js';
import { createApi } from '../api.js';
import { createLateral, standingIn } from './lateral.js';
import { createRealities } from '../solar/realities-panel.js';
import { createHistoryPanel } from './history-panel.js';
import { createTerraformPanel } from './terraform-panel.js';
import { marsIn, newsBetween, kindIn } from '../solar/terraform.js';
import { createEncounter } from './encounter.js';
import { createSilence } from './silence-panel.js';
import { createAntisolar } from './antisolar-panel.js';
import { loadBand } from './antisolar.js';
import { loadSites } from './local-signals.js';
import { createMinds } from '../surface/minds.js';
import { peopleOf } from '../surface/peoples.js';
import { createVisitors } from '../net/visitors.js';
import { PLAIN, isPlain, tell as tellChanges } from '../net/fork.js';
import { EMOTES } from '../net/emotes.js';
import { readInvitation, beside, roomOf, liveKey } from '../net/place.js';
import { describe, wayTo, canLocate, canPursue, findWay, resolveWay } from '../net/whereabouts.js';
import { createAsking, createPursuit } from '../net/pursuit.js';
import { createMap } from '../net/map.js';
import { createMates, SEEN as MATE_SEEN } from './mates.js';
import { createVoice, CONSENT } from '../surface/voice.js';
import { daysAt } from '../solar/spin.js';
import { ODDITIES, oddityIndex } from '../solar/oddities.js';
import { rockAt, rockIndex, starRock } from '../solar/belts.js';

const QUALITY = Number(query.get('n') ?? (LOW ? 0.35 : 1));
// The page opens at the planets, unless the link asks for something out in the galaxy (old Local Group links carry ?lg).
const SOLAR_NAMES = { has: (name) => BODIES.some((b) => b.name === name) || oddityIndex(name ?? '') >= 0 || rockIndex(name ?? '') >= 0 }; // also the car and the teapot, and the dots of the belts
// Other visitors: private for now, only with the key from an invitation. It is taken out of the address, so that a link to anything else does not pass it on
const meetKey = liveKey(query, () => window.localStorage);
if (query.get('live')) { const l = new URL(location.href); l.searchParams.set('live', ''); history.replaceState(history.state, '', l); }
const FAR_START = query.has('lg') || ['from', 'earth', 'look', 'ship', 'web', 'rewind', 'hole', 'pizza', 'boom', 'throw', 't', 'horizon', 'vt', 'collision'].some((k) => query.has(k))
  || (query.has('focus') && !SOLAR_NAMES.has(query.get('focus')));
const NG = GALAXIES.length;
const iMW = 0, iM31 = 1;
const M31V = m31Velocity(GALAXIES);
const KPC_MLY = 3261.56 / 1e6; // million light-years per kpc

const params = {
  beaconExp: 0,
  evidence: true,
  friction: true, mwMass: 1, m31Mass: 1, gravity: 1, thrown: null,
  m31Tangential: Number(query.get('vt') ?? Math.round(M31V.tangential)),
  // The page opens on today, standing still, because that is the one moment the real sky is known for.
  speedExp: Number((FAR_START && query.get('speed')) || 2),
  paused: query.has('paused') || (FAR_START && !(query.has('run') || query.has('t') || query.has('speed'))),
  focus: 'Local Group', goto: '–', constellation: '–',
  brightness: 0.7, paths: true, labels: true, map: true, sound: false, music: true, musicVolume: 1,
  constellations: true, photos: true, milkyway: true, exo: true, web: true, south: true, surveyZ: 0.25,
  rewind: 0, // 0 = today … 1 = the Big Bang (log scale in redshift)
  lightTime: query.get('light') !== '0', novaExp: -1.6, disk: query.get('disk') !== '0',
  restart: () => { params.thrown = null; if (params.rewind > 0 || rewinding) setRewind(0); start(); },
};
// "View from Earth": shared with earthview.js
const sight = {
  on: false, home: null, // home: the star whose sky is shown instead of Earth's
  horizon: query.has('horizon'),
  lat: Number(query.get('lat') ?? 49.7878), lon: Number(query.get('lon') ?? 9.9361), // Würzburg, as in the meteor sky chart
  ms: query.has('time') && !Number.isNaN(Date.parse(query.get('time'))) ? Date.parse(query.get('time')) : Date.now(), rate: 1,
};
// Spaceship: shared with spaceship.js. Time-lapse in Earth years per second of watching (10^x).
const craft = { on: false, local: false, /* false | 'sun' | 'exo' */ drive: 'cruise', lapseExp: 0, relativity: true, thrustG: 1, fov: 45,
  cruiseLimit: (pos, target, boost) => cruiseKpc(pos, target, boost) }; // local: among the planets
const LAPSE_MIN = -9; // 10^-7.5 years per second is real time; below that, slow motion (for the black hole)
const FOCI = ['–', 'Local Group', ...GALAXIES.map((g) => g.name)];
// A selection of the real objects for the "Go to" menu; every label in the scene can be clicked as well.
const GOTO = ['–', 'Sun', 'Alpha Centauri', 'Proxima Centauri', "Barnard's Star", 'Sirius', 'Procyon', 'Vega', 'Altair', 'Arcturus', 'Capella',
  'Aldebaran', 'Betelgeuse', 'Rigel', 'Antares', 'Polaris', 'Deneb', 'Canopus',
  'Crab Pulsar', 'Vela Pulsar', 'PSR B1919+21 (the first pulsar)', 'TRAPPIST-1', 'Kepler-186', 'Kepler-452', 'TOI-700', 'Kepler-90',
  'Pleiades (M45)', 'Hyades', 'Orion Nebula (M42)', 'Horsehead Nebula', 'Pillars of Creation', 'Eagle Nebula (M16)', 'Lagoon Nebula (M8)',
  'Trifid Nebula (M20)', 'Omega Nebula (M17)', 'Carina Nebula', 'Crab Nebula (M1)', 'Helix Nebula', 'Ring Nebula (M57)',
  'Butterfly Nebula (NGC 6302)', 'Bubble Nebula (NGC 7635)', 'Westerlund 2', 'Cygnus X-1 (black hole)', 'Sagittarius A* (Galactic centre)',
  'Omega Centauri', '47 Tucanae', 'M13 (Hercules Cluster)', 'Tarantula Nebula (30 Doradus)', 'Sagittarius Dwarf', 'Fornax Dwarf',
  "Barnard's Galaxy (NGC 6822)", 'M32', 'IC 10', 'M81', 'Centaurus A (NGC 5128)',
  'Virgo Cluster', 'Coma Cluster', 'Perseus Cluster', 'Boötes Void', 'Sloan Great Wall'];
const FLY = { 'Local Group': 1100, 'Milky Way': 110, 'Andromeda (M31)': 160, 'Triangulum (M33)': 45, 'Large Magellanic Cloud': 35, 'Small Magellanic Cloud': 25 };

// --- renderer --------------------------------------------------------------------------------
const renderer = createRenderer({ antialias: !LOW, logDepth: true });
// the HDR picture of the space views (?picture=0: straight to the screen, for comparison)
const picture = LOW || query.get('picture') === '0' || !renderer.extensions.has('EXT_color_buffer_float') ? null : createPicture(renderer, { samples: HIGH || (TOUCH && !LEAN) ? 4 : 2 });
const glareV = new THREE.Vector3();
// where a star stands on the screen and how large it is, for the glare (picture.js)
function glareOf(g, cam) {
  if (!g) return null;
  const d = glareV.copy(g.at).sub(cam.position).length(); glareV.copy(g.at).applyMatrix4(cam.matrixWorldInverse);
  const front = glareV.z < 0; glareV.applyMatrix4(cam.projectionMatrix);
  return { x: glareV.x * 0.5 + 0.5, y: glareV.y * 0.5 + 0.5, r: g.R / Math.max(d, g.R) / Math.tan(cam.fov * Math.PI / 360) / 2, front };
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 1e8);
camera.position.set(-500, 650, 1050);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.zoomSpeed = 2;
controls.minDistance = 2e-5; const FARTHEST = 4.5e7; controls.maxDistance = FARTHEST; // a fiftieth of a parsec … 45 Gpc, three times the observable universe

// aType = galaxy * 3 + (0 disk, 1 bulge, 2 stellar halo)
const STYLE = /* glsl */ `
  void style(float type, float seed, float val, out vec3 col, out float inten, out float size, out float cap){
    float g = floor(type / 3.0 + 0.01), k = type - 3.0 * g;
    cap = 3.0;
    if (k < 0.5) {
      vec3 young = g > 1.5 ? vec3(0.62, 0.76, 1.0) : vec3(0.75, 0.84, 1.0);
      col = mix(vec3(1.0, 0.9, 0.78), young, seed * seed); size = 0.22; inten = val;
    } else if (k < 1.5) {
      col = mix(vec3(1.0, 0.76, 0.45), vec3(1.0, 0.88, 0.7), seed); size = 0.18; inten = val;
    } else {
      col = vec3(1.0, 0.78, 0.6); size = 0.3; inten = val * 0.6;
    }
  }`;
const rel = relUniforms(); // how fast the camera moves: shared by every shader in the scene
const starMat = particleMaterial(STYLE, { types: 3 * NG, rel });

// --- galaxy centres: labels, glow, paths -----------------------------------------------------------
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d'), gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.08)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const labelRoot = document.getElementById('labels');
const bursts = createGalaxyBursts(scene, glowTex, LOW);
const beacon = createEarthBeacon(scene, rel);
const galaxyVisibility = name => bursts.visibility(name);
let shipView = null, showShip = true, galaxyWeapon = false;
const flightControls = document.getElementById('flight-controls');
const PATH = 700, PATH_DT = 10; // points, Myr between points
const gal = GALAXIES.map((g, i) => {
  const el = document.createElement('div');
  el.className = 'label'; el.innerHTML = `<i style="background:${g.color}"></i>${g.name}`;
  el.addEventListener('click', () => { setFocus(g.name); showPick({ name: g.name }); });
  labelRoot.appendChild(el);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: g.color, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
  glow.renderOrder = 2; scene.add(glow);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((PATH + 1) * 3), 3));
  const col = new Float32Array((PATH + 1) * 3), c = new THREE.Color(g.color);
  for (let k = 0; k <= PATH; k++) { const f = Math.pow(1 - k / PATH, 1.2) * 0.55; col.set([c.r * f, c.g * f, c.b * f], 3 * k); }
  pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const path = new THREE.Line(pg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  path.frustumCulled = false; path.renderOrder = 1; scene.add(path);
  return { def: g, i, el, glow, path, buf: new Float32Array(PATH * 3), head: 0, count: 0, lastT: -1e9, pos: new THREE.Vector3(), lum: Math.pow(g.lum / 1e11, 0.3) };
});

// --- simulation ------------------------------------------------------------------------------------
let pool, S, points, posArr, valArr, ready = false, halo = null, events = [], watch;
const loadingEl = document.getElementById('loading');

async function start() {
  collision.stop();      // (back to today)
  ready = false;
  mw?.restart(); mwWanted = 0;
  loadingEl.textContent = 'Placing galaxies…';
  loadingEl.classList.remove('done');
  const H = new Halos(GALAXIES, { friction: params.friction });
  H.setMassMult(iMW, params.mwMass); H.setMassMult(iM31, params.m31Mass);
  initialHalos(H, GALAXIES, { m31Tangential: params.m31Tangential, m31Radial: params.thrown });
  // it is today at once, not only when the stars stand there: until then the page would hide the planets again from whoever goes there
  halo = { pos: H.pos.slice(), vel: H.vel.slice(), t: 0 };
  gal.forEach((b) => { b.count = 0; b.head = 0; b.lastT = -1e9; b.pos.set(H.pos[3 * b.i], H.pos[3 * b.i + 2], -H.pos[3 * b.i + 1]); });
  await new Promise((r) => setTimeout(r, 30));
  S = buildStars(H, GALAXIES, QUALITY);
  posArr = new Float32Array(3 * S.n); valArr = new Float32Array(S.n);
  copyPos(0, S.pos); valArr.set(S.val);
  if (points) { scene.remove(points); points.geometry.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aVal', new THREE.BufferAttribute(valArr, 1));
  g.setAttribute('aType', new THREE.BufferAttribute(Float32Array.from(S.gal, (gi, i) => gi * 3 + S.type[i]), 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(S.seed, 1));
  points = new THREE.Points(g, starMat); points.frustumCulled = false;
  scene.add(points);
  if (!start.placed && FAR_START) { // first view: look at the Milky Way–Andromeda line from the side, a little from above
    start.placed = true;
    const d = new THREE.Vector3().subVectors(gal[iM31].pos.set(H.pos[3], H.pos[5], -H.pos[4]), gal[iMW].pos.set(H.pos[0], H.pos[2], -H.pos[1]));
    const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
    camera.position.copy(side.multiplyScalar(-1).add(new THREE.Vector3(0, 0.45, 0)).setLength(Number(query.get('dist') ?? 1100)));
  }
  events = []; watch = { prev: Infinity, falling: false, mergedSince: null, lmcPrev: Infinity, lmcFalling: false, lmcDone: false };

  pool?.terminate();
  pool = new Pool(() => new Worker(new URL('./lg.worker.js', import.meta.url), { type: 'module' }), WORKERS, S.n);
  await pool.init((k, a, b) => [{
    cmd: 'init', friction: params.friction, massMult: Array.from(H.massMult),
    halos: { pos: H.pos, vel: H.vel },
    slice: sliceArrays({ pos: S.pos, vel: S.vel, val: S.val }, a, b, { pos: 3, vel: 3 }),
  }]);
  if (params.gravity !== 1) push();
  ready = true;
  loadingEl.classList.add('done');
  if (query.has('t') && !start.jumped) { start.jumped = true; pool.step(Number(query.get('t')), onSlice, onAll); } // ?t=4500: jump ahead (Myr)
}

function copyPos(a, pos) {
  for (let i = 0, m = pos.length / 3; i < m; i++) {
    const o = 3 * (a + i);
    posArr[o] = pos[3 * i]; posArr[o + 1] = pos[3 * i + 2]; posArr[o + 2] = -pos[3 * i + 1];
  }
}
const onSlice = (a, pos) => copyPos(a, pos);
function onAll(data) {
  if (!ready) return;      // (a step of the run before)
  points.geometry.attributes.position.needsUpdate = true;
  if (!collision.ready) { moved({ pos: data.halos.pos, vel: data.halos.vel, t: data.t }); watchEvents(); }
}
// the galaxies' centres are somewhere else now
function moved(to) {
  halo = to;
  gal.forEach((b) => {
    const p = halo.pos, i = b.i;
    b.pos.set(p[3 * i], p[3 * i + 2], -p[3 * i + 1]);
    if (halo.t - b.lastT >= PATH_DT) {
      b.buf.set([b.pos.x, b.pos.y, b.pos.z], b.head * 3);
      b.head = (b.head + 1) % PATH; b.count = Math.min(b.count + 1, PATH); b.lastT = halo.t;
    }
  });
}

const sep = (i, j) => {
  const p = halo.pos;
  return Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);
};
const relSpeed = (i, j) => {
  const v = halo.vel;
  return Math.hypot(v[3 * i] - v[3 * j], v[3 * i + 1] - v[3 * j + 1], v[3 * i + 2] - v[3 * j + 2]) / KMS;
};
const fmtT = (t) => (t >= 1000 ? `${(t / 1000).toFixed(2)} billion years` : `${t.toFixed(0)} million years`);
function watchEvents() {
  const d = sep(iMW, iM31), t = halo.t;
  if (watch.falling && d > watch.prev + 0.5 && watch.prev < 400 && !watch.mergedSince)
    events.push(`+${fmtT(t)}: Milky Way and Andromeda pass each other ${(watch.prev * KPC_MLY * 1000).toFixed(0)} thousand light-years apart`);
  if (Math.abs(d - watch.prev) > 0.5) { watch.falling = d < watch.prev; watch.prev = d; }
  if (d < 12) {
    if (watch.mergedSince === null) watch.mergedSince = t;
    else if (t - watch.mergedSince > 400 && !watch.merged) { watch.merged = true; events.push(`+${fmtT(t)}: the two have merged into one elliptical galaxy`); }
  } else if (!watch.merged) watch.mergedSince = null;
  const dl = sep(iMW, 3);
  if (!watch.lmcDone && dl < 6) {
    watch.lmcSince ??= t;
    if (t - watch.lmcSince > 300) { watch.lmcDone = true; events.push(`+${fmtT(t)}: the Large Magellanic Cloud has been swallowed by the Milky Way`); }
  } else if (!watch.lmcDone) watch.lmcSince = null;
}

// --- the real sky (catalogues, today) and the view from Earth -----------------------------------------
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SUNV = new THREE.Vector3(...SUN_SCENE), sunWorld = new THREE.Vector3(...SUN_SCENE);
let exo = null, planetLabels = [], cosmos = null, rewinding = 0;
const REWIND_MAX = 3.7; // log10(1 + z) at the end of the slider: z = 5,000, well behind the microwave background
const redshift = () => Math.pow(10, REWIND_MAX * params.rewind) - 1;
const pastFade = () => 1 - smooth(0.005, 0.06, redshift());       // what we know of stars and nearby galaxies holds for today only
const todayFade = () => (1 - smooth(0.02, 0.25, halo?.t ?? 0)) * pastFade();
let galViews = null, starViews = null, sStars = null, sLabels = [], sky = null, realFocus = null, flyDir = null, earthInfo = null, boom = null, sgr = null, holeInfo = null, fellAt = 0;
const hole = createBlackHole({ scene, rel, low: LOW }), holeWorld = new THREE.Vector3();
const sound = createSound();
let pulsars = [];
// a voice between the stars, a radio in the rover (src/music). What begins is named: the licences ask for it, and one wants to know
const music = createMusic({ say: (t, station) => { toast(station ? (t ? `${station.name}: ${t.title}, ${t.by}` : `${station.name}: ${station.says}`) : `♪ ${t.title}, ${t.by}`, 5); emitApi('music', { title: t?.title ?? null, by: t?.by ?? null, station: station?.id ?? null }); } });
const musicCredits = () => `<p>Music: ${MUSIC.map((t) => `<a href="${t.source}" target="_blank" rel="noopener">${t.title}</a>, ${t.by}, <a href="${licenceUrl(t.licence)}" target="_blank" rel="noopener">${t.licence}</a>`).join(' · ')}. Trimmed, levelled and encoded again.</p>`;
const playMusic = () => music.set(params.sound && params.music);
// how much there is to listen to besides: a pulsar in focus or close by comes before the music
let pulsarNear = 0;
const musicFrame = (now) => music.update({ space: !onSurface && !bench, quiet: params.sound && !onSurface ? pulsarNear * 2 : 0, rover: (onSurface && surface?.active && surface.radio) || null }, now);
function nextStation() { if (!params.sound || !params.music) { toast('The radio is silent as long as the sound or the music is off.', 4); return; } music.tune('next'); }
function setSound(on) { params.sound = on; sound.set(on); playMusic(); refreshGui(); if (on) toast(`Sound on${params.music ? ', with music' : ''}. Space itself is silent: you hear the ship’s engine, and pulsars as a radio telescope plays them.`, 7); }
const SGR_NAME = 'Sagittarius A* (Galactic centre)', RS = SGR_A.rsKpc;
const earth = createEarthView({ camera, dom: renderer.domElement, scene, state: sight });
const ship = createShip({ camera, dom: renderer.domElement, state: craft });
const skyReady = createRealSky({ scene, camera, labelRoot, low: LOW, rel, onPick: (it) => { setFocus(it.name); if (it.kind !== 'mark' && it.kind !== 'planet') showPick(realFocus?.name === it.name ? realFocus : it); } })
  .then((s) => { sky = s; boom = createSupernova({ group: s.group, rel }); sgr = s.find(SGR_NAME); fillCredits();
    if (sgr) sStars = createSStars({ scene, sgr });
    starViews = createStarViews({ scene, sky: s, low: LOW });
    cosmos = createCosmos({ scene, sky: s, rel, low: LOW }); cosmos.choose({ south: params.south, maxZ: params.surveyZ });
    s.addItems([backstage.item(sceneToEq)], ' (invented)');
    s.lookFurther = deepItem; s.hideField = (name, on) => deep?.hide(name, on);
    pulsars = PULSARS.map(([name, ra, dec, pc, period, note], k) => ({ kind: 'dso', name, local: eqDir(ra, dec).map((x) => x * pc), distPc: pc, prio: 30 + k, type: 'Pulsar (a spinning neutron star)',
      note: `${note} Switch on the sound (M) to hear it turn.`, period, col: [0.7, 1.0, 0.9] }));
    s.addItems(pulsars, ' (pulsar)');
    createGalaxyViews({ sky: s, rel }).then((g) => { galViews = g; }).catch((e) => console.error('galaxy photos failed to load', e))
      .then(() => { deep = createDeepView({ scene, sky: s, cosmos, rel, low: LOW, high: HIGH }); });      // (after the photos: it needs to know how each disc lies)
    // the planets belong to the catalogue: wait for them, so that their names can be found from the first moment
    return createExoplanets({ scene, sky: s, rel, sunPlanets: false }).then((x) => { exo = x; fillCredits(); }).catch((e) => console.error('exoplanets failed to load', e)); })
  .catch((e) => { console.error('real sky failed to load', e); });

// The real sky is known for today only: before showing it, go back to today and hold time.
function ensureToday() {
  if (!solar.owns) pause.release();      // (held by the page, not by hand: back home the planets run on)
  params.rewind = 0; rewinding = 0;
  if (halo && halo.t > 0.02 && ready) start();
  collision.stop();      // (one that is still being put together has not moved the time yet)
}
const lookFov = (it) => (it.photo ? Math.max(0.1, (it.photo.fov[1] / 60) * 1.6) : it.kind === 'con' ? 55 : it.kind === 'dso' ? Math.max(1, (it.angular / 60) * 3)
  : it.kind === 'glob' ? 2 : it.kind === 'gal' ? 6 : Math.min(earth.view.fov, 40));
const unitOf = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

// home: a star to stand at instead of the Sun ("the sky from Vega"); only its place matters
function setEarth(on, home = null) {
  endViews();
  landing = visiting = null;
  if (on === sight.on && home === sight.home) return;
  if (on) {
    if (!sky) { skyReady.then(() => sky && setEarth(true, home)); return; }
    solar.stopAging(); releaseSolar();
    if (craft.on) setShip(false);
    if (sight.on) setEarth(false);
    ensureToday();
    const from = home ? home.local : [0, 0, 0], target = realFocus && realFocus !== home && !(realFocus.isSun && !home) ? realFocus : null;
    const d = target ? unitOf(target.local.map((x, k) => x - from[k]))
      : home ? unitOf(home.local.map((x) => -x)) // from another star: start by looking back at the Sun
        : sceneToEq(tmpA.subVectors(controls.target, camera.position).normalize().toArray());
    sight.on = true; sight.home = home; controls.enabled = false; flyTo = null; flyDir = null;
    if (home) { realFocus = sky.find('Sun'); sky.setStarMag(home, 99); } // the star underfoot is not part of its own sky
    earth.reset(); earth.lookAt(d, target ? lookFov(target) : 60, true);
  } else {
    // back into space: behind the Sun (or the star we stood at), still looking the same way
    const d = tmpA.fromArray(eqToScene(earth.direction())).normalize(), home0 = sight.home;
    if (home0) sky.setStarMag(home0, null);
    sight.on = false; sight.home = null; earth.leave(); controls.enabled = true;
    camera.fov = 45; camera.up.set(0, 1, 0);
    realFocus = home0 ?? sky.find('Sun'); params.goto = GOTO.includes(realFocus.name) ? realFocus.name : '–'; params.focus = '–';
    sky.world(realFocus, tmpB);
    // from Earth: out above the planets (the Solar system takes over and flies in); from another star: back off from it
    const back = home0 ? sky.flight(home0).dist : solar.params && fadeNow > 0.5 ? 1000 * AU_KPC : 0.004;
    controls.target.copy(tmpB); camera.position.copy(tmpB).addScaledVector(d, -back);
    lastFocus.copy(tmpB); flyTo = home0 || back === 0.004 ? null : back; flyDir = null;
  }
  showMode();
}
let landing = null;     // the landing that is waiting for its maps
// "Stand here": the sky as seen from the selected star
function standHere() {
  const it = realFocus;
  if (!it || (it.kind !== 'star' && it.kind !== 'exo') || it.isSun) { toast('Select a star first (click its name), then stand there to see its sky.'); return; }
  setEarth(true, it);
}
function showMode() {
  const mode = onSurface ? 'walk' : sight.on ? 'earth' : craft.on ? 'ship' : 'space';
  flightControls.hidden = mode !== 'ship';
  document.body.classList.toggle('earth', sight.on); document.body.classList.toggle('ship', craft.on);
  modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  helpEl.textContent = { earth: HELP_EARTH, ship: craft.local ? HELP_LOCAL : HELP_SHIP, space: HELP_SPACE, walk: '' }[mode];
  refreshGui();
}
const outdated = () => isOutdated(entryOf(document.head.innerHTML), () => fetch(location.pathname, { cache: 'no-store' }).then((r) => r.text()));
watchParts({ outdated, say: (text, seconds) => toast(text, seconds) });
// "On foot" with the ground not loaded yet. A tab from before the last update cannot get it any more: the new page can, and starts there
function walkFromHere() {
  if (!surface) {
    toast('Down to Würzburg. The ground is still loading, which takes a moment the first time.', 25);
    readySurface().catch(async () => { if (await outdated()) location.assign(walkAddress(location.href)); });
  }
  startOnEarth();
}
const setMode = (mode) => {
  if (backstage.inside) backstage.leave();
  landing = visiting = null;
  if (mode === 'ship' && onSurface && surface?.active && surface.descent.canFly) { surface.takeoff(true); return; }
  const w = leaveSurface();
  if (mode === 'walk') { if (w) landOn(w.body, w.u, w.layer); else walkFromHere(); return; }
  if (w) resumeShipAt(w);
  if (mode === 'earth') setEarth(true); else if (mode === 'ship') setShip(true); else { setEarth(false); setShip(false); }
};

// The spaceship takes over the camera where it is. The world stays at today while flying.
// near: it has just been put among the planets, however far out the last picture was
function setShip(on, near = false) {
  endViews();
  landing = visiting = null;   // whoever goes elsewhere while the maps are still loading does not want to land any more
  if (on === craft.on) return;
  if (on) {
    solar.stopAging();
    if (sight.on) setEarth(false);
    craft.on = true; course = null; cruiseFrom.copy(camera.position); controls.enabled = false; flyTo = null; flyDir = null;
    // among the planets the Solar system flies the ship (true sizes, cruise drive); further out the interstellar one
    if (near || (fadeNow > 0.5 && camera.position.distanceTo(sunWorld) / AU_KPC < TAKE)) enterLocalShip();
    else { leftSystem = false; releaseSolar(); ensureToday(); ship.enter(camera.position, camera.quaternion); }
  } else if (craft.local === 'exo') {
    endTrip(); course = null; leaveExoShip(false); craft.on = false; ship.leave(); controls.enabled = true;
    const ahead = 1e-6; controls.target.copy(camera.position).add(ship.forward(tmpA).multiplyScalar(ahead)); camera.up.set(0, 1, 0);
  } else if (craft.local) {
    endTrip(); course = null; solar.stopPilot(); craft.local = false; craft.on = false; controls.enabled = false;
  } else {
    // hand the camera back to the orbit controls, looking at a point ahead
    endTrip(); course = null; craft.on = false; ship.leave(); controls.enabled = true; rel.uBeta.value = 0;
    const ahead = Math.max(0.002, Math.min(300, 0.3 * camera.position.distanceTo(sunWorld)));
    controls.target.copy(camera.position).add(ship.forward(tmpA).multiplyScalar(ahead));
    camera.fov = 45; camera.up.set(0, 1, 0);
    realFocus = null; params.focus = '–'; params.goto = '–'; params.constellation = '–';
    focusPoint(lastFocus); flyTo = null; flyDir = null;
  }
  showMode();
}

// the ship among the planets, from where the camera is now
function enterLocalShip() {
  tmpA.subVectors(camera.position, sunWorld).applyQuaternion(SOLAR_QI).multiplyScalar(SOLAR_U / AU_KPC);
  tmpQ.copy(SOLAR_QI).multiply(camera.quaternion);
  if (!solar.owns) solar.take(tmpA);
  const arriving = craft.on && !craft.local && shipInfo, home = course?.it?.isSun || course === null;
  solar.startPilot(tmpA, tmpQ, arriving ? carryIn() : undefined);
  if (arriving) for (const k of ship.keys) solar.pilot.keys.add(k);
  if (craft.on) ship.leave();
  craft.on = true; craft.local = 'sun';
  if (!home) farCourse();
  else if (arriving && course) { // on course for the Sun, or for one of its planets
    const i = trip?.body ? solar.indexOf(trip.body) : 0;
    solar.pilot.aimAt(i, trip ? holdAt(i) : 0); course = null;
  } controls.enabled = false; flyTo = null; flyDir = null; pendingPlanet = null;
  rel.uBeta.value = 0; shipInfo = null;
  pause.resume();
  showClock(); showMode();
}
// out of the planets' reach: the interstellar ship takes over, standing still where the camera is
function leaveLocalShip() {
  followSolar();
  const pos = camera.position.clone(), st = solar.pilot.state, carry = { throttle: st.throttle, speed: st.speed * AU_KPC }, far = !!st.far, keys = [...solar.pilot.keys];
  const goal = realFocus;
  solar.stopPilot(); craft.local = false;
  releaseSolar(true);
  intoTheOpen(pos, carry, far, keys);
  if (far && course?.it) { realFocus = goal; params.goto = GOTO.includes(goal?.name) ? goal.name : '–'; }
  if (!trip) toast('Leaving the Solar system. The same drive takes you to the stars: click a name to set course. G changes to a drive that keeps to the speed of light.', 8);
  showMode();
}

// The planets of another star: arriving within TAKE of a star with known planets, the ship is handed to a layer that
// draws that system up close (exolayer.js); out past RELEASE the interstellar ship takes it back.
let exoLayer = null, exoHost = null;
const exoWorld = new THREE.Vector3();
const LL = () => (craft.local === 'exo' ? exoLayer : solar);
const bodyName = (i) => (craft.local === 'exo' || onSurface?.layer === 'exo' ? exoLayer.name(i) : (BODIES[i] ?? ODDITIES[i - BODIES.length]).name);
// index of a name in the system the ship is in, and whether it is there
const localIndex = (name) => (craft.local === 'sun' ? solar.indexOf(name) : LL().sim.index.get(name)), localAlive = (i) => (craft.local === 'sun' ? solar.alive(i) : !!LL().sim.alive[i]);
// Every star has planets: the known ones where there are any, invented ones (starsystems.js) everywhere else.
const inventedHosts = new Map(); // stars outside the item list (unnamed catalogue stars, Gaia stars), by key
function giveSystem(it, s) { it.teff ??= s.T; it.system = inventSystem({ key: s.key, name: it.name, absMag: s.absMag, T: s.T }); return it; }
// Everything shown as a point has a home here: invented stars in other galaxies, galaxies of the survey, and stars with a
// direction but no distance (deepfield.js, deepview.js). By name: the item, or undefined
let deep = null, pickCard = null;
function deepItem(name) {
  const rock = rockIndex(name); if (rock >= 0) return rockItem(rock);
  const n = /^star\s*#?\s*(\d+)$/i.exec(name.trim());
  if (n) return sky && Number(n[1]) >= sky.counts.withDistance && Number(n[1]) < sky.counts.stars ? hostOfFar(Number(n[1])) : undefined;
  const found = deep?.find(name); if (!found && /^6dFGS/i.test(name.trim())) cosmos?.whenNamed(() => { const box = document.querySelector('#commands[open] input'); if (box) box.dispatchEvent(new Event('input', { bubbles: true })); });      // (not loaded yet: the search asks again)
  if (found?.star) return hostOfStar(found.star);
  if (found?.item) { if (!sky.items.includes(found.item)) sky.addItems([found.item], ' (galaxy)'); return found.item; }
}
// One of the small bodies in the belts and the comet cloud, or a satellite of the swarm: an item for the card and for a course.
// Its place is asked for anew each time, for it moves. (layer axes, AU) → (equatorial, parsecs)
const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => sceneToEq(solarToScene(v)).map((x) => x / 206264.806));
const toEqPc = (v, out = [0, 0, 0]) => { const [x, y, z] = v; for (let k = 0; k < 3; k++) out[k] = AXES[0][k] * x + AXES[1][k] * y + AXES[2][k] * z; return out; };
const smallItems = new Map();
function rockItem(id) {
  const r = rockAt(id); if (!smallItems.has(r.name)) smallItems.set(r.name, { kind: 'rock', name: r.name, type: `${r.type}, ${Math.round(2 * r.radiusKm)} km across`, prio: 900, get distPc() { return Math.hypot(...this.local); },
    get local() { const i = solar.indexOf(r.name); return toEqPc(i > 0 && solar.alive(i) ? solar.bodyAU(i, new THREE.Vector3()).sub(solar.bodyAU(0, new THREE.Vector3())).toArray() : solar.rockPlace(id, [0, 0, 0])); } });
  return smallItems.get(r.name);
}
const satItem = (k, s) => ({ kind: 'sat', name: 'Satellite', title: s.nameOf(k), sat: k, type: 'Satellite of the swarm experiment', distPc: 0, get local() { const now = solar.satellites(); return k < now.n ? toEqPc(now.at(k, [0, 0, 0])) : null; } });
// whoever wants to go there first has to have it there
const seat = (name) => {
  if (rockIndex(name) >= 0) solar.seatRock(name);
  else if (name === 'Satellite') { if (!solar.alive(solar.indexOf(name))) solar.seatSat(0); }      // (any one will do for whoever names none)
  else { const r = craft.local === 'exo' && starRock(name); if (r && r.star.toLowerCase() === exoHost.name.toLowerCase()) exoLayer.seatRock(r.id); }
};
// the same round another star, while one is there: exoLayer's axes are the page's own
function exoRockItem(id) {
  const host = exoHost, r = exoLayer.rock(id), v = new THREE.Vector3(); if (!smallItems.has(r.name)) smallItems.set(r.name, { kind: 'rock', host, name: r.name, type: `${r.type}, ${Math.round(2 * r.radiusKm)} km across`, prio: 900, get distPc() { return Math.hypot(...this.local); },
    get local() { return exoHost === host && exoLayer.active ? sceneToEq(exoLayer.rockPlace(id, v).toArray()).map((x, k) => host.local[k] + x / 206264.806) : host.local; } });
  return smallItems.get(r.name);
}
// a star too far away for its parallax to be measured: its distance is assumed from its colour and brightness
function hostOfFar(i) {
  const { absMag, T, local } = sky.starInfo(i), d = Math.hypot(...local), mag = apparentMag(absMag, d), to = assumeDistance(mag, T, i);
  return hostOfStar({ key: `far${i}`, title: `Star ${i}`, assumed: true, local: local.map((x) => (x / d) * to), absMag: mag - 5 * Math.log10(to / 10), T });
}
const starName = (s) => (s.title || s.field ? s.title ?? s.name : s.index !== undefined ? `Star ${s.index}` : `Gaia star ${s.deep}`);
function hostOfStar(s) {
  const named = s.index !== undefined ? sky.starItem(s.index) : null;
  if (named) return named.system ? named : giveSystem(named, s);
  let it = inventedHosts.get(s.key);
  if (!it) {
    it = { kind: 'star', index: s.index, name: starName(s), local: s.local, absMag: s.absMag, teff: s.T, distPc: Math.hypot(...s.local), prio: 0 };
    if (s.field || s.assumed) { it.island = s.island; it.assumed = s.assumed; it.name = s.title ?? s.name; }
    inventedHosts.set(s.key, giveSystem(it, s));
    // (close enough to see its planets, though never so close that 64 bits run out: far from the Sun places are coarser)
    if (s.field || s.assumed) it.flightPc = Math.max(2.8 * Math.max(...it.system.planets.map((p) => p[1]), 0.05) / 206264.806, 1.1e-13 * it.distPc);
    sky.addItems([it], ' (star)'); // now it can be found by name and flown to
  }
  return it;
}
// the worlds with life around a star (invented or known): aliens on living worlds, sages on city worlds
const NO_CITIES = new Set();
let knownCities = null;
function livingWorlds(sys) {
  const cities = visitCities();      // (none yet while the planets are still loading: that must not be kept)
  return sys.planets.filter((p) => p[1]).map((p) => worldOf(sys, p, cities)).filter((w) => w.kind === 'city' || w.life.aliens > 0)
    .map((w) => ({ planet: w.name, kind: w.kind, aliens: w.life.aliens, sages: w.life.wise }));
}
// the nearest star (from the camera) with a living world – known planets first in line as well, as they come
function findLife() {
  if (!sky) return null;
  const c = sky.state.camLocal, dist = (h) => Math.hypot(h.local[0] - c[0], h.local[1] - c[1], h.local[2] - c[2]);
  for (let r = 15; r <= 2000; r *= 3) {
    // the drawn stars, and the hosts of known planets that are not in the star catalogue
    const cands = [...sky.starsWithin(c, r), ...(deep?.within(c, r) ?? []), ...(exo?.hosts ?? []).filter((h) => h.index === undefined && !h.isSun && dist(h) < r).map((h) => ({ host: h, dPc: dist(h) }))]
      .sort((a, b) => a.dPc - b.dPc);
    for (const s of cands) {
      if (s.dPc < 1e-4) continue; // the star we are at
      const named = s.host ?? (s.index !== undefined ? sky.starItem(s.index) : null);
      if (named?.isSun) continue;
      // test without keeping anything: only the star chosen becomes a host
      const sys = named?.system ?? inventSystem({ key: s.key, name: named?.name ?? starName(s), absMag: s.absMag, T: s.T });
      if (!livingWorlds(sys).length) continue;
      const it = named?.system ? named : named ? giveSystem(named, s) : hostOfStar(s);
      return { it, worlds: livingWorlds(it.system), distLy: s.dPc * 3.26156 };
    }
  }
  return null;
}
function goToLife() {
  const f = findLife();
  if (!f) { toast('No life found within 6,500 light-years of here.'); return null; }
  if (craft.on) setShip(false);
  setFocus(f.it.name);
  toast(`Nearest life from here: ${f.it.name}, ${f.distLy < 10 ? f.distLy.toFixed(1) : Math.round(f.distLy)} light-years away – ${f.worlds.map((w) => `${w.planet} (${w.kind === 'city' ? `a city world, home of ${peopleOf({ name: w.planet }).name}` : `${w.aliens} kinds of aliens`})`).join(', ')}. When you arrive, press F to take the ship and fly down.`, 14);
  return { star: f.it.name, distLy: f.distLy, worlds: f.worlds };
}
// a star picked to look at (Go to, a click): without known planets it gets its invented ones
function ensureSystem(it) {
  if (!it || it.system || it.isSun || it.kind !== 'star' || it.index === undefined || !sky) return;
  giveSystem(it, { key: `hip${it.index}`, ...sky.starInfo(it.index) });
}
function nearestKnown(maxPc = Infinity) { // among the stars with known planets
  const c = sky.state.camLocal;
  let host = null, dPc = maxPc;
  for (const h of exo.hosts) {
    if (h.isSun) continue;
    const d = Math.hypot(h.local[0] - c[0], h.local[1] - c[1], h.local[2] - c[2]);
    if (d < dPc) { host = h; dPc = d; }
  }
  return host && { host, local: host.local, dPc };
}
function nearestHost() {
  if (!exo || !sky) return null;
  const c = sky.state.camLocal, take = TAKE / 206264.806, known = nearestKnown(take);
  if (known) return known.host;
  const s = sky.nearestStar(c, take) ?? (deep?.nearest?.dPc < take ? deep.nearest.star : null);
  return s ? hostOfStar(s) : null;
}
// between the systems, at the speed the planets' pilot had
function intoTheOpen(pos, carry, onCourse, keys) {
  ship.enter(pos, camera.quaternion, craft.drive === 'cruise' ? carry : undefined);
  for (const k of keys) ship.keys.add(k);
  cruiseFrom.copy(pos); starCheck = 0; leftSystem = true;
  if (onCourse && course) ship.aimAt(course.at); else course = null;
}
// the drive's state on arrival, for the planets' pilot: whatever the drive was, the cruise drive slows down from there
function carryIn() {
  const c = craft.drive === 'cruise';
  return { throttle: c ? ship.ship.throttle : shipInfo.lyPerSecond > 0 ? 1 : 0, speed: c ? ship.ship.speed / AU_KPC : shipInfo.lyPerSecond * LY_KPC / AU_KPC };
}

// --- on course -------------------------------------------------------------------------------------------
// course: where the nose points, when that lies outside the system the ship is in: { it (catalogue item or null), at(out) }.
// trip: the autopilot (J, or planetarium.travel): full throttle to a target and stop in front of it. It ends when the ship
// arrives, or as soon as somebody else steers or brakes.
let course = null, trip = null, trips = 0, starCheck = 0, starNear = null, viewFov = 45;
const cruiseFrom = new THREE.Vector3(), prevPos = new THREE.Vector3();
const starWorld = new THREE.Vector3(), courseV = new THREE.Vector3();
let leftSystem = false;          // set out from a system at cruiseFrom: by hand, too, the ship gathers speed as it gets away
// steered by hand, the stars round the ship set the pace: see pace.js (the Sun is not among the sky's own)
let hostPlaces = null;
const SUN_PLACE = [new Float32Array(3), 1];
const pace = createPace(() => {
  if (exo && !hostPlaces) hostPlaces = Float32Array.from(exo.hosts.filter((h) => !h.isSun).flatMap((h) => h.local));
  return [...sky.starPlaces(), SUN_PLACE, ...(hostPlaces ? [[hostPlaces, hostPlaces.length / 3]] : [])];
});
let around = null, deepPace = Infinity; // what pace.js and deepview.js say, from this picture
function lookAround(dt) {
  if (!sky) { around = null; return; }
  const dir = sceneToEq(ship.forward(starWorld).multiplyScalar(ship.ship.speed < 0 ? -1 : 1).toArray()); // (backwards, too)
  const boost = ship.keys.has('ShiftLeft') || ship.keys.has('ShiftRight');
  around = pace.look(camPc(), dir, boost);
  // a star that only now appears, dead ahead, does not stop the ship at once (flying up to one, the drive slows by 8 per second at most)
  const now = deep ? deep.pace(dir, boost) : Infinity;
  deepPace = deepPace < Infinity ? Math.max(now, deepPace * Math.exp(-10 * dt)) : now;
}
// the speed limit between the systems (kpc/s): see journey.js
function cruiseKpc(pos, target, boost) {
  if (pizza.flying) return pizza.limit(boost);
  let near = around ? (target ? around.nearest : Math.min(around.spacing, around.ahead)) / 1000 : pos.distanceTo(sunWorld), floor = 0;
  if (leftSystem && !target) near = Math.min(near, pos.distanceTo(cruiseFrom) + TAKE * AU_KPC);
  near = Math.min(near, deepPace / 1000);      // (inside other galaxies, and between them)
  if (sgr) {
    const d = pos.distanceTo(sky.world(sgr, starWorld)) - RS;
    if (d < near) { near = Math.max(d, 0); floor = 0.02 * RS; } // the last bit to the horizon can be crossed
  }
  const tear = backstage.pace(pos); if (tear && tear.near < near) { near = tear.near; floor = tear.floor; }      // (the canvas at the edge of the universe can be flown through)
  return cruiseLimit({ near, from: pos.distanceTo(cruiseFrom) + TAKE * AU_KPC, target: target ? pos.distanceTo(target) : null, hold: course ? holdKpc() : 0, boost, floor });
}
// how far in front of a target outside any system to stop (kpc); stars are taken over by their own system before that
function holdKpc() {
  const it = course.it; if (course.hunt) return BEHIND;
  if (it === sgr) return trip ? 30 * RS : 0; // steering by hand, nothing stops you at the horizon
  if (it?.isSun || it?.system) return 0;
  if (it) return sky.flight(it).dist;
  return FLY[course.name] ?? 200;
}
// how far from the centre of body i (0: the star) of the system around the ship to stop (AU)
function holdAt(i) {
  const L = LL();
  if (i > 0) return L.radiusAU(i) * (i < L.sim.n ? 4 : 5);
  return craft.local === 'exo' ? Math.max(10 * L.radiusAU(0), 2.5 * Math.max(0, ...exoHost.system.planets.map((p) => p[1] ?? 0))) : 12;
}
// the course as the planets' pilot needs it: AU, in the axes of the system the ship is in
function farCourse() {
  const exoHere = craft.local === 'exo';
  LL().pilot.aimFar((out) => {
    course.at(courseV).sub(exoHere ? sky.world(exoHost, exoWorld) : sunWorld).divideScalar(AU_KPC);
    if (!exoHere) { courseV.applyQuaternion(SOLAR_QI); solar.bodyAU(0, starWorld); courseV.add(starWorld); }
    return courseV.toArray(out);
  });
}
function setCourse(name, it) {
  course = { name, it, at: it ? (v) => sky.world(it, v) : (v) => galaxyPoint(name, v) };
  if (craft.local) farCourse(); else ship.aimAt(course.at);
}
function galaxyPoint(name, v) {
  const k = GALAXIES.findIndex((g) => g.name === name);
  return k >= 0 ? v.copy(gal[k].pos) : v.addVectors(gal[iMW].pos, gal[iM31].pos).multiplyScalar(0.5);
}
// bound: where visit() leads to, from the first word to the ground; that is more than one trip (to the star, and down from there)
let bound = null, bounds = 0;
const asking = createAsking();      // a flight that waits for an answer from the meeting point: X or a hand on the stick calls it off
function endTrip(arrived = false) {
  const ended = trip, left = arrived ? null : bound; trip = null; if (!arrived) asking.drop(); if (left) bound = null;
  if (!arrived && (ended || left)) emitApi('interrupted', { name: (left ?? ended).name, ...(ended && { trip: ended.id }), ...(left && { visit: left.id }) });
  if (craft.local && LL()?.pilot) LL().pilot.state.hold = 0;
}
function setThrottle(v) { if (craft.local) LL().pilot.state.throttle = v; else ship.ship.throttle = v; }
// Fly to a star, a planet or moon, the black hole, a nebula, a galaxy – from anywhere to anywhere, without a cut.
function travel(name) {
  if (onSurface || vr.state.presenting || !sky) return false;
  visiting = null; seat(name); let body = null, it = null;
  const gone = craft.local === 'exo' ? -1 : solar.indexOf(name) ?? -1;
  if (gone > 0 && !solar.alive(gone)) { toast(name === 'Satellite' ? 'Switch on the satellite swarm first.' : `${name} is not there just now.`); return false; }
  const local = craft.local ? localIndex(name) : undefined, solarName = SOLAR_NAMES.has(name) && name !== 'Sun';
  if (local === undefined) {
    if (solarName) { body = name; it = sky.find('Sun'); }
    else if (!GALAXIES.some((g) => g.name === name) && name !== 'Local Group') { it = sky.find(name); if (!it || it.kind === 'con') return false; }
  }
  if (!craft.on) {
    ensureToday(); setShip(true);
    if (!craft.on) return false;
  }
  const here = craft.local ? (craft.local === 'exo' && it === exoHost ? 0 : localIndex(body ?? name)) : undefined;
  endTrip();
  trip = { id: ++trips, name: it && !body ? it.name : name, body };
  if (here !== undefined && localAlive(here)) { course = null; LL().pilot.aimAt(here, holdAt(here)); }
  else {
    if (craft.drive !== 'cruise') setDrive('cruise'); // also from among the planets: it is needed once the ship is out
    ensureSystem(it); setCourse(it ? it.name : name, it); if (it) realFocus = it; else realFocus = null; params.focus = it ? '–' : name; params.goto = it && GOTO.includes(it.name) ? it.name : '–';
  }
  setThrottle(1);
  toast(`On course for ${trip.name}. The ship speeds up as it leaves and slows down as it arrives. Steer or press X to take over.`, 7);
  refreshGui();
  return trip.id;
}
// --- landing on anything -----------------------------------------------------------------------------------
// visit(name): from wherever one is to a planet of that star, or of a star in that cluster, nebula or galaxy, and down to
// the ground. Whoever steers, or picks something else, ends it.
let visiting = null;
const visitCities = () => (exo ? (knownCities ??= cityWorlds(exo.hosts.map((h) => h.system))) : NO_CITIES);
// → { id, name, system, body }, for whoever waits for the landing (api.js); without a body: { id, trip }, nobody lands there
const bind = (name, system, body) => (bound = { id: ++bounds, name, ...(body ? { system, body } : { trip: trip?.id }) });
async function visit(name, wish = null) {      // wish: which of its worlds
  if (name === TEAR_NAME) { const going = !!travel(name); if (going) toast('To the edge of the universe. Nobody lands there, but the sky has a tear one can fly through.', 9); return going && bind(name); }
  if (onSurface) { toast('Take off first: only the ship can go there.'); return null; }
  if (vr.state.presenting || !sky || !exo || !deep) return false;
  seat(name);
  if (SOLAR_NAMES.has(name) || name === 'Sun') {
    const body = name === 'Sun' ? 'Earth' : name, i = solar.indexOf(body);
    return landHere('sun', body) && bind(name, 'Sun', i > 0 && i < solar.sim.n ? body : null);
  }
  const token = visiting = { name }, small = sky.find(name) ? null : starRock(name);      // (a small body of another star: to the star first)
  let it = sky.find(small ? small.star : name) ?? null;
  if ((!it && /^(SDSS |6dFGS)/i.test(name)) || it?.kind === 'web') {
    toast('Looking it up in the galaxy survey…', 8);
    await (/^SDSS /i.test(name) || !params.south && !/^6dFGS/i.test(name) ? cosmos.ensure() : cosmos.all());
    if (visiting !== token || onSurface) return null;      // (somebody has gone elsewhere meanwhile)
    it ??= sky.find(name) ?? null;
  }
  if (it?.kind === 'con') it = null;      // (a constellation is no place, but Andromeda is also a galaxy)
  const isle = it ? null : deep.galaxyNamed(name);
  if (!it && !isle) { visiting = null; return false; }
  let star = it?.kind === 'star' || it?.kind === 'exo' ? it : null;
  if (!star) { const s = deep.gate(it ?? { island: isle }); star = s && hostOfStar(s); }
  if (star) ensureSystem(star);
  const world = !star ? null : small ? { name: `${star.name} rock ${small.id + 1}` } : (wish && star.system?.planets?.some((p) => `${star.system.name} ${p[0]}` === wish) ? { name: wish } : null) ?? bestWorld(star.system, visitCities());
  if (!world) { visiting = null; toast(`${name} has no planet that anybody could find.`); return false; }
  Object.assign(token, { star, world: world.name, title: it?.name ?? isle.name });
  if (craft.local === 'exo' && exoHost === star) return landHere('exo', world.name) && bind(name, star.name, world.name);
  if (!travel(star.name)) { visiting = null; return false; }
  token.trip = trip.id; visiting = token; const to = bind(name, star.name, world.name);
  toast(star.name === token.title ? `To ${star.name}, and down to ${world.name}. Steer or press X to take over.`
    : `To ${token.title}: a star in it is ${star.name}, with ${world.name} to land on${star.island ? ' (both invented)' : ''}. Steer or press X to take over.`, 10);
  return to;
}
// down to a planet of the system one is in (the Sun's: fly there first if need be)
// onward: as the second half of a visit, which is no interruption
function landHere(layer, name, onward = false) {
  visiting = null;
  if (layer === 'sun') {
    const i = solar.indexOf(name);
    if (!(i > 0) || i >= solar.sim.n) return !!travel(name);
    if (craft.local === 'sun') { endTrip(onward); course = null; solar.pilot.aimAt(i); solar.pilot.state.throttle = 1; return true; }
    if (!travel(name)) return false;
    visiting = { solar: name, trip: trip.id };
    return true;
  }
  seat(name); const i = exoLayer.sim.index.get(name);
  if (i === undefined) return false; daySide = i;
  endTrip(onward); course = null;
  exoLayer.pilot.aimAt(i); exoLayer.pilot.state.throttle = 1;
  toast(`Down to ${name}.`, 5);
  return true;
}
function visitFrame() {
  const v = visiting;
  if (!v?.trip) return;
  if (v.star ? craft.local === 'exo' && exoHost === v.star : craft.local === 'sun') { landHere(v.star ? 'exo' : 'sun', v.world ?? v.solar, true); return; }
  if (trip?.id !== v.trip) visiting = null;
}
// --- pointing at a dot --------------------------------------------------------------------------------------
pickCard = createPickCard({
  root: document.getElementById('pick'), ring: document.getElementById('pick-ring'),
  fly(it) { if (it.kind === 'sat' && !solar.seatSat(it.sat)) return; if (craft.on) travel(it.name); else setFocus(it.name, it.local ? it : null); },
  land: (it) => { visit(it.name); },
});
const galaxyAt = new THREE.Vector3(), dotShift = new THREE.Vector3(), mwShift = new THREE.Vector3(), ringAt = [0, 0];
function showPick(it) {
  if (!it || it.kind === 'con' || it.isSun || onSurface) { pickCard.hide(); return; }
  if (it.local) sky.world(it, galaxyAt); else galaxyPoint(it.name, galaxyAt);
  const kind = it.kind === 'star' || it.kind === 'exo' ? 'Star' : it.type ?? 'Galaxy';
  pickCard.show(it, { what: `${kind} · ${distanceText(galaxyAt.distanceTo(camera.position) / AU_KPC)} from here`,
    tag: it.local ? originOf(it) : { kind: 'mixed', text: 'Place and size measured. Its single stars and planets are invented' }, lands: it.kind !== 'sat' });
}
const screenOf = () => projector({ view: camera.matrixWorldInverse.elements, projection: camera.projectionMatrix.elements, width: innerWidth, height: innerHeight, beta: rel.uBeta.value });
const camPc = () => sceneToEq(tmpA.subVectors(camera.position, sunWorld).toArray()).map((x) => x * 1000);
// the thing under the pointer, as an item of the catalogue, or null
function pickAt(x, y, reach = 9) {
  if (!sky || !deep || onSurface || collision.on) return null;
  const inSpace = !sight.on;
  if (inSpace) {      // a planet in front of it
    const discs = craft.local === 'exo' ? exoLayer.discs([]) : solar.discs ? solar.discs([]) : [];
    if (discs.some((d) => Math.hypot(x - d[0], y - d[1]) < d[2])) return null;
  }
  const limit = sky.state.limit ?? 6.5, cam = camPc();
  const items = sky.items.filter((it) => ['dso', 'glob', 'gal'].includes(it.kind) || (it.kind === 'exo' && params.exo));
  const sources = [...sky.starSources(limit), { n: items.length, at: (i, q) => { const l = items[i].local; q[0] = l[0]; q[1] = l[1]; q[2] = l[2]; }, cost: () => 1, item: (i) => items[i] }];
  if (inSpace) sources.push(...dotsOfSun(), ...dotsOfStar());
  if (inSpace) sources.push(...deep.sources(limit), ...(cosmos?.sources() ?? []), ...dotsOfGalaxies());
  const hit = pickPoint({ sources, project: screenOf(), cam, x, y, reach });
  if (!hit) return null;
  const { src, i } = hit;
  if (src.item) return src.item(i);
  if (src.rock) return rockItem(src.rock(i));
  if (src.index) return hostOfStar(sky.starRecord(src.index(i)));
  if (src.deep) return hostOfStar(sky.starRecord(src.deep(i), true));
  if (src.far) return hostOfFar(src.far(i));
  if (src.star) return hostOfStar(src.star(i));
  if (src.key || src.galaxy) return deepItem(src.key ? src.key(i) : src.galaxy(i).key) ?? null;
  const p = [0, 0, 0];
  src.at(i, p);
  return hostOfStar(deep.starAt(p));      // one of the simulated dots: a star at that place
}
// the belts, the comet cloud and the satellites round the Earth
function dotsOfStar() {
  if (craft.local !== 'exo' || !exoLayer.active) return [];
  const v = [0, 0, 0], r = exoLayer.rocks(), h = exoHost.local;
  return [{ n: r.n, item: (i) => exoRockItem(r.id(i)), at(i, q) { r.at(i, v); const e = sceneToEq(v); for (let k = 0; k < 3; k++) q[k] = h[k] + e[k] / 206264.806; }, cost(i) { const l = r.light(i); return l < 0.08 ? null : 4 - 2 * Math.min(1, l); } }];
}
function dotsOfSun() {
  const dAU = camera.position.distanceTo(sunWorld) / AU_KPC; if (!solarWasShown || dAU > 2e5) return [];
  const v = [0, 0, 0], r = solar.rocks(dAU), s = solar.satellites();
  return [{ n: r.n, rock: r.id, at(i, q) { r.at(i, v); toEqPc(v, q); }, cost(i) { const l = r.light(i); return l < 0.08 ? null : 4 - 2 * Math.min(1, l); } },      // (behind the stars, of which there are fewer)
    { n: s.n, item: (i) => satItem(i, s), at(i, q) { s.at(i, v); toEqPc(v, q); }, cost: () => -4 }];
}
// the dots the simulated galaxies are made of (each stands for millions of stars)
function dotsOfGalaxies() {
  const out = [];
  const add = (arr, n, shift, shown) => out.push({ n, cost: (i) => (shown(i) ? 3 : null), at(i, q) {
    const x = arr[3 * i] + shift.x, y = arr[3 * i + 1] + shift.y, z = arr[3 * i + 2] + shift.z;
    for (let k = 0; k < 3; k++) q[k] = 1000 * (EQ2SCENE[0][k] * x + EQ2SCENE[1][k] * y + EQ2SCENE[2][k] * z);
  } });
  if (points?.visible) { const show = starMat.uniforms.uShow.value; add(posArr, S.n, dotShift.copy(sunWorld).negate(), (i) => show[3 * S.gal[i] + S.type[i]] > 0.3); }
  const m = mw?.dots;
  if (m) add(m.pos, m.n, mwShift.copy(gal[iMW].pos).sub(sunWorld), () => true);
  return out;
}
function pickFrame() {
  const it = pickCard.item;
  if (!it) return;
  if (it.kind === 'sat' && !it.local) { pickCard.hide(); return; }
  const l = it.local ?? sceneToEq(galaxyPoint(it.name, galaxyAt).sub(sunWorld).toArray()).map((x) => x * 1000), cam = camPc();
  pickCard.mark(screenOf()(l[0] - cam[0], l[1] - cam[1], l[2] - cam[2], ringAt) ? ringAt : null);
}
// a click or a tap that did not drag anything
{
  let down = null;
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', (e) => { down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; });
  dom.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    if (!d || !e.isPrimary || e.timeStamp - d.t > 400 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > (e.pointerType === 'mouse' ? 4 : 8)) return;
    if (onSurface || frontier || bench || tank || backstage.inside || vr.state.presenting || byHand.flying || solar.billiards?.on) return;
    const finger = e.pointerType !== 'mouse';
    if (antisolar.on) { antisolar.pick(e.clientX, e.clientY, finger ? 26 : 14); return; }
    const nearLabel = (el) => { const r = el.getBoundingClientRect(); return r.width && Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)) < 16; };
    if (finger && [...labelRoot.children].some(nearLabel)) return;      // (a name was meant: touch.js)
    const it = pickAt(e.clientX, e.clientY, finger ? 22 : 9);
    if (it) { showPick(it); emitApi('pick', { name: it.name }); } else pickCard.hide();
  });
}
function arrive() {
  const { name, id } = trip; if (chasing?.trip === id) chasing.there = performance.now();
  endTrip(true); setThrottle(0); if (bound?.trip === id) bound = null;
  if (!craft.local) { ship.stop(); toast(name === SGR_NAME ? 'Hovering 30 Schwarzschild radii from Sagittarius A*. Watch the gravity as you go closer: W, slowly.' : `Arrived at ${name}.`, 9); }
  emitApi('arrive', { name, trip: id });
}
function tripFrame() {
  if (craft.on) asking.steered(craft.local ? LL().pilot.state : ship.ship);
  if (course && craft.on && !(craft.local ? LL().pilot.state.far : ship.aiming)) course = null; // steered away by hand
  if (!trip) {      // a visit goes on without one, down to the ground: until somebody steers, or leaves
    const st = bound?.body && !visiting && !surface?.descent.landing ? LL()?.pilot.state : null;
    if (st && (!craft.local || (st.aim < 0 && !st.far && st.hands < 0.3))) endTrip();
    return;
  }
  if (!craft.on) { endTrip(); return; }
  if (craft.local) {
    const st = LL().pilot.state;
    if (st.aim < 0 && !st.far || st.throttle <= 0) { endTrip(); return; }
    if (st.far && st.gap) {
      const P = LL().pilot.position([0, 0, 0]), B = st.far([0, 0, 0]);
      if (Math.hypot(B[0] - P[0], B[1] - P[1], B[2] - P[2]) < st.gap * 1.2) { const { name } = trip; arrive(); LL().pilot.aimFar(null); toast(`You are flying next to ${name}.`, 6); }
    }
    if (st.aim >= 0) {
      const P = LL().pilot.position([0, 0, 0]), B = LL().bodyAU(st.aim, tmpA);
      if (st.hold && Math.hypot(B.x - P[0], B.y - P[1], B.z - P[2]) < st.hold * 1.03) arrive();
    }
  } else if (!ship.aiming || ship.ship.throttle <= 0 || craft.drive !== 'cruise') endTrip();
  else if (course.hunt) return;      // (nobody arrives at a ship that flies on: chase() looks after it)
  else if (!(course.it?.isSun || course.it?.system)) {
    const hold = holdKpc();
    if (course.at(tmpA).distanceTo(camera.position) < hold * 1.03) arrive();
  }
}
function setDrive(d) {
  ship.setDrive(d);
  // next to the black hole a year per second would be over before it began: light crosses one Schwarzschild radius in 0.8 s
  if (d !== 'cruise' && (holeInfo?.r ?? Infinity) < 3e4) craft.lapseExp = Math.log10(SGR_A.rsLightSeconds / 3.15576e7 / 0.8);
}

// The layer with another star's system, from the moment it can matter: the star the ship or the camera is heading for, or
// one that happens to be near. The camera drives it (exolayer.js, follow) until the ship is among the planets.
const PREVIEW = 2e5, PASSING = 8000; // AU
let exoAhead = null;
function readyExo() { return (exoLayer ??= createExoLayer({ renderer, labelRoot, LOW, cities: cityWorlds(exo.hosts.map((h) => h.system)) })); }
function dropAhead() {
  if (!exoAhead) return;
  if (craft.local !== 'exo') { if (!craft.on) exo.setTime(exoAhead, exoLayer.t); exoLayer.clear(); }
  sky.setStarMag(exoAhead, boom?.nova.item === exoAhead ? 99 : null);
  exoAhead = null;
}
function followAhead(dt, show) {
  if (craft.local === 'exo') { exoAhead = null; return false; }
  const near = (h, d) => h?.system && !h.isSun && sky.world(h, exoWorld).distanceTo(camera.position) / AU_KPC < d;
  let want = null;
  if (show && exo && sky) {
    const goal = craft.on ? course?.it : realFocus;
    if (near(goal, PREVIEW)) want = goal;
    else if (craft.on && passing && near(passing, PASSING)) want = passing;
  }
  if (want !== exoAhead) {
    dropAhead();
    if (want) { readyExo().build(want, exo.state.active === want.name ? exo.state.t : daysAt()); exoAhead = want; }
  }
  if (!exoAhead) return false;
  sky.world(exoAhead, exoWorld);
  exoLayer.follow(tmpA.subVectors(camera.position, exoWorld).divideScalar(AU_KPC), camera.quaternion, camera.fov, dt, !craft.on && exo.state.active === exoAhead.name ? exo.state.t : null);
  return true;
}
let passing = null; // the star system the ship is flying past

function enterExoShip(host, from = null) {
  readyExo();
  if (exoLayer.it !== host) exoLayer.build(host, exo.state.active === host.name ? exo.state.t : daysAt());
  const arriving = !from && craft.on && !craft.local && shipInfo, here = !course || course.it === host;
  exoHost = host; sky.world(host, exoWorld); sky.setStarMag(host, 99);
  if (from) exoLayer.takeoffFrom(from.body, from.up, 2);
  else exoLayer.startPilot(tmpA.subVectors(camera.position, exoWorld).divideScalar(AU_KPC), camera.quaternion, arriving ? carryIn() : undefined);
  if (arriving) for (const k of ship.keys) exoLayer.pilot.keys.add(k);
  if (craft.on && !craft.local) ship.leave();
  craft.on = true; craft.local = 'exo'; controls.enabled = false; flyTo = null; flyDir = null; shipInfo = null; rel.uBeta.value = 0; exoAhead = null;
  if (here) { realFocus = host; if (arriving && course) exoLayer.pilot.aimAt(0, trip ? holdAt(0) : 0); course = null; } else farCourse();
  const sys = host.system, worlds = exoLayer.sim.defs.slice(1).filter((d) => !d.rock).map((d) => d.world);
  const cityHere = worlds.filter((w) => w.kind === 'city').map((w) => w.name), lifeHere = worlds.filter((w) => w.kind !== 'city' && w.life.aliens > 0).map((w) => w.name);
  const belts = exoLayer.belts.filter((b) => b.kind !== 'cloud'), extra = ` Belts: ${belts.map(beltText).join('; ')}. Moons, where there are any, are invented.`;
  const n = sys.planets.length, what = `${n} ${sys.invented ? 'invented' : 'known'} planet${n === 1 ? '' : 's'}`;
  const life = `${cityHere.length ? ` City world${cityHere.length > 1 ? 's' : ''} (${cityHere.map((n) => `${n}, home of ${peopleOf({ name: n }).name}`).join('; ')}).` : ''}${lifeHere.length ? ` Alive with aliens: ${lifeHere.join(', ')}.` : ''}`;
  if (!from && here) toast(n ? `Reaching ${host.name}: ${what}, drawn at their true sizes.${extra}${life} Click a name to turn towards it; fly down to land. ${sys.invented ? '(No planets are known around this star: these are made up from its type, the same on every visit.)' : '(Their surfaces are invented: nobody knows what they look like.)'}`
    : `Arrived at ${host.name}. It has no planets${sys.invented ? ' (in this made-up universe; nothing is known about real ones here)' : ''}. Fly on to another star.`, 14);
  showMode(); emitApi('system', { star: host.name });
}
function leaveExoShip(toShip = true) {
  if (craft.local !== 'exo') return;
  followExo();
  const st = exoLayer.pilot.state, carry = { throttle: st.throttle, speed: st.speed * AU_KPC }, far = !!st.far, keys = [...exoLayer.pilot.keys];
  exo.setTime(exoHost, exoLayer.t);
  exoLayer.stopPilot(); exoLayer.hideLabels(); exoLayer.clear();
  if (exoHost) sky.setStarMag(exoHost, boom?.nova.item === exoHost ? 99 : null);
  exoHost = null; craft.local = false;
  if (toShip) { intoTheOpen(camera.position, carry, far, keys); if (!trip) toast('Leaving the system. Click a name to set course for the next one.'); }
  showMode(); emitApi('system', { star: null });
}
// the page's camera, from the layer's: the layer's axes are the scene's, centred on the star
function followExo() {
  sky.world(exoHost, exoWorld);
  exoLayer.shipFromStar(tmpA);
  camera.position.copy(exoWorld).addScaledVector(tmpA, AU_KPC);
  camera.quaternion.copy(exoLayer.camera.quaternion);
  camera.fov = viewFov; camera.near = 1e-13; camera.far = 1e8; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}

// --- the black hole in the Galactic centre ---------------------------------------------------------
// Puts the ship 30 Schwarzschild radii from Sagittarius A*, a little above the plane of its disc, at once: for links
// (?hole) and for the new ship after a fall. The way there without a cut is travel(SGR_NAME).
function visitHole(radii = 30) {
  if (!sky || !sgr) return;
  setShip(true);
  sky.world(sgr, holeWorld);
  const N = hole.mesh.material.uniforms.uDiskN.value, side = tmpA.set(0, 0, 1).cross(N).normalize();
  const dir = tmpB.copy(side).multiplyScalar(Math.cos(0.14)).addScaledVector(N, Math.sin(0.14));
  const pos = tmpC.copy(holeWorld).addScaledVector(dir, radii * RS);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, holeWorld, N));
  endTrip(); course = null; ship.enter(pos, q); setDrive('cruise'); cruiseFrom.copy(pos); starCheck = 0;
  realFocus = sgr; params.goto = SGR_NAME; fellAt = 0;
  refreshGui();
}

// --- the universe at large, and its past ---------------------------------------------------------------
// Flies out until `kpc` lie between the camera and the Sun, which is the centre of everything we have surveyed.
function zoomOut(kpc) {
  setEarth(false); setShip(false);
  cosmos?.ensure();
  setFocus('Milky Way'); // at these scales the Sun and the Milky Way are one point
  flyTo = kpc; flyDir = null;
}
function setRewind(v, play = 0) {
  if (v > 0 || play) { setEarth(false); setShip(false); params.paused = true; if (halo && halo.t > 0.02 && ready) start(); cosmos?.ensure(); }
  params.rewind = Math.max(0, Math.min(1, v)); rewinding = play;
  if (play && camera.position.distanceTo(sunWorld) < 3e5) { setFocus('Milky Way'); flyTo = 1.2e6; flyDir = null; params.rewind = v; rewinding = play; } // step back to see it
  refreshGui();
}

// --- supernova on demand ---------------------------------------------------------------------------
function explode() {
  if (!boom || !realFocus || realFocus.kind !== 'star') { toast('Select a star first: click its name or find one with Search.'); return; }
  if (realFocus.distPc > 1e5) { toast('Too far out: supernovae go off in the Milky Way only.'); return; }
  unexplode();
  boom.ignite(realFocus);
}
function unexplode() {
  if (boom?.nova.item) sky.setStarMag(boom.nova.item, null);
  boom?.reset(); flashEl.style.opacity = 0;
}
let touch = null, pad = null;   // the controls for fingers and for a game controller, once the page is up
let toastUntil = 0, toastText = '';
const hint = (text) => (pad?.on ? forPad(text) : touch?.on ? forFingers(text) : text);
function toast(text, seconds = 5) { toastText = hint(text); toastUntil = performance.now() + seconds * 1000; }

// --- camera focus --------------------------------------------------------------------------------
let flyTo = null;
const tmpV2 = new THREE.Vector2();
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3(), lastFocus = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
let trackedPlanet = null, wish = null; // wish: the last thing pointed at on board, for J
function focusPoint(v) {
  if (trackedPlanet && trackedPlanet.host === realFocus) {
    return sky.world({ local: exo.planetLocal(realFocus, trackedPlanet.planet) }, v);
  }
  if (realFocus) return sky.world(sky.flight(realFocus).target, v);
  const k = GALAXIES.findIndex((g) => g.name === params.focus);
  // 'Local Group': halfway between the two big galaxies (the barycentre sits much closer to Andromeda)
  return k >= 0 ? v.copy(gal[k].pos) : v.addVectors(gal[iMW].pos, gal[iM31].pos).multiplyScalar(0.5);
}
function setFocus(name, destination = null) {
  visiting = null; seat(name);
  if (pickCard && pickCard.item?.name !== name) pickCard.hide();
  trackedPlanet = null;
  if (name === '–') return;
  if (!craft.on && !sight.on && SOLAR_NAMES.has(name) && name !== 'Sun') { goPlanet(name); return; }
  if (craft.local) { // among the planets: turn the nose, towards something here or far away
    const i = craft.local === 'exo' && exoHost.name === name ? 0 : localIndex(name);
    if (i !== undefined) { endTrip(); course = null; if (i >= LL().sim.n) solar.setFocus(i); else if (localAlive(i)) LL().pilot.aimAt(i); return; }
  }
  if (name === 'Sun' && solar.owns) { solar.setFocus(0); params.goto = 'Sun'; refreshGui(); return; }
  if (!craft.on) releaseSolar();
  const k = destination ? -1 : GALAXIES.findIndex((g) => g.name === name);
  if (craft.on) { // on board, a destination is something to steer towards, not to be taken to
    const planet = SOLAR_NAMES.has(name) && name !== 'Sun';
    const it = k < 0 && name !== 'Local Group' ? destination ?? sky?.find(planet ? 'Sun' : name) : null;
    if (k < 0 && name !== 'Local Group' && !it) return;
    realFocus = it; params.focus = it ? '–' : name;
    params.goto = it && GOTO.includes(it.name) ? it.name : '–'; params.constellation = it?.kind === 'con' ? it.name : '–';
    endTrip(); ensureSystem(it); setCourse(it ? it.name : name, it);
    if (planet) toast(`${name} is in the Solar system: on course for the Sun. (J flies all the way to ${name}.)`);
    wish = name;
    gal.forEach((b) => b.el.classList.toggle('focus', b.def.name === params.focus));
    refreshGui();
    return;
  }
  if (k < 0 && name !== 'Local Group') { // a real object from the catalogues
    const it = destination ?? sky?.find(name);
    if (!it) { if (!sky) skyReady.then(() => sky && setFocus(name)); return; }
    ensureToday();
    realFocus = it; params.focus = '–';
    params.goto = GOTO.includes(it.name) ? it.name : '–';
    params.constellation = it.kind === 'con' ? it.name : '–';
    if (sight.on) earth.lookAt(unitOf(sight.home ? it.local.map((x, j) => x - sight.home.local[j]) : it.isSun ? earth.direction() : it.local), lookFov(it));
    else {
      const fl = sky.flight(it);
      flyTo = it === sgr ? 30 * RS : it.isSun && !sight.on ? 1200 * AU_KPC : fl.dist; flyDir = fl.dir ? new THREE.Vector3(...eqToScene(fl.dir)) : null;
    }
  } else if (sight.on && k > 0) { // one of the simulated galaxies, seen from Earth
    earth.lookAt(sceneToEq(tmpA.subVectors(gal[k].pos, sight.home ? sky.world(sight.home, tmpB) : sunWorld).normalize().toArray()), 25);
    params.focus = name; realFocus = null; params.goto = '–'; params.constellation = '–';
  } else {
    if (sight.on) setEarth(false);
    realFocus = null; flyDir = null; params.focus = name; params.goto = '–'; params.constellation = '–';
    flyTo = FLY[name] ?? 200;
  }
  gal.forEach((b) => b.el.classList.toggle('focus', b.def.name === params.focus));
  refreshGui();
}
controls.addEventListener('start', () => { flyTo = null; flyDir = null; cinema = false; });
// names lie on top of the canvas: pass the wheel through, so zooming works with the pointer on one
labelRoot.addEventListener('wheel', (e) => {
  e.preventDefault();
  renderer.domElement.dispatchEvent(new WheelEvent('wheel', { deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, clientX: e.clientX, clientY: e.clientY, ctrlKey: e.ctrlKey, bubbles: true, cancelable: true }));
}, { passive: false });

// --- GUI -----------------------------------------------------------------------------------------
const gui = new GUI({ title: 'Settings' });
gui.close();      // a button until somebody wants it (the rest moves over: --side in ui.css)
const refreshGui = () => gui.controllersRecursive().forEach((c) => c.updateDisplay());
// a menu keeps the keyboard after a choice, which would swallow space, E and Esc
gui.onChange(() => { if (document.activeElement?.tagName === 'SELECT') document.activeElement.blur(); });
// Only what can be set, and only where it does something (settings.js). What starts something belongs in the search.
const settings = createSettings(), { only } = settings;
if (MISHAP.fresh) tellMishap(MISHAP.note, { again: () => chooseLevel(null), details: (note) => `Planetarium, closed unexpectedly: ${note}. ${innerWidth} x ${innerHeight} at ${devicePixelRatio}. ${navigator.userAgent}` });
if (!LOW) gui.add({ level: LEVEL }, 'level', { High: 'high', Standard: 'standard' }).name('Graphics').onChange((v) => chooseLevel(v));
gui.add(params, 'sound').name('Sound (M)').onChange((v) => setSound(v));
gui.add(params, 'music').name('Music').onChange(() => playMusic());
gui.add(params, 'musicVolume', 0, 1, 0.05).name('Music volume').onChange((v) => music.volume(v));
only('labels', gui.add(params, 'labels')).name('Names').onChange((v) => { labelRoot.style.display = v ? '' : 'none'; });
const mapCtl = only('map', gui.add(params, 'map')).name('Map');
const fTime = only('time', gui.addFolder('Time'));

// --- the Solar system ------------------------------------------------------------------------------
// Drawn as a second pass with its own camera, in its own units, centred on whatever it looks at: a moon of Jupiter
// stays sharp although the page's coordinates count kiloparsecs. Closer than TAKE to the Sun its camera controls
// drive and the page's camera follows; beyond RELEASE the page drives and the layer follows. Its "up" is the
// north of the planets' plane; zooming out, the page's "up" turns gradually to the north of the Milky Way.
const AU_KPC = 1 / 206264.806 / 1000;
const TAKE = 2000, RELEASE = 3000, UP_TURNED = 63241; // AU (the last is one light-year)
const solarToPage = solarToScene; // solar layer (x, y, z) -> ecliptic (x, -z, y) -> equatorial -> page
const SOLAR_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(...solarToPage([1, 0, 0])), new THREE.Vector3(...solarToPage([0, 1, 0])), new THREE.Vector3(...solarToPage([0, 0, 1]))));
const SOLAR_QI = SOLAR_Q.clone().invert();
const ECL_UP = new THREE.Vector3(0, 1, 0).applyQuaternion(SOLAR_Q), GAL_UP = new THREE.Vector3(0, 1, 0);
const solarHud = {
  get dateEl() { return timeEl; }, get speedEl() { return speedEl; }, get infoEl() { return infoEl; },
  fps: () => meter.fps, say: (text, seconds) => toast(text, seconds),
};
const solar = createSolarSystem({ renderer, gui, only, labelRoot, query: FAR_START ? new URLSearchParams() : query, LOW, shared: params, hud: solarHud, owns: !FAR_START });
const pause = cameraPause(params);
// J: the autopilot, to whatever the nose or the camera is pointed at; pressed again it stops
function flyThere() {
  if (pizza.flying) { pizza.go(); return; }
  if (trip) { endTrip(); setThrottle(0); toast('Autopilot off.'); return; }
  const aimed = craft.local && LL().pilot.state.aim >= 0 ? bodyName(LL().pilot.state.aim) : null;
  const name = aimed ?? (craft.on && course ? wish ?? course.name : null) ?? realFocus?.name ?? (solar.owns ? solar.focusName : params.focus);
  if (!name || name === '–' || (name === 'Sun' && solar.owns)) { toast('Pick a target first: click its name, or find it with Search. Then J flies there.'); return; }
  if (!travel(name)) toast(`${name} is nothing to fly to.`);
}
let solarWasShown = false, pendingPlanet = null, sunHidden = false, fadeNow = 1;
// a planet picked while far away: fly to the Sun first, the Solar system takes it from there
solar.onPick = (name) => { pendingPlanet = name; setFocus('Sun'); };
function goPlanet(name) {
  if (!collision.ready) collision.stop();      // (a running one ends on arrival)
  if (solar.owns) { solar.setFocus(name); params.goto = '–'; refreshGui(); return; }
  solar.onPick(name);
}
// the page's camera, from the layer's
function followSolar() {
  const k = AU_KPC / SOLAR_U;
  solar.cameraFromSun(tmpA).applyQuaternion(SOLAR_Q).multiplyScalar(k);
  camera.position.copy(sunWorld).add(tmpA);
  camera.quaternion.copy(SOLAR_Q).multiply(solar.camera.quaternion);
  solar.targetFromSun(tmpB).applyQuaternion(SOLAR_Q).multiplyScalar(k);
  controls.target.copy(sunWorld).add(tmpB);
  setUp(ECL_UP);
}
function setUp(v) {
  if (camera.up.distanceToSquared(v) < 1e-14) return;
  camera.up.copy(v);
  controls._quat.setFromUnitVectors(camera.up, GAL_UP); controls._quatInverse.copy(controls._quat).invert(); // cached by OrbitControls
}
function takeSolar() {
  tmpA.subVectors(camera.position, sunWorld).applyQuaternion(SOLAR_QI).multiplyScalar(SOLAR_U / AU_KPC);
  const flying = flyTo !== null;
  solar.take(tmpA);
  controls.enabled = false; flyTo = null; flyDir = null;
  if (pendingPlanet) { solar.setFocus(pendingPlanet); pendingPlanet = null; params.goto = '–'; refreshGui(); } else if (flying) solar.setFocus(0);
  if (!glass.on) pause.resume();      // (inside the glass the clock stands still: the day over the bridge has to last)
  showClock();
  if (prank) { const run = prank; prank = null; run(); }
}
// out: zooming out past RELEASE (then the planets' clock stops, it would only blur them); otherwise for another view
function releaseSolar(out = false) {
  if (!solar.owns) return;
  followSolar();
  // next to something as small as a car, camera and target are one and the same point in kiloparsecs: step back
  if (camera.position.distanceTo(controls.target) < 1e-3 * AU_KPC) camera.position.copy(controls.target).addScaledVector(tmpC.set(0, 0, 1).applyQuaternion(camera.quaternion), 0.01 * AU_KPC);
  if (craft.local) { solar.stopPilot(); craft.local = false; ship.enter(camera.position, camera.quaternion); }
  solar.release();
  controls.enabled = !sight.on && !craft.on;
  if (sky) { realFocus = sky.find('Sun'); params.goto = 'Sun'; params.focus = '–'; focusPoint(lastFocus); }
  flyTo = null; flyDir = null;
  if (pause.release()) {
    if (out && !trip) toast('Out here a day is nothing: the planets’ clock has stopped. Space lets millions of years run for the galaxies; fly back in and the planets run on.', 8);
  }
  showClock();
}
const fSky = only('sky', gui.addFolder('Stars and sky').close());
fSky.add(params, 'brightness', 0.2, 5, 0.01).name('Brightness');
fSky.add(params, 'constellations').name('Constellation figures');
fSky.add(params, 'exo').name('Stars with planets');
fSky.add(params, 'photos').name('Photographs');
fSky.add(params, 'milkyway').name('Milky Way band');
only('belts', fSky.add(solar.params, 'belts')).name('Asteroid & comet belts');
fSky.add(params, 'lightTime').name('Light travel time');
fSky.add(params, 'evidence').name('Data sources & assumptions');
// the sky from the Earth: here the two menus turn one's head, which the search does not
const fHor = only('earth', gui.addFolder('View from Earth'));
fHor.add(params, 'goto', GOTO).name('Look at').onChange(setFocus);
const conCtl = fHor.add(params, 'constellation', ['–']).name('Constellation').onChange(setFocus);
skyReady.then(() => { // the 88 names arrive with the catalogue; fill the menu in place
  if (!sky) return;
  conCtl._values = conCtl._names = ['–', ...sky.constellations];
  conCtl.$select.replaceChildren(...conCtl._names.map((n) => Object.assign(document.createElement('option'), { textContent: n })));
  conCtl.updateDisplay();
});
const fmtUTC = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
const clock = { text: fmtUTC(sight.ms), now: () => { sight.ms = Date.now(); clock.text = fmtUTC(sight.ms); refreshGui(); } };
only('horizon', fHor.add(sight, 'horizon')).name('Horizon').onChange(() => earth.setHorizon());
only('place', fHor.add(sight, 'lat', -90, 90, 0.01)).name('Latitude °N');
only('place', fHor.add(sight, 'lon', -180, 180, 0.01)).name('Longitude °E');
const clockCtl = only('place', fHor.add(clock, 'text')).name('Date, time (UTC)').onFinishChange((v) => {
  const ms = Date.parse(`${String(v).trim().replace(' ', 'T')}Z`);
  if (!Number.isNaN(ms)) sight.ms = ms;
  clock.text = fmtUTC(sight.ms); clockCtl.updateDisplay();
});
only('place', fHor.add(sight, 'rate', { 'stopped': 0, 'real time': 1, '1 minute per second': 60, '10 minutes per second': 600, '1 hour per second': 3600 })).name('Clock');
only('place', fHor.add(clock, 'now')).name('Now');
const fShip = only('ship', gui.addFolder('Spaceship'));
fShip.add(params, 'goto', GOTO).name('Steer towards').onChange(setFocus);
only('drive', fShip.add(craft, 'drive', { 'Cruise, orbit to stars (not physics)': 'cruise', 'Throttle, up to 0.9999 c': 'sublight', 'Engine with constant thrust': 'engine', 'Warp (not physics)': 'warp' })).name('Drive').onChange((v) => setDrive(v));
only('thrust', fShip.add(craft, 'thrustG', 0.1, 100, 0.1)).name('Engine thrust (g)');
only('lapse', fShip.add(craft, 'lapseExp', LAPSE_MIN, 7, 0.01)).name('Time-lapse: 10^x years/s');
only('drive', fShip.add(craft, 'relativity')).name('Relativistic view');
const fFar = only('far', gui.addFolder('Galaxies'));
fFar.add(params, 'web').name('Galaxy surveys');
const chooseSurvey = () => cosmos?.choose({ south: params.south, maxZ: params.surveyZ });
fFar.add(params, 'south').name('Southern galaxies (6dF survey)').onChange(chooseSurvey);
fFar.add(params, 'surveyZ', 0.005, 0.25, 0.005).name('Galaxies up to redshift').onChange(chooseSurvey);
fFar.add(params, 'paths').name('Galaxy paths');
fFar.add(params, 'disk').name('Disc of the black hole');
fFar.add(params, 'rewind', 0, 1, 0.001).name('Turn back time').onChange((v) => setRewind(v));
fFar.add(params, 'restart').name('Back to today');
const push = () => pool?.broadcast({ cmd: 'params', friction: params.friction, massMult: GALAXIES.map((g, i) => params.gravity * (i === iMW ? params.mwMass : i === iM31 ? params.m31Mass : 1)) });
// the Milky Way in detail (bar, spiral arms, star formation, dust), replacing the Local Group model's own
const mw = createMilkyWayDetail({ scene, gui: fFar, rel, quality: QUALITY, workers: WORKERS, curveEl: document.getElementById('curve'),
  onStatus: (text) => { mwStatus = text; } });
let mwStatus = '', mwWanted = 0;
const fPhys = only('masses', fFar.addFolder('Gravity and masses').close());
fPhys.add(params, 'gravity', -1, 5, 0.01).name('Gravity ×').onChange(push);
fPhys.add(params, 'mwMass', 0.3, 3, 0.01).name('Milky Way mass ×').onChange(push);
fPhys.add(params, 'm31Mass', 0.3, 3, 0.01).name('Andromeda mass ×').onChange(push);
fPhys.add(params, 'friction').name('Dynamical friction').onChange(push);
fPhys.add(params, 'm31Tangential', 0, 200, 1).name('M31 sideways speed km/s (restarts)').onFinishChange(() => start());
// Not how it will happen, but how it could look: Andromeda thrown straight at us at five times its real speed.
async function throwAndromeda() {
  setEarth(false); setShip(false); params.rewind = 0; rewinding = 0;
  params.thrown = -500; params.speedExp = 1.85; params.paused = true;
  setFocus('Local Group');
  await start();
  params.paused = false; refreshGui();
  toast('Andromeda is on its way: head-on at 500 km/s, five times its real speed. They meet in about 1.4 billion years. “Back to today” under Settings → Galaxies puts it back.', 9);
}
// --- Milky Way and Andromeda, with the gravity of every particle on every other (src/nbody) -------------------------------
// It takes the place of the simple model above, from shortly before they meet; "back to today" ends it.
let cinema = false;        // the camera keeps both in the picture, until somebody takes hold of it
const collision = createCollision({ renderer, scene, rel, low: LOW, high: HIGH, panel: document.getElementById('collision'), label: Object.assign(document.createElement('div'), { className: 'label', textContent: 'The Sun, perhaps', hidden: true }),
  say: toast, emit: (d) => emitApi('collision', d), size: query.has('particles') ? { n: Math.max(4000, Math.min(200000, Number(query.get('particles')) || 0)), stars: Math.max(8192, Math.min(1048576, Number(query.get('stars')) || 131072)), each: 3 } : null,
  onState(c) { const pos = Float64Array.from(halo.pos), vel = Float64Array.from(halo.vel); pos.set(c.where); vel.set(c.going); moved({ pos, vel, t: c.t }); },
  onEnd: () => start() });
labelRoot.append(collision.label);
async function collide(way = 'measured') {
  if (onSurface) { toast('Not while you are standing on something. Take off first.'); return false; }
  if (!collision.on) afresh();
  const same = collision.on, begun = collision.start(way, { m31Tangential: way === 'measured' ? params.m31Tangential : null });
  if (!same) { releaseSolar(); toast('Two galaxies are being put together, particle by particle.', 6); }
  const doing = () => [solar.focusName, craft.on, sight.on, !!onSurface].join(), was = doing();
  if (!await begun) return false;
  if (!same && doing() !== was) { collision.stop(); return false; }      // somebody has gone elsewhere meanwhile
  gal.forEach((b) => { b.count = 0; b.head = 0; b.lastT = -1e9; });
  if (!same) { releaseSolar(); realFocus = null; params.focus = 'Local Group'; params.goto = '–'; params.constellation = '–'; focusPoint(lastFocus); controls.target.copy(lastFocus); flyTo = null; flyDir = null;
    // from the side, so that the way they come lies across the picture
    const d = tmpA.subVectors(gal[iM31].pos, gal[iMW].pos), side = tmpB.crossVectors(d, tmpC.set(0, 1, 0)).normalize();
    if (camera.aspect < 1) side.applyAxisAngle(tmpC, 0.85);      // on an upright screen one behind the other
    camera.position.copy(controls.target).addScaledVector(side, 260).addScaledVector(tmpC, camera.aspect < 1 ? 50 : 120); setUp(GAL_UP); cinema = true; }
  params.paused = false; pause.manual(); params.speedExp = 1.7;        // (letting go of the planets holds the time)
  toastUntil = 0; refreshGui();
  return true;
}
function endCollision() { if (!collision.on) return false; collision.stop(); pause.release(); start(); setFocus('Milky Way'); emitApi('collision', { what: 'end' }); return true; }
collision.onWay((way) => { if (way) collide(way); else endCollision(); });
collision.onHold(() => { params.paused = !params.paused; pause.manual(); });
function cinemaFrame(dt) {
  if (!cinema || !collision.ready) return;
  const off = tmpC.subVectors(camera.position, controls.target), room = Math.min(1, camera.aspect / 1.5), want = Math.max(75, Math.min(300, 1.25 * collision.state.apart + 32)) / Math.max(room, 0.7), d = off.length();
  off.applyAxisAngle(GAL_UP, 0.035 * dt).setLength(d * (want / d) ** (1 - Math.exp(-0.7 * dt)));
  camera.position.copy(controls.target).add(off);
}
// One clock. Among the planets it counts days; out among the galaxies, millions of years.
const clockUI = {
  get speed() { return solar.owns ? solar.params.speedExp : params.speedExp; },
  set speed(v) { if (solar.owns) solar.params.speedExp = v; else params.speedExp = v; },
};
const speedCtl = only('clock', fTime.add(clockUI, 'speed', 0, 3, 0.01));
only('backwards', fTime.add(solar.params, 'reverse')).name('Backwards');
only('clock', fTime.add(params, 'paused')).name('Paused').onChange((v) => { pause.manual(); if (!v) { setEarth(false); setShip(false); params.rewind = 0; rewinding = 0; } });
only('beaconClock', fTime.add(params, 'beaconExp', -4, 3, 0.1)).name('Earth beacon: 10^x years/s');
only('beacon', fTime.add({ clear: () => clearBeacon() }, 'clear')).name('Clear the Earth beacon');
only('novaClock', fTime.add(params, 'novaExp', -4, 4, 0.01)).name('Supernova: 10^x years/s');
only('nova', fTime.add({ undo: () => unexplode() }, 'undo')).name('Undo the supernova');
let clockBand = null;
function showClock() {
  const band = solar.owns ? 'planets' : 'galaxies';
  if (band === clockBand) return;
  clockBand = band;
  if (band === 'planets') speedCtl.min(-2).max(3.3).step(0.01).name('Speed: 10^x days/s'); else speedCtl.min(0).max(3).step(0.01).name('Speed: 10^x Myr/s');
  speedCtl.updateDisplay();
}
showClock();
gui.add({ forget: () => forgetMe() }, 'forget').name('Forget me (city peoples)');
const tidySettings = () => settings.update({ ground: !!onSurface, earth: sight.on, home: !!sight.home, horizon: sight.horizon, planets: solar.owns || craft.local === 'sun', ship: craft.on, local: !!craft.local, drive: craft.drive,
  far: !solar.owns && !craft.local && (camera.position.distanceTo(sunWorld) > 0.3 || params.rewind > 0 || (halo?.t ?? 0) > 0.02), collision: collision.on, diagnostics: solar.params.diagnostics, beacon: beacon.active, nova: !!boom?.nova.item });
const vr = createVR({ renderer, scene, camera });
vr.state.onSupport = (ok) => { if (ok) gui.add({ go: () => vr.enter().catch((e) => toast(`VR did not start: ${e.message}`)) }, 'go').name('Enter VR (experimental)'); };
const PHONE = Math.min(innerWidth, innerHeight) < 500;
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || onSurface) return; // on foot: src/surface has the keys
  if (lowNow() && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyG') { if (!e.repeat) holdHeight(); return; }
  if (craft.local && !e.ctrlKey && !e.metaKey && !e.altKey) {     // landing by hand: G there and back, and until then the keys are src/game/hand.js's
    if (e.code === 'KeyG' && (byHand.flying || byHand.offered)) { if (!e.repeat) landByHand(!byHand.flying && !byHand.armed); return; }
    if (byHand.flying && e.key !== '?' && e.code !== 'KeyM') { if (e.key === 'Escape') landByHand(false); if (e.code === 'Space') e.preventDefault(); return; }
  }
  if (realities.on && !e.ctrlKey && !e.metaKey && !e.altKey) {       // anything else leads out of it, and does what it always does
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (by) { e.preventDefault(); realities.step(by * (e.shiftKey ? 10 : 1)); return; }
    if (e.key === 'Escape') { realities.close(); return; }
    if (e.code === 'Space') { e.preventDefault(); return; }
    if (e.key === ',' || e.key === '.') return;
  }
  if (craft.on && e.code === 'KeyU' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat) toggleBeacon(); return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey) { // sideways into another universe (lateral.js)
    if (e.code === 'KeyK' && (craft.on || lateral.away)) { if (!e.repeat) { if (histories.on) histories.close(); if (!histories.away) lateral.toggle(); else histories.toggle(); } return; }
    if (e.code === 'KeyH' && craft.on) { if (!e.repeat) { if (lateral.on) lateral.close(); histories.toggle(); } return; }
    if (histories.on && e.target.tagName !== 'BUTTON') {
      const by = { KeyA: -0.01, KeyD: 0.01 }[e.code];
      if (by) { histories.slide(by); return; }
      if (e.key === 'Enter') { histories.jump(); return; }
      if (e.key === 'Escape') { histories.close(); return; }
    }
    if (lateral.on && e.target.tagName !== 'BUTTON') {
      const by = { KeyA: -0.1, KeyD: 0.1 }[e.code];
      if (by) { lateral.slide(by); return; }
      if (e.key === 'Enter') { lateral.jump(); return; }
      if (e.key === 'Escape') { lateral.close(); return; }
    }
  }
  if (craft.on && e.code === 'KeyV') { toggleShipView(); return; }
  if (craft.on && craft.local !== 'exo' && e.code === 'KeyN' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat) startRace(); return; }
  if (craft.on && e.code === 'KeyO' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat) changeShip(); return; }
  if (craft.on && e.code === 'KeyP' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat) pizza.start(); return; }
  if (craft.on && e.key.toLowerCase() === 'y') { toggleWeapon(); return; }
  if (craft.local) { // among the planets: W/S/Q/E, arrows, wheel and drag are pilot.js's
    if (e.code === 'Space') { e.preventDefault(); fireLaser(); }
    else if (e.code === 'KeyX') { LL().pilot.stop(); endTrip(); }
    else if (e.code === 'KeyJ') flyThere();
    else if (e.code === 'KeyR' && craft.local === 'sun') { solar.resetSim(); toast('Back to today: every body is back where it is right now.'); }
    else if (e.code === 'KeyL') { const pl = LL().pilot, i = pl.state.nearest; if (i > 0) { pl.aimAt(i); pl.state.throttle = 1; toast(`Landing on ${bodyName(i)}: the cruise drive slows down by itself as the ground comes closer.`); } }
    else if (e.key === 'Escape') setShip(false);
    else if (e.code === 'KeyM') setSound(!params.sound);
    else return;
  } else if (craft.on) { // on board: X stops, space fires, G changes the drive, , and . set the time-lapse (W/S/Q/E and arrows: spaceship.js)
    if (e.code === 'KeyX') { ship.stop(); endTrip(); }
    else if (e.code === 'KeyJ') flyThere();
    else if (e.code === 'Space') { e.preventDefault(); fireLaser(); }
    else if (e.code === 'KeyG') setDrive({ cruise: 'sublight', sublight: 'engine', engine: 'warp', warp: 'cruise' }[craft.drive]);
    else if (e.code === 'KeyR') craft.relativity = !craft.relativity;
    else if (e.key === ',') craft.lapseExp = Math.max(LAPSE_MIN, craft.lapseExp - 0.25);
    else if (e.key === '.') craft.lapseExp = Math.min(7, craft.lapseExp + 0.25);
    else if (e.key === 'Escape') setShip(false);
    else if (e.code === 'KeyB') explode();
    else if (e.code === 'KeyM') setSound(!params.sound);
    else return;
  } else if (e.code === 'Space') { e.preventDefault(); if (sight.on) setEarth(false); params.rewind = 0; rewinding = 0; params.paused = !params.paused; pause.manual(); }
  else if (solar.owns && solar.key(e)) { /* the planets' own keys: , . R and the swarm's arrows */ }
  else if (e.key === 'e' || e.key === 'E') setEarth(!sight.on);
  else if (e.code === 'KeyF') setShip(true);
  else if (e.code === 'KeyJ' && !sight.on) flyThere();
  else if (e.code === 'KeyB') explode();
  else if (e.code === 'KeyL') standHere();
  else if (e.code === 'KeyM') setSound(!params.sound);
  else if (e.key === 'Escape' && sight.on) setEarth(false);
  else if (e.key === ',') params.speedExp = Math.max(0, params.speedExp - 0.15);
  else if (e.key === '.') params.speedExp = Math.min(3, params.speedExp + 0.15);
  else return;
  refreshGui();
});
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); // first: the layers and the surface read the new size from the renderer
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); solar.resize(); exoLayer?.resize(); surface?.resize();
});

// --- HUD -----------------------------------------------------------------------------------------
const timeEl = document.getElementById('date'), speedEl = document.getElementById('speed'), infoEl = document.getElementById('facts');
const flashEl = document.getElementById('flash');
const eventEl = document.getElementById('event'), helpEl = document.getElementById('help'), creditsEl = document.getElementById('credits');
const HELP_SPACE = helpEl.textContent;
const beaconStatus = document.getElementById('beacon-status');
function clearBeacon() {
  beacon.reset(); beaconStatus.hidden = true;
  document.getElementById('ship-beacon').setAttribute('aria-pressed', 'false');
}
function launchBeacon() {
  if (onSurface || sight.on || (halo?.t ?? 0) > 0.02 || params.rewind > 0) {
    toast('Use the present-day space or ship view for this local light experiment.'); return;
  }
  const i = solar.sim.index.get('Earth');
  if (!solar.sim.alive[i]) { toast('Earth is gone. Restore the Solar system to launch a beacon.'); return; }
  const offset = solar.bodyAU(i, new THREE.Vector3()).sub(solar.bodyAU(0, new THREE.Vector3()))
    .applyQuaternion(SOLAR_Q).multiplyScalar(AU_KPC);
  if (camera.position.distanceTo(sunWorld.clone().add(offset)) / LY_KPC > LIGHT_RANGE_LY) {
    toast('Fly within 1,000 light-years of Earth for the local inertial beacon model.'); return;
  }
  beacon.launch(offset, sunWorld, camera.position, new Date(solar.dateMs()).toISOString().slice(0,10));
  beaconStatus.hidden = false;
  beaconStatus.textContent = 'Earth beacon emitted · Waiting for the front…';
  document.getElementById('ship-beacon').setAttribute('aria-pressed','true');
  toast('Earth beacon emitted. Follow the cyan light front and watch for reception.', 6);
}
function toggleBeacon() { if (beacon.active) clearBeacon(); else launchBeacon(); }
document.getElementById('ship-beacon').onclick = toggleBeacon;
function updateBeacon(dt) {
  if (!beacon.active) return;
  // Free camera, warp and cruise are fictional observer paths. In physical interstellar
  // flight the front advances with exactly the coordinate clock used by the ship.
  const physical = craft.on && !craft.local && ['sublight','engine'].includes(craft.drive);
  const mode = physical ? 'Coordinate time' : 'Playback / fictional flight';
  if ((halo?.t ?? 0) > 0.02 || params.rewind > 0 || sight.on || onSurface) { clearBeacon(); return; }
  const rate = physical ? flightYears(dt,craft) : dt * 10 ** params.beaconExp;
  const b = beacon.update(sunWorld, camera.position, rate, mode);
  if (b.expired) {
    beaconStatus.textContent = 'Earth beacon · Outside the local model (1,000 ly / 2,000 years). Clear or relaunch.';
    return;
  }
  const old = b.emissionOffset < 0 ? 'Awaiting the front' : 'Inside the light front';
  const seenDate = new Date(Date.parse(b.date) + b.emissionOffset * 31557600000).toISOString().slice(0,10);
  const last = b.last ? ' · Last ' + b.last.kind + ' at +' + fmtYears(b.last.time) + ' (' + b.count + ' crossings)' : '';
  if (hudTick <= 0 || b.hits.length) beaconStatus.textContent = 'Earth beacon ' + b.date + ' · ' + mode + ' · ' + old +
    '\nFront ' + fmtLy(b.age) + ' · Earth emitter ' + fmtLy(b.distance) + ' away · Earth seen ~' + seenDate + last;
  for (const e of b.hits) {
    emitApi('beacon-crossing', { kind:e.kind, years:e.time, distanceLy:e.distanceLy, mode });
  }
}
const modeBtns = [...document.querySelectorAll('#modes button[data-mode]')] // not the Manual button;
modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
function searchDetail({ name, item, planet }) {
  const pos = new THREE.Vector3();
  const i = solar.indexOf(name);
  let kind;
  if (item) {
    sky.world(planet?.[1] ? { local: exo.planetLocal(item, planet) } : item, pos);
    kind = planet ? (planet[1] ? 'Exoplanet · orbits ' : 'Orbit unknown · jump to ') + item.name
      : item.kind === 'star' || item.kind === 'exo' ? 'Star' : item.type ?? 'Catalogue';
  } else if (i !== undefined) {
    solar.bodyAU(i, pos).sub(solar.bodyAU(0, new THREE.Vector3())).applyQuaternion(SOLAR_Q).multiplyScalar(AU_KPC).add(sunWorld);
    kind = 'Solar system';
  } else {
    const galaxy = gal.find(g => g.def.name === name);
    if (!galaxy) return;
    pos.copy(galaxy.pos);
    kind = 'Galaxy';
  }
  return kind + (planet?.[1] ? ' · ≈ ' : ' · ') + distanceText(pos.distanceTo(camera.position) / AU_KPC) + ' from camera';
}
const TOWNS = ['Lohr am Main', 'Marktheidenfeld', 'Wertheim'];      // one can start above them (toTown)
// Whatever the search starts leads out of the workshop, the glass and the particle of light first, but for what changes nothing out there (stay)
const { comeOut, outFirst, leavingFirst } = createModeExits(() => ({ backstage, photon, glass, realities, silence, antisolar }));
// what used to be buttons among the settings
const constellations = [];      // with the catalogue. From the Earth one turns to it, on board one steers there
skyReady.then(() => constellations.push(...(sky?.constellations ?? []).map((name) => ({ label: `Constellation: ${name}`, name, aliases: [`Constellation ${name}`, `Sternbild ${name}`], run: outFirst(() => { if (onSurface) setMode('space'); setFocus(name); }) }))));
const fromGround = (run) => () => { if (onSurface) setMode('space'); run(); };
const refreshSearch = installCommands([...BODIES.filter(b => !b.guest).map(b => b.name), ...GOTO.slice(1), ...FOCI.slice(1)], {
  extra: [
    { label: 'Beyond the Frontier · lost ring (fiction)', aliases: ['Frontier', 'Cosmic archaeology', 'Ruins', 'Archäologie'], run: startFrontier },
    { label: 'Expedition into the unknown · a game (invented finds)', aliases: ['Expedition', 'Game', 'Spiel', 'Equipment', 'Ausrüstung'], run: () => { court.hide(); office.show(); } },
    { label: 'Your empire · conquer planets, found a dynasty (invented)', aliases: ['Empire', 'Conquer', 'Demigods', 'Zeus', 'Imperium', 'Erobern', 'Unterwerfen', 'Halbgötter'], run: () => { office.hide(); court.show(); } },
    { label: 'Spaceport · departures, passport control and a bar on the nearest city world (invented)', aliases: ['Spaceport', 'Airport', 'Raumhafen', 'Departures', 'Bar', 'Abflug'], run: () => { if (onSurface && surface?.port) toSpaceport(); else startIdea('spaceport'); } },
    { label: 'Market · stalls, soup and pocket planets on the nearest city world (invented)', aliases: ['Market', 'Markt', 'Shops', 'City', 'Stadt', 'Bazaar'], run: () => { if (onSurface && surface?.walkTo('market')) return; startIdea('market'); } },
    { label: 'Behind the scenery · the workshop at the edge of the universe (invented)', aliases: ['Backstage', 'Workshop', 'Werkstatt', 'Kulisse', 'Edge of the universe', 'Gravity lever', 'Schwerkraft'], stay: true, run: () => goBackstage() },
    { label: 'Würzburg in a tube · roll up the town, or flat again', aliases: ['Tube', 'Röhre', 'Roll up', 'Aufrollen', 'Cylinder', 'Inception'], run: () => rollUp() },
    { label: 'High mountains · here, or the Grossglockner on Earth', aliases: ['Mountains', 'Grossglockner', 'Großglockner', 'Alps', 'Alpen', 'Berge'], run: () => toMountains() },
    ...TOWNS.map((name) => ({ label: `${name} · on foot, by the road to Würzburg`, aliases: [name], run: () => toTown(name) })),
    ...ECLIPSES.map((e) => ({ label: `Solar eclipse · ${e.name}`, aliases: ['Solar eclipse', 'Eclipse', 'Moon shadow', 'Sonnenfinsternis', 'Mondschatten', e.name], run: () => moonChase.start(e.name) })),
    { label: 'Other universes · lateral drive (invented)', aliases: ['Paralleluniversum', 'Parallel universe', 'Fifth axis'], run: () => { if (!craft.on && !onSurface && !lateral.away) setShip(true); lateral.toggle(); } },
    { label: 'Two realities in one sky · what if Jupiter were heavier? (invented mass, real gravity)', aliases: ['Two realities', 'Ghost planets', 'Zwei Realitäten', 'Geisterplaneten', 'Heavy Jupiter', 'What if'], run: () => realities.open().catch(() => {}) },
    { label: 'A civilization falls silent · when does Earth find out? (invented history, real stars)', aliases: ['Silence', 'The Great Silence', 'Civilization falls silent', 'Zivilisation verstummt', 'Wolf 359 signal', 'Light delay'], run: () => silence.open().catch(() => {}) },
    { label: 'Who can see the Earth cross the Sun? · the antisolar point and a real radio search', aliases: ['Antisolar point', 'Earth transit zone', 'SETI', 'Allen Telescope Array', 'Technosignatures', 'Antisolarpunkt', 'Wer sieht die Erde vor der Sonne', 'Funksuche'], run: () => antisolar.open().catch(() => {}) },
    { label: 'Other histories of the Earth (invented)', aliases: ['Histories', 'Alternate history', 'Dinosaurs', 'Purple Earth', 'Snowball Earth', 'Zeitverlauf', 'Alternative Geschichte'], run: () => { if (!craft.on && !onSurface) setShip(true); if (lateral.on) lateral.close(); if (!histories.on) histories.toggle(); } },
    { label: 'The Universe That Forgot Itself · two probe families meet (invented)', aliases: ['Encounter', 'Probe families', 'Sonden', 'Ember and Tide'], run: () => startEncounter().catch(() => {}) },
    { label: 'Milky Way × Andromeda · the collision, particle by particle', aliases: ['Galaxy collision', 'Collision', 'Andromeda collision', 'Milkomeda', 'N-body', 'Galaxienkollision', 'Kollision'], run: () => collide() },
    { label: 'Phobos · torn into a ring around Mars', aliases: ['Rings of Mars', 'Roche limit', 'Marsring', 'Phobos ring'], run: () => phobos() },
    { label: 'Oops · delete the Sun (or put it back)', aliases: ['Ups', 'Oops'], run: () => oops() },
    { label: 'Light at 30 km/h in Würzburg (invented limit, real relativity)', aliases: ['Tempo 30', 'slow light', 'Relativity', 'Lichtgeschwindigkeit', 'speed of light'], run: () => slowLight() },
    { label: 'Terraform Mars (invented)', aliases: ['Mars bewohnbar machen', 'Terraforming', 'Green Mars'], run: () => toMars() },
    { label: 'Zoom into a glass of wine, until the universe comes out again (invented, with true sizes)', aliases: ['Universe in a glass', 'Wine', 'Silvaner', 'Weinglas', 'Universum im Weinglas', 'Atom', 'Molecules'], run: () => startIdea('glass') },
    { label: 'Deliver a pizza to the black hole (invented, with real clocks)', aliases: ['Pizza', 'Pizza delivery', 'Pizza liefern', 'Schwarzes Loch'], run: () => pizza.start() },
    { label: 'You are light · from the middle of the Sun into an eye in Würzburg', aliases: ['Photon', 'Light', 'Lichtteilchen', 'Licht', 'Inside the Sun'], run: () => photon.start() },
    { label: 'The aquarium for agents · order out of chaos? (invented)', aliases: ['Aquarium', 'Agents', 'Tank', 'Jellyfish', 'Chaos and order', 'Aquarium für Agenten', 'Agenten', 'Chaos und Ordnung', 'Quallen'], run: () => startTank() },
    { label: 'The bench at the end of time · every star goes out (real stars, invented bench)', aliases: ['Bench', 'End of time', 'Last star', 'Light switch', 'Bank am Ende der Zeit', 'Ende der Zeit', 'Lichtschalter', 'Letzter Stern'], run: () => startBench() },
    { label: 'Life of the Sun · until it is a red giant', aliases: ['Life of the Sun', 'Red giant', 'Roter Riese', 'Sonne altern', 'Stellar evolution'], run: () => sunLife(true) },
    { label: 'Let the cat in · she pushes planets off the table', aliases: ['Cat', 'Katze', 'Kitty', 'Riesenkatze'], run: () => cat(true) },
    { label: 'Planet billiards · fling planets at each other', aliases: ['Billiards', 'Billard', 'Planeten-Billard', 'Fling'], run: () => billiards(true) },
    ...COURSES.map((c) => ({ label: `${c.name} · a race on ${c.body} (real ground, invented gates)`, aliases: [c.name, 'Race', 'Rennen', 'Course', c.id === 'main' ? 'Main' : 'Canyon'], run: () => startRace(c.id) })),
    ...Object.entries(SHIPS).map(([k, v]) => ({ label: `Fly the ${v.name} (${v.says})`, aliases: [v.name, 'Ship', 'Glider', 'Gleiter', 'Raumschiff'], run: () => changeShip(k) })),
    { label: 'Fly to the nearest life (invented)', aliases: ['Nearest life', 'Life', 'Aliens', 'Leben'], run: fromGround(() => goToLife()) },
    { label: 'Sky from the selected star', aliases: ['Sky from another star', 'Himmel'], run: fromGround(() => standHere()) },
    { label: 'Blow up the selected star · supernova on demand', aliases: ['Supernova', 'Explode'], run: fromGround(() => explode()) },
    { label: 'Undo the supernova', aliases: ['Undo'], run: () => unexplode() },
    { label: 'Clear Earth light beacon', aliases: ['Clear beacon'], run: () => clearBeacon() },
    { label: 'Fly the ship to the black hole · Sagittarius A*', aliases: ['Black hole', 'Sagittarius A*', 'Schwarzes Loch'], run: fromGround(() => { if (!travel(SGR_NAME)) toast('The catalogue is still loading: try again in a moment.'); }) },
    { label: 'Zoom out · the cosmic web', aliases: ['Cosmic web', 'Kosmisches Netz'], run: fromGround(() => zoomOut(4e5)) },
    { label: 'Zoom out · all we can see', aliases: ['Observable universe', 'All we can see', 'Universum'], run: fromGround(() => zoomOut(3.6e7)) },
    { label: 'Rewind to the Big Bang', aliases: ['Big Bang', 'Urknall', 'Turn back time'], run: fromGround(() => setRewind(params.rewind, -1)) },
    { label: 'Throw Andromeda at the Milky Way (simple model)', aliases: ['Throw Andromeda'], run: fromGround(() => throwAndromeda()) },
    { label: 'Throw in a second Sun', aliases: ['Second Sun', 'Zweite Sonne'], run: () => atHome(() => solar.params.secondSun()) },
    { label: 'Sun gravity: over 9000!', aliases: ['Over 9000', '9000'], run: () => atHome(() => solar.params.over9000()) },
    { label: 'Pluto’s revenge (invented)', aliases: ['Pluto’s revenge', 'Revenge'], run: () => plutosRevenge() },
    ...(MISHAP.spare ? [{ label: 'Full graphics again (loads the page anew)', aliases: ['Graphics', 'Quality', 'Grafik', 'Qualität'], run: () => chooseLevel(null) }] : []),
    ...(LOW ? [] : [['high', 'High'], ['standard', 'Standard']].filter(([k]) => k !== LEVEL).map(([k, n]) => ({ label: `Graphics: ${n}${k === 'high' ? ' · for a graphics card of its own' : ' · for phones and laptops'} (loads the page anew)`, aliases: ['Graphics', 'Quality', 'Grafik', 'Qualität'], run: () => chooseLevel(k) }))),
    { label: 'Frame rate · how smoothly this runs here', aliases: ['FPS', 'Frame rate', 'Performance', 'Bildrate', 'Ruckeln'], stay: true, run: () => smoothness.open() },
    { label: 'Forget me · the city peoples lose their memory of you', aliases: ['Forget me', 'Delete memory'], stay: true, run: () => forgetMe() },
    ...(meetKey ? [{ label: 'Where everybody is · other visitors in the universe', aliases: ['Players', 'Visitors', 'Who is where'], run: () => playerMap.open() }] : []),
    ...ODDITIES.map(o => ({ label: 'Go to ' + o.title, name: o.name, aliases: [o.title, ...o.aliases], secret: !o.listed,
      detail: () => searchDetail({ name: o.name }), run: () => { setMode('space'); pendingPlanet = null; setFocus(o.name); } })),
  ].map((c) => (c.stay ? c : { ...c, run: outFirst(c.run) })), later: constellations,
  mode: outFirst(setMode), experiment: outFirst(openExperiment),
  sky: () => sky, distance: searchDetail, beacon: outFirst(launchBeacon),
  discover(filter, scope) {
    if (!exo || !sky) return { entries: [], note: 'Loading the catalogue…' };
    const origin = sceneToEq(camera.position.clone().sub(sunWorld).multiplyScalar(1000).toArray());
    const range = scope === 'all' ? Infinity : Number(scope) / PC_LY;
    const nearby = scope === 'known' ? [] : sky.starsWithin(origin, range, { allCatalogue: true, includeGaia: scope !== 'all' })
      .map(s => ({ ...s, named: s.index !== undefined ? sky.starItem(s.index) : null }));
    const entries = discoverWorlds({ filter, hosts: exo.hosts, nearby, origin });
    if (filter !== 'cities') {
      entries.push({ name: 'Earth', description: 'Confirmed inhabited · 1 R⊕', distPc: Math.hypot(...origin) });
      entries.sort((a, b) => a.distPc - b.distPc);
    }
    const coverage = scope === 'known' ? 'All known exoplanets' : scope === 'all' ? 'Known exoplanets and generated HYG worlds' :
      'All known exoplanets + generated systems within ' + scope + ' ly of the camera';
    return { entries, note: coverage + '. Nearest host first. ' +
      (filter === 'earthlike' ? '0.5–1.6 Earth radii in the modelled habitable zone; atmosphere and life unknown.' :
       filter === 'habitable' ? 'Orbits in the modelled habitable zone; surface conditions unknown.' :
       'All extraterrestrial life and cities here are fictional. Land with the ship to visit.') };
  },
  go(name, item, planet, star) {
    comeOut(); setMode('space');
    pendingPlanet = null;
    if (star) {
      const suffix = planet[0];
      item = hostOfStar(star);
      planet = item.system.planets.find(p => p[0] === suffix);
    }
    if (planet) params.exo = true;
    setFocus(item?.name ?? name, item); if (item) showPick(item);
    if (planet?.[1]) {
      trackedPlanet = { host: item, planet };
      flyTo = Math.max(0.01, planet[1] * 0.4) * AU_KPC;
    }
  },
});
skyReady.then(refreshSearch);
const HELP_EARTH = 'drag: look around · wheel: zoom in · click a name: turn to it · E: back into space · ?: every key';
const HELP_SHIP = 'W / S: faster / slower · A / D, ↑ / ↓: steer · Q / E: roll · click a name: turn to it · J: fly there · Esc: leave the ship · ?: every key';
const HELP_LOCAL = 'W / S: faster / slower · A / D, ↑ / ↓: steer · Q / E: roll · click a name: turn to it · J: fly there · L: land · V: ship view · Esc: leave the ship · ?: every key';
let shipInfo = null;
const fmtYears = (y) => (y < 60 / 3.15576e7 ? `${(y * 3.15576e7).toPrecision(2)} seconds` : y < 3600 / 3.15576e7 ? `${(y * 525960).toFixed(1)} minutes` : y < 1 / 365.25 ? `${(y * 8766).toFixed(1)} hours` : y < 1 ? `${(y * 365.25).toFixed(1)} days` : y < 1e4 ? `${y.toFixed(y < 100 ? 2 : 0)} years`
  : y < 1e6 ? `${(y / 1e3).toFixed(1)} thousand years` : y < 1e9 ? `${(y / 1e6).toFixed(2)} million years` : `${(y / 1e9).toFixed(2)} billion years`);
const fmtLy = (l) => (l < 1e-9 ? `${Math.round(l * 9.4607e12).toLocaleString('en')} km` : l < 1.58e-6 ? `${(l * 9.4607e6).toPrecision(3)} million km` : l < 0.1 ? `${l * 63241 < 100 ? (l * 63241).toPrecision(3) : (l * 63241).toFixed(0)} AU` : l < 1e3 ? `${l.toFixed(l < 100 ? 2 : 0)} light-years` : l < 1e6 ? `${(l / 1e3).toFixed(1)} thousand light-years` : l < 1e9 ? `${(l / 1e6).toFixed(2)} million light-years` : `${(l / 1e9).toFixed(2)} billion light-years`);
const nines = (b) => { const n = Math.floor(-Math.log10(1 - b)); return n > 14 ? '1 − 10⁻¹⁵' : b.toFixed(Math.max(3, n + 2)); };
const fmtSpeed = (i) => (i.warp ? `${i.c < 100 ? i.c.toFixed(1) : i.c < 1e6 ? Math.round(i.c).toLocaleString('en') : i.c.toExponential(1)} c` : `${i.beta < 0.99 ? i.beta.toFixed(3) : i.gamma > 1e5 ? `(1 − ${(0.5 / (i.gamma * i.gamma)).toExponential(1)})` : nines(i.beta)} c`);
const meter = fpsMeter();
const smoothness = createPerformance({ renderer, name: glName, level: LEVEL, resized: () => dispatchEvent(new Event('resize')),
  place: () => (frontier ? 'Beyond the Frontier' : backstage.inside ? 'in the workshop' : bench ? 'on the bench at the end of time' : tank ? 'in front of the aquarium' : onSurface ? `on foot, ${surface?.placeName ?? '?'}` : `${craft.on ? 'on board' : 'space'}, ${solar.owns ? solar.focusName : realFocus?.name ?? params.focus}`), more: () => (onSurface && surface ? { detail: surface.detail } : {}) });
if (query.has('fps')) setTimeout(() => smoothness.open(true), 0);
let effSpeed = 0, lastPoolT = 0, hudTick = 0;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rows = (list) => `<table>${list.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>`;
const hms = (deg) => { const h = deg / 15; return `${Math.floor(h)}h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')}m`; };
const sgn = (x, d = 1) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(d)}°`;
function fillCredits() {
  const c = sky.counts;
  creditsEl.querySelector('div').innerHTML = `<p><a href="#sources" class="all-sources">All sources and licences</a></p>${musicCredits()}
    <p>${c.stars.toLocaleString('en')} stars (${c.withDistance.toLocaleString('en')} with a measured distance): <a href="https://www.astronexus.com/projects/hyg" target="_blank" rel="noopener">HYG database 4.1</a> by David Nash (Hipparcos, Yale Bright Star and Gliese catalogues), CC BY-SA 4.0.</p>
    <p>${c.constellations} constellations: figures from <a href="https://github.com/ofrohn/d3-celestial" target="_blank" rel="noopener">d3-celestial</a> by Olaf Frohn (BSD), names as defined by the IAU.</p>
    <p>${c.globulars} globular clusters and ${c.galaxies} galaxies: <a href="https://github.com/apace7/local_volume_database" target="_blank" rel="noopener">Local Volume Database</a> (Pace 2025), CC0.</p>
    ${exo ? `<p>${exo.counts.planets.toLocaleString('en')} planets of ${exo.counts.systems.toLocaleString('en')} other stars: <a href="https://exoplanetarchive.ipac.caltech.edu/" target="_blank" rel="noopener">NASA Exoplanet Archive</a> (Caltech/IPAC, under contract with NASA).</p>` : ''}
    <p>Faint stars within 163 light-years and the members of 17 star clusters: ESA <a href="https://www.cosmos.esa.int/gaia" target="_blank" rel="noopener">Gaia</a> Data Release 3 (via NASA/IPAC IRSA). Across a distant cluster no single star's depth can be measured; there it is drawn at random to match the cluster's width.</p>
    <p>Galaxies and quasars beyond the neighbourhood: <a href="https://www.sdss.org/" target="_blank" rel="noopener">Sloan Digital Sky Survey</a>, Data Release 17; in the far south <a href="https://heasarc.gsfc.nasa.gov/W3Browse/all/sixdfgs.html" target="_blank" rel="noopener">6dF Galaxy Survey</a>, final release (Jones et al. 2009, 2004). Microwave background: NASA / WMAP Science Team (nine-year map).</p>
    <p>Milky Way band: NASA/Goddard Space Flight Center Scientific Visualization Studio, <a href="https://svs.gsfc.nasa.gov/4851" target="_blank" rel="noopener">Deep Star Maps 2020</a>.</p>
    <p>Photographs (CC BY 4.0): ${sky.photoCredits.map((p) => `<a href="${esc(p.page)}" target="_blank" rel="noopener">${esc(p.name)}</a> – ${esc(p.credit)}`).join('; ')}.</p>
    <p>The Earth: NASA <a href="https://visibleearth.nasa.gov/collection/1484/blue-marble" target="_blank" rel="noopener">Blue Marble</a>; heights from <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a> (NASA, NOAA, USGS; EU-DEM, produced using Copernicus data and information funded by the European Union); coastlines: Natural Earth. Würzburg: buildings © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, Overture Maps Foundation (ODbL), and their measured shapes: Bayerische Vermessungsverwaltung – <a href="https://www.geodaten.bayern.de" target="_blank" rel="noopener">www.geodaten.bayern.de</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, changed); land cover © ESA WorldCover 2021 (CC BY 4.0); contains modified Copernicus Sentinel data 2025. Grossglockner: heights © offene Daten Österreichs, Digitales Geländemodell (CC BY 3.0 AT); roads and land cover as in Würzburg; contains modified Copernicus Sentinel data 2023.</p>
    <p>Mars: heights from the laser altimeter MOLA on Mars Global Surveyor (NASA/GSFC), colours from the Viking orbiters (NASA/JPL), both as published by <a href="https://astrogeology.usgs.gov/" target="_blank" rel="noopener">USGS Astrogeology</a>.</p>
    <p>Earth from space: land © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, changed), over NASA's Blue Marble; clouds of 20 March 2026 from NOAA's weather satellite mosaic GMGSI; lights at night: VIIRS, Light Every Night, World Bank and NOAA (CC BY 4.0, changed). Invented: the clouds near the poles, the finest detail of all clouds. Drawn larger than life: mountains (4 times as steep), the air (twice as thick), the height of the clouds.</p>
    <p>Moons, dwarf planets and Mercury, from the same place: Moon (Clementine, Lunar Reconnaissance Orbiter), Mercury (MESSENGER), Phobos (Viking), Ceres (Dawn), Io, Europa, Ganymede and Callisto (Galileo, Voyager), Enceladus and Rhea (Cassini), Triton (Voyager 2), Pluto and Charon (New Horizons). Shapes are measured on the Moon, Mercury, Ceres, Pluto and Charon. Invented: the colours of the grey pictures (after published ones), what no probe has seen of Pluto, Charon and Triton, relief on the other moons, and everything smaller than a few kilometres. The relief of Mars is drawn 1.8 times too steep from space.</p>
    <p>Jupiter, Saturn, Uranus and Neptune: NASA, ESA, <a href="https://archive.stsci.edu/hlsp/opal" target="_blank" rel="noopener">Hubble OPAL programme</a> (A. Simon), exposures of 2020 to 2022, laid out as maps for this page; Saturn's rings from the same exposures. Contrast is raised. Invented: Uranus' far south, Neptune's far north and Saturn south of its rings (nobody could see them then), a patch of Jupiter where a moon stood before it, the finest wisps of cloud and the finest ringlets.</p>
    <p class="note">The five large galaxies are a simulation. Everything else here is measured, and shown for today only.</p>`;
  creditsEl.querySelector('.all-sources').addEventListener('click', (e) => { e.preventDefault(); window.planetariumLegal?.open('sources'); });
}
const southNow = () => params.south && cosmos?.state.southern === 'ready';
function updateHud() {
  if (!halo) return;
  const today = halo.t < 0.02;
  if (craft.on && shipInfo) return updateShipHud();
  const z = redshift();
  if (z > 0.005) { // the clock has been turned back
    const age = ageGyr(1 / (1 + z));
    timeEl.textContent = `${age >= 1 ? `${age.toFixed(2)} billion years` : age >= 0.001 ? `${(age * 1000).toFixed(age < 0.01 ? 1 : 0)} million years` : `${Math.round(age * 1e6).toLocaleString('en')} thousand years`} after the Big Bang`;
    speedEl.textContent = `redshift ${z < 10 ? z.toFixed(2) : Math.round(z).toLocaleString('en')} · everything ${z < 9 ? (1 + z).toFixed(2) : Math.round(1 + z).toLocaleString('en')} × closer together · afterglow ${temperatureK(z) < 100 ? temperatureK(z).toFixed(1) : Math.round(temperatureK(z)).toLocaleString('en')} K · ${meter.fps.toFixed(0)} fps`;
    eventEl.textContent = epoch(z);
    infoEl.innerHTML = cosmos?.state.loaded ? `<div class="note">The dots are galaxies whose distances were measured by the Sloan${southNow() ? ' and 6dF surveys' : ' survey'}. Going back they crowd together; before about half a billion years there were none. The picture rides along with the expansion, so the frame stays the same while everything in it grows denser.</div>` : '';
    return;
  }
  timeEl.textContent = sight.on ? (sight.home ? `The sky from ${sight.home.name}` : sight.horizon ? `${fmtUTC(sight.ms)} UTC` : 'The sky from Earth') : today ? 'Today' : `Today + ${fmtT(halo.t)}`;
  const want = Math.pow(10, params.speedExp);
  if (collision.on) {
    collision.show(); collision.held(params.paused); infoEl.innerHTML = ''; eventEl.textContent = performance.now() < toastUntil ? toastText : ''; const c = collision.state;
    timeEl.textContent = c.ready ? `Today + ${fmtT(c.t)}` : 'Building two galaxies…';
    speedEl.textContent = c.ready ? `${params.paused ? 'time stands still' : `up to ${want.toFixed(0)} million years per second`} · ${c.n.toLocaleString('en')} particles pull on each other, ${c.stars.toLocaleString('en')} stars · ${meter.fps.toFixed(0)} fps` : '';
    return;
  }
  const lag = !params.paused && effSpeed < 0.8 * want ? ` (running at ${effSpeed.toFixed(0)} – CPU limit)` : '';
  speedEl.textContent = (sight.on
    ? `${sight.horizon && !sight.home ? `${Math.abs(sight.lat).toFixed(2)}° ${sight.lat < 0 ? 'S' : 'N'}, ${Math.abs(sight.lon).toFixed(2)}° ${sight.lon < 0 ? 'W' : 'E'} · ` : ''}field of view ${earth.view.fov >= 1 ? earth.view.fov.toFixed(0) : earth.view.fov.toFixed(2)}°`
    : `${params.paused ? 'time stands still' : `${want.toFixed(0)} million years per second${lag}`} · ${((S?.n ?? 0) + mw.n).toLocaleString('en')} simulated stars${mwStatus ? ` · ${mwStatus}` : ''}`)
    + ` · ${meter.fps.toFixed(0)} fps`;
  eventEl.textContent = sight.on
    ? (sight.home ? `Standing at ${sight.home.name}, ${fmtLy((sight.home.distPc ?? 0) * PC_LY)} from home. The constellation figures still join the same stars: see how they have shifted. The Sun is marked.`
      : sight.horizon && earthInfo?.sunAlt > -6 ? 'The Sun is up at this place and time: in reality the sky would be too bright for stars.' : '')
    : today && params.paused ? 'The real sky as measured today: pick a destination with Search, click a name, or look at the sky from Earth. Space lets the future run.'
      : !today && halo.t < 150 ? 'The real sky is only known for today; it fades as the simulation runs on. “Restart from today” brings it back.' : '';
  if (clockCtl.$input !== document.activeElement && sight.horizon) { clock.text = fmtUTC(sight.ms); clockCtl.updateDisplay(); }

  let html = '';
  if (sight.on && earthInfo) {
    const list = [['Looking at', `RA ${hms(earthInfo.ra)}, Dec ${sgn(earthInfo.dec)}`]];
    if (sight.horizon) list.push(['Compass, height', `${earthInfo.az.toFixed(0)}° (${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(earthInfo.az / 45) % 8]}), ${sgn(earthInfo.alt, 0)}`]);
    html += rows(list);
  }
  if (realFocus && sky) {
    const d = sky.describe(realFocus);
    if (trackedPlanet?.host === realFocus) {
      html += '<h2>' + esc(planetName(realFocus.system.name, trackedPlanet.planet[0])) + '</h2>'
        + rows([['Camera to planet', distanceText(focusPoint(tmpC).distanceTo(camera.position) / AU_KPC)]]);
    }
    html += `<h2>${esc(d.name)}</h2>${rows([['', d.kind], ...d.rows].filter((r) => r[1]))}`
      + (d.system && exo ? planetFacts(d.system) : '')
      + (d.note ? `<div class="note">${esc(d.note)}</div>` : '')
      + (d.credit ? `<div class="note">Photograph: ${esc(d.credit.text)} (${esc(d.credit.license)})</div>` : '');
  } else if (!sight.on) {
    if (mw.ready && camera.position.distanceTo(gal[iMW].pos) < 80 && halo.t < 3500) html += `<h2>Milky Way</h2>${rows(mw.facts())}`;
    const d = sep(iMW, iM31);
    html += rows([
      ['Milky Way – Andromeda', `${d > 30 ? `${(d * KPC_MLY).toFixed(2)} million` : `${(d * KPC_MLY * 1000).toFixed(0)} thousand`} light-years (${d.toFixed(0)} kpc)`],
      ['Relative speed', `${relSpeed(iMW, iM31).toFixed(0)} km/s`],
      ["Andromeda's sideways speed today", `${params.m31Tangential} km/s`],
    ]);
  }
  const survey = !sight.on && cosmos?.state.loaded && camera.position.distanceTo(sunWorld) > 8000 && params.web;
  if (params.evidence) {
    const facts = evidence(realFocus, survey && (southNow() ? 'Sloan and 6dF survey' : 'Sloan survey'));
    if (facts.length) html += rows(facts);
  }
  if (survey) {
    const c = cosmos.state.counts, south = southNow() ? cosmos.tell().sixdf : null, d = camera.position.distanceTo(sunWorld);
    html += `<div class="note">${c.galaxies.toLocaleString('en')} galaxies (yellowish) and ${c.quasars.toLocaleString('en')} quasars (blue) of the ${(c.inSurvey.galaxies + c.inSurvey.quasars).toLocaleString('en')} with distances measured by the Sloan Digital Sky Survey${south ? `, and ${south.shown.toLocaleString('en')} of the 6dF Galaxy Survey in the far south` : ''}. The dark wedges are unsurveyed, not empty.${params.surveyZ < 0.25 ? ` Shown up to redshift ${params.surveyZ.toFixed(3)}, without the quasars, which are all further out.` : ''}${d > 2e6 ? ' The patterned shell is the microwave background, 46 billion light-years away: the edge of what can be seen.' : ''}</div>`;
  }
  if (!sight.on && sky && today) {
    const dl = camera.position.distanceTo(sunWorld) * 1000 * PC_LY;
    html += rows([['Camera – Sun', dl >= 1e9 ? `${(dl / 1e9).toFixed(2)} billion light-years` : dl >= 1e6 ? `${(dl / 1e6).toFixed(dl >= 1e8 ? 0 : 2)} million light-years` : dl >= 1e4 ? `${Math.round(dl / 1000).toLocaleString('en')} thousand light-years` : `${dl < 100 ? dl.toFixed(1) : Math.round(dl).toLocaleString('en')} light-years`]]);
  }
  html += lightFacts();
  if (performance.now() < toastUntil) eventEl.textContent = toastText;
  infoEl.innerHTML = html + (events.length && !sight.on ? `<ul class="events">${events.map((e) => `<li>${e}</li>`).join('')}</ul>` : '');
}

function planetFacts(sys) {
  const t = exo.table(sys), shown = t.slice(0, 9);
  if (!t.length) return `<div class="note">No planets${sys.invented ? ' (invented: none known, none made up for this star)' : ''}.</div>`;
  return `<table class="planets"><tr><th>${t.length} ${sys.invented ? 'invented' : 'known'} planet${t.length === 1 ? '' : 's'}</th><th>size</th><th>orbit</th><th>year</th></tr>${shown.map((p) =>
    `<tr${p.inHz ? ' class="hz"' : ''}><td>${esc(p.name)}${p.kind ? ` <span>${esc(p.kind)}</span>` : ''}</td><td>${esc(p.size || 'Unknown')}</td><td>${esc(p.orbit || 'Unknown')}</td><td>${esc(p.year || 'Unknown')}</td></tr>`).join('')}</table>`
    + `<div class="note">${t.some((p) => p.inHz) ? 'Green: inside the habitable zone, where water could be liquid. ' : ''}${sys.invented ? '<b>Invented.</b> No planets are known around this star; these follow what surveys find around stars of its type (numbers, sizes, spacing), seeded by the star so they stay the same. Fly here in the ship to land on them.' : sys.real ? 'Zoom in to see the orbits, with the planets where they are today.'
      : `Zoom in to see the system to scale. Sizes of the orbits and lengths of the years are measured; ${sys.transit ? 'the orbits are edge-on as seen from the Sun (the planets pass in front of their star)' : 'how the orbits are tilted is not known and is drawn at an arbitrary angle'}. Where each planet is today is not known either.`}</div>`
    + rows(sys.real ? [] : [...beltsOf(sys).map((b) => [{ inner: 'Asteroid belt', outer: 'Outer belt', cloud: 'Comet cloud' }[b.kind], beltText(b)]), ['Moons', 'invented, where shown']]);
}

// What light travel time means here: how old the picture of the selected thing is, what somebody here would see
// of Earth, and how far the news of the supernova has come.
function lightFacts() {
  if (!sky || (halo?.t ?? 0) > 0.02) return '';
  const list = [], camLy = sight.on ? 0 : camera.position.distanceTo(sunWorld) / LY_KPC;
  if (params.lightTime) {
    if (realFocus && !(realFocus.isSun && sight.on) && realFocus.kind !== 'con') {
      const d = sky.world(realFocus, tmpA).distanceTo(sight.on ? sunWorld : camera.position) / LY_KPC;
      if (d > 0.5) list.push([`Light from ${realFocus.name}`, `left ${fmtYears(d)} ago: you see it as it was ${d < 12000 ? 'in ' : ''}${lookback(d).when}`]);
    }
    if (camLy > 0.5) { const l = lookback(travelYears(camLy)); list.push(['Earth, seen from here', `${l.when}: ${l.what}`]); }
  }
  let html = list.length ? rows(list) : '';
  if (holeInfo && holeInfo.r < 3e4 && !sight.on) {
    const r = Math.max(holeInfo.r, 1.0005), km = holeInfo.r * SGR_A.rsKm;
    html += `<h2>Sagittarius A*</h2>${rows([
      ['Distance from its centre', `${holeInfo.r < 100 ? holeInfo.r.toFixed(2) : Math.round(holeInfo.r).toLocaleString('en')} Schwarzschild radii = ${km < 1e9 ? `${(km / 1e6).toFixed(1)} million km` : `${(km / 1.495979e8).toFixed(1)} AU`}`],
      ['Black disc in the sky', `${(2 * shadowAngle(r) * 180 / Math.PI).toPrecision(3)}° across`],
      ['A clock hovering here', holeInfo.r < 1 ? 'cannot exist' : `runs ${hoverDilation(r) < 1.001 ? 'like one far away' : `${hoverDilation(r).toFixed(3)} × slower than one far away`}`],
    ])}<div class="note">The bending of light is computed. The star background is the Milky Way as seen from the Sun, standing in for a sky nobody has photographed${params.disk ? '; the bright disc is what a feeding black hole has, the real Sgr A* is nearly starving' : ''}. Zoom out to see the S-stars race round it.</div>`;
  }
  if (sStars && sStars.state.shown > 0.3 && !sight.on) {
    html += `<h2>The S-stars</h2>${rows([['Shown in the year', sStars.state.year.toFixed(1)], ['Clock', 'one year per second']])}<div class="note">Hot young stars on tight orbits around Sagittarius A*. S2 comes within 120 AU of the black hole every 16 years, at 2.5 % of the speed of light; following it for 26 years weighed the hole at 4.3 million Suns. Orbits: Gillessen et al. 2017.</div>`;
  }
  const n = boom?.nova;
  if (n?.item) {
    const toEarth = (n.item.distPc ?? 0) * PC_LY, lum = Math.pow(10, (4.83 - n.item.absMag) / 2.5);
    const r = [['At the star', `${fmtYears(n.t)} since the explosion`]];
    if (n.seen < 0) r.push(['Seen from here', `nothing yet. The star looks untouched; the flash arrives in ${fmtYears(-n.seen)}`]);
    else r.push(['Seen from here', `${n.seen * 365.25 < 1000 ? `day ${Math.floor(n.seen * 365.25) + 1}` : fmtYears(n.seen)} after the flash${n.mag < 6.5 ? `, magnitude ${n.mag.toFixed(1)} (${brightnessWords(n.mag)})` : ', faded from sight'}`],
      ['Shell of gas', `${fmtLy(0.04 * n.seen)} across, growing at 6,000 km/s`]);
    if (params.lightTime && toEarth > 0) r.push(['Flash at Earth', n.t < toEarth ? `in ${fmtYears(toEarth - n.t)}` : `passed ${fmtYears(n.t - toEarth)} ago`]);
    html += `<h2>Supernova: ${esc(n.item.name)}</h2>${rows(r)}`
      + (lum < 3000 ? `<div class="note">In reality ${esc(n.item.name)} could not do this: only stars of more than about eight solar masses end in such an explosion. You asked for it anyway.</div>` : '');
  }
  return html;
}

// --- on board among the planets: the laser, landing and taking off, the bucket list -------------------
const AU_KM = 149597870.7;
const fmtKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : km < 1e5 ? `${km < 100 ? km.toFixed(1) : Math.round(km).toLocaleString('en')} km`
  : km < 7.5e6 ? `${(km / 1e6).toPrecision(3)} million km` : `${(km / AU_KM).toPrecision(3)} AU`);
const fmtKmS = (kms) => (kms < 1 ? `${Math.round(kms * 1000)} m/s` : kms < 3e4 ? `${kms < 100 ? kms.toFixed(1) : Math.round(kms).toLocaleString('en')} km/s`
  : `${(kms / 299792.458).toPrecision(3)} × the speed of light`);
// things to do in the Solar system (src/surface completes them)
const MISSIONS = [
  { id: 'deliver-crate', text: 'Bring the crate from Earth to Mars', action: 'drop', item: 'crate', where: 'Mars', done: false },
  { id: 'jupiter-dump', text: 'Take a dump on Jupiter', action: 'poop', where: 'Jupiter', done: false },
  { id: 'pluto-drink', text: 'Have a drink on Pluto', action: 'drink', where: 'Pluto', done: false },
];
// what has been destroyed; while on a surface, the surface module keeps the count (and hands it back on leaving)
const tally = { galaxies: 0, creatures: 0, sages: 0, buildings: 0, rocks: 0, trees: 0, celestial: 0, stars: 0 };
const gravityPanel = createGravityPanel(document.getElementById('gravity'));
let carrying = [];                 // what the astronaut has with them, from world to world
let surface = null, surfaceLoading = null, onSurface = null, surfacePanel = '';
const surfaceHud = { departures, board: () => (gates.on ? gates.hide() ?? true : gates.show()), say: (text, seconds = 5) => toast(text, seconds), setPanel: (html) => { surfacePanel = html; }, elsewhere: () => standingIn(lateral.away), pad: () => (pad?.on ? { help: padHelp(whatNow()), words: forPad } : null), soundOn: () => params.sound, toggleSound: () => setSound(!params.sound), nextStation, mapOn: () => params.map, siege: (g) => court.siege(g), curtain: (on, text) => court.curtain(on, text) };

// on board, close over a planet: it fills the view, and the stars' names would float on top of it
const planetBelow = () => { if (!craft.local) return false; const L = LL(), st = L.pilot.state; return st.nearest > 0 && st.alt < 0.6 * L.radiusAU(st.nearest); };
// 0..1: how the air glows round the ship on the way down (looks, not physics: the cruise drive is invented)
const entryGlow = (air, speed) => Math.min(1, 2.2 * Math.sqrt(Math.max(0, air)) * (speed / 1500) ** 1.5);
const entryHeat = () => (craft.local && ground.alt < 3e5 && surface?.descent.planet ? entryGlow(surface.descent.air, Math.abs(LL().pilot.state.speed) * AU_M) : 0);
function toggleShipView() {
  showShip = !showShip;
  document.getElementById('ship-view').setAttribute('aria-pressed', String(showShip));
}
// which ship one flies: 'kestrel', 'halcyon', 'rocket', or nothing: the next one
function changeShip(to = null) {
  const name = to === null ? nextShip() : chooseShip(to); if (!name) return null; const b = document.getElementById('ship-kind'); b.textContent = name;
  toast(`${name}: ${craftNow().says}.`); return shipKind();
}
document.getElementById('ship-kind').textContent = craftNow().name; document.getElementById('ship-kind').onclick = () => changeShip();
function toggleWeapon() {
  galaxyWeapon = !galaxyWeapon;
  const button = document.getElementById('ship-weapon');
  button.textContent = galaxyWeapon ? 'Galaxy pulse' : 'Laser';
  button.setAttribute('aria-pressed', String(galaxyWeapon));
  toast(galaxyWeapon ? 'Galaxy pulse armed (fictional). Aim at a galaxy from outside it.' : 'Planet and star laser armed.');
}
document.getElementById('ship-view').onclick = toggleShipView;
document.getElementById('ship-weapon').onclick = toggleWeapon;
document.getElementById('ship-fire').onclick = () => { if (craft.on && !onSurface) fireLaser(); };
for (const button of flightControls.querySelectorAll('button')) {
  button.addEventListener('keydown', e => { if (e.code === 'Space') e.stopPropagation(); });
}
function fireGalaxyPulse() {
  // Galaxy centres in the same scene coordinates as the ship. Use a snapshot
  // of positions for catalogue galaxies; simulated centres continue to move.
  const targets = gal.map(g => ({ name: g.def.name, radius: Math.max(1, g.def.stars.Rmax ?? g.def.stars.bulgeA ?? 1),
    position: () => g.pos }));
  for (const it of sky?.items ?? []) if (it.kind === 'gal') {
    const pos = new THREE.Vector3();
    targets.push({ name: it.name, radius: Math.max(0.2, it.sizePc / 1000), position: () => sky.world(it, pos) });
  }
  const hit = aimGalaxy(targets, camera.position, camera.getWorldDirection(new THREE.Vector3()));
  if (!hit) { toast('Galaxy pulse missed. Aim at a galaxy from outside its disc.'); return; }
  if (!bursts.start(hit)) { toast('Pulse already active, or too many galaxies reforming. Give them a moment.'); return; }
  tally.galaxies++;
  toast(hit.name + ' · POOF! Now reforming from the dust (fictional effect).', 7);
  emitApi('galaxy-burst', { galaxy: hit.name });
}
function fireLaser() {
  shipView ??= createShipView(renderer, LOW);
  shipView.fire(galaxyWeapon);
  if (galaxyWeapon) { fireGalaxyPulse(); return; }
  if (craft.local) {
    const i = LL().fireLaser();
    if (lowNow() && i === LL().pilot.state.ref) { toast(`The laser refuses: ${bodyName(i)} is what you are flying over. It has read the manual.`, 4); return; }
    if (i >= LL().sim.n) shootOddity(i - LL().sim.n);
    else if (i >= 0) blowUpBody(i);
    return;
  }
  if (!sky) return;
  // out among the stars: the brightest star within about a degree of the nose
  const it = sky.aimStar(sky.state.camLocal, sceneToEq(ship.forward(tmpA).toArray()), 0.02);
  if (!it || it.isSun) { toast('The beam fades into the dark. Aim at a star: the brightest one within a degree of the nose is hit.'); return; }
  realFocus = it; explode(); tally.stars++; emitApi('supernova', { star: it.name });
  toast(`Direct hit: ${it.name} goes supernova. Its light needs time to reach you, so watch the countdown.`, 8);
}
function shootOddity(o) {
  solar.shootOdd(o); endTrip(); LL().pilot.state.aim = -1;
  emitApi('destroyed', { body: ODDITIES[o].name, moons: [] });
  toast(ODDITIES[o].sat ? `You shot ${ODDITIES[o].title}. The ground station will spend a week looking for the mistake in its own software. R brings everything back.`
    : o === 0 ? 'You shot the Roadster. The warranty does not cover lasers. Starman kept both hands where you could see them. R brings everything back.'
    : 'You destroyed Russell’s teapot. Now nobody can prove it was ever here. R brings everything back.', 10);
}
// Two ways to ruin the Solar system. From anywhere: the camera or the ship goes there first.
let prank = null;
// one: whoever starts something else there gives up the eclipse first, for its end would undo what was just started
function atHome(run, chase = false) {
  endViews(); photon.end(); glass.stop();
  if (!chase && !onSurface) moonChase.end();
  if (onSurface) { toast('Not while you are standing on something. Take off first.'); return false; }
  visiting = null; pickCard.hide();
  if (craft.on) setShip(false);
  if (sight.on) setEarth(false);
  if (solar.owns) { run(); return true; }
  prank = run; ensureToday(); setFocus('Sun');
  return true;
}
function oops(on) { return atHome(() => { const was = solar.sunGone; if (solar.oops(on) !== was) emitApi('oops', { sun: !solar.sunGone }); }); }
// --- the Sun's whole life (src/solar/evolution.js), with a timeline over the scene ------------------------------------
let sunPanel = null; // made when it is first opened
function ageSun(age) {
  let now; try { now = solar.setAge(age); } catch (e) { if (e instanceof RangeError) return null; throw e; }
  for (const body of now.eaten) emitApi('engulfed', { body, age });
  if (now.eaten.length) toast(`${now.eaten.join(' and ')} ${now.eaten.length > 1 ? 'are' : 'is'} inside the Sun now.`, 6);
  return now;
}
solar.onYoung = () => { sunPanel?.hide(); if (location.hash === '#sun') history.replaceState(history.state, '', location.pathname + location.search); emitApi('sunlife', { on: false }); };
// age: billion years; true: open the timeline today; false: back to today; nothing: only tell
function sunLife(age) {
  const tell = () => { const a = solar.aging; return a && { age: a.age, mass: a.mass, radius: a.radius, radiusAU: a.radiusAU, luminosity: a.luminosity, tempK: a.tempK, hz: [...a.hz], phase: a.phase, earth: { state: a.earth.state, stage: a.earth.stage, distanceAU: a.earth.a, sunlight: a.earth.flux } }; };
  if (age === undefined) return tell();
  if (age === false) { solar.stopAging(); return null; }
  const to = age === true ? solar.aging?.age ?? TODAY_GYR : Number(age);
  if (!(to >= START_GYR && to <= END_GYR)) return null;
  if (solar.swarmActive) { toast('Switch off the satellite swarm first: it would not survive this.'); return null; }
  sunPanel ??= createSunPanel(document.getElementById('sun-life'), { setAge: ageSun, close: () => solar.stopAging(), when: solar.whenText });
  const go = () => { const fresh = !solar.aging; if (fresh) { solar.terraform(0, 0); solar.setFocus('Sun'); } ageSun(to); if (fresh) solar.setFocus('Sun'); sunPanel.show(to); emitApi('sunlife', { on: true, age: to }); };
  atHome(go);
  return tell();
}
// Phobos torn into a ring (src/solar/phobos.js)
const phobosPanel = createPhobosPanel(document.getElementById('phobos'), { end: () => phobos(false), again: () => phobos(true), hold: () => { params.paused = !params.paused; pause.manual(); } });
function phobos(on = true) {
  if (!on) return solar.phobos(false);
  if (onSurface) { toast('Not while you are standing on something. Take off first.'); return false; }
  if (solar.swarmActive) { toast('Switch off the satellite swarm first: it would not survive this.'); return false; }
  atHome(() => { solar.terraform(0, 0); solar.stopAging(); solar.resetSim(); params.paused = false; pause.manual(); if (!solar.phobos(true)) toast('Mars or Phobos is missing. Press R to put everything back.', 6); });
  return true;
}
// the cat (src/solar/cat.js). what: true or a planet lets her in, 'no', 'stroke', false: shoo
const catPanel = createCatPanel(document.getElementById('cat'), { shoo: () => cat(false), no: () => cat('no'), stroke: () => cat('stroke'), offer: (name) => cat(name), list: () => solar.cat.list() });
function cat(what = true) {
  if (what === false) return solar.cat.stop();
  if (what === 'no') return solar.cat.no();
  if (what === 'stroke') return solar.cat.stroke();
  const name = typeof what === 'string' ? BODIES.find((b) => b.name.toLowerCase() === what.trim().toLowerCase())?.name : null; if (typeof what === 'string' && (!name || !solar.cat.fits(name))) return false;
  if (solar.cat.on) return solar.cat.start(name), true;
  if (frontier || bench || tank) return false;      // a scene of its own has the page
  if (onSurface) { toast('Not while you are standing on something. Take off first.'); return false; }
  if (solar.swarmActive) { toast('Switch off the satellite swarm first: she would chase all of it.'); return false; }
  return atHome(() => { solar.stopAging(); if (solar.tearing) solar.resetSim(); params.paused = false; pause.manual(); solar.cat.start(name); });
}
solar.onCat = (e) => {
  if (e.what === 'missing') toast(`The cat did not come. Cats do that. (${e.message})`, 8);
  if (e.what === 'nothing') toast('There is nothing left on the table that she could push. Press R to put everything back.', 7);
  if (e.what === 'done') toast('Nothing is left on the table. The cat has gone to sleep on something warm. Press R to put everything back.', 10);
  if (e.what === 'shooed') toast(e.fallen ? `She leaves as if it had been her own idea. ${e.fallen === 1 ? 'One planet is' : `${e.fallen} planets are`} missing; R puts everything back.` : 'She leaves as if it had been her own idea.', 6);
  emitApi('cat', e);
};
solar.onPhobos = (e) => {
  if (e.what === 'failed') toast(`Phobos could not be calculated here (${e.message}).`, 9);
  if (e.what === 'heap') toast('Look closer: Phobos is a heap of boulders, and little holds it together.', 6);
  if (e.what === 'breaks') toast('Mars pulls harder on the near side than on the far side. Phobos gives way.', 6);
  if (e.what === 'done') toast('Mars has rings. It took fifty million years, or one coffee.', 7);
  emitApi('phobos', e);
};
function plutosRevenge() { return atHome(() => { if (solar.revenge()) emitApi('revenge', { body: 'Pluto', target: 'Earth' }); }); }
const oopsBtn = document.getElementById('oops');
oopsBtn.onclick = (e) => { oops(); if (e.detail) oopsBtn.blur(); };
oopsBtn.onkeydown = (e) => { if (e.code === 'Space') e.stopPropagation(); };
function showOops() {
  if (solar.aging && (!solar.owns || craft.on || onSurface || sight.on)) solar.stopAging();   // nobody flies or lands in that future yet
  const show = solar.owns && !craft.on && !onSurface && !sight.on && !solar.swarmActive && !solar.aging && (solar.sunGone || (solar.focusName === 'Sun' && solar.sim.massMult[0] > 0));
  if (oopsBtn.hidden === show) oopsBtn.hidden = !show;
  const text = solar.sunGone ? 'Put the Sun back' : 'Oops';
  if (oopsBtn.textContent !== text) { oopsBtn.textContent = text; oopsBtn.title = solar.sunGone ? '' : 'Do not press'; }
}
// Planet billiards (src/solar/billiards.js): the button turns it on, after that planets can be dragged
const cueBtn = document.getElementById('billiards'), rackBtn = document.getElementById('rack');
function billiards(on = !solar.billiards.on) {
  if (!on) { solar.billiards.turn(false); return true; }
  return atHome(() => { solar.billiards.turn(true); solar.table(); toast('Planet billiards. Drag a planet and let go: the drag is its new speed. Slow ones merge, fast ones shatter.', 9); });
}
solar.onImpact = (hit) => emitApi('impact', hit);
solar.onThrow = (shot) => { emitApi('fling', shot); if (!shot.hits) toast(`${shot.body} is off at ${Math.round(shot.kmS)} km/s, and nothing seems to be in its way. Gravity may disagree.`, 6); };
function fling(name, how) {
  if (onSurface || craft.on || sight.on || !solar.owns || solar.swarmActive) return null; // only from the table: billiards(true) goes there
  const shot = solar.billiards.throwNow(name, how); if (shot) solar.onThrow(shot);
  return shot;
}
cueBtn.onclick = (e) => { billiards(); if (e.detail) cueBtn.blur(); };
rackBtn.onclick = (e) => { solar.resetSim(); solar.table(); toast('Every planet is back where it is today.'); if (e.detail) rackBtn.blur(); };
for (const b of [cueBtn, rackBtn]) b.onkeydown = (e) => { if (e.code === 'Space') e.stopPropagation(); };
const catBtn = document.getElementById('cat-in');
catBtn.onclick = (e) => { cat(true); if (e.detail) catBtn.blur(); };
catBtn.onkeydown = (e) => { if (e.code === 'Space') e.stopPropagation(); };
function showBilliards() {
  const show = solar.owns && !craft.on && !onSurface && !sight.on && !solar.swarmActive && !solar.aging && !solar.tearBusy, on = solar.billiards.on;
  if (cueBtn.hidden === show) cueBtn.hidden = !show;
  if (catBtn.hidden === show) catBtn.hidden = !show;
  if (solar.cat.on || solar.cat.coming) { if (!solar.owns || craft.on || onSurface || sight.on) solar.cat.stop('unseen'); }
  if (rackBtn.hidden === (show && solar.billiards.thrown)) rackBtn.hidden = !rackBtn.hidden;
  if (cueBtn.getAttribute('aria-pressed') !== String(on)) { cueBtn.setAttribute('aria-pressed', String(on)); }
}
function blowUpBody(i) {
  const name = bodyName(i), moons = (craft.local === 'exo' || onSurface?.layer === 'exo' ? exoLayer : solar).blowUp(i);
  if (!onSurface) tally.celestial++;
  emitApi('destroyed', { body: name, moons: moons ?? [] });
  if (i === 0 && exoHost && (craft.local === 'exo' || onSurface?.layer === 'exo')) { // another star: it goes supernova
    realFocus = exoHost; explode(); if (!onSurface) tally.stars++; emitApi('supernova', { star: exoHost.name });
    toast(`You shot ${name}, and it goes supernova. Its planets are next in line for the blast wave.`, 10);
    return;
  }
  if (i === 0) toast('You shot the Sun, and it explodes. (Real stars do not do that when shot – but you are God.) Without it the planets fly off in straight lines. R brings everything back.', 12);
  else toast(`${name} is gone.${moons?.length && craft.local === 'exo' ? ` ${moons.join(', ')} went with it.` : moons?.length ? ` ${moons.join(', ')} ${moons.length > 1 ? 'fly' : 'flies'} on with ${moons.length > 1 ? 'their' : 'its'} own speed, now round the Sun – some may leave the Solar system for good.` : ''} Real gravity takes it from here. R brings everything back.`, 10);
}
// The last metres by hand (src/game): offered as soon as the place to land is known, for whoever asks. Without that the ship lands itself, as ever
const progress = createProgress({ storage: () => window.localStorage }), landerPanel = createLanderPanel(document.getElementById('lander'));
const byHand = { get hand() { return craft.local && !onSurface ? surface?.descent.hand : null; }, get flying() { return !!this.hand?.flying; }, get armed() { return !!this.hand?.armed; }, get offered() { return !!this.hand && surface.descent.canLandByHand; } };
// Expedition into the unknown (src/game/expedition.js): the same flying, landing and walking as ever, with a price and a purpose
const expedition = createExpedition({ kept: progress.expedition, save: progress.save });
const office = createExpeditionPanel({ gauge: document.getElementById('trip-gauge'), sheet: document.getElementById('expedition'), exp: expedition, host: { launch: () => setOut(), giveUp: () => expedition.giveUp(), changed: () => {} } });
Object.defineProperty(expedition, 'hold', { get: () => office.on || court.on || gates.on || ideas.on });       // (nobody loses air while reading)
// Conquering worlds, and a dynasty in the manner of Zeus (src/game/empire.js): on the ground in reign.js, from space the crowns
const empire = createEmpire({ kept: progress.empire, save: progress.save, away: () => !!(lateral.away || histories.away) });
const court = createEmpirePanel({ sheet: document.getElementById('empire'), gauge: document.getElementById('siege'), curtain: document.getElementById('curtain'), empire, host: {
  people: () => nearestCity(), practise() { afresh(); empire.raiding = true; if (!empire.own('Sun/Moon')) guide.start('empire'); const i = solar.indexOf('Moon'); worldOnFoot(i, () => sunnyOn(i)); },
  go(star, world) { afresh(); empire.raiding = true; if (!empire.own(`${star}/${world}`)) guide.start('empire'); if (/ rock \d+$/.test(world)) { visit(world); return; } if (star === 'Sun' && world in WORLDS && solar.indexOf(world) > 0 && solar.indexOf(world) !== solar.EARTH) { const i = solar.indexOf(world); worldOnFoot(i, () => sunnyOn(i)); return; } visit(star === 'Sun' ? world : star, star === 'Sun' ? null : world); },
} });
// the city world of a known star that is nearest to the Sun: { star, world, distLy }
const cityNear = {};
function nearestCity(friendly = false) { // friendly: not a people that hunts whoever does not introduce themselves (peoples.js)
  const key = friendly ? 'friendly' : 'any'; if (cityNear[key] || !exo) return cityNear[key] ?? null; const far = (h) => Math.hypot(...h.local);
  for (const h of exo.hosts.filter((q) => !q.isSun && q.system && q.local).sort((a, b) => far(a) - far(b))) { const w = livingWorlds(h.system).find((q) => q.kind === 'city' && !(friendly && peopleOf({ name: q.planet }).hostile)); if (w) return (cityNear[key] = { star: h.name, world: w.planet, distLy: far(h) * 3.26156 }); }
  return null;
}
// The spaceport of a city world: its flights go to real stars with something to land on. One's own ship takes off, and once it
// is clear of the ground the journey begins like any other (visit)
let flightsOf = null, boarded = null;
function departures() {
  const here = onSurface?.layer === 'exo' ? exoHost : null; if (!exo || !here) return []; if (flightsOf?.here !== here) flightsOf = { here, list: listOf(exo.hosts.some((h) => h.isSun) ? exo.hosts : [...exo.hosts, { name: 'Sun', isSun: true, system: {} }], here) }; return flightsOf.list;
}
const gates = createDepartures({ sheet: document.getElementById('departures'), host: { flights: departures, name: () => surface?.port?.name ?? 'Spaceport', go: (star) => depart(star) } });
function depart(star) {
  if (!onSurface || !surface?.active || !(star === 'Sun' || sky?.find(star)) || star === exoHost?.name) return false; if (!surface.depart()) { toast('The flight leaves from the spaceport.'); return false; }
  gates.hide(); clearInterval(boarded?.timer); emitApi('spaceport', { body: bodyName(onSurface.body), what: 'depart', to: star });
  toast(`Flight to ${star === 'Sun' ? 'the Earth' : star}, now boarding. All passengers: you. Seat belts are mandatory, hope is optional.`, 7);
  const mine = boarded = { star, t: 0 };
  mine.timer = setInterval(() => {
    mine.t += 0.25; const st = craft.local && !onSurface ? LL().pilot.state : null; if (trip || visiting || mine.t > 60 || (!onSurface && !craft.on)) { clearInterval(mine.timer); return; }      // (somebody has other plans)
    if (st && st.alt * AU_KM > 8) { clearInterval(mine.timer); visit(star); }
  }, 250);
  return true;
}
function toSpaceport() {
  if (onSurface && surface?.port) return surface.toPort(); const c = nearestCity(true); if (!c) return false;
  if (onSurface) { toast('Take off first: only the ship can go there.'); return false; } visit(c.star, c.world); return true;
}
const inLy = (it) => (it?.isSun || !it?.local ? [0, 0, 0] : Array.from(it.local, (v) => v * 3.26156));
function placeOf(layer, i) {
  const L = layer === 'exo' ? exoLayer : solar, o = L.bodyAU(0, new THREE.Vector3()), b = L.bodyAU(i, new THREE.Vector3()).sub(o); return { star: layer === 'exo' ? exoHost.name : 'Sun', body: layer === 'exo' ? exoLayer.name(i) : BODIES[i].name, au: b.toArray(), ly: layer === 'exo' ? inLy(exoHost) : [0, 0, 0] };
}
const escapeKmS = (g, layer, i) => Math.sqrt(2 * g * (layer === 'exo' ? exoLayer : solar).radiusAU(i) * AU_M) / 1000;
// from the edge of the page into the first orbit, or on with the trip that waits
function setOut() {
  if (expedition.on) return true; if (vr.state.presenting || frontier || bench || tank) return false; afresh(); setShip(true); if (!craft.on) return false; besideBody(solar.EARTH, 1.45, 0.4);
  if (!expedition.resume()) expedition.start(placeOf('sun', solar.EARTH)); if (!expedition.state.trips) guide.start('expedition'); refreshGui(); return true;
}
function touchedDown(layer, i, spec, grade = null) {
  if (!expedition.on || lateral.away || histories.away) return; expedition.land(placeOf(layer, i), { name: spec.name ?? bodyName(i), tempK: spec.tempK, pressureBar: spec.pressureBar || 0, g: spec.g, esc: escapeKmS(spec.g, layer, i) }, grade);
}
const NEWS = {
  start: () => (touch?.on ? 'Off you go. Tap a world and fly there; the gauge says what it costs.' : 'Off you go. Click a world and press J to fly there; the gauge says what it costs.'), resume: () => 'Back on duty. The ship flew home in the meantime, and the fuel for that is gone.',
  tow: (e) => `Out of fuel. The towing service came${e.lost ? `, and took your ${e.lost} ${e.lost === 1 ? 'find' : 'finds'} as payment` : ''}. They left you 40 units and a leaflet.`, leak: (e) => `The landing cost you ${Math.round(e.leak)} units of fuel. They are now part of the landscape.`,
  over: () => 'Expedition called off. Officially, it never happened.',
};
function questFrame(dt) {
  if (!(onSurface && surface?.active)) for (let e; (e = expedition.next());) { const { what, ...more } = e; tripNews(what, more); }
  const st = craft.local && !onSurface ? LL().pilot.state : null; let to = null;
  if (expedition.on && craft.on && !onSurface) {
    const layer = craft.local === 'exo' ? 'exo' : 'sun';
    if (st?.aim > 0 && st.aim < LL().sim.n) { const p = placeOf(layer, st.aim), L = LL(), g = layer === 'exo' ? exoLayer.world(st.aim)?.g : null, home = p.star === 'Sun' && p.body === 'Earth', esc = g ? escapeKmS(g, layer, st.aim) : Math.sqrt(2 * L.sim.mass[st.aim] * gravity.GM_SUN / (L.radiusAU(st.aim) * AU_M)) / 1000; to = { name: p.body, there: legCost(expedition.from, p), back: home ? 0 : liftCost(esc) + legCost(p, expedition.home) }; }
    else if (course?.it?.local && !course.it.isSun) { const p = { star: course.it.name, body: '', au: [0, 0, 0], ly: inLy(course.it) }; if (p.star !== expedition.from.star) to = { name: p.star, there: legCost(expedition.from, p), back: legCost(p, expedition.home) }; }
  }
  office.update(dt, onSurface && surface?.active ? 'foot' : craft.on && !onSurface ? 'ship' : null, to);
}
function tripNews(what, more) {
  if (what === 'home') setTimeout(() => { if (!expedition.open && onSurface) office.show(more); }, 3200); else if (NEWS[what]) toast(NEWS[what](more), 7);
  emitApi('expedition', { what, ...more });
}
let offered = false;
function landByHand(on) {
  const h = byHand.hand; if (!h) return false; const pl = LL().pilot;
  if (!on) { const was = h.flying || h.armed; h.stop(); if (was) { pl.state.throttle = 0.5; toast('The autopilot takes over again.', 3); } return was; }
  if (h.flying) return true; if (!byHand.offered) return false;
  h.armed = true; pl.state.throttle = Math.max(pl.state.throttle, 0.5); pl.state.hands = 9;
  toast('You have the ship from 130 metres on. Come down slower than 2.4 m/s, in the blue ring.', 6); return true;
}
function handFrame() {
  const h = byHand.hand; landerPanel.update(h?.state ?? null, !touch?.on);
  document.body.classList.toggle('low', !!lowNow());
  if (byHand.offered && !h.armed) { if (!offered) { offered = true; if (performance.now() > toastUntil) toast(touch?.on ? 'Landing site ahead. By hand: land the ship yourself.' : 'Landing site ahead. G: land the ship yourself.', 5); } } else if (!byHand.offered) offered = false;
}
function handlePilot(ev) {
  if (!ev) return;
  if (ev.type === 'burn') {
    LL().pilot.takeoff(ev.body, ev.up, LL().radiusAU(ev.body) * AU_KM * 2);
    toast(`You flew into ${bodyName(ev.body)}. At thousands of degrees on the surface (and millions inside) the ship lasted no time at all. A new one waits at a safer distance.`, 8);
  } else if (ev.type === 'land') {
    if (!surface?.descent.spec) return;           // (the ground is still being loaded: the ship waits above it)
    const layer = craft.local === 'exo' ? 'exo' : 'sun', d = surface.descent, body = bodyName(ev.body), marks = d.hand.take();
    let text = null, game = null;
    if (marks) { const kept = progress.landed(`${layer === 'exo' ? exoHost.name : 'Sun'}/${body}`, marks); text = verdict(marks, kept, body, progress.summary.worlds); game = { grade: marks.grade, points: marks.points, sinkMs: +marks.sink.toFixed(2), driftMs: +marks.drift.toFixed(2), offM: +marks.off.toFixed(1), fuel: +marks.fuel.toFixed(2), bumps: marks.bumps, record: kept.record, first: kept.first }; }
    bound = null; emitApi('land', { body, system: exoHost?.name ?? 'Sun', ...(game && { byHand: game }) });
    onSurface = { layer, body: ev.body, up: ev.up, u: d.spec.ground.frame.u0, spec: null };
    touchedDown(layer, ev.body, d.spec, marks?.grade ?? null);
    pack(); onSurface.spec = d.touchdown(text); onFoot();
  }
}
// The planet close below as the ground's builder (src/surface/descent.js) wants it: its map, its shape and how it is
// turned right now, and what it is like at any place on it.
const AU_M = AU_KM * 1000, RAD = Math.PI / 180, unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
// degrees north and east -> the place on the Earth's map
const onMap = (lat, lon) => { const a = lat * RAD, o = (lon + 180) * RAD; return [-Math.cos(o) * Math.cos(a), Math.sin(a), Math.sin(o) * Math.cos(a)]; };
let measured = null, measuring = false;      // the measured ground, once it is loaded
function planetFor(layer, i) {
  const exo = layer === 'exo', L = exo ? exoLayer : solar, sim = L.sim, earth = !exo && i === solar.EARTH;
  return L.planet(i, {
    // near a place with measured ground it is that ground, and a ship that comes down close to one goes to its landing spot
    start: earth ? (u) => {
      const { lat, lon } = siteLatLon(u), goal = placeInReach(lat, lon - 180), here = placeNear(lat, lon - 180); if (!goal || measured?.dir !== goal.dir) return goal && measuring ? undefined : null;
      if (goal.open && here) return { u };             // (in the mountains there is room everywhere)
      const s = placeStart(measured, lat, lon - 180); return { u: onMap(s.lat, s.lon) };
    } : !exo && i === solar.MARS ? () => (solar.marsReady ? null : undefined) : !exo ? () => (solar.waiting(i) ? undefined : null) : null,      // (nobody lands on a mapped world before its map is there)
    spec(frame, landing, map) {
      const up = unit(frame.O), more = { tally, map, frame, ...(exo && { host: exoHost.name, sunName: exoHost.name, sunColor: exoLayer.starColor() }) };
      if (earth && measured && !landing) {        // seen from the air: the measured ground in its true colours
        const { lat, lon } = siteLatLon(frame.u0), o = offsetFrom(measured, lat, lon - 180); if (Math.hypot(o.x, o.z) < 40000) more.place = placeAt(measured, o.x, o.z);
      }
      if (landing && !exo) {
        const name = BODIES[i].name; more.missions = MISSIONS.filter((m) => m.where === name && !m.done);
        more.pickups = earth && !MISSIONS[0].done && !carrying.includes('crate') ? ['crate'] : [];
        const { lat, lon } = siteLatLon(frame.u0), near = earth && placeNear(lat, lon - 180);
        if (near && measured?.dir === near.dir) {
          const o = offsetFrom(near, lat, lon - 180), s = placeStart(measured, lat, lon - 180); more.place = placeAt(measured, o.x, o.z);
          const q = offsetFrom(near, s.lat, s.lon); if (Math.hypot(q.x - o.x, q.z - o.z) < 20) { more.view = s.view; more.home = s.name === placeStart(measured).name && near.dir === PLACES[0].dir; }      // (home: src/game/trophies.js)
        }
      }
      const spec = solarSpec(sim, i, up, more); spec.home = !!more.home;
      if (!exo && solar.sunGone) { spec.sun.dir = [0, -1, 0]; for (const b of spec.sky.bodies) b.lit = 0; } // no Sun: night, everywhere
      return spec;
    },
  });
}
const measure = (dir) => (measuring = true, loadPlace(dir)).then((p) => (measured = p)).catch((e) => { console.warn('Measured ground not available:', e); return null; }).finally(() => { measuring = false; });

// Which side the autopilot comes down on (approach.js): home from an expedition to where the finds are on show, above
// Würzburg and by day; on an expedition, and on a visit to another star, on the side with daylight. Whoever steers decides.
let daySide = -1, homeTold = false;
const HOME = { lat: 49.79, lon: 9.93 }, homing = (L, st) => L === solar && st.aim === solar.EARTH && expedition.homing && !histories.away && solar.sim.alive[solar.EARTH];
function wayRound(i, P, B) {
  const L = LL(), st = L.pilot.state; if (!(i > 0) || i >= L.sim.n || L.sim.defs[i].guest) return; const R = L.radiusAU(i), rel = P.map((v, k) => v - B[k]); let to = null;
  if (homing(L, st)) { const u = onMap(HOME.lat, HOME.lon); to = roundTo(rel, planetFor('sun', i).globe.map((r) => r[0] * u[0] + r[1] * u[1] + r[2] * u[2]), R); }
  else if (expedition.on || (L !== solar && i === daySide)) { const S0 = L.bodyAU(0, tmpA); to = roundToDay(rel, [S0.x - B[0], S0.y - B[1], S0.z - B[2]], R); }
  if (to) for (let k = 0; k < 3; k++) B[k] += to[k];
}
// close to home the clock goes on to the next daylight, unless the planets are somebody's own work by now: a new date would undo it
function homeward(L, st) {
  if (!homing(L, st)) { homeTold = false; return; } const i = solar.EARTH; if (homeTold || st.ref !== i || st.alt > 30 * L.radiusAU(i)) return; homeTold = true;
  const e = 3 * i, q = solar.sim.pos, now = solar.dateMs(), t = asEverybodySees('sun') ? daylightAt(now, HOME.lat, HOME.lon, [q[0] - q[e], q[2] - q[e + 2], q[e + 1] - q[1]]) : now; if (t !== now) solar.setDate(t);
  toast(`Homeward, to Würzburg${t !== now ? '. The ship waited for daylight there' : ''}. Steer to land somewhere else.`, 6);
}
// Close over a planet the picture passes from its globe to its ground (surface.descent), and the ship flies by the height
// of the real hills. fade: how much of the picture the ground has
let ground = { fade: 0, alt: Infinity };
function descend(dt) {
  ground = { fade: 0, alt: Infinity };
  const L = craft.local && !vr.state.presenting ? LL() : null, pl = L?.pilot, st = pl?.state, i = st?.nearest; if (L) { pl.bend = wayRound; homeward(L, st); }
  if (L === solar && i === solar.EARTH && histories.away) { // nobody has worked out the ground of the other histories: the ship stays above their clouds
    const R = L.radiusAU(i); if (surface?.descent.planet) endDescent();
    pl.surf = { body: i, floor: 0.12 * R, least: 3 / AU_M, height: (rel) => Math.hypot(...rel) - R, guide: () => null };
    if (st.alt < 0.2 * R && !warned) { warned = true; toast('This Earth has no ground yet, only a view. The ship stops above the clouds.', 7); } else if (st.alt > 0.5 * R) warned = false;
    return;
  }
  if (!L || !(i > 0) || i >= L.sim.n || st.ref !== i || !L.sim.alive[i] || L.sim.defs[i].guest || L.billiards?.molten(i) || st.alt > 1.5 * L.radiusAU(i)) { endDescent(); return; }
  readySurface();
  const d = surface?.descent, layer = L === solar ? 'sun' : 'exo', R = L.radiusAU(i), key = L.planetKey(i);
  if (d?.planet && (d.planet.key !== key || heldAt !== L.sim.t + (L.t ?? 0))) endDescent();       // another planet, or another date
  const p = d?.planet ?? planetFor(layer, i), back = invertRows(p.globe), m = st.rel.map((v) => v * AU_M), high = heightAbove(back, m) / AU_M;
  if (d && !d.planet && high < readyFrom(R, 1 / AU_KM)) { L.hold = true; heldAt = L.sim.t + (L.t ?? 0); d.open(p); if (layer === 'sun' && i === solar.EARTH) { measureBelow(p, st.rel, back); } }
  else if (d?.planet && high > 1.3 * readyFrom(R, 1 / AU_KM)) { endDescent(); return; }
  if (d?.planet && layer === 'sun' && i === solar.EARTH) measureBelow(p, st.rel, back);
  surface?.setEclipse(L === solar && i === solar.EARTH && d?.planet ? solar.eclipseSky() : null, unit(back.map((r) => r[0] * st.rel[0] + r[1] * st.rel[1] + r[2] * st.rel[2])));
  const as = (v) => ({ pos: v.rel.map((x) => x * AU_M), quat: v.quat, fov: viewFov, throttle: st.throttle, hands: st.hands });
  pl.surf = { body: i, floor: d?.there ? 0 : waitAt(R), least: 3 / AU_M,
    height: (rel) => { const v = rel.map((x) => x * AU_M); return (d?.planet ? d.heightOver(v) : heightAbove(back, v)) / AU_M; },
    low: d?.planet && { get on() { return d.lowFlight.on; }, pull: d.lowFlight.pull, fly: (t, throttle, boost) => { const to = d.lowFlight.fly(t, throttle, boost); return { ...to, rel: to.pos.map((x) => x / AU_M), speed: to.speed / AU_M }; } },
    guide: (v, t, speed) => { const to = d?.guide(as(v), t, speed * AU_M); return to && { ...to, rel: to.pos.map((x) => x / AU_M), speed: to.speed / AU_M }; } };
  if (d?.planet) lowFrame(d, pl, R, as);
  if (d?.planet) ground = d.fly(as({ rel: st.rel, quat: pl.quat }), dt) ?? ground;
}
// the measured ground that is nearest to the ship, once it comes near enough for it to be seen
function measureBelow(p, rel, back) {
  const d = surface.descent, u = unit(back.map((r) => r[0] * rel[0] + r[1] * rel[1] + r[2] * rel[2])), { lat, lon } = siteLatLon(u), goal = placeInReach(lat, lon - 180, 170000);
  if (!goal || measuring || d.landing) return; if (measured?.dir === goal.dir) { d.setPlace(measured); const s = placeStart(measured, lat, lon - 180), o = offsetFrom(measured, s.lat, s.lon); loadHouses(measured, o.x, o.z, 1500); if (!LOW) { loadShapes(measured, o.x, o.z, 1500); loadGardens(measured, o.x, o.z, 1500); } return; }
  measure(goal.dir).then((q) => { if (q && surface.descent.planet === p && !d.landing) d.setPlace(q); });
}
let heldAt = null, warned = false;
// Low flight (src/game/lowflight.js): it begins by itself for whoever steers close above the ground, and ends high up, or
// as soon as the ship has somewhere to go (also down to the landing: L). wanted: from here on, whether somebody steers or not
const lowNow = () => (craft.local && !onSurface && surface?.descent.lowFlight.on ? surface.descent.lowFlight : null);
let lowWanted = null, lowTold = false;
function lowFrame(d, pl, R, as) {
  const st = pl.state, low = d.lowFlight, bound = st.aim >= 0 || !!st.far;
  if (low.on) { if (bound || d.tooHigh) endLow(d, pl); return; }
  if (bound) lowWanted = null;
  if (lowWanted?.heightM) {        // (put there by lowOver: it waits high up until the ground is known)
    st.speed = 0; if (!d.there || !d.ready || measuring) return; const h = d.heightOver(st.rel.map((v) => v * AU_M)) - lowWanted.heightM, l = Math.hypot(...st.rel) * AU_M;
    for (let k = 0; k < 3; k++) st.rel[k] *= 1 - h / l; st.speed = 0.6 * lowWanted.throttle * fastest(R) / AU_M; lowWanted.heightM = 0; d.lower(h); }
  if (bound || !d.canSkim() || !(lowWanted || (st.hands < 1.5 && st.throttle > 0.02))) return;
  if (!d.skim(as({ rel: st.rel, quat: pl.quat }), st.speed * AU_M)) return;
  const m = low.model.state.P; for (let k = 0; k < 3; k++) st.rel[k] = m[k] / AU_M;
  if (lowWanted?.follow) low.follow(lowWanted.follow); const run = lowWanted?.course; if (run && d.race(run)) { lowTold = true; toast(`${run.hello} ${touch?.on ? 'The stick steers.' : 'Arrows steer, Shift boosts.'}`, 8); } lowWanted = null; emitApi('lowflight', { on: true, body: bodyName(st.nearest) });
  if (!lowTold) { lowTold = true; toast(touch?.on ? 'Low flight. The stick steers, Hold height follows the hills, Land takes you down.' : 'Low flight. Arrows or A / D steer, G holds the height above the hills, Q / E roll, L lands.', 7); }
}
// Low above a place of the Solar system at once, without the way there. holdM: metres above every hill, or null
async function lowOver(i, { lat, lon }, { headingDeg = 0, heightM = 300, holdM = null, throttle = 0.5, day = false } = {}) {
  if (vr.state.presenting) return false; if (onSurface) leaveSurface(); if (sight.on) setEarth(false); setShip(false); const token = landing = {}, near = i === solar.EARTH ? placeInReach(lat, lon) : null; ensureToday();
  await Promise.all([i === solar.EARTH ? solar.earthMaps : i === solar.MARS ? solar.marsMaps : solar.mapped(i), readySurface(), near && measure(near.dir)]); if (token !== landing || onSurface || craft.on || !solar.sim.alive[i]) return false;
  if (!solar.owns) solar.take(new THREE.Vector3(1, 1, 1)); endDescent(); solar.settle();
  if (day && i === solar.EARTH) { const e = 3 * i, q = solar.sim.pos, now = solar.dateMs(), t = daylightAt(now, lat, lon, [q[0] - q[e], q[2] - q[e + 2], q[e + 1] - q[1]]); if (t !== now) solar.setDate(t); }
  if (day && i !== solar.EARTH) {      // the clock is put forward by up to a day and a bit; worlds that turn more slowly stay as they are
    const now = solar.dateMs(), u = onMap(lat, lon), high = () => { const e = 3 * i, q = solar.sim.pos, s = [q[0] - q[e], q[2] - q[e + 2], q[e + 1] - q[1]]; return planetFor('sun', i).globe.reduce((sum, r, k) => sum + s[k] * (r[0] * u[0] + r[1] * u[1] + r[2] * u[2]), 0) / Math.hypot(...s); };
    let k = 0; while (high() < 0.45 && ++k < 27) solar.setDate(now + k * 3600000); if (k === 27) solar.setDate(now);
  }
  setShip(true, true); if (craft.local !== 'sun') return false;
  const { globe, R } = planetFor('sun', i), put = (a, o) => { const u = onMap(a, o); return globe.map((r) => r[0] * u[0] + r[1] * u[1] + r[2] * u[2]); }, h = headingDeg * RAD, e = 1e-4;
  const at = put(lat, lon), to = put(lat + e * Math.cos(h), lon + e * Math.sin(h) / Math.max(0.05, Math.cos(lat * RAD))), nose = new THREE.Vector3(...to).sub(new THREE.Vector3(...at)).normalize(), up = new THREE.Vector3(...at).normalize();
  const k = (Math.hypot(...at) + 0.004 * R + 9000) / Math.hypot(...at) / AU_M; solar.pilot.place(i, at.map((v) => v * k), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), nose, up)));
  solar.pilot.state.throttle = throttle; lowWanted = { follow: holdM, heightM, throttle }; return true;
}
// A race through the gates of a course (src/game/course.js). id: which one; nothing: the other one, or the first
async function startRace(id = null) {
  const c = id === null ? COURSES[(COURSES.findIndex((x) => x.id === lastRace) + 1) % COURSES.length] : courseOf(id); if (!c) return false; const i = solar.indexOf(c.body); if (!(i > 0) || !solar.sim.alive[i]) { toast(`The course is on ${c.body}. There is no ${c.body}. Somebody should look into that.`); return false; }
  lastRace = c.id; if (!await lowOver(i, c, { headingDeg: c.headingDeg, heightM: c.heightM, throttle: 0.55, day: true })) return false; lowWanted.course = c; surface.raced = raceNews; return true;
}
let lastRace = null;
function raceNews(e) {
  const c = e.course; emitApi('race', { what: e.what, course: c.id, gate: e.gate, hit: e.hit, timeS: e.time, missed: e.missed });
  if (e.what === 'start') toast(e.hit ? 'Go!' : 'The clock runs. The gate would have been the round thing.', 3);
  else if (e.what === 'miss') toast(`Missed by ${Math.max(1, Math.round(e.off - RING))} m. ${PENALTY} seconds on top.`, 3);
  else if (e.what === 'flash') {
    const v = lowNow()?.state.speedMs ?? 0, f = fineFor(v * 3.6); flashEl.style.background = '#fff'; flashEl.style.opacity = 0.85; setTimeout(() => { flashEl.style.opacity = 0; setTimeout(() => { flashEl.style.background = ''; }, 400); }, 70);
    if (f) { later(() => toast(`Flash! ${f.measured} km/h in a 100 zone: ${f.euros} €, ${f.points} points, ${f.months} months on foot. The camera also fines spaceships.`, 6)); emitApi('fine', { ...f, ship: true }); }
  } else if (e.what === 'end') { const { was, record } = progress.raced(c.id, e.time); toast(`${c.name}: ${raceClock(e.time)}${e.missed ? `, ${e.missed} missed` : ''}. ${raceVerdict({ time: e.time, missed: e.missed, total: c.gates, best: was })}`, 10); emitApi('race', { what: 'result', course: c.id, timeS: e.time, missed: e.missed, record }); }
}
const later = (f) => setTimeout(f, 250);
function endLow(d, pl) {
  const to = d.lowFlight.end(); if (!to) return; const st = pl.state; for (let k = 0; k < 3; k++) st.rel[k] = to.pos[k] / AU_M;
  pl.quat.copy(to.quat); st.speed = to.speed / AU_M; st.hands = 9; emitApi('lowflight', { on: false, body: bodyName(st.nearest) });
}
function holdHeight(h) {
  const low = lowNow(); if (!low) return null; const was = low.state.followM, now = low.follow(h === undefined ? (was === null ? true : null) : h);
  toast(now === null ? 'Free flight again.' : `Holding ${Math.round(now)} m above whatever is down there. ${touch?.on ? 'The stick' : 'Up and down'} changes it.`, 4); return now;
}
function endDescent() {
  surface?.setEclipse(null);
  if (surface?.descent.planet && !onSurface) surface.descent.close();
  for (const L of [solar, exoLayer]) if (L) { if (L.hold) L.hold = false; if (L.pilot?.surf) L.pilot.surf = null; }
}
// On foot at once, without a flight. u: the place on the body's map; token: whoever goes elsewhere in the meantime wins
async function landOn(i, u, layer = craft.local === 'exo' ? 'exo' : 'sun', { token = {}, top = null, view = null, clock = null } = {}) {
  endViews(); landing = token; visiting = null; solar.stopAging();
  const { lat, lon } = siteLatLon(u), near = layer === 'sun' && i === solar.EARTH ? placeNear(lat, lon - 180) : null;
  const [place] = await Promise.all([near && measure(near.dir).then(async (p) => { if (p) { const o = offsetFrom(p, lat, lon - 180); await Promise.all([loadHouses(p, o.x, o.z, 1500), LOW ? null : loadShapes(p, o.x, o.z, 1200), LOW ? null : loadGardens(p, o.x, o.z, 1700)]); } return p; }), layer === 'sun' && (i === solar.EARTH ? solar.earthMaps : i === solar.MARS ? solar.marsMaps : solar.mapped(i)), readySurface()]);
  if (token !== landing || onSurface) return;
  const L = layer === 'exo' ? exoLayer : solar;
  endDescent(); L.settle(); clock?.(); L.hold = true; heldAt = L.sim.t + (L.t ?? 0);
  const spec = surface.descent.direct(planetFor(layer, i), u, { place, east: !!place });
  if (top) { const f = spec.ground.frame, [x, , z] = f.at(top.u), d = Math.hypot(x - f.x0, z - f.z0); spec.view = { yaw: Math.atan2(f.x0 - x, f.z0 - z), pitch: 0.5 * Math.atan((top.m - spec.ground.field.height(u)) / d) }; }
  if (view) spec.view = view;
  onSurface = { layer, body: i, up: unit(spec.ground.frame.O), u: spec.ground.frame.u0, spec };   // (a city's ground begins at the nearest plaza)
  touchedDown(layer, i, spec); pack(); surface.enter(spec); onFoot();
}
// On foot above one of the towns in the measured country west of Würzburg, by day
async function toTown(name) {
  toast(`To ${name}: measured ground, real roads and buildings, all the way to Würzburg. If it is night there, the clock is put forward to the next day.`, 6);
  const token = landing = {}, p = await measure('wuerzburg'), at = p?.wide?.starts.find((s) => s.name === name); if (token !== landing || !at) return false;
  leaveSurface(); if (craft.on) setShip(false); startOnEarth(pointAt(p, at.x, -at.y), { day: true }); return true;
}
// Würzburg rolled up into a tube (src/surface/tube.js, invented). on: true, false, or the other of the two. From anywhere: first
// to a place by the river from where the fortress will hang overhead
async function rollUp(on) {
  const here = () => !!(onSurface && surface?.active && surface.tube); if (vr.state.presenting) { toast('Not with a headset on. We tried, and we would like to spare you.', 5); return false; } glass.stop();
  if (on === false || (on === undefined && here() && (surface.tube.on || surface.tube.busy))) return here() && surface.roll(false);
  if (here() && (surface.tube.possible || surface.tube.on)) return surface.roll(true);
  photon.end(); const token = landing = {}, p = await measure(PIECE.dir); if (token !== landing) return false; if (!p) { toast('The map of Würzburg has not loaded, and without a map there is nothing to roll up.', 6); return false; }
  leaveSurface(); if (craft.on) setShip(false); toast('To the Main, just upstream of Würzburg. If it is night there, the clock is put forward to the next day.', 6);
  await startOnEarth(pointAt(p, ...PIECE.stand), { day: true }); return here() && surface.tube.possible && surface.roll(true);
}
// To the foot of the highest mountain near by: on the world one stands on or is close to, else on the Earth, where that is
// the measured ground round the Grossglockner
async function toMountains() {
  const st = craft.local && !onSurface ? LL().pilot.state : null, layer = onSurface?.layer ?? (craft.local === 'exo' ? 'exo' : 'sun');
  const i = onSurface?.body ?? (st && st.nearest > 0 && st.alt < 30 * LL().radiusAU(st.nearest) ? st.nearest : solar.EARTH), earth = layer === 'sun' && i === solar.EARTH;
  if (craft.local === 'exo' && !onSurface && !(st?.nearest > 0)) { toast('Fly up to one of the planets first. Mountains are attached to planets.', 5); return false; }
  if (earth) {
    leaveSurface(); if (craft.on) setShip(false); toast('To the Grossglockner, 3,798 m: measured ground, and the real High Alpine Road. If it is night there, the clock is put forward to the next day.', 7);
    const token = landing = {}, p = await measure('glockner'); if (token !== landing || !p) return false; const s = placeStart(p); startOnEarth({ lat: s.lat, lon: s.lon }, { day: true }); return true;
  }
  const token = landing = {}, L = layer === 'exo' ? exoLayer : solar, name = bodyName(i); await readySurface(); if (token !== landing || L.sim.defs[i].guest || !L.sim.alive[i]) return false;
  const p = planetFor(layer, i), from = onSurface ? surface.spot : unit(st.rel.map((_, k) => invertRows(p.globe)[k].reduce((s, v, q) => s + v * st.rel[q], 0)));
  if (p.gas || p.kind === 'city' || p.R < 60000) { toast(p.gas ? `${name} has no ground, so its mountains are strictly theoretical.` : p.kind === 'city' ? `${name} was flattened for the city. The mountains are in the foundations now.` : `${name} is too small for mountains. It is more of a mountain itself.`, 6); return false; }
  leaveSurface(); const m = surface.descent.mountain(p, from);
  if (!m) { toast(`No high mountains found on ${name}.`, 5); landOn(i, from, layer, { token }); return false; }
  if (layer === 'sun' && !solar.owns) solar.take(new THREE.Vector3(1, 1, 1));
  await landOn(i, m.u, layer, { token, top: m.summit });
  toast(`${m.summit.name} (invented), ${Math.round(m.summit.m).toLocaleString('en')} m. ${p.kind === 'ice' ? 'The ice is hard as rock and the view is free.' : 'The shape is made up; how it was made follows real mountains.'} The rover climbs further than you would think.`, 9);
  return true;
}
// 'lat,lon' or { lat, lon } -> { lat, lon }, or null if that is no place on the Earth
function earthPoint(v) {
  const [lat, lon] = typeof v === 'string' ? (v.trim() ? v.split(',').map(Number) : []) : [v?.lat, v?.lon].map(Number);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
// what the inhabitants of the city worlds remember of this visitor: in this browser, nowhere else
const minds = createMinds({ storage: () => window.localStorage });
// their remarks from a language model: being tried out, so only with ?folk-ai in the address, and only after a yes
const voice = query.has('folk-ai') ? createVoice({ storage: () => window.localStorage }) : null;
if (voice) {
  const folkAI = { on: voice.on };
  gui.add(folkAI, 'on').name('Lanternfolk speak (AI)').onChange((v) => { voice.on = v && window.confirm(CONSENT); if (folkAI.on !== voice.on) { folkAI.on = voice.on; gui.controllersRecursive().forEach((c) => c.object === folkAI && c.updateDisplay()); } });
}
// Other visitors (src/net): only with the key, and only after a yes
const visitors = meetKey ? createVisitors({
  key: meetKey,
  url: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/live`, toast, emit: (type, d) => emitApi(type, d), near: () => (onSurface && surface?.others) || [], where: whereIAm, tellOf: (p) => describe(p, knowPlaces),
  here() {
    if (!onSurface || !surface?.active) return null; const { layer, body: i } = onSurface, name = bodyName(i);
    const at = { host: layer === 'exo' ? exoHost.name : 'Sun', name, u: surface.spot, R: surface.globeR, days: daysOf(layer) }; if (asEverybodySees(layer)) return at;
    const changes = changesOf(layer); return changes ? { ...at, changes } : { why: 'You are in a universe of your own making now, and too much has happened in it to invite anybody. The others are in the one where it did not.' };
  },
  offer: askOnCard, setDays: setDaysHere,
}) : null;
// Whoever is with others on a world can have their date (days since J2000) there, and a universe of one's own can be made again on another
// page from a short recipe (src/net/fork.js)
function daysOf(layer) { return layer === 'exo' ? exoLayer.t : daysAt(solar.dateMs()); }
function changesOf(layer) { if (histories.away || lateral.away) return null; const c = (layer === 'exo' ? exoLayer : solar).changes(); return c && !isPlain(c) ? c : null; }
function remake(layer, days, recipe = PLAIN) {
  if (layer === 'exo' && boom?.nova.item && boom.nova.item === exoLayer.it) unexplode();      // (or its blast wave would take the planets again)
  (layer === 'exo' ? exoLayer : solar).remake(days, recipe);
}
// another date around one's boots: the same place is landed on again, behind a cloud
async function setDaysHere(days, plain = false) {
  const was = onSurface; if (!was || !surface?.active || growing || steamEl.classList.contains('on')) return false; const { layer, body } = was, own = !plain && !asEverybodySees(layer); if (own && !changesOf(layer)) return false;
  steamEl.classList.add('on');
  try {
    await new Promise((done) => setTimeout(done, 750)); if (onSurface !== was || !surface.active) return false;
    const u = surface.spot, view = { ...surface.gaze }, recipe = own ? changesOf(layer) : PLAIN; if (!recipe) return false;
    leaveSurface(); await landOn(body, u, layer, { view, clock: () => remake(layer, days, recipe) }); return !!onSurface;
  } finally { setTimeout(() => steamEl.classList.remove('on'), 250); }
}
// out of a universe of one's own, into the one that everybody shares, today
async function toEverybody() {
  if (lateral.away || histories.away) { toast('You have come here sideways. The same drive leads back.', 5); return false; }
  if (onSurface) return setDaysHere(daysAt(), true); if (craft.local || solar.owns) remake(craft.local === 'exo' ? 'exo' : 'sun', daysAt()); toast('Everything is as it is for everybody, today.', 5); return true;
}
// a question to one side, which goes away by itself. The mouse may be caught by the view: then Y is the answer
const offerEl = document.getElementById('offer'); let offerNow = null;
function askOnCard(o) {
  clearTimeout(offerNow?.timer); offerNow = o; offerEl.hidden = !o; if (!o) return;
  const text = document.createElement('p'), yes = document.createElement('button'), no = document.createElement('button'); text.textContent = o.text; yes.type = no.type = 'button'; yes.textContent = touch?.on ? o.yes : `${o.yes} (Y)`; no.textContent = 'No, thanks';
  yes.onclick = () => answerCard(true); no.onclick = () => answerCard(false); offerEl.replaceChildren(text, yes, no); o.timer = setTimeout(() => { if (offerNow === o) askOnCard(null); }, 30000);
}
addEventListener('keydown', (e) => { if (offerNow && e.key?.toLowerCase() === 'y' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) { e.stopImmediatePropagation(); answerCard(true); } }, true);
function answerCard(yes) { const o = offerNow; if (!o) return false; askOnCard(null); if (yes) o.act(); return true; }
// nothing blown up and no other gravity: otherwise it is a parallel universe. The date does not count. The page's clock runs
// ahead while one looks at the planets, the ground does not change with it, and only the light may differ between visitors
function asEverybodySees(layer) {
  const L = layer === 'exo' ? exoLayer : solar, s = L.sim; if (s.gMult !== undefined && s.gMult !== 1) return false;
  if (!untouched(s)) return false;
  return layer === 'exo' || (!solar.sunGone && !solar.angry && !solar.aging && !solar.billiards.thrown && !solar.cat.on && !solar.terra && solar.terraTo === null && !solar.tearing && !histories.away);
}
if (visitors) {
  const f = gui.addFolder('Other visitors (private)'), v = { on: visitors.on, gesture: '–', invite: () => visitors.share(), who: () => playerMap.open(), time: () => visitors.offerTime(), home: () => toEverybody() };
  f.add(v, 'on').name('See other visitors').onChange((on) => { visitors.turn(on); v.on = visitors.on; refreshGui(); });
  f.add(v, 'gesture', ['–', ...EMOTES.map((e) => e.id)]).name('Gesture (keys 1 to 9)').onChange((g) => { if (g === '–') return; if (!visitors.emote(g)) toast('A gesture needs a world to stand on, a connection, and a moment since the last one.', 4); v.gesture = '–'; refreshGui(); });
  f.add(v, 'invite').name('Invite someone here (copy link)'); f.add(v, 'time').name('Offer my time to those near by'); f.add(v, 'home').name('Back to everybody’s universe'); f.add(v, 'who').name('Who is where');
  visitors.changed = () => { v.on = visitors.on; refreshGui(); };
}
gui.$children.append(Object.assign(document.createElement('p'), { className: 'more-settings', textContent: 'More appears where it does something: on board, among the galaxies, in the view from Earth. To start something, use Ideas or Search.' }));
// ---- where in the universe everybody is (src/net/whereabouts.js), on the sky map and in a list
const systemOf = (star) => { const it = sky?.find(star); ensureSystem(it); return it?.system; };
const knowPlaces = {
  star: (name) => name === 'Sun' || !!sky?.find(name),
  body: (star, name) => (star === 'Sun' ? solar.indexOf(name) !== undefined : name === star || exoHost?.name === star && exoLayer.sim.index.get(name) !== undefined || !!systemOf(star)?.planets?.some((p) => p.name === name)),
  thing: (name) => name === 'Sun' || SOLAR_NAMES.has(name) || GALAXIES.some((g) => g.name === name) || !!sky?.find(name),
};
const named = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => (k !== 'star' && k !== 'near') || (typeof v === 'string' && roomOf('x', v) && v.length <= 40)));
function whereIAm() {
  const layer = onSurface?.layer ?? (craft.local || (solar.owns ? 'sun' : null)), star = layer === 'exo' ? exoHost?.name : 'Sun';
  if (layer && !asEverybodySees(layer)) return { mode: 'away' };
  if (onSurface) { const u = surface?.active && surface.spot; return u ? named({ mode: 'ground', star, near: bodyName(onSurface.body), u: u.map((v) => +v.toFixed(7)) }) : null; }
  if (craft.local) {
    // from the body the ship moves along with, not the nearest one: a moon is elsewhere on another page's date
    const L = LL(), i = Math.max(0, L.pilot.state.ref);
    return named({ mode: 'ship', star, near: bodyName(i), rel: L.pilot.state.rel.map((v) => +v.toFixed(12)),       // (to 15 cm: one can fly next to each other)
      q: L.pilot.quat.toArray().map((v) => +v.toFixed(3)), ...(Math.abs(L.pilot.state.throttle) > 0.01 && { burn: true }) });
  }
  if (craft.on) return { mode: 'ship', pc: tmpA.subVectors(camera.position, sunWorld).multiplyScalar(1000).toArray().map((v) => +v.toPrecision(8)) };
  return named({ mode: 'look', near: sight.on ? sight.home?.name ?? 'Earth' : solar.owns ? solar.focusName : realFocus?.name ?? params.focus });
}
// from the camera to a player, AU, in the scene's axes
function toPlayer(p, out) {
  if (p.pc) { const v = visitors.live.relOf(p); return out.set(v[0], v[1], v[2]).divideScalar(1000).add(sunWorld).sub(camera.position).divideScalar(AU_KPC); }
  const at = p.rel && visitors.live.relOf(p);
  if (craft.local === 'exo' && exoHost.name === p.star) {
    exoLayer.bodyAU(exoLayer.sim.index.get(p.near) ?? 0, out); if (at) out.add(tmpB.fromArray(at)); return out.sub(exoLayer.shipFromStar(tmpB));
  }
  if (p.star === 'Sun') {
    const i = solar.indexOf(p.near) ?? 0; solar.bodyAU(i, out); if (at) out.add(tmpB.fromArray(at));
    if (solar.owns) return out.sub(solar.truePosition(tmpB)).applyQuaternion(SOLAR_Q);
    return out.sub(solar.bodyAU(0, tmpB)).applyQuaternion(SOLAR_Q).add(tmpB.subVectors(sunWorld, camera.position).divideScalar(AU_KPC));
  }
  const it = sky?.find(p.star); return it ? sky.world(it, out).sub(camera.position).divideScalar(AU_KPC) : null;
}
const playerV = new THREE.Vector3();
const playerMap = visitors && createMap({
  root: labelRoot, live: visitors.live, know: knowPlaces, distance: (au) => (au * AU_M < 1000 ? `${Math.round(au * AU_M)} m` : distanceText(au)), go: followPlayer,
  here: () => (craft.local === 'exo' ? exoHost.name : camera.position.distanceTo(sunWorld) / AU_KPC < TAKE ? 'Sun' : null),
  extra() { const p = chasing?.hunt?.at && visitors.live.everyone.get(chasing.id); return p ? { id: p.id, name: p.name, mode: 'ship', get pc() { return chasing?.hunt?.at ?? [0, 0, 0]; } } : null; },
  toScreen(p) {
    const v = toPlayer(p, playerV); if (!v) return null; const au = v.length(); v.applyQuaternion(tmpQ.copy(camera.quaternion).invert());
    if (rel.uBeta.value > 0) aberrateView(v, rel.uBeta.value); if (v.z >= 0 || !(au > 0)) return null;
    const f = Math.tan(camera.fov * RAD / 2), x = v.x / (-v.z * f * camera.aspect), y = v.y / (-v.z * f); return Math.abs(x) < 1.02 && Math.abs(y) < 1.02 ? { x: (x * 0.5 + 0.5) * innerWidth, y: (0.5 - y * 0.5) * innerHeight, au } : null;
  },
});
// ---- their ships, when they are near enough to be seen (mates.js), and flying up to one of them
const mates = visitors && createMates(), GAP = 60 / AU_M;      // m: this close, and no closer
const besideOf = (p) => (craft.local === 'exo' && p.near === exoHost.name ? 0 : localIndex(p.near));       // the body its place is counted from
const inMySystem = (p) => p?.mode === 'ship' && !!p.rel && !!craft.local && p.star === (craft.local === 'exo' ? exoHost.name : 'Sun') && besideOf(p) !== undefined;
const mateV = new THREE.Vector3(), layerAt = (p, out) => { const L = LL(), i = besideOf(p), at = visitors.live.relOf(p), b = L.bodyAU(i, mateV); out[0] = b.x + at[0]; out[1] = b.y + at[1]; out[2] = b.z + at[2]; return out; };       // AU, the axes of the system
let matesNear = [];
function drawMates(show) {
  matesNear = []; if (!mates) return; if (!show || !craft.local || vr.state.presenting || !visitors.on || !asEverybodySees(craft.local)) { mates.clear(); return; }
  const L = LL(), P = L.pilot.position([0, 0, 0]), Q = craft.local === 'exo' ? tmpQ.identity() : tmpQ.copy(SOLAR_Q), at = (x, y, z) => new THREE.Vector3(x - P[0], y - P[1], z - P[2]).applyQuaternion(Q).multiplyScalar(AU_M);
  const list = []; let body = null, star = null;
  for (const p of visitors.live.everyone.values()) {
    if (!inMySystem(p)) continue; const o = layerAt(p, [0, 0, 0]), m = at(...o); if (m.length() > MATE_SEEN) continue; matesNear.push(o);
    if (!list.length) {
      const i = Math.max(0, L.pilot.state.nearest), b = L.bodyAU(i, new THREE.Vector3()); if (i > 0) body = { at: at(b.x, b.y, b.z), r: L.radiusAU(i) * AU_M };
      if (craft.local === 'exo' || !solar.sunGone) { L.bodyAU(0, b); star = at(b.x, b.y, b.z); }
    }
    const t = visitors.live.turnOf(p) ?? [0, 0, 0, 1]; list.push({ id: p.id, at: m, quat: new THREE.Quaternion(...t).premultiply(Q), burn: p.burn, body, star });
  }
  for (const l of [solar, exoLayer]) if (l?.pilot) l.pilot.others = () => (l === LL() ? matesNear : []);
  mates.render(renderer, list, camera.quaternion, camera.fov, camera.aspect);
}
let chasing = null;      // { id, trip, name }: on the way to somebody's ship; hunt: between the stars (pursuit.js)
const BEHIND = 500 / 206264.8 / 1000;      // kpc (500 AU): this far behind a ship between the stars. Its place is only heard of every few seconds
// after somebody between the stars: the course leads to where they should be by now
async function pursue(p) {
  if (vr.state.presenting || !sky) return; const hunt = createPursuit({ live: visitors.live, id: p.id }), n = trips, was = onSurface, wanted = asking.ask(), at = await hunt.start(), there = () => visitors.live.everyone.get(p.id);
  if (!wanted() || trips !== n || onSurface !== was || !visitors.on) return;      // (meanwhile there were other plans)
  if (!at) { toast(`${p.name} could not be located. Try again.`, 5); return; }
  if (!at.pc) { const to = wayTo(at, knowPlaces); if (to && there()) followPlayer(to, p); return; }      // they have just arrived somewhere
  const w = leaveSurface(); if (w) resumeShipAt(w); landing = null; visiting = null;
  if (!craft.on) { ensureToday(); setShip(true); if (!craft.on) return; }
  endTrip(); if (craft.drive !== 'cruise') setDrive('cruise');
  trip = { id: ++trips, name: p.name, body: null }; chasing = { id: p.id, trip: trip.id, name: p.name, hunt };
  course = { name: p.name, it: null, hunt, at: (v) => v.fromArray(hunt.at).divideScalar(1000).add(sunWorld) }; realFocus = null; params.goto = '–'; if (craft.local) farCourse(); else ship.aimAt(course.at);
  setThrottle(1); refreshGui(); toast(`After ${p.name}, who is somewhere between the stars. Steer or press X to give up.`, 7);
}
function hunting(p) {
  const { hunt, name } = chasing, stop = (text) => { toast(text, 6); endTrip(); setThrottle(0); course = null; if (craft.local) LL().pilot.aimFar(null); chasing = null; };
  if (!p) return stop(`${name} is gone.`); if (p.mode === 'away' || p.mode === 'look') return stop(`${name} is no longer flying.`);
  if (!canPursue(p)) {      // arrived: the rest of the way is a flight like any other
    chasing = null; endTrip(true); if (craft.local) LL().pilot.aimFar(null); course = null; const n = trips, wanted = asking.ask();      // (the pilot's far aim reads the course)
    const who = () => visitors.live.everyone.get(p.id), still = () => wanted() && trips === n && !onSurface;
    findWay(who, knowPlaces, visitors.live, { wanted: still }).then((way) => { if (!still()) return; if (way && who()) followPlayer(way, who()); else { setThrottle(0); toast(`${name} has arrived, but nobody here knows where.`, 6); } }); return;
  }
  hunt.tick(); if (hunt.lost) return stop(`${name} is out of sight, and the meeting point does not know either.`);
  if (!chasing.told && !craft.local && course?.hunt && course.at(tmpA).distanceTo(camera.position) < 3 * BEHIND) { chasing.told = true; toast(`You are right behind ${name}, and that is where you stay. Steer or press X to leave.`, 7); }
}
function chase() {
  if (!chasing) return; const p = visitors.live.everyone.get(chasing.id);
  if (chasing.hunt) { if (!trip || trip.id !== chasing.trip) chasing = null; else hunting(p); return; }
  if (!trip && chasing.there && !chasing.last && performance.now() - chasing.there < 5000) {      // already where they are said to be, but not yet told where exactly
    if (!inMySystem(p)) return; trip = { id: ++trips, name: chasing.name, body: null }; chasing.trip = trip.id;
  }
  if (!trip || trip.id !== chasing.trip) { chasing = null; return; }                 // next to them, or steered away by hand
  if (canPursue(p)) { const last = !!chasing.last; chasing = null; endTrip(true); if (last) LL()?.pilot.aimFar(null); toast(`${p.name} has left for the stars.`, 5); pursue(p); return; }
  if (chasing.last && !inMySystem(p)) { toast(p ? `${chasing.name} is no longer flying here.` : `${chasing.name} is gone.`, 6); endTrip(); setThrottle(0); LL()?.pilot.aimFar(null); chasing = null; return; }
  if (!inMySystem(p) || chasing.last) return;
  // in the same system and heard of: from here on straight to the ship
  const id = p.id; chasing.last = layerAt(p, [0, 0, 0]); course = null; trip.body = null;
  LL().pilot.aimFar((out) => { const q = visitors.live.everyone.get(id); if (!inMySystem(q)) return out; layerAt(q, out);
    mateV.set(0, -12 / AU_M, 0).applyQuaternion(LL().pilot.quat); out[0] += mateV.x; out[1] += mateV.y; out[2] += mateV.z; return out; }, GAP);       // (a little below them, or one's own ship would be in the way)
  setThrottle(1);
}
// next to somebody on the ground, or to what they are flying around or looking at
async function followPlayer(way, p) {
  if (way.pursue) return pursue(p);
  if (way.look) { landing = null; const w = leaveSurface(); if (w || craft.on) setMode('space'); setFocus(way.look); return; }
  if (way.fly) { const w = leaveSurface(); if (w) resumeShipAt(w); landing = null; const t = travel(way.fly); if (!t) { toast(`No way to ${way.fly} from here.`, 5); return; }
    trip.name = p.name; chasing = { id: p.id, trip: t, name: p.name }; toast(`On course for ${p.name}. Steer or press X to take over.`, 6); return; }
  const mate = onSurface && surface?.others.find((o) => o.id === p.id); if (mate && surface.walkTo(`visitor-${p.id}`)) { toast(`${p.name} is just over there.`, 4); return; }
  goThere(way.land, `Off to ${p.name}, on ${way.land.name}.`);
}
// the date and the universe an invitation speaks of; without one: today, and the universe that everybody shares
function asInvited(layer, to) { remake(layer, to.days ?? daysAt(), to.fork?.recipe); if (to.fork) visitors?.enter(to.fork.id); if (typeof to.days === 'number') visitors?.arrived(); }
function welcome(to) { if (to.fork && onSurface) toast(`This is a universe of somebody’s own, ${tellChanges(to.fork.recipe)}. Invented, all of it. The settings lead back to everybody’s.`, 9); }
// to: { host, name, u }, as in an invitation. In the Solar system at once, to other stars after the flight there
async function goThere(to, text) {
  const nowhere = () => toast(`There is no ${to.name} here.`, 6), w = leaveSurface();
  if (to.host === 'Sun') {
    const i = BODIES.findIndex((b) => b.name === to.name); if (i < 1) { nowhere(); return; }
    if (craft.on) setShip(false); if (sight.on) setEarth(false);
    toast(text, 6); const token = landing = {}; await readySurface(); if (token !== landing) return;
    if (to.fork?.recipe.gone.includes(to.name)) { nowhere(); return; } if (to.fork?.recipe.mars) { await solar.marsMaps; if (token !== landing) return; }
    ensureToday(); await landOn(i, beside(to.u, BODIES[i].radiusKm * 1000), 'sun', { token, clock: () => asInvited('sun', to) }); welcome(to); return;
  }
  const star = sky?.find(to.host); if (!star) { toast(`${text} But nobody here has heard of that star.`, 6); return; }
  if (w) resumeShipAt(w);
  if (craft.local !== 'exo' || exoHost?.name !== star.name) { toast(`${text} That is not next door, so here comes the scenic route.`, 8); try { await api.travel(star.name); } catch { return; } }       // (whoever steers away has other plans)
  const i = craft.local === 'exo' && exoHost?.name === to.host ? exoLayer.sim.index.get(to.name) : undefined;
  if (i === undefined || i < 1 || to.fork?.recipe.gone.includes(to.name)) { nowhere(); return; }
  await landOn(i, beside(to.u, exoLayer.sim.defs[i].radiusKm * 1000), 'exo', { clock: () => asInvited('exo', to) }); welcome(to);
}
// ?live&meet=Sun/Mars&at=x,y,z: someone has sent a link to where they stand. Ask, go there, and land a few steps away
function followInvitation() {
  const to = readInvitation(query); if (!to) { toast('That invitation leads nowhere. Ask for a new one.', 6); return; }
  if (!visitors.on) visitors.turn(true);
  goThere(to, `You are invited to ${to.name}${to.fork ? ' in a universe of somebody’s own' : ''}.`);
}
// ---- Mars, made habitable (terraform.js, invented): the years go by over the globe, or around one's boots
const steamEl = document.getElementById('steam'), onMars = () => onSurface?.layer === 'sun' && onSurface.body === solar.MARS;
let greening = 0;                      // counts the wishes: one that waited for the maps is forgotten if somebody wants something else by then
let marsWas = 0, growing = null;       // the year of the last picture; growing: on foot, while the air changes
function terraform(year = 1000, seconds = null) {
  if (growing?.busy) return false;
  const wish = ++greening;
  if (!solar.marsReady && solar.sim.alive[solar.MARS]) { solar.marsMaps.then(() => { if (wish === greening) terraform(year, seconds); }); return true; }
  const now = solar.terra?.year ?? 0, idle = solar.terraTo === null && !growing, to = Math.round(Math.min(1000, Math.max(0, Number(year) || 0))), T = seconds ?? (onMars() ? 7 : 4 + 22 * Math.abs(to - now) / 1000);
  if (!solar.terraform(to, T)) { toast(solar.sim.alive[solar.MARS] ? 'The map of Mars has not loaded, and without it nobody knows where the water would go.' : 'There is no Mars left to terraform. Press R to put everything back.', 6); return false; }
  if (to === now && idle) return true;
  if (to) solar.stopAging();                                              // one invented future at a time
  growing = onMars() && surface?.active ? { from: now, to, t: 0, T: Math.max(0.01, T) } : null;
  if (!T) marsTime(0);
  return true;
}
function marsTime(dt) {
  if (onSurface) solar.terraTick(dt, false);
  const year = solar.terra?.year ?? 0; if (year !== marsWas) { const news = newsBetween(marsWas, year); if (news && marsHere()) toast(news, 7); const done = solar.terraTo === null; marsWas = year; if (done) emitApi('terraform', { year, invented: true }); }
  // the ground is of another year than the globe: everything was reset, or the years went by during the landing
  if (!growing && onMars() && surface?.active && solar.terraTo === null && (onSurface.spec.terra?.year ?? 0) !== year) growing = { from: onSurface.spec.terra?.year ?? 0, to: year, t: 0, T: 1 };
  const g = growing; if (!g || g.busy) return;
  if (!onMars() || !surface?.active) { growing = null; return; }
  g.t += dt; const k = Math.min(1, g.t / g.T);
  g.goal ??= marsSpec(g.to); surface.breathe(g.goal, k); if (k < 1) return;
  if (!onSurface.spec.terra?.wet && !solar.terra?.wet) { onSurface.spec = { ...onSurface.spec, terra: solar.terra }; growing = null; return; }      // only the air
  rebuildMars(g);
}
const marsSpec = (year) => { const t = marsIn(year), s = onSurface.spec; return t ? { ...s, kind: kindIn(t), colors: { ...s.colors, sky: t.sky, haze: t.haze }, pressureBar: t.pressureBar, tempK: t.tempK } : { ...s, kind: 'desert', colors: { ...s.colors, sky: [0.8, 0.6, 0.45], haze: [0.85, 0.65, 0.5] }, pressureBar: 0.006, tempK: 210 }; };
// water and plants change the ground itself: it is built anew behind a cloud of steam, at the same place, and then grows
async function rebuildMars(g) {
  g.busy = true; steamEl.classList.add('on');
  try {
    await new Promise((done) => setTimeout(done, 750)); if (growing !== g || !onMars() || !surface?.active) return;
    const u = surface.spot, { yaw, pitch } = surface.gaze, token = {};
    leaveSurface(); await landOn(solar.MARS, u, 'sun', { token, view: { yaw, pitch } });
    if (growing === g && onMars() && solar.terra?.wet && g.to > g.from) surface.sprout({ soil: [0.62, 0.36, 0.2], water: 14, seconds: 11 });
  } finally { if (growing === g) growing = null; setTimeout(() => steamEl.classList.remove('on'), 250); }
}
const marsHere = () => (onSurface ? onMars() : craft.on ? craft.local === 'sun' && solar.pilot.state.nearest === solar.MARS && solar.pilot.state.alt < 40 * solar.radiusAU(solar.MARS) : solar.owns && !sight.on && solar.focusName === 'Mars');
const marsPanel = createTerraformPanel({ root: document.getElementById('terraform'), host: {
  near: marsHere, ready: () => solar.canTerraform && !solar.tearBusy, year: () => solar.terra?.year ?? 0, to: () => solar.terraTo,
  go(year, how) { if (how === 'drag') { if (!onSurface) terraform(year, 0); } else if (how !== 'drop') terraform(year); else if (onSurface) terraform(year); },
  stop() { terraform(solar.terra?.year ?? 0, 0); },
} });
const marsOnFoot = (at) => worldOnFoot(solar.MARS, at);
// On foot at a latitude and longitude of a world that has real maps. at: { lat, lon }, or what works it out once they are there
async function worldOnFoot(i, at) {
  leaveSurface(); if (craft.on) setShip(false); if (sight.on) setEarth(false); const token = landing = {}; ensureToday(); await Promise.all([i === solar.MARS ? solar.marsMaps : solar.mapped(i), readySurface()]);
  const { lat, lon } = typeof at === 'function' ? at() : at;
  if (token === landing && solar.sim.alive[i]) { if (!solar.owns) solar.take(new THREE.Vector3(1, 1, 1)); await landOn(i, onMap(lat, lon), 'sun', { token }); }
}
function toMars() { if (!marsHere()) { if (onSurface) leaveSurface(); landing = null; if (craft.on) setShip(false); if (sight.on) setEarth(false); setFocus('Mars'); } marsPanel.open(); }

// ---- the lateral drive: into a neighbouring Solar system and back (lateral.js, src/solar/parallel.js)
// The ship among the planets, to put it back later just so: also on its way to wherever it was flying
function shipNow() {
  const { ref, rel, throttle, speed, aim, hold, gap } = solar.pilot.state;
  return { ref, rel: [...rel], quat: solar.pilot.quat.clone(), throttle, speed, aim, hold, course, trip: gap ? null : trip };      // (gap: after another visitor's ship, which has flown on)
}
function shipAsIt(s) {
  solar.pilot.place(s.ref, s.rel, s.quat, { throttle: s.throttle, speed: s.speed });
  course = s.course; trip = s.trip; if (course) farCourse(); else { solar.pilot.state.aim = s.aim; solar.pilot.state.hold = s.hold; }
}
const endEclipse = () => { if (!onSurface) moonChase.end(); };      // the eclipse has its own date, all these begin today
const PIZZA_FIRST = 'One thing at a time: there is a pizza on order. Deliver it or cancel it first.';
const lateral = createLateral({ root: document.getElementById('lateral'), host: {
  prepare: endEclipse,
  why: () => (histories.away ? 'One thing at a time: back to our own history first.' : pizza.state ? PIZZA_FIRST : vr.state.presenting ? 'The lateral drive does not work in a headset yet.'
    : craft.local !== 'sun' || onSurface ? 'The lateral drive works on board the ship, among the planets of the Solar system.'
      : solar.hold ? 'Too close to the ground for the lateral drive. Climb a little first.'
        : !solar.pristine() ? 'The lateral drive needs the Solar system as it is. Press R to put everything back.' : null),
  whyNotHome: () => (onSurface ? 'Take off first: only the ship can go home.' : vr.state.presenting ? 'Not in a headset.' : null),
  capture() { const ship = shipNow(); return { ...solar.checkpoint(), body: ship.ref < solar.sim.n ? bodyName(ship.ref) : 'Sun', ship }; },
  ghost: (home, there, alpha) => solar.ghost.show(home, there, alpha),
  noGhost: () => solar.ghost.hide(),
  go(state, elsewhere, from) {
    if (beacon.active) clearBeacon();
    solar.install(state, from, from.odd); endDescent(); endTrip();
    if (solar.pilot.state.gap) solar.pilot.aimFar(null); // whoever it was flying up to is not over there
    if (elsewhere) besideBody(solar.sim.index.get(elsewhere));
    shimmer();
  },
  home({ state, odd, ship: s }) {
    if (beacon.active) clearBeacon();
    endDescent(); endTrip(); solar.install(state, null, odd); shimmer();
    if (!craft.on && solar.owns) setShip(true);
    if (craft.local !== 'sun') return false;
    shipAsIt(s); return true;
  },
  say: toast, changed: () => { hudTick = 0; showMode(); touch?.update(); },
  jumped: (s) => emitApi('universe', { w: s?.w ?? 0, name: s?.name ?? 'Home' }), histories: () => histories.toggle(),
} });
solar.onDate = () => { endViews(); if (histories.forget()) toast('Back in our own history, at the date you asked for.', 6); if (lateral.forget()) toast('Back in your own universe, at the date you asked for.', 6); };
// ---- two realities in one sky (src/solar/realities.js, realities-panel.js): the planets wait, and are drawn from the tracks
const held = () => { const { sim } = solar; return JSON.stringify([sim.t, sim.gMult, [...sim.massMult], [...sim.alive]]); };
const realities = createRealities({ root: document.getElementById('realities'), host: {
  prepare() { comeOut(); endEclipse(); lateral.close(); histories.close(); },
  why: () => (vr.state.presenting ? 'Two realities do not open in a headset yet.' : onSurface ? 'Take off first: this is seen from space.' : expedition.on ? 'One thing at a time: finish the expedition first, or put it aside.' : pizza.state ? PIZZA_FIRST
    : lateral.away || histories.away ? 'One thing at a time: back home first.' : !solar.owns || sight.on ? 'This is seen among the planets. Search for the Sun, or fly there, then open it again.' : solar.hold ? 'Too close to the ground. Climb a little first.'
      : solar.swarmActive ? 'Switch off the satellite swarm first.' : !solar.pristine() ? 'Two realities need the Solar system as it is. Press R to put everything back.' : null),
  date: () => solar.sim.t, focus: () => solar.focusName,
  enter() {
    const ship = craft.on ? shipNow() : null; pickCard.hide(); if (ship) setShip(false);
    const kept = { ship, view: solar.view(), far: solar.controls.maxDistance, held: held() };
    solar.twins(true); solar.controls.maxDistance = 200 * SOLAR_U; solar.table(innerWidth <= 700 ? 0.21 : 0); showBilliards(); hudTick = 0; touch?.update();      // (on a phone the panel covers the lower half)
    return kept;
  },
  show: (tracks, day, gain) => { solar.twins(tracks, day, gain); hudTick = 0; },
  here: () => solar.owns && !craft.on && !sight.on && !onSurface && !vr.state.presenting,
  changed: (kept) => kept.held !== held(),
  leave({ ship, view, far }, whole) {
    solar.twins(null); solar.controls.maxDistance = far; hudTick = 0;
    if (!whole) { solar.params.magnification = view.magnification; refreshGui(); return; }
    solar.setView(view); if (ship) { followSolar(); setShip(true, true); shipAsIt(ship); }
    touch?.update();
  },
  say: toast, told: (s) => emitApi('realities', s ? { on: true, day: s.day, magnify: s.magnify, body: s.body, separationKm: s.separationKm } : { on: false }),
} });
document.getElementById('open-realities').onclick = () => { document.getElementById('experiment').close(); realities.open().catch(() => {}); };
// ---- a civilization falls silent (silence.js, silence-panel.js): the world waits as it is, the camera goes out among the nearest stars
// (what a view out among the nearest stars asks of the page: this one, and the antisolar point below)
const lookout = {
  prepare() { comeOut(); endEclipse(); lateral.close(); histories.close(); },
  why: () => (vr.state.presenting ? 'This does not open in a headset yet.' : onSurface ? 'Take off first: this is seen from space.' : expedition.on ? 'One thing at a time: finish the expedition first, or put it aside.' : pizza.state ? PIZZA_FIRST
    : lateral.away || histories.away ? 'One thing at a time: back home first.' : sight.on ? 'This is seen from space. Press E to leave the view from Earth, then open it again.' : craft.local === 'exo' ? 'Fly out of this planetary system first.' : solar.hold ? 'Too close to the ground. Climb a little first.'
      : collision.on || encounter.on || solar.aging || !sky || todayFade() < 1 ? 'This is seen in today’s sky. End what is running first, then open it again.' : null),
  enter() {
    pickCard.hide();
    const kept = { ran: !params.paused, params: { focus: params.focus, goto: params.goto, constellation: params.constellation, constellations: params.constellations }, realFocus, trackedPlanet, pendingPlanet, exo: exo?.state.active && realFocus?.name === exo.state.active ? { it: realFocus, t: exo.state.t } : null,
      local: craft.local === 'sun' ? shipNow() : null, ship: craft.on && !craft.local ? { pos: ship.pos.clone(), quat: ship.quat.clone(), state: { ...ship.ship }, course, trip, from: cruiseFrom.clone(), left: leftSystem } : null };
    if (craft.on) setShip(false);
    if (solar.owns) { kept.solar = solar.view(); releaseSolar(); }
    else if (!kept.ship) Object.assign(kept, { free: { pos: camera.position.clone(), quat: camera.quaternion.clone(), up: camera.up.clone(), target: controls.target.clone(), last: lastFocus.clone(), flyTo, flyDir: flyDir?.clone() ?? null } });
    pause.release();
    realFocus = sky.find('Sun'); trackedPlanet = null; pendingPlanet = null; Object.assign(params, { focus: '–', goto: 'Sun', constellation: '–', constellations: false });
    focusPoint(lastFocus); controls.enabled = true; refreshGui(); hudTick = 0; touch?.update();
    return kept;
  },
  fly(kpc, dir) { flyTo = kpc; flyDir = dir.clone(); }, sun: (v) => v.copy(sunWorld),
  holds: () => !solar.owns && !craft.on && !sight.on && !onSurface && !vr.state.presenting && !collision.on && !!realFocus?.isSun && todayFade() > 0.5,
  leave(kept, whole) {
    params.constellations = kept.params.constellations; controls.minDistance = 2e-11;      // (or the next frame would still push the camera away from whatever it was close to)
    if (!whole) { refreshGui(); touch?.update(); return; }
    flyTo = null; flyDir = null; controls._sphericalDelta?.set(0, 0, 0); controls._panOffset?.set(0, 0, 0);      // what is left of the last drag
    if (kept.solar) {
      solar.take(tmpA.set(0, 0, 100 * SOLAR_U)); solar.setView(kept.solar); controls.enabled = false; followSolar(); showClock();
      if (kept.local) { setShip(true, true); shipAsIt(kept.local); }
    } else if (kept.ship) {
      const k = kept.ship; camera.position.copy(k.pos); camera.quaternion.copy(k.quat); camera.updateMatrixWorld(); setShip(true);
      Object.assign(ship.ship, k.state); cruiseFrom.copy(k.from); leftSystem = k.left; course = k.course; trip = k.trip; if (course) ship.aimAt(course.at);
    } else {
      const k = kept.free; camera.position.copy(k.pos); camera.quaternion.copy(k.quat); setUp(k.up); controls.target.copy(k.target); lastFocus.copy(k.last); flyTo = k.flyTo; flyDir = k.flyDir;
    }
    ({ realFocus, trackedPlanet, pendingPlanet } = kept); Object.assign(params, kept.params); if (kept.exo) exo.setTime(kept.exo.it, kept.exo.t);
    if (kept.ran) pause.resume();
    refreshGui(); hudTick = 0; touch?.update();
  },
  say: toast,
};
const silence = createSilence({ scene, camera, glow: glowTex, root: document.getElementById('silence'), host: { ...lookout, sites: () => skyReady.then(() => loadSites()),
  told: (s) => emitApi('silence', s ? { on: true, year: s.year, view: s.view, playing: s.playing, heard: s.events.at(-1) ?? null } : { on: false }),
} });
// ---- who can see the Earth cross the Sun (antisolar.js, antisolar-panel.js): measured stars only
const antisolar = createAntisolar({ scene, camera, glow: glowTex, root: document.getElementById('antisolar'), host: { ...lookout, stars: () => skyReady.then(() => loadBand()), date: () => solar.dateMs(), px: () => renderer.getPixelRatio(),
  told: (s) => emitApi('antisolar', s ? { on: true, date: s.date, playing: s.playing, star: s.star?.id ?? null, passing: s.passing.map((x) => x.name ?? x.id) } : { on: false }),
} });
function endViews() { realities.close(); silence.close(); antisolar.close(); }      // whatever only looks, and keeps the world waiting
document.getElementById('open-silence').onclick = () => { document.getElementById('experiment').close(); silence.open().catch(() => {}); };
document.getElementById('open-antisolar').onclick = () => { document.getElementById('experiment').close(); antisolar.open().catch(() => {}); };
// five radii off, on the sunny side, looking at it
// ---- two probe families meet (encounter.js)
let figures = true;
const encounter = createEncounter({ scene, camera, glow: glowTex, root: document.getElementById('encounter'), low: LOW, host: {
  why: () => (vr.state.presenting ? 'The encounter does not work in a headset yet.' : onSurface || craft.on || sight.on ? 'The encounter is watched from space.' : null),
  ready: () => skyReady,
  local: (name) => sky?.find(name)?.local.map((x) => x * PC_LY) ?? null,
  arrive: (name) => setFocus(name),
  fly(kpc, dir) { flyTo = kpc; flyDir = dir?.clone() ?? null; },
  quiet(on) { if (on) { figures = params.constellations; params.constellations = false; } else params.constellations = figures; refreshGui(); },
  star: (v) => focusPoint(v), sun: (v) => v.copy(sunWorld),
  holds: () => !solar.owns && realFocus?.name === 'Ross 248' && (!ready || todayFade() > 0.5),      // (not ready: the galaxies are just being put back to today; fadeNow is that of the last picture)
  changed: (s) => emitApi('encounter', { step: s?.step ?? null, rule: s?.rule ?? null }),
} });
async function startEncounter(rule) {
  try {
    silence.close(); antisolar.close();
    if (lateral.away) throw new Error('The probes are in your own universe. Go back home first.');
    if (!encounter.on) { if (solar.aging) solar.stopAging(); setMode('space'); }
    return await encounter.start(rule);
  } catch (e) { if (e.message !== 'cancelled') toast(`The encounter does not start: ${e.message}`, 7); throw e; }
}
document.getElementById('start-encounter').onclick = () => { document.getElementById('experiment').close(); startEncounter().catch(() => {}); };
function besideBody(i, turn = 0.7, lift = 0) {
  const b = solar.bodyAU(i, new THREE.Vector3()), d = solar.bodyAU(0, new THREE.Vector3()).sub(b).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).multiplyScalar(5 * solar.radiusAU(i));
  if (lift) { const r = d.length(); d.multiplyScalar(Math.cos(lift)); d.y += r * Math.sin(lift); d.setLength(r); }
  const look = new THREE.Matrix4().lookAt(d, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  solar.pilot.place(i, d.toArray(), new THREE.Quaternion().setFromRotationMatrix(look));
}
// ---- the pizza run to the black hole (pizza-view.js, pizza.js)
const pizza = createPizza({ root: document.getElementById('pizza'), host: {
  ship, camera, renderer, rs: RS, axis: hole.mesh.material.uniforms.uDiskN.value,
  hole: () => (sgr ? sky.world(sgr, holeWorld) : holeWorld), radii: () => holeInfo?.r ?? Infinity,
  why: () => (onSurface ? 'Take off first: the pizza is 26,700 light-years away.' : vr.state.presenting ? 'No deliveries in a headset yet.' : !sky || !sgr ? 'The pizzeria is not open yet. One moment.'
    : lateral.away ? 'This universe has no pizzeria. Go home first.' : histories.away ? 'In this history nobody has invented the pizza. Go home first.' : null),
  aboard: () => craft.on, ready: () => craft.on && !craft.local && craft.drive === 'cruise' && !fellAt,
  relativistic: () => craft.relativity, crowded: () => ground.fade >= 0.5,
  atPizzeria: () => visitHole(), travel: () => { lateral.close(); histories.close(); return travel(sgr.name); }, arrive() { if (trip) arrive(); course = null; },
  say: toast, changed: () => { hudTick = 0; touch?.update(); }, emit: (type, data) => emitApi(type, data),
} });
// ---- a particle of light, from the middle of the Sun into an eye in Würzburg (photon-view.js, photon.js)
const BRIDGE = { lat: 49.79305, lon: 9.9279 };      // the town's end of the old bridge
const noonThere = () => { const n = new Date(); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), 11, 20); };      // (the Sun is in the south at about 12:20)
let lines = null;      // were the orbits drawn before? (seen edge-on they lie all over the picture)
const linesBack = () => { if (lines !== null) solar.params.orbits = lines; lines = null; };
const photon = createPhoton({ root: document.getElementById('photon'), veil: document.getElementById('photon-veil'), host: {
  renderer, low: LOW, still: () => still(), emit: (d) => emitApi('photon', d),
  start() { if (frontier || bench || tank || vr.state.presenting) { toast('Not in here. Leave this first.'); return false; } afresh(); pickCard.hide(); return true; },
  space() { solar.setDate(noonThere() - 499000); solar.settle(); setShip(true); LL().pilot.stop(); lines ??= solar.params.orbits; solar.params.orbits = false; },
  sky() {
    const E = solar.EARTH, e = solar.bodyAU(E, new THREE.Vector3()), s = solar.bodyAU(0, new THREE.Vector3()), R = solar.radiusAU(E), S = AU_KM / 299792.458, u = onMap(BRIDGE.lat, BRIDGE.lon);
    return { toSun: s.clone().sub(e).toArray(), spot: unit(planetFor('sun', E).globe.map((row) => row.reduce((a, v, k) => a + v * u[k], 0))).map((v) => v * R),
      planets: ['Mercury', 'Venus'].map((name) => ({ name, s: solar.bodyAU(solar.indexOf(name), new THREE.Vector3()).sub(s).length() * S })) };
  },
  prepare() { readySurface().catch(() => {}); measure(placeNear(BRIDGE.lat, BRIDGE.lon)?.dir).then((p) => { if (p) { const o = offsetFrom(p, BRIDGE.lat, BRIDGE.lon); loadHouses(p, o.x, o.z, 1500); } }).catch(() => {}); },
  fly(rel, quat) { if (craft.local === 'sun') solar.pilot.place(solar.EARTH, rel, quat); },
  async land() {
    linesBack(); if (craft.on) setShip(false); const token = landing = {}; ensureToday(); await Promise.all([solar.earthMaps, readySurface()]); if (token !== landing) return false;
    solar.resetSim(); solar.setDate(noonThere()); surface.clearSky = true;
    try { await landOn(solar.EARTH, onMap(BRIDGE.lat, BRIDGE.lon), 'sun', { token }); } finally { surface.clearSky = false; }
    return token === landing && onEarth();
  },
  ground: (late) => surface?.tourist(late) ?? null, film: (how) => surface?.film(how && ((cam) => { cam.position.fromArray(how.pos); cam.up.set(0, 1, 0); cam.lookAt(...how.at); if (cam.fov !== how.fov) { cam.fov = how.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); })), stay() { toastUntil = 0; if (onSurface) toast('You are standing on the old bridge. The tourist has not noticed anything. The ship is by the river.', 8); },
  leave() { linesBack(); landing = null; if (craft.on) setShip(false); solar.resetSim(); solar.setFocus('Earth'); },
} });
// ---- other histories of the Earth (histories.js, history-panel.js, src/solar/history-view.js). Only the Earth changes; the date and everything else stay
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const byTheEarth = () => { const s = solar.pilot.state; return s.ref === solar.EARTH && Math.hypot(...s.rel) < 12 * solar.radiusAU(solar.EARTH); };
const histories = createHistoryPanel({ root: document.getElementById('histories'), host: {
  prepare: endEclipse,
  why: () => (pizza.state ? PIZZA_FIRST : vr.state.presenting ? 'The histories do not open in a headset yet.' : craft.local !== 'sun' || onSurface ? 'The histories open on board the ship, among the planets of the Solar system.'
    : lateral.away ? 'One thing at a time: back to your own universe first (K).' : solar.hold ? 'Too close to the ground. Climb a little first.'
      : !solar.alive(solar.EARTH) ? 'There is no Earth left to have a history. Press R to put everything back.' : solar.swarmActive ? 'Switch off the satellite swarm first: it belongs to this history.' : null),
  near: byTheEarth,
  show: (here, there, half) => solar.histories.show(here, there, half),
  sweep: (there) => solar.histories.sweep(there, still()),
  hide: () => solar.histories.hide(),
  arrive() {
    if (byTheEarth()) return null;
    const was = shipNow(); endDescent(); endTrip(); course = null; besideBody(solar.EARTH, 1.45, 0.5); return was;
  },
  leave(s) { if (craft.local !== 'sun' || onSurface) return; endDescent(); endTrip(); shipAsIt(s); },
  say: toast, changed: () => { hudTick = 0; showMode(); touch?.update(); }, universes: () => lateral.toggle(),
  jumped: (s) => { if (s) endDescent(); emitApi('history', { id: s?.id ?? 'home', name: s?.name ?? 'Our own history', myr: s?.myr ?? null }); },
} });
function minding(dt) {
  histories.update(dt);
  if (histories.away && (craft.local !== 'sun' && !onSurface || onSurface?.body === solar.EARTH && onSurface.layer === 'sun') && histories.forget()) toast('Back in our own history: the others are only there on board, among the planets.', 7);
}
function shimmer() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  renderer.domElement.animate([{ filter: 'hue-rotate(90deg) brightness(1.8) blur(3px)' }, { filter: 'none' }], { duration: 700, easing: 'ease-out' });
}
document.getElementById('ship-pizza').onclick = (e) => { pizza.start(); if (e.detail) e.currentTarget.blur(); };
document.getElementById('ship-race').onclick = (e) => { startRace(); if (e.detail) e.currentTarget.blur(); };
document.getElementById('ship-lateral').onclick = (e) => { if (histories.on || histories.away) histories.toggle(); else lateral.toggle(); if (e.detail) e.currentTarget.blur(); };

// ---- the universe in a glass of wine (src/glass): one zoom into a glass on the old bridge, out among the galaxies, back to the glass
const OLD_BRIDGE = { lat: 49.79306, lon: 9.92612 }, BY_BRIDGE = { lat: 49.7929, lon: 9.92075 }, KPC_M = AU_M / AU_KPC;
const glassDir = new THREE.Vector3(); let glassHome = false, glassWas = null;       // glassWas: the visitor's own settings, back when it is over
const glass = createGlassRun({ root: document.getElementById('glass'), renderer, low: LOW, touch: () => !!touch?.on, still, host: {
  why: () => (vr.state.presenting ? 'No drinks in a headset yet.' : !sky ? 'The bar is not open yet. One moment.' : !solar.alive(solar.EARTH) ? 'There is no Earth left to have a glass on. Press R to put everything back.' : null),
  warm() { cosmos?.ensure(); mw.ensure(); },
  land() { leaveSurface(); pause.release(); return startOnEarth(BY_BRIDGE, { day: true }); },      // (the ship levels the ground it stands on, so it waits on the meadow below the fortress and not in the river; the clock stands still, or it would be night by the time one gets there)
  ready: () => onEarth() && !!surface.parapet,
  bridge() { const p = surface.parapet; if (p) surface.stand(p.deck, p.yaw + Math.PI); return p; },
  film: (f) => { if (f) readySurface().then(() => { if (glass.on) surface.film(f); }); else surface?.film(null); },
  place: (o) => surface.place(o),
  stand() { const p = onEarth() && surface.parapet; if (p) surface.stand(p.deck, p.yaw + Math.PI, -0.35); pause.resume(); },
  where: () => (onSurface ? 'ground' : craft.on || sight.on ? 'elsewhere' : 'space'),
  toSpace() {
    landing = null; leaveSurface(); pause.release(); releaseSolar(); setFocus('Sun'); flyTo = null; flyDir = null; controls.enabled = false; controls.maxDistance = Infinity; glassHome = false; glassWas = { magnification: solar.params.magnification, constellations: params.constellations }; params.constellations = false;
    solar.settle(); const rows = planetFor('sun', solar.EARTH).globe, u = onMap(OLD_BRIDGE.lat, OLD_BRIDGE.lon); glassDir.set(...rows.map((r) => r[0] * u[0] + r[1] * u[1] + r[2] * u[2])).normalize();
  },
  fly(m) {
    flyTo = null; flyDir = null;
    if (solar.owns) {
      if (!glassHome) { glassHome = true; pause.release(); solar.setFocus(solar.EARTH, true); }
      solar.params.magnification = glassWas.magnification ** smooth(10.7, 12.6, Math.log10(m));      // the planets are drawn enlarged from afar, in true size close up
      solar.camera.position.copy(glassDir).multiplyScalar(m / AU_M * SOLAR_U); solar.controls.target.set(0, 0, 0); return;
    }
    focusPoint(lastFocus); controls.target.copy(lastFocus); camera.position.copy(glassDir).applyQuaternion(SOLAR_Q).multiplyScalar(m / KPC_M).add(lastFocus);
  },
  freeSpace() {
    controls.maxDistance = FARTHEST; if (glassWas) { solar.params.magnification = glassWas.magnification; params.constellations = glassWas.constellations; glassWas = null; }
    if (!solar.owns) controls.enabled = !craft.on && !sight.on; else { pause.resume(); solar.setFocus(solar.EARTH); } showClock(); refreshGui();
  },
  say: toast, changed: (s) => { hudTick = 0; touch?.update(); emitApi('glass', s); },
} });

function forgetMe() {
  const gone = minds.forget(); surface?.forgotten();
  toast(gone ? 'Forgotten. The peoples of the cities look at you with friendly, empty curiosity. Nothing about you is left in this browser\'s memory of them.' : 'They have forgotten you for now, but this browser did not let the stored memory be deleted.', 7);
  return gone;
}
// (on a telephone: what the page was doing, in case the browser closes it, mishap.js)
const doing = () => `${onSurface ? `on the ground of ${bodyName(onSurface.body)}` : landing ? 'loading the ground' : 'above the ground'}, ${LEVEL}, ${renderer.info.memory.textures} textures, ${renderer.info.memory.geometries} shapes`;
const readySurface = () => (surfaceLoading ??= (TOUCH && keepWatch(doing), import('../surface/surface.js').then((m) => (surface = m.createSurface({ renderer, hud: surfaceHud, low: LOW, minds, voice, visitors, expedition, empire, ...(PHONE && { texSize: 512, cloudSize: { width: 1920, height: 576 } }) })))));   // a small screen, and less memory
function pack() {
  surface.inventory.length = 0; surface.inventory.push(...carrying);
  if (surface.tally) Object.assign(surface.tally, tally);
}
function onFoot() {
  solar.hideLabels(); exoLayer?.hideLabels(); labelRoot.style.display = 'none'; pickCard.hide(); visiting = null;
  document.body.classList.add('surface');
  showMode();
}
function leaveSurface() {
  if (!onSurface) return null;
  const where = onSurface;
  expedition.lift(); unpack(); surface.leave(); gates.hide();
  onSurface = null; endDescent();
  labelRoot.style.display = params.labels ? '' : 'none';
  document.body.classList.remove('surface');
  showMode();                                       // (also for whoever goes straight to the planets: the buttons and the line of keys below)
  return where;
}
function unpack() { carrying = [...surface.inventory]; if (surface.tally) Object.assign(tally, surface.tally); }
// the astronaut sits in the ship again, and it rises from where it stands
function liftOff() {
  const { layer, body: i } = onSurface, d = surface.descent, at = d.liftoff(), L = layer === 'exo' ? exoLayer : solar;
  if (document.pointerLockElement) document.exitPointerLock();      // the pilot steers with the free mouse
  expedition.lift(); unpack(); surface.alone(); surface.inventory.length = 0; onSurface = null;
  labelRoot.style.display = params.labels ? '' : 'none'; document.body.classList.remove('surface');
  if (sight.on) setEarth(false);
  if (layer === 'sun' && !solar.owns) solar.take(new THREE.Vector3(1, 1, 1));
  L.placeShip(i, at.pos.map((v) => v / AU_M), at.quat, { throttle: 0.3 });
  craft.on = true; craft.local = layer === 'exo' ? 'exo' : 'sun'; controls.enabled = false; flyTo = null; flyDir = null; shipInfo = null; rel.uBeta.value = 0; viewFov = 60;
  L.hold = true; heldAt = L.sim.t + (L.t ?? 0);
  if (layer === 'sun') { pause.resume(); showClock(); }
  descend(0);      // (the pilot needs the real ground at once: whoever came without a flight would be set down again)
  showMode(); emitApi('takeoff', { body: bodyName(i) });
}
function handleSurface(ev) {
  if (!ev) return;
  if (ev.type === 'takeoff' && ev.soft) liftOff();
  else if (ev.type === 'expedition') { const { type, what, ...more } = ev; tripNews(what, more); }
  else if (ev.type === 'conquest' || ev.type === 'decree' || ev.type === 'court' || ev.type === 'demigod') { const { type, ...how } = ev; emitApi(type, { body: bodyName(onSurface.body), ...how }); }
  else if (ev.type === 'mountains') toMountains();
  else if (ev.type === 'tube') { const { type, ...what } = ev; emitApi('tube', what); }
  else if (ev.type === 'summit') { const { type, ...top } = ev; emitApi('summit', { body: bodyName(onSurface.body), ...top }); }
  else if (ev.type === 'takeoff') { const w = leaveSurface(); resumeShipAt(w); emitApi('takeoff', { body: bodyName(w.body) }); }
  else if (ev.type === 'jump') { const { type, ...jump } = ev; emitApi('jump', { body: bodyName(onSurface.body), ...jump }); }
  else if (ev.type === 'rammed') emitApi('rammed', { body: bodyName(onSurface.body), car: ev.car, speedKmh: ev.speedKmh });
  else if (ev.type === 'remark') { const { type, ...said } = ev; emitApi('remark', { body: bodyName(onSurface.body), ...said }); }
  else if (ev.type === 'caught' || ev.type === 'kidnap') { const { type, ...what } = ev; emitApi(type, { body: bodyName(onSurface.body), ...what }); }
  else if (ev.type === 'talk') emitApi('talk', { body: bodyName(onSurface.body), who: ev.who, name: ev.name });
  else if (ev.type === 'spaceport') { const { type, ...how } = ev; emitApi(type, { body: bodyName(onSurface.body), ...how }); }
  else if (ev.type === 'lift') emitApi('lift', { body: bodyName(onSurface.body), to: ev.to });
  else if (ev.type.startsWith('slow')) { const { type, ...what } = ev; emitApi(type, { body: bodyName(onSurface.body), ...what }); }
  else if (ev.type === 'fine' || ev.type === 'objection') { const { type, ...fine } = ev; emitApi(type, { body: bodyName(onSurface.body), ...fine }); }
  else if (ev.type === 'shootSky') {
    const sim = onSurface.layer === 'exo' ? exoLayer.sim : solar.sim;
    const i = ev.target === 'star' ? 0 : sim.index.get(ev.target);
    if (i === undefined || !sim.alive[i]) return;
    blowUpBody(i); surface.skyBodyGone(ev.target);
  } else if (ev.type === 'mission') {
    const m = MISSIONS.find((x) => x.id === ev.id);
    if (m && !m.done) {
      m.done = true; emitApi('mission', { id: m.id, text: m.text });
      const left = MISSIONS.filter((x) => !x.done);
      toast(left.length ? `Done: ${m.text}. Still to do: ${left.map((x) => x.text.toLowerCase()).join('; ')}.` : 'Bucket list complete: crate on Mars, business on Jupiter, a drink on Pluto. The stars are next – every one of them has planets to land on.', 10);
    }
  }
}
// back on board, straight up from a surface
function resumeShipAt({ layer, body: i, up }) {
  if (sight.on) setEarth(false);
  if (layer === 'exo') { exoLayer.takeoffFrom(i, up, 2); craft.on = true; craft.local = 'exo'; showMode(); return; }
  if (!solar.owns) solar.take(new THREE.Vector3(1, 1, 1));
  solar.takeoffFrom(i, up, 2);
  craft.on = true; craft.local = 'sun'; controls.enabled = false; flyTo = null; flyDir = null; shipInfo = null; rel.uBeta.value = 0;
  pause.resume();
  showClock(); showMode();
}
// the astronaut's day starts in Würzburg, next to the ship, with a crate for Mars
// to: another place on the Earth, { lat, lon } in degrees
async function startOnEarth(to = null, { day = false, view = null } = {}) {   // day: not at night, the clock is put forward for that
  visiting = null; solar.stopAging();
  if (craft.on) setShip(false);
  if (sight.on) setEarth(false);
  const token = landing = {};
  ensureToday(); solar.resetSim();
  const p = to ? null : await measure();
  await Promise.all([solar.earthMaps, readySurface()]);
  if (token !== landing) return;
  solar.settle();         // (time went on while the maps were loading)
  const at = p ? placeStart(p) : to ?? { lat: 49.79, lon: 9.93 };
  // (as late as possible: the time goes on while houses are loading, days in a second)
  const clock = !day ? null : () => { const e = 3 * solar.EARTH, q = solar.sim.pos, now = solar.dateMs(), t = daylightAt(now, at.lat, at.lon, [q[0] - q[e], q[2] - q[e + 2], q[e + 1] - q[1]]); if (t !== now) solar.setDate(t); };
  await landOn(solar.EARTH, onMap(at.lat, at.lon), 'sun', { token, view, clock }); return token === landing;
}
// Light at 30 km/h (surface/slowtown.js, the limit is invented): in Würzburg on foot, else by the town hall, looking down the street to the cathedral
const AT_TOWN_HALL = { lat: 49.79310, lon: 9.92990 };
async function slowLight(on = true) {
  if (!on) return !!surface?.slowLight(false);
  if (vr.state.presenting) return false; photon.end(); glass.stop(); if (onEarth() && surface.slowLight(true)) return true;
  leaveSurface(); return !!(await startOnEarth(AT_TOWN_HALL, { day: true, view: { yaw: -1.5, pitch: 0.02 } })) && onEarth() && surface.slowLight(true);
}
// The Moon's shadow (eclipse-chase.js)
const onEarth = () => !!onSurface && !!surface?.active && onSurface.layer === 'sun' && onSurface.body === solar.EARTH;
const moonChase = createChase({
  solar, toast, emit: (type, d) => emitApi(type, d), surface: () => surface, standing: onEarth, landed: () => !!onSurface, home: (run) => atHome(run, true), busy: () => !!(lateral.on || lateral.away || histories.on || histories.away || pizza.state || marsHere()), paused(v) { params.paused = v; refreshGui(); },
  toSpace() { landing = null; leaveSurface(); prank = null; },
  async stand(ms, lat, lon) {
    leaveSurface(); if (craft.on) setShip(false); if (sight.on) setEarth(false);
    const token = landing = {}; prank = null; ensureToday();
    await Promise.all([solar.earthMaps, readySurface()]); if (token !== landing) return false;
    solar.resetSim(); solar.setDate(ms); surface.clearSky = true;
    await landOn(solar.EARTH, onMap(lat, lon), 'sun', { token }); return token === landing && onEarth();
  },
});
function surfaceFrame(dt, took = dt) {      // took: how long the last picture really was
  landerPanel.update(null); questFrame(dt); guide.update(dt);
  tidySettings(); showOops(); showBilliards(); marsTime(dt); marsPanel.update(); phobosPanel.update(null); catPanel.update(null); if (!onSurface || !surface.active) return;
  if (onEarth()) moonChase.ground(dt); else { surface.setEclipse(null); moonChase.space(); }
  if (photon.grounded) photon.step(dt);
  const ev = surface.update(dt, took);
  handleSurface(ev);
  if (!onSurface) return; // just took off
  surface.render(); photon.over(dt, camera.aspect); glass.draw();
  if (hudTick-- <= 0) {
    const s = onSurface.spec;
    timeEl.textContent = `On ${s.name ?? 'the surface'}${lateral.away ? ' · another universe' : visitors?.on && onSurface && !asEverybodySees(onSurface.layer) ? ` · a universe of its own${visitors.world ? ', by invitation' : ''}` : ''}`;
    speedEl.textContent = '';
    eventEl.textContent = performance.now() < toastUntil ? toastText : '';
    infoEl.innerHTML = surfacePanel;
    touch?.update();
    if (helpEl.textContent) helpEl.textContent = '';   // the facts have the keys, and the gravity too
    gravityPanel.hide();
    hudTick = 10;
  }
}
function raceLine() {
  const r = lowNow()?.course?.state; if (!r) return ''; if (r.done) return ` · finished in ${raceClock(r.timeS)}`; const turn = r.left > 0.5 ? '← ' : r.left < -0.5 ? '→ ' : r.rise > 0.25 ? '↑ ' : r.rise < -0.25 ? '↓ ' : '';
  return ` · ${turn}gate ${r.gate + 1} of ${r.total} in ${r.aheadM} m · ${raceClock(r.timeS)}${r.missed ? ` · ${r.missed} missed` : ''}`;
}
function updateLocalShipHud() {
  const L = LL(), st = L.pilot.state, kms = Math.abs(st.speed) * AU_KM;
  const low = lowNow()?.state, m = low && Math.round(low.heightM);
  timeEl.textContent = low ? `${Math.round(low.speedMs * 3.6).toLocaleString('en')} km/h · ${m} m up` : `Spaceship · ${fmtPace(kms)}`;
  speedEl.textContent = low ? `low flight (invented drive) · throttle ${Math.round(Math.max(0, st.throttle) * 100)} %${st.boost ? ' · boost ×2' : ''}${low.followM ? ` · holding ${Math.round(low.followM)} m` : ''}${low.pullUp ? ' · pulling up' : ''}${raceLine()} · ${meter.fps.toFixed(0)} fps` : cruiseLine(st.throttle, st.boost);
  const near = { name: bodyName(st.nearest) }, rows2 = [['Height above ' + near.name, fmtKm(st.alt * AU_KM)], ['Speed', fmtPace(kms)], ['Moving along with', bodyName(st.ref)]];
  if (st.aim >= 0) {
    const P = L.pilot.position([0, 0, 0]), B = L.bodyAU(st.aim, tmpA);
    const d = Math.hypot(B.x - P[0], B.y - P[1], B.z - P[2]) - L.radiusAU(st.aim);
    rows2.push([`To ${bodyName(st.aim)}`, fmtKm(d * AU_KM)]);
  }
  if (st.far && course) rows2.push([`To ${esc(course.name)}`, fmtLy(course.at(tmpA).distanceTo(camera.position) / LY_KPC)]);
  if (craft.local === 'exo') exoLayer.belts.forEach((b) => rows2.push([{ inner: 'Asteroid belt', outer: 'Outer belt', cloud: 'Comet cloud' }[b.kind], esc(beltText(b))]));
  const todo = MISSIONS.filter((m) => !m.done);
  if (todo.length) rows2.push(['To do', esc(todo[0].text) + (todo.length > 1 ? ` (and ${todo.length - 1} more)` : '')]);
  if (carrying.length) rows2.push(['On board', carrying.join(', ')]);
  const t = tally; if (t.celestial || t.stars || t.creatures || t.sages) rows2.push(['Destroyed', `${t.celestial} moons and planets, ${t.stars} stars, ${t.creatures + t.sages} beings`]);
  if (craft.local === 'exo' && st.aim > 0) { const w = exoLayer.world(st.aim); rows2.push(['World', `${w.moon ? 'invented moon, ' : ''}${w.kind === 'city' ? 'a city world' : w.kind}, ${w.g.toFixed(1)} m/s², ${Math.round(w.tempK - 273)} °C (invented)`]); }
  infoEl.innerHTML = `<h2>On board</h2><table>${rows2.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
  const close = st.alt < 0.1 * L.radiusAU(st.nearest) && st.nearest > 0;
  eventEl.textContent = performance.now() < toastUntil ? toastText
    : low ? (st.throttle < 0.03 && low.speedMs < 5 ? hint('Hovering. W: throttle up.') : '')
    : close ? hint(`${near.name} below: fly down to land (the drive slows down by itself), or press L.`)
      : st.speed === 0 && st.throttle === 0 ? hint('Engines idle. W or the wheel: throttle up; A and D steer; click a name to turn towards it.') : '';
}

// one line and one unit of speed for the cruise drive, wherever it is
const fmtPace = (kms) => (kms < 3e5 ? fmtKmS(kms) : kms < 0.1 * AU_KM ? `${(kms / 1e6).toPrecision(3)} million km/s` : kms < 3e4 * AU_KM ? `${(kms / AU_KM) < 1000 ? (kms / AU_KM).toPrecision(3) : Math.round(kms / AU_KM).toLocaleString('en')} AU/s` : `${fmtLy(kms / 9.4607e12)}/s`);
const cruiseLine = (throttle, boost) => `cruise drive (not physics)${trip ? ' · autopilot' : ''} · throttle ${Math.round(throttle * 100)} %${boost ? ' · boost ×8' : ''} · ${meter.fps.toFixed(0)} fps`;
function updateCruiseHud() {
  const i = shipInfo, s = ship.ship, slow = pizza.flying && `${(pizza.beta * 100).toFixed(0)} % of light speed`;
  timeEl.textContent = slow ? `Pizza run · ${slow}` : `Spaceship · ${fmtPace(i.lyPerSecond * 9.4607e12)}`;
  speedEl.textContent = slow ? `1 second = 1 minute · throttle ${Math.round(s.throttle * 100)} %${i.boost ? ' · boost' : ''} · ${meter.fps.toFixed(0)} fps` : cruiseLine(s.throttle, i.boost);
  const list = [['Speed', slow || `${fmtPace(i.lyPerSecond * 9.4607e12)}${i.c > 1 ? ` (${i.c < 1e4 ? Math.round(i.c).toLocaleString('en') : fmtBig(i.c)} × light)` : ''}`],
    ['Flown', fmtLy(s.travelled)], ['Distance from the Sun', fmtLy(camera.position.distanceTo(sunWorld) / LY_KPC)]];
  if (ship.aiming) list.push([`To ${course?.name ?? realFocus?.name ?? params.focus}`, fmtLy(ship.aiming(tmpA).distanceTo(camera.position) / LY_KPC)]);
  infoEl.innerHTML = rows(list) + lightFacts();
  eventEl.textContent = !fellAt && performance.now() < toastUntil ? toastText : holeWords(i.lyPerSecond === 0) || (i.lyPerSecond === 0 ? hint('Engines idle. Click a name to turn towards it, then W or the wheel – or J to fly there by itself.') : '');
}
const fmtBig = (x) => (x < 1e6 ? `${Math.round(x / 1e3)} thousand` : x < 1e9 ? `${(x / 1e6).toPrecision(3)} million` : `${(x / 1e9).toPrecision(3)} billion`);
function holeWords(still) {
  if (fellAt) return 'You have crossed the event horizon. From here every direction leads to the centre, and no picture of what happens can ever be sent out. In free fall the end would come within 66 seconds of ship time. A new ship is on its way.';
  if (!still || !holeInfo) return '';
  if (holeInfo.r < 1.5) return 'Inside the photon sphere: more than half of your sky is black. Turn round (arrow keys): the whole universe is squeezed into a bright, blue circle behind you.';
  if (holeInfo.r < 4) return 'Hovering here takes an engine: the ship is not in orbit. The hole fills much of the sky; behind you the stars crowd together and turn blue.';
  return '';
}

function updateShipHud() {
  if (shipInfo.cruise) return updateCruiseHud();
  const i = shipInfo, s = ship.ship, lapse = Math.pow(10, craft.lapseExp);
  timeEl.textContent = `${i.warp ? 'Warp' : 'Spaceship'} · ${fmtSpeed(i)}`;
  speedEl.textContent = `${i.warp ? 'warp drive – not physics' : `Lorentz factor ${i.gamma < 10 ? i.gamma.toFixed(3) : i.gamma < 1000 ? i.gamma.toFixed(1) : Math.round(i.gamma).toLocaleString('en')}${craft.drive === 'engine' ? ` · engine ${i.thrust > 0 ? `pushing with ${craft.thrustG} g` : i.thrust < 0 ? `braking with ${craft.thrustG} g` : 'off, coasting'}` : ''}`} · time-lapse ${fmtYears(lapse)} per second · ${meter.fps.toFixed(0)} fps`;
  eventEl.textContent = i.c === 0 ? (craft.drive === 'engine' ? 'Engine off. Hold W to push, S to brake. Raise the time-lapse (.) or you will wait a real year to get near light speed.' : 'Engines off. W or the mouse wheel accelerates; the ship flies where its nose points.')
    : i.warp || !craft.relativity ? ''
    : i.beta > 0.99 ? 'Aberration has swept almost the whole sky into a patch ahead. Hot stars there are shifted past blue into the ultraviolet and fade, cool ones light up; behind, everything has gone infrared and dark.'
    : i.beta > 0.5 ? 'The sky crowds together ahead and turns blue and bright; behind, it thins out, reddens and fades.' : '';
  const list = [
    ['Speed', i.warp ? `${fmtSpeed(i)} (${fmtLy(i.lyPerSecond)} per second watched)` : `${fmtSpeed(i)} = ${Math.round(i.beta * 299792.458).toLocaleString('en')} km/s`],
    ['Earth clock, incl. stops', fmtYears(s.coordinateYears)],
    ['Earth clock, journey', `+ ${fmtYears(s.earthYears)}`],
    ['Ship clock, journey', `+ ${fmtYears(s.shipYears)}${i.warp ? '' : ` (runs ${i.gamma < 1.0005 ? 'at the same rate' : `${i.gamma < 10 ? i.gamma.toFixed(2) : Math.round(i.gamma).toLocaleString('en')} × slower`})`}`],
    ['Flown', fmtLy(s.travelled)],
    ['Distance from the Sun', fmtLy(camera.position.distanceTo(sunWorld) / LY_KPC)],
    ['Galaxies pulsed', tally.galaxies + ' · ' + bursts.active + ' reforming (fictional)'],
  ];
  if (ship.aiming) {
    const d = ship.aiming(tmpA).distanceTo(camera.position) / LY_KPC;
    list.push([`To ${realFocus?.name ?? params.focus}`, `${fmtLy(d)}${i.lyPerSecond > 0 ? ` · ${d / i.lyPerSecond < 600 ? `${(d / i.lyPerSecond).toFixed(0)} s` : 'far too long'} at this speed and time-lapse` : ''}`]);
  }
  infoEl.innerHTML = rows(list) + lightFacts();
  const words = holeWords(i.c === 0); if (words) eventEl.textContent = words;
  if (performance.now() < toastUntil) eventEl.textContent = toastText;
}

// --- main loop -----------------------------------------------------------------------------------
let last = performance.now(), wanted = 0, realAcc = 0, exoCheck = 0, flyFrom = null;
let frontier = null, openingFrontier = false, wantFrontier = false;
async function startFrontier() {
  wantFrontier = true;
  if (frontier || openingFrontier || bench || tank) return;
  photon.end(); glass.stop();
  if (vr.state.presenting || document.fullscreenElement && document.fullscreenElement !== document.documentElement)
    return toast('Leave VR or fullscreen to explore the frontier.', 5);
  openingFrontier = true;
  try {
    const { expedition } = await import('./frontier.js');
    if (!wantFrontier || vr.state.presenting || document.querySelector('dialog[open]')) return;
    document.exitPointerLock?.();
    const previous = document.activeElement;
    shipView ??= createShipView(renderer, LOW);
    frontier = expedition({ renderer, low: LOW, ship: shipView, exit() {
      frontier.close();
      frontier = null;
      last = performance.now();
      previous?.focus?.({preventScroll:true});
    } });
  } catch (e) { console.error(e); toast('The expedition could not load.', 5); }
  finally { openingFrontier = false; }
}
// The painted canvas at the edge of what one can see, and the workshop behind its tear (src/workshop; invented)
const backstage = createBackstage({ renderer, scene, camera, level: LOW ? 'low' : HIGH ? 'high' : 'standard', picture, HDR, pointPx: () => pointScale(renderer, camera), host: {
  today: () => fadeNow > 0.5 && !sight.on && !vr.state.presenting && !lateral.away && !histories.away && !expedition.on && !collision.on && !encounter.on && !silence.on && !antisolar.on && !pizza.flying && !craft.local && !solar.owns && !glass.on && !bench && !tank && !photon.on,
  aboard: () => craft.on, touch: () => !!touch?.on, hint, tell: toast, emit: (type, data) => emitApi(type, data),
  place(pos, quat, aboard) {
    endTrip(); course = null; ship.enter(pos, quat); cruiseFrom.copy(pos); ship.stop(); camera.position.copy(pos); camera.quaternion.copy(quat); camera.updateMatrixWorld();
    if (!aboard) { craft.on = true; craft.local = false; setShip(false); }      // (the free camera looks where the ship would)
  },
  changed() { pickCard.hide(); if (!craft.on) controls.enabled = !backstage.inside; showMode(); refreshGui(); },
  gravity: () => solar.sim.gMult,
  // the lever: the planets and the galaxies feel it
  setGravity(g) { solar.setG(g); params.gravity = g; push(); refreshGui(); },
  pass: (seconds) => solar.pass(seconds * 8 * 86400),      // (on the table in there: eight days a second)
  bodies: { list: BODIES.slice(1).filter((b) => !b.parent && !b.guest).map((b) => ({ name: b.name, color: b.color, size: 0.016 + 0.024 * Math.cbrt(b.radiusKm / 70000) })), alive: (name) => !!solar.sim.alive[solar.indexOf(name)], place: (name, out) => solar.bodyAU(solar.indexOf(name), out) },
} });
function leverBack() { if (!backstage.pulled) return; params.gravity = 1; push(); backstage.pulled = false; refreshGui(); }
// in front of it, on board; through: and in, as soon as the workshop is there
function goBackstage(through = false) {
  if (!sky || vr.state.presenting || frontier || bench || tank) return false;
  if (backstage.inside) return true;
  endViews();
  if (onSurface || expedition.on || collision.on || encounter.on || pizza.flying || lateral.away || histories.away) afresh();      // (the canvas hangs in today's quiet sky only)
  photon.end(); glass.stop(); pizza.cancel(); solar.billiards.turn(false);
  if (craft.on) setShip(false); if (sight.on) setEarth(false); ensureToday(); releaseSolar();
  const { pos, quat } = backstage.before(sunWorld, through ? 4 : 9);
  camera.position.copy(pos); camera.quaternion.copy(quat); setShip(true); setDrive('cruise');
  realFocus = null; params.focus = params.goto = params.constellation = '–'; refreshGui(); backstage.wantIn = through; backstage.load();
  if (!through) toast('The edge of the universe. It is made of linen. There is a tear in it, with a light on behind: hold W and fly through.', 12);
  return true;
}
// ---- the bench at the end of time (bench-view.js). Like for the frontier, everything else waits as it is
let bench = null, openingBench = null, wantBench = false;
function startBench() {
  wantBench = true;
  if (bench) return Promise.resolve(true); photon.end();
  if (frontier || openingFrontier || tank || openingTank || vr.state.presenting) { toast('One thing at a time: come back first, then sit down.', 5); return Promise.resolve(false); }
  glass.stop();
  return (openingBench ??= (async () => {
    toast('A bench is being put up at the end of time. One moment.', 6);
    try {
      await skyReady; const { openBench } = await import('./bench-view.js');
      const made = await openBench({ renderer, base: import.meta.env.BASE_URL, sky, hdr: HDR, low: LOW, high: HIGH, sound: () => params.sound, exit: endBench, emit: (what, d) => emitApi('bench', { what, ...d }), wanted: () => wantBench && !vr.state.presenting && !frontier && !document.querySelector('dialog[open]'),
        snapshot() {     // drawn once more, for a picture is gone as soon as it has been shown
          frame(performance.now()); const size = renderer.getDrawingBufferSize(new THREE.Vector2()), t = new THREE.FramebufferTexture(size.x, size.y); renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(t); return t;
        } });
      if (!made) return false;
      document.exitPointerLock?.(); sound.update({}); toastUntil = 0; bench = made; emitApi('bench', { what: 'sit', ...bench.state }); return true;
    } catch (e) { console.error(e); toast('The bench could not be put up. Try again in a moment.', 5); return false; }
    finally { openingBench = null; }
  })());
}
function endBench() {
  wantBench = false; if (!bench) return false;
  const gone = bench.state; bench.close(); bench = null; last = performance.now();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) renderer.domElement.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' });
  emitApi('bench', { what: 'leave', years: gone.years }); return true;
}
// ---- the aquarium for agents (src/aquarium; invented). It has the page to itself like the bench, and nothing in it reaches out of it
let tank = null, openingTank = null, wantTank = false;
function startTank() {
  wantTank = true;
  if (tank) return Promise.resolve(true); photon.end();
  if (frontier || openingFrontier || bench || openingBench || vr.state.presenting) { toast('One thing at a time: come back first, then look at the fish.', 5); return Promise.resolve(false); }
  glass.stop();
  return (openingTank ??= (async () => {
    toast('The aquarium is being filled. One moment.', 6);
    try {
      const { openAquarium } = await import('../aquarium/aquarium.js');
      const made = await openAquarium({ renderer, base: import.meta.env.BASE_URL, low: LOW, high: HIGH, exit: endTank, emit: (what, d) => emitApi('aquarium', { what, ...d }), wanted: () => wantTank && !vr.state.presenting && !frontier && !bench && !document.querySelector('dialog[open]') });
      if (!made) return false;
      document.exitPointerLock?.(); sound.update({}); toastUntil = 0; tank = made; emitApi('aquarium', { what: 'open', seed: made.state.seed, kind: made.state.kind }); return true;
    } catch (e) { console.error(e); toast('The aquarium could not be filled. Try again in a moment.', 5); return false; }
    finally { openingTank = null; }
  })());
}
function endTank() {
  wantTank = false; if (!tank) return false;
  const { round } = tank.state; tank.close(); tank = null; last = performance.now();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) renderer.domElement.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' });
  emitApi('aquarium', { what: 'leave', round }); return true;
}
function frame(now, xrFrame) {
  musicFrame(now); padFrame(now);
  if (backstage.inside && !frontier && !bench && !tank) {
    const r = now - last; last = now; meter.tick(r); smoothness.tick(r, false); HDR.used = !!picture; picture?.begin();
    const on = backstage.frame(Math.min(r / 1000, 0.1)); guide.update(Math.min(r / 1000, 0.1));
    if (on) { picture?.end({ glow: 0.5, time: now / 1000 }); return; }
    if (picture) { HDR.value = 0; renderer.setRenderTarget(null); }      // out again: the universe draws this one
  }
  if (bench) {
    const r = now - last, dt = Math.min(0.1, Math.max(0, r / 1000)); last = now; meter.tick(r); smoothness.tick(r, false);
    HDR.used = !!picture; picture?.begin(); bench.render(dt); picture?.end({ time: now / 1000, glow: bench.glow, most: 14 });
    return;
  }
  if (tank) {
    const r = now - last, dt = Math.min(0.1, Math.max(0, r / 1000)); last = now; meter.tick(r); smoothness.tick(r, false);
    HDR.used = !!picture; picture?.begin(); tank.render(dt); picture?.end({ time: now / 1000, glow: 0.45 });
    return;
  }
  if (frontier) {
    const r = now - last, dt = Math.min(.1, Math.max(0, r / 1000));
    last = now; smoothness.tick(r, false);
    HDR.used = !!picture; picture?.begin();
    frontier.render(dt);
    picture?.end({ time: now / 1000 });
    return;
  }
  if (backstage.pulled && solar.sim.gMult === 1) leverBack();      // (whoever put the planets' gravity right means the galaxies' as well)
  encounter.check(); silence.check(); antisolar.check();
  if (photon.on && (vr.state.presenting || sight.on || (photon.flying && !craft.on && !landing && !onSurface) || (photon.state.act === 'sun' && (craft.on || landing || onSurface)) || (['ground', 'eye', 'end'].includes(photon.state.act) && !onSurface))) photon.end();      // (somebody has gone elsewhere)
  if (photon.drawn) {      // inside the Sun, and the eye: nothing else is to be seen
    const r = now - last, dt = Math.min(0.1, r / 1000); last = now; meter.tick(r); smoothness.tick(r, false); photon.step(dt);
    if (photon.drawn) { HDR.used = !!picture; picture?.begin(); photon.render(camera.aspect); picture?.end({ time: now / 1000 }); return; }
  }
  glass.update(Math.min(0.1, Math.max(0, now - last) / 1000));
  if (glass.covers) { const r = now - last; last = now; meter.tick(r); smoothness.tick(r, false); glass.draw(); return; }
  if (onSurface && surface?.active) { const r = now - last; last = now; meter.tick(r); smoothness.tick(r, false); surfaceFrame(Math.min(r / 1000, 0.1), r / 1000); return; }
  if (onSurface) { last = now; return; } // still loading the surface
  vr.begin();
  HDR.used = !!picture && !vr.state.presenting;
  const raw = now - last; last = now;
  meter.tick(raw); smoothness.tick(raw, !LOW && !vr.state.presenting && !solar.painting && now > 15000);
  tidySettings(); showOops(); showBilliards(); catPanel.update(solar.owns && !craft.on && !sight.on && solar.cat.on ? solar.cat : null); phobosPanel.update(solar.owns && !craft.on && !sight.on ? solar.phobosShow : null, params.paused);
  const dtReal = Math.min(raw / 1000, 0.1);
  exo?.advance(dtReal, craft.on);
  bursts.update(dtReal, camera);
  const galaxyRunning = (ready || collision.ready) && orbitOwner(solar.owns, params.paused, sight.on, craft) === 'galaxy';
  collision.frame(dtReal, { running: galaxyRunning, speed: Math.pow(10, params.speedExp) });
  if (galaxyRunning && !collision.on) {
    const speed = Math.pow(10, params.speedExp);
    wanted = Math.min(wanted + dtReal * speed, Math.max(speed * 0.15, 2));
    realAcc += dtReal;
    if (!pool.busy && wanted > 0) { const req = wanted; wanted = 0; pool.step(req, onSlice, onAll); }
    mwWanted = Math.min(mwWanted + dtReal * speed, Math.max(speed * 0.15, 2));
    if (mw.ready && halo.t < 3500 && !mw.busy) { mw.step(mwWanted); mwWanted = 0; }
    if (realAcc > 0.5) { effSpeed = (pool.t - lastPoolT) / realAcc; lastPoolT = pool.t; realAcc = 0; }
  } else if (ready && !collision.on) { lastPoolT = pool.t; realAcc = 0; }

  // the Sun rides along with the Milky Way; the real sky fades once the simulation has left today
  sunWorld.copy(gal[iMW].pos).add(SUNV);
  // turning back time: the slider runs on its own while "rewinding", about 25 seconds from today to the Big Bang
  if (rewinding) { params.rewind = Math.max(0, Math.min(1, params.rewind - rewinding * dtReal / 25)); if (params.rewind >= 1 || params.rewind <= 0) rewinding = 0; refreshGui(); }
  const z = redshift(), past = pastFade();
  const t = halo?.t ?? 0, fadeNear = todayFade(), fadeFar = (1 - smooth(20, 120, t)) * past;
  if (ready && sight.on && fadeNear < 0.5) setEarth(false);

  // the Solar system: shown for today only (the galaxies' clock has not run), never in a headset
  const solarFade = vr.state.presenting ? 0 : fadeNear;
  fadeNow = solarFade;
  const camSunAU = camera.position.distanceTo(sunWorld) / AU_KPC;
  if (solar.owns && (solarFade < 0.5 || sight.on || (craft.on && !craft.local))) releaseSolar();
  else if (solar.owns && solar.cameraFromSun(tmpA).length() / SOLAR_U > RELEASE && !solar.withRock) { if (craft.local) leaveLocalShip(); else releaseSolar(true); }
  else if (craft.on && !craft.local && solarFade > 0.5 && !sight.on && camSunAU < TAKE) enterLocalShip();
  else if (!solar.owns && solarFade > 0.5 && !silence.on && !antisolar.on && !sight.on && !craft.on && camSunAU < TAKE && controls.target.distanceTo(sunWorld) < 0.1 * camSunAU * AU_KPC
    && (flyTo === null || focusPoint(tmpC).distanceTo(sunWorld) < 1e-9)) takeSolar(); // not while leaving for somewhere else
  const wantFov = craft.on ? 60 : 45; // the view widens on board, gently
  viewFov += (wantFov - viewFov) * (1 - Math.exp(-4 * dtReal)); if (Math.abs(viewFov - wantFov) < 0.05) viewFov = wantFov;
  craft.fov = viewFov;
  const owner = orbitOwner(solar.owns, params.paused, sight.on, craft);
  moonChase.space();
  marsTime(dtReal); marsPanel.update();
  if (photon.flying) photon.step(dtReal);
  const swarmReady = solar.step(dtReal, !galaxyRunning && (owner === 'solar' || owner === 'cruise'), viewFov);
  if (craft.local === 'sun') handlePilot(solar.pilotEvent);
  if (onSurface) { surfaceFrame(dtReal); return; }   // just landed
  // another star's planets: arriving, flying among them, leaving
  if (craft.on && !craft.local && exo && sky && (exoCheck = (exoCheck + 1) % 15) === 0) {
    const goal = course?.it; // on course for a star, others on the way are only passed
    if (!goal) { const h = nearestHost(); if (h) enterExoShip(h); }
  }
  if (craft.on && !craft.local && exo && sky) {
    const goal = course?.it;
    if (goal?.system && !goal.isSun && sky.world(goal, exoWorld).distanceTo(camera.position) / AU_KPC < TAKE) enterExoShip(goal);
  }
  if (craft.local === 'exo') {
    exoLayer.step(dtReal, viewFov);
    handlePilot(exoLayer.pilotEvent); if (onSurface) { surfaceFrame(dtReal); return; }
    if (craft.local === 'exo' && exoLayer.shipFromStar(tmpA).length() > RELEASE && !exoLayer.withRock) leaveExoShip();
  }

  let orbit = 1;
  if (sight.on) earthInfo = earth.update(dtReal, sight.home ? sky.world(sight.home, tmpC) : sunWorld, !!sight.home);
  else if (craft.local === 'exo') { followExo(); orbit = 0; }
  else if (craft.on && !craft.local) {
    if (sky && starCheck-- <= 0) { // flying past a star with planets?
      starCheck = 10;
      const close = PASSING / 206264.806, any = around?.nearest < close;
      starNear = any ? sky.nearestStar(sky.state.camLocal, close) : null;
      // stars with planets are not always among the drawn ones, or stand at another measured distance there
      const known = any && exo && nearestKnown(starNear?.dPc ?? close);
      if (known) starNear = known;
      if (deep?.nearest && deep.nearest.dPc < (starNear?.dPc ?? Infinity)) starNear = { ...deep.nearest.star, local: deep.nearest.star.local, dPc: deep.nearest.dPc };
      passing = !course && starNear && starNear.dPc * 206265 < PASSING ? starNear.host ?? hostOfStar(starNear) : null;
    }
    prevPos.copy(camera.position);
    lookAround(dtReal);
    shipInfo = ship.update(dtReal);
    // do not jump over the target between two frames, nor, by hand, over the star one flies at
    const goalAt = course?.it?.system || course?.it?.isSun ? course.at(tmpC) : !course && around && craft.drive === 'cruise' ? sky.world({ local: around.star }, tmpC) : null;
    if (goalAt) {
      const c = goalAt.toArray(), hit = sweep(prevPos.toArray(), camera.position.toArray(), c, 0.98 * TAKE * AU_KPC);
      if (hit !== null && hit > 0) { camera.position.lerpVectors(prevPos, camera.position, hit); ship.pos.copy(camera.position); if (!course) exoCheck = 14; }
    }
    rel.uBeta.value = pizza.step(dtReal) ?? shipInfo.viewBeta; // the ship flies along its nose, which is -z in view space (the uniform's default)
    orbit = 0;
  } else if (solar.owns) {
    followSolar();
    orbit = camera.position.distanceTo(controls.target);
    camera.fov = viewFov; camera.near = 1e-9; camera.far = 1e8;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  } else {
    // follow the focus: while flying, glide towards it; afterwards only carry along its motion, so a
    // user's pan offset (right-drag) is kept
    focusPoint(tmpA);
    const fast = realFocus ? 6 : 4, zoom = realFocus ? 2 : 2.5;
    if (flyTo === null) flyFrom = null;
    if (flyTo !== null) {
      flyFrom ??= controls.target.clone();
      tmpB.subVectors(tmpA, controls.target);
      // Lock onto the moving point on final approach, even for short-period orbits.
      const left = tmpB.length();
      if (left > 0 && (!trackedPlanet || left > 2 * flyTo)) tmpB.multiplyScalar(glideStep(left, controls.target.distanceTo(flyFrom), camera.position.distanceTo(controls.target), dtReal, fast) / left);
    }
    else tmpB.subVectors(tmpA, lastFocus);
    lastFocus.copy(tmpA);
    controls.target.add(tmpB); camera.position.add(tmpB);
    if (flyTo !== null) {
      const off = tmpB.subVectors(camera.position, controls.target), dd = off.length();
      let turned = true;
      if (flyDir) { // swing round to the side the Sun is on, so the thing looks the way it does from Earth
        off.normalize().lerp(flyDir, 1 - Math.exp(-3 * dtReal));
        if (off.lengthSq() < 1e-6) off.set(flyDir.z, flyDir.x, flyDir.y);
        turned = off.normalize().dot(flyDir) > 0.9999;
      }
      const nd = dd * Math.pow(flyTo / dd, 1 - Math.exp(-zoom * dtReal));
      off.setLength(nd); camera.position.copy(controls.target).add(off);
      if (turned && Math.abs(Math.log(nd / flyTo)) < 0.01 && tmpA.distanceTo(controls.target) < 0.01 * flyTo) { flyTo = null; flyDir = null; }
    }
    if (vr.state.presenting) { // in a headset there is no mouse: the right thumbstick turns the view and moves in and out
      const { left, right } = vr.sticks(), turn = right[0] || left[0], dolly = right[1] || left[1];
      tmpC.subVectors(camera.position, controls.target).applyAxisAngle(camera.up, -turn * 1.2 * dtReal).multiplyScalar(Math.exp(dolly * 1.5 * dtReal));
      camera.position.copy(controls.target).add(tmpC);
    }
    cinemaFrame(dtReal);
    // "up": the planets' north near the Sun, the Milky Way's north from a light-year out
    const lg = Math.log(camSunAU), f = smooth(Math.log(RELEASE), Math.log(UP_TURNED), lg);
    setUp(tmpC.copy(ECL_UP).lerp(GAL_UP, f).normalize());
    controls.update();
    orbit = camera.position.distanceTo(controls.target);
    camera.fov = viewFov; camera.near = Math.max(1e-14, orbit * 1e-3); camera.far = glass.on ? 1e11 : 1e8;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  if (!photon.flying) descend(dtReal); else ground = { fade: 0, alt: Infinity };
  handFrame(); questFrame(dtReal); guide.update(dtReal);
  chase(); tripFrame();
  lateral.update(); minding(dtReal); realities.update();
  encounter.update(dtReal); silence.update(dtReal); antisolar.update(dtReal);
  updateBeacon(dtReal);

  // Simulated particles stand in for a whole galaxy. Close to the Sun, where real stars are known, they step aside.
  const dSunKpc = camera.position.distanceTo(sunWorld);
  const simFade = sight.on ? 0 : past * (1 - fadeNear * (1 - Math.max(smooth(0.3, 3, orbit), smooth(2, 6, dSunKpc))));
  const scale = pointScale(renderer, camera), pr = renderer.getPixelRatio();
  starMat.uniforms.uScale.value = scale; starMat.uniforms.uBright.value = params.brightness * simFade;
  starMat.uniforms.uMinPx.value = LOW ? 1.2 : 1.5 * pr;
  if (points) points.visible = simFade > 0.002 && !collision.ready;
  collision.look({ camera, scale, brightness: params.brightness * simFade, minPx: LOW ? 1.2 : 1.5 * pr, visible: simFade > 0.002 });
  const left = (b) => collision.ready && b.i > iM31;       // the small galaxies are not part of the collision
  const h = innerHeight, occupied = [], nearHole = (holeInfo?.r ?? Infinity) < 2000; // names would sit at their unbent places

  const discs = craft.local === 'exo' || exoAhead ? exoLayer.discs([]) : solarWasShown && solar.discs ? solar.discs([]) : null;      // names behind a planet are not written on it
  gal.forEach((b) => {
    // a soft glow keeps distant galaxies findable; it fades once the galaxy itself is big on screen
    const dist = camera.position.distanceTo(b.pos), px = (25 * scale) / dist / pr;
    b.glow.position.copy(b.pos);
    b.glow.scale.setScalar(dist * 0.05 * b.lum);
    b.glow.material.opacity = (left(b) ? 0 : 1) * galaxyVisibility(b.def.name) * 0.45 * params.brightness * simFade * Math.max(0, Math.min(1, 1.6 - px / 60)) * (1 - smooth(0.02, 0.2, rel.uBeta.value));
    const arr = b.path.geometry.attributes.position.array;
    arr.set([b.pos.x, b.pos.y, b.pos.z], 0);
    for (let q = 0; q < b.count; q++) {
      const o = ((b.head - 1 - q + PATH) % PATH) * 3;
      arr[3 * q + 3] = b.buf[o]; arr[3 * q + 4] = b.buf[o + 1]; arr[3 * q + 5] = b.buf[o + 2];
    }
    b.path.geometry.setDrawRange(0, b.count + 1);
    b.path.geometry.attributes.position.needsUpdate = true;
    b.path.visible = params.paths && !collision.ready && !sight.on && !craft.on && z < 0.005;

    // labels of the simulated galaxies; hide one sitting on top of a bigger galaxy's label (e.g. the LMC next to
    // the Milky Way from afar), and the Milky Way's own when we are inside it
    tmpB.copy(b.pos).applyMatrix4(camera.matrixWorldInverse);
    if (rel.uBeta.value > 0) aberrateView(tmpB, rel.uBeta.value);
    tmpC.copy(tmpB).applyMatrix4(camera.projectionMatrix);
    const x = (tmpC.x * 0.5 + 0.5) * innerWidth, y = (-tmpC.y * 0.5 + 0.5) * h;
    let show = params.labels && !left(b) && !nearHole && tmpB.z < 0 && Math.abs(tmpC.x) < 1.1 && Math.abs(tmpC.y) < 1.1;
    if (show && b.i === iMW && (sight.on || (fadeNear > 0.5 && dist < 4))) show = false;
    if (show && sight.on && sight.horizon && tmpA.subVectors(b.pos, sunWorld).dot(tmpC.fromArray(eqToScene(earth.frame.up))) < 0) show = false;
    if (show && discs?.some((d) => Math.hypot(x - d[0], y - d[1]) < d[2])) show = false;
    if (show && occupied.some((s) => Math.hypot(s[0] - x, s[1] + 8 - y) < 16)) show = false;
    if (show) occupied.push([x - 4, y - 8, b.def.name.length * 6.6 + 16]);
    b.el.style.display = show ? '' : 'none';
    if (show) b.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  });
  if (collision.ready) {
    const [x, y, z] = collision.state.sun, el = collision.label; tmpC.set(x, z, -y).applyMatrix4(camera.matrixWorldInverse); const front = tmpC.z < 0; tmpC.applyMatrix4(camera.projectionMatrix);
    el.hidden = !params.labels || !front || camera.position.distanceTo(controls.target) > 90 || camera.position.distanceTo(tmpB.set(x, z, -y)) > 90;      // (from afar it lies on the name of its galaxy)
     el.style.transform = `translate(${((tmpC.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-tmpC.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
  }
  if (sky && sgr) {
    sky.world(sgr, holeWorld);
    const starR = realFocus && sky.starRadiusPc(realFocus);
    controls.minDistance = (silence.on || antisolar.on) && flyTo === null ? 2 * LY_KPC : trackedPlanet && trackedPlanet.host === realFocus ? 2e-11 : realFocus === sgr ? 1.6 * RS : starR ? 1.6 * starR * 1e-3 : realFocus?.system || realFocus?.isSun ? 2e-11 : 2e-5;
    holeInfo = hole.update({ camera, holeWorld, fade: vr.state.presenting ? 0 : fadeNear,   // the hole is drawn for one flat screen only
       disk: params.disk, brightness: params.brightness,
      dSeconds: craft.on && craft.drive !== 'cruise' ? Math.pow(10, craft.lapseExp) * 3.15576e7 * dtReal : pizza.flying ? PIZZA_LAPSE * dtReal : 8 * SGR_A.rsLightSeconds * dtReal });
    if (!hole.mesh.material.uniforms.map.value && sky.domeMap) hole.setMap(sky.domeMap);
    sLabels = sStars ? sStars.update({ holeWorld, camera, fade: vr.state.presenting ? 0 : fadeNear, dt: dtReal, running: !craft.on }) : [];
    if (craft.on && holeInfo.inside && !fellAt) { fellAt = now; ship.stop(); }
    if (fellAt) { // behind the horizon: no picture, no way back. After a moment the ship is handed back outside.
      flashEl.style.background = '#000'; flashEl.style.mixBlendMode = 'normal'; flashEl.style.opacity = 1;
      if (now - fellAt > 9000 || !craft.on) { flashEl.style.opacity = 0; flashEl.style.background = ''; flashEl.style.mixBlendMode = ''; const back = craft.on; fellAt = 0; if (back) visitHole(); }
    }
  }
  cosmos?.update({ sunWorld, camera, fade: 1 - smooth(20, 120, t), show: params.web && !sight.on, pxScale: scale, pixelRatio: pr, brightness: params.brightness, z });
  // the afterglow of the Big Bang: invisible (microwaves) today, visible light once the universe is hotter than a stove
  const T = temperatureK(z), glow = 0.38 * smooth(650, 3000, T) * (0.25 + 0.75 * smooth(2000, 9000, T));   // held back, so the text stays readable
  document.body.classList.toggle('glow', glow > 0.05);
  if (glow > 0) { const c = blackBodyRGB(T); renderer.setClearColor(new THREE.Color(c[0] * glow, c[1] * glow, c[2] * glow)); } else renderer.setClearColor(0x000000);
  pulsarNear = 0;
  if (params.sound && sky) {
    const cam = sky.state.camLocal, fwd = camera.getWorldDirection(tmpB);
    sound.update({
      ship: craft.on && shipInfo ? { on: true, phi: shipInfo.phi, thrust: shipInfo.thrust, warp: shipInfo.warp ? 1 : 0 } : null,
      pulsars: sight.on || z > 0.005 ? [] : pulsars.map((it) => {
        const d = Math.hypot(it.local[0] - cam[0], it.local[1] - cam[1], it.local[2] - cam[2]);     // parsecs
        let rate = 1;
        if (craft.on && shipInfo && !shipInfo.warp && shipInfo.beta > 0) { // flying towards it the ticks come faster, away slower (Doppler)
          const cos = sky.world(it, tmpC).sub(camera.position).normalize().dot(fwd);
          rate = 1 / (shipInfo.gamma * (1 - shipInfo.beta * cos));
        }
        const volume = Math.max(it === realFocus ? 0.45 : 0, 1 / (1 + (d / 25) ** 2)); if (volume > 0.05) pulsarNear = Math.max(pulsarNear, volume);
        return { name: it.name, period: it.period, rate, volume };
      }),
    });
  }
  starViews?.update({ camera, sunWorld, focus: realFocus, fade: sight.on ? 0 : fadeNear, dt: dtReal });
  // the simulated galaxies hand over to their photo (today), and the Milky Way to its detailed model
  const shown = galViews ? galViews.update({ camera, fadeNear, fadeFar, visibility: galaxyVisibility, show: params.photos, pxScale: scale, pixelRatio: pr }) : {};
  const mwWeight = mw.ready && !collision.ready ? 1 - smooth(2500, 3500, t) : 0;
  gal.forEach((b) => { const o = b.i === iMW ? mwWeight : shown[b.def.name] ?? 0; for (let k = 0; k < 3; k++) starMat.uniforms.uShow.value[3 * b.i + k] = (1 - o) * galaxyVisibility(b.def.name); });
  mw.update({ center: gal[iMW].pos, weight: mwWeight * simFade * galaxyVisibility(gal[iMW].def.name), brightness: params.brightness / 0.7, pxScale: scale, minPx: LOW ? 1.2 : 1.5 * pr, cameraDistKpc: dSunKpc });
  ensureSystem(realFocus);
  planetLabels = exo && sky ? exo.update({ focus: craft.on ? null : realFocus, camLocal: sky.state.camLocal, sunWorld, fade: fadeNear, show: params.exo, pixelRatio: pr, limit: sky.state.limit ?? 6.5,
    own: craft.on && (craft.local === 'exo' || exoAhead) && exoLayer.glow > 0.5 ? exoLayer.it : null }) : [];
  if (deep && sky) {
    deep.update({ camLocal: camPc(), sunWorld, goal: craft.on ? course?.it ?? exoHost ?? realFocus : realFocus, fade: sight.on || collision.on ? 0 : fadeNear, web: params.web, dt: dtReal,
      pxScale: scale, pixelRatio: pr, brightness: params.brightness, limit: sky.state.limit ?? 6.5, minPx: LOW ? 1.2 : 1.5 * pr });
  }
  visitFrame(); pickFrame();
  sky?.update({ away: sight.on ? sight.home : null, standIn: holeInfo?.near ?? 0, galaxyVisibility, sunWorld, fadeNear, fadeFar, earth: sight.on, fov: camera.fov, brightness: params.brightness, pxScale: scale, pixelRatio: pr,
    show: { constellations: params.constellations, photos: params.photos, milkyway: params.milkyway, labels: params.labels && !nearHole && !planetBelow(), exo: params.exo }, hideSun: sunHidden,
    beta: rel.uBeta.value, horizonUp: sight.on ? earthInfo.horizonUp : null, extra: params.labels ? [...(sight.on ? earthInfo.extra : []), ...planetLabels, ...sLabels, ...(craft.local ? [] : deep?.names ?? [])] : null, occupied, focusItem: realFocus,
    discs });
  // another star's system ahead (or around the free camera): drawn in its own pass, below
  const exoAt = followAhead(dtReal, fadeNear > 0.5 && !sight.on && !vr.state.presenting);
  if (boom?.nova.item && sky) {
    // time at the star runs with the ship's time-lapse on board, otherwise with the supernova clock. While the
    // flash is still on its way to the camera, that clock hurries, so the wait is seconds instead of centuries.
    const n = boom.update({ dYears: novaYears(dtReal, craft, boom.nova, params.novaExp), camLocal: sky.state.camLocal, lightTime: params.lightTime,
      fade: fadeNear, viewport: renderer.getDrawingBufferSize(tmpV2), pixelRatio: pr, brightness: params.brightness });
    sky.setStarMag(n.item, n.seen >= 0 ? 99 : null);
    // under Earth's air a supernova this close lights up the whole sky
    flashEl.style.opacity = sight.on && n.seen >= 0 && n.mag < -5 ? Math.min(0.5, (-5 - n.mag) * 0.04).toFixed(3) : 0;
  }
  // the Solar system, seen with the page's camera when the page drives
  const dAU = camera.position.distanceTo(sunWorld) / AU_KPC;
  const solarShown = solarFade > 0.01 && !sight.on && dAU < 2e5;
  if (solarShown) {
    if (!solar.owns) {
      tmpA.subVectors(camera.position, sunWorld).applyQuaternion(SOLAR_QI).multiplyScalar(SOLAR_U / AU_KPC);
      solar.follow(tmpA, tmpQ.copy(SOLAR_QI).multiply(camera.quaternion), camera.fov, camera.aspect);
      solar.camera.updateMatrixWorld();
    }
    // orbits and streams fade out between 800 and 20,000 AU, where they shrink to nothing
    const out = smooth(Math.log(800), Math.log(20000), Math.log(dAU));
    solar.layout(dtReal, { fade: solarFade * (1 - out), beltFade: solarFade * (1 - smooth(Math.log(3e4), Math.log(2e5), Math.log(dAU))), labels: params.labels, swarmReady, paused: params.paused });
    crownWorlds(solar.bodies, 'Sun', empire, solar.camera);
    solar.paint();
  }
  solar.scene.visible = solarShown;
  if (!solarShown && solarWasShown) solar.hideLabels();
  solarWasShown = solarShown;
  solar.labels(solarShown && params.labels && dAU < 300 && !nearHole && ground.fade < 0.5);
  playerMap?.update(fadeNear > 0.5 && z < 0.005 && !sight.on && !nearHole && ground.fade < 0.5);
  // close to the Sun the layer's own Sun replaces the catalogue's point
  const hideSun = solarShown && dAU < 300;
  if (sky && hideSun !== sunHidden) { sunHidden = hideSun; sky.setStarMag(sky.find('Sun'), hideSun ? 99 : null); }

  if (backstage.outside(dtReal, sunWorld, rel.uBeta.value)) { backstage.enter(); }      // (from the next picture on)
  // in a headset: the focus floats 1.5 m away; in the Earth view and on board only the head's turning counts
  vr.end(xrFrame, sight.on || craft.on ? 0 : camera.position.distanceTo(controls.target) / 1.5);
  const covered = ground.fade >= 1;      // nothing but the ground, its air and its own sky
  let glare = null; const nearSun = dSunKpc < 0.5;
  if (covered) HDR.used = false;
  if (HDR.used) picture.begin(); else picture?.free();
  if (!covered) renderer.render(scene, camera);
  if (solarShown && !covered) {
    renderer.autoClear = false; renderer.clearDepth();
    renderer.render(solar.scene, solar.camera);
    renderer.autoClear = true;
    glare = glareOf(solar.glare(), solar.camera);
  }
  if (craft.local === 'exo' || exoAt) {
    const dStar = tmpA.subVectors(camera.position, exoWorld).length() / AU_KPC, plain = !craft.on;
    exoLayer.layout(dtReal, { labels: params.labels && !nearHole && ground.fade < 0.5, plain, showBelts: solar.params.belts, fade: 1 - smooth(Math.log(PREVIEW / 6), Math.log(PREVIEW), Math.log(dStar)) });
    if (exoHost) crownWorlds(exoLayer.bodies, exoHost.name, empire, exoLayer.camera);
    picture?.bind();      // (it may just have painted a planet's texture)
    if (craft.on) sky.setStarMag(exoLayer.it, exoLayer.glow > 0.5 || boom?.nova.item === exoLayer.it ? 99 : null);
    if (!covered) {
      renderer.autoClear = false; renderer.clearDepth();
      renderer.render(exoLayer.scene, exoLayer.camera);
      renderer.autoClear = true;
      glare = glareOf(exoLayer.glare(), exoLayer.camera) ?? glare;
    }
  }
  if (ground.fade > 0) surface.descent.draw();
  drawMates(!nearHole && ground.fade < 0.5);
  pizza.frame(dtReal);
  if (photon.flying) photon.over(dtReal, camera.aspect);
  else if (craft.on && !vr.state.presenting) {
    shipView ??= createShipView(renderer, LOW);
    shipView.render(renderer, camera.aspect, dtReal, showShip, shipInfo?.thrust, lowNow() ? 1 : 1 - smooth(120, 700, ground.alt), pizza.cargo, false, entryHeat());
  }
  // the ground has a picture of its own (surface/post.js): the more of it one sees, the less is done here
  if (picture?.on) picture.end({ k: 1 - ground.fade, glow: (0.55 - 0.43 * (holeInfo?.near ?? 0)) * (1 - 0.88 * smooth(0.04, 0.12, glare?.front ? glare.r : 0)), most: glare || nearSun ? 40 : 7, sun: glare, time: now / 1000 });
  glass.draw();
  if (hudTick-- <= 0) {
    updateGravity(fadeNear > 0.5, z);
    if (craft.local) updateLocalShipHud();
    else if (solar.owns && !(craft.on && shipInfo)) { solar.updateHud(); eventEl.textContent = performance.now() < toastUntil ? toastText : ''; }
    else updateHud();
    hudTick = 10;
  }
}

// --- the gravity here (gravity.js) ----------------------------------------------------------------------
const gStars = { tick: 0, list: [] }, gV = new THREE.Vector3(), gC = new THREE.Vector3();
function gravityHere(today) {
  const pulls = [], kpc = gravity.KPC_M, cam = camera.position;
  gal.forEach((b) => { // the galaxies as wholes
    const at = gV.subVectors(cam, b.pos).toArray(), mult = params.gravity * (b.i === iMW ? params.mwMass : b.i === iM31 ? params.m31Mass : 1);
    pulls.push(b.i === iMW ? gravity.milkyWayPull(at, mult) : gravity.galaxyPull(b.def.name, b.def.comps, at, mult));
  });
  if (!today || !sky) return gravity.total(pulls);
  const system = (sim, name, bodyAU, at, turn, gMult = 1) => {
    for (let i = 0; i < sim.n; i++) {
      if (!sim.alive[i] || !(sim.mass[i] > 0)) continue;
      const to = bodyAU(i, gV).sub(at); if (turn) to.applyQuaternion(turn);
      pulls.push(gravity.pull({ name: name(i), mass: sim.mass[i] * gMult, to: to.multiplyScalar(gravity.AU_M).toArray(), radius: sim.defs[i].radiusKm * 1e3 }));
    }
  };
  system(solar.sim, (i) => BODIES[i].name, solar.bodyAU, solar.owns ? solar.truePosition(gC) : gC.subVectors(cam, sunWorld).applyQuaternion(SOLAR_QI).divideScalar(AU_KPC).add(solar.bodyAU(0, gV)), SOLAR_Q, solar.sim.gMult);
  const host = craft.local === 'exo' ? exoHost : exoAhead;
  if (host) system(exoLayer.sim, (i) => exoLayer.name(i), exoLayer.bodyAU, craft.local === 'exo' ? exoLayer.shipFromStar(gC) : gC.subVectors(cam, sky.world(host, gV)).divideScalar(AU_KPC), null);
  if (!solar.owns && gStars.tick-- <= 0) { gStars.tick = 3; gStars.list = sky.starsNear(sky.state.camLocal, 3); }
  if (!solar.owns) for (const s of gStars.list) {
    const it = s.index !== undefined ? sky.starItem(s.index) : null;
    if (it && it === host || s.key === host?.key) continue;
    pulls.push(gravity.pull({ name: it?.name ?? starName(s), mass: it?.system?.mass ?? starMass(luminosity(s.absMag, s.T), s.T), to: sky.world(s, gV).sub(cam).multiplyScalar(kpc).toArray() }));
  }
  if (sgr) pulls.push(gravity.hoverPull({ name: 'Sagittarius A*', mass: gravity.SGR_MASS, to: sky.world(sgr, gV).sub(cam).multiplyScalar(kpc).toArray() }));
  return gravity.total(pulls);
}
let gravityNow = null;
function updateGravity(today, z) {
  if (!halo || sight.on || z > 0.005 || realities.on) { gravityNow = null; gravityPanel.hide(); return; }
  gravityNow = gravityHere(today);
  gV.fromArray(gravityNow.a).normalize().applyQuaternion(tmpQ.copy(camera.quaternion).invert());
  const big = solar.owns && !craft.on && solar.focus >= 0 && solar.params.magnification > 1;
  gravityPanel.show(gravityNow, gV, craft.on ? '' : big ? 'Bodies are drawn enlarged; close to one, your height counts in its own radii.' : '');
}

// window.planetarium: see src/api.js
// Whatever leads somewhere else leads out of the workshop, the glass and the particle of light first. Without an argument most of them only ask.

function apiBody(name) { if (!craft.local) return -1; const L = LL(), i = name === 'star' || name === 'Sun' ? 0 : localIndex(name); return i !== undefined && localAlive(i) ? i : -1; }
const { api, emit: emitApi } = createApi(leavingFirst({
  resolve: (name) => name,
  where() {
    const st = craft.local && !onSurface ? LL().pilot.state : null;
    return {
      mode: backstage.inside ? 'backstage' : onSurface ? 'walk' : craft.local ? 'ship-local' : craft.on ? 'ship-interstellar' : sight.on ? 'earth-sky' : 'free',
      system: craft.local === 'exo' || onSurface?.layer === 'exo' ? exoHost?.name : craft.local === 'sun' || onSurface ? 'Sun' : null,
      galaxy: solar.owns ? 'Milky Way' : (exoHost?.island ?? deep?.active)?.name ?? null,
      near: st && st.nearest >= 0 ? bodyName(st.nearest) : null,
      altKm: st ? st.alt * AU_KM : null, speedKmS: st ? st.speed * AU_KM : null, throttle: st?.throttle ?? null,
      onSurface: onSurface ? (onSurface.spec.name ?? bodyName(onSurface.body)) : null,
      // (on the Earth and on Mars degrees east of the prime meridian, elsewhere from the left edge of the globe's map)
      site: onSurface?.spec.site ? { what: onSurface.spec.site.what, ...(onSurface.spec.site.zone && { zone: onSurface.spec.site.zone }), name: onSurface.spec.site.name ?? null, lat: +onSurface.spec.site.lat.toFixed(2), lon: +(onSurface.spec.site.lon - (onSurface.spec.site.east ? 180 : 0)).toFixed(2) } : null,
      backstage: backstage.state, collision: collision.tell(), phobos: phobosPanel.tell(solar.phobosShow), cat: solar.cat.state, universe: lateral.away, realities: realities.state, history: histories.away, encounter: encounter.state, silence: silence.state, antisolar: antisolar.state, pizza: pizza.state, bench: bench?.state ?? null, aquarium: tank?.state ?? null, photon: photon.state, mars: solar.terra && { ...solar.terra, sky: undefined, haze: undefined, glow: undefined },
      sunGone: solar.sunGone, plutoAngry: solar.angry, glass: glass.state,
      focus: solar.owns && !craft.on ? solar.focusName : realFocus?.name ?? params.focus, carrying: [...(onSurface && surface ? surface.inventory : carrying)], tally: { ...tally, ...(onSurface && surface?.tally) },
      missions: MISSIONS.map((m) => ({ id: m.id, text: m.text, done: !!m.done })),
      gravity: api.gravity(), course: trip ? trip.name : course?.name ?? null,
      nearby: onSurface && surface ? surface.nearby(60).slice(0, 12) : null,
      lowFlight: lowNow()?.state ?? null, lander: byHand.hand?.state ?? null, landings: progress.summary, expedition: expedition.open ? expedition.state : null, empire: empire.state,
      architecture: (onSurface && surface?.architecture) || null,
      spaceport: (onSurface && surface?.port) || null,
      pets: (onSurface && surface?.pets) || null,
      rover: (onSurface && surface?.rover) || null,
      tube: (onSurface && surface?.tube) || null,
      at: (onSurface && surface?.active && surface.at) || null,
      can: (onSurface && surface?.active && surface.can) || null,
      map: (onSurface && surface?.map) || null, guide: guide.state,
      slowLight: (onSurface && surface?.slow) || null,
    };
  },
  goTo(name) { if (onSurface) return false; landing = null; if (craft.on) setShip(false); setFocus(name); return true; },
  ship(on) { if (onSurface) return false; setShip(on); return craft.on; },
  aim(name) { const i = apiBody(name); if (i < 0) { if (!craft.on || !sky?.find(name)) return false; setFocus(name); return true; } endTrip(); course = null; LL().pilot.aimAt(i, i >= LL().sim.n ? holdAt(i) : 0); return true; },
  throttle(v) { if (!craft.on || (!craft.local && craft.drive !== 'cruise')) return false; setThrottle(Math.max(-0.3, Math.min(1, v || 0))); return true; },
  travel: (name) => travel(sky?.find(name)?.name ?? name),
  visit: (name) => visit(sky?.find(name)?.name ?? name),
  pick(x, y) { const it = pickAt(x, y); if (it) showPick(it); return it && { name: it.name, kind: it.kind, distLy: (it.distPc ?? 0) * PC_LY, about: originOf(it).text, ...(it.entry && { entry: it.entry }) }; },
  gravity() {
    if (onSurface) return { ms2: onSurface.spec.g, g: onSurface.spec.g / gravity.G_EARTH, sources: [{ name: onSurface.spec.name, ms2: onSurface.spec.g, share: 1 }], tidalMs2: null };
    const n = gravityNow; // plain JSON knows no Infinity: null is "no engine can hold you here"
    return n && { ms2: Number.isFinite(n.g) ? n.g : null, g: Number.isFinite(n.g) ? n.g / gravity.G_EARTH : null, tidalMs2: n.hole && n.hole.radii < 3e4 ? n.hole.tide : null,
      sources: n.sources.slice(0, 5).map((s) => ({ name: s.name, ms2: Number.isFinite(s.g) ? s.g : null, share: s.share })) };
  },
  fire() { if (onSurface) return api.act('shoot'); if (!craft.on) return false; fireLaser(); return true; },
  walk(move) { if (backstage.inside) return backstage.control(move); return !!(onSurface && surface?.control?.(move)); },
  act(what) { if (backstage.inside) return what === 'use' && backstage.act(); return !!(onSurface && surface?.act?.(what)); },
  race: (id) => (id === undefined ? { now: lowNow()?.course?.state ?? null, best: progress.races, all: COURSES.map((c) => c.id) } : id === false ? (lowNow()?.course?.end(), true) : startRace(id === true ? null : id)),
  craft: (kind) => (kind === undefined ? { kind: shipKind(), all: Object.keys(SHIPS) } : changeShip(kind)),
  walkTo(what) { return (onSurface && surface?.walkTo(what)) || false; },
  drive(how) { return (onSurface && surface?.drive(how)) || false; },
  map(how) {
    if (typeof how === 'boolean') { params.map = how; mapCtl.updateDisplay(); return true; }
    return !!(onSurface && surface?.zoomMap(how));
  },
  expedition: (what) => (what === undefined ? expedition.state : what === true ? setOut() : what === false ? expedition.giveUp() : expedition.buy(what)),
  spaceport: (what) => (what === true ? toSpaceport() : typeof what === 'string' ? depart(sky?.find(what)?.name ?? what) : (onSurface && surface?.port) || null),
  empire: (show) => { if (show === true) { office.hide(); court.show(); } else if (show === false) court.hide(); return empire.state; },
  performance: (on) => { if (on !== undefined) smoothness.open(!!on); return smoothness.report(); },
  byHand: (on) => landByHand(on),
  steer: (how) => (lowNow() ? lowNow().control(how) : byHand.flying ? byHand.hand.control(how) : craft.on && !onSurface && !how.auto ? helm.control(how) : false),
  lowFlight(on, { holdM = null, lat, lon, body = 'Earth', ...how } = {}) {
    const low = lowNow(); if (on === undefined) return low?.state ?? null;
    if (on && lat !== undefined) { const i = solar.indexOf(body), to = i > 0 && (i === solar.EARTH || BODIES[i]?.name in WORLDS) && solar.sim.alive[i] ? earthPoint({ lat, lon }) : null; if (to) lowOver(i, to, { holdM, ...how }); return !!to; }
    if (!craft.local || onSurface) return false;
    if (!on) { lowWanted = null; if (!low) return false; endLow(surface.descent, LL().pilot); LL().pilot.state.throttle = 0; return true; }
    if (low) { if (holdM !== null) low.follow(holdM); return true; } endTrip(); const st = LL().pilot.state; st.aim = -1; st.far = null; lowWanted = { follow: holdM }; return !!surface?.descent.canSkim();
  },
  music(how) {
    if (typeof how === 'boolean') { params.music = how; if (how && !params.sound) setSound(true); else playMusic(); refreshGui(); }
    else if (how === 'next') music.skip();
    else if (Number.isFinite(how?.volume)) { params.musicVolume = music.volume(how.volume); refreshGui(); }
    return music.state;
  },
  radio: (id) => music.tune(id),
  oops: (on) => oops(on),
  revenge: () => plutosRevenge(),
  terraform: (year, { seconds = null } = {}) => terraform(year, seconds),
  slowLight: (on) => (on === undefined ? surface?.slow ?? null : slowLight(on)),
  async bench(what) {
    if (what === undefined) return bench?.state ?? null;
    if (what === false) return endBench();
    if (!await startBench()) return null;
    if (what === 'switch') bench.flip(); else if (what === 'sit' || what === 'stand') bench.sit(what === 'sit'); else if (what === 'hold' || what === 'go') bench.play(what === 'go'); else if (Number.isFinite(what)) bench.to(what);
    return bench.state;
  },
  async aquarium(what) {
    if (what === undefined) return tank?.state ?? null;
    if (what === false) return endTank();
    if (what === 'log') return tank?.log ?? null;
    if (!await startTank()) return null;
    if (what === 'compare') return tank.compare(); if (what === 'knock') tank.knock(); else if (what === 'hold' || what === 'go') tank.play(what === 'go'); else if (typeof what === 'object' && !tank.set(what)) return null;
    return tank.state;
  },
  pizza: (on) => (on ? pizza.start() : pizza.cancel()),
  photon: (what) => (what === undefined ? photon.state : what === false ? photon.end() : what === true || typeof what === 'number' ? photon.start(what === true ? undefined : what) : photon.act(what)),
  sunLife: (age) => sunLife(age),
  rotationCurve: (how) => mw.rotationCurve(how),
  async survey({ south, maxZ, cone } = {}) {
    await skyReady; if (!cosmos) return null;
    if (south !== undefined) params.south = south; if (maxZ !== undefined) params.surveyZ = Math.max(0, Math.min(0.25, maxZ)); chooseSurvey(); refreshGui();
    await (params.south ? cosmos.all() : cosmos.ensure()); return cosmos.tell(cone);
  },
  glass(how) { if (how === true) return startIdea('glass'); if (how === false) return glass.stop(true); if (how === 'hold' || how === 'go') return glass.hold(how === 'hold'); if (typeof how === 'number') return glass.seek(how); return glass.state; },
  billiards: (on) => billiards(on),
  cat: (what) => (what === undefined ? solar.cat.state : cat(what)),
  phobos(on) { return on === undefined ? phobosPanel.tell(solar.phobosShow) : phobos(on); },
  collision(way, on) {
    if (way === undefined) return collision.tell();
    if (way === false) return endCollision();
    return ['origin', 'show', 'dark'].includes(way) ? collision.toggle(way, on) : collide(way);
  },
  fling: (name, how) => fling(name, how),
  parallel: (w, how) => lateral.to(w, how),
  realities: (what) => realities.ask(what),
  silence: (what) => silence.ask(what),
  antisolar: (what) => antisolar.ask(what),
  goHome: () => histories.home() || lateral.home(),
  history: (id, myr) => histories.to(id, myr),
  noGround: (name) => (histories.away && craft.local === 'sun' && solar.sim.index.get(name) === solar.EARTH ? 'The Earth of another history has no ground yet: goHome() first' : null),
  encounter: async (rule, seconds) => { if (rule === false) return encounter.close(); await startEncounter(rule); if (Number.isFinite(seconds)) encounter.seek(seconds); return encounter.state; },
  minds: () => minds.list(),
  forgetMe: () => forgetMe(),
  join: () => !!visitors?.turn(true),
  leave: () => { visitors?.turn(false); return !!visitors; },
  players: () => visitors?.list() ?? null,
  invite: () => visitors?.invite() ?? null,
  emote: (what) => !!visitors?.emote(what),
  toEverybody, offerTime: () => !!visitors?.offerTime(), takeTime: async () => !!(await visitors?.takeTime()),
  follow(name) { const p = [...(visitors?.live.everyone.values() ?? [])].find((q) => q.name === name), way = p && wayTo(p, knowPlaces); if (way) { followPlayer(way,p);return true; } if(p&&canLocate(p,knowPlaces)){ resolveWay(p,knowPlaces,visitors.live).then(to=>{if(to)followPlayer(to,p);else toast('That visitor could not be located.',5);});return true;} return false; },
  say: (text) => toast(text, 6),
  standAt(lat, lon, body = 'Earth') { if (body !== 'Earth') { const i = solar.indexOf(body), to = i > 0 && BODIES[i]?.name in WORLDS && solar.sim.alive[i] ? earthPoint({ lat, lon }) : null; if (to) worldOnFoot(i, to); return !!to; } const town = typeof lat === 'string' && TOWNS.find((n) => n.toLowerCase().startsWith(lat.trim().toLowerCase() || '?')); if (town) { toTown(town); return true; } const to = earthPoint({ lat, lon }); if (!to) return false; leaveSurface(); startOnEarth(to); return true; },
  eclipse: (what) => (what === undefined ? moonChase.info() : what === false ? (moonChase.end(), true) : ['stand', 'space', 'glass', 'fast'].includes(what) ? moonChase.act(what) : moonChase.start(what)),
  findLife: () => goToLife(),
  mountains: () => toMountains(),
  backstage: (how) => (how === undefined ? backstage.state : typeof how === 'boolean' ? (how ? goBackstage(true) : backstage.leave()) : false),
  lever: (g) => (backstage.inside ? backstage.pull(g) : false),
  rollUp: (on) => rollUp(on),
  ideas: (id) => (id === undefined ? IDEAS.map(({ id, title, text, kind }) => ({ id, title, text, kind })) : startIdea(id)),
}));
window.planetarium = api;
// Hints for the first steps of whatever one has picked (src/guide.js)
const guide = createGuide({ root: document.getElementById('guide'), host: {
  touch: () => !!touch?.on, words: (text) => (pad?.on ? forPad(text) : text), ideas: () => ideas.show(), go: (what) => { if (what === 'mars') marsOnFoot(sunnyMars); else if (what.startsWith('aim:')) api.aim(what.slice(4)); },
  where: () => ({ ...api.where(), nearby: onSurface && surface?.active ? surface.nearby(3000) : null, sun: sunLife(), eclipse: moonChase.info(), wayTo: (p) => (onSurface && surface?.active ? surface.wayTo(onMap(p.lat, p.lon)) : null) }),
} });
for (const type of ['conquest', 'decree', 'talk', 'jump', 'summit', 'fling', 'impact', 'collision', 'expedition', 'slowlight-camera', 'slowflash', 'tube', 'backstage', 'spaceport']) api.on(type, (e) => guide.event(e));

// "What can I do here?" (src/ideas.js). Whoever picks something there gets it, whatever they are in the middle of: all of
// it ends first, and the Solar system is as it stands today
function afresh() {
  endViews(); glass.stop(); guide.stop(); expedition.pause(); office.hide(); court.hide(); gates.hide(); empire.raiding = false; pickCard.hide(); visiting = null; toastUntil = 0;
  backstage.leave(); backstage.wantIn = false; leverBack();
  if (collision.on) endCollision();
  encounter.close(); greening++; growing = null; wantFrontier = wantBench = wantTank = false;      // also what is still loading
  photon.end(); pizza.cancel(); lateral.close(); histories.close();
  leaveSurface(); endDescent(); landing = null; prank = null;
  if (craft.on) setShip(false);
  if (sight.on) setEarth(false);
  if (beacon.active) clearBeacon();
  // from however far away, and whatever was in focus: the view the page opens with
  camera.position.set(0, 2.6, 5.6).multiplyScalar(AU_KPC).applyQuaternion(SOLAR_Q).add(sunWorld); pendingPlanet = null; flyTo = null; takeSolar(); followSolar(); fadeNow = 1;
  if (sky) sceneToEq(camera.position.clone().sub(sunWorld).multiplyScalar(1000).toArray()).forEach((x, k) => { sky.state.camLocal[k] = x; }); // findLife() looks from here
  moonChase.end(); solar.stopAging(); solar.noSwarm(); solar.billiards.turn(false); solar.cat.stop('reset');
  ensureToday(); solar.resetParams();       // the date, and gravity and masses as they are
  params.paused = false; pause.manual();    // whatever was held: what one picks shall move
}
const IDEA = {
  expedition: () => { ideas.hide(); photon.end(); court.hide(); gates.hide(); office.show(); },
  empire: () => { ideas.hide(); photon.end(); office.hide(); gates.hide(); court.show(); },
  collision: () => collide(),
  wuerzburg: () => startOnEarth(null, { day: true }),
  tube: () => { rollUp(true); },
  slowlight: () => slowLight(),
  glass: () => glass.start(),
  billiards: () => billiards(true),
  cat: () => cat(true),
  pizza: () => pizza.start(),
  photon: () => photon.start(),
  mars: () => marsOnFoot(sunnyMars),
  eclipse: () => moonChase.start('Luxor 2027'),
  aliens: () => { const f = findLife(); if (!f) { toast('The neighbours are not in the catalogue yet. Try again in a moment.'); return; } visit(f.it.name, f.worlds[0].planet); },
  market: () => { const c = nearestCity(true); if (!c) { toast('The market is not in the catalogue yet. Try again in a moment.'); return; } visit(c.star, c.world); },
  spaceport: () => { const c = nearestCity(true); if (!c) { toast('The spaceport is not in the catalogue yet. Try again in a moment.'); return; } visit(c.star, c.world); },
  alps: () => toMountains(),
  terraform: () => { toMars(); solar.params.speedExp = -1.2; terraform(1000); },        // (at the usual five days a second Mars goes round the Sun meanwhile, and the camera is left with its night side)
  oops: () => oops(true),
  histories: () => { setShip(true); besideBody(solar.EARTH, 1.45, 0.5); histories.toggle(); },
  sun: () => sunLife(true),
  frontier: () => startFrontier(),
  backstage: () => goBackstage(),
  bench: () => startBench(),
  aquarium: () => startTank(),
  antisolar: () => { antisolar.open().catch(() => {}); },
};
// where probes have landed on Mars, degrees north and east: Jezero, Gale, Meridiani, Gusev, Ares Vallis, Chryse, Utopia
const LANDED = [[18.44, 77.45], [-4.59, 137.44], [-1.95, -5.53], [-14.57, 175.47], [19.1, -33.25], [22.27, -47.95], [25.07, 109.93]];
// the one with the highest Sun just now: nobody's first step on Mars should be into the dark
const sunnyMars = () => sunnyOn(solar.MARS, LANDED, 1);
// the place of these where the Sun stands closest to that height (its sine); of a whole world: well up, with shadows
const ALL_ROUND = Array.from({ length: 36 }, (_, k) => [[-22, 4, 19][k % 3], 30 * Math.floor(k / 3) - 175]);
function sunnyOn(i, places = ALL_ROUND, height = 0.55) {
  solar.settle();
  const d = solar.bodyAU(0, new THREE.Vector3()).sub(solar.bodyAU(i, new THREE.Vector3())).toArray(), sun = unit(invertRows(planetFor('sun', i).globe).map((row) => row.reduce((s, v, k) => s + v * d[k], 0)));
  const high = ([lat, lon]) => onMap(lat, lon).reduce((s, v, k) => s + v * sun[k], 0), off = (p) => Math.abs(high(p) - height), [lat, lon] = places.reduce((a, b) => (off(b) < off(a) ? b : a));
  return { lat, lon };
}
// The sticks and triggers of a controller (src/gamepad.js) in the units that the mouse and the fingers have here: pixels
function padMove(mode, { left, right, pull, held }, dt) {
  const px = 480 * dt, dx = right.x * px, dy = -right.y * px;
  if (mode === 'ship') helm.stick(left.x, left.y, pull);
  else if (mode === 'low') { helm.stick(0, 0, pull); lowNow()?.stick(left.x, left.y); if (dx || dy) lowNow()?.look(dx, dy); }
  else if (mode === 'lander') { const h = surface?.descent.hand; h?.stick(left.x, left.y); if (dx) h?.turn(-0.003 * dx); }
  else if (mode === 'walk') { surface?.stick(left.x, left.y); if (dx || dy) surface?.look(dx, dy); }
  else if (mode === 'drive') { surface?.stick(left.x, held('A') || !pull ? left.y : pull); if (dx || dy) surface?.look(dx, dy); }      // (braking in the air: the stick is for flips)
  else if (mode === 'indoors') { backstage.stick(left.x, left.y); if (dx || dy) backstage.steer(dx, dy, 0.005); }
  else if (mode === 'earth') earth.look((left.x + right.x) * 0.9 * dt, (left.y + right.y) * 0.9 * dt, Math.exp(1.5 * pull * dt));
  else if (mode === 'space' && dt) orbitBy(solar.owns ? solar.controls : controls, (left.x + right.x) * 1.4 * dt, (left.y + right.y) * 1.1 * dt, Math.exp(-1.8 * pull * dt));
}
// round what the camera looks at (the planets have a camera of their own), which stays in the middle (the way one looks goes where the stick points); a hand on it ends whatever flight was under way
function orbitBy(c, yaw, pitch, away) {
  c.dispatchEvent({ type: 'start' });
  const cam = c.object, off = tmpC.subVectors(cam.position, c.target), polar = off.angleTo(cam.up), to = Math.max(0.03, Math.min(Math.PI - 0.03, polar + pitch));
  off.applyAxisAngle(tmpB.crossVectors(cam.up, off).normalize(), to - polar).applyAxisAngle(cam.up, -yaw);
  cam.position.copy(c.target).add(off.multiplyScalar(away)); c.dispatchEvent({ type: 'end' });
}
let padLast = 0, padLine = false;
function padFrame(now) {
  if (!pad) return; const dt = Math.min(0.1, Math.max(0, (now - padLast) / 1000)); padLast = now; pad.poll(dt); document.body.classList.toggle('pad', pad.on);
  if (pad.on && !onSurface && !frontier && !bench && !tank) { const line = padHelp(whatNow()); if (helpEl.textContent !== line) helpEl.textContent = line; padLine = true; }      // (on the ground the panel has them)
  else if (padLine) { padLine = false; showMode(); }
}
function startIdea(id) {
  if (!Object.hasOwn(IDEA, id) || frontier || bench || tank || vr.state.presenting) return false;
  if (id !== 'expedition' && id !== 'empire') afresh();        // (these two only open their sheet: whoever is out stays out)
  IDEA[id](); refreshGui(); if (id !== 'expedition' && id !== 'empire') guide.start(id);
  return true;
}
const ideas = createIdeas({ root: document.getElementById('ideas'), buttons: [...document.querySelectorAll('.ideas-button')], storage: () => window.localStorage, start: startIdea, fingers: () => !!touch?.on });
touch = createTouch({
  canvas: renderer.domElement, forced: query.has('touch') ? query.get('touch') !== '0' : null,
  move: (x, y) => { if (backstage.inside) backstage.stick(x, y); else if (onSurface) surface?.stick(x, y); else if (lowNow()) lowNow().stick(x, y); else byHand.hand?.stick(x, y); }, look: (dx, dy) => { if (backstage.inside) backstage.steer(dx, dy, 0.005); else if (onSurface) surface?.look(dx, dy); else if (lowNow()) lowNow().look(dx, dy); else byHand.hand?.turn(-0.006 * dx); },
  state: whatNow,
});
// what somebody is doing, and what they could do: decides which buttons there are, on the screen and on a controller
function whatNow() {
    if (backstage.inside) return { mode: 'indoors', use: backstage.use, floating: Math.abs(solar.sim.gMult) < 0.03 };
    if (onSurface) { const c = surface?.active ? surface.can : {}; return { mode: surface?.rover?.driving ? 'drive' : 'walk', use: c.use, flash: c.flash, scan: c.scan, takeoff: c.takeoff, call: c.callrover, callship: c.callship, roll: c.roll, carrying: c.drop, conquer: c.conquer, eager: c.eager, court: c.court }; }
    if (byHand.flying) return { mode: 'lander' };
    if (lowNow()) return { mode: 'low', holding: lowNow().state.followM !== null, weapon: galaxyWeapon ? 'Pulse' : 'Laser' };
    if (craft.on) return { mode: 'ship', byhand: byHand.offered && !byHand.armed, local: !!craft.local, near: !!craft.local && LL().pilot.state.nearest > 0, weapon: galaxyWeapon ? 'Pulse' : 'Laser', beacon: beacon.active, sideways: craft.local === 'sun' && !lateral.on && !lateral.away && !histories.on };
    return { mode: sight.on ? 'earth' : 'space', paused: params.paused };
}
helm.taken = () => lateral.on || histories.on || byHand.flying;      // (they have A and D for themselves)
const dialogOpen = () => [...document.querySelectorAll('dialog[open]')].pop();
pad = createGamepad({
  state: () => (frontier || bench || tank || photon.on || glass.on ? { mode: 'scene' } : dialogOpen() ? { mode: 'dialog' } : ideas.on || office.on || court.on || gates.on ? { mode: 'sheet' } : whatNow()),
  move: padMove, used: () => touch.hide(),
  menu() { const m = window.planetariumManual; if (m?.isOpen) m.close(); else if (!dialogOpen()) m?.open('pad'); },
  cancel() { const d = dialogOpen(); if (d?.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); },
  found: () => toast('Controller found. The Menu button shows what every button does.', 6),
  odd: () => toast('This browser does not know the layout of your controller, so it cannot be used here. Another browser, or a cable instead of Bluetooth, may help.', 8),
});
for (const t of ['pointerdown', 'keydown']) addEventListener(t, (e) => { if (e.isTrusted) pad.off(); }, true);
addEventListener('pointermove', (e) => { if (e.isTrusted && e.pointerType === 'mouse' && Math.hypot(e.movementX, e.movementY) > 2) pad.off(); }, true);

window.__dbg = { get pad() { return pad; }, lowNow, backstage, goBackstage, renderer, frame, collision, stopCinema: () => { cinema = false; }, get trip() { return trip; }, scene, solar, camera, controls, get sky() { return sky; }, hostOfStar: (s) => hostOfStar(s), get exoLayer() { return exoLayer; }, get deep() { return deep; }, get cosmos() { return cosmos; }, get course() { return course; }, pickAt, visit, get exoHost() { return exoHost?.name; }, enterExoShip: (name) => enterExoShip(sky.find(name)), get craft() { return craft; }, get surface() { return surface; }, missions: MISSIONS, tally, setShip, startOnEarth };
window.__stats = () => ({ fps: meter.fps, stars: starViews?.state.shown, near: camera.near, orbit: camera.position.distanceTo(controls.target), solar: { owns: solar.owns, focus: solar.focusName, camSunAU: camera.position.distanceTo(sunWorld) / AU_KPC, date: new Date(solar.dateMs()).toISOString(), painting: solar.painting, band: clockBand, paused: params.paused }, n: S?.n, workers: pool?.workers.length, t: halo?.t, effSpeed, events,
  sky: sky && { ...sky.state, sunWorld: undefined, counts: sky.counts }, focus: realFocus?.name ?? params.focus, flying: flyTo !== null,
  earth: sight.on ? { ...earthInfo, extra: earthInfo?.extra.map((e) => e.name) } : null, ship: craft.on ? { ...shipInfo, ...ship.ship, lapseExp: craft.lapseExp } : null, camSunPc: camera.position.distanceTo(sunWorld) * 1000 });
start().then(() => skyReady).then(() => {
  setTimeout(() => solar.marsMaps, 6000); // Mars as measured: when everything else is there, or at once for whoever turns to it
  setTimeout(() => mw.ensure(), 1500); // the detailed Milky Way: a moment later, so the first view comes quickly
  const f = query.get('focus'), look = query.get('look');
  if (query.has('from')) { const h = sky.find(query.get('from')); if (h) { realFocus = null; setEarth(true, h); } } // ?from=Vega: that star's sky
  else if (query.has('earth') || look || sight.horizon) setEarth(true);
  else if (query.has('ship')) setTimeout(() => setShip(true), f ? 9000 : 0); // after the flight to ?focus=…
  if (query.has('fov') && sight.on) earth.view.fov = Number(query.get('fov'));
  if ((look ?? f) && FAR_START) setFocus(look ?? f);
  if (query.has('web')) zoomOut(Number(query.get('web')) || 4e5); // ?web: out to the cosmic web (optional distance in kpc)
  if (query.has('rewind')) setRewind(Number(query.get('rewind')) || 0.5);
  if (query.has('pizza')) { visitHole(); setTimeout(() => pizza.start(), 0); } // ?pizza: on duty at the pizzeria
  if (query.has('hole')) visitHole(Number(query.get('hole')) || 30); // ?hole=3: start 3 Schwarzschild radii out
  if (query.has('boom')) { const id = setInterval(() => { if (flyTo === null) { clearInterval(id); explode(); } }, 300); } // once the camera has arrived
  if (query.has('workshop')) goBackstage(query.get('workshop') === 'in'); // ?workshop: in front of the tear in the sky, ?workshop=in: behind it
  if (query.has('throw')) throwAndromeda();
  if (query.has('phobos')) phobos();
  if (query.has('photon')) photon.start(Number(query.get('photon')) || undefined); // ?photon, ?photon=7: always the same walk
  if (query.has('cat')) cat(query.get('cat') || true);
  if (query.has('collision')) collide(query.get('collision') || undefined).catch((e) => toast(e.message)); // ?collision, ?collision=headon
  if (query.has('encounter')) startEncounter(query.get('encounter') || undefined).catch(() => {}); // ?encounter, ?encounter=newest
  if (query.has('silence')) silence.open().catch(() => {}); // ?silence
  if (query.has('antisolar')) antisolar.open().catch(() => {}); // ?antisolar
  if (query.has('land')) { const go = () => (deep && exo ? visit(query.get('land')).then((ok) => { if (ok === false) toast(`${query.get('land')} is not known here.`); }) : setTimeout(go, 200)); go(); }      // ?land=Shapley Supercluster: all the way down
  if (query.has('trip')) travel(sky?.find(query.get('trip'))?.name ?? query.get('trip')); // ?trip=Proxima Centauri: all the way from the planets
  if (query.has('meet') && !visitors) toast('This invitation has no key, so nobody would see you there. Ask for a new one.', 7);
  if (visitors && query.has('meet')) followInvitation();
  else if (location.hash === '#sun') sunLife(true);
  else if (query.has('tube')) rollUp(true);        // ?tube: Würzburg, rolled up
  else if (query.has('glass')) startIdea('glass'); // ?glass: into the glass of wine on the old bridge
  else if (query.has('alps')) toMountains();        // ?alps: start on foot below the Grossglockner
  else if (query.has('eclipse')) moonChase.start(query.get('eclipse')); // ?eclipse=Spain (or a date): along with the Moon's shadow
  else if (query.has('walk')) startOnEarth(earthPoint(query.get('walk'))); // ?walk: start on foot in Würzburg
  if (firstVisit({ search: location.search, hash: location.hash, storage: () => window.localStorage }) && !onSurface && !craft.on && !sight.on && !document.querySelector('dialog[open]')) ideas.show(); // (unless somebody was quicker)
});
renderer.setAnimationLoop(frame);   // not requestAnimationFrame: a headset brings its own frame clock
if (query.has('frontier')) startFrontier();
else if (query.has('bench')) startBench();         // ?bench: sit down at the end of time
else if (query.has('aquarium')) startTank().then((ok) => { const seed = Number(query.get('aquarium')); if (ok && Number.isInteger(seed) && seed > 0) tank?.set({ seed }); }); // ?aquarium, ?aquarium=7: always the same water
