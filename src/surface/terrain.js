// Terrain for the surface worlds: a CPU height function per world kind (used for the mesh, walking and placement)
// and a polar-grid mesh centred on the player whose rings grow exponentially outwards (fine underfoot, coarse at the
// horizon). The ground curves away as x^2 / 2R (the sagitta of a sphere of radius R), so Phobos has a horizon ~190 m
// away while on Earth it is ~4.7 km away for a 1.7 m eye height.
import * as THREE from 'three';
import { fbm, ridged, noise, hash, smooth, GLSL_NOISE, patchMaterial } from './noise.js';

function craters(x, z, s, S, dens) {
  const cx = Math.floor(x / S), cz = Math.floor(z / S);
  let h = 0;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const i = cx + di, j = cz + dj;
      if (hash(i, j, s) > dens) continue;
      const r = S * (0.12 + 0.33 * hash(i, j, s + 37));
      const dx = x - (i + hash(i, j, s + 11)) * S, dz = z - (j + hash(i, j, s + 23)) * S;
      const q2 = (dx * dx + dz * dz) / (r * r);
      if (q2 > 4) continue;
      const q = Math.sqrt(q2);
      // bowl (depth ~ a fifth of the diameter for fresh craters, softened) plus a raised rim
      h += (q < 1 ? 0.22 * r * (q2 - 1) : 0) + 0.06 * r * Math.exp(-(q - 1) * (q - 1) * 9);
    }
  }
  return h;
}

// Returns { H(x,z) height incl. curvature, raw(x,z), aux(x,z) 0..1 (lava glow), water: level|null, h0 }
export function heightField(spec) {
  const kind = spec.kind, s = (spec.seed | 0) % 100000;
  const R = Math.max(1000, spec.radiusKm * 1000);
  const ang = hash(1, 2, s) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
  const vAng = hash(3, 4, s) * Math.PI * 2, vDist = 3200 + 1500 * hash(5, 6, s);
  const vx = Math.cos(vAng) * vDist, vz = Math.sin(vAng) * vDist;   // lava world volcano
  const islandR = 70 + 45 * hash(7, 8, s);
  let raw, aux = () => 0, water = null;

  if (kind === 'rock') {
    raw = (x, z) => {
      const r = Math.hypot(x, z);
      return 5 * fbm(x / 160, z / 160, s, 4) + 30 * fbm(x / 1500, z / 1500, s + 7, 3)
        + craters(x, z, s, 700, 0.4) + craters(x, z, s + 1, 170, 0.5) + craters(x, z, s + 2, 45, 0.55)
        + smooth(2500, 9000, r) * 380 * ridged(x / 5000, z / 5000, s + 3, 3);
    };
  } else if (kind === 'desert') {
    raw = (x, z) => {
      const r = Math.hypot(x, z);
      // transverse dunes: gentle windward slope, steep slip face, crests meandering with noise
      const d = (x * ca + z * sa) / 48 + 1.4 * fbm(x / 260, z / 260, s + 5, 3);
      const f = d - Math.floor(d);
      let saw = f < 0.72 ? f / 0.72 : (1 - f) / 0.28; saw = saw * saw * (3 - 2 * saw);
      const mask = smooth(-0.15, 0.35, fbm(x / 650, z / 650, s + 9, 3));
      const mesa = smooth(0.35, 0.5, fbm(x / 2600, z / 2600, s + 13, 3)) * smooth(2000, 6000, r);
      return 4.5 * mask * saw + 10 * fbm(x / 500, z / 500, s, 4) + 35 * fbm(x / 2500, z / 2500, s + 2, 3)
        + craters(x, z, s + 3, 650, 0.18) + 260 * mesa;
    };
  } else if (kind === 'ice') {
    raw = (x, z) => {
      const r = Math.hypot(x, z);
      const m = ridged(x / 1100, z / 1100, s + 3, 4);
      return 1.2 * fbm(x / 110, z / 110, s, 3) + 7 * fbm(x / 800, z / 800, s + 1, 3)
        + smooth(700, 3800, r) * 520 * m * m;
    };
  } else if (kind === 'lava') {
    const chan = (x, z) => {
      const w = 0.9 * fbm(x / 900, z / 900, s + 30, 2);
      return 1 - smooth(0.015, 0.07, Math.abs(fbm(x / 420 + w, z / 420 - w, s + 21, 3)));
    };
    const cone = (x, z) => {
      const dv = Math.hypot(x - vx, z - vz);
      let h = 950 * Math.pow(Math.max(0, 1 - dv / 3000), 1.7);
      if (dv < 260) h -= (1 - dv / 260) * 140;
      return h;
    };
    raw = (x, z) => 3.5 * fbm(x / 55, z / 55, s, 4) + 16 * fbm(x / 400, z / 400, s + 1, 3) - 3 * chan(x, z) + cone(x, z);
    aux = (x, z) => Math.max(chan(x, z), smooth(330, 150, Math.hypot(x - vx, z - vz)));
  } else if (kind === 'ocean') {
    water = 0;
    raw = (x, z) => {
      const r = Math.hypot(x, z), rr = r + 22 * fbm(x / 70, z / 70, s, 3);
      const isl = smooth(islandR, islandR * 0.3, rr);
      // a few other islands far out
      const S = 2600, i = Math.floor(x / S), j = Math.floor(z / S);
      let far = 0;
      if (hash(i, j, s + 5) < 0.35 && (i || j)) {
        const d = Math.hypot(x - (i + 0.5) * S, z - (j + 0.5) * S), rad = 150 + 400 * hash(i, j, s + 6);
        far = Math.max(0, 1 - d / rad); far = 70 * far * far * (1 + 0.4 * fbm(x / 90, z / 90, s + 8, 2));
      }
      return -10 - 25 * smooth(islandR, islandR * 5, r) + 16.5 * isl + 1.3 * fbm(x / 22, z / 22, s + 1, 3) * isl + far;
    };
  } else if (kind === 'terran') {
    raw = (x, z) => {
      const r = Math.hypot(x, z), m = ridged(x / 4200, z / 4200, s + 3, 4);
      return 2.5 * fbm(x / 80, z / 80, s, 3) + 20 * fbm(x / 450, z / 450, s + 2, 4) + 55 * fbm(x / 2200, z / 2200, s + 4, 3)
        + smooth(1500, 7000, r) * 750 * m * m;
    };
  } else if (kind === 'city') {
    raw = (x, z) => 1.2 * fbm(x / 900, z / 900, s, 2);
  } else { // gas: no ground at all (the platform is handled by the caller)
    raw = () => -1e6;
  }

  const h0 = raw(0, 0);
  // Flatten a landing pad around the origin (the ship and the player stand there).
  const flat = (x, z) => smooth(18, 70, Math.hypot(x, z));
  const H = (x, z) => {
    const t = flat(x, z);
    return h0 + (raw(x, z) - h0) * t - (x * x + z * z) / (2 * R);
  };
  if (kind === 'terran') {
    water = h0 - 3 - 5 * hash(9, 9, s);
  }
  const auxF = (x, z) => aux(x, z) * flat(x, z);
  return { H, raw, aux: auxF, water, h0, R };
}

// ---- mesh ----------------------------------------------------------------------------------------------------------

function polarGrid(N, M) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * M * 3), 3));
  const idx = [];
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M;
      idx.push(a, b, c, b, d, c);
    }
  }
  g.setIndex(idx);
  return g;
}

export function ringRadii(N, Rmax, near = 2.5) {
  const a = Math.log(Rmax / near + 1), out = new Float32Array(N);
  for (let i = 0; i < N; i++) out[i] = near * (Math.exp(a * i / (N - 1)) - 1);
  return out;
}

const TERRAIN_GLSL = {
  vertexPars: 'attribute float aux; varying float vAux; varying vec3 vWP; varying vec3 vWN;',
  vertexMain: 'vAux = aux; vWP = sWorld.xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);',
};

// Per-kind procedural albedo, bump height (hd, metres) and emission (glow). Runs per fragment: keep it short.
const KIND_FRAG = {
  rock: `
    col = mix(uC1, uC2, smoothstep(0.25, 0.75, n1));
    col *= 0.82 + 0.3 * n2;
    col = mix(col, uC2 * 0.75, smoothstep(0.2, 0.55, slope));
    vec2 vo = svor(wp.xz * 0.08);
    float q = vo.x / 0.38, cf = 1.0 - smoothstep(0.3, 1.2, fw * 0.08 * 8.0);
    hd = ((q < 1.0 ? (q * q - 1.0) * 0.5 : 0.0) + 0.12 * exp(-(q - 1.0) * (q - 1.0) * 8.0)) * cf;
    hd += (n3 - 0.5) * 0.08 * fade + (n2 - 0.5) * 0.15;
    col *= 0.94 + 0.1 * smoothstep(0.6, 1.0, q) * cf;`,
  desert: `
    col = mix(uC1, uC2, smoothstep(0.3, 0.7, n1));
    col *= 0.88 + 0.22 * n2;
    col = mix(col, uC2 * 0.8, smoothstep(0.25, 0.6, slope));
    float rip = sin(dot(wp.xz, uWind) * 6.0 + n2 * 4.0);
    hd = rip * 0.025 * fade + (n3 - 0.5) * 0.05 * fade + (n2 - 0.5) * 0.25;
    col *= 0.96 + 0.06 * rip * fade;`,
  ice: `
    col = mix(uC1, uC2, smoothstep(0.35, 0.75, n1));
    vec2 vo = svor(wp.xz * 0.018);
    float edge = vo.y - vo.x;
    float tw = 0.03 + fw * 0.018 * 2.0;
    float trough = (1.0 - smoothstep(0.0, tw, edge)) * (1.0 - smoothstep(0.5, 3.0, fw * 0.018 * 40.0)); // convection cells
    col = mix(col, uC2 * 0.9, trough * 0.3);
    col = mix(col, uC2 * 0.85, smoothstep(0.2, 0.55, slope));
    hd = (n2 - 0.5) * 0.25 + (n3 - 0.5) * 0.05 * fade;
    col *= 0.93 + 0.12 * n2;
`,
  lava: `
    col = mix(uC1, uC2, smoothstep(0.3, 0.7, n1)) * (0.75 + 0.4 * n2);
    vec2 vo = svor(wp.xz * 0.11 + 3.0);
    float cw = 0.03 + fw * 0.11 * 1.2;
    float crack = (1.0 - smoothstep(0.0, cw, vo.y - vo.x)) * (1.0 - smoothstep(0.3, 1.5, fw * 0.11 * 6.0));
    crack *= 0.25 + 0.75 * uHot;          // cold volcanic moons (Io) only get faint fissures
    hd = (n2 - 0.5) * 0.4 + (n3 - 0.5) * 0.06 * fade;
    float flow = svn(wp.xz * 0.06 + vec2(uTime * 0.05, -uTime * 0.03));
    float lava = smoothstep(0.35, 0.8, vAux);
    float hotZone = smoothstep(0.5 - 0.35 * uHot, 0.7 - 0.3 * uHot, n1);
    vec3 hot = mix(vec3(1.0, 0.18, 0.02), vec3(1.0, 0.6, 0.12), flow);
    col = mix(col, col * 0.55, crack);
    col = mix(col, vec3(0.05, 0.02, 0.01), lava);
    glow += hot * crack * hotZone * (0.6 + 0.6 * uHot) + hot * lava * (1.6 + flow);
    glow += vec3(0.5, 0.1, 0.02) * uHot * 0.06 * (1.0 - lava);
    hd += lava * (flow - 0.5) * 0.3;`,
  ocean: `
    float wet = smoothstep(1.2, 0.2, wp.y - uWater);
    col = mix(uC1, uC2, smoothstep(0.3, 0.75, n1)) * (0.85 + 0.25 * n2);
    col = mix(col, uC1 * vec3(1.05, 0.98, 0.85), smoothstep(2.2, 0.8, wp.y - uWater));
    col *= 1.0 - wet * 0.45;
    hd = (n2 - 0.5) * 0.2 + (n3 - 0.5) * 0.05 * fade;`,
  terran: `
    float above = wp.y - uWater;
    col = mix(uC1, uC1 * 0.65, smoothstep(0.3, 0.8, n1));
    col *= 0.85 + 0.3 * n2;
    col = mix(col, uC2, smoothstep(0.18, 0.45, slope));
    col = mix(col, vec3(0.62, 0.57, 0.45), smoothstep(1.6, 0.6, above));
    col = mix(col, vec3(0.92, 0.94, 0.98), smoothstep(380.0, 470.0, wp.y + n1 * 60.0) * smoothstep(0.6, 0.3, slope));
    hd = (n3 - 0.5) * 0.12 * fade + (n2 - 0.5) * 0.4;
    float tuft = svn(wp.xz * 3.0);
    col *= 0.9 + 0.2 * tuft * fade;`,
  city: `
    vec2 cell = wp.xz / 52.0;
    vec2 fc = abs(fract(cell + 0.5) - 0.5) * 52.0;      // distance from street centre lines
    float street = 1.0 - smoothstep(5.5, 6.5, min(fc.x, fc.y));
    float plaza = smoothstep(46.0, 44.0, length(wp.xz));
    vec2 tile = abs(fract(wp.xz / 2.0) - 0.5);
    float grout = smoothstep(0.47, 0.5, max(tile.x, tile.y));
    col = mix(uC1, uC2 * 0.6, street * (1.0 - plaza));
    col *= 0.9 + 0.15 * n2;
    col = mix(col, col * 0.75, grout * fade * max(plaza, 1.0 - street));
    float ring = smoothstep(0.6, 0.0, abs(length(wp.xz) - 30.0)) * plaza;
    glow += vec3(0.5, 0.8, 1.0) * ring * (0.25 + 0.6 * (1.0 - uDay));
    float lane = street * (1.0 - plaza) * (1.0 - smoothstep(0.1, 0.4, min(fc.x, fc.y))) * step(0.5, fract(dot(wp.xz, vec2(1.0)) / 6.0));
    glow += vec3(1.0, 0.8, 0.4) * lane * (0.1 + 0.6 * (1.0 - uDay));
    hd = -grout * 0.01 * fade;`,
};

export function terrainMaterial(spec, low) {
  const c = spec.colors || {};
  const kind = KIND_FRAG[spec.kind] ? spec.kind : 'rock';
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const u = {
    uC1: { value: new THREE.Color().fromArray(c.ground || [0.5, 0.5, 0.5]) },
    uC2: { value: new THREE.Color().fromArray(c.ground2 || c.ground || [0.4, 0.4, 0.4]) },
    uTime: { value: 0 },
    uDay: { value: 1 },
    uWater: { value: -1e6 },
    uWind: { value: new THREE.Vector2(1, 0) },
    uHot: { value: Math.min(1, Math.max(0, ((spec.tempK || 200) - 300) / 900)) },
  };
  mat.userData.u = u;
  patchMaterial(mat, 'terrain-' + kind + (low ? '-low' : ''), {
    uniforms: u,
    ...TERRAIN_GLSL,
    fragPars: `${GLSL_NOISE}
      uniform vec3 uC1; uniform vec3 uC2; uniform float uTime; uniform float uDay; uniform float uWater; uniform vec2 uWind; uniform float uHot;
      varying float vAux; varying vec3 vWP; varying vec3 vWN;`,
    fragColor: `
      vec3 wp = vWP; vec3 wn = normalize(vWN);
      float slope = 1.0 - wn.y;
      float dist = length(vViewPosition);
      float fade = 1.0 - smoothstep(15.0, ${low ? '60.0' : '140.0'}, dist);
      float fw = length(fwidth(wp.xz));                 // metres per pixel: fade detail before it aliases
      float n1 = sfbm(wp.xz * 0.012);
      float n2 = mix(0.5, svn(wp.xz * 0.4), 1.0 - smoothstep(0.6, 2.0, fw * 0.4));
      float n3 = mix(0.5, svn(wp.xz * 3.1), 1.0 - smoothstep(0.4, 1.5, fw * 3.1));
      vec3 col = uC1; float hd = 0.0; vec3 glow = vec3(0.0);
      ${KIND_FRAG[kind]}
      diffuseColor.rgb = col;`,
    fragNormal: 'normal = sbump(-vViewPosition, normal, hd);',
    fragEmissive: 'totalEmissiveRadiance += glow;',
  });
  return mat;
}

export function createTerrain(spec, hf, low) {
  const N = low ? 84 : 128, M = low ? 112 : 168;
  const Rmax = Math.min(40000, Math.max(500, Math.sqrt(2 * hf.R * 160) * 1.3));
  const radii = ringRadii(N, Rmax, 2.2);
  const geo = polarGrid(N, M);
  const aux = new Float32Array(N * M);
  geo.setAttribute('aux', new THREE.BufferAttribute(aux, 1));
  const cosT = new Float32Array(M), sinT = new Float32Array(M);
  for (let j = 0; j < M; j++) { cosT[j] = Math.cos(j / M * Math.PI * 2); sinT[j] = Math.sin(j / M * Math.PI * 2); }
  const mat = terrainMaterial(spec, low);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const centre = new THREE.Vector2(1e9, 1e9);

  function build(cx, cz) {
    centre.set(cx, cz);
    const p = geo.attributes.position.array;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const k = i * M + j, x = cx + radii[i] * cosT[j], z = cz + radii[i] * sinT[j];
        p[3 * k] = x; p[3 * k + 1] = hf.H(x, z); p[3 * k + 2] = z;
        aux[k] = spec.kind === 'lava' ? hf.aux(x, z) : 0;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aux.needsUpdate = true;
    geo.computeVertexNormals();
  }
  build(0, 0);
  return {
    mesh, Rmax,
    // Re-centre the fine part of the grid under the player once they have walked far enough.
    follow(x, z) { if (Math.hypot(x - centre.x, z - centre.y) > 45) build(x, z); },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

// Water: same polar layout at a constant level (with curvature); waves from a few travelling sines in the shader.
export function createWater(spec, hf, level, Rmax, low, colors) {
  const N = low ? 60 : 90, M = low ? 96 : 128;
  const radii = ringRadii(N, Rmax, 3);
  const geo = polarGrid(N, M);
  const mat = new THREE.MeshPhongMaterial({
    color: colors.water, specular: 0x666666, shininess: 90, transparent: true, opacity: 0.9, depthWrite: true,
  });
  const u = { uTime: { value: 0 }, uSkyRefl: { value: colors.refl }, uAmp: { value: spec.kind === 'ocean' ? 1 : 0.35 } };
  mat.userData.u = u;
  const WAVES = `
    vec2 wavesD(vec2 p, float t) {   // returns d(height)/dx, d(height)/dz
      vec2 g = vec2(0.0);
      vec4 k = vec4(0.11, 0.23, 0.53, 1.37), a = vec4(0.35, 0.16, 0.06, 0.02) * uAmp;
      vec2 d0 = vec2(0.8, 0.6), d1 = vec2(-0.3, 0.95), d2 = vec2(0.95, -0.3), d3 = vec2(-0.7, -0.7);
      g += d0 * a.x * k.x * cos(dot(p, d0) * k.x - t * sqrt(9.8 * k.x));
      g += d1 * a.y * k.y * cos(dot(p, d1) * k.y - t * sqrt(9.8 * k.y));
      g += d2 * a.z * k.z * cos(dot(p, d2) * k.z - t * sqrt(9.8 * k.z));
      g += d3 * a.w * k.w * cos(dot(p, d3) * k.w - t * sqrt(9.8 * k.w));
      return g;
    }
    float wavesH(vec2 p, float t) {
      vec4 k = vec4(0.11, 0.23, 0.53, 1.37), a = vec4(0.35, 0.16, 0.06, 0.02) * uAmp;
      return a.x * sin(dot(p, vec2(0.8, 0.6)) * k.x - t * sqrt(9.8 * k.x)) + a.y * sin(dot(p, vec2(-0.3, 0.95)) * k.y - t * sqrt(9.8 * k.y))
        + a.z * sin(dot(p, vec2(0.95, -0.3)) * k.z - t * sqrt(9.8 * k.z)) + a.w * sin(dot(p, vec2(-0.7, -0.7)) * k.w - t * sqrt(9.8 * k.w));
    }`;
  patchMaterial(mat, 'water' + (low ? '-low' : ''), {
    uniforms: u,
    vertexPars: `uniform float uTime; uniform float uAmp; varying vec3 vWP; ${WAVES}`,
    vertexBegin: 'transformed.y += wavesH(position.xz, uTime);',
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `${GLSL_NOISE} uniform float uTime; uniform float uAmp; uniform vec3 uSkyRefl; varying vec3 vWP; ${WAVES}`,
    fragNormal: `
      vec2 gw = wavesD(vWP.xz, uTime);
      float fd = 1.0 - smoothstep(20.0, 150.0, length(vViewPosition));
      gw += (vec2(svn(vWP.xz * 1.3 + uTime * 0.4), svn(vWP.zx * 1.1 - uTime * 0.3)) - 0.5) * 0.25 * fd * (0.3 + uAmp);
      vec3 nW = normalize(vec3(-gw.x, 1.0, -gw.y));
      normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);`,
    fragEmissive: `
      float fres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 4.0);
      totalEmissiveRadiance += uSkyRefl * (0.15 + 0.85 * fres);
      diffuseColor.a = mix(0.75, 1.0, fres);`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const centre = new THREE.Vector2(1e9, 1e9);
  function build(cx, cz) {
    centre.set(cx, cz);
    const p = geo.attributes.position.array;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const k = i * M + j, t = j / M * Math.PI * 2;
        const x = cx + radii[i] * Math.cos(t), z = cz + radii[i] * Math.sin(t);
        p[3 * k] = x; p[3 * k + 1] = level - (x * x + z * z) / (2 * hf.R); p[3 * k + 2] = z;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  build(0, 0);
  return {
    mesh,
    follow(x, z) { if (Math.hypot(x - centre.x, z - centre.y) > 45) build(x, z); },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

export { noise };
