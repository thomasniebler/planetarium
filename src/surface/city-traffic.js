// Traffic in the air over a city world. Every borough has rings of traffic above the canals round it, always on the right,
// so that between two boroughs both directions meet; more of it runs over the boulevards, and round the plaza. Vehicles
// near by are drawn as such, all of them as lights. Invented, like everything here; nobody is on board.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './noise.js';

const STEP = 12;      // m between the points of a way
const KINDS = [       // length, half width, height, share
  { l: 5.2, w: 1.05, h: 1.35, n: 0.72 }, { l: 8.6, w: 1.3, h: 2.5, n: 0.2 }, { l: 21, w: 1.7, h: 3.1, n: 0.08 }];

// a hull of rounded rings along z (nose to -z), its windows dark
function hull({ l, w, h }, kind) {
  const n = 22, m = 20, P = [], C = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = (t - 0.5) * l, nose = kind === 0 ? Math.min(1, (Math.sin(Math.PI * Math.min(0.5, t * 0.62 + 0.03)) ** 0.8)) * (1 - 0.35 * Math.max(0, t - 0.82) / 0.18) : Math.min(1, (t / 0.09 + 0.12) ** 0.5, ((1 - t) / 0.05 + 0.25) ** 0.5);
    const roof = kind === 0 ? 0.52 + 0.48 * Math.exp(-(((t - 0.52) / 0.2) ** 4)) : 1;
    for (let k = 0; k <= m; k++) {
      const a = k / m * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** -0.25, y = r * s, x = r * c * w * (0.55 + 0.45 * nose) * (y > 0.1 && kind === 0 ? 1 - 0.24 * y * (roof - 0.5) * 2 : 1);
      const Y = (y > 0 ? y * h * 0.62 * roof : y * h * 0.38) * (0.45 + 0.55 * nose); P.push(x, Y, z);
      const pane = kind === 0 ? y > 0.34 && t > 0.27 && t < 0.78 && Math.abs(y) < 0.97 : y > 0.1 && y < 0.72 && t > 0.03 && t < 0.97 && (kind === 2 || t < 0.3);
      C.push(...(pane ? [0.02, 0.025, 0.03] : y < -0.75 ? [0.1, 0.1, 0.11] : [1, 1, 1]));
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = i * (m + 1) + k, b = a + m + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(idx); g.computeVertexNormals();
  // four lifting pods underneath, blue-white below
  const pods = []; for (const x of [-w * 0.72, w * 0.72]) for (const z of [-l * 0.33, l * 0.33]) { const d = new THREE.CylinderGeometry(w * 0.3, w * 0.36, h * 0.16, 14); d.translate(x, -h * 0.4, z); const c = new Float32Array(3 * d.attributes.position.count); for (let k = 0; k < c.length / 3; k++) c.set(d.attributes.normal.getY(k) < -0.9 ? [1.5, 3.2, 5] : [0.12, 0.12, 0.13], 3 * k); d.setAttribute('color', new THREE.BufferAttribute(c, 3)); d.deleteAttribute('uv'); pods.push(d); }
  return mergeGeometries([g, ...pods]);
}
const PAINT = [0xe8e9ea, 0x1c1f24, 0x7d8791, 0x8c1d18, 0x23405e, 0xc9ccd0, 0xb58a2a, 0x2f4a3a].map((c) => new THREE.Color(c));

// Vehicles far away, as points of light
export function createLamps(most) {
  const pos = new Float32Array(3 * most), col = new Float32Array(3 * most), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 }, uK: { value: 1 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 color; varying vec3 vCol; uniform float uScale, uK;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float px = 2.2 * uScale / -mv.z; gl_PointSize = clamp(px, 1.6, 26.0); vCol = color * uK * min(1.0, 0.25 + px); 
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vCol;
      void main() {
        #include <logdepthbuf_fragment>
        float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vCol * (exp(-r * r * 14.0) + 0.12 * exp(-r * r * 3.0) * (1.0 - r)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); points.frustumCulled = false;
  return {
    points,
    put(i, x, y, z, r, g, b) { pos[3 * i] = x; pos[3 * i + 1] = y; pos[3 * i + 2] = z; col[3 * i] = r; col[3 * i + 1] = g; col[3 * i + 2] = b; },
    // n: how many; day: 0..1; scale: pixels of a radian
    done(n, day, scale) { points.material.uniforms.uK.value = 0.7 + 2.2 * (1 - day); points.material.uniforms.uScale.value = scale; geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; },
    dispose() { geo.dispose(); points.material.dispose(); },
  };
}

export function createAirTraffic({ map, hf, seed, low, shadows }) {
  const MOST = low ? 500 : 2600, NEAR = low ? 260 : 800, CAP = low ? 60 : 420, group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.55, roughness: 0.28 });
  const meshes = KINDS.map((k, i) => { const m = new THREE.InstancedMesh(hull(k, i), body, CAP); m.count = 0; m.frustumCulled = false; m.castShadow = shadows; m.setColorAt(0, PAINT[0]); group.add(m); return m; });
  const lamps = createLamps(MOST), lights = lamps.points; group.add(lights);

  let ways = [], cars = [];
  // a closed way through points [x, z] of a borough, height(x, z in the frame, share of the way) -> m above the globe
  function way(b, pts, height, gap, speed, R) {
    const n0 = pts.length, seg = pts.map((p, i) => Math.hypot(pts[(i + 1) % n0][0] - p[0], pts[(i + 1) % n0][1] - p[1])), len = seg.reduce((a, c) => a + c, 0), n = Math.max(8, Math.round(len / STEP)), flat = [];
    for (let i = 0, k = 0, s = 0; i < n; i++) { const at = i / n * len; while (k < n0 - 1 && at > s + seg[k]) s += seg[k++]; const t = (at - s) / seg[k], p = pts[k], q = pts[(k + 1) % n0]; flat.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    const P = new Float32Array(3 * n), r = Math.min(9, Math.floor(n / 8));       // (corners are cut)
    for (let i = 0; i < n; i++) { let x = 0, z = 0; for (let k = -r; k <= r; k++) { const p = flat[(i + k + n) % n]; x += p[0]; z += p[1]; } const [X, Z] = map.put(b, x / (2 * r + 1), z / (2 * r + 1)); P[3 * i] = X; P[3 * i + 1] = height(i / n, X, Z) + hf.frame.sag(X, Z); P[3 * i + 2] = Z; }
    const w = { P, n, len, speed }; ways.push(w);
    for (let s = R() * gap; s < len; s += gap * (0.45 + 1.1 * R())) {
      if (cars.length >= MOST) return; const u = R(), kind = u < KINDS[0].n ? 0 : u < KINDS[0].n + KINDS[1].n ? 1 : 2; cars.push({ w, s, side: (R() - 0.5) * 5, up: (R() - 0.5) * 3, kind, paint: PAINT[Math.floor(R() ** 1.6 * PAINT.length)] });
    }
  }
  const ring = map.boroughs.outline;
  const m4 = new THREE.Matrix4(), self = {
    group, get count() { return cars.length; }, get ways() { return ways; }, lights,
    // boroughs near by, nearest first
    update(boroughs) {
      ways = []; cars = [];
      const [h] = boroughs; if (!h) return; const circle = (r) => Array.from({ length: 40 }, (_, i) => [r * Math.cos(i / 40 * 6.2832), -r * Math.sin(i / 40 * 6.2832)]);
      boroughs.slice(0, low ? 2 : 7).forEach((b, i) => {
        const R = rng(seed + b.seed), near = i < 3; if (i < 2) way(b, circle(52), () => b.level + 21, 46, 13, R);
        const rim = ring(b, 34), rim2 = ring(b, 20);
        way(b, rim, () => 40, near ? 70 : 150, 34, R); way(b, rim2, () => b.level + 62, near ? 80 : 170, 46, R); if (near) way(b, ring(b, 48), () => 62, 95, 28, R);
        for (const l of map.boroughs.links(b)) {
          if (b.id > l.b.id && boroughs.includes(l.b)) continue;
          const [x, z] = l.dir, a = 95, e = l.len - 95, y = (s) => b.level + (l.b.level - b.level) * Math.min(1, Math.max(0, (s - 0.32) / 0.36)), pts = []; for (const [s, o] of [[a, 9], [e, 9], [e + 9, 0], [e, -9], [a, -9], [a - 9, 0]]) pts.push([x * s - z * o, z * s + x * o]);
          way(b, pts, (t) => y(t < 0.5 ? t * 2 : 2 - t * 2) + 47, near ? 60 : 140, 30, R);
        }
      });
    },
    // t: seconds; eye: where one looks from; day: 0..1
    move(t, eye, day, scale) {
      const n = [0, 0, 0];
      cars.forEach((c, i) => {
        const { P, n: N, len, speed } = c.w, f = ((c.s + t * speed) % len) / len * N, a = Math.floor(f) % N, b = (a + 1) % N, u = f - Math.floor(f);
        let dx = P[3 * b] - P[3 * a], dy = P[3 * b + 1] - P[3 * a + 1], dz = P[3 * b + 2] - P[3 * a + 2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        const x = P[3 * a] + dx * l * u - dz * c.side, y = P[3 * a + 1] + dy * l * u + c.up, z = P[3 * a + 2] + dz * l * u + dx * c.side, ex = eye.x - x, ey = eye.y - y, ez = eye.z - z, d = Math.hypot(ex, ey, ez), to = (ex * dx + ez * dz) / d, k = KINDS[c.kind];
        const o = Math.sign(to) * k.l * 0.5; const q = 0.25 + 0.75 * Math.abs(to); lamps.put(i, x + dx * o, y, z + dz * o, 1.1 * q, (to > 0 ? 1.05 : 0.07) * q, (to > 0 ? 0.95 : 0.03) * q);
        if (d > NEAR || n[c.kind] >= CAP) return;
        // the next piece of the way tells how far to lean into the bend
        const e = (a + 3) % N, g = (a + 4) % N, tx = P[3 * g] - P[3 * e], tz = P[3 * g + 2] - P[3 * e + 2], bank = Math.max(-0.5, Math.min(0.5, (dx * tz - dz * tx) / STEP * 1.6)), h = Math.hypot(dx, dz) || 1, rx = -dz / h, rz = dx / h, cb = Math.cos(bank), sb = Math.sin(bank);
        // right, up, back
        const ux = -dx * dy / h, uy = h, uz = -dz * dy / h; m4.set(rx * cb - ux * sb, ux * cb + rx * sb, -dx, x, -uy * sb, uy * cb, -dy, y, rz * cb - uz * sb, uz * cb + rz * sb, -dz, z, 0, 0, 0, 1);
        const M = meshes[c.kind]; M.setMatrixAt(n[c.kind], m4); M.setColorAt(n[c.kind]++, c.paint);
      });
      meshes.forEach((M, i) => { M.count = n[i]; M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = true; });
      lamps.done(cars.length, day, scale);
    },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.dispose(); } body.dispose(); lamps.dispose(); },
  };
  return self;
}
