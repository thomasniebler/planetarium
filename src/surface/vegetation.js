// Vegetation for the surface worlds: a handful of procedural tree species (each one merged geometry with vertex
// colours, drawn as a single instanced mesh), and ground cover that follows the player (grass tufts on living worlds,
// pebbles on barren ones). Everything sways in the vertex shader in proportion to the air density, so nothing moves in
// a vacuum.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, fbm, noise3, patchMaterial, GLSL_NOISE } from './noise.js';

// ---- geometry helpers ---------------------------------------------------------------------------------------------
// Every part becomes non-indexed with position, normal, color, sway (0 = rigid .. 1 = moves freely) and glow.
function part(geo, color, { sway = () => 0, glow = 0, normals = null, shade = null } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = p.count;
  const col = new Float32Array(n * 3), sw = new Float32Array(n), gl = new Float32Array(n);
  const v = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i);
    if (normals) { normals(v, nn); g.attributes.normal.setXYZ(i, nn.x, nn.y, nn.z); }
    const k = shade ? shade(v) : 1;
    col[3 * i] = color.r * k; col[3 * i + 1] = color.g * k; col[3 * i + 2] = color.b * k;
    sw[i] = sway(v); gl[i] = glow;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
  g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  return g;
}
const place = (geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => geo.applyMatrix4(new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));

// A lumpy foliage clump: an icosphere pushed in and out by 3D noise. Normals bend away from the crown's centre so
// the whole crown shades as one soft volume rather than as facets; vertex colour darkens towards the inside/bottom
// (a cheap stand-in for the self-shadowing of a real leaf mass).
function clump(R, detail, cx, cy, cz, r, crown, leaf, swayK) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, s = R() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.3 * noise3(x * 1.8 + s, y * 1.8, z * 1.8, 5) + 0.16 * noise3(x * 5 + s, y * 5, z * 5, 9);
    p.setXYZ(i, cx + x * r * k, cy + y * r * k * 0.85, cz + z * r * k);
  }
  const c = new THREE.Vector3(...crown.c), tmp = new THREE.Vector3();
  return part(g, leaf, {
    sway: (v) => swayK * (0.6 + 0.4 * Math.max(0, (v.y - crown.c[1] + crown.r) / (2 * crown.r))),
    normals: (v, out) => out.copy(v).sub(c).normalize().lerp(tmp.set(v.x - cx, v.y - cy, v.z - cz).normalize(), 0.45).normalize(),
    shade: (v) => {
      tmp.copy(v).sub(c);
      const up = tmp.y / crown.r, out = tmp.length() / crown.r;
      return Math.max(0.35, Math.min(1.15, 0.55 + 0.3 * up + 0.35 * out));
    },
  });
}

function trunk(R, h, r0, r1, bark, segs = 7, lean = 0) {
  const g = new THREE.CylinderGeometry(r1, r0, h, segs, 4);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h;
    p.setX(i, p.getX(i) + lean * y * y * h);   // gentle curve
  }
  g.computeVertexNormals();
  return part(g, bark, { sway: (v) => 0.12 * Math.pow(Math.max(0, v.y / h), 2), shade: (v) => 0.6 + 0.4 * Math.min(1, v.y / 1.5) });
}

// ---- species ---------------------------------------------------------------------------------------------------------
// Each returns { geo, crownY, crownR, height } in metres for a unit-scale instance.
const SPECIES = {
  broadleaf(R, low, leaf, bark) {
    const H = 2.4 + R() * 1.2, parts = [trunk(R, H + 0.8, 0.24, 0.1, bark, low ? 5 : 7)];
    const crown = { c: [0, H + 1.2, 0], r: 2.0 };
    if (!low) {
      for (let i = 0; i < 3; i++) {   // three main limbs
        const a = i / 3 * Math.PI * 2 + R(), b = new THREE.CylinderGeometry(0.05, 0.1, 1.6, 5);
        b.translate(0, 0.8, 0);
        place(b, 0, H * 0.7, 0, 0, a, 0.75);
        parts.push(part(b, bark, { sway: () => 0.1 }));
      }
    }
    const n = low ? 4 : 11;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 * 2.6 + R() * 0.6, d = i === 0 ? 0 : 0.8 + R() * 0.8;
      const y = crown.c[1] + (i === 0 ? 0.4 : (R() - 0.45) * 1.6);
      const r = i === 0 ? 1.25 : (low ? 0.8 : 0.6) + R() * 0.4;
      const tint = leaf.clone().offsetHSL((R() - 0.5) * 0.04, 0, (R() - 0.5) * 0.08);
      parts.push(clump(R, low ? 0 : 1, Math.cos(a) * d, y, Math.sin(a) * d, r, crown, tint, 0.35));
    }
    return { geo: mergeGeometries(parts), crownY: crown.c[1], crownR: 2.0, height: H };
  },
  conifer(R, low, leaf, bark) {
    const Ht = 8 + R() * 3, parts = [trunk(R, Ht * 0.95, 0.22, 0.05, bark, low ? 5 : 7)];
    const layers = low ? 5 : 8;
    const dark = leaf.clone().multiplyScalar(0.55).lerp(new THREE.Color(0.1, 0.2, 0.18), 0.35);
    for (let k = 0; k < layers; k++) {
      const f = k / (layers - 1), y0 = 1.2 + f * (Ht - 2.4), r = 2.1 * (1 - f * 0.85) + 0.15, h = 1.9 - f * 0.6;
      const g = new THREE.ConeGeometry(r, h, low ? 7 : 11, 2, true);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {   // ragged, drooping skirt
        const x = p.getX(i), z = p.getZ(i), y = p.getY(i), rr = Math.hypot(x, z);
        if (rr > 1e-3) {
          const j = 1 + 0.18 * noise3(x * 2 + k, y, z * 2, 3);
          p.setXYZ(i, x * j, y - 0.25 * (rr / r) * (rr / r), z * j);
        }
      }
      g.translate(0, y0 + h / 2, 0);
      const cy = y0 + h / 2;
      parts.push(part(g, dark.clone().multiplyScalar(0.8 + 0.25 * f + 0.1 * R()), {
        sway: (v) => 0.25 * (v.y / Ht) * (v.y / Ht) + 0.05,
        normals: (v, out) => out.set(v.x, (v.y - cy) * 0.6 + 0.5, v.z).normalize(),
        shade: (v) => 0.6 + 0.5 * Math.min(1, Math.hypot(v.x, v.z) / Math.max(0.3, r)),
      }));
    }
    return { geo: mergeGeometries(parts), crownY: Ht * 0.45, crownR: 2.0, height: Ht * 0.3 };
  },
  // A bulbous alien "lantern tree": a curved stem, a domed cap with pale spots, glowing pods hanging underneath.
  lantern(R, low, leaf, bark) {
    const H = 3.5 + R() * 2.5, parts = [];
    const hsl = {}; leaf.getHSL(hsl);
    const stem = new THREE.Color().setHSL((hsl.h + 0.45) % 1, 0.35, 0.35);
    parts.push(trunk(R, H, 0.3, 0.14, stem, low ? 6 : 9, 0.06));
    const cap = new THREE.SphereGeometry(1, low ? 10 : 18, low ? 6 : 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const p = cap.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      p.setXYZ(i, x * 2.1, y * 1.2 + 0.12 * noise3(x * 3, y * 3, z * 3, 4), z * 2.1);
    }
    cap.computeVertexNormals();
    place(cap, 0.06 * H, H - 0.3, 0);
    const capC = leaf.clone().lerp(new THREE.Color(1, 1, 1), 0.08);
    parts.push(part(cap, capC, {
      sway: () => 0.3,
      shade: (v) => {
        const spot = noise3(v.x * 2.2, v.y * 2.2, v.z * 2.2, 11) > 0.45 ? 1.45 : 1;
        return spot * (0.6 + 0.5 * Math.min(1, (v.y - H + 0.3) / 1.2));
      },
    }));
    // underside gills (darker disc)
    const under = new THREE.CircleGeometry(2.05, low ? 10 : 18); under.rotateX(Math.PI / 2); place(under, 0.06 * H, H - 0.32, 0);
    parts.push(part(under, capC.clone().multiplyScalar(0.35), { sway: () => 0.3 }));
    const pods = low ? 3 : 6, glowC = new THREE.Color().setHSL((hsl.h + 0.15) % 1, 0.9, 0.65);
    for (let i = 0; i < pods; i++) {
      const a = i / pods * Math.PI * 2 + R(), d = 1.0 + R() * 0.8, L = 0.4 + R() * 0.7;
      const st = new THREE.CylinderGeometry(0.015, 0.015, L, 3); place(st, 0.06 * H + Math.cos(a) * d, H - 0.3 - L / 2, Math.sin(a) * d);
      parts.push(part(st, stem, { sway: () => 0.5 }));
      const pod = new THREE.IcosahedronGeometry(0.13, low ? 0 : 1); place(pod, 0.06 * H + Math.cos(a) * d, H - 0.35 - L, Math.sin(a) * d, 0, 0, 0, 1, 1.4, 1);
      parts.push(part(pod, glowC, { sway: () => 0.7, glow: 1 }));
    }
    return { geo: mergeGeometries(parts), crownY: H - 0.1, crownR: 2.1, height: H };
  },
  palm(R, low, leaf, bark) {
    const H = 5 + R() * 2.5, lean = 0.12 + R() * 0.1, parts = [trunk(R, H, 0.2, 0.13, bark, low ? 5 : 7, lean)];
    const top = [lean * H, H, 0], fr = low ? 6 : 9;
    for (let i = 0; i < fr; i++) {
      const a = i / fr * Math.PI * 2 + R() * 0.3, L = 2.6 + R() * 0.8;
      const g = new THREE.PlaneGeometry(0.55, L, 1, low ? 3 : 6);
      g.translate(0, L / 2, 0);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {   // arch outwards and droop, folded into a shallow V
        const t = p.getY(k) / L, x = p.getX(k);
        p.setXYZ(k, x * (1 - 0.6 * t), Math.sin(t * 1.6) * L * 0.45 - t * t * L * 0.55 - Math.abs(x) * 0.3, t * L * 0.9);
      }
      g.computeVertexNormals();
      place(g, top[0], top[1], top[2], 0, a, 0);
      parts.push(part(g, leaf.clone().multiplyScalar(0.8 + 0.3 * R()), {
        sway: (v) => 0.2 + 0.5 * Math.min(1, Math.hypot(v.x - top[0], v.z) / L),
        normals: (v, out) => out.set(0, 1, 0),
      }));
    }
    for (let i = 0; i < 3; i++) {
      const c = new THREE.IcosahedronGeometry(0.14, 0); place(c, top[0] + Math.cos(i * 2.1) * 0.2, H - 0.25, Math.sin(i * 2.1) * 0.2);
      parts.push(part(c, new THREE.Color(0.35, 0.25, 0.1), { sway: () => 0.1 }));
    }
    return { geo: mergeGeometries(parts), crownY: H, crownR: 2.4, height: H };
  },
  bush(R, low, leaf) {
    const parts = [], crown = { c: [0, 0.6, 0], r: 1.0 }, n = low ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, d = i ? 0.5 : 0;
      parts.push(clump(R, low ? 0 : 1, Math.cos(a) * d, 0.45 + R() * 0.2, Math.sin(a) * d, 0.5 + R() * 0.3, crown,
        leaf.clone().multiplyScalar(0.8 + 0.3 * R()), 0.2));
    }
    return { geo: mergeGeometries(parts), crownY: 0.55, crownR: 0.9, height: 0.3 };
  },
};

export function vegetationMaterial(low, windK) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const u = { uTime: { value: 0 }, uWind: { value: windK } };
  mat.userData.u = u;
  patchMaterial(mat, 'veg' + (low ? '-low' : ''), {
    uniforms: u,
    vertexPars: 'attribute float sway; attribute float glow; varying float vGlow; varying float vSw; varying vec3 vOP; uniform float uTime; uniform float uWind;',
    vertexBegin: `
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
      #endif
      float ph = uTime * 1.1 + ip.x * 0.045 + ip.z * 0.061;
      float gust = 0.6 + 0.4 * sin(uTime * 0.23 + ip.x * 0.004);
      transformed.x += sway * (sin(ph) * 0.6 + sin(ph * 2.3 + 1.0) * 0.25) * uWind * gust;
      transformed.z += sway * sin(ph * 0.8 + 2.0) * 0.4 * uWind * gust;
      transformed += objectNormal * sway * 0.04 * sin(uTime * 6.0 + position.x * 3.0 + position.y * 2.0) * uWind;
      vGlow = glow; vSw = sway; vOP = position;`,
    fragPars: `varying float vGlow; varying float vSw; varying vec3 vOP; ${low ? '' : GLSL_NOISE}`,
    // leafy break-up of the foliage masses: small dark gaps between leaf clusters (normal quality only)
    fragColor: low ? '' : `
      float lf = svn(vOP.xy * 7.0 + vOP.z * 5.0) * 0.6 + svn(vOP.zy * 17.0 - vOP.x * 11.0) * 0.4;
      diffuseColor.rgb *= mix(1.0, 0.55 + 0.75 * lf, smoothstep(0.15, 0.3, vSw));`,
    // foliage lets some light through: a little self-illumination keeps shaded sides from going dead black
    fragEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.5;',
  });
  return mat;
}

// Build the trees of a world. placeOk(x, z) -> ground height or null. Returns { meshes, list, kill(t), update(t) }.
export function createTrees({ spec, R, low, H, placeOk, count, windK }) {
  const kind = spec.kind, isOcean = kind === 'ocean';
  const leaf = new THREE.Color().fromArray(isOcean ? spec.colors.ground2 : spec.colors.ground), hsl = {};
  leaf.getHSL(hsl);
  const leafC = new THREE.Color().setHSL(hsl.h, Math.min(0.85, hsl.s * 1.15 + 0.05), Math.max(0.12, hsl.l * 0.85));
  const bark = new THREE.Color(0.2, 0.14, 0.1).lerp(new THREE.Color().fromArray(spec.colors.ground2), 0.15);
  let kinds;
  if (isOcean) kinds = [['palm', 1], ['bush', 0.6]];
  else if (spec.real === false) kinds = R() < 0.5 ? [['lantern', 0.6], ['broadleaf', 0.4], ['bush', 0.5]] : [['lantern', 0.7], ['conifer', 0.3], ['bush', 0.5]];
  else kinds = [['broadleaf', 0.55], ['conifer', 0.45], ['bush', 0.6]];
  const mat = vegetationMaterial(low, windK);
  const variants = kinds.map(([name, w], k) => {
    const SR = rng(spec.seed * 31 + k * 977);
    const g = SPECIES[name](SR, low, name === 'conifer' ? leafC.clone().offsetHSL(0.02, 0, -0.04) : leafC, bark);
    return { name, w, ...g };
  });
  const totalW = variants.reduce((a, v) => a + v.w, 0);
  const meshes = [], list = [];
  const counts = variants.map((v) => Math.round(count * v.w / totalW));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  variants.forEach((v, k) => {
    const n = counts[k];
    const mesh = new THREE.InstancedMesh(v.geo, mat, Math.max(1, n));
    mesh.castShadow = !low; mesh.receiveShadow = !low;
    let used = 0;
    for (let i = 0; i < n; i++) {
      let x, z, y = null;
      for (let tries = 0; tries < 16 && y === null; tries++) {
        const a = R() * Math.PI * 2, d = isOcean ? 12 + R() * 45 : 16 + Math.pow(R(), 0.65) * 650;
        x = Math.cos(a) * d; z = Math.sin(a) * d;
        // forests: trees cluster where a large-scale noise says the soil is good
        if (!isOcean && fbm(x / 380, z / 380, spec.seed + 77, 2) < -0.15 + 0.3 * R() - 0.2) continue;
        y = placeOk(x, z);
      }
      if (y === null) continue;
      const s = v.name === 'bush' ? 0.7 + R() * 0.8 : 0.75 + R() * 0.65;
      q.setFromAxisAngle(up, R() * Math.PI * 2);
      mesh.setMatrixAt(used, m4.compose(new THREE.Vector3(x, y - 0.15 * s, z), q, new THREE.Vector3(s, s * (0.9 + R() * 0.25), s)));
      mesh.setColorAt(used, col.setRGB(0.88 + 0.24 * R(), 0.88 + 0.24 * R(), 0.88 + 0.2 * R()));
      list.push({ x, z, y, h: v.height * s, cy: y + v.crownY * s, cs: v.crownR * s * 0.55, alive: true, i: used, mesh });
      used++;
    }
    mesh.count = used;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    meshes.push(mesh);
  });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    meshes, list, mat,
    kill(t) { t.mesh.setMatrixAt(t.i, zero); t.mesh.instanceMatrix.needsUpdate = true; },
    update(time) { mat.userData.u.uTime.value = time; },
    dispose() { variants.forEach((v) => v.geo.dispose()); mat.dispose(); },
  };
}

// ---- ground cover around the player ----------------------------------------------------------------------------------
// N instances live on a torus of side S around the camera: each instance keeps a fixed offset inside its S x S cell
// and jumps by whole multiples of S when the player walks, so only the few instances that cross the edge are
// re-placed (and re-sampled for terrain height) per frame. They shrink smoothly to nothing towards the edge.
function bladeClump(low) {
  const blades = low ? 2 : 4, segs = 3, pos = [], nor = [], col = [], sw = [], idx = [];
  const R = rng(17);
  for (let b = 0; b < blades; b++) {
    const a = R() * Math.PI, ox = (R() - 0.5) * 0.25, oz = (R() - 0.5) * 0.25, h = 0.6 + R() * 0.4, bend = 0.15 + R() * 0.25, w = 0.035 + R() * 0.02;
    const ca = Math.cos(a), sa = Math.sin(a), base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, y = t * h, f = bend * t * t, ww = w * (1 - t * 0.85);
      for (const side of [-1, 1]) {
        pos.push(ox + ca * ww * side - sa * f, y, oz + sa * ww * side + ca * f);
        nor.push(-sa * 0.4, 1, ca * 0.4);
        const k = 0.35 + 0.75 * t;            // dark roots (occluded by the tuft), light tips
        col.push(k, k, k); sw.push(t * t);
      }
      if (s < segs) { const i = base + s * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sw, 1));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(new Float32Array(sw.length), 1));
  g.setIndex(idx);
  return g;
}

export function createGroundCover({ spec, H, ok, low, windK, mode, colors, rockGeo }) {
  const grass = mode === 'grass';
  const S = grass ? 56 : 44, N = grass ? (low ? 0 : 5200) : (low ? 0 : 1400);
  if (!N) return null;
  const geo = grass ? bladeClump(low) : rockGeo;
  const mat = grass ? vegetationMaterial(low, windK) : new THREE.MeshLambertMaterial({ color: 0xffffff });
  if (grass) {
    mat.side = THREE.DoubleSide;
    // fade out towards the edge of the patch by shrinking (no alpha blending needed)
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float gd = length(instanceMatrix[3].xz - cameraPosition.xz);
          transformed *= smoothstep(${(S * 0.5).toFixed(1)}, ${(S * 0.36).toFixed(1)}, gd);
        #endif`);
    };
    mat.customProgramCacheKey = () => 'grass';
  }
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  mesh.receiveShadow = !low;
  const R = rng(spec.seed * 5 + 3);
  const off = new Float32Array(N * 2), cell = new Int32Array(N * 2).fill(1 << 30), scl = new Float32Array(N), rot = new Float32Array(N);
  const base = new THREE.Color().fromArray(grass && spec.kind !== 'ocean' ? spec.colors.ground : spec.colors.ground2), hsl = {};
  base.getHSL(hsl);
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    off[2 * i] = R() * S; off[2 * i + 1] = R() * S;
    scl[i] = grass ? 0.28 + R() * 0.3 : 0.04 + Math.pow(R(), 3) * 0.25;
    rot[i] = R() * 6.28;
    if (grass) {
      const dry = R() < 0.22;   // some straw-coloured blades mixed in
      c.setHSL((hsl.h + (dry ? -0.07 : (R() - 0.5) * 0.06) + 1) % 1, Math.min(1, hsl.s * (dry ? 0.55 : 0.7 + 0.4 * R())), hsl.l * (dry ? 1.2 : 0.6 + 0.6 * R()));
    }
    else c.copy(base).multiplyScalar(0.55 + 0.6 * R());
    mesh.setColorAt(i, c);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  function update(cx, cz, time) {
    let dirty = false;
    for (let i = 0; i < N; i++) {
      const ox = off[2 * i], oz = off[2 * i + 1];
      const kx = Math.round((cx - ox) / S), kz = Math.round((cz - oz) / S);
      if (kx === cell[2 * i] && kz === cell[2 * i + 1]) continue;
      cell[2 * i] = kx; cell[2 * i + 1] = kz;
      const x = ox + kx * S, z = oz + kz * S;
      const y = ok(x, z);
      let s = y === null ? 0 : scl[i];
      // patchy: thick tufts in some places, bare ground in others
      if (s && grass) s *= Math.max(0, Math.min(1, 0.5 + 1.6 * fbm(x / 9, z / 9, 5, 2)));
      if (s && !grass) s *= fbm(x / 6, z / 6, 9, 2) > -0.1 ? 1 : 0.3;
      e.set(grass ? 0 : rot[i], rot[i], 0);
      m4.compose(v.set(x, (y ?? 0) - (grass ? 0.02 : s * 0.3), z), q.setFromEuler(e), s3.set(s, s * (grass ? 1 : 0.7), s));
      mesh.setMatrixAt(i, m4);
      dirty = true;
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
    if (grass) mat.userData.u.uTime.value = time;
  }
  return { mesh, update, dispose() { if (grass) geo.dispose(); mat.dispose(); } };
}

