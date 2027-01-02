// A planetary system of another star, up close: the star and its planets at their true sizes, on their measured
// orbits (Kepler ellipses; the planets do not pull on each other here), for the ship to fly among and land on.
// It is drawn like the Solar system: a second pass with its own camera, in layer units (U per AU), centred on the ship.
// Layer axes are the page's scene axes, so following the page's camera needs no turning.
// It is built while its star is still far off and follows the page's camera until the ship is among the planets. What
// there is comes out of the dark on the way in, each thing once it is large enough in the sky: the comet cloud, the
// belts, the orbits and planets, and close to a planet its moons. Belts and moons are invented unless measured (debris.js).
//
// For the pilot and the landing (pilot.js, landing.js) it offers a stand-in for the Solar system's physics with the
// same fields (pos, alive, mass, parent, radius, pole, defs …). Positions are stored the way the physics stores
// them (layer (x, y, z) = physics (x, z, -y)), so the same code works for both.
import { dayLength, facing, towards, turnAt } from './spin.js';
import * as THREE from 'three';
import { createPilot } from './pilot.js';
import { BESIDE, createBelts, rockRound, rocksOf, rowPlace } from './belts.js';
import { createDots, smooth } from './dots.js';
import { beltsOf, moonsOf } from '../galaxy/debris.js';
import { createBaker, TEX } from '../textures.js';
import { createCorona, lightSun, sunMaterial } from './sun-look.js';
import { AU_KM, MSUN_KG } from '../bodies.js';
import { EQ2SCENE } from '../galaxy/skymath.js';
import { ellipsePoint } from '../galaxy/planetmath.js';
import { systemLayout } from '../galaxy/exoplanets.js';
import { worldOf, starColour } from '../galaxy/exoworlds.js';
import { planetOf } from './globemap.js';
import { airShell, airUniforms, patchAir } from './air.js';
import { airOf } from './exoair.js';
import { CLOUD_SCALE, cloudUniforms, earthUniforms, patchClouds, patchEarth } from './earthlook.js';
import { giantUniforms, patchGiant } from './giants.js';
import { madeTable, ringMesh } from './rings.js';

export const U = 1e5;
const LOG_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n';
const LOG_F = '#include <logdepthbuf_pars_fragment>\n';
const R_SUN_KM = 695700, EARTH_KM = 6371, MEARTH = 3.0035e-6;
const toHex = (c) => `#${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('')}`;
const col = (v) => [0, 1, 2].map((r) => EQ2SCENE[r][0] * v[0] + EQ2SCENE[r][1] * v[1] + EQ2SCENE[r][2] * v[2]); // equatorial -> scene

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,255,0.6)'); g.addColorStop(0.4, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function createExoLayer({ renderer, labelRoot, LOW, cities }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1e-3, 1e10);
  const light = new THREE.PointLight(0xffffff, 3.3, 0, 0), LIGHT = light.intensity;
  scene.add(light, new THREE.AmbientLight(0xffffff, 0.03));
  const sphere = LOW ? new THREE.SphereGeometry(1, 64, 32) : new THREE.SphereGeometry(1, 128, 64);
  const clock = { value: 0 }, axis = new THREE.Vector3();
  const bake = createBaker(renderer), glowTex = glowTexture();
  const origin = [0, 0, 0];
  let it = null, layout = null, t = 0, bodies = [], bakeQueue = [], sim = null, pilot = null, starGone = false, belts = null, beltList = [], rows = [], turn = null, dots = null, listeners = null, glow = 0;
  const flashes = [];

  // --- the system ---------------------------------------------------------------------------------
  function clear() {
    for (const b of bodies) {
      scene.remove(b.group); if (b.orbit) { scene.remove(b.orbit); b.orbit.geometry.dispose(); }
      b.mesh.material.map?.dispose(); b.mesh.material.normalMap?.dispose(); b.mesh.material.emissiveMap?.dispose(); b.mesh.material.dispose();
      if (b.clouds) { b.clouds.material.map?.dispose(); b.clouds.material.dispose(); }
      b.atmo?.material.dispose(); if (b.ring) { b.ring.geometry.dispose(); b.ring.material.dispose(); b.ring.userData.table.map.dispose(); }
      if (b.glow) { scene.remove(b.glow); b.glow.material.dispose(); }
      if (b.corona) { scene.remove(b.corona); b.corona.geometry.dispose(); b.corona.material.dispose(); }
      b.label.remove();
    }
    belts?.dispose(); dots?.dispose(); listeners?.abort(); belts = dots = listeners = null; beltList = []; glow = 0;
    bodies = []; bakeQueue = []; it = null; sim = null; starGone = false;
    pilot?.leave();
  }
  // host: the star's catalogue item (with .system); t0: the system's clock, days (where the far view left it)
  function build(host, t0 = 0) {
    clear();
    it = host; layout = systemLayout(host); t = t0;
    const sys = host.system, teff = host.teff ?? sys.teff ?? 5500, lum = sys.lum ?? 1;
    const rStarKm = R_SUN_KM * Math.sqrt(Math.max(lum, 1e-5)) * Math.pow(5772 / teff, 2), sc = starColour(teff);
    const defs = [{ name: host.name, color: toHex(sc), radiusKm: rStarKm, isStar: true }];
    for (const o of layout.orbits) {
      const w = worldOf(sys, o.p, cities);
      defs.push({ name: w.name, color: toHex(w.tint), radiusKm: w.radiusEarth * EARTH_KM, world: w, orbit: o, tex: w.tex, tint: w.tint, seed: (o.phase * 1000) % 97,
        clouds: w.clouds, lights: w.lights, bump: 0.02, ring: w.ring });
    }
    // invented moons, after all the planets; index of the planet each goes round
    for (let i = 1, np = defs.length; i < np; i++) {
      const { orbit: o, world: pw } = defs[i];
      for (const m of moonsOf(sys, o.p[0], { a: o.a, e: o.e, radiusEarth: pw.radiusEarth, massEarth: pw.massEarth })) {
        const w = worldOf(sys, [m.name, o.a, o.days, 0, m.radiusEarth, m.massEarth, o.p[6] ?? null], cities);
        w.life = { aliens: 0, wise: 0, cityDensity: 0 }; // life is counted by planets (findLife)
        w.moon = true;
        defs.push({ name: w.name, color: toHex(w.tint), radiusKm: w.radiusEarth * EARTH_KM, world: w, moon: m, parent: i, tex: w.tex, tint: w.tint, seed: (m.phase * 1000) % 97, clouds: w.clouds, lights: false, bump: 0.03 });
      }
    }
    // the last one stands for whichever dot of the belts somebody goes to (seatRock)
    defs.push({ name: `${host.name} rock`, color: '#998877', tint: [0.6, 0.5, 0.45], radiusKm: 10, rock: true, tex: 'grayrock', seed: 1, world: { name: '', kind: 'rock', tex: 'grayrock', tint: [0.6, 0.5, 0.45], tempK: 100, pressureBar: 0, massEarth: 0, radiusEarth: 0.0016, g: 0, colors: {}, life: { aliens: 0, wise: 0, cityDensity: 0 } } });
    const n = defs.length, [ex, ey, nn] = layout.basis.map(col);
    sim = {
      n, defs, t: 0, pos: new Float64Array(3 * n), vel: new Float64Array(3 * n), alive: new Uint8Array(n).fill(1),
      mass: Float64Array.from(defs, (d, i) => (i === 0 ? sys.mass ?? 1 : d.world.massEarth * MEARTH)),
      parent: Int32Array.from(defs, (d, i) => (i === 0 ? -1 : d.parent ?? 0)), isMoon: Uint8Array.from(defs, (d) => (d.moon ? 1 : 0)),
      radius: Float64Array.from(defs, (d) => d.radiusKm / AU_KM),
      pole: defs.map(() => [nn[0], -nn[2], nn[1]]), // physics axes: the orbits' normal
      index: new Map(defs.map((d, i) => [d.name, i])),
    };
    light.color.setRGB(...sc);
    bodies = defs.map((def, i) => {
      const group = new THREE.Group(), b = { def, i, group, radiusAU: sim.radius[i] };
      if (i === 0) {
        b.mesh = new THREE.Mesh(sphere, sunMaterial({ LOG_V, LOG_F, LOW, time: clock, color: sc }));
        b.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(...sc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        scene.add(b.glow);
        if (!LOW) { b.corona = createCorona({ LOG_V, LOG_F, time: clock, star: true }); scene.add(b.corona); }
      } else if (def.rock) b.mesh = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ roughness: 1 }));
      else {
        b.mesh = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: new THREE.Color(...def.tint), roughness: 1 }));
        bakeQueue.push(b);
        // the orbit, in the orbits' plane (ex, ey), around the star or the planet
        const pts = [], { a, e = 0, turn = 0 } = def.orbit ?? def.moon;
        b.size = a;
        for (let k = 0; k <= 256; k++) {
          const [x, y] = ellipsePoint(a, e, (k / 256) * 2 * Math.PI), c = Math.cos(turn), s = Math.sin(turn);
          const u = x * c - y * s, v = x * s + y * c;
          pts.push((ex[0] * u + ey[0] * v) * U, (ex[1] * u + ey[1] * v) * U, (ex[2] * u + ey[2] * v) * U);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
        b.orbit = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(...def.tint).lerp(new THREE.Color(0xffffff), 0.4), transparent: true, opacity: 0.4, depthWrite: false }));
        b.orbit.frustumCulled = false; scene.add(b.orbit);
      }
      // the axis every globe turns on: across the plane of the orbits, as sim.pole says
      b.tilt = new THREE.Group(); b.tilt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...nn));
      b.tilt.add(b.mesh); group.add(b.tilt); scene.add(group);
      const air = def.world && airOf(def.world, sc);
      if (air) { b.air = airUniforms(air); b.atmo = airShell(sphere, b.air, { LOW, LOG_V, LOG_F }); b.tilt.add(b.atmo); }
      if (def.ring) { b.ring = ringMesh(madeTable(def.ring, def.seed, def.tint), { LOG_V, LOG_F }); b.tilt.add(b.ring); }
      const el = document.createElement('div');
      el.className = def.moon ? 'label moon' : 'label'; el.style.display = 'none';
      el.innerHTML = `<i style="background:${def.color}"></i>${def.name}${def.world ? ` <span class="kind">${[def.world.kind === 'city' ? 'city world' : '', def.moon ? 'invented moon' : sys.invented ? 'invented' : ''].filter(Boolean).join(', ')}</span>` : ''}`;
      el.addEventListener('click', () => { if (sim.alive[i]) (pilot.state.on ? pilot.aimAt(i) : null); });
      labelRoot.appendChild(el); b.label = el;
      return b;
    });
    listeners = new AbortController();
    pilot = createPilot({ sim, bodies, camera, dom: renderer.domElement, landable: (i) => i > 0, signal: listeners.signal });
    dots = createDots(scene, defs.map((d) => new THREE.Color(d.color).lerp(new THREE.Color(0xffffff), 0.35)));
    beltList = beltsOf(sys); rows = rocksOf(sys, beltList); sim.alive[n - 1] = 0;
    turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...ex), new THREE.Vector3(...nn), new THREE.Vector3(...ey).negate()));
    belts = createBelts({ scene, U, LOW, rows, mass: sys.mass ?? 1, turn });
    place();
  }
  // where everything is at time t (days)
  function place() {
    const [ex, ey] = layout.basis.map(col), p = sim.pos;
    p[0] = p[1] = p[2] = 0; // the star stays put (its wobble is far smaller than anything shown)
    for (let i = 1; i < sim.n; i++) {
      const { rock, row } = bodies[i].def;
      if (rock) { if (row) rockPlace(row, tmp); else tmp.set(1e6, 0, 0); p[3 * i] = tmp.x; p[3 * i + 1] = -tmp.z; p[3 * i + 2] = tmp.y; continue; }
      const { orbit, moon, parent = 0 } = bodies[i].def, o = orbit ?? { e: 0, turn: 0, ...moon }, j = 3 * parent; // planets come before their moons
      const [x, y] = ellipsePoint(o.a, o.e, o.phase + (2 * Math.PI * t) / o.days), c = Math.cos(o.turn), s = Math.sin(o.turn);
      const u = x * c - y * s, v = x * s + y * c, sx = ex[0] * u + ey[0] * v, sy = ex[1] * u + ey[1] * v, sz = ex[2] * u + ey[2] * v;
      p[3 * i] = p[j] + sx; p[3 * i + 1] = p[j + 1] - sz; p[3 * i + 2] = p[j + 2] + sy; // stored like the physics: layer (x, y, z) = (x, z, -y)
    }
  }
  // where a small body of the belts is now: AU from the star, the layer's axes (as the shader draws its dot)
  const spot = [0, 0, 0], rockPlace = (row, out) => { rowPlace(row, t, spot, Math.sqrt(it.system.mass ?? 1)); return out.set(spot[0], spot[2], -spot[1]).applyQuaternion(turn); };
  // The dots of the belts are not among the bodies. The one somebody goes to takes the last body's place, there where its dot is.
  function seatRock(id) {
    const i = sim.n - 1, b = bodies[i], def = rockRound(it, beltList, rows, id); if (!def) return null; if (b.def.id === id && sim.alive[i]) return def.name;
    const st = pilot.state, near = st.on && (st.ref === i || st.nearest === i) ? pilot.position([0, 0, 0]) : null, how = near && { throttle: st.throttle, speed: st.speed };
    sim.index.delete(b.def.name); b.def = sim.defs[i] = def; sim.index.set(def.name, i);
    sim.radius[i] = b.radiusAU = def.radiusKm / AU_KM; sim.mass[i] = def.world.massEarth * MEARTH; sim.alive[i] = 1; b.size = def.el[0];
    b.mesh.scale.set(...def.shape); b.mesh.material.map?.dispose(); b.mesh.material.normalMap?.dispose(); b.mesh.material.dispose(); b.mesh.material = new THREE.MeshStandardMaterial({ color: new THREE.Color(...def.tint), roughness: 1 });
    b.label.innerHTML = `<i style="background:${def.color}"></i>${def.name} <span class="kind">invented</span>`;
    if (!bakeQueue.includes(b)) bakeQueue.unshift(b);
    place(); if (near) { const q = pilot.quat.clone(), keys = [...pilot.keys]; pilot.enter(near, q, how); for (const k of keys) pilot.keys.add(k); }
    return def.name;
  }
  // How body i is turned at time t: an invented day; moons, and planets close to their star, always show it the same side.
  function spinNow(b) {
    if (b.i === 0) return 0;
    const { orbit, parent = 0 } = b.def, day = orbit ? dayLength(b.def.seed, orbit.days) : b.def.rock ? (b.def.rotH ?? 10) / 24 : null, p = sim.pos, j = 3 * parent, i = 3 * b.i;
    if (day) return turnAt(t, day);
    toParent.set(p[j] - p[i], p[j + 2] - p[i + 2], p[i + 1] - p[j + 1]).applyQuaternion(untilt.copy(b.tilt.quaternion).invert());
    return facing(toParent.x, toParent.z);
  }
  const toParent = new THREE.Vector3(), untilt = new THREE.Quaternion();
  const layerPos = (i, out) => out.set(sim.pos[3 * i], sim.pos[3 * i + 2], -sim.pos[3 * i + 1]);

  function paintNext() {
    const b = bakeQueue.shift(), def = b.def;
    const tex = bake(def.tex in TEX ? def : { ...def, tex: 'grayrock' }, LOW ? 512 : def.moon ? 1024 : 2048), gas = def.world.kind === 'gas';
    const mat = new THREE.MeshStandardMaterial({ map: tex.map, roughness: 1 });
    if (tex.normalMap && !gas) mat.normalMap = tex.normalMap;
    if (def.tex === 'exo_lava') { mat.emissiveMap = tex.map; mat.emissive = new THREE.Color(1, 0.55, 0.3); }
    if (tex.lights) { mat.emissiveMap = tex.lights; mat.emissive = new THREE.Color(1, 0.9, 0.7); }
    const nightOnly = !!tex.lights; // city lights: only on the night side (lava glows everywhere)
    if (gas) {
      b.look = giantUniforms({ wild: def.tex === 'exo_icegiant' ? 0.3 : 0.9, relief: def.tex === 'exo_icegiant' ? 0.1 : 0.4 }); b.look.uTexel.value = 2 * Math.PI / tex.map.image.width; patchGiant(mat, b.look, LOW);
      if (b.ring) { b.look.tRing = b.ring.material.uniforms.tRing; b.look.uRing = b.ring.material.uniforms.uRing; }
      const hot = smooth(900, 2300, def.world.tempK); if (hot > 0) { mat.emissiveMap = tex.map; mat.emissive = new THREE.Color(1, 0.3, 0.09).multiplyScalar(1.6 * hot); }      // (clouds so hot that they glow at night)
    } else mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D( map, vMapUv ).a;');
      if (nightOnly) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= smoothstep(0.08, -0.12, dot(nonPerturbedNormal, normalize(pointLights[0].position + vViewPosition)));`);
    };
    if (!gas) mat.customProgramCacheKey = () => (nightOnly ? 'exo-night' : 'exo');
    if (tex.clouds) { b.look = earthUniforms(); b.look.tCloud.value = tex.clouds; patchEarth(mat, b.look, true); }
    if (b.air) patchAir(mat, b.air, LOW);
    b.mesh.material.dispose(); b.mesh.material = mat;
    if (tex.clouds) {
      const cm = new THREE.MeshStandardMaterial({ map: tex.clouds, transparent: true, depthWrite: false, roughness: 1 });
      b.cloudLook = cloudUniforms(b.look); patchClouds(cm, b.cloudLook, LOW); if (b.air) patchAir(cm, b.air, LOW);
      b.clouds = new THREE.Mesh(sphere, cm); b.clouds.scale.setScalar(CLOUD_SCALE); b.clouds.renderOrder = 1; b.clouds.rotation.y = b.mesh.rotation.y; b.tilt.add(b.clouds);
    }
  }

  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  let pilotEvent = null;
  const api = {
    scene, camera, U,
    get active() { return !!it; },
    get it() { return it; },
    get sim() { return sim; }, get bodies() { return bodies; },
    get pilot() { return pilot; },
    get pilotEvent() { const e = pilotEvent; pilotEvent = null; return e; },
    get belts() { return beltList; },
    glare: () => (bodies[0] && !starGone && glow > 0.3 ? { at: bodies[0].group.position, R: sim.radius[0] * U } : null),
    get glow() { return glow; }, // how far this layer's star has replaced the catalogue's point of light
    get t() { return t; },
    get painting() { return bakeQueue.length; },
    build, clear, seatRock,
    get withRock() { const i = sim ? sim.n - 1 : 0, st = pilot?.state; return !!(i && sim.alive[i] && st?.on && (st.aim === i || (st.nearest === i && st.alt < BESIDE))); },      // as in system.js: a comet may be far out
    // the dots of the belts, for a finger that points at one: as in system.js
    rocks() { const s = belts.source(), v = new THREE.Vector3(), dist = Math.hypot(...origin) / U; return { n: s.n, id: s.id, light: (k) => s.light(k, dist), at(k, out) { rockPlace(rows[s.id(k)], v); out[0] = v.x; out[1] = v.y; out[2] = v.z; } }; },
    rock: (id) => rockRound(it, beltList, rows, id), rockPlace: (id, out) => rockPlace(rows[id], out),
    settle() { for (const b of bodies) { b.show = 0; b.mesh.rotation.y = spinNow(b); } },   // every globe the way it is at this date, at once
    hold: false,     // close over a planet: everything stands still, or the ground would slide away below
    // body i for src/surface/descent.js
    planetKey: (i) => (sim.defs[i].rock ? sim.defs[i].name : `${it.name}/${i}`),
    planet: (i, more) => planetOf({ bake, b: bodies[i], key: api.planetKey(i), kind: sim.defs[i].world.kind, ...more }),
    name: (i) => sim.defs[i].name,
    world: (i) => sim.defs[i].world,
    bodyAU: (i, out) => layerPos(i, out),
    radiusAU: (i) => sim.radius[i],
    // fly from rel (AU, scene axes, from the star), looking along quat (scene axes)
    startPilot(rel, quat, carry) { pilot.enter([rel.x, rel.y, rel.z], quat, carry); },
    takeoffFrom(i, up, km) { pilot.takeoff(i, up, km); },
    placeShip(i, rel, quat, o) { pilot.place(i, rel, quat, o); },
    stopPilot() { pilot?.leave(); },
    // the ship relative to the star (AU, scene axes)
    shipFromStar: (out) => { const P = pilot.position([0, 0, 0]); return out.set(P[0], P[1], P[2]); },
    fireLaser() {
      const r = pilot.fire();
      return r.body;
    },
    // the system at a date (days since J2000) without some of its bodies; changes(): which are missing. As in system.js
    remake(days, { gone = [] } = {}) {
      t = days; starGone = false; light.intensity = LIGHT; for (let i = 1; i < sim.n; i++) { const d = sim.defs[i]; if (d.rock) continue; sim.alive[i] = gone.includes(d.name) ? 0 : 1; bodies[i].label.style.display = sim.alive[i] ? '' : 'none'; } place(); api.settle();
    },
    changes: () => (starGone ? null : { g: 1, mass: {}, gone: sim.defs.filter((d, i) => i && !d.rock && !sim.alive[i]).map((d) => d.name), mars: 0 }),
    blowUp(i) {
      flashes.push({ i, age: 0, size: Math.max(sim.radius[i] * 10, 2e-6), s: new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })) });
      scene.add(flashes[flashes.length - 1].s);
      if (i === 0) { starGone = true; light.intensity = 0; return []; }
      sim.alive[i] = 0; bodies[i].label.style.display = 'none';
      const moons = [];
      for (let m = 1; m < sim.n; m++) if (sim.parent[m] === i && sim.alive[m]) { sim.alive[m] = 0; moons.push(sim.defs[m].name); } // on rails, they cannot fly on
      return moons;
    },
    // following the page's camera: rel (AU from the star, scene axes); time: the system's clock (days), if another view keeps it
    follow(rel, quat, fov, dt, time = null) {
      if (!it) return;
      t = time ?? t + dt / 86400;
      place();
      origin[0] = rel.x * U; origin[1] = rel.y * U; origin[2] = rel.z * U;
      let gap = Infinity;
      for (let i = 0; i < sim.n; i++) gap = Math.min(gap, Math.abs(layerPos(i, tmp).distanceTo(rel) - sim.radius[i]));
      camera.position.set(0, 0, 0); camera.quaternion.copy(quat); camera.fov = fov;
      camera.near = Math.max(1e-10, Math.min(1e-3, gap * U * 0.3)); camera.far = 1e11;
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
    step(dt, fov = camera.fov) {
      if (!it) return;
      if (!api.hold) t += dt / 86400; // real time
      camera.fov = fov;
      place();
      pilotEvent = pilot.update(dt) ?? pilotEvent;
      const P = pilot.position([0, 0, 0]);
      for (let k = 0; k < 3; k++) origin[k] = P[k] * U;
      camera.position.set(0, 0, 0); camera.quaternion.copy(pilot.quat);
      camera.near = Math.max(1e-10, Math.min(1e-3, pilot.state.alt * U * 0.3)); camera.far = 1e10;
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
    // plain: only the bodies and belts (the free camera's view draws orbits, dots and names itself)
    layout(dt, { labels = true, plain = false, fade = 1, showBelts = true } = {}) {
      clock.value += dt;
      if (!it) return;
      const w = innerWidth, h = innerHeight, dist = Math.hypot(origin[0], origin[1], origin[2]) / U; // from the star, AU
      const pxPerRad = h / 2 / Math.tan((camera.fov * Math.PI) / 360);
      if (bakeQueue.length && (dist < 3000 || api.withRock)) paintNext();
      // the catalogue keeps positions in 32 bits: the further the star from the Sun, the earlier this layer's own must take over
      const near = Math.max(150, Math.hypot(...it.local) * 206265 * 1.2e-7 * 100);
      glow = (1 - smooth(Math.log(near), Math.log(4 * near), Math.log(dist))) * fade;
      layerPos(0, tmp); light.position.set(tmp.x * U - origin[0], tmp.y * U - origin[1], tmp.z * U - origin[2]);
      bodies.forEach((b) => {
        const i = b.i;
        layerPos(i, tmp);
        b.group.position.set(tmp.x * U - origin[0], tmp.y * U - origin[1], tmp.z * U - origin[2]);
        b.group.scale.setScalar(sim.radius[i] * U);
        const away = b.group.position.length() / U;
        // (a comet may be so far out that its star has faded to a point of light: whoever is with it sees it all the same)
        b.group.visible = !!sim.alive[i] && !(i === 0 && starGone) && (glow > 0.003 || (!!b.def.rock && away < BESIDE));
        // The free camera sees the globes turn for show (once in five minutes). On board they turn the way they are at this
        // date; what the show was ahead by is made up for in the first seconds.
        if (!api.hold) {
          b.show = pilot.state.on ? towards(b.show ?? 0, 0, 0.6 * dt) : (b.show ?? 0) + 0.02 * dt;
          b.mesh.rotation.y = spinNow(b) + b.show;
          if (b.clouds) b.clouds.rotation.y = b.mesh.rotation.y;
        }
        if (b.i && b.group.visible) {      // where the star stands, for the air, the clouds and the rings
          tmp2.copy(light.position).sub(b.group.position).normalize(); if (b.air) b.air.uSunDir.value.copy(tmp2);
          if (b.ring) b.ring.material.uniforms.uSunPos.value.copy(light.position);
          for (const u of [b.look, b.cloudLook]) if (u) u.uSunL.value.copy(tmp2).applyQuaternion(b.mesh.getWorldQuaternion(untilt).invert());
          const lit = starGone ? 0 : 1; if (b.air) b.air.uStrength.value = lit; if (b.ring) b.ring.material.uniforms.uLight.value = lit;
        }
        if (b.orbit) {
          const f = plain && !b.def.moon ? 0 : fade * smooth(0.01, 0.06, b.size / away);
          if (b.def.moon) { layerPos(b.def.parent, tmp2); b.orbit.position.set(tmp2.x * U - origin[0], tmp2.y * U - origin[1], tmp2.z * U - origin[2]); } else b.orbit.position.copy(light.position);
          b.orbit.visible = !!sim.alive[i] && f > 0.003; b.orbit.material.opacity = (b.def.moon ? 0.28 : 0.4) * f;
          dots.set(i, b.group.position, { orbit: b.size, radius: sim.radius[i], dist: away, pxPerRad, on: !!sim.alive[i] && !(plain && !b.def.moon) });
        } else dots.set(i, b.group.position, { orbit: 0, radius: 1, dist: 1, pxPerRad, on: false });
        if (b.glow) {
          b.glow.visible = !starGone && glow > 0.003; b.glow.material.opacity = glow; b.glow.position.copy(b.group.position);
          b.glow.scale.setScalar(Math.max(sim.radius[0] * U * 8, b.group.position.length() * 0.05));
          if (b.corona) b.corona.visible = false;
          if (b.glow.visible) lightSun({ mesh: b.mesh, glow: b.glow, corona: b.corona, camera, at: b.group.position, R: sim.radius[0] * U, axis: axis.set(0, 1, 0), k: glow });
        }
        // names: a planet once it stands clear of its star, a moon once it stands clear of its planet
        let show = labels && b.group.visible && i > 0 && (b.size / away) * pxPerRad > 14 && !(plain && !b.def.moon); // (the star's own name comes from the sky)
        if (show) {
          tmp2.copy(b.group.position).project(camera);
          show = tmp2.z < 1 && Math.abs(tmp2.x) < 1.05 && Math.abs(tmp2.y) < 1.05;
          if (show) b.label.style.transform = `translate(${((tmp2.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-tmp2.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
        }
        b.label.style.display = show ? '' : 'none';
      });
      dots.commit(renderer.getPixelRatio());
      belts.update({ t, sun: light.position, dist, fade, pixelRatio: renderer.getPixelRatio(), show: showBelts });
      for (let k = flashes.length - 1; k >= 0; k--) {
        const f = flashes[k]; f.age += dt;
        layerPos(f.i, tmp); f.s.position.set(tmp.x * U - origin[0], tmp.y * U - origin[1], tmp.z * U - origin[2]);
        f.s.scale.setScalar(f.size * U * (0.3 + f.age * 2)); f.s.material.opacity = Math.max(0, 1 - f.age / 3);
        if (f.age > 3) { scene.remove(f.s); f.s.material.dispose(); flashes.splice(k, 1); }
      }
    },
    // the bodies big enough on screen to hide the names behind them: [x, y, radius px, index, distance] (as system.js)
    discs(out) {
      if (!it) return out;
      const pxPerRad = innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360);
      for (const b of bodies) {
        if (!b.group.visible) continue;
        const dist = b.group.position.length(), R = sim.radius[b.i] * U, r = dist > R ? (R / Math.sqrt(dist * dist - R * R)) * pxPerRad : Infinity;
        if (r < 4) continue;
        tmp2.copy(b.group.position).project(camera);
        if (tmp2.z < 1) out.push([(tmp2.x * 0.5 + 0.5) * innerWidth, (-tmp2.y * 0.5 + 0.5) * innerHeight, r, b.i, dist]);
      }
      return out;
    },
    hideLabels() { bodies.forEach((b) => { b.label.style.display = 'none'; }); },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
    starColor: () => (it ? starColour(it.teff ?? it.system.teff ?? 5500) : [1, 1, 1]),
    massKg: (i) => sim.mass[i] * MSUN_KG,
  };
  return api;
}
