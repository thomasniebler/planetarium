// The buildings of a real place, as boxes with roofs: footprint, direction and height come from the map (Overture Maps /
// OpenStreetMap; heights missing there are estimated from the size), colours, windows and roof pitch are made up.
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial, hash } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';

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
  return { walls, gable, ends, lid };
}

// at: from placeAt; H: height of the ground. Returns what surface.js and car.js need.
export function createTown({ at, H, low, cloudU = {}, seed = 1 }) {
  const group = new THREE.Group(), geo = shapes(), wallM = material('wall', low, null, cloudU), roofM = material('roof', low, null, cloudU);
  const reach = low ? 3500 : 12000, chunks = new Map(), grid = new Map(), list = [];
  for (const b of at.place.houses) {
    const x = b.x - at.ox, z = b.z - at.oz, d = Math.hypot(x, z);
    if (d > reach || d < 30) continue;
    // sheds and garages far away are not worth their triangles
    if (b.l * b.w < (low ? 90 : 50) && d > (low ? 1200 : 4500)) continue;
    const c = Math.cos(b.a), s = Math.sin(b.a);
    let lo = Infinity, hi = -Infinity;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const h = Math.max(at.water ?? -1e9, H(x + (u * b.l * c - v * b.w * s) / 2, z + (u * b.l * s + v * b.w * c) / 2)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const rise = b.kind === 1 ? 0 : Math.min(b.h * 0.55, b.w / 2 * (b.kind === 2 ? 1.5 : 0.85 + 0.25 * hash(Math.round(x), Math.round(z), seed)));
    const o = { x, z, l: b.l, w: b.w, c, s, y: lo - 0.5, eaves: (lo + hi) / 2 + b.h - rise, rise, kind: b.kind };
    o.top = o.eaves + rise; list.push(o);
    const k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(o);
    const r = Math.hypot(b.l, b.w) / 2;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const g = key(i, j); if (!grid.has(g)) grid.set(g, []); grid.get(g).push(o);
    }
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const add = (g, mat, own, set) => {
    if (!own.length) return;
    const m = new THREE.InstancedMesh(g, mat, own.length);
    own.forEach((o, i) => { set(o); q.setFromAxisAngle(up, -Math.atan2(o.s, o.c)); m.setMatrixAt(i, m4.compose(p, q, sc)); });
    m.computeBoundingSphere(); m.castShadow = m.receiveShadow = !low; group.add(m);
  };
  for (const own of chunks.values()) {
    add(geo.walls, wallM, own, (o) => { p.set(o.x, o.y, o.z); sc.set(o.l, o.eaves - o.y, o.w); });
    const pitched = own.filter((o) => o.rise > 0), over = low ? 0 : 0.7;            // eaves stick out a little
    add(geo.gable, roofM, pitched, (o) => { p.set(o.x, o.eaves - over * o.rise / o.w, o.z); sc.set(o.l + over, o.rise * (1 + over / o.w), o.w + over); });
    add(geo.ends, wallM, pitched, (o) => { p.set(o.x, o.eaves, o.z); sc.set(o.l, o.rise, o.w); });
    add(geo.lid, roofM, own.filter((o) => o.rise <= 0), (o) => { p.set(o.x, o.eaves, o.z); sc.set(o.l, 1, o.w); });
  }
  roofM.side = THREE.DoubleSide;
  const around = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  return {
    group, list,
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
