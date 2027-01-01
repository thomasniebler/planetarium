// The buildings of a real place. Far away they are boxes with roofs, near by the walls and roofs that were surveyed (survey.js):
// footprint, height, eaves and roof come from Bavaria's official 3D buildings; elsewhere from Overture Maps / OpenStreetMap, with
// heights estimated from the size where they are missing and a roof pitch made up. Colours and windows are always made up.
import * as THREE from 'three';
import { LEAN } from '../common/gfx.js';
import { GLSL_NOISE, patchMaterial, hash } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { fineMaterial, findCores, sortOf, hipped, OLD, HOME, FLATS, DORMER, STACK, PALACE } from './facade.js';
import { USE, houseOf, outline, furniture, Shell } from './survey.js';

const CHUNK = 1000, CELL = 40;
const key = (i, j) => i * 73856093 ^ j * 19349663;

function material(kind, low, sunU, cloudU) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }), roof = kind === 'roof';
  const u = { uDay: { value: 1 }, ...(!low && { ...cloudU }) };
  mat.userData.u = u;
  patchMaterial(mat, `town-${kind}${low ? '-low' : ''}`, {
    uniforms: u,
    // (position is 0..1 on the unit box; the instance matrix holds its size)
    vertexPars: 'varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying float vSeed;',
    vertexMain: `vWP = sWorld.xyz; vN = objectNormal; vSeed = 0.0; vP = position;
      #ifdef USE_INSTANCING
        vP = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)) * 0.01) * 43758.5);
      #endif`,
    fragPars: `${GLSL_NOISE}${low ? '' : CLOUD_GLSL} uniform float uDay; varying vec3 vP; varying vec3 vN; varying vec3 vWP; varying float vSeed;
      vec3 glowT;`,
    fragColor: roof ? `
      // clay tiles from fresh to weathered, some slate; the rows of tiles show close up. Flat roofs: gravel and felt
      glowT = vec3(0.0);
      float k = fract(vSeed * 7.31);
      vec3 tile = k < 0.8 ? mix(vec3(0.2, 0.085, 0.055), vec3(0.115, 0.065, 0.05), fract(vSeed * 3.7)) : vec3(0.075, 0.078, 0.088);
      float rows = fract(vP.y * 4.5), aa = 1.0 - clamp(fwidth(vP.y * 4.5) * 1.5, 0.0, 1.0);
      if (abs(vN.y) > 0.999) { tile = mix(vec3(0.13, 0.125, 0.12), vec3(0.24, 0.23, 0.22), fract(vSeed * 5.1)); aa = 0.0; }
      diffuseColor.rgb = tile * (0.82 + 0.36 * svn(vWP.xz * 0.7)) * (1.0 - 0.28 * smoothstep(0.75, 1.0, rows) * aa);` : `
      vec3 wall = mix(vec3(0.5, 0.4, 0.27), vec3(0.54, 0.48, 0.4), fract(vSeed * 3.3)) * (0.72 + 0.4 * fract(vSeed * 11.9));
      float k = fract(vSeed * 7.7);
      wall = k < 0.12 ? vec3(0.38, 0.25, 0.12) : k < 0.2 ? vec3(0.33, 0.22, 0.17) : wall;
      float across = abs(vN.x) > 0.5 ? vP.z : vP.x;
      vec2 c = vec2(across / 2.6, vP.y / 2.9), f = fract(c), id = floor(c);
      float win = step(0.3, f.x) * step(f.x, 0.72) * step(0.32, f.y) * step(f.y, 0.8);
      float a2 = 1.0 - clamp(max(fwidth(c.x), fwidth(c.y)) * 1.6 - 0.3, 0.0, 1.0);
      float w = mix(0.2, win, a2);
      float lit = mix(0.25, step(0.72, sh21(id + vSeed * 91.0)), a2);
      diffuseColor.rgb = mix(wall * (0.9 + 0.14 * svn(vP.xy * 0.8 + vP.z)), vec3(0.05, 0.06, 0.07), w);
      glowT = vec3(1.0, 0.62, 0.28) * w * lit * 0.55 * (1.0 - uDay);`,
    fragEmissive: 'totalEmissiveRadiance += glowT;',
    ...(!low && { sunVis: 'cloudSun(vWP)' }),
  });
  return mat;
}

// unit shapes standing on y = 0: walls without a floor, a gable roof with the ridge along x, a flat lid
function shapes() {
  const make = (tris) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); g.computeVertexNormals(); return g;
  };
  const q = (a, b, c, d) => [[a, b, c], [a, c, d]].flat(), p = 0.5, n = -0.5;
  const walls = make(q([n, 0, p], [p, 0, p], [p, 1, p], [n, 1, p]).concat(q([p, 0, n], [n, 0, n], [n, 1, n], [p, 1, n]), q([p, 0, p], [p, 0, n], [p, 1, n], [p, 1, p]), q([n, 0, n], [n, 0, p], [n, 1, p], [n, 1, n])));
  const gable = make(q([n, 0, p], [p, 0, p], [p, 1, 0], [n, 1, 0]).concat(q([p, 0, n], [n, 0, n], [n, 1, 0], [p, 1, 0])));
  const ends = make([[p, 0, p], [p, 0, n], [p, 1, 0], [n, 0, n], [n, 0, p], [n, 1, 0]]);
  const lid = make(q([n, 0, p], [p, 0, p], [p, 0, n], [n, 0, n]));
  // half a pyramid, for roofs that slope at the ends, too: from its edge at x = 1 up to the end of the ridge at x = 0
  const hip = make([[1, 0, p], [1, 0, n], [0, 1, 0], [0, 0, p], [1, 0, p], [0, 1, 0], [1, 0, n], [0, 0, n], [0, 1, 0]]);
  return { walls, gable, ends, lid, hip };
}

// at: from placeAt; H: height of the ground. Returns what surface.js and car.js need. The houses are put up in squares of
// CHUNK metres: those within reach of (x, z), nearest first, and those far behind are taken down again (update).
// near: up to which distance the surveyed shapes are drawn, m; far: how far (cx, cz) is from (x, z) (in the tube, surface/tube.js, there is a shorter way round)
export function createTown({ at, H, low, cloudU = {}, seed = 1, walls = null, x = 0, z = 0, near = 1000, far = (cx, cz, x, z) => Math.hypot(cx - x, cz - z) }) {
  const group = new THREE.Group(), geo = shapes(), [wallM, roofM] = ['wall', 'roof'].map((k) => (walls ? fineMaterial(k, cloudU, walls) : material(k, low, null, cloudU)));
  const reach = low ? 3500 : LEAN ? 6000 : 9000, fine = low ? 1200 : LEAN ? 2200 : 4500, trims = walls ? 700 : 0, true_ = walls ? near : 0, chunks = new Map(), grid = new Map(), taken = new Set(); let list = [], job = null, look = 0;
  const [realWall, realRoof] = walls ? ['wall', 'roof'].map((k) => fineMaterial(k, cloudU, walls, true)) : [], cores = [], solid = new Map();
  // the houses that are known by now, dealt out to the squares they stand in
  function take(id, houses) {
    if (taken.has(id)) return; taken.add(id); const core = findCores(houses); if (core) cores.push(core);
    for (const b of houses) {
      const X = b.x - at.ox, Z = b.z - at.oz, i = Math.floor(X / CHUNK), j = Math.floor(Z / CHUNK), k = `${i},${j}`; if (Math.hypot(X, Z) < 30) continue;
      const c = chunkAt(k, i, j); c.all.push(b); if (c.up) c.level = 0;      // (more of them have arrived: once again)
    }
  }
  function chunkAt(k, i, j) { if (!chunks.has(k)) chunks.set(k, { x: (i + 0.5) * CHUNK, z: (j + 0.5) * CHUNK, all: [], up: null, level: 0, extra: null, shapes: [], real: null }); return chunks.get(k); }
  // surveyed houses, the same way
  function takeShapes(id, s) {
    if (taken.has(id)) return; taken.add(id);
    for (let n = 0; n < s.n; n++) { const X = s.x[n] - at.ox, Z = s.z[n] - at.oz, i = Math.floor(X / CHUNK), j = Math.floor(Z / CHUNK); if (Math.hypot(X, Z) >= 30) chunkAt(`${i},${j}`, i, j).shapes.push([s, n]); }
  }
  const sync = () => { take('', at.place.houses); for (const [k, l] of at.place.tiles) take(k, l); if (walls && at.place.shapes) for (const [k, s] of at.place.shapes) takeShapes('s' + k, s); };
  // have all the surveyed squares arrived that this one touches?
  function known(c) {
    const m = at.place.surveyed?.tiles, T = at.place.surveyed?.tileM; if (!m || !walls || !c.shapes.length) return false; const h = CHUNK / 2 - 1;
    for (const u of [-h, h]) for (const v of [-h, h]) { const k = `${Math.floor((c.x + at.ox + u) / T)},${Math.floor((c.z + at.oz + v) / T)}`; if (m[k] && !taken.has('s' + k)) return false; }
    return true;
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  // one square; level 1: without sheds and garages, which are not worth their triangles far away, 2: with them, 3: as surveyed
  function* raise(c0, level) {
    const own = [], real = level === 3 ? [] : null, shells = new Map(); let n = 0;
    for (const b of c0.all) {
      if (level < 2 && b.l * b.w < (low ? 90 : 50)) continue; if (++n % 60 === 0) yield;
      const x = b.x - at.ox, z = b.z - at.oz, c = Math.cos(b.a), s = Math.sin(b.a);
      let lo = Infinity, hi = -Infinity;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const h = Math.max(at.water ?? -1e9, H(x + (u * b.l * c - v * b.w * s) / 2, z + (u * b.l * s + v * b.w * c) / 2)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const rise = b.kind === 1 ? 0 : b.eaves !== undefined ? b.h - b.eaves : Math.min(b.h * 0.55, b.w / 2 * (b.kind === 2 ? 1.5 : 0.85 + 0.25 * hash(Math.round(b.x), Math.round(b.z), seed)));
      if (b.eaves !== undefined) hi = lo + 0.4 * (hi - lo);      // (measured from the lowest corner)
      const o = { of: c0, real: !b.alone, x, z, l: b.l, w: b.w, c, s, y: lo - 0.5, eaves: (lo + hi) / 2 + b.h - rise, rise, kind: b.kind };
      o.top = o.eaves + rise; if (walls) { o.id = hash(Math.round(b.x), Math.round(b.z), seed + 1); o.sort = sortOf(b); o.foot = (hi - lo) / 2 + 0.5; o.hip = rise > 0 && hipped(b, o.sort, seed); } own.push(o);
    }
    const holder = new THREE.Group(), add = adder(holder), boxes = real ? own.filter((o) => !o.real) : own;
    if (real) {
      for (const [s, i] of c0.shapes) {
        const h = houseOf(s, i), x = s.x[i] - at.ox, z = s.z[i] - at.oz, foot = outline(h), use = s.use[i]; if (++n % 12 === 0) yield; if (foot.length < 12) continue;
        let lo = Infinity, hi = -Infinity, r = 0, area = 0, tall = Infinity, top = 0;
        for (let k = 0; k < foot.length; k += 4) { const y = Math.max(at.water ?? -1e9, H(x + foot[k], z + foot[k + 1])); lo = Math.min(lo, y); hi = Math.max(hi, y); r = Math.max(r, Math.hypot(foot[k], foot[k + 1])); area += (foot[k] * foot[k + 3] - foot[k + 2] * foot[k + 1]) / 2; }
        for (const g of h.rings) if (g.what === 0) for (const k of g.at) { tall = Math.min(tall, h.p[k][1]); top = Math.max(top, h.p[k][1]); }
        const b = { use, area: Math.abs(area), h: top, eaves: tall, kind: top - tall < 0.9 ? 1 : 0, core: cores.some((f) => f(s.x[i], s.z[i])) }, y = lo + 0.2 * (hi - lo);
        const o = { of: c0, x, z, y, r, foot, use, low: lo - 0.6, eaves: y + tall, top: y + top, id: hash(Math.round(s.x[i]), Math.round(s.z[i]), seed + 1), sort: sortOf(b), s, i };
        while (o.sort === PALACE && (o.id * 97.31 + 0.618034) % 1 < 0.84) o.id = (o.id + 0.0137) % 1;      // (slate roofs: pickT(1.0) in facade.js)
        const k = `${x < c0.x},${z < c0.z}`; if (!shells.has(k)) shells.set(k, new Shell()); shells.get(k).add(o, h, H, use === USE.canopy); real.push(o);
      }
      for (const shell of shells.values()) { yield; shell.build().forEach((g, k) => { if (!g) return; const m = new THREE.Mesh(g, k ? realRoof : realWall); m.castShadow = m.receiveShadow = true; m.userData.own = true; holder.add(m); }); }
    }
    yield;
    add(geo.walls, wallM, boxes, (o) => { p.set(o.x, o.y, o.z); sc.set(o.l, o.eaves - o.y, o.w); });
    const all = boxes.filter((o) => o.rise > 0), pitched = all.filter((o) => !o.hip), hips = all.filter((o) => o.hip), over = low ? 0 : 0.7;            // eaves stick out a little
    add(geo.gable, roofM, pitched, (o) => { p.set(o.x, o.eaves - over * o.rise / o.w, o.z); sc.set(o.l + over, o.rise * (1 + over / o.w), o.w + over); });
    add(geo.ends, wallM, pitched, (o) => { p.set(o.x, o.eaves, o.z); sc.set(o.l, o.rise, o.w); }, 10);
    if (hips.length) {
      const y = (o) => o.eaves - over * o.rise / o.w, h = (o) => o.rise * (1 + over / o.w), W = (o) => o.w + over, L = (o) => o.l - o.w;      // (L: of the ridge)
      add(geo.gable, roofM, hips, (o) => { p.set(o.x, y(o), o.z); sc.set(L(o), h(o), W(o)); });
      for (const k of [1, -1]) add(geo.hip, roofM, hips, (o) => { p.set(o.x + k * o.c * L(o) / 2, y(o), o.z + k * o.s * L(o) / 2); sc.set(W(o) / 2, h(o), W(o)); }, 0, k < 0 ? Math.PI : 0);
    }
    add(geo.lid, roofM, boxes.filter((o) => o.rise <= 0), (o) => { p.set(o.x, o.eaves, o.z); sc.set(o.l, 1, o.w); });
    fell(c0); c0.up = holder; c0.own = own; c0.real = real; c0.level = level; group.add(holder); list = null;
    enter(grid, own); if (real) enter(solid, real);
  }
  // adds instances of a shape to `holder`; set(o) puts p and sc, sort is added to the sort of house, turned: about the vertical
  function adder(holder) {
    return (g, mat, own, set, sort = 0, turned = 0) => {
      if (!own.length) return;
      let of = g; const a = walls && new Float32Array(4 * own.length);
      if (walls) { of = new THREE.BufferGeometry(); of.setAttribute('position', g.attributes.position); of.setAttribute('normal', g.attributes.normal); of.setAttribute('iHouse', new THREE.InstancedBufferAttribute(a, 4)); own.forEach((o, i) => a.set([o.id, o.foot, o.eaves - o.y, o.sort + sort], 4 * i)); }
      const m = new THREE.InstancedMesh(of, mat, own.length);
      own.forEach((o, i) => { set(o); q.setFromAxisAngle(up, turned - Math.atan2(o.s, o.c)); m.setMatrixAt(i, m4.compose(p, q, sc)); });
      m.computeBoundingSphere(); m.castShadow = m.receiveShadow = !low; holder.add(m);
    };
  }
  // chimneys and dormer windows, only for the squares close by
  function* furnish(c) {
    const holder = new THREE.Group(), add = adder(holder), stacks = [], dormers = []; let n = 0;
    for (const o of c.real ?? []) {
      if (o.use === USE.canopy) { const t = o.foot; for (let k = 0; k < t.length; k += 4) if (Math.hypot(t[k + 2] - t[k], t[k + 3] - t[k + 1]) > 1.5) stacks.push({ ...o, c: 1, s: 0, u: t[k] * 0.96, v: t[k + 1] * 0.96, a: 0.14, from: o.low, to: o.eaves, sort: STACK, eaves: o.eaves, foot: 0.5 }); continue; }
      if (o.sort !== OLD && o.sort !== HOME && o.sort !== FLATS) continue; if (++n % 40 === 0) yield; furniture({ ...o, foot: 0.5 }, houseOf(o.s, o.i), (k) => hash(k, Math.round(o.id * 1e6), seed + 9), { stacks, dormers });
    }
    for (const o of stacks) o.sort = STACK; for (const o of dormers) o.sort = DORMER;
    for (const o of c.own) {
      if ((c.real && o.real) || o.rise < 1.6 || (o.sort !== OLD && o.sort !== HOME && o.sort !== FLATS)) continue; const r = (k) => hash(k, Math.round(o.id * 1e6), seed + 9), ridge = (o.hip ? o.l - o.w : o.l) - 1.6, steep = o.rise / (o.w / 2);
      if (r(1) < 0.8) for (let k = 0; k < (o.l > 16 ? 2 : 1); k++) stacks.push({ ...o, sort: STACK, u: (r(2 + k) - 0.5) * Math.max(0, ridge), v: (r(4 + k) < 0.5 ? -1 : 1) * Math.min(0.8, o.w * 0.1), a: 0.45 + 0.25 * r(6) });
      const front = 0.9, high = 1.35, room = o.rise - front - high - 0.9; if (room < 0 || ridge < 2 || steep < 0.65 || r(7) > (o.sort === OLD ? 0.6 : 0.3)) continue;
      const n = Math.max(1, Math.min(6, Math.floor(ridge / (o.sort === OLD ? 3.4 : 4.6)))), both = r(8) < 0.6;
      for (let k = 0; k < n; k++) for (const e of both ? [1, -1] : [r(9) < 0.5 ? 1 : -1]) dormers.push({ ...o, sort: DORMER, u: ((k + 0.5) / n - 0.5) * ridge, e, front, high, deep: (high + 0.5) / steep, out: o.w / 2 - front / steep, wide: 1.25 + 0.4 * r(10) });
    }
    yield; const at = (o, u, v, y) => p.set(o.x + u * o.c - v * o.s, y, o.z + u * o.s + v * o.c);
    add(geo.walls, wallM, stacks, (o) => { const y = o.from ?? o.eaves + o.rise * 0.55; at(o, o.u, o.v, y); sc.set(o.a, (o.to ?? o.top + 0.75) - y, o.a); });
    add(geo.lid, roofM, stacks, (o) => { at(o, o.u, o.v, o.to ?? o.top + 0.75); sc.set(o.a + 0.1, 1, o.a + 0.1); });
    // (turned by a right angle: their long side points out of the roof)
    for (const e of [1, -1]) {
      const own = dormers.filter((o) => o.e === e), turned = -e * Math.PI / 2, mid = (o, more, y) => at(o, o.u, e * (o.out - o.deep / 2 + more / 2), y);
      add(geo.walls, wallM, own, (o) => { mid(o, 0, o.eaves + o.front); sc.set(o.deep, o.high, o.wide); }, 0, turned);
      add(geo.ends, wallM, own, (o) => { mid(o, 0, o.eaves + o.front + o.high); sc.set(o.deep, o.wide * 0.4, o.wide); }, 1, turned);
      add(geo.gable, roofM, own, (o) => { mid(o, 0.25, o.eaves + o.front + o.high - 0.1); sc.set(o.deep + 0.25, o.wide * 0.4 + 0.13, o.wide + 0.3); }, 0, turned);
    }
    if (c.up) { bare(c); c.extra = holder; group.add(holder);        // (not into c.up: that may have been turned with the ground since, and these numbers have been, too)
    }
  }
  function bare(c) { if (!c.extra) return; c.extra.removeFromParent(); clear(c.extra); c.extra = null; }
  // The squares share the places and normals of the unit shapes (adder). three.js would delete those buffers with the first square
  // that goes, under the houses that still stand: so they are taken off it before. all: nothing stays, so they go, too
  const clear = (g, all = false) => g.traverse((m) => {
    if (m.userData.own) m.geometry.dispose(); if (!m.isInstancedMesh) return; m.dispose(); if (!walls) return;
    if (!all) for (const k of ['position', 'normal']) m.geometry.deleteAttribute(k); m.geometry.dispose();
  });
  function eachCell(o, f) {
    const r = o.r ?? Math.hypot(o.l, o.w) / 2;
    for (let i = Math.floor((o.x - r) / CELL); i <= Math.floor((o.x + r) / CELL); i++) for (let j = Math.floor((o.z - r) / CELL); j <= Math.floor((o.z + r) / CELL); j++) f(key(i, j));
  }
  const enter = (map, own) => { for (const o of own) eachCell(o, (g) => { if (!map.has(g)) map.set(g, []); map.get(g).push(o); }); };
  function fell(c) {
    if (!c.up) return; c.up.removeFromParent(); clear(c.up); bare(c);
    for (const [map, own] of [[grid, c.own], [solid, c.real ?? []]]) for (const o of own) eachCell(o, (g) => { const l = map.get(g), i = l ? l.indexOf(o) : -1; if (i >= 0) { l[i] = l.at(-1); l.pop(); if (!l.length) map.delete(g); } });
    c.up = c.own = c.real = null; c.level = 0; list = null;
  }
  const work = (c, level) => (level === 4 ? furnish(c) : raise(c, level));
  // the square that is missing most, from (x, z): [square, level]
  function next(x, z) {
    let best = null, d = Infinity;
    for (const c of chunks.values()) {
      const e = Math.max(0, far(c.x, c.z, x, z) - 0.7 * CHUNK), want = e < true_ && known(c) ? 3 : e < fine ? 2 : e < reach ? 1 : 0;
      if (c.up && e > reach + 1500) { fell(c); continue; }
      if (c.level === 3 && e > true_ + 400) c.level = 0;      // (far behind: boxes will do again)
      if (want > c.level && e < d) { d = e; best = [c, want]; }
      if (e > 2 * trims) bare(c); else if (c.level >= want && c.level >= 2 && !c.extra && e < trims && e < d) { d = e; best = [c, 4]; }
    }
    return best;
  }
  function* fill(x, z) { sync(); for (let n; (n = next(x, z));) { yield* work(...n); yield; } }
  for (const _ of fill(x, z));
  for (const m of [roofM, realRoof]) if (m) m.side = THREE.DoubleSide;
  const around = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  return {
    group, get list() { return (list ??= [...chunks.values()].flatMap((c) => c.own ?? [])); }, sync,
    // where one is now; ms: for how long to go on building in this picture. H has to be that of the frame the houses are in
    update(x, z, ms = 2) {
      if (!job) { if (look-- > 0) return; sync(); const n = next(x, z); if (!n) { look = 30; return; } job = work(...n); }
      const t = performance.now(); do if (job.next().done) { job = null; look = 0; return; } while (performance.now() - t < ms);
    },
    // over into another frame of the ground: what is to be seen (M, Q: the change as a matrix and as a turn), and, if it is
    // the one that the houses are counted in from now on (home: from the last such one, as rows), their numbers, too
    carry(M, Q, home = null) {
      job = null; look = 0; for (const c of chunks.values()) for (const g of [c.up, c.extra]) if (g) { g.position.applyMatrix4(M); g.quaternion.premultiply(Q); g.updateMatrixWorld(true); }
      if (home) for (const c of chunks.values()) for (const o of [...(c.own ?? []), ...(c.real ?? [])]) { const d = home[1][0] * o.x + home[1][1] * o.y + home[1][2] * o.z + home[1][3] - o.y; o.y += d; o.eaves += d; o.top += d; if (o.low) o.low += d; if (o.posts) o.posts = null; }
    },
    setDay(d, mirror = 1) { for (const m of [wallM, realWall]) if (m) { const u = m.userData.u; u.uDay.value = d; if (u.uMirror) u.uMirror.value = mirror; } },
    // push a walker (radius r) out of the walls
    collide(v, r = 0.35) {
      for (const o of solid.get(key(Math.floor(v.x / CELL), Math.floor(v.z / CELL))) ?? []) if (v.y <= o.top && o.use !== USE.canopy) keepOut(v, o, r);
      for (const o of around(v.x, v.z)) {
        if (v.y > o.top || (o.real && o.of.real)) continue;
        const dx = v.x - o.x, dz = v.z - o.z, a = dx * o.c + dz * o.s, b = -dx * o.s + dz * o.c, A = o.l / 2 + r, B = o.w / 2 + r;
        if (Math.abs(a) >= A || Math.abs(b) >= B) continue;
        const ea = A - Math.abs(a), eb = B - Math.abs(b), na = ea < eb ? Math.sign(a || 1) * A : a, nb = ea < eb ? b : Math.sign(b || 1) * B;
        v.x = o.x + na * o.c - nb * o.s; v.z = o.z + na * o.s + nb * o.c;
      }
    },
    // the first wall that a ray meets within max metres: distance or null
    raycast(from, dir, max) {
      let best = null;
      const steps = Math.min(400, Math.ceil(max / 15)), seen = new Set();
      for (let n = 0; n <= steps && (best === null || n * 15 < best + 30); n++) {
        for (const o of around(from.x + dir.x * n * 15, from.z + dir.z * n * 15)) {
          if (seen.has(o) || (o.real && o.of.real)) continue; seen.add(o);
          const dx = from.x - o.x, dz = from.z - o.z, P = [dx * o.c + dz * o.s, from.y, -dx * o.s + dz * o.c], D = [dir.x * o.c + dir.z * o.s, dir.y, -dir.x * o.s + dir.z * o.c];
          const lo = [-o.l / 2, o.y, -o.w / 2], hi = [o.l / 2, o.eaves + o.rise / 2, o.w / 2];
          let t0 = 0, t1 = best ?? max;
          for (let i = 0; i < 3; i++) {
            const a = (lo[i] - P[i]) / D[i], b = (hi[i] - P[i]) / D[i];
            if (Number.isNaN(a) || Number.isNaN(b)) continue;
            t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
          }
          if (t0 <= t1 && t0 > 0 && t0 < max) best = t0;
        }
        for (const o of solid.get(key(Math.floor((from.x + dir.x * n * 15) / CELL), Math.floor((from.z + dir.z * n * 15) / CELL))) ?? []) {
          if (seen.has(o) || o.use === USE.canopy) continue; seen.add(o); const t = o.foot, X = from.x - o.x, Z = from.z - o.z;
          for (let k = 0; k < t.length; k += 4) {
            const ex = t[k + 2] - t[k], ez = t[k + 3] - t[k + 1], det = dir.x * ez - dir.z * ex; if (Math.abs(det) < 1e-9) continue; const px = t[k] - X, pz = t[k + 1] - Z, d = (px * ez - pz * ex) / det, f = (px * dir.z - pz * dir.x) / det, y = from.y + d * dir.y;
            if (f >= 0 && f <= 1 && d > 0 && d < (best ?? max) && y > o.low && y < (o.eaves + o.top) / 2) best = d;
          }
        }
      }
      return best;
    },
    // walls for the rover (car.js knows upright cylinders and boxes along the axes): a row of cylinders for each house
    solids(x, z, reach) {
      const out = [], seen = new Set();
      for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
        for (const o of grid.get(key(i, j)) ?? []) {
          if (seen.has(o)) continue; seen.add(o);
          o.posts ??= posts(o);
          for (const s of o.posts) if (Math.hypot(s.x - x, s.z - z) < reach + s.r) out.push(s);
        }
      }
      return out;
    },
    dispose() { for (const c of chunks.values()) for (const g of [c.up, c.extra]) if (g) clear(g, true); for (const g of Object.values(geo)) g.dispose(); for (const m of [wallM, roofM, realWall, realRoof]) m?.dispose(); },
  };
}
// v out of the outline of a surveyed house, and r away from its walls
export function keepOut(v, o, r) {
  const X = v.x - o.x, Z = v.z - o.z, t = o.foot; if (Math.hypot(X, Z) > o.r + r) return; let on = false, d = Infinity, px = 0, pz = 0, nx = 0, nz = 0;
  for (let k = 0; k < t.length; k += 4) {
    const ax = t[k], az = t[k + 1], ex = t[k + 2] - ax, ez = t[k + 3] - az; if (az > Z !== az + ez > Z && X < ex * (Z - az) / ez + ax) on = !on;
    const f = Math.max(0, Math.min(1, ((X - ax) * ex + (Z - az) * ez) / (ex * ex + ez * ez || 1))), qx = ax + f * ex, qz = az + f * ez, e = Math.hypot(X - qx, Z - qz); if (e < d) { d = e; px = qx; pz = qz; nx = -ez; nz = ex; }
  }
  if (!on && d >= r) return;
  // (exactly on the wall: outwards, which is to the right of its way round)
  if (d < 1e-6) { const l = Math.hypot(nx, nz) || 1; v.x = o.x + px + nx * r / l; v.z = o.z + pz + nz * r / l; return; }
  const l = d || 1, k = (on ? -1 : 1) * r / l; v.x = o.x + px + (X - px) * k; v.z = o.z + pz + (Z - pz) * k;
}
function posts(o) {
  const r = o.w / 2, n = Math.max(1, Math.ceil((o.l - o.w) / r) + 1), out = [];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? (i / (n - 1) - 0.5) * (o.l - o.w) : 0;
    out.push({ x: o.x + t * o.c, z: o.z + t * o.s, r, top: o.top, what: 'house', alive: () => true });
  }
  return out;
}
