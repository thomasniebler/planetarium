// The Milky Way in detail, inside the one big page: ~100k test particles orbiting in an analytic potential with a
// rotating bar and spiral arms, young stars born in the arms, glowing gas and dust (the former "Milky Way" page).
// It stands in for the Local Group simulation's own Milky Way particles as long as the Milky Way is itself: once
// Andromeda has come close (some billions of years ahead) the Local Group model takes over again.
//
// Same axes as the page: physics Galactocentric (x, y, z = north) -> scene (x, z, -y), drawn in a group placed at
// the Milky Way's centre in the Local Group.
import * as THREE from 'three';
import { MWPotential, R_SUN, Z_SUN, V_SUN } from './mwpotential.js';
import { buildPopulations } from './mwmodel.js';
import { KMS } from './units.js';
import { Pool, sliceArrays } from './pool.js';
import { particleMaterial } from './points.js';
import { rotationCurve } from './rotcurve.js';

const WARM = 250; // Myr of warm-up before "today"
const STYLE = /* glsl */ `
  void style(float type, float seed, float val, out vec3 col, out float inten, out float size, out float cap){
    cap = 3.0; size = 0.05;
    if (type < 0.5) {            // thin disk: mixed old population, slightly bluer than the rest
      col = mix(vec3(1.0, 0.84, 0.64), vec3(1.0, 0.95, 0.88), seed); inten = 0.45;
    } else if (type < 1.5) {     // thick disk
      col = vec3(1.0, 0.78, 0.55); inten = 0.45;
    } else if (type < 2.5) {     // bulge / bar
      col = mix(vec3(1.0, 0.74, 0.42), vec3(1.0, 0.88, 0.7), seed); inten = 0.5;
    } else if (type < 3.5) {     // stellar halo
      col = vec3(1.0, 0.8, 0.62); inten = 0.3;
    } else if (type < 4.5) {     // young stars: blue-white when born, fading and reddening with age
      float a = clamp(val, 0.0, 1.0);
      col = mix(vec3(0.5, 0.68, 1.0), vec3(1.0, 0.93, 0.8), smoothstep(0.15, 1.0, a));
      inten = 3.0 * smoothstep(0.0, 0.03, a) * pow(1.0 - a, 1.2) * (0.6 + 0.8 * seed);
      size = 0.075; cap = 3.5;
    } else if (type < 5.5) {     // HII regions: pink glowing gas around the youngest clusters
      float a = clamp(val, 0.0, 1.0);
      col = vec3(1.0, 0.32, 0.5); inten = 0.7 * sin(3.14159 * a) * (0.5 + seed);
      size = 0.05 + 0.08 * seed; cap = 40.0;
    } else {                     // dust (absorption per colour channel, reddens what is behind it)
      float a = clamp(val, 0.0, 1.0);
      col = vec3(0.55, 0.68, 0.8); inten = 0.5 * sin(3.14159 * a);
      size = 0.12 + 0.15 * seed; cap = 70.0;
    }
  }`;

export function createMilkyWayDetail({ scene, gui, rel, quality, workers, curveEl, onStatus }) {
  const params = {
    haloMult: 1, barStrength: 1, barOmega: 40, spiralStrength: 1, spiralOmega: 20,
    old: true, young: true, gas: true, dust: true, sunOrbit: true, curve: false,
  };
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const starMat = particleMaterial(STYLE, { types: 7, rel });
  const dustMat = particleMaterial(STYLE, { types: 7, dust: true, rel });
  const P = new MWPotential();
  let pool = null, S = null, points = [], posArr, valArr, ready = false, starting = null, generation = 0;

  const pp = () => ({ haloMult: params.haloMult, barStrength: params.barStrength, barOmega: params.barOmega, spiralStrength: params.spiralStrength, spiralOmega: params.spiralOmega });
  function geometryFor(a, b) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(posArr.subarray(3 * a, 3 * b), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aVal', new THREE.BufferAttribute(valArr.subarray(a, b), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aType', new THREE.BufferAttribute(Float32Array.from(S.type.subarray(a, b)), 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(S.seed.subarray(a, b), 1));
    return g;
  }
  // (re)start at today: the stars are settled into their orbits for 250 million years first
  async function start() {
    const gen = ++generation;
    ready = false;
    onStatus?.('Settling the Milky Way’s stars into their orbits…');
    await new Promise((r) => setTimeout(r, 30));
    P.update(pp()); P.setTime(-WARM);
    S = buildPopulations(P, quality, 7, -WARM);
    posArr = new Float32Array(3 * S.n); valArr = new Float32Array(S.n);
    for (let i = 0; i < S.n; i++) { posArr[3 * i] = S.pos[3 * i]; posArr[3 * i + 1] = S.pos[3 * i + 2]; posArr[3 * i + 2] = -S.pos[3 * i + 1]; }
    points.forEach((p) => { group.remove(p); p.geometry.dispose(); });
    points = [new THREE.Points(geometryFor(0, S.dustStart), starMat), new THREE.Points(geometryFor(S.dustStart, S.n), dustMat)];
    points.forEach((p, k) => { p.frustumCulled = false; p.renderOrder = k; group.add(p); });
    pool?.terminate();
    pool = new Pool(() => new Worker(new URL('./mw.worker.js', import.meta.url), { type: 'module' }), workers, S.n);
    await pool.init((k, a, b) => [{ cmd: 'init', slice: sliceArrays({ pos: S.pos, vel: S.vel, type: S.type, born: S.born, life: S.life }, a, b, { pos: 3, vel: 3 }), seed: 1000 + k, t0: -WARM, params: pp() }]);
    if (gen !== generation) return;
    pool.step(0, onSlice, onAll); // fetch the settled state
    resetSun();
    ready = true;
    onStatus?.('');
  }
  function onSlice(a, pos, val) {
    for (let i = 0, m = pos.length / 3; i < m; i++) { const o = 3 * (a + i); posArr[o] = pos[3 * i]; posArr[o + 1] = pos[3 * i + 2]; posArr[o + 2] = -pos[3 * i + 1]; }
    valArr.set(val, a);
  }
  function onAll(data) {
    points.forEach((p) => { p.geometry.attributes.position.needsUpdate = true; p.geometry.attributes.aVal.needsUpdate = true; });
    advanceSun(data.t);
  }

  // --- the Sun: one more test particle, integrated here so its path can be drawn -----------------------------
  const sun = { pos: new Float64Array(3), vel: new Float64Array(3), acc: new Float64Array(3), t: 0, angle: 0, lastPhi: Math.PI };
  const TRAIL = 400, trailBuf = new Float32Array(TRAIL * 3);
  let trailCount = 0, trailHead = 0, trailLastT = -1e9;
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((TRAIL + 1) * 3), 3));
  const trailCol = new Float32Array((TRAIL + 1) * 3);
  for (let k = 0; k <= TRAIL; k++) { const f = Math.pow(1 - k / TRAIL, 1.3) * 0.9; trailCol.set([1.0 * f, 0.85 * f, 0.35 * f], 3 * k); }
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
  trail.frustumCulled = false; trail.renderOrder = 3; group.add(trail);
  function resetSun() {
    sun.pos.set([-R_SUN, 0, Z_SUN]); sun.vel.set(V_SUN.map((v) => v * KMS));
    sun.t = 0; sun.angle = 0; sun.lastPhi = Math.PI;
    P.setTime(0); P.acc(sun.pos[0], sun.pos[1], sun.pos[2], sun.acc);
    trailCount = 0; trailHead = 0; trailLastT = -1e9;
  }
  function advanceSun(t) {
    const total = t - sun.t;
    if (total <= 0) return;
    const steps = Math.ceil(total / 0.5 - 1e-9), dt = total / steps, { pos, vel, acc } = sun;
    for (let s = 0; s < steps; s++) {
      for (let k = 0; k < 3; k++) { vel[k] += (acc[k] * dt) / 2; pos[k] += vel[k] * dt; }
      sun.t += dt; P.setTime(sun.t); P.acc(pos[0], pos[1], pos[2], acc);
      for (let k = 0; k < 3; k++) vel[k] += (acc[k] * dt) / 2;
      const phi = Math.atan2(pos[1], pos[0]);
      let d = phi - sun.lastPhi; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      sun.angle -= d; sun.lastPhi = phi; // the Galaxy turns towards -phi
      if (sun.t - trailLastT >= 1.5) {
        trailBuf.set([pos[0], pos[2], -pos[1]], trailHead * 3);
        trailHead = (trailHead + 1) % TRAIL; trailCount = Math.min(trailCount + 1, TRAIL); trailLastT = sun.t;
      }
    }
    sun.t = t;
  }
  function updateTrail(show) {
    trail.visible = show && trailCount > 0;
    if (!trail.visible) return;
    const arr = trailGeo.attributes.position.array;
    arr.set([sun.pos[0], sun.pos[2], -sun.pos[1]], 0);
    for (let k = 0; k < trailCount; k++) {
      const q = ((trailHead - 1 - k + TRAIL) % TRAIL) * 3;
      arr[3 * k + 3] = trailBuf[q]; arr[3 * k + 4] = trailBuf[q + 1]; arr[3 * k + 5] = trailBuf[q + 2];
    }
    trailGeo.setDrawRange(0, trailCount + 1);
    trailGeo.attributes.position.needsUpdate = true;
  }

  // --- controls ---------------------------------------------------------------------------------------------
  const curve = rotationCurve(curveEl, P, () => Math.hypot(sun.pos[0], sun.pos[1]));
  curveEl.hidden = true;
  const push = () => {
    P.update(pp()); P.setTime(sun.t); P.acc(sun.pos[0], sun.pos[1], sun.pos[2], sun.acc);
    pool?.broadcast({ cmd: 'params', params: pp() });
    curve.draw();
  };
  const f = gui.addFolder('Milky Way').close();
  f.add(params, 'haloMult', 0, 3, 0.01).name('Dark matter ×').onChange(push);
  f.add(params, 'barStrength', 0, 3, 0.01).name('Bar strength ×').onChange(push);
  f.add(params, 'barOmega', 10, 80, 1).name('Bar speed (km/s/kpc)').onChange(push);
  f.add(params, 'spiralStrength', 0, 4, 0.01).name('Spiral strength ×').onChange(push);
  f.add(params, 'spiralOmega', 5, 60, 1).name('Spiral speed (km/s/kpc)').onChange(push);
  const showUpdate = () => {
    const o = params.old ? 1 : 0;
    starMat.uniforms.uShow.value = [o, o, o, o, params.young ? 1 : 0, params.gas ? 1 : 0, 0];
    dustMat.uniforms.uShow.value = [0, 0, 0, 0, 0, 0, params.dust ? 1 : 0];
  };
  f.add(params, 'old').name('Old stars').onChange(showUpdate);
  f.add(params, 'young').name('Young stars').onChange(showUpdate);
  f.add(params, 'gas').name('Glowing gas (HII)').onChange(showUpdate);
  f.add(params, 'dust').name('Dust').onChange(showUpdate);
  f.add(params, 'sunOrbit').name("The Sun's path");
  const curveSwitch = f.add(params, 'curve').name('Rotation curve').onChange((v) => { curveEl.hidden = !v; if (v) curve.draw(); });
  showUpdate();

  return {
    params, P, sun,
    get ready() { return ready; },
    get busy() { return !pool || pool.busy; },
    get t() { return sun.t; },
    get n() { return S?.n ?? 0; },
    get dots() { return group.visible ? { pos: posArr, n: S.dustStart } : null; },      // where its points are now (kpc from its centre, scene axes)
    // start the first time it is needed; restart (back to today) when the page goes back to today
    ensure() { if (!starting) starting = start(); return starting; },
    restart() { if (starting) starting = start(); return starting; },
    step(myr) { if (ready && !pool.busy && myr > 0) pool.step(myr, onSlice, onAll); },
    // the chart: true or false shows or hides it, 'compare' shows it with the measurements
    rotationCurve(how) {
      if (how !== undefined) { curve.compare(how === 'compare'); curveSwitch.setValue(!!how); }
      return { shown: params.curve, fit: curve.fit };
    },
    // how much it is shown (0..1), and where the Milky Way is in the page
    update({ center, weight, brightness, pxScale, minPx, cameraDistKpc }) {
      group.visible = ready && weight > 0.002;
      if (!group.visible) return;
      group.position.copy(center);
      for (const m of [starMat, dustMat]) { m.uniforms.uScale.value = pxScale; m.uniforms.uMinPx.value = minPx; }
      starMat.uniforms.uBright.value = brightness * weight;
      dustMat.uniforms.uBright.value = weight;
      updateTrail(params.sunOrbit && cameraDistKpc > 0.5);
      trail.material.opacity = weight;
      if (params.curve) curve.tick();
    },
    facts() {
      if (!ready) return [];
      const R = Math.hypot(sun.pos[0], sun.pos[1]), v = Math.hypot(...sun.vel) / KMS;
      const vc = P.vcirc(R) / KMS, vh = P.vcirc(R, 4) / KMS;
      return [
        ['Sun – Galactic centre', `${Math.round(R * 3261.6).toLocaleString('en')} light-years`],
        ["Sun's orbital speed", `${v.toFixed(0)} km/s`],
        ['Turns round the centre', (sun.angle / (2 * Math.PI)).toFixed(2)],
        ['Dark matter share of gravity there', `${Math.round((100 * vh * vh) / Math.max(vc * vc, 1e-9))} %`],
      ];
    },
  };
}
