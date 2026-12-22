// The rover: a fast open two-seater in the family of the Apollo cars (wire wheels with metal chevrons, fenders, dish),
// built here from code like everything else on the surfaces. Local axes as in car-physics.js: nose to -z, right is +x.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HARD, REACH, WHEEL_R } from './car-physics.js';

const LAMPS = 170;             // brightness of the headlights: by night the ground ahead looks like it does on a dull day
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// light scattered in the eye: falls off steeply, so that it has no visible rim against the night
export function glareTexture() {
  const n = 64, d = new Uint8Array(n * n * 4).fill(255);
  for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 31.5, Math.floor(i / n) - 31.5) / 32, f = Math.max(0, 1 - r); d[4 * i + 3] = 255 * f * f * f / (1 + 12 * r * r); }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---- shapes ---------------------------------------------------------------------------------------------------------
const bare = (g) => { const h = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(k)) h.deleteAttribute(k); return h; };
const merge = (list) => { const g = mergeGeometries(list.map(bare)); list.forEach((x) => x.dispose()); return g; };
const put = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)));
const box = (sx, sy, sz, ...at) => put(new THREE.BoxGeometry(sx, sy, sz), ...at);
const cyl = (r0, r1, h, n, ...at) => put(new THREE.CylinderGeometry(r0, r1, h, n), ...at);
function rod(a, b, r, n = 8) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), n);
  return g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1)));
}
const bentTube = (pts, r, seg = 40, n = 8, tension = 0.12) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', tension), seg, r, n);
// A skin over cross-sections from front to back: [z, half width, bottom, top, squareness 2 (round) .. 8 (boxy), middle's height 0..1]
function loft(sections, n = 28, caps = true) {
  const pos = [], idx = [], uv = [], S = sections.length;
  const curve = (k, t) => { const a = sections.map((s) => s[k]); const f = t * (S - 1), i = Math.min(S - 2, Math.floor(f)), u = f - i, p0 = a[Math.max(0, i - 1)], p1 = a[i], p2 = a[i + 1], p3 = a[Math.min(S - 1, i + 2)];
    return p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0))); };
  const m = (S - 1) * 5;
  for (let i = 0; i <= m; i++) {
    const t = i / m, z = curve(0, t), w = curve(1, t), y0 = curve(2, t), y1 = curve(3, t), e = 2 / Math.max(1.6, curve(4, t));
    for (let j = 0; j <= n; j++) {
      const a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(Math.sign(c) * Math.abs(c) ** e * w, (y0 + y1) / 2 + Math.sign(s) * Math.abs(s) ** e * (y1 - y0) / 2, z); uv.push(j / n, t);
      if (i < m && j < n) { const k = i * (n + 1) + j; idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
    }
  }
  if (caps) for (const [i, flip] of [[0, 0], [m, 1]]) {
    const c = pos.length / 3, b = i * (n + 1); let x = 0, y = 0;
    for (let j = 0; j < n; j++) { x += pos[3 * (b + j)] / n; y += pos[3 * (b + j) + 1] / n; }
    pos.push(x, y, pos[3 * b + 2]); uv.push(0.5, 0.5);
    for (let j = 0; j < n; j++) idx.push(...(flip ? [c, b + j, b + j + 1] : [c, b + j + 1, b + j]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// a curved mudguard over a wheel at the origin (turning about x)
function fender(side) {
  const pos = [], idx = [], uv = [], A = 22, B = 6, r = WHEEL_R + 0.1, w = 0.36;
  for (const inner of [0, 1]) for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) {
    const a = 0.2 + i / A * 2.25, u = j / B * 2 - 1, R = r - 0.055 * u ** 4 - inner * 0.02;        // from low behind the wheel over its top
    pos.push((u * w) / 2 + side * 0.03, Math.sin(a) * R, Math.cos(a) * R * 1.02); uv.push(j / B, i / A);
    if (i < A && j < B) { const k = inner * (A + 1) * (B + 1) + i * (B + 1) + j, q = [k, k + 1, k + B + 1, k + 1, k + B + 2, k + B + 1]; idx.push(...(inner ? q.reverse() : q)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function decal(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Dust settles on what faces up and is thrown on what is low: uDirt 0 (washed) .. 1
const DIRT = { uDirt: { value: 0 }, uDirtC: { value: new THREE.Color(0.5, 0.4, 0.3) } };
// The paint also has its panel gaps drawn in, at these places along the car, with a row of bolts beside each.
const SEAMS = `{ float gap = 1.0, w = fwidth(vCar.z), row = atan(vCar.y - 0.1, abs(vCar.x)) * 7.0;
  float zs[6]; zs[0] = -1.56; zs[1] = -1.06; zs[2] = -0.42; zs[3] = 0.42; zs[4] = 1.0; zs[5] = 1.5;
  for (int i = 0; i < 6; i++) { float d = abs(vCar.z - zs[i]); gap *= 1.0 - 0.75 * (1.0 - smoothstep(0.0025, 0.0035 + w, d)) * min(1.0, 0.006 / (0.003 + w));
    vec2 b = vec2(fract(row) - 0.5, (vCar.z - zs[i] - 0.028) * 9.0); gap *= 1.0 - 0.45 * (1.0 - smoothstep(0.045, 0.075, length(b))) * step(w, 0.006); }
  diffuseColor.rgb *= gap; }`;
function dusty(mat, key, k = 1) {
  mat.customProgramCacheKey = () => `car-${key}-${k}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, DIRT);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar; varying vec3 vCarN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position; vCarN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vCar; varying vec3 vCarN; uniform float uDirt; uniform vec3 uDirtC; float dirtAmount = 0.0;
        float dh(vec3 p) { p = fract(p * 0.1031 + 0.11); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float dn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(dh(i), dh(i + vec3(1,0,0)), f.x), mix(dh(i + vec3(0,1,0)), dh(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(dh(i + vec3(0,0,1)), dh(i + vec3(1,0,1)), f.x), mix(dh(i + vec3(0,1,1)), dh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${key === 'paint' ? SEAMS : ''}
        { float nz = dn(vCar * 7.0) * 0.55 + dn(vCar * 23.0) * 0.3 + dn(vCar * 71.0) * 0.15;
          float where = max(smoothstep(0.35, -0.35, vCar.y) * 0.95, 0.5 * max(normalize(vCarN).y, 0.0) + 0.2);
          dirtAmount = ${k.toFixed(2)} * smoothstep(0.75 - 0.75 * uDirt, 1.15 - 0.75 * uDirt, nz * 0.6 + where * 0.55) * min(1.0, uDirt * 2.0) * 0.9;
          diffuseColor.rgb = mix(diffuseColor.rgb, uDirtC, dirtAmount); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, dirtAmount);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - dirtAmount;')
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - dirtAmount;\n#endif');
  };
  return mat;
}

const DRIVER = V(-0.34, 0.12, 0.28);        // the driver's hips
export const EYES = V(-0.34, 0.98, 0.16);    // where the driver looks from
const WHEEL_AT = V(-0.34, 0.5, -0.36);
const NOZZLE = V(0, 0.22, 1.86);

export function createCarModel(low) {
  const root = new THREE.Group(), seg = low ? 0.5 : 1;
  const Std = low ? ({ roughness = 0.5, metalness, clearcoat, clearcoatRoughness, ...o }) => new THREE.MeshPhongMaterial({ ...o, shininess: 90 * (1 - roughness), specular: 0x666666 })
    : (o) => (o.clearcoat ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o));
  const M = {
    paint: dusty(Std({ color: 0xe9ecef, roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08 }), 'paint'),
    accent: dusty(Std({ color: 0xd8420f, roughness: 0.38, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), 'accent'),
    carbon: dusty(Std({ color: 0x17191d, roughness: 0.46, metalness: 0.25 }), 'carbon'),
    steel: dusty(Std({ color: 0xaab2bc, roughness: 0.28, metalness: 0.95 }), 'steel', 0.8),
    rubber: dusty(Std({ color: 0x3b3c3f, roughness: 0.88, metalness: 0.05 }), 'rubber', 1),
    tread: dusty(Std({ color: 0x8b9099, roughness: 0.45, metalness: 0.9 }), 'tread', 0.9),
    suit: dusty(Std({ color: 0xd3d5d6, roughness: 0.95, metalness: 0 }), 'suit', 0.5), joint: Std({ color: 0x5a5e66, roughness: 0.9, metalness: 0 }),
    gold: Std({ color: 0xffb648, roughness: 0.08, metalness: 1, envMapIntensity: 1.4 }),
    foil: Std({ color: 0xd9a441, roughness: 0.34, metalness: 1, flatShading: true }),
    lens: new THREE.MeshBasicMaterial({ color: 0xffffff }), tail: new THREE.MeshBasicMaterial({ color: 0x500500 }),
  };
  if (low) M.gold.color.set(0xc8862a);
  const add = (geos, mat, parent = root) => { const m = new THREE.Mesh(merge(geos), mat); parent.add(m); return m; };

  // --- bodywork: a slim tub, a dropping nose, a tail over the batteries
  add([
    loft([[-2.02, 0.3, -0.06, 0.05, 2.6], [-1.9, 0.46, -0.13, 0.16, 3], [-1.55, 0.5, -0.17, 0.31, 3.2], [-1.05, 0.52, -0.19, 0.44, 3.4], [-0.72, 0.56, -0.2, 0.5, 3.6], [-0.58, 0.55, -0.2, 0.46, 3.6]], 32 * seg),
    // sills that carry the cockpit, bulging out between the wheels
    ...[-1, 1].map((s) => put(loft([[-0.75, 0.09, -0.2, 0.2, 3], [-0.45, 0.17, -0.22, 0.2, 3], [0.1, 0.2, -0.22, 0.16, 3], [0.5, 0.17, -0.22, 0.22, 3], [0.78, 0.08, -0.2, 0.36, 3]], 20 * seg), s * 0.66)),
    loft([[0.66, 0.6, -0.2, 0.42, 4], [0.85, 0.62, -0.2, 0.62, 3.6], [1.2, 0.56, -0.16, 0.66, 3], [1.55, 0.46, -0.08, 0.56, 2.8], [1.78, 0.36, 0, 0.44, 2.6]], 32 * seg),
  ], M.paint);
  // a fin along the tail, stripes over nose and tail, sill blades
  const fin = new THREE.Shape(); fin.moveTo(0.95, 0.6); fin.lineTo(1.75, 0.4); fin.lineTo(1.86, 0.86); fin.lineTo(1.62, 0.92); fin.lineTo(0.95, 0.6);
  const finG = new THREE.ExtrudeGeometry(fin, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }); finG.translate(0, 0, -0.015); finG.rotateY(-Math.PI / 2);
  add([finG,
    loft([[-1.9, 0.1, 0.02, 0.172, 5], [-1.72, 0.105, 0.06, 0.262, 5], [-1.55, 0.11, 0.1, 0.326, 5], [-1.3, 0.115, 0.15, 0.396, 5], [-1.05, 0.12, 0.2, 0.455, 5], [-0.7, 0.13, 0.3, 0.514, 5]], 16),
    ...[-1, 1].map((s) => box(0.03, 0.09, 1.15, s * 0.865, -0.05, 0.05)),
    box(1.5, 0.03, 0.24, 0, 0.93, 1.72, -0.16), ...[-1, 1].map((s) => box(0.03, 0.2, 0.34, s * 0.75, 0.9, 1.72)),
  ], M.accent);
  // floor, dash, splitter, seats, tail diffuser, battery fins
  const seat = (x) => [
    put(loft([[-0.26, 0.2, -0.06, 0.02, 4], [0, 0.23, -0.08, 0.06, 4], [0.24, 0.22, -0.08, 0.12, 4]], 16), x, 0.02, 0.3),
    put(loft([[0, 0.22, -0.06, 0.08, 4], [0.35, 0.25, -0.07, 0.05, 4], [0.62, 0.2, -0.05, 0.05, 4], [0.84, 0.13, -0.04, 0.06, 3]], 16), x, 0.04, 0.56, -Math.PI / 2 + 0.24),
  ];
  add([
    box(1.36, 0.06, 2.7, 0, -0.22, 0.05), box(1.25, 0.04, 0.4, 0, -0.17, -1.86), box(1.0, 0.24, 0.12, 0, 0.36, -0.6, 0.35),
    ...seat(-0.34), ...seat(0.34),
    ...[-0.36, -0.18, 0, 0.18, 0.36].map((x) => box(0.02, 0.16, 0.5, x, -0.16, 1.68, 0.25)),
    ...Array.from({ length: 7 }, (_, i) => box(0.72, 0.012, 0.13, 0, 0.665 - i * 0.012, 0.98 + i * 0.075, 0.1)),
    box(0.1, 0.05, 0.5, 0, 0.12, 0.05),
  ], M.carbon);

  // --- roll cage, bumpers, antenna masts
  const tubes = [];
  for (const s of [-1, 1]) {
    tubes.push(bentTube([[s * 0.62, 0.3, -0.72], [s * 0.6, 0.72, -0.52], [s * 0.56, 1.2, -0.12], [s * 0.55, 1.27, 0.1], [s * 0.55, 1.28, 0.66], [s * 0.56, 1.1, 0.95], [s * 0.42, 0.56, 1.5]], 0.028, 50 * seg));
    tubes.push(rod(V(s * 0.72, -0.1, 0.74), V(s * 0.55, 1.28, 0.66), 0.03), rod(V(s * 0.6, 0.62, 0.72), V(s * 0.72, 0.42, -0.62), 0.024));
    tubes.push(rod(V(s * 0.6, 0.93, 1.72), V(s * 0.4, 0.5, 1.6), 0.018));
  }
  tubes.push(rod(V(-0.55, 1.28, 0.66), V(0.55, 1.28, 0.66), 0.028), rod(V(-0.56, 1.24, 0), V(0.56, 1.24, 0), 0.026), rod(V(-0.55, 1.28, 0.66), V(0.68, 0.2, 0.74), 0.02), rod(V(0.55, 1.28, 0.66), V(-0.68, 0.2, 0.74), 0.02));
  tubes.push(bentTube([[-0.62, -0.12, -1.9], [-0.55, 0.1, -2.08], [0, 0.14, -2.14], [0.55, 0.1, -2.08], [0.62, -0.12, -1.9]], 0.026, 30 * seg));
  tubes.push(rod(V(0.5, 0.5, 1.3), V(0.62, 1.55, 1.3), 0.014), rod(V(-0.5, 0.5, 1.35), V(-0.5, 0.7, 1.35), 0.02));
  add(tubes, M.steel);
  // golden dish on its mast, foil round the battery
  const dish = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => { const r = i / 8 * 0.27; return new THREE.Vector2(r, r * r * 1.5); }), low ? 14 : 26);
  M.foil.side = THREE.DoubleSide;
  add([put(dish, 0.62, 1.58, 1.3, -0.7, 0.5), cyl(0.012, 0.012, 0.16, 6, 0.6, 1.64, 1.24, -0.7), box(0.62, 0.2, 0.26, 0, 0.02, 0.86)], M.foil);

  // --- lamps
  const lensG = [], podG = [];
  for (const s of [-1, 1]) for (const k of [0, 1]) { const x = s * (0.35 - k * 0.16), y = 0.03 + k * 0.012, z = -1.99 - k * 0.075; lensG.push(put(new THREE.CircleGeometry(0.055, 16), x, y, z - 0.0405, 0, Math.PI)); podG.push(cyl(0.05, 0.066, 0.08, 16, x, y, z, Math.PI / 2), cyl(0.05, 0.05, 0.2, 12, x, y, z + 0.1, Math.PI / 2)); }
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.165; lensG.push(put(new THREE.PlaneGeometry(0.125, 0.06), x, 1.315, -0.052, 0, Math.PI)); }
  podG.push(box(1.02, 0.085, 0.07, 0, 1.315, -0.012));
  add(podG, M.carbon); add(lensG, M.lens);
  add([box(0.6, 0.035, 0.02, 0, 0.36, 1.83, -0.2), ...[-1, 1].map((s) => box(0.16, 0.05, 0.03, s * 0.36, 0.36, 1.78, -0.2, s * 0.3))], M.tail);
  // the glare one sees when looking into the lamps: nothing from behind, so that it never veils the driver's own view
  const halos = [], glare = { k: 0 };
  if (!low) for (const [x, y, z, w] of [[-0.27, 0.06, -2.05, 1], [0.27, 0.06, -2.05, 1], [0, 1.315, -0.1, 1.5]]) {
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glareTexture(), color: 0xcfe2ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    h.onBeforeRender = (r, sc, cam) => { t1.setFromMatrixPosition(cam.matrixWorld).sub(t2.setFromMatrixPosition(h.matrixWorld)).normalize(); h.material.opacity = 0.8 * glare.k * Math.max(0, -t1.dot(t2.setFromMatrixColumn(root.matrixWorld, 2))) ** 3; };
    h.position.set(x, y, z); h.scale.set(w, w * 0.7, 1); h.visible = false; root.add(h); halos.push(h);
  }
  // Pointed just under the horizon with a soft rim: the ground close by sits in the rim and is lit steeply, the far ground
  // sits in the middle and is lit at a grazing angle, which together gives an even carpet of light.
  const spot = new THREE.SpotLight(0xe8f0ff, 0, 260, 0.5, 1, 1.1);
  spot.position.set(0, 1.0, -1.6); spot.target.position.set(0, 0.2, -20); spot.visible = false; root.add(spot, spot.target);

  // --- the booster and its flame
  const bell = new THREE.LatheGeometry([[0.05, 0], [0.07, 0.05], [0.12, 0.16], [0.155, 0.3], [0.165, 0.32]].map(([r, y]) => new THREE.Vector2(r, y)), low ? 14 : 28);
  M.nozzle = Std({ color: 0x5d5148, roughness: 0.35, metalness: 1, side: THREE.DoubleSide });
  add([put(bell, NOZZLE.x, NOZZLE.y, NOZZLE.z - 0.14, Math.PI / 2)], M.nozzle);
  const flameM = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uP: { value: 0 }, uVac: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying float vL; varying vec3 vN2, vV2; uniform float uT, uP, uVac;
      void main() { vL = position.z; float w = mix(1.0 - 0.75 * vL, 1.0 + 1.6 * vL, uVac) * (1.0 + 0.08 * sin(uT * 60.0 + vL * 20.0));
        vec3 p = vec3(position.xy * w, position.z * (1.7 + 0.25 * sin(uT * 47.0)) * uP);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); vN2 = normalMatrix * vec3(position.xy, 0.0); vV2 = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vL; varying vec3 vN2, vV2; uniform float uT, uP, uVac;
      void main() {
        #include <logdepthbuf_fragment>
        float f = pow(abs(dot(normalize(vN2), normalize(vV2))), 1.5), d = 0.6 + 0.4 * sin(vL * 26.0 - uT * 3.0) * (1.0 - uVac);
        vec3 c = mix(vec3(0.7, 0.85, 1.6), vec3(1.7, 0.6, 0.16), smoothstep(0.0, 0.6, vL));
        gl_FragColor = vec4(c * f * d * pow(1.0 - vL, 1.6) * mix(3.2, 1.3, uVac) * uP, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const flameG = new THREE.CylinderGeometry(0.15, 0.15, 1, 18, 16, true); flameG.rotateX(Math.PI / 2); flameG.translate(0, 0, 0.5);
  const flame = new THREE.Mesh(flameG, flameM); flame.position.copy(NOZZLE).add(V(0, 0, 0.16)); flame.visible = false; flame.userData.noShadow = true; root.add(flame);

  // --- the driver
  const man = new THREE.Group(), head = new THREE.Group(); man.position.copy(DRIVER); root.add(man);
  const limb = (a, b, r) => { const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 4, 10); return g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1))); };
  const torso = put(loft([[0, 0.17, -0.14, 0.12, 2.6], [0.2, 0.18, -0.15, 0.13, 2.6], [0.4, 0.225, -0.16, 0.13, 2.6], [0.53, 0.2, -0.13, 0.1, 2.4], [0.6, 0.1, -0.08, 0.08, 2]], 20), 0, 0.02, 0.12, -Math.PI / 2 + 0.2);
  add([torso, ...[-1, 1].flatMap((s) => [limb(V(s * 0.1, 0.03, 0.02), V(s * 0.14, 0.2, -0.42), 0.085), limb(V(s * 0.14, 0.2, -0.42), V(s * 0.11, -0.12, -0.74), 0.07), box(0.11, 0.1, 0.25, s * 0.11, -0.16, -0.82, 0.5)])], M.suit, man);
  add([box(0.36, 0.5, 0.18, 0, 0.36, 0.34, 0.2), box(0.2, 0.13, 0.05, 0, 0.38, -0.06, 0.2), put(new THREE.TorusGeometry(0.135, 0.022, 8, 24), 0, 0.62, 0.23, Math.PI / 2 + 0.2)], M.carbon, man);
  add([-1, 1].map((s) => limb(V(s * 0.12, 0.55, 0.2), V(s * 0.09, 0.12, -0.06), 0.014)), M.accent, man);       // belts
  add([-1, 1].flatMap((s) => [put(new THREE.TorusGeometry(0.073, 0.02, 8, 20), s * 0.14, 0.19, -0.42, 0.9), put(new THREE.TorusGeometry(0.068, 0.014, 8, 20), s * 0.112, -0.06, -0.68, 0.7), put(new THREE.SphereGeometry(0.09, 12, 10), s * 0.21, 0.5, 0.21)]), M.joint, man);
  head.position.set(0, 0.78, 0.2); man.add(head);
  add([put(new THREE.SphereGeometry(0.17, 26, 18), 0, 0, 0, 0, 0, 0, 0.95, 1.02, 1.05), box(0.05, 0.07, 0.12, 0.17, 0.05, -0.02), box(0.05, 0.07, 0.12, -0.17, 0.05, -0.02)], M.suit, head);
  const visorG = new THREE.SphereGeometry(0.178, 26, 14, Math.PI * 1.5 - 1.05, 2.1, 1.05, 0.95); visorG.scale(0.95, 1.02, 1.05);
  add([visorG], M.gold, head);
  add([put(new THREE.TorusGeometry(0.172, 0.012, 6, 30), 0, 0.06, 0, Math.PI / 2 - 0.25, 0, 0, 0.98, 1.06, 1)], M.accent, head);
  // hands on the steering wheel, arms that follow it
  const wheel = new THREE.Group(); wheel.position.copy(WHEEL_AT); wheel.rotation.x = -0.42; root.add(wheel);
  const turn = new THREE.Group(); wheel.add(turn);
  add([new THREE.TorusGeometry(0.155, 0.017, 8, 30), box(0.3, 0.035, 0.014), box(0.035, 0.15, 0.014, 0, -0.075), cyl(0.04, 0.04, 0.03, 14, 0, 0, 0, Math.PI / 2)], M.carbon, turn);
  add([rod(V(0, 0, -0.01), V(0, -0.04, -0.3), 0.018)], M.steel, wheel);
  add([-1, 1].map((s) => put(new THREE.SphereGeometry(0.052, 12, 10), s * 0.155, 0.01, 0.012, 0, 0, 0, 0.9, 1.25, 1)), M.joint, turn);
  const unit = new THREE.CylinderGeometry(1, 1, 1, 10);
  const arms = [0, 1, 2, 3].map((i) => { const m = new THREE.Mesh(unit, M.suit); m.userData.r = i % 2 ? 0.05 : 0.062; root.add(m); return m; });
  const elbows = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.067, 12, 10), M.joint); root.add(m); return m; });

  // --- a screen on the dashboard
  const sc = document.createElement('canvas'); sc.width = 256; sc.height = 128; const sx = sc.getContext('2d'), screenT = new THREE.CanvasTexture(sc); screenT.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ map: screenT })); screen.position.set(-0.34, 0.6, -0.55); screen.rotation.x = -0.35; root.add(screen);
  function drawScreen(kmh, fuel, extra) {
    sx.fillStyle = '#04070b'; sx.fillRect(0, 0, 256, 128); sx.textAlign = 'right'; sx.fillStyle = '#eaf4ff'; sx.font = '700 74px system-ui, sans-serif'; sx.fillText(String(Math.round(kmh)), 176, 78);
    sx.font = '22px system-ui, sans-serif'; sx.fillStyle = '#7fa6c8'; sx.fillText('km/h', 240, 76); sx.textAlign = 'left'; sx.fillText(extra, 14, 24);
    sx.fillStyle = '#1b2a38'; sx.fillRect(14, 100, 228, 12); sx.fillStyle = '#ff7a2a'; sx.fillRect(14, 100, 228 * fuel, 12); screenT.needsUpdate = true;
  }
  drawScreen(0, 1, '');

  // --- numbers and name
  const num = decal((x) => { x.fillStyle = '#d8420f'; x.beginPath(); x.arc(128, 128, 122, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '800 150px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('12', 124, 138); });
  const M2 = (map) => { const m = Std({ map, transparent: true, roughness: 0.4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 }); return m; };
  const plates = [];
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.33), M2(num)); p.position.set(s * 0.625, 0.3, 1.05); p.rotation.y = s * Math.PI / 2; p.userData.noShadow = true; root.add(p); plates.push(p); }

  // --- whip antenna with a pennant
  const whip = new THREE.Group(); whip.position.set(-0.5, 0.7, 1.35); root.add(whip);
  add([rod(V(0, 0, 0), V(0, 1.5, 0), 0.006, 5)], M.steel, whip);
  const flagG = new THREE.PlaneGeometry(0.34, 0.2, 8, 1); flagG.translate(0.17, 0, 0); flagG.rotateY(-Math.PI / 2);
  { const p = flagG.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - p.getZ(i) / 0.4)); }
  const flag = new THREE.Mesh(flagG, M.accent); flag.position.y = 1.38; whip.add(flag);
  const flat = flagG.attributes.position.array.slice();

  // --- wheels: a mesh tyre with metal chevrons on a spoked rim, four times
  const tyreP = [[0.29, -0.13], [0.36, -0.155], [0.415, -0.14], [0.44, -0.09], [0.447, 0], [0.44, 0.09], [0.415, 0.14], [0.36, 0.155], [0.29, 0.13]].map(([r, y]) => new THREE.Vector2(r, y));
  const tyre = put(new THREE.LatheGeometry(tyreP, low ? 28 : 56), 0, 0, 0, 0, 0, Math.PI / 2);
  const cleats = [], nC = low ? 14 : 30;
  for (let i = 0; i < nC; i++) for (const s of [-1, 1]) {
    const g = box(0.155, 0.02, 0.034, s * 0.066, 0, 0, 0, s * 0.5, 0); g.translate(0, 0.449, 0);
    cleats.push(g.applyMatrix4(new THREE.Matrix4().makeRotationX((i + (s > 0 ? 0.5 : 0)) / nC * Math.PI * 2)));
  }
  const rim = [put(new THREE.LatheGeometry([[0.3, -0.13], [0.305, -0.1], [0.27, -0.08], [0.262, 0], [0.27, 0.08], [0.305, 0.1], [0.3, 0.13]].map(([r, y]) => new THREE.Vector2(r, y)), low ? 24 : 40), 0, 0, 0, 0, 0, Math.PI / 2)];
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) rim.push(rod(V(s * 0.075, 0.05, 0), V(s * 0.095, 0.285, 0), 0.016, 6).applyMatrix4(new THREE.Matrix4().makeRotationX((i + s * 0.13) / 6 * Math.PI * 2)));
  rim.push(cyl(0.075, 0.075, 0.2, 18, 0, 0, 0, 0, 0, Math.PI / 2), cyl(0.045, 0.055, 0.26, 12, 0, 0, 0, 0, 0, Math.PI / 2));
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); return m; };
  const wheels = [inst(tyre, M.rubber, 4), inst(merge(cleats), M.tread, 4), inst(merge(rim), M.steel, 4)];
  for (const w of wheels) w.userData.wheel = true;       // (others.js turns them)
  const guards = [inst(merge([fender(-1)]), M.accent, 4)];
  // --- springs and wishbones, moved every frame between the hull and the wheels
  const links = inst(new THREE.CylinderGeometry(1, 1, 1, 7), M.steel, 28);
  class Coil extends THREE.Curve { getPoint(t) { const a = t * Math.PI * 2 * 7; return V(Math.cos(a) * 0.052, t - 0.5, Math.sin(a) * 0.052); } }
  const coils = inst(new THREE.TubeGeometry(new Coil(), low ? 60 : 130, 0.0085, 5), M.accent, 4);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = !low && !o.userData.noShadow; o.receiveShadow = !low; } });
  screen.castShadow = false;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), sc3 = V(1, 1, 1), t1 = V(0, 0, 0), t2 = V(0, 0, 0), mid = V(0, 0, 0), dir = V(0, 0, 0), E = new THREE.Euler();
  function between(mesh, i, a, b, r, len) {
    dir.subVectors(b, a); const l = dir.length();
    m4.compose(mid.addVectors(a, b).multiplyScalar(0.5), q.setFromUnitVectors(UP, dir.divideScalar(l || 1)), sc3.set(r, len ? l / len : l, r));
    if (mesh.isInstancedMesh) mesh.setMatrixAt(i, m4); else { mesh.position.copy(mid); mesh.quaternion.copy(q); mesh.scale.copy(sc3); }
  }
  const st = { sway: 0, swayV: 0, look: 0, flap: 0 };
  return {
    root, spot, eyes: EYES,
    // state: of car-physics.js; o: { dt, t, braking, lights 0..1, boost 0..1, air (density), dirt, inside, accel }
    pose(state, o) {
      let n = 0;
      for (let i = 0; i < 4; i++) {
        const W = state.wheels[i], h = HARD[i], s = Math.sign(h[0]), y = h[1] - REACH + W.comp, f = i < 2 ? -1 : 1;
        E.set(-W.turn, 0, 0); q2.setFromEuler(E); E.set(0, -W.steer, -s * (W.comp - 0.18) * 0.22); q.setFromEuler(E);
        t1.set(h[0], y, h[2]);
        const qw = q.clone(); m4.compose(t1, q.multiply(q2), sc3.set(1, 1, 1));
        for (const w of wheels) w.setMatrixAt(i, m4);
        m4.compose(t1, qw, sc3.set(s < 0 ? 1 : -1, 1, 1)); guards[0].setMatrixAt(i, m4.compose(t1, qw, sc3.set(1, 1, 1)));
        // wishbones: hull (two feet each) to the hub; the spring from the tub down to the lower one
        const hub = s * (Math.abs(h[0]) - 0.13), hull = s * 0.47;
        for (const [dy, r] of [[-0.13, 0.017], [0.11, 0.013]]) for (const dz of [-0.2, 0.2]) between(links, n++, t1.set(hull, dy * 0.8 - 0.02, h[2] + dz * 1.1), t2.set(hub, y + dy, h[2]), r);
        between(links, n++, t1.set(hub, y - 0.15, h[2]), t2.set(hub, y + 0.13, h[2]), 0.03);
        t1.set(s * (f < 0 ? 0.52 : 0.64), f < 0 ? 0.36 : 0.5, h[2] - f * 0.06); t2.set(s * (Math.abs(h[0]) - 0.24), y - 0.08, h[2]);
        between(links, n++, t1, t2, 0.02); between(coils, i, t1.lerp(t2, 0.04), t2.lerp(t1, 0.14), 1, 1);
        between(links, n++, t1.set(hub, y + 0.12, h[2] + 0.05), t2.set(s * (Math.abs(h[0]) - 0.02), y + 0.53, h[2] + 0.06), 0.012);     // the mudguard's stay
      }
      for (const m of [...wheels, ...guards, links, coils]) m.instanceMatrix.needsUpdate = true;
      // driver: hands, arms, a look into the bend, thrown about a little
      turn.rotation.z = -state.steer * 3.2;
      root.updateMatrixWorld(true);
      for (const [k, s] of [[0, -1], [1, 1]]) {
        t1.set(s * 0.155, 0.01, 0.03); turn.localToWorld(t1); root.worldToLocal(t1);
        const sh = V(DRIVER.x + s * 0.22, DRIVER.y + 0.5, DRIVER.z + 0.2), el = sh.clone().lerp(t1, 0.5).add(V(s * 0.09, -0.13, 0.02));
        between(arms[2 * k], 0, sh, el, 0.062); between(arms[2 * k + 1], 0, el, t1, 0.05); elbows[k].position.copy(el);
      }
      st.look += (-state.steer * 1.3 - st.look) * Math.min(1, o.dt * 6);
      head.rotation.set(THREE.MathUtils.clamp((o.accel ?? 0) * 0.012, -0.2, 0.2), st.look, -st.look * 0.25);
      head.visible = !o.inside;
      // antenna: a damped spring that lags behind; its pennant flutters only where there is air
      st.swayV += (-st.sway * 90 - st.swayV * 3 - (o.accel ?? 0) * 1.6 + Math.sin(o.t * 23) * Math.min(8, Math.abs(state.speed) * 0.25)) * Math.min(0.03, o.dt); st.sway = THREE.MathUtils.clamp(st.sway + st.swayV * Math.min(0.03, o.dt), -0.6, 0.6);
      whip.rotation.x = -st.sway * 0.8;
      const p = flagG.attributes.position.array, gust = o.air > 1e-3 ? Math.min(1, Math.abs(state.speed) * 0.06 + 0.15) : 0.05;
      st.flap += o.dt * (4 + Math.min(26, Math.abs(state.speed)));
      for (let i = 0; i < p.length; i += 3) p[i] = flat[i] + Math.sin(flat[i + 2] * 16 - st.flap) * 0.05 * gust * flat[i + 2] / 0.3;
      flagG.attributes.position.needsUpdate = true;
      // lights and flame
      const L = o.lights ?? 0; M.lens.color.setScalar(0.35 + 5 * L); M.tail.color.setRGB(o.braking ? 5 : 0.35 + 0.9 * L, o.braking ? 0.3 : 0.02, 0.02);
      glare.k = L; for (const h of halos) h.visible = L > 0.05;
      spot.visible = !!o.spot; spot.intensity = LAMPS * L;
      flame.visible = (o.boost ?? 0) > 0.02; flameM.uniforms.uT.value = o.t; flameM.uniforms.uP.value = o.boost ?? 0; flameM.uniforms.uVac.value = o.air > 0.02 ? 0 : 1;
      DIRT.uDirt.value = o.dirt ?? 0;
    },
    setDirtColor(c) { DIRT.uDirtC.value.copy(c); },
    drawScreen, nozzle: NOZZLE,
  };
}
