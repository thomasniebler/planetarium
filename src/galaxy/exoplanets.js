// Planets of other stars (NASA Exoplanet Archive, built by tools/sky/build-exo.mjs), and the Sun's own.
//  - every host star is marked; those missing from the star catalogue are added as stars of their real brightness
//  - close to a selected host its system is drawn to scale: orbits, planets, and the habitable zone
// Measured: orbit sizes, periods, eccentricities, planet sizes or masses. Not measured for most systems, and drawn
// by assumption: how the orbits are tilted and turned (transiting planets are known to be edge-on as seen from the
// Sun), and where on its orbit each planet is today. For the Sun everything is real.
import { daysAt } from '../solar/spin.js';
import * as THREE from 'three';
import { REL_GLSL } from './relativity.js';
import { starMaterial, markerMaterial, markerPoints } from './realsky.js';
import { eqDir, EQ2SCENE, solarSystemOrbits } from './skymath.js';
import { planetClass, habitableZone, orbitXYZ, ellipsePoint } from './planetmath.js';

const AU_PC = 1 / 206264.806, PC = 1e-3;
const ASSETS = `${import.meta.env?.BASE_URL ?? '/'}sky/`;
const additive = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; };

// How a system lies in space and where its planets are at its time 0: the same every time for the same star.
// basis: the orbits' plane (ex, ey) and its normal n, equatorial; orbits: per planet with a known orbit size.
export function systemLayout(it) {
  const sys = it.system, rnd = hash(sys.name), los = unit(it.isSun ? [1, 0, 0] : it.local);
  let n, ex;
  if (sys.real) { n = [0, 0, 1]; ex = [1, 0, 0]; } // real orbits come as equatorial coordinates already
  else if (sys.transit) { n = unit(cross(los, Math.abs(los[2]) < 0.95 ? [0, 0, 1] : [1, 0, 0])); ex = los; }
  else { n = unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]); ex = unit(cross(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); }
  const ey = cross(n, ex), orbits = [];
  sys.planets.forEach((p, k) => {
    const a = p[1]; if (!a) return;
    orbits.push({ p, k, a, e: Math.min(p[3] ?? 0, 0.95), turn: sys.real ? 0 : rnd() * 2 * Math.PI, phase: rnd() * 2 * Math.PI, cls: planetClass(p[4], p[5]),
      days: p[2] ?? 365.25 * Math.pow(a, 1.5) / Math.sqrt(Math.max(sys.mass ?? 1, 0.05)) });
  });
  return { basis: [ex, ey, n], orbits };
}

export async function createExoplanets({ scene, sky, rel, sunPlanets = true }) {
  const data = await fetch(`${ASSETS}exo.json`).then((r) => { if (!r.ok) throw new Error(`exo.json: ${r.status}`); return r.json(); });
  const TRANSIT = data.methods.indexOf('Transit');

  // --- items: link each system to its star, or make a new star for it ---------------------------------------
  const fresh = [], hosts = [];
  let planets = 0;
  for (const sys of data.systems) {
    planets += sys.planets.length;
    sys.transit = sys.planets.some((p) => p[8] === TRANSIT);
    if (!sys.planets.some((p) => p[1])) { // no orbit measured for any of them: from the period and the star's mass, or else where such planets are mostly found
      sys.planets.forEach((p, k) => { p[1] = p[2] ? Math.cbrt((p[2] / 365.25) ** 2 * Math.max(sys.mass ?? 1, 0.05)) : 3 * 1.8 ** k; });
      sys.assumedOrbits = true;
    }
    const outer = Math.max(...sys.planets.map((p) => p[1] ?? 0)), hz = habitableZone(sys.lum);
    sys.hz = hz;
    let it = sys.star !== undefined ? sky.starItem(sys.star) : null;
    if (!it) {
      const local = eqDir(sys.ra, sys.dec).map((x) => x * sys.dist);
      it = { kind: 'exo', name: sys.name, local, distPc: sys.dist, absMag: sys.v === null ? NaN : sys.v - 5 * Math.log10(sys.dist / 10), prio: 250, index: undefined,
        col: [0.5, 1.0, 0.62], teff: sys.teff ?? 5000, inCatalogue: sys.star !== undefined };
      fresh.push(it);
    }
    it.system = sys;
    if (sys.assumedOrbits) it.note = 'The planets are real, but nobody has measured the size of their orbits: it is assumed here.';
    it.flightPc = Math.max(2.8 * Math.max(outer, hz ? hz[1] * 0.8 : 0), 0.05) * AU_PC;
    if (sys.transit) { // edge-on from the Sun: come in from 30° above the orbits instead, or all there is to see is a line
      const los = unit(it.local), n = unit(cross(los, Math.abs(los[2]) < 0.95 ? [0, 0, 1] : [1, 0, 0]));
      it.flightDir = unit(los.map((x, k) => -x * Math.cos(0.5) + n[k] * Math.sin(0.5)));
    }
    hosts.push(it);
  }
  sky.addItems(fresh, ' (star)');
  // the Sun's own planets, with their real orbits and where they are today
  const sunItem = sky.find('Sun');
  // (on the one big page the Solar system is a layer of its own, with real gravity: then the Sun gets no stand-in)
  const sol = solarSystemOrbits(Date.now());
  if (sunPlanets) sunItem.system = { name: 'Sun', lum: 1, hz: habitableZone(1), real: true, planets: sol.map((p) => [p.name, p.a, p.days, p.e, p.radiusKm / 6371, null, null, null, -1]), sol };
  sunItem.flightPc = 4; // "Go to Sun" keeps its wide view; the system shows when zooming in

  const MARK = 0.3, marks = markerPoints(hosts.map((it) => ({ local: it.local, sizePc: 1e-4, minPx: 2.6, alpha: MARK, col: [0.42, 1.0, 0.6] })), markerMaterial(rel));
  marks.renderOrder = 3; sky.group.add(marks);
  // hosts too faint for the star catalogue, as stars
  const extra = fresh.filter((it) => !it.inCatalogue && Number.isFinite(it.absMag));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(extra.flatMap((it) => it.local)), 3));
  g.setAttribute('aMag', new THREE.BufferAttribute(Float32Array.from(extra, (it) => it.absMag), 1));
  g.setAttribute('aTemp', new THREE.BufferAttribute(Float32Array.from(extra, (it) => it.teff), 1));
  const faint = new THREE.Points(g, starMaterial(rel)); faint.frustumCulled = false; faint.renderOrder = 6; sky.group.add(faint);

  // A star drawn by its own system instead: its marker and its point here step aside. Their 32-bit positions are off by up
  // to a hundredth of an AU even at the nearest stars, so close up they would jump about next to the real one.
  let stoodIn = null;
  function standIn(it) {
    if (it === stoodIn) return;
    const alpha = marks.geometry.attributes.aAlpha, mag = g.attributes.aMag;
    for (const [x, on] of [[stoodIn, true], [it, false]]) {
      const i = hosts.indexOf(x), j = extra.indexOf(x);
      if (i >= 0) { alpha.array[i] = on ? MARK : 0; alpha.needsUpdate = true; }
      if (j >= 0) { mag.array[j] = on ? x.absMag : 99; mag.needsUpdate = true; }
    }
    stoodIn = it;
  }

  // --- one system, drawn to scale around its star -----------------------------------------------------------
  const lineMat = (color) => new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uOpacity: { value: 1 }, ...rel },
    vertexShader: `${REL_GLSL} void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform vec3 uCol; uniform float uOpacity; void main(){ gl_FragColor = vec4(uCol * uOpacity, 1.0); }',
    side: THREE.DoubleSide, ...additive,
  });
  const dotMat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 1 }, uOpacity: { value: 1 }, ...rel },
    vertexShader: `attribute float aPx; attribute vec3 aCol; uniform float uPx; varying vec3 vCol; ${REL_GLSL}
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); gl_Position = projectionMatrix * mv; vCol = aCol; gl_PointSize = aPx * uPx; }`,
    fragmentShader: 'uniform float uOpacity; varying vec3 vCol; void main(){ vec2 c = gl_PointCoord - 0.5; float d2 = dot(c, c) * 4.0; if (d2 > 1.0) discard; gl_FragColor = vec4(vCol * uOpacity * (1.0 - d2 * d2), 1.0); }',
    ...additive,
  });
  const sysGroup = new THREE.Group(); sysGroup.matrixAutoUpdate = false; sysGroup.visible = false; scene.add(sysGroup);
  let active = null; // { it, basis: [ex, ey, n] equatorial, orbits: [{ p, a, e, turn, phase, days, cls }], dots, labels, t, rate }
  const E = EQ2SCENE;
  const tmp = new THREE.Vector3();

  function build(it) {
    for (const c of [...sysGroup.children]) { sysGroup.remove(c); c.geometry.dispose(); if (c.material !== dotMat) c.material.dispose(); }
    const sys = it.system, { basis: [ex, ey, n], orbits: plan } = systemLayout(it);
    const orbits = [];
    plan.forEach(({ p, k, a, e, turn, phase, cls, days }) => {
      const pts = [];
      for (let j = 0; j < 128; j++) {
        if (sys.real) pts.push(...sys.sol[k].orbit[Math.floor((j * sys.sol[k].orbit.length) / 128)]);
        else { const [x, y] = ellipsePoint(a, e, (j / 128) * 2 * Math.PI), c = Math.cos(turn), s = Math.sin(turn); pts.push(x * c - y * s, x * s + y * c, 0); }
      }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
      const line = new THREE.LineLoop(lg, lineMat(sys.real ? sys.sol[k].color : cls.color)); line.frustumCulled = false; line.renderOrder = 4; sysGroup.add(line);
      orbits.push({ p, a, e, turn, phase, days, cls, color: sys.real ? sys.sol[k].color : cls.color, line, fixed: sys.real ? sys.sol[k].pos : null,
        label: { kind: 'planet', name: p[0], color: sys.real ? sys.sol[k].color : cls.color, local: [0, 0, 0], prio: 30 + k } });
    });
    if (sys.hz) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(sys.hz[0], sys.hz[1], 128), lineMat('#2f9c57'));
      ring.frustumCulled = false; ring.renderOrder = 2; sysGroup.add(ring);
      active = { ring };
    } else active = {};
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * orbits.length), 3).setUsage(THREE.DynamicDrawUsage));
    dg.setAttribute('aPx', new THREE.BufferAttribute(Float32Array.from(orbits, (o) => o.cls.px), 1));
    dg.setAttribute('aCol', new THREE.BufferAttribute(Float32Array.from(orbits.flatMap((o) => new THREE.Color(o.color).toArray())), 3));
    const dots = new THREE.Points(dg, dotMat); dots.frustumCulled = false; dots.renderOrder = 7; sysGroup.add(dots);
    // the star itself, drawn here: the catalogue's 32-bit positions are too coarse this close
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    sg.setAttribute('aMag', new THREE.BufferAttribute(Float32Array.of(Number.isFinite(it.absMag) ? it.absMag : 8), 1));
    sg.setAttribute('aTemp', new THREE.BufferAttribute(Float32Array.of(it.teff ?? sys.teff ?? 5800), 1));
    const star = new THREE.Points(sg, starMaterial(rel)); star.frustumCulled = false; star.renderOrder = 6; sysGroup.add(star);
    const days = orbits.map((o) => o.days).filter(Boolean);
    Object.assign(active, { it, basis: [ex, ey, n], orbits, dots, star, t: daysAt(), rate: sys.real ? 0 : Math.min(...days, 1e9) / 12, outer: Math.max(...orbits.map((o) => o.a), sys.hz ? sys.hz[1] : 0) });
  }

  const layouts = new WeakMap();
  let pendingTime = null;
  const state = { active: null, daysPerSecond: 0, shown: 0, get t() { return active?.t ?? 0; } };
  return {
    state, hosts,
    // the system's clock as the ship's view left it, so that its planets do not jump when the free camera takes over
    setTime(it, days) { if (active?.it === it) active.t = days; else pendingTime = { it, days }; },
    // live: someone flies there, so the clock runs in real time
    advance(dt, live = false) {
      if (active && sysGroup.visible) active.t += live ? dt / 86400 : active.rate * dt;
    },
    planetLocal(host, planet) {
      // Before arrival the renderer starts the system at today's date. Cache the same seeded layout for search.
      let model = active?.it === host ? active : layouts.get(host);
      if (!model) {
        model = systemLayout(host);
        layouts.set(host, model);
      }
      const orbit = model.orbits.find(o => o.p === planet);
      if (!orbit) return host.local;
      const [x, y, z] = orbitXYZ(orbit, model.t ?? daysAt());
      const [ex, ey, n] = model.basis;
      return host.local.map((v, j) => v + (ex[j] * x + ey[j] * y + n[j] * z) * AU_PC);
    },
    counts: { planets, systems: data.systems.length },
    // focus: the selected item; camLocal: the camera in parsecs relative to the Sun; returns labels for the planets
    // own: a star that another layer draws up close (or null)
    update({ focus, camLocal, sunWorld, fade, show, pixelRatio, limit, own = null }) {
      marks.visible = faint.visible = show && fade > 0.002;
      const mu = marks.material.uniforms; mu.uFade.value = fade; mu.uPx.value = pixelRatio;
      const fu = faint.material.uniforms; fu.uLimit.value = limit; fu.uPx.value = pixelRatio; fu.uFade.value = fade;
      const it = focus?.system ? focus : null;
      const dPc = it ? Math.hypot(it.local[0] - camLocal[0], it.local[1] - camLocal[1], it.local[2] - camLocal[2]) : Infinity;
      const want = it && show && fade > 0.5 && dPc < 400 * it.system.planets.reduce((m, p) => Math.max(m, p[1] ?? 0), it.system.hz?.[1] ?? 0.1) * AU_PC;
      standIn(want ? it : own);
      if (!want) {
        if (active?.it && sysGroup.visible) sky.setStarMag(active.it, null);
        sysGroup.visible = false; state.active = null; state.shown = 0;
        return [];
      }
      if (active?.it !== it) { if (active?.it) sky.setStarMag(active.it, null); build(it); if (pendingTime?.it === it) active.t = pendingTime.days; pendingTime = null; }
      sysGroup.visible = true; state.active = it.name;
      sky.setStarMag(it, 99);
      const [ex, ey, n] = active.basis, s = AU_PC * PC;
      // star's place in the scene, in doubles; local axes: orbit plane x, y and its normal, turned into scene axes
      const col = (v) => [E[0][0] * v[0] + E[0][1] * v[1] + E[0][2] * v[2], E[1][0] * v[0] + E[1][1] * v[1] + E[1][2] * v[2], E[2][0] * v[0] + E[2][1] * v[1] + E[2][2] * v[2]];
      const X = col(ex), Y = col(ey), Z = col(n), c = col(it.local);
      sysGroup.matrix.set(X[0] * s, Y[0] * s, Z[0] * s, sunWorld.x + c[0] * PC, X[1] * s, Y[1] * s, Z[1] * s, sunWorld.y + c[1] * PC, X[2] * s, Y[2] * s, Z[2] * s, sunWorld.z + c[2] * PC, 0, 0, 0, 1);
      sysGroup.matrixWorldNeedsUpdate = true;
      state.daysPerSecond = active.rate;
      const near = Math.min(1, (active.outer * AU_PC * 400) / Math.max(dPc, 1e-12) - 1) * fade; // fades in on approach
      const pos = active.dots.geometry.attributes.position, labels = [];
      active.orbits.forEach((o, k) => {
        const [x, y, z] = orbitXYZ(o, active.t);
        pos.setXYZ(k, x, y, z);
        o.line.material.uniforms.uOpacity.value = 0.5 * near;
        o.label.local = [0, 1, 2].map((j) => it.local[j] + (ex[j] * x + ey[j] * y + n[j] * z) * AU_PC);
        if (near > 0.5 && (o.a * AU_PC) / Math.max(dPc, 1e-12) > 0.012) labels.push(o.label);
      });
      pos.needsUpdate = true;
      dotMat.uniforms.uPx.value = pixelRatio; dotMat.uniforms.uOpacity.value = near;
      if (active.ring) active.ring.material.uniforms.uOpacity.value = 0.1 * near;
      const su = active.star.material.uniforms; su.uLimit.value = limit; su.uPx.value = pixelRatio; su.uFade.value = fade;
      state.shown = labels.length;
      return labels;
    },
    // rows for the facts panel
    table(sys) {
      return sys.planets.map((p) => {
        const cls = planetClass(p[4], p[5]), inHz = sys.hz && p[1] && p[1] >= sys.hz[0] && p[1] <= sys.hz[1];
        return { name: p[0], kind: sys.real ? '' : cls.label, size: p[4] ? `${p[4] < 10 ? p[4].toFixed(1) : Math.round(p[4])} × Earth` : p[5] ? `${p[5] < 10 ? p[5].toFixed(1) : Math.round(p[5]).toLocaleString('en')} Earth masses` : '',
          orbit: p[1] ? `${p[1] < 0.1 ? p[1].toFixed(3) : p[1].toFixed(2)} AU` : '', year: p[2] ? (p[2] < 800 ? `${p[2] < 10 ? p[2].toFixed(1) : Math.round(p[2])} days` : `${(p[2] / 365.25).toFixed(1)} years`) : '', inHz, found: p[7] };
      });
    },
  };
}
