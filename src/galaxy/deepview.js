// Draws what deepfield.js deals out: the invented stars round the camera wherever it is inside a galaxy, and the galaxies
// of the Sloan survey from close by, which from afar are single dots. Also keeps the register of all these places, so that
// a name (of a dot, or of a star in it) leads there.
import * as THREE from 'three';
import { EQ2SCENE, eqDir, sceneToEq, SUN_SCENE, apparentMag } from './skymath.js';
import { starMaterial, markerMaterial, markerPoints } from './realsky.js';
import { particleMaterial } from './points.js';
import { GALAXIES, spinOf } from './lgmodel.js';
import { LANDMARKS } from './cosmos.js';
import { factsOf } from './south.js';
import { starCost } from './picking.js';
import { aheadDistance } from './pace.js';
import { isUncharted } from './beyond.js';
import { LEVELS, cellStars, createIsland, densityAt, findStar, galaxyCloud, gateStar, inventCluster, inventGalaxy, spacingAt, starAt } from './deepfield.js';

const PC = 1e-3, RAD = Math.PI / 180, E = EQ2SCENE;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const BRISK = 6; // times the space between two stars: with Shift still slow enough to see the stars go by
const STYLE = /* glsl */ `
  void style(float type, float seed, float val, out vec3 col, out float inten, out float size, out float cap){
    cap = 3.0;
    if (type < 0.5) { col = mix(vec3(1.0, 0.88, 0.72), vec3(0.8, 0.87, 1.0), seed * seed); size = 0.2; inten = 0.55 * val; }
    else if (type < 1.5) { col = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.88, 0.7), seed); size = 0.17; inten = 0.6 * val; }
    else if (type < 2.5) { col = mix(vec3(0.5, 0.68, 1.0), vec3(0.85, 0.92, 1.0), seed); size = 0.16; inten = 0.95 * val; }
    else if (type < 3.5) { col = vec3(1.0, 0.32, 0.5); size = 0.22 + 0.2 * seed; inten = 0.4 * val; cap = 26.0; }
    else { col = vec3(0.5, 0.64, 0.78); size = 0.45 + 0.5 * seed; inten = 0.3; cap = 60.0; }
    if (val < 0.0) { size = -val * (type < 0.5 || type > 1.5 ? 3.6 : 4.6); inten = 0.0105; cap = 170.0; }      // (its size goes with the galaxy's)
  }`;

export function createDeepView({ scene, sky, cosmos, beyond, rel, low = false, high = true }) {
  const REACH = low ? 3 : 4.3;                       // how many cells far the stars of a class are drawn
  // --- the places -----------------------------------------------------------------------------------------------
  const places = new Map(), byItem = new Map(), fixed = [];
  const put = (o) => { places.set(o.key.toLowerCase(), o); return o; };
  const mw = GALAXIES[0].pos;
  GALAXIES.forEach((g, i) => { // the simulated ones, where they stand today
    const s = g.stars, p = g.pos, n = spinOf(g), at = [p[0] - mw[0] - SUN_SCENE[0], p[2] - mw[2] - SUN_SCENE[1], -(p[1] - mw[1]) - SUN_SCENE[2]];
    const o = put(createIsland({ key: g.key, name: g.name, centre: sceneToEq(at).map((x) => x * 1000), normal: sceneToEq([n[0], n[2], -n[1]]),
      shape: s.disk ? 'disc' : 'ball', scale: (s.Rd ?? s.bulgeA) * 1000, height: (s.hz ?? 1) * 1000, ...(i === 0 && { keepOut: { at: [0, 0, 0], from: 150, to: 900 } }) }));
    fixed.push(o); byItem.set(g.name, o);
  });
  const MW = fixed[0];
  for (const it of sky.items) if (it.kind === 'gal' || it.kind === 'glob') {
    const half = it.rh ? it.distPc * Math.tan((it.rh / 60) * RAD) : it.kind === 'glob' ? 5 : 1000 * 10 ** (-0.12 * ((it.mv ?? -12) + 12));     // (no size measured: from its brightness)
    const disc = it.view?.disc ? it.view : null;
    const o = put(createIsland({ key: it.name, name: it.name, centre: it.local, shape: disc ? 'disc' : 'ball', scale: disc ? disc.R / 5 : half, normal: disc?.normal }));
    fixed.push(o); byItem.set(it.name, o);
  }
  // clusters of galaxies where the survey never looked
  const clusters = {}, dots = [];
  for (const [name, ra, dec, mpc] of LANDMARKS) if (/Fornax|Shapley/.test(name)) {
    const key = name.split(' ')[0];
    clusters[name] = inventCluster({ key, name, centre: eqDir(ra, dec).map((x) => x * mpc * 1e6), ...(key === 'Shapley' && { n: 90, radius: 5e6 }) }); dots.push(...clusters[name].map(put));
  }
  const dotPts = markerPoints(dots.map((o) => ({ local: o.centre, sizePc: 7 * o.scale, minPx: 4, alpha: 0.9, col: o.kind === 'elliptical' ? [1, 0.82, 0.62] : [0.86, 0.9, 1] })), markerMaterial(rel));
  const madeUp = () => !(cosmos.state.south && cosmos.state.southern === 'ready');      // (where measured galaxies stand, no invented ones among them)
  dotPts.renderOrder = 1; dotPts.visible = false; sky.group.add(dotPts);

  // the galaxies beyond the surveys are invented with their places. There is no end of them, so only the last ones met are
  // kept, and those somebody has looked at
  const wild = [], WILD = 120;
  function wildIsland(key) {
    const g = beyond.find(key); if (!g) return null;
    const known = places.get(g.name.toLowerCase()); if (known) return known;
    wild.push(g.name.toLowerCase());
    for (let i = 0; wild.length > WILD && i < wild.length - 1;) { const o = places.get(wild[i]); if (o === active || o === cloud?.o) { i++; continue; } wild.splice(i, 1); if (!o.item) places.delete(o.key.toLowerCase()); }
    return put(Object.assign(inventGalaxy({ key: g.name, name: g.name, centre: g.centre }), { beyond: true }));
  }
  function surveyIsland(key) {
    if (isUncharted(key)) return wildIsland(key);
    if (/^6dFGS/i.test(key)) { // by its name or number in the catalogue; the island goes by the name
      const i = cosmos.southIndex(key), entry = cosmos.southEntry(i); if (!entry) return null;
      return places.get(entry.name.toLowerCase()) ?? put(Object.assign(inventGalaxy({ key: entry.name, name: entry.name, centre: cosmos.place('S', i) }), { dot: ['S', i], entry }));
    }
    const m = /^SDSS ([GQ])(\d{1,6})$/i.exec(key), centre = m && cosmos.place(m[1].toUpperCase(), Number(m[2]));
    return centre ? put(Object.assign(inventGalaxy({ key: key.toUpperCase(), name: key.toUpperCase(), centre, quasar: /Q/i.test(m[1]) }), { dot: [m[1].toUpperCase(), Number(m[2])] })) : null;
  }
  const islandOf = (key) => places.get(String(key).toLowerCase()) ?? surveyIsland(String(key));
  // the smallest of the known galaxies and clusters that a place (pc from the Sun) lies in, or the Milky Way
  function islandAt(local) {
    let best = null;
    for (const o of fixed) if ((!best || o.reach < best.reach) && apart(o.centre, local) < o.reach) best = o;
    // (between the galaxies: the one whose edge is nearest, for its size)
    if (!best) for (const o of fixed) if (!best || apart(o.centre, local) / o.reach < apart(best.centre, local) / best.reach) best = o;
    return best;
  }
  // a galaxy as an item of the catalogue
  function itemOf(o) {
    if (o.item) return o.item;
    const d = Math.hypot(...o.centre), survey = !!o.dot;
    return (o.item = { kind: 'gal', name: o.key, local: o.centre, distPc: d, host: 'beyond', island: o, mv: null, sizePc: 9 * o.scale, flightPc: 11 * o.scale, prio: 600, col: o.quasar ? [0.62, 0.7, 1] : [1, 0.9, 0.78],
      ...(o.entry && { entry: o.entry, facts: factsOf(o.entry) }),
      type: o.beyond ? 'Invented galaxy beyond the surveys' : o.entry ? 'Galaxy of the 6dF Galaxy Survey' : survey ? (o.quasar ? 'Quasar of the Sloan survey' : 'Galaxy of the Sloan survey') : 'Invented galaxy', invented: !survey,
      note: o.beyond ? 'Neither of the surveys on this page has a galaxy out here. This one is invented: its place, its shape, its stars and its planets. The name is its address, so it is there again next time.' : survey ? `Its place is measured. Its shape (here ${o.kind === 'elliptical' ? 'an elliptical' : o.kind === 'irregular' ? 'an irregular' : 'a spiral'} galaxy), its stars and its planets are invented.` : 'This cluster of galaxies is real, but the survey did not look there. Its single galaxies, their stars and planets are invented.' });
  }

  // --- the stars round the camera ---------------------------------------------------------------------------------
  const sets = LEVELS.map((L, l) => {
    const g = new THREE.BufferGeometry(), points = new THREE.Points(g, starMaterial(rel));
    points.frustumCulled = false; points.matrixAutoUpdate = false; points.renderOrder = 6; points.visible = false; scene.add(points);
    return { l, points, size: 0, cells: new Map(), at: null, stars: [], anchor: [0, 0, 0], stale: true, ramp: 0 };
  });
  function fill(set, centre) {
    const { l, cells } = set, { cell } = LEVELS[l], n = Math.floor(REACH), old = new Map(cells), stars = [];
    cells.clear();
    for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) {
      if (x * x + y * y + z * z > REACH * REACH) continue;
      const c = [centre[0] + x, centre[1] + y, centre[2] + z], key = c.join(), list = old.get(key) ?? cellStars(active, l, c);
      cells.set(key, list); for (const s of list) stars.push(s);
    }
    if (stars.length > set.size) {
      set.size = Math.ceil(stars.length * 1.3); set.points.geometry.dispose(); const g = set.points.geometry = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * set.size), 3)); g.setAttribute('aMag', new THREE.BufferAttribute(new Float32Array(set.size), 1)); g.setAttribute('aTemp', new THREE.BufferAttribute(new Float32Array(set.size), 1));
    }
    const a = set.anchor = centre.map((i) => (i + 0.5) * cell), { position, aMag, aTemp } = set.points.geometry.attributes;
    set.stars = stars; set.at = centre; set.stale = false; set.points.geometry.setDrawRange(0, stars.length);
    if (!stars.length) return;
    stars.forEach((s, i) => { position.setXYZ(i, s.at[0] - a[0], s.at[1] - a[1], s.at[2] - a[2]); aMag.array[i] = s.name === hidden ? 99 : s.absMag; aTemp.array[i] = s.T; });
    position.needsUpdate = aMag.needsUpdate = aTemp.needsUpdate = true;
  }
  // a group of points (pc) hung up at a place (pc from the Sun): all in 64 bits, so that nothing trembles far from home
  function hang(obj, sunWorld, local, unit = PC) {
    const w = [0, 1, 2].map((r) => PC * (E[r][0] * local[0] + E[r][1] * local[1] + E[r][2] * local[2]));
    obj.matrix.set(E[0][0] * unit, E[0][1] * unit, E[0][2] * unit, sunWorld.x + w[0], E[1][0] * unit, E[1][1] * unit, E[1][2] * unit, sunWorld.y + w[1], E[2][0] * unit, E[2][1] * unit, E[2][2] * unit, sunWorld.z + w[2], 0, 0, 0, 1);
    obj.matrixWorldNeedsUpdate = true;
  }
  // the star one is heading for, where nothing else draws it (yet)
  const lone = new THREE.Points(new THREE.BufferGeometry(), starMaterial(rel)); lone.frustumCulled = false; lone.matrixAutoUpdate = false; lone.renderOrder = 6; lone.visible = false; scene.add(lone);
  for (const [k, n] of [['position', 3], ['aMag', 1], ['aTemp', 1]]) lone.geometry.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n), n));

  // --- a galaxy of the survey, close up -----------------------------------------------------------------------------
  const light = particleMaterial(STYLE, { types: 5, rel }), dust = particleMaterial(STYLE, { types: 5, dust: true, rel });
  let cloud = null, unDot = null;
  function drop() { if (cloud) { for (const p of cloud.parts) { scene.remove(p); p.geometry.dispose(); } cloud = null; } unDot?.(); unDot = null; }
  function build(o) {
    drop();
    const c = galaxyCloud(o, low ? 9000 : high ? 60000 : 30000);
    const part = (a, b, mat, order) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.pos.subarray(3 * a, 3 * b), 3));
      for (const [k, v] of [['aType', c.type], ['aSeed', c.seed], ['aVal', c.val]]) g.setAttribute(k, new THREE.BufferAttribute(v.subarray(a, b), 1));
      const p = new THREE.Points(g, mat); p.frustumCulled = false; p.matrixAutoUpdate = false; p.renderOrder = order; scene.add(p); return p;
    };
    cloud = { o, c, f: 0, gain: 1.7 * Math.sqrt(60000 / c.n) * Math.max(0.5, Math.min(1.5, o.scale / 3000)) * (o.shape === 'ball' ? 0.3 : o.kind === 'irregular' ? 0.55 : 1), parts: [part(0, c.dust, light, 1), ...(c.dust < c.n ? [part(c.dust, c.n, dust, 2)] : [])] };
  }

  // --- every picture ------------------------------------------------------------------------------------------------
  let active = null, hidden = null, tick = 0, near = null, names = [], survey = null, strange = null;
  const nextGalaxy = () => (strange && (!survey || strange.d < survey.d) ? strange : survey);      // measured or invented, whichever is nearer
  const last = [0, 0, 0], cam = [0, 0, 0], p = [0, 0, 0];
  const forget = () => { for (const s of sets) { s.cells.clear(); s.stars = []; s.at = null; s.ramp = 0; s.points.visible = false; } near = null; names = []; };
  function choose(goal) {
    let in1 = null;
    for (const o of fixed) if ((!in1 || o.reach < in1.reach) && apart(o.centre, cam) < o.reach) in1 = o;
    if (in1) return in1;
    if (goal && apart(goal.centre, cam) < 3e6) return goal;
    let best = null, bd = 0;
    if (madeUp()) for (const o of dots) { const d = apart(o.centre, cam); if (d < 40 * o.reach && (!best || d < bd)) { best = o; bd = d; } }
    const next = nextGalaxy(); if (next && next.d < 1.5e6 && (!best || next.d < bd)) best = islandOf(next.key);
    return best;
  }
  const api = {
    MW, islandOf, islandAt, itemOf, dots,
    get active() { return active; }, get nearest() { return near; }, get names() { return names; },
    get cloud() { return cloud?.o ?? null; },
    state: { shown: 0, fade: 0, limit: 6.5 },
    // a dot or a star by its name: the star's record, or the galaxy's item; null: no such name
    find(name) { const s = findStar(name, islandOf); if (s) return { star: s }; const o = /^((SDSS|Fornax|Shapley) [GQ]\d+|6dFGS\s*\S+|Uncharted\s+\S+)$/i.test(String(name).trim()) ? islandOf(String(name).trim()) : null; return o ? { item: itemOf(o) } : null; },
    // the galaxy, cluster or part of the sky an item of the catalogue stands for
    home: (it) => it?.island ?? byItem.get(it?.name) ?? null,
    // (also 'Andromeda' for 'Andromeda (M31)', and 'M31')
    galaxyNamed(name) { const n = String(name).trim().toLowerCase(); for (const [full, o] of byItem) { const f = full.toLowerCase(); if (f === n || f.startsWith(`${n} (`) || o.key.toLowerCase() === n) return o; } return null; },
    // a star to land at, for something that is no star itself (landmarks first need the surveys: await cosmos.all())
    gate(it) {
      const o = api.home(it); if (o) return gateStar(o);
      if (it.kind === 'web') { const c = madeUp() && clusters[it.name]; if (c) return gateStar(c[0]); const g = cosmos.nearest(it.local); return g ? gateStar(islandOf(g.key)) : clusters[it.name] ? gateStar(clusters[it.name][0]) : null; }
      if (it.kind === 'con') return null;
      const isle = islandAt(it.local); return starAt(isle, it.local.map((x, k) => x - isle.centre[k]));
    },
    // the star to go to for a dot of a simulated galaxy (pc from the Sun)
    starAt(local) { const o = islandAt(local); return starAt(o, local.map((x, k) => x - o.centre[k])); },
    // a star drawn by its own system steps aside here
    hide(name, on) { const h = on ? name : hidden === name ? null : hidden; if (h !== hidden) { hidden = h; for (const s of sets) s.stale = true; } },
    within(at, r) { const out = []; if (active) for (const s of sets) for (const x of s.stars) { const d = apart(x.local, at); if (d < r) out.push({ ...x, local: x.local, dPc: d }); } return out.sort((a, b) => a.dPc - b.dPc); },
    // how far one may fly in a second without a target (pc): by how close together the stars stand, towards a star
    // carefully, outside by the next galaxy. dir: where the nose points (as in cam)
    pace(dir, boost) {
      const next = nextGalaxy(); let far = next ? Math.max(next.d - 3e4, 0) : Infinity;
      for (const o of fixed) { const d = apart(o.centre, cam) - o.reach; if (d > 0 && d < far) far = d; }
      if (active) for (let k = 0; k < 3; k++) p[k] = cam[k] - active.centre[k];
      const s = active ? spacingAt(active, p) : Infinity;
      if (s === Infinity) return Math.max(far, 200);
      let d = BRISK * s;
      if (near) for (const set of sets) if (set.points.visible) for (const { at } of set.stars) {
        const dx = at[0] - p[0], dy = at[1] - p[1], dz = at[2] - p[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < d * d) d = Math.min(d, aheadDistance(Math.sqrt(d2), dx, dy, dz, dir, boost));
      }
      return Math.min(d, Math.max(far, 200));
    },
    // the drawn stars and the invented galaxies, for picking.js
    sources(limit) {
      const out = api.state.fade > 0.3 && active ? sets.filter((s) => s.points.visible).map((s) => ({ n: s.stars.length, origin: active.centre, at: (i, q) => { const a = s.stars[i].at; q[0] = a[0]; q[1] = a[1]; q[2] = a[2]; }, star: (i) => s.stars[i], cost: (i, d) => starCost(apparentMag(s.stars[i].absMag, d), limit) })) : [];
      // the dots of a galaxy of the survey, close up: a star at that place. Not the haze and the dust, which are no dots
      if (cloud?.f > 0.3) { const { o, c } = cloud, at = (i, q) => { for (let k = 0; k < 3; k++) q[k] = 1000 * c.pos[3 * i + k]; return q; }; out.push({ n: c.dust, origin: o.centre, at, star: (i) => starAt(o, at(i, [0, 0, 0])), cost: (i) => (c.val[i] > 0 ? 3 : null) }); }
      if (dotPts.visible) out.push({ n: dots.length, at: (i, q) => { const c = dots[i].centre; q[0] = c[0]; q[1] = c[1]; q[2] = c[2]; }, cost: () => 1, galaxy: (i) => dots[i] });
      return out;
    },
    update({ camLocal, sunWorld, goal, fade, web, dt, pxScale, pixelRatio, brightness, limit, minPx }) {
      for (let k = 0; k < 3; k++) { last[k] = cam[k]; cam[k] = camLocal[k]; }
      const moved = apart(last, cam), home = Math.hypot(...cam);
      const shown = fade * smooth(150, 500, home); api.state.fade = shown; api.state.limit = limit;
      if (home > 1.5e6) survey = cosmos.scan(cam) ?? survey; else survey = null;
      if (tick-- <= 0) {
        tick = 9; strange = beyond.nearest();
        const now = fade > 0.01 ? choose(api.home(goal)) : null;
        if (now !== active) { forget(); active = now; }
        if (active?.invented) { if (cloud?.o !== active) build(active); } else drop();
        near = null; names = [];
        if (active && shown > 0.3) {
          for (const s of sets) if (s.points.visible) for (const x of s.stars) {
            const at = x.at, d = Math.hypot(at[0] + active.centre[0] - cam[0], at[1] + active.centre[1] - cam[1], at[2] + active.centre[2] - cam[2]);
            if (!near || d < near.dPc) near = { star: x, dPc: d };
            const m = apparentMag(x.absMag, d); if (m < 1.6 && x.name !== hidden) names.push([m, x]);
          }
          names = names.sort((a, b) => a[0] - b[0]).slice(0, 8).map(([m, x]) => ({ kind: 'star', name: x.name, local: x.local, prio: 160 + 10 * m }));
        }
      }
      const px = dotPts.material.uniforms; dotPts.visible = madeUp() && web && home > 2.5e6 && fade > 0.01; px.uScale.value = pxScale; px.uPx.value = pixelRatio; px.uFade.value = fade;
      // stars: each class while it can be seen in the time one needs to cross one of its cells
      api.state.shown = 0;
      sets.forEach((s) => {
        const { cell } = LEVELS[s.l], calm = active && shown > 0.003 && moved < 0.5 * cell;
        for (let k = 0; k < 3; k++) p[k] = active ? cam[k] - active.centre[k] : 0;
        s.ramp = calm ? Math.min(1, s.ramp + 1.6 * dt) : 0;
        if (!calm) { s.points.visible = false; return; }
        const c = p.map((x) => Math.floor(x / cell));
        if (s.stale || !s.at || c.some((x, k) => x !== s.at[k])) fill(s, c);
        s.points.visible = s.stars.length > 0; if (!s.points.visible) return;
        api.state.shown += s.stars.length;
        hang(s.points, sunWorld, s.anchor.map((x, k) => x + active.centre[k]));
        const u = s.points.material.uniforms; u.uLimit.value = limit; u.uPx.value = pixelRatio; u.uFade.value = shown * s.ramp;
      });
      // the goal
      const g = goal?.kind === 'star' && (goal.assumed || goal.island) && goal.name !== hidden ? goal : null, drawn = g?.island && sets.some((s) => s.points.visible && s.stars.some((x) => x.name === g.name));
      lone.visible = !!g && fade > 0.01 && !drawn;
      if (lone.visible) {
        const a = lone.geometry.attributes; if (a.aMag.array[0] !== g.absMag || a.aTemp.array[0] !== g.teff) { a.aMag.array[0] = g.absMag; a.aTemp.array[0] = g.teff; a.aMag.needsUpdate = a.aTemp.needsUpdate = true; }
        hang(lone, sunWorld, g.local); const u = lone.material.uniforms; u.uLimit.value = limit; u.uPx.value = pixelRatio; u.uFade.value = fade * (g.assumed ? smooth(3, 15, home) : 1);
      }
      if (cloud) {
        const d = apart(cloud.o.centre, cam), f = fade * smooth(4, 14, (cloud.o.scale * PC * pxScale) / (d * PC) / pixelRatio);     // from a dot to a galaxy
        cloud.f = f; for (const part of cloud.parts) { hang(part, sunWorld, cloud.o.centre, 1); part.visible = f > 0.002; }
        for (const m of [light, dust]) { m.uniforms.uScale.value = pxScale; m.uniforms.uMinPx.value = minPx; m.uniforms.uBright.value = (m === light ? brightness * cloud.gain * (cloud.o.quasar ? 1.4 : 1) : 1) * f; }
        if (f > 0.5 && !unDot && (cloud.o.dot || cloud.o.beyond)) unDot = cloud.o.dot ? cosmos.hide(...cloud.o.dot) : beyond.hide(cloud.o.key); else if (f < 0.3 && unDot) { unDot(); unDot = null; }
      }
    },
    density: () => (active ? densityAt(active, cam.map((x, k) => x - active.centre[k])) : 0),
  };
  return api;
}
