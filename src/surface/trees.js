// Trees for normal quality: a trunk that branches and branches again, and leaves on alpha-tested cards showing photographs
// of twigs. Every species exists twice, in full for the trees near the walker and with few, large cards for the rest,
// so that whole forests can stand on the hills. (LOW keeps the simple shapes of vegetation.js.)
import * as THREE from 'three';
import { rng, fbm, patchMaterial, GLSL_NOISE } from './noise.js';
import { ALBEDO, natural } from './terrain.js';
import { CLOUD_GLSL } from './clouds.js';
import { ZONES } from './zones.js';
import { SPECIES, lowTrees } from './vegetation.js';
import { createCells } from './travel.js';
import { handOver } from '../common/gfx.js';

const NEAR = 95;           // m up to which trees are drawn in full

// ---- twigs and bark: photographs, built by tools/surface/build-foliage.py --------------------------------------------
// Eight fields of 512 x 1024. Their colours are relative to their mean, so the vertices' colour is what a leaf gets.
let atlas = null;
function foliage() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = c.height = 4;      // see-through until the picture is here
  atlas = new THREE.Texture(c);
  Object.assign(atlas, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4 });
  atlas.needsUpdate = true;
  new THREE.ImageLoader().load(`${import.meta.env?.BASE_URL ?? '/'}surface/foliage.webp`, (img) => { atlas.dispose(); atlas.image = img; handOver(atlas); atlas.needsUpdate = true; });
  return atlas;
}
const FIELD = { oak: [0, 0.5], ash: [0.25, 0.5], aspen: [0.5, 0.5], needle: [0.75, 0.5], barkOak: [0, 0], barkPine: [0.25, 0], barkBirch: [0.5, 0], frond: [0.75, 0] };

// ---- building -------------------------------------------------------------------------------------------------------
export class Builder {
  constructor() { this.a = { position: [], normal: [], uv: [], color: [], sway: [], glow: [] }; this.idx = []; }
  get n() { return this.a.position.length / 3; }
  vert(p, n, uv, c, sway, glow = 0) { const a = this.a; a.position.push(p.x, p.y, p.z); a.normal.push(n.x, n.y, n.z); a.uv.push(uv[0], uv[1]); a.color.push(c.r, c.g, c.b); a.sway.push(sway); a.glow.push(glow); }
  // a tapering limb along points; radii per point
  limb(pts, rad, segs, color, H, field = 'barkOak') {
    const [u0, v0] = FIELD[field];
    const base = this.n, t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
    let v = 0;
    pts.forEach((q, i) => {
      t.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
      u.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize(); w.crossVectors(t, u);
      if (i) v += q.distanceTo(pts[i - 1]);
      for (let k = 0; k <= segs; k++) {
        const a = k / segs * Math.PI * 2; n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
        this.vert(p.copy(q).addScaledVector(n, rad[i]), n, [u0 + 0.004 + 0.242 * k / segs, v0 + 0.03 + 0.46 * Math.abs(((v * 0.8 + 1) % 2) - 1)], color, 0.1 * Math.pow(Math.max(0, q.y / H), 2));
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < segs; k++) { const a = base + i * (segs + 1) + k, b = a + segs + 1; this.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  // a card that starts at p and runs along dir, side is its width; bend makes it hang down
  card(p, dir, side, L, W, field, color, nrm, sway, bend = 0, segs = 1) {
    const base = this.n, [u0, v0] = FIELD[field], q = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) for (const s of [-1, 1]) {
      const t = i / segs; q.copy(p).addScaledVector(dir, L * t).addScaledVector(side, s * W / 2); q.y -= bend * L * t * t;
      nrm(q, n); this.vert(q, n, [u0 + 0.125 + s * 0.12, v0 + 0.004 + t * 0.49], color, sway * (0.4 + 0.6 * t));
    }
    for (let i = 0; i < segs; i++) { const a = base + 2 * i; this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    for (const [k, v] of Object.entries(this.a)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, k === 'uv' ? 2 : k === 'sway' || k === 'glow' ? 1 : 3));
    g.setIndex(this.idx);
    return g;
  }
}
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const dirOf = (az, el) => V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));

// Each returns { near, far (geometries), crownY, crownR, height }: crown and clear trunk height in m, for aiming.
// A tree with a crown: limbs curve upwards from the trunk, branches leave them on both sides, twigs sit on the branches.
// o: H height range, clear trunk and spread as shares of it, rise of the limbs, r trunk radius, full = where it is widest
function crowned(seed, leafC, o) {
  const make = (far) => {
    const R = rng(seed), b = new Builder(), H = o.H[0] + R() * (o.H[1] - o.H[0]), r0 = H * o.r, wood = new THREE.Color(...o.wood), tips = [];
    const wob = [R() - 0.5, R() - 0.5, R() * 6, R() * 6], axis = (t) => V(H * 0.05 * (wob[0] * t + 0.35 * Math.sin(t * 7 + wob[2]) * t), H * t, H * 0.05 * (wob[1] * t + 0.35 * Math.sin(t * 6 + wob[3]) * t));
    const N = far ? 4 : 11, trunk = [], rad = [];
    for (let i = 0; i <= N; i++) { const t = i / N * 0.93; trunk.push(axis(t)); rad.push(r0 * (Math.pow(1 - t, 0.9) + 0.04 + 0.7 * Math.exp(-t * H * 2.2))); }
    b.limb(trunk, rad, far ? 5 : 14, wood, H, o.bark);
    const limbs = 15, prof = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0.06, t < o.full ? 0.5 * t / o.full : 0.5 + 0.5 * (t - o.full) / (1 - o.full)))), 0.7);
    for (let i = 0; i < limbs; i++) {
      const k = i / (limbs - 1), t = o.clear + (0.88 - o.clear) * k, az = i * 2.4 + R() * 0.9, L = H * o.spread * (0.35 + 0.65 * prof(0.2 + 0.8 * k)) * (0.8 + 0.4 * R()), pts = [axis(t)], az2 = az + (R() - 0.5) * 0.9;
      const el0 = o.rise * 0.6 + 0.5 * k + (R() - 0.5) * 0.25, rr = r0 * (0.5 - 0.3 * k);
      for (let q = 1; q <= 4; q++) pts.push(pts[q - 1].clone().addScaledVector(dirOf(az + (az2 - az) * q / 4 + (R() - 0.5) * 0.3, el0 + o.rise * 0.35 * q * 0.6 + (R() - 0.5) * 0.2), L / 4));
      const along = (s) => { const f = Math.min(3.999, s * 4), j = Math.floor(f); return pts[j].clone().lerp(pts[j + 1], f - j); };
      if (!far) b.limb(pts, [rr, rr * 0.75, rr * 0.52, rr * 0.32, rr * 0.08], 6, wood, H, o.bark);
      tips.push(pts[4]);
      for (let q = 0; q < 7; q++) {
        const s = 0.28 + 0.1 * q + R() * 0.06, from = along(s), l = L * (0.5 - 0.3 * s) * (0.75 + 0.5 * R()), a2 = az2 + (q % 2 ? 1 : -1) * (0.7 + 0.5 * R()), e2 = el0 + 0.15 + (R() - 0.35) * 0.9;
        const mid = from.clone().addScaledVector(dirOf(a2, e2), l * 0.55), end = mid.clone().addScaledVector(dirOf(a2 + (R() - 0.5) * 0.6, e2 + 0.2), l * 0.45);
        if (!far) b.limb([from, mid, end], [rr * 0.3 * (1.2 - s), rr * 0.17 * (1.2 - s), rr * 0.04], 4, wood, H, o.bark);
        tips.push(end, mid.clone().lerp(end, 0.4), from.clone().lerp(mid, 0.7));
      }
    }
    tips.push(axis(0.95), axis(0.9), axis(0.86));
    // the crown shades as one body: normals away from its middle, darker inside and underneath
    const cy = H * (o.clear + (1 - o.clear) * 0.5), c = axis(cy / H), cr = V(H * o.spread * 0.95, H * (1 - o.clear) * 0.55, H * o.spread * 0.95);
    const nrm = (q, n) => n.copy(q).sub(c).divide(cr).add(V(0, 0.22, 0)).normalize(), col = new THREE.Color(), out = V(0, 0, 0), side = V(0, 0, 0);
    tips.forEach((p, i) => {
      for (let k = 0; k < (far ? (i % 4 ? 0 : 1) : 3); k++) {
        out.copy(p).sub(c).divide(cr); const deep = Math.min(1.1, out.length());
        const d = out.clone().normalize().multiplyScalar(0.8).add(V(R() - 0.5, R() - 0.42, R() - 0.5).multiplyScalar(1.9)).normalize();
        side.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(d).normalize();
        const L = (far ? 2.9 : 1.35) * (0.75 + 0.5 * R()), k2 = (0.28 + 0.68 * deep * deep + 0.18 * out.y) * (0.78 + 0.44 * R());
        b.card(p.clone().addScaledVector(d, -L * 0.25), d, side, L, L * (far ? 0.95 : 0.6), o.field, col.copy(leafC).offsetHSL((R() - 0.5) * 0.03, 0, 0).multiplyScalar(k2), nrm, 0.3, 0.16);
      }
    });
    return { geo: b.geo(), H };
  };
  const n = make(false), f = make(true);
  return { near: n.geo, far: f.geo, crownY: n.H * 0.6, crownR: n.H * o.spread, height: n.H * 0.5 };
}
const KINDS = {
  oak: (seed, leafC) => crowned(seed, leafC, { H: [11, 16], clear: 0.2, spread: 0.44, rise: 0.2, field: 'oak', bark: 'barkOak', wood: [0.3, 0.25, 0.2], r: 0.026, full: 0.55 }),
  ash: (seed, leafC) => crowned(seed, leafC.clone().offsetHSL(-0.012, 0, 0.012), { H: [13, 19], clear: 0.26, spread: 0.3, rise: 0.5, field: 'ash', bark: 'barkOak', wood: [0.36, 0.33, 0.29], r: 0.018, full: 0.45 }),
  birch: (seed, leafC) => crowned(seed, leafC.clone().offsetHSL(-0.02, -0.03, 0.025), { H: [11, 16], clear: 0.24, spread: 0.2, rise: 0.75, field: 'aspen', bark: 'barkBirch', wood: [1.25, 1.22, 1.15], r: 0.011, full: 0.4 }),
  conifer(seed, leafC) {
    const make = (far) => {
      const R = rng(seed), b = new Builder(), H = 14 + R() * 9, r0 = H * 0.013, W = H * (0.15 + 0.06 * R()), col = new THREE.Color(), wood = new THREE.Color(0.34, 0.27, 0.22);
      b.limb([0, 0.02, 0.5, 0.98].map((t) => V(0, H * t, 0)), [r0 * 1.6, r0 * 1.1, r0 * 0.6, r0 * 0.05], far ? 4 : 10, wood, H, 'barkPine');
      const dark = leafC.clone().multiplyScalar(0.5).lerp(new THREE.Color(0.025, 0.055, 0.035), 0.35), rows = far ? 17 : 34, c = new THREE.Color();
      for (let i = 0; i < rows; i++) {
        const t = (i + 0.5) / rows, y = H * (0.07 + 0.91 * t), L = W * Math.pow(1 - t, 0.8) * (0.75 + 0.45 * R()) + 0.3, m = far ? 4 : 8 - Math.floor(t * 4);
        for (let k = 0; k < m; k++) {
          const az = k / m * 6.283 + i * 1.9 + R() * 0.7, el = -0.22 + 0.95 * t * t, d = dirOf(az, el), roll = (R() - 0.5) * 0.7, side = V(-Math.sin(az), roll, Math.cos(az)).normalize();
          const len = L * (0.7 + 0.45 * R()), nrm = (q, n) => { const r = Math.hypot(q.x, q.z) / (L + 0.1); n.set(q.x / (L + 0.1), 0.5 + 0.4 * r, q.z / (L + 0.1)).normalize(); };
          c.copy(dark).offsetHSL((R() - 0.5) * 0.02, 0, 0).multiplyScalar(0.7 + 0.6 * R());
          b.card(V(0, y, 0), d, side, len, len * (far ? 0.95 : 0.62), 'needle', c, nrm, 0.12 + 0.25 * t * t, 0.24, far ? 1 : 2);
          if (!far && len > 1) for (const s of [-1, 1]) {        // smaller shoots left and right of it
            const p = d.clone().multiplyScalar(len * 0.36); p.y += y - 0.03 * len;
            b.card(p, dirOf(az + s * (0.55 + 0.2 * R()), el - 0.08), side, len * 0.55, len * 0.36, 'needle', col.copy(c).multiplyScalar(1.12), nrm, 0.2, 0.2);
          }
        }
      }
      const up = (q, n) => n.set(q.x, 0.6, q.z).normalize();
      for (let k = 0; k < 3; k++) b.card(V(0, H * 0.93, 0), V(0, 1, 0), dirOf(k * 1.05, 0), H * 0.08, H * 0.03, 'needle', dark, up, 0.3);
      return { geo: b.geo(), H };
    };
    const n = make(false), f = make(true);
    return { near: n.geo, far: f.geo, crownY: n.H * 0.45, crownR: n.H * 0.22, height: n.H * 0.4 };
  },
  bush(seed, leafC) {
    const make = (far) => {
      const R = rng(seed), b = new Builder(), c = V(0, 0.5, 0), col = new THREE.Color(), wood = new THREE.Color(0.26, 0.2, 0.15), nrm = (q, n) => n.copy(q).sub(c).add(V(0, 0.3, 0)).normalize();
      for (let i = 0; i < (far ? 16 : 150); i++) {
        const az = R() * 6.283, el = 0.05 + R() * 1.35, d = dirOf(az, el), side = V(R() - 0.5, R() - 0.5, R() - 0.5).cross(d).normalize(), L = (far ? 1.35 : 0.7) * (0.6 + 0.7 * R()), s = 0.1 + 0.75 * Math.sqrt(R());
        b.card(d.clone().multiplyScalar(s).add(V(0, 0.05, 0)), d.add(V(R() - 0.5, R() * 0.6, R() - 0.5).multiplyScalar(0.8)).normalize(), side, L, L * (far ? 0.9 : 0.55), i % 3 ? 'ash' : 'oak', col.copy(leafC).multiplyScalar((0.3 + 0.75 * s) * (0.75 + 0.4 * R())), nrm, 0.2, 0.15);
      }
      if (!far) for (let i = 0; i < 9; i++) b.limb([V(0, 0, 0), dirOf(i * 0.8, 0.8 + 0.3 * R()).multiplyScalar(0.85)], [0.025, 0.006], 4, wood, 2);
      return b.geo();
    };
    return { near: make(false), far: make(true), crownY: 0.6, crownR: 1.0, height: 0.4 };
  },
  palm(seed, leafC) {
    const make = (far) => {
      const R = rng(seed), b = new Builder(), H = 6.5 + R() * 4.5, lean = 0.12 + R() * 0.2, pts = [], rad = [], wood = new THREE.Color(0.42, 0.36, 0.3);
      for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(V(lean * H * t * t, H * t, 0)); rad.push(0.17 * (1 - 0.4 * t) * (i % 2 ? 1.05 : 0.97) + (i ? 0 : 0.12)); }
      b.limb(far ? pts.filter((_, i) => i % 4 === 0) : pts, far ? rad.filter((_, i) => i % 4 === 0) : rad, far ? 5 : 12, wood, H, 'barkPine');
      const top = pts[16], col = new THREE.Color(), nrm = (q, n) => n.set((q.x - top.x) * 0.25, 1, q.z * 0.25).normalize(), m = far ? 14 : 34;
      for (let i = 0; i < m; i++) {
        const ring = i / m, az = i * 2.4 + R() * 0.3, el = 1.2 - 1.75 * ring + R() * 0.25, d = dirOf(az, el), L = 3.0 + R() * 1.3;
        for (const tilt of [-0.55, 0.55]) {   // folded along the rib
          const side = V(-Math.sin(az), tilt, Math.cos(az)).normalize();
          b.card(top.clone(), d, side, L, 1.3, 'frond', col.copy(leafC).multiplyScalar((1.1 - 0.5 * ring) * (0.75 + 0.35 * R())).lerp(new THREE.Color(0.26, 0.19, 0.09), ring > 0.86 ? 0.85 : 0.1 * R()), nrm, 0.45, 0.45 + 0.4 * (1 - Math.abs(el)), far ? 2 : 7);
          if (far) break;
        }
      }
      if (!far) for (let i = 0; i < 6; i++) { const c = new THREE.SphereGeometry(0.13, 7, 5), q = c.attributes.position, o = dirOf(i * 1.05, -0.5).multiplyScalar(0.24).add(top), base = b.n, sp = new THREE.Vector3(), sn = new THREE.Vector3(); for (let k = 0; k < q.count; k++) { sp.fromBufferAttribute(q, k); sn.copy(sp).normalize(); b.vert(sp.add(o), sn, [0.62, 0.01], new THREE.Color(0.3, 0.22, 0.1), 0.3); } b.idx.push(...[...c.index.array].map((v) => v + base)); }
      return { geo: b.geo(), H, lean };
    };
    const n = make(false), f = make(true);
    return { near: n.geo, far: f.geo, crownY: n.H, crownR: 2.4, height: n.H };
  },
  lantern(seed, leafC, bark) {
    const g = SPECIES.lantern(rng(seed), false, leafC, bark), n = g.geo.attributes.position.count;
    g.geo.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: 2 * n }, (_, i) => (i % 2 ? 0.01 : 0.62)), 2));
    return { near: g.geo, far: g.geo, crownY: g.crownY, crownR: g.crownR, height: g.height };
  },
};

export function forestMaterial(windK, ground, cloudU) {
  const map = foliage();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.42, side: THREE.DoubleSide });
  const u = { uTime: { value: 0 }, uWindK: { value: windK }, uSunCol: ground.uSunCol, uSunDirW: ground.uSunDirW, ...cloudU };
  mat.userData.u = u;
  patchMaterial(mat, 'forest', {
    uniforms: u,
    vertexPars: 'attribute float sway; attribute float glow; varying float vGlow; varying vec3 vWP; uniform float uTime, uWindK;',
    vertexBegin: `
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
      #endif
      float ph = uTime * 1.1 + ip.x * 0.045 + ip.z * 0.061, gust = 0.6 + 0.4 * sin(uTime * 0.23 + ip.x * 0.004);
      transformed.x += sway * (sin(ph) * 0.6 + sin(ph * 2.3 + 1.0) * 0.25) * uWindK * gust;
      transformed.z += sway * sin(ph * 0.8 + 2.0) * 0.4 * uWindK * gust;
      transformed += objectNormal * sway * 0.06 * sin(uTime * 5.0 + position.x * 3.0 + position.y * 2.0) * uWindK;
      vGlow = glow;`,
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `${GLSL_NOISE}${CLOUD_GLSL} varying float vGlow; varying vec3 vWP; uniform vec3 uSunCol, uSunDirW;`,
    // small pictures of the cards lose coverage: make up for it, or distant crowns would thin out
    fragColor: `
      vec2 tdx = dFdx(vMapUv) * 2048.0, tdy = dFdy(vMapUv) * 2048.0;
      diffuseColor.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
      float isLeaf = max(step(0.5, vMapUv.y), step(0.75, vMapUv.x)), sunVis = cloudSun(vWP);`,
    fragNormal: `if (isLeaf > 0.5) normal = normalize(vNormal);
      else normal = sbump(-vViewPosition, normal, dot(sampledDiffuseColor.rgb, vec3(0.03)));`,
    fragEmissive: `
      vec3 toEye = normalize(cameraPosition - vWP), through = mix(uSunCol, vec3(dot(uSunCol, vec3(0.2126, 0.7152, 0.0722))), 0.6);      // a leaf lets green through, also in red light
      totalEmissiveRadiance += diffuseColor.rgb * (vGlow * 2.5 + isLeaf * vec3(1.1, 1.0, 0.4) * through * sunVis * (0.09 + 0.3 * pow(max(dot(-toEye, uSunDirW), 0.0), 3.0)));`,
    sunVis: 'sunVis',
  });
  return mat;
}

// Same interface as createTrees in vegetation.js. ground: the terrain's uniforms (sun); shade(x, z): sun not blocked
// The woods go on for ever: they are dealt out in squares all over the planet (createCells in travel.js) and worked out
// around the walker, always the same ones. planted(x, z, reach): trees that a map knows, [{ x, z, name, high: m or 0, scale, seed, far: m up to which it is drawn }]. low: the simple trees of vegetation.js, fewer and not so far.
const CELL = 240;
export function createForest({ spec, hf, placeOk, count, windK, ground, cloudU, shade = () => 1, woods = null, planted = null, low = false, at = [0, 0] }) {
  const isOcean = spec.kind === 'ocean', k0 = ALBEDO.terran, REACH = low ? 620 : 1560, squares = createCells(hf, CELL), seed = (hf.field.p.seed | 0) % 100000, R = rng(seed + 41);
  const g = new THREE.Color().fromArray(natural(isOcean ? spec.colors.ground2 : spec.colors.ground)), hsl = g.getHSL({});
  const leaf = new THREE.Color().setHSL(hsl.h, Math.min(0.8, hsl.s), Math.max(0.06, hsl.l * 0.72) * k0 * 1.5);
  if (spec.place?.place.houses.length && !low) leaf.multiply(new THREE.Color(0.72, 1, 0.72));
  const bark = new THREE.Color(0.2, 0.15, 0.11).lerp(new THREE.Color().fromArray(spec.colors.ground2), 0.15);
  let kinds; const zone = isOcean || low ? null : ZONES[spec.site?.zone]?.trees;
  if (isOcean) kinds = [['palm', 0.4], ['palm', 0.35], ['palm', 0.25], ['bush', 0.8]];
  else if (spec.real === false) kinds = [['lantern', 0.16], ...(R() < 0.5 ? [['oak', 0.35], ['ash', 0.3]] : [['conifer', 0.35], ['conifer', 0.3]]), ['bush', 0.4]];
  else if (zone) kinds = zone.kinds;
  else if (spec.place?.place.houses.length) kinds = [['oak', 0.3], ['ash', 0.27], ['birch', 0.13], ['conifer', 0.2], ['bush', 0.55]];       // Franconia: mostly broad-leaved
  else kinds = [['oak', 0.2], ['ash', 0.17], ['birch', 0.13], ['conifer', 0.25], ['conifer', 0.25], ['bush', 0.45]];
  const simple = low ? lowTrees(spec, R, seed, windK) : null; if (low) kinds = simple.kinds;
  const mat = low ? simple.mat : forestMaterial(windK, ground, cloudU);
  const total = kinds.reduce((a, k) => a + k[1], 0), list = [], meshes = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
  const built = kinds.map(([name, w], k) => {
    const s = low ? simple.build(name, k) : KINDS[name](seed * 31 + k * 977, leaf.clone().offsetHSL((k - 2) * 0.006, 0, 0), bark), cap = Math.ceil(count * w / total * 2.2);
    const pair = [s.near, s.far].map((geo, far) => {
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * cap), 3);
      m.castShadow = !far && !low; m.receiveShadow = !low; m.frustumCulled = false; m.count = 0; meshes.push(m);
      return m;
    });
    return { name, w: w / total, s, pair, cap };
  });
  // a tree that a map knows; one of the kinds that grow here
  function known(t, r) {
    const b = built.find((k) => k.name === t.name) ?? built[0], y = placeOk(t.x, t.z, true); if (y === null) return null; const sc = t.high ? Math.min(1.6, t.high / tall(b)) : t.scale * (0.85 + 0.3 * r()), c = (0.8 + 0.3 * r()) * (0.4 + 0.6 * shade(t.x, t.z)), warm = r();
    q.setFromAxisAngle(up, r() * Math.PI * 2); m4.compose(V(t.x, y - 0.1 * sc, t.z), q, V(sc, sc * (0.92 + r() * 0.16), sc));
    return { x: t.x, z: t.z, y, b, h: b.s.height * sc, cy: y + b.s.crownY * sc, cs: b.s.crownR * sc * 0.6, alive: true, far: t.far ?? Infinity, d: r(), m: m4.toArray(), c: [c * (0.9 + 0.22 * warm), c, c * (1.02 - 0.12 * warm)] };
  }
  const tall = (b) => { b.s.near.boundingBox ?? b.s.near.computeBoundingBox(); return b.s.near.boundingBox.max.y; };
  // one tree of kind b, or null where it does not grow; r: its own dice; X, Z, f: where it is on the planet (its cube face)
  function plant(b, x, z, r, X, Z, f) {
    const { name, s } = b;
    // woods with clearings, conifers rather on one side of them, a few trees on their own
    const wooded = woods?.(x, z, name) ?? null;               // (where a map knows)
    if (wooded !== null) { if (r() > wooded) return null; }
    else if (!isOcean) {
      const s = seed + f * 1009;
      const wood = fbm(X / 300, Z / 300, s + 77, 3) + (name === 'conifer' ? 0.12 : -0.02) * Math.sign(fbm(X / 700, Z / 700, s + 5, 2));
      if (wood < -0.02 + 0.12 * r() && r() > 0.035) return null;
    }
    const y = placeOk(x, z);
    if (y === null) return null;
    const sc = name === 'bush' ? 0.5 + r() * 1.1 : 0.45 + 0.7 * Math.sqrt(r()), c = (0.8 + 0.4 * r()) * (0.4 + 0.6 * shade(x, z)), warm = r();
    q.setFromAxisAngle(up, r() * Math.PI * 2);
    m4.compose(V(x, y - 0.12 * sc, z), q, V(sc, sc * (0.9 + r() * 0.25), sc));
    return { x, z, y, b, h: s.height * sc, cy: y + s.crownY * sc, cs: s.crownR * sc * 0.6, alive: true, d: r(), m: m4.toArray(), c: [c * (0.9 + 0.22 * warm), c, c * (1.02 - 0.12 * warm)] };
  }
  const cells = new Map(), gone = new Set(), per = count * CELL * CELL / (Math.PI * REACH * REACH) * 2.2 * (zone?.much ?? 1);   // (more than half of the tries fail)
  const wet = (c) => { for (let a = 0.1; a < 1; a += 0.27) for (let b = 0.1; b < 1; b += 0.27) { const q = squares.spot(c, a, b); if (q && hf.H(q[0], q[1], 20) > hf.waterAt(q[0], q[1]) - 3) return false; } return true; };
  function fill(c) {
    const r = rng((seed * 7919 + c.i * 92821 + c.j * 68917 + c.f * 15485863) | 0), own = [], much = per * squares.share(c);
    if (!isOcean || !wet(c)) built.forEach((b, k) => {
      for (let n = 0, m = Math.floor(much * b.w + r()); n < m; n++) {
        const q = squares.spot(c, r(), r()), t = q && plant(b, q[0], q[1], r, q[2], q[3], c.f);
        if (t && !gone.has(t.id = `${c.id},${k},${n}`)) own.push(t);
      }
    });
    if (planted) planted(c.x, c.z, CELL * 0.75).forEach((p) => { if (!squares.holds(c, p.x, p.z)) return; const t = known(p, rng(p.seed)); if (t && !gone.has(t.id = `p${p.seed}`)) own.push(t); });
    cells.set(c.id, { x: c.x, z: c.z, own });
  }
  // squares still missing around (x, z), nearest first
  const missing = (x, z) => squares.near(x, z, REACH).filter((c) => !cells.has(c.id));
  for (const c of missing(...at)) fill(c);
  const move = (o, m) => { const { x, z } = o, y = o.y ?? 0; o.px = x; o.pz = z; o.x = m[0][0] * x + m[0][1] * y + m[0][2] * z + m[0][3]; o.z = m[2][0] * x + m[2][1] * y + m[2][2] * z + m[2][3]; };
  let fresh = false, [bx, bz] = at, share = 1, todo = [];
  function sort(x, z) {       // which trees are near enough to be drawn in full
    bx = x; bz = z; list.length = 0;
    for (const { pair } of built) pair[0].count = pair[1].count = 0;
    for (const { own } of cells.values()) for (const t of own) {
      if (!t.alive) continue;
      list.push(t);
      const r = Math.hypot(t.x - x, t.z - z), m = t.b.pair[r < NEAR ? 0 : 1];
      if (m.count >= t.b.cap || (r >= NEAR && (t.d > share || r > t.far))) continue;
      const i = m.count++;
      m.instanceMatrix.array.set(t.m, 16 * i); m.instanceColor.array.set(t.c, 3 * i);
    }
    for (const m of meshes) for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; }
  }
  sort(bx, bz);
  return {
    meshes, list, mat, leaf,
    // over into another frame (carry in travel.js)
    carry(m) {
      for (const c of cells.values()) {
        move(c, m); for (const t of c.own) { const y = t.y; move(t, m); t.y = m[1][0] * t.px + m[1][1] * y + m[1][2] * t.pz + m[1][3]; t.cy += t.y - y; t.m[12] = t.x; t.m[13] += t.y - y; t.m[14] = t.z; }
      }
      const p = { x: bx, z: bz }; move(p, m); sort(p.x, p.z); todo = missing(p.x, p.z);
    },
    // the map knows more now: plant the squares anew for which f(x, z) of their middle is true (until then the old trees stay in the picture)
    again(f) { for (const [k, c] of cells) if (f(c.x, c.z)) cells.delete(k); todo = missing(bx, bz); },
    kill(t) { t.alive = false; gone.add(t.id); sort(bx, bz); },
    setDensity(k) { share = 0.35 + 0.65 * k; sort(bx, bz); },
    update(time, x, z) {
      mat.userData.u.uTime.value = time;
      const moved = Math.hypot(x - bx, z - bz) > 12;
      if (moved) {
        for (const [k, c] of cells) if (Math.hypot(c.x - x, c.z - z) > REACH + CELL) cells.delete(k);
        todo = missing(x, z);
      }
      // new squares a little at a time
      const t0 = performance.now();
      while (todo.length && performance.now() - t0 < 1.5) { fill(todo.shift()); fresh = true; }
      if (moved || (fresh && !todo.length)) { sort(x, z); fresh = false; }
    },
    dispose() { for (const { s } of built) { s.near.dispose(); if (s.far !== s.near) s.far.dispose(); } mat.dispose(); },
  };
}

// Planted trees and shrubs, always drawn in full. spots: { kind name: [[x, y, z, scale], ...] }
export function createPlanting({ seed, leaf, windK, ground, cloudU, spots }) {
  const mat = forestMaterial(windK, ground, cloudU), group = new THREE.Group(), R = rng(seed), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (const [name, at] of Object.entries(spots)) {
    const s = KINDS[name](seed + name.length * 71, leaf, null), m = new THREE.InstancedMesh(s.near, mat, at.length);
    s.far.dispose();
    at.forEach(([x, y, z, k], i) => {
      m.setMatrixAt(i, m4.compose(V(x, y, z), q.setFromAxisAngle(V(0, 1, 0), R() * 6.283), V(k, k * (0.92 + 0.16 * R()), k)));
      m.setColorAt(i, c.setScalar(0.85 + 0.3 * R()));
    });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m);
  }
  return { group, update(t) { mat.userData.u.uTime.value = t; }, dispose() { for (const m of group.children) { m.geometry.dispose(); m.dispose(); } mat.dispose(); } };
}
