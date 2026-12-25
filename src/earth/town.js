// The buildings of a real place, as boxes with roofs: footprint, direction and height come from the map (Overture Maps /
// OpenStreetMap; heights missing there are estimated from the size), colours, windows and roof pitch are made up.
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial, hash } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { fineMaterial, findCores, sortOf, hipped, OLD, HOME, FLATS, DORMER, STACK } from './facade.js';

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
export function createTown({ at, H, low, cloudU = {}, seed = 1, walls = null, x = 0, z = 0 }) {
  const group = new THREE.Group(), geo = shapes(), [wallM, roofM] = ['wall', 'roof'].map((k) => (walls ? fineMaterial(k, cloudU, walls) : material(k, low, null, cloudU)));
  const reach = low ? 3500 : 9000, fine = low ? 1200 : 4500, trims = walls ? 700 : 0, chunks = new Map(), grid = new Map(), taken = new Set(); let list = [], job = null, look = 0;
  // the houses that are known by now, dealt out to the squares they stand in
  function take(id, houses) {
    if (taken.has(id)) return; taken.add(id); findCores(houses);
    for (const b of houses) {
      const X = b.x - at.ox, Z = b.z - at.oz, i = Math.floor(X / CHUNK), j = Math.floor(Z / CHUNK), k = `${i},${j}`; if (Math.hypot(X, Z) < 30) continue;
      if (!chunks.has(k)) chunks.set(k, { x: (i + 0.5) * CHUNK, z: (j + 0.5) * CHUNK, all: [], up: null, level: 0, extra: null });
      const c = chunks.get(k); c.all.push(b); if (c.up) c.level = 0;      // (more of them have arrived: once again)
    }
  }
  const sync = () => { take('', at.place.houses); for (const [k, l] of at.place.tiles) take(k, l); };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  // one square; level 1: without sheds and garages, which are not worth their triangles far away, 2: with them
  function* raise(c, level) {
    const own = []; let n = 0;
    for (const b of c.all) {
      if (level < 2 && b.l * b.w < (low ? 90 : 50)) continue; if (++n % 60 === 0) yield;
      const x = b.x - at.ox, z = b.z - at.oz, c = Math.cos(b.a), s = Math.sin(b.a);
      let lo = Infinity, hi = -Infinity;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const h = Math.max(at.water ?? -1e9, H(x + (u * b.l * c - v * b.w * s) / 2, z + (u * b.l * s + v * b.w * c) / 2)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const rise = b.kind === 1 ? 0 : Math.min(b.h * 0.55, b.w / 2 * (b.kind === 2 ? 1.5 : 0.85 + 0.25 * hash(Math.round(b.x), Math.round(b.z), seed)));
      const o = { x, z, l: b.l, w: b.w, c, s, y: lo - 0.5, eaves: (lo + hi) / 2 + b.h - rise, rise, kind: b.kind };
      o.top = o.eaves + rise; if (walls) { o.id = hash(Math.round(b.x), Math.round(b.z), seed + 1); o.sort = sortOf(b); o.foot = (hi - lo) / 2 + 0.5; o.hip = rise > 0 && hipped(b, o.sort, seed); } own.push(o);
    }
    yield; const holder = new THREE.Group(), add = adder(holder);
    add(geo.walls, wallM, own, (o) => { p.set(o.x, o.y, o.z); sc.set(o.l, o.eaves - o.y, o.w); });
    const all = own.filter((o) => o.rise > 0), pitched = all.filter((o) => !o.hip), hips = all.filter((o) => o.hip), over = low ? 0 : 0.7;            // eaves stick out a little
    add(geo.gable, roofM, pitched, (o) => { p.set(o.x, o.eaves - over * o.rise / o.w, o.z); sc.set(o.l + over, o.rise * (1 + over / o.w), o.w + over); });
    add(geo.ends, wallM, pitched, (o) => { p.set(o.x, o.eaves, o.z); sc.set(o.l, o.rise, o.w); }, 10);
    if (hips.length) {
      const y = (o) => o.eaves - over * o.rise / o.w, h = (o) => o.rise * (1 + over / o.w), W = (o) => o.w + over, L = (o) => o.l - o.w;      // (L: of the ridge)
      add(geo.gable, roofM, hips, (o) => { p.set(o.x, y(o), o.z); sc.set(L(o), h(o), W(o)); });
      for (const k of [1, -1]) add(geo.hip, roofM, hips, (o) => { p.set(o.x + k * o.c * L(o) / 2, y(o), o.z + k * o.s * L(o) / 2); sc.set(W(o) / 2, h(o), W(o)); }, 0, k < 0 ? Math.PI : 0);
    }
    add(geo.lid, roofM, own.filter((o) => o.rise <= 0), (o) => { p.set(o.x, o.eaves, o.z); sc.set(o.l, 1, o.w); });
    fell(c); c.up = holder; c.own = own; c.level = level; group.add(holder); list = null;
    for (const o of own) eachCell(o, (g) => { if (!grid.has(g)) grid.set(g, []); grid.get(g).push(o); });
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
    const holder = new THREE.Group(), add = adder(holder), stacks = [], dormers = [];
    for (const o of c.own) {
      if (o.rise < 1.6 || (o.sort !== OLD && o.sort !== HOME && o.sort !== FLATS)) continue; const r = (k) => hash(k, Math.round(o.id * 1e6), seed + 9), ridge = (o.hip ? o.l - o.w : o.l) - 1.6, steep = o.rise / (o.w / 2);
      if (r(1) < 0.8) for (let k = 0; k < (o.l > 16 ? 2 : 1); k++) stacks.push({ ...o, sort: STACK, u: (r(2 + k) - 0.5) * Math.max(0, ridge), v: (r(4 + k) < 0.5 ? -1 : 1) * Math.min(0.8, o.w * 0.1), a: 0.45 + 0.25 * r(6) });
      const front = 0.9, high = 1.35, room = o.rise - front - high - 0.9; if (room < 0 || ridge < 2 || steep < 0.65 || r(7) > (o.sort === OLD ? 0.6 : 0.3)) continue;
      const n = Math.max(1, Math.min(6, Math.floor(ridge / (o.sort === OLD ? 3.4 : 4.6)))), both = r(8) < 0.6;
      for (let k = 0; k < n; k++) for (const e of both ? [1, -1] : [r(9) < 0.5 ? 1 : -1]) dormers.push({ ...o, sort: DORMER, u: ((k + 0.5) / n - 0.5) * ridge, e, front, high, deep: (high + 0.5) / steep, out: o.w / 2 - front / steep, wide: 1.25 + 0.4 * r(10) });
    }
    yield; const at = (o, u, v, y) => p.set(o.x + u * o.c - v * o.s, y, o.z + u * o.s + v * o.c);
    add(geo.walls, wallM, stacks, (o) => { const y = o.eaves + o.rise * 0.55; at(o, o.u, o.v, y); sc.set(o.a, o.top + 0.75 - y, o.a); });
    add(geo.lid, roofM, stacks, (o) => { at(o, o.u, o.v, o.top + 0.75); sc.set(o.a + 0.1, 1, o.a + 0.1); });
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
  const clear = (g) => g.traverse((m) => { if (m.isInstancedMesh) { m.dispose(); if (walls) m.geometry.dispose(); } });
  function eachCell(o, f) {
    const r = Math.hypot(o.l, o.w) / 2;
    for (let i = Math.floor((o.x - r) / CELL); i <= Math.floor((o.x + r) / CELL); i++) for (let j = Math.floor((o.z - r) / CELL); j <= Math.floor((o.z + r) / CELL); j++) f(key(i, j));
  }
  function fell(c) {
    if (!c.up) return; c.up.removeFromParent(); clear(c.up); bare(c);
    for (const o of c.own) eachCell(o, (g) => { const l = grid.get(g), i = l ? l.indexOf(o) : -1; if (i >= 0) { l[i] = l.at(-1); l.pop(); if (!l.length) grid.delete(g); } });
    c.up = c.own = null; c.level = 0; list = null;
  }
  const work = (c, level) => (level === 3 ? furnish(c) : raise(c, level));
  // the square that is missing most, from (x, z): [square, level]
  function next(x, z) {
    let best = null, d = Infinity;
    for (const c of chunks.values()) {
      const e = Math.max(0, Math.hypot(c.x - x, c.z - z) - 0.7 * CHUNK), want = e < fine ? 2 : e < reach ? 1 : 0;
      if (c.up && e > reach + 1500) { fell(c); continue; }
      if (want > c.level && e < d) { d = e; best = [c, want]; }
      if (e > 2 * trims) bare(c); else if (c.level === 2 && !c.extra && e < trims && e < d) { d = e; best = [c, 3]; }
    }
    return best;
  }
  function* fill(x, z) { sync(); for (let n; (n = next(x, z));) { yield* work(...n); yield; } }
  for (const _ of fill(x, z));
  roofM.side = THREE.DoubleSide;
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
      if (home) for (const c of chunks.values()) for (const o of c.own ?? []) { const d = home[1][0] * o.x + home[1][1] * o.y + home[1][2] * o.z + home[1][3] - o.y; o.y += d; o.eaves += d; o.top += d; if (o.posts) o.posts = null; }
    },
    setDay(d) { wallM.userData.u.uDay.value = d; },
    // push a walker (radius r) out of the walls
    collide(v, r = 0.35) {
      for (const o of around(v.x, v.z)) {
        if (v.y > o.top) continue;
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
          if (seen.has(o)) continue; seen.add(o);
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
    dispose() { for (const g of Object.values(geo)) g.dispose(); wallM.dispose(); roofM.dispose(); },
  };
}
function posts(o) {
  const r = o.w / 2, n = Math.max(1, Math.ceil((o.l - o.w) / r) + 1), out = [];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? (i / (n - 1) - 0.5) * (o.l - o.w) : 0;
    out.push({ x: o.x + t * o.c, z: o.z + t * o.s, r, top: o.top, what: 'house', alive: () => true });
  }
  return out;
}
