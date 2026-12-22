// Trees for normal quality: a trunk that branches and branches again, and leaves on alpha-tested cards showing painted
// sprigs. Every species exists twice, in full for the trees near the walker and with few, large cards for the rest,
// so that whole forests can stand on the hills. (LOW keeps the simple shapes of vegetation.js.)
import * as THREE from 'three';
import { rng, fbm, patchMaterial } from './noise.js';
import { ALBEDO } from './terrain.js';
import { CLOUD_GLSL } from './clouds.js';
import { SPECIES } from './vegetation.js';

const NEAR = 95;           // m up to which trees are drawn in full

// ---- the painted sprigs: four fields of 512 x 512 (leaves, needles, palm frond, bark), grey, tinted by the vertices ----
let atlas = null;
function sprigTexture() {
  if (atlas) return atlas;
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true }), R = rng(4711);
  const grey = (v) => { const k = Math.round(255 * Math.min(1, v)); return `rgb(${k},${k},${k})`; };
  const field = (i, j, f) => { x.save(); x.beginPath(); x.rect(i * 512 + 4, j * 512 + 4, 504, 504); x.clip(); x.translate(i * 512, j * 512); f(); x.restore(); };
  const line = (x0, y0, x1, y1, w, v) => { x.strokeStyle = grey(v); x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  function leaf(px, py, a, L, W, v) {
    x.save(); x.translate(px, py); x.rotate(a);
    const g = x.createLinearGradient(0, -W, 0, W); g.addColorStop(0, grey(v * 1.12)); g.addColorStop(0.48, grey(v)); g.addColorStop(0.52, grey(v * 0.8)); g.addColorStop(1, grey(v * 0.92));
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.25, -W, L * 0.7, -W * 0.8, L, 0); x.bezierCurveTo(L * 0.7, W * 0.8, L * 0.25, W, 0, 0); x.fill();
    x.strokeStyle = grey(v * 1.25); x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(L * 0.95, 0); x.stroke();
    x.restore();
  }
  // stem at y = 0, growing towards y = 512
  field(0, 0, () => {
    const twig = (px, py, a, len, n) => {
      line(px, py, px + Math.cos(a) * len, py + Math.sin(a) * len, 4, 0.3);
      for (let k = 0; k < n; k++) {
        const t = 0.15 + 0.85 * k / (n - 1), side = k % 2 ? 1 : -1;
        leaf(px + Math.cos(a) * len * t, py + Math.sin(a) * len * t, a + side * (0.5 + R() * 0.7) * (1.1 - 0.6 * t), 74 + R() * 34, 19 + R() * 8, 0.55 + R() * 0.4);
      }
    };
    for (let k = 0; k < 7; k++) twig(256, 40 + k * 46, Math.PI / 2 + (k % 2 ? 1 : -1) * (1.0 - k * 0.06) + (R() - 0.5) * 0.2, 210 - k * 12, 10);
    twig(256, 6, Math.PI / 2, 420, 17);
  });
  field(1, 0, () => {
    const twig = (px, py, a, len) => {
      line(px, py, px + Math.cos(a) * len, py + Math.sin(a) * len, 5, 0.32);
      for (let d = 6; d < len; d += 3.2) for (const s of [-1, 1]) {
        const b = a + s * (0.65 + R() * 0.5), L = (24 + R() * 14) * (1 - 0.35 * d / len), qx = px + Math.cos(a) * d, qy = py + Math.sin(a) * d;
        line(qx, qy, qx + Math.cos(b) * L, qy + Math.sin(b) * L, 3, 0.5 + R() * 0.45);
      }
    };
    for (let k = 0; k < 15; k++) { const y = 20 + k * 30; for (const s of [-1, 1]) twig(256, y, Math.PI / 2 - s * 0.95, (215 - k * 12) * (0.8 + R() * 0.25)); }
    twig(256, 4, Math.PI / 2, 490);
  });
  field(0, 1, () => {
    for (let k = 0; k < 58; k++) {
      const y = 14 + k * 8.2, L = 225 * Math.sin(Math.min(1, 0.2 + k / 40) * 1.57) * (1 - Math.max(0, k - 30) / 40);
      for (const s of [-1, 1]) leaf(256, y, Math.PI / 2 - s * (1.05 - k * 0.007 + (R() - 0.5) * 0.1), L * (0.88 + R() * 0.16), 7.5, 0.55 + R() * 0.4);
    }
    line(256, 0, 256, 500, 7, 0.85);
  });
  field(1, 1, () => {
    x.fillStyle = grey(0.62); x.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 900; k++) {   // furrows; the pattern meets itself left and right
      const px = 6 + R() * 390, y = R() * 512, L = 30 + R() * 120, v = R() < 0.55 ? 0.22 + R() * 0.25 : 0.7 + R() * 0.3;
      x.globalAlpha = 0.5; x.strokeStyle = grey(v); x.lineWidth = 2 + R() * 6; x.beginPath(); x.moveTo(px, y); x.bezierCurveTo(px + (R() - 0.5) * 22, y + L * 0.3, px + (R() - 0.5) * 22, y + L * 0.7, px + (R() - 0.5) * 12, y + L); x.stroke();
    }
    x.globalAlpha = 1; x.fillStyle = '#fff'; x.fillRect(412, 0, 100, 512);     // plain, for parts that are not made of wood
  });
  const img = x.getImageData(0, 0, N, N).data, data = new Uint8Array(N * N * 4);
  // transparent texels take the grey of a leaf, or the outlines would turn black when the picture is made smaller
  for (let i = 0; i < N * N; i++) { const a = img[4 * i + 3]; for (let k = 0; k < 3; k++) data[4 * i + k] = a > 8 ? img[4 * i + k] : 170; data[4 * i + 3] = a; }
  atlas = new THREE.DataTexture(data, N, N);
  Object.assign(atlas, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4 });
  atlas.needsUpdate = true;
  return atlas;
}
const FIELD = { leaf: [0, 0], needle: [0.5, 0], frond: [0, 0.5], bark: [0.5, 0.5] };

// ---- building -------------------------------------------------------------------------------------------------------
class Builder {
  constructor() { this.a = { position: [], normal: [], uv: [], color: [], sway: [], glow: [] }; this.idx = []; }
  get n() { return this.a.position.length / 3; }
  vert(p, n, uv, c, sway, glow = 0) { const a = this.a; a.position.push(p.x, p.y, p.z); a.normal.push(n.x, n.y, n.z); a.uv.push(uv[0], uv[1]); a.color.push(c.r, c.g, c.b); a.sway.push(sway); a.glow.push(glow); }
  // a tapering limb along points; radii per point
  limb(pts, rad, segs, color, H) {
    const base = this.n, t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
    let v = 0;
    pts.forEach((q, i) => {
      t.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
      u.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize(); w.crossVectors(t, u);
      if (i) v += q.distanceTo(pts[i - 1]);
      for (let k = 0; k <= segs; k++) {
        const a = k / segs * Math.PI * 2; n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
        this.vert(p.copy(q).addScaledVector(n, rad[i]), n, [0.51 + 0.38 * k / segs, 0.51 + 0.48 * Math.abs(((v * 0.35 + 1) % 2) - 1)], color, 0.1 * Math.pow(Math.max(0, q.y / H), 2));
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < segs; k++) { const a = base + i * (segs + 1) + k, b = a + segs + 1; this.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  // a card that starts at p and runs along dir, side is its width; bend makes it hang down
  card(p, dir, side, L, W, field, color, nrm, sway, bend = 0, segs = 1) {
    const base = this.n, [u0, v0] = FIELD[field], q = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) for (const s of [-1, 1]) {
      const t = i / segs; q.copy(p).addScaledVector(dir, L * t).addScaledVector(side, s * W / 2); q.y -= bend * L * t * t;
      nrm(q, n); this.vert(q, n, [u0 + 0.25 + s * 0.24, v0 + 0.01 + t * 0.48], color, sway * (0.4 + 0.6 * t));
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
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const dirOf = (az, el) => V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));

// Each returns { near, far (geometries), crownY, crownR, height }: crown and clear trunk height in m, for aiming.
const KINDS = {
  broadleaf(seed, leafC, bark) {
    const make = (far) => {
      const R = rng(seed), b = new Builder(), H = 9 + R() * 4, clear = H * (0.2 + 0.08 * R()), c = V(0, H * 0.62, 0), cr = V(H * 0.36, H * 0.42, H * 0.36);
      const lean = V((R() - 0.5) * 0.8, 0, (R() - 0.5) * 0.8), tips = [];
      const trunk = [0, 0.02, 0.25, 0.5, 0.78].map((t) => V(lean.x * t * t, H * t, lean.z * t * t)), r0 = H * 0.022;
      b.limb(trunk, [r0 * 1.7, r0 * 1.15, r0 * 0.85, r0 * 0.55, r0 * 0.15], far ? 4 : 9, bark, H);
      const arms = 9;
      for (let i = 0; i < arms; i++) {
        const t = 0.22 + 0.5 * i / arms, az = i * 2.4 + R() * 0.7, el = 0.35 + 0.6 * i / arms + R() * 0.2, L = H * (0.4 - 0.2 * i / arms) * (0.85 + 0.3 * R());
        const p0 = V(lean.x * t * t, H * t, lean.z * t * t), d = dirOf(az, el), p1 = p0.clone().addScaledVector(d, L * 0.5), p2 = p0.clone().addScaledVector(dirOf(az + (R() - 0.5) * 0.5, el + 0.25), L);
        if (!far) b.limb([p0, p1, p2], [r0 * 0.42, r0 * 0.28, r0 * 0.07], 5, bark, H);
        tips.push(p2);
        for (let k = 0; k < 5; k++) {
          const s = 0.35 + 0.13 * k + R() * 0.08, from = s < 0.5 ? p0.clone().lerp(p1, s * 2) : p1.clone().lerp(p2, s * 2 - 1), e = from.clone().addScaledVector(dirOf(az + (k % 2 ? 1 : -1) * (0.6 + 0.6 * R()), el + (R() - 0.3) * 0.7), L * (0.42 - 0.04 * k));
          if (!far) b.limb([from, e], [r0 * 0.16, r0 * 0.04], 3, bark, H);
          tips.push(e, from.lerp(e, 0.55));
        }
      }
      tips.push(V(lean.x, H * 0.93, lean.z), V(lean.x * 0.8, H * 0.84, lean.z * 0.8));
      // sprigs at the tips, pointing outwards; the crown shades as one body: normals away from its middle, dark inside
      const nrm = (q, n) => n.copy(q).sub(c).divide(cr).add(V(0, 0.25, 0)).normalize(), col = new THREE.Color(), out = V(0, 0, 0), side = V(0, 0, 0);
      tips.forEach((p, i) => {
        for (let k = 0; k < (far ? (i % 3 ? 0 : 1) : 3); k++) {
          out.copy(p).sub(c).divide(cr); const deep = Math.min(1, out.length());
          const d = out.clone().normalize().add(V(R() - 0.5, R() - 0.45, R() - 0.5).multiplyScalar(1.7)).normalize();
          side.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(d).normalize();
          const L = (far ? 2.9 : 1.55) * (0.8 + 0.5 * R()) * H / 11, k2 = (0.42 + 0.6 * deep * deep + 0.16 * out.y) * (0.82 + 0.36 * R());
          b.card(p.clone().addScaledVector(d, -L * 0.3), d, side, L, L, 'leaf', col.copy(leafC).offsetHSL((R() - 0.5) * 0.035, 0, 0).multiplyScalar(k2), nrm, 0.3, 0.12);
        }
      });
      return { geo: b.geo(), H, clear };
    };
    const n = make(false), f = make(true);
    return { near: n.geo, far: f.geo, crownY: n.H * 0.62, crownR: n.H * 0.38, height: n.H * 0.5 };
  },
  conifer(seed, leafC, bark) {
    const make = (far) => {
      const R = rng(seed), b = new Builder(), H = 13 + R() * 6, r0 = H * 0.013, W = H * (0.17 + 0.05 * R()), col = new THREE.Color();
      b.limb([0, 0.02, 0.5, 0.98].map((t) => V(0, H * t, 0)), [r0 * 1.6, r0 * 1.1, r0 * 0.6, r0 * 0.05], far ? 4 : 8, bark, H);
      const dark = leafC.clone().multiplyScalar(0.48).lerp(new THREE.Color(0.02, 0.06, 0.04), 0.25), rows = far ? 15 : 24;
      for (let i = 0; i < rows; i++) {
        const t = (i + 0.5) / rows, y = H * (0.1 + 0.88 * t), L = W * Math.pow(1 - t, 0.85) * (0.85 + 0.3 * R()) + 0.25, m = far ? 4 : 7 - Math.floor(t * 3);
        for (let k = 0; k < m; k++) {
          const az = k / m * 6.283 + i * 1.9 + R() * 0.5, el = -0.12 + 0.75 * t * t, d = dirOf(az, el), side = V(-Math.sin(az), (R() - 0.5) * 0.7, Math.cos(az)).normalize();
          const len = L * (0.8 + 0.35 * R()), nrm = (q, n) => { const r = Math.hypot(q.x, q.z) / (L + 0.1); n.set(q.x / (L + 0.1), 0.55 + 0.35 * r, q.z / (L + 0.1)).normalize(); };
          col.copy(dark).offsetHSL((R() - 0.5) * 0.02, 0, 0).multiplyScalar(0.75 + 0.5 * R());
          b.card(V(0, y, 0), d, side, len, len * (far ? 1.2 : 0.8), 'needle', col, nrm, 0.12 + 0.25 * t * t, 0.2, far ? 1 : 2);
        }
      }
      const up = (q, n) => n.set(q.x, 0.6, q.z).normalize();
      for (let k = 0; k < 3; k++) b.card(V(0, H * 0.92, 0), V(0, 1, 0), dirOf(k * 1.05, 0), H * 0.1, H * 0.05, 'needle', dark, up, 0.3);
      return { geo: b.geo(), H };
    };
    const n = make(false), f = make(true);
    return { near: n.geo, far: f.geo, crownY: n.H * 0.45, crownR: n.H * 0.24, height: n.H * 0.4 };
  },
  bush(seed, leafC, bark) {
    const make = (far) => {
      const R = rng(seed), b = new Builder(), c = V(0, 0.5, 0), col = new THREE.Color(), nrm = (q, n) => n.copy(q).sub(c).add(V(0, 0.3, 0)).normalize();
      for (let i = 0; i < (far ? 9 : 46); i++) {
        const az = R() * 6.283, el = 0.1 + R() * 1.3, d = dirOf(az, el), side = V(R() - 0.5, R() - 0.5, R() - 0.5).cross(d).normalize(), L = (far ? 1.2 : 0.75) * (0.7 + 0.6 * R()), s = 0.15 + 0.5 * R();
        b.card(d.clone().multiplyScalar(s).add(V(0, 0.05, 0)), d, side, L, L, 'leaf', col.copy(leafC).multiplyScalar((0.45 + 0.7 * s) * (0.8 + 0.3 * R())), nrm, 0.2, 0.1);
      }
      if (!far) for (let i = 0; i < 6; i++) b.limb([V(0, 0, 0), dirOf(i * 1.05, 0.9).multiplyScalar(0.7)], [0.025, 0.006], 3, bark, 2);
      return b.geo();
    };
    return { near: make(false), far: make(true), crownY: 0.6, crownR: 1.0, height: 0.4 };
  },
  palm(seed, leafC, bark) {
    const make = (far) => {
      const R = rng(seed), b = new Builder(), H = 6.5 + R() * 3.5, lean = 0.12 + R() * 0.16, pts = [], rad = [];
      for (let i = 0; i <= 7; i++) { const t = i / 7; pts.push(V(lean * H * t * t, H * t, 0)); rad.push(0.2 * (1 - 0.45 * t) + (i ? 0 : 0.12)); }
      b.limb(pts, rad, far ? 5 : 9, bark, H);
      const top = pts[7], col = new THREE.Color(), nrm = (q, n) => n.set((q.x - top.x) * 0.25, 1, q.z * 0.25).normalize(), m = far ? 12 : 22;
      for (let i = 0; i < m; i++) {
        const ring = i / m, az = i * 2.4, el = 1.15 - 1.5 * ring + R() * 0.2, d = dirOf(az, el), L = 3.1 + R() * 0.9;
        for (const tilt of [-0.5, 0.5]) {   // folded along the rib
          const side = V(-Math.sin(az), tilt, Math.cos(az)).normalize();
          b.card(top.clone(), d, side, L, 1.25, 'frond', col.copy(leafC).multiplyScalar((1.05 - 0.45 * ring) * (0.8 + 0.3 * R())).lerp(new THREE.Color(0.2, 0.14, 0.05), ring > 0.88 ? 0.7 : 0), nrm, 0.45, 0.42 + 0.35 * (1 - Math.abs(el)), far ? 2 : 5);
          if (far) break;
        }
      }
      return { geo: b.geo(), H, lean };
    };
    const n = make(false), f = make(true);
    return { near: n.geo, far: f.geo, crownY: n.H, crownR: 2.4, height: n.H };
  },
  lantern(seed, leafC, bark) {
    const g = SPECIES.lantern(rng(seed), false, leafC, bark), n = g.geo.attributes.position.count;
    g.geo.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: 2 * n }, (_, i) => (i % 2 ? 0.75 : 0.96)), 2));
    return { near: g.geo, far: g.geo, crownY: g.crownY, crownR: g.crownR, height: g.height };
  },
};

function forestMaterial(windK, ground, cloudU) {
  const map = sprigTexture();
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
    fragPars: `${CLOUD_GLSL} varying float vGlow; varying vec3 vWP; uniform vec3 uSunCol, uSunDirW;`,
    // small pictures of the cards lose coverage: make up for it, or distant crowns would thin out
    fragColor: `
      vec2 tdx = dFdx(vMapUv) * 1024.0, tdy = dFdy(vMapUv) * 1024.0;
      diffuseColor.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
      float isLeaf = 1.0 - step(0.5, vMapUv.x) * step(0.5, vMapUv.y), sunVis = cloudSun(vWP);`,
    fragNormal: 'if (isLeaf > 0.5) normal = normalize(vNormal);',
    fragEmissive: `
      vec3 toEye = normalize(cameraPosition - vWP);
      totalEmissiveRadiance += diffuseColor.rgb * (vGlow * 2.5 + isLeaf * vec3(1.1, 1.0, 0.4) * uSunCol * sunVis * (0.05 + 0.3 * pow(max(dot(-toEye, uSunDirW), 0.0), 3.0)));`,
    sunVis: 'sunVis',
  });
  return mat;
}

// Same interface as createTrees in vegetation.js. ground: the terrain's uniforms (sun); shade(x, z): sun not blocked
export function createForest({ spec, R, placeOk, count, windK, ground, cloudU, shade = () => 1 }) {
  const isOcean = spec.kind === 'ocean', k0 = ALBEDO.terran;
  const g = new THREE.Color().fromArray(isOcean ? spec.colors.ground2 : spec.colors.ground), hsl = g.getHSL({});
  const leaf = new THREE.Color().setHSL(hsl.h, Math.min(0.8, hsl.s * 1.05), Math.max(0.1, hsl.l * 0.8) * k0 * 1.15);
  const bark = new THREE.Color(0.2, 0.15, 0.11).lerp(new THREE.Color().fromArray(spec.colors.ground2), 0.15);
  let kinds;
  if (isOcean) kinds = [['palm', 0.5], ['palm', 0.5], ['bush', 0.6]];
  else if (spec.real === false) kinds = [['lantern', 0.22], ...(R() < 0.5 ? [['broadleaf', 0.35], ['broadleaf', 0.3]] : [['conifer', 0.35], ['conifer', 0.3]]), ['bush', 0.4]];
  else kinds = [['broadleaf', 0.3], ['broadleaf', 0.25], ['conifer', 0.3], ['conifer', 0.25], ['bush', 0.5]];
  const mat = forestMaterial(windK, ground, cloudU);
  const total = kinds.reduce((a, k) => a + k[1], 0), list = [], meshes = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
  const kindsBuilt = kinds.map(([name, w], k) => {
    const s = KINDS[name](spec.seed * 31 + k * 977, leaf.clone().offsetHSL((k - 2) * 0.008, 0, 0), bark), n = Math.max(1, Math.round(count * w / total));
    const pair = [s.near, s.far].map((geo, far) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3);
      m.castShadow = !far; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; meshes.push(m);
      return m;
    });
    const own = [];
    for (let i = 0; i < n; i++) {
      let x, z, y = null;
      for (let tries = 0; tries < 14 && y === null; tries++) {
        const a = R() * Math.PI * 2, d = isOcean ? 12 + R() * 48 : 17 + Math.pow(R(), 0.62) * 1500;
        x = Math.cos(a) * d; z = Math.sin(a) * d;
        // woods with clearings, conifers rather on one side of them, a few trees on their own
        const wood = fbm(x / 300, z / 300, spec.seed + 77, 3) + (name === 'conifer' ? 0.12 : -0.02) * Math.sign(fbm(x / 700, z / 700, spec.seed + 5, 2));
        if (!isOcean && wood < -0.04 + 0.12 * R() && R() > 0.06) continue;
        y = placeOk(x, z);
      }
      if (y === null) continue;
      const sc = name === 'bush' ? 0.6 + R() * 0.9 : 0.6 + 0.55 * R(), c = (0.82 + 0.36 * R()) * (0.4 + 0.6 * shade(x, z));
      q.setFromAxisAngle(up, R() * Math.PI * 2);
      m4.compose(V(x, y - 0.12 * sc, z), q, V(sc, sc * (0.9 + R() * 0.25), sc));
      const t = { x, z, y, h: s.height * sc, cy: y + s.crownY * sc, cs: s.crownR * sc * 0.6, alive: true, m: m4.toArray(), c: [c * (0.95 + 0.12 * R()), c, c * 0.95] };
      own.push(t); list.push(t);
    }
    return { s, pair, own };
  });
  let bx = 1e9, bz = 1e9;
  function sort(x, z) {       // which trees are near enough to be drawn in full
    bx = x; bz = z;
    for (const { pair, own } of kindsBuilt) {
      pair[0].count = pair[1].count = 0;
      for (const t of own) {
        if (!t.alive) continue;
        const m = pair[Math.hypot(t.x - x, t.z - z) < NEAR ? 0 : 1], i = m.count++;
        m.instanceMatrix.array.set(t.m, 16 * i); m.instanceColor.array.set(t.c, 3 * i);
      }
      for (const m of pair) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }
  }
  sort(0, 0);
  return {
    meshes, list, mat,
    kill(t) { t.alive = false; sort(bx, bz); },
    update(time, x, z) { mat.userData.u.uTime.value = time; if (Math.hypot(x - bx, z - bz) > 12) sort(x, z); },
    dispose() { for (const { s } of kindsBuilt) { s.near.dispose(); s.far.dispose(); } mat.dispose(); },
  };
}
