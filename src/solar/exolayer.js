// A planetary system of another star, up close: the star and its planets at their true sizes, on their measured
// orbits (Kepler ellipses; the planets do not pull on each other here), for the ship to fly among and land on.
// It is drawn like the Solar system: a second pass with its own camera, in layer units (U per AU), centred on the ship.
// Layer axes are the page's scene axes, so following the page's camera needs no turning.
//
// For the pilot and the landing (pilot.js, landing.js) it offers a stand-in for the Solar system's physics with the
// same fields (pos, alive, mass, parent, radius, pole, defs …). Positions are stored the way the physics stores
// them (layer (x, y, z) = physics (x, z, -y)), so the same code works for both.
import * as THREE from 'three';
import { createPilot } from './pilot.js';
import { createBaker, TEX } from '../textures.js';
import { AU_KM, MSUN_KG } from '../bodies.js';
import { EQ2SCENE } from '../galaxy/skymath.js';
import { ellipsePoint } from '../galaxy/planetmath.js';
import { systemLayout } from '../galaxy/exoplanets.js';
import { worldOf, starColour } from '../galaxy/exoworlds.js';
import { readSiteOf } from './landing.js';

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
function starMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(...color) } },
    vertexShader: `${LOG_V} varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `${LOG_F} uniform vec3 uCol; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898,78.233,45.164)))*43758.5453); }
      void main(){
        #include <logdepthbuf_fragment>
        float mu=max(dot(normalize(vN),normalize(vV)),0.0);
        float g=0.85+0.15*h(vP*40.0);                          // granulation, coarse
        gl_FragColor=vec4(uCol*(0.55+0.6*pow(mu,0.45))*g*1.3, 1.0);   // limb darkening
      }`,
  });
}

export function createExoLayer({ renderer, labelRoot, LOW, cities }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1e-3, 1e10);
  const light = new THREE.PointLight(0xffffff, 3.3, 0, 0);
  scene.add(light, new THREE.AmbientLight(0xffffff, 0.03));
  const sphere = LOW ? new THREE.SphereGeometry(1, 64, 32) : new THREE.SphereGeometry(1, 128, 64);
  const bake = createBaker(renderer), glowTex = glowTexture();
  const origin = [0, 0, 0];
  let it = null, layout = null, t = 0, bodies = [], bakeQueue = [], sim = null, pilot = null, starGone = false;
  const flashes = [];

  // --- the system ---------------------------------------------------------------------------------
  function clear() {
    for (const b of bodies) {
      scene.remove(b.group); if (b.orbit) { scene.remove(b.orbit); b.orbit.geometry.dispose(); }
      b.mesh.material.map?.dispose(); b.mesh.material.normalMap?.dispose(); b.mesh.material.emissiveMap?.dispose(); b.mesh.material.dispose();
      if (b.clouds) { b.clouds.material.map?.dispose(); b.clouds.material.dispose(); }
      if (b.glow) { scene.remove(b.glow); b.glow.material.dispose(); }
      b.label.remove();
    }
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
    const n = defs.length, [ex, ey, nn] = layout.basis.map(col);
    sim = {
      n, defs, t: 0, pos: new Float64Array(3 * n), vel: new Float64Array(3 * n), alive: new Uint8Array(n).fill(1),
      mass: Float64Array.from(defs, (d, i) => (i === 0 ? sys.mass ?? 1 : d.world.massEarth * MEARTH)),
      parent: Int32Array.from(defs, (d, i) => (i === 0 ? -1 : 0)), isMoon: new Uint8Array(n),
      radius: Float64Array.from(defs, (d) => d.radiusKm / AU_KM),
      pole: defs.map(() => [nn[0], -nn[2], nn[1]]), // physics axes: the orbits' normal
      index: new Map(defs.map((d, i) => [d.name, i])),
    };
    light.color.setRGB(...sc);
    bodies = defs.map((def, i) => {
      const group = new THREE.Group(), b = { def, i, group, radiusAU: sim.radius[i] };
      if (i === 0) {
        b.mesh = new THREE.Mesh(sphere, starMat(sc));
        b.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(...sc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        scene.add(b.glow);
      } else {
        b.mesh = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: new THREE.Color(...def.tint), roughness: 1 }));
        bakeQueue.push(b);
        // the orbit, in the orbit's plane (ex, ey), around the star
        const pts = [];
        for (let k = 0; k <= 256; k++) {
          const [x, y] = ellipsePoint(def.orbit.a, def.orbit.e, (k / 256) * 2 * Math.PI), c = Math.cos(def.orbit.turn), s = Math.sin(def.orbit.turn);
          const u = x * c - y * s, v = x * s + y * c;
          pts.push((ex[0] * u + ey[0] * v) * U, (ex[1] * u + ey[1] * v) * U, (ex[2] * u + ey[2] * v) * U);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
        b.orbit = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(...def.tint).lerp(new THREE.Color(0xffffff), 0.4), transparent: true, opacity: 0.4, depthWrite: false }));
        b.orbit.frustumCulled = false; scene.add(b.orbit);
        if (def.ring) {
          const rg = new THREE.RingGeometry(def.ring.inner, def.ring.outer, 128, 1); rg.rotateX(-Math.PI / 2);
          b.ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: new THREE.Color(...def.tint).lerp(new THREE.Color(0xffffff), 0.5), transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
          b.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...nn)); group.add(b.ring);
        }
      }
      group.add(b.mesh); scene.add(group);
      const el = document.createElement('div');
      el.className = 'label'; el.style.display = 'none';
      el.innerHTML = `<i style="background:${def.color}"></i>${def.name}${def.world ? ` <span class="kind">${def.world.kind === 'city' ? 'city world' : ''}</span>` : ''}`;
      el.addEventListener('click', () => { if (sim.alive[i]) pilot.aimAt(i); });
      labelRoot.appendChild(el); b.label = el;
      return b;
    });
    pilot = createPilot({ sim, bodies, camera, dom: renderer.domElement, landable: (i) => i > 0 });
    place();
  }
  // where everything is at time t (days)
  function place() {
    const [ex, ey] = layout.basis.map(col), p = sim.pos;
    p[0] = p[1] = p[2] = 0; // the star stays put (its wobble is far smaller than anything shown)
    for (let i = 1; i < sim.n; i++) {
      const o = bodies[i].def.orbit, [x, y] = ellipsePoint(o.a, o.e, o.phase + (2 * Math.PI * t) / o.days), c = Math.cos(o.turn), s = Math.sin(o.turn);
      const u = x * c - y * s, v = x * s + y * c, sx = ex[0] * u + ey[0] * v, sy = ex[1] * u + ey[1] * v, sz = ex[2] * u + ey[2] * v;
      p[3 * i] = sx; p[3 * i + 1] = -sz; p[3 * i + 2] = sy; // stored like the physics: layer (x, y, z) = (x, z, -y)
    }
  }
  const layerPos = (i, out) => out.set(sim.pos[3 * i], sim.pos[3 * i + 2], -sim.pos[3 * i + 1]);

  function paintNext() {
    const b = bakeQueue.shift(), def = b.def;
    const tex = bake(def.tex in TEX ? def : { ...def, tex: 'grayrock' }, LOW ? 512 : def.tex === 'exo_city' ? 2048 : 1024);
    const mat = new THREE.MeshStandardMaterial({ map: tex.map, roughness: 1 });
    if (tex.normalMap) mat.normalMap = tex.normalMap;
    if (def.tex === 'exo_lava') { mat.emissiveMap = tex.map; mat.emissive = new THREE.Color(1, 0.55, 0.3); }
    if (tex.lights) { mat.emissiveMap = tex.lights; mat.emissive = new THREE.Color(1, 0.9, 0.7); }
    const nightOnly = !!tex.lights; // city lights: only on the night side (lava glows everywhere)
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D( map, vMapUv ).a;');
      if (nightOnly) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= smoothstep(0.08, -0.12, dot(nonPerturbedNormal, normalize(pointLights[0].position + vViewPosition)));`);
    };
    mat.customProgramCacheKey = () => (nightOnly ? 'exo-night' : 'exo');
    b.mesh.material.dispose(); b.mesh.material = mat;
    if (tex.clouds) {
      b.clouds = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ map: tex.clouds, transparent: true, depthWrite: false, roughness: 1 }));
      b.clouds.scale.setScalar(1.012); b.group.add(b.clouds);
    }
  }

  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  let pilotEvent = null;
  const api = {
    scene, camera, U,
    get active() { return !!it; },
    get it() { return it; },
    get sim() { return sim; },
    get pilot() { return pilot; },
    get pilotEvent() { const e = pilotEvent; pilotEvent = null; return e; },
    get painting() { return bakeQueue.length; },
    build, clear,
    name: (i) => sim.defs[i].name,
    world: (i) => sim.defs[i].world,
    bodyAU: (i, out) => layerPos(i, out),
    radiusAU: (i) => sim.radius[i],
    // fly from rel (AU, scene axes, from the star), looking along quat (scene axes)
    startPilot(rel, quat) { pilot.enter([rel.x, rel.y, rel.z], quat); },
    takeoffFrom(i, up, km) { pilot.takeoff(i, up, km); },
    // what the map shows round a landing site on body i (see site.js)
    readSite: (i, up) => readSiteOf(bake, sim, bodies[i], i, up),
    stopPilot() { pilot?.leave(); },
    // the ship relative to the star (AU, scene axes)
    shipFromStar: (out) => { const P = pilot.position([0, 0, 0]); return out.set(P[0], P[1], P[2]); },
    fireLaser() {
      const r = pilot.fire();
      return r.body;
    },
    blowUp(i) {
      flashes.push({ i, age: 0, size: Math.max(sim.radius[i] * 10, 2e-6), s: new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })) });
      scene.add(flashes[flashes.length - 1].s);
      if (i === 0) { starGone = true; light.intensity = 0; return []; }
      sim.alive[i] = 0; bodies[i].label.style.display = 'none';
      return [];
    },
    step(dt) {
      if (!it) return;
      t += dt / 86400; // real time
      place();
      pilotEvent = pilot.update(dt) ?? pilotEvent;
      const P = pilot.position([0, 0, 0]);
      for (let k = 0; k < 3; k++) origin[k] = P[k] * U;
      camera.position.set(0, 0, 0); camera.quaternion.copy(pilot.quat);
      camera.near = Math.max(1e-10, Math.min(1e-3, pilot.state.alt * U * 0.3)); camera.far = 1e10;
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
    layout(dt, { labels = true } = {}) {
      if (!it) return;
      if (bakeQueue.length) paintNext();
      const w = innerWidth, h = innerHeight;
      layerPos(0, tmp); light.position.set(tmp.x * U - origin[0], tmp.y * U - origin[1], tmp.z * U - origin[2]);
      bodies.forEach((b) => {
        const i = b.i;
        layerPos(i, tmp);
        b.group.position.set(tmp.x * U - origin[0], tmp.y * U - origin[1], tmp.z * U - origin[2]);
        b.group.scale.setScalar(sim.radius[i] * U);
        b.group.visible = !!sim.alive[i] && !(i === 0 && starGone);
        // the spin is for show (a turn in five minutes); it dies away on approach, so that one lands where one was heading
        b.mesh.rotation.y += dt * 0.02 * (i === pilot.state.nearest ? Math.max(0, Math.min(1, pilot.state.alt / sim.radius[i] / 2.5 - 0.2)) : 1);
        if (b.orbit) { b.orbit.position.copy(light.position); b.orbit.visible = !!sim.alive[i]; }
        if (b.glow) {
          b.glow.visible = !starGone; b.glow.position.copy(b.group.position);
          b.glow.scale.setScalar(Math.max(sim.radius[0] * U * 8, b.group.position.length() * 0.05));
        }
        let show = labels && b.group.visible;
        if (show) {
          tmp2.copy(b.group.position).project(camera);
          show = tmp2.z < 1 && Math.abs(tmp2.x) < 1.05 && Math.abs(tmp2.y) < 1.05;
          if (show) b.label.style.transform = `translate(${((tmp2.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-tmp2.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
        }
        b.label.style.display = show ? '' : 'none';
      });
      for (let k = flashes.length - 1; k >= 0; k--) {
        const f = flashes[k]; f.age += dt;
        layerPos(f.i, tmp); f.s.position.set(tmp.x * U - origin[0], tmp.y * U - origin[1], tmp.z * U - origin[2]);
        f.s.scale.setScalar(f.size * U * (0.3 + f.age * 2)); f.s.material.opacity = Math.max(0, 1 - f.age / 3);
        if (f.age > 3) { scene.remove(f.s); f.s.material.dispose(); flashes.splice(k, 1); }
      }
    },
    hideLabels() { bodies.forEach((b) => { b.label.style.display = 'none'; }); },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
    starColor: () => (it ? starColour(it.teff ?? it.system.teff ?? 5500) : [1, 1, 1]),
    massKg: (i) => sim.mass[i] * MSUN_KG,
  };
  return api;
}
