// Terrain for the surface worlds: a CPU height function per world kind (used for the mesh, walking and placement)
// and a polar-grid mesh centred on the player whose rings grow exponentially outwards (fine underfoot, coarse at the
// horizon). The ground curves away as x^2 / 2R (the sagitta of a sphere of radius R), so Phobos has a horizon ~190 m
// away while on Earth it is ~4.7 km away for a 1.7 m eye height.
import * as THREE from 'three';
import { fbm, ridged, noise, hash, smooth, GLSL_NOISE, patchMaterial } from './noise.js';
import { ATMO_GLSL } from './atmosphere.js';
import { groundRange, gridAt } from '../solar/site.js';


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
// spec.site.map (optional, see src/solar/site.js): the planet's map around the site, whose large shapes the ground follows
export function heightField(spec) {
  const kind = spec.kind, s = (spec.seed | 0) % 100000;
  const R = Math.max(1000, spec.radiusKm * 1000);
  const ang = hash(1, 2, s) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
  const vAng = hash(3, 4, s) * Math.PI * 2, vDist = 3200 + 1500 * hash(5, 6, s);
  const vx = Math.cos(vAng) * vDist, vz = Math.sin(vAng) * vDist;   // lava world volcano
  const islandR = 70 + 45 * hash(7, 8, s);
  let raw, aux = () => 0, water = null;
  const map = spec.site?.map ?? null, sea = !!map && spec.site.hasSea;
  // the map's height at (x, z): above the sea if there is one in sight, else relative to the site
  const base = !map || sea ? 0 : gridAt(map, map.height, 0, 0);
  const F = map ? (x, z) => gridAt(map, map.height, x, z) - base : () => 0;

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
        + smooth(700, 3800, r) * (map?.cap ? 90 : 520) * m * m;   // an ice cap is a sheet, not a mountain range
    };
  } else if (kind === 'lava') {
    const wide = map ? 0.5 + 2 * map.heat : 1;   // more rivers where the map glows
    const chan = (x, z) => {
      const w = 0.9 * fbm(x / 900, z / 900, s + 30, 2);
      return 1 - smooth(0.015 * wide, 0.07 * wide, Math.abs(fbm(x / 420 + w, z / 420 - w, s + 21, 3)));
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
      const small = 2.5 * fbm(x / 80, z / 80, s, 3), hills = 20 * fbm(x / 450, z / 450, s + 2, 4) + 55 * fbm(x / 2200, z / 2200, s + 4, 3);
      if (!map) return small + hills + smooth(1500, 7000, r) * 750 * m * m;
      // mountains where the map has them; low, even land towards the sea, so that the coast stays where it is
      const mt = Math.max(0, gridAt(map, map.rugged, x, z)), inland = sea ? smooth(0, 150, F(x, z)) : 1;
      return small + hills * (0.12 + 0.88 * inland) + smooth(1500, 7000, r) * (90 + 1300 * mt) * inland * m * m;
    };
  } else if (kind === 'city') {
    raw = (x, z) => 1.2 * fbm(x / 900, z / 900, s, 2);
  } else { // gas: no ground at all (the platform is handled by the caller)
    raw = () => -1e6;
  }

  if (map && spec.kind !== 'gas') {
    const local = raw;
    if (spec.kind === 'ocean') raw = (x, z) => Math.max(local(x, z), F(x, z));   // land in sight across the water
    else if (sea) {
      // dunes and drifts die down towards the shore (green land does that itself), or they would hold ponds of sea water
      const shape = spec.kind === 'terran' ? local : (x, z) => local(x, z) * (0.12 + 0.88 * smooth(0, 150, F(x, z)));
      const lift = Math.max(0, 4 - shape(0, 0) - F(0, 0));                       // the ship never stands in the surf
      raw = (x, z) => shape(x, z) + F(x, z) + lift * Math.exp(-(x * x + z * z) / 90000);
    } else raw = (x, z) => local(x, z) + F(x, z);
  }
  const h0 = raw(0, 0);
  // Flatten a landing pad around the origin (the ship and the player stand there).
  const flat = (x, z) => smooth(18, 70, Math.hypot(x, z));
  const H = (x, z) => {
    const t = flat(x, z);
    return h0 + (raw(x, z) - h0) * t - (x * x + z * z) / (2 * R);
  };
  if (sea) water = 0;   // whatever the ground is here: a desert or an ice cap can have a coast
  else if (kind === 'terran') water = h0 - 3 - 5 * hash(9, 9, s);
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

// In LOW mode the two large-scale noises are evaluated per vertex (the grid is fine near the player), which saves
// four noise lookups per pixel; the normal path does them per pixel so distant hills don't show the triangles.
const TERRAIN_GLSL = {
  vertexPars: `attribute float aux; varying float vAux; varying vec3 vWP; varying vec3 vWN;
    #ifdef TLOW
      ${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')}
      varying vec2 vN01;
    #endif`,
  vertexMain: `vAux = aux; vWP = sWorld.xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);
    #ifdef TLOW
      vN01 = vec2(svn(sWorld.xz * 0.0021), sfbm(sWorld.xz * 0.012));
    #endif`,
};

// Per-kind procedural albedo `col`, bump height `hd` (metres, drives the per-pixel normal) and emission `glow`.
// Shared inputs: wp (world position), wn (geometric normal), slope (0 flat .. 1 vertical), dist, fw (metres per pixel),
// n0 (~500 m), n1 (~80 m), n2 (~2.5 m), n3 (~30 cm) and n4 (~9 cm, normal quality only) noise, all faded to 0.5
// before they would alias, and `fade` (1 near .. 0 far). Rock faces get horizontal strata (wp.y based, so they never
// stretch on cliffs the way a top-down texture would).
const KIND_FRAG = {
  rock: `
    // regolith: grey with large dark maria-like patches, bright fresh ejecta around small craters, darker slopes
    col = mix(uC1, uC2, smoothstep(0.3, 0.7, n0 * 0.6 + n1 * 0.4));
    col *= 0.86 + 0.24 * n2;
    vec2 vo = svor(wp.xz * 0.08);
    float q = vo.x / 0.38, cf = 1.0 - smoothstep(0.3, 1.2, fw * 0.64);
    float bowl = q < 1.0 ? (q * q - 1.0) * 0.5 : 0.0;
    float rim = 0.12 * exp(-(q - 1.0) * (q - 1.0) * 8.0);
    hd = (bowl + rim) * cf;
    col *= 1.0 + (0.12 * smoothstep(1.6, 1.0, q) * smoothstep(0.85, 1.05, q) - 0.06 * smoothstep(1.0, 0.3, q)) * cf;
    // small craters (40 cm .. 2 m) and scattered pebbles (two more Voronoi lookups: normal quality only)
    #ifndef TLOW
    vec2 vs = svor(wp.xz * 0.6 + 7.0);
    float qs = vs.x / 0.35, cs = 1.0 - smoothstep(0.3, 1.0, fw * 4.0);
    hd += (qs < 1.0 ? (qs * qs - 1.0) * 0.06 : 0.0) * cs;
    float peb = (1.0 - smoothstep(0.05, 0.11, svor(wp.xz * 2.3).x)) * (1.0 - smoothstep(0.3, 1.0, fw * 14.0));
    hd += peb * 0.025; col *= 1.0 - 0.25 * peb * step(0.5, svn(wp.xz * 2.3 + 3.0));
    #endif
    hd += (n2 - 0.5) * 0.15 + (n3 - 0.5) * 0.05 * fade + (n4 - 0.5) * 0.012;
    col = mix(col, uC2 * (0.7 + 0.2 * strata), smoothstep(0.25, 0.6, slope));`,
  desert: `
    // wind-blown dust over darker basaltic ground; dune ripples across the wind; pebble lag and layered rock faces
    col = mix(uC1, uC2, smoothstep(0.35, 0.75, n1 * 0.7 + n0 * 0.3));
    col = mix(col, uC1 * vec3(1.12, 1.05, 0.95), smoothstep(0.55, 0.8, n0) * 0.5);   // bright dust deposits
    col *= 0.88 + 0.22 * n2;
    float rip = sin(dot(wp.xz, uWind) * 6.0 + n2 * 4.0 + n3 * 1.5);
    float ripF = 1.0 - smoothstep(0.05, 0.25, fw);
    hd = rip * 0.025 * ripF + (n3 - 0.5) * 0.05 * fade + (n2 - 0.5) * 0.25 + (n4 - 0.5) * 0.01;
    col *= 1.0 + 0.06 * rip * ripF;
    #ifndef TLOW
    vec2 pv = svor(wp.xz * 1.7);
    float peb = (1.0 - smoothstep(0.08, 0.16, pv.x)) * step(0.55, svn(wp.xz * 0.21)) * (1.0 - smoothstep(0.3, 1.0, fw * 10.0));
    hd += peb * 0.03; col = mix(col, uC2 * 0.55, peb * 0.8);
    #endif
    vec3 rockC = uC2 * (0.62 + 0.38 * strata) * vec3(0.95, 0.9, 0.88);
    col = mix(col, rockC, smoothstep(0.22, 0.5, slope + (n2 - 0.5) * 0.15));`,
  ice: `
    // nitrogen-ice plains in convection cells, darker tholin-stained troughs and slopes, glittering frost
    col = mix(uC1, uC2, smoothstep(0.4, 0.8, n1 * 0.6 + n0 * 0.4));
    vec2 vo = svor(wp.xz * 0.018);
    float edge = vo.y - vo.x;
    float tw = 0.03 + fw * 0.036;
    float trough = (1.0 - smoothstep(0.0, tw, edge)) * (1.0 - smoothstep(0.5, 3.0, fw * 0.72));
    col = mix(col, uC2 * 0.9, trough * 0.35);
    col = mix(col, uC2 * (0.72 + 0.25 * strata), smoothstep(0.2, 0.55, slope));
    hd = (n2 - 0.5) * 0.25 + (n3 - 0.5) * 0.05 * fade - trough * 0.3 + (n4 - 0.5) * 0.01;
    col *= 0.93 + 0.12 * n2;
    float sp = step(0.985, sh21(floor(wp.xz * 24.0))) * (1.0 - smoothstep(4.0, 25.0, dist));
    glow += uSunCol * sp * 0.6 * max(0.0, uSunDirW.y);`,
  lava: `
    col = mix(uC1, uC2, smoothstep(0.3, 0.7, n1)) * (0.75 + 0.4 * n2);
    // ropy pahoehoe wrinkles on the cooled crust
    float rope = sin(dot(wp.xz, vec2(0.8, 0.6)) * 9.0 + n2 * 9.0) * (1.0 - smoothstep(0.05, 0.2, fw)) * uHot;
    vec2 vo = svor(wp.xz * 0.11 + 3.0);
    float cw = 0.03 + fw * 0.13;
    float crack = (1.0 - smoothstep(0.0, cw, vo.y - vo.x)) * (1.0 - smoothstep(0.3, 1.5, fw * 0.66));
    crack *= 0.25 + 0.75 * uHot;          // cold volcanic moons (Io) only get faint fissures
    hd = (n2 - 0.5) * 0.4 + (n3 - 0.5) * 0.06 * fade + rope * 0.015 * fade + (n4 - 0.5) * 0.012 - crack * 0.08;
    float flow = svn(wp.xz * 0.06 + vec2(uTime * 0.05, -uTime * 0.03));
    float lava = smoothstep(0.35, 0.8, vAux);
    float hotZone = smoothstep(0.5 - 0.35 * uHot, 0.7 - 0.3 * uHot, n1);
    vec3 hot = mix(vec3(1.0, 0.18, 0.02), vec3(1.0, 0.6, 0.12), flow);
    col = mix(col, col * 0.55, crack);
    col = mix(col, vec3(0.05, 0.02, 0.01), lava);
    col = mix(col, uC2 * (0.6 + 0.3 * strata), smoothstep(0.3, 0.6, slope) * (1.0 - lava));
    glow += hot * crack * hotZone * (0.9 + 1.4 * uHot) + hot * lava * (2.5 + 2.0 * flow);
    glow += vec3(0.5, 0.1, 0.02) * uHot * 0.06 * (1.0 - lava);
    hd += lava * (flow - 0.5) * 0.3;`,
  ocean: `
    float above = wp.y - uWater;
    float wet = smoothstep(0.9, 0.15, above);
    col = mix(uC1, uC1 * vec3(0.92, 0.9, 0.85), smoothstep(0.3, 0.75, n1)) * (0.9 + 0.18 * n2);
    // vegetation on the island's crown, sand at the shore, darker wet sand at the water line
    float veg = smoothstep(2.5, 4.5, above + (n2 - 0.5) * 2.0) * (1.0 - smoothstep(0.25, 0.5, slope));
    col = mix(col, uC2 * (0.75 + 0.4 * n3), veg * 0.85);
    col *= 1.0 - wet * 0.42;
    float rip = sin(dot(wp.xz, uWind) * 5.0 + n2 * 5.0) * (1.0 - smoothstep(0.05, 0.25, fw));
    hd = (n2 - 0.5) * 0.15 + (n3 - 0.5) * 0.05 * fade + rip * 0.012 * (1.0 - veg) + (n4 - 0.5) * 0.008;`,
  terran: `
    float above = wp.y - uWater;
    // grass: lush and dry patches, dirt where it is worn; colours anchored on the world's ground colour
    // three grass tones: deep (damp hollows), lush, and straw-coloured dry patches, blended by macro noise
    vec3 lush = mix(uC1, uC2, 0.12) * vec3(0.9, 1.0, 0.82);
    vec3 deep = uC1 * vec3(0.55, 0.7, 0.6);
    vec3 dry = mix(uC1, uC2, 0.5) * vec3(1.35, 1.15, 0.75);
    float dryness = smoothstep(0.36, 0.66, n1 * 0.55 + n0 * 0.45);
    col = mix(mix(deep, lush, smoothstep(0.25, 0.5, n1)), dry, dryness * 0.85);
    col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 0.8);                     // real grass is less saturated than a swatch
    col = mix(col, col * vec3(1.12, 1.0, 0.75), smoothstep(0.55, 0.8, n2) * 0.4);   // small yellowing patches
    col *= 0.78 + 0.34 * n2;
    // blades at close range: streaky high-frequency variation and dark gaps between tufts
    #ifdef TLOW
      float tuft = svn(wp.xz * vec2(9.0, 3.0));
      float dirt = 0.0;
    #else
      float tuft = svn(wp.xz * vec2(9.0, 3.0)) * 0.5 + svn(wp.xz * vec2(3.0, 9.0) + 5.0) * 0.5;
      float dirt = smoothstep(0.7, 0.8, svn(wp.xz * 0.09) * 0.7 + n2 * 0.3);
    #endif
    col *= 0.82 + 0.3 * mix(0.5, tuft, fade);
    col = mix(col, mix(uC2, uC1, 0.3) * (0.55 + 0.3 * n3), dirt * 0.6);
    // distant hillsides read as forest canopy (dark, mottled) where the forest noise says so
    float forest = smoothstep(0.52, 0.62, n0 * 0.6 + n1 * 0.4) * smoothstep(500.0, 1500.0, dist);
    col = mix(col, uC1 * vec3(0.4, 0.5, 0.4) * (0.7 + 0.6 * n1), forest);
    vec3 rockC = mix(uC2, vec3(dot(uC2, vec3(0.33))), 0.4) * (0.7 + 0.35 * strata);
    float rockF = smoothstep(0.2, 0.42, slope + (n2 - 0.5) * 0.12);
    col = mix(col, rockC, rockF);
    col = mix(col, vec3(0.5, 0.45, 0.34) * (0.85 + 0.2 * n2), smoothstep(1.6, 0.5, above));      // beach
    col = mix(col, col * 0.6, smoothstep(0.4, -0.2, above));                                    // wet
    // distant meadows lose saturation and turn bluer-grey (finer than the air alone would do: unresolved shadows)
    col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.9, 0.95, 1.0), smoothstep(150.0, 2500.0, dist) * 0.45);
    float snow = smoothstep(380.0, 470.0, wp.y + n1 * 60.0) * smoothstep(0.6, 0.3, slope);
    col = mix(col, vec3(0.92, 0.94, 0.98), snow);
    hd = (n3 - 0.5) * 0.08 * fade + (n2 - 0.5) * 0.35 + (tuft - 0.5) * 0.03 * fade * (1.0 - rockF) + (n4 - 0.5) * 0.01
      + rockF * (strata - 0.5) * 0.3;`,
  city: `
    vec2 cell = wp.xz / 52.0;
    vec2 fc = abs(fract(cell + 0.5) - 0.5) * 52.0;      // distance from street centre lines
    float fcm = min(fc.x, fc.y);
    float street = 1.0 - smoothstep(5.5, 5.6, fcm);
    float kerb = smoothstep(5.4, 5.6, fcm) * (1.0 - smoothstep(5.8, 6.0, fcm));
    float r = length(wp.xz);
    float plaza = smoothstep(46.0, 45.0, r);
    // plaza: concentric rings of stone setts with radial joints, a mosaic ring and a darker inner disc
    #ifdef TLOW
      // LOW: square setts (no atan per pixel), same palette
      vec2 sq = wp.xz / 1.6;
      vec2 se = abs(fract(sq) - 0.5);
      float jointP = smoothstep(0.44, 0.5, max(se.x, se.y)) * fade;
      float tone = sh21(floor(sq));
      float ang = 0.0;
    #else
    float ringI = floor(r / 1.6);
    float ang = atan(wp.z, wp.x);
    float segs = max(6.0, floor(ringI * 6.28));
    vec2 sett = vec2(fract(r / 1.6), fract(ang / 6.2832 * segs + ringI * 0.37));
    vec2 se = abs(sett - 0.5);
    float jointP = smoothstep(0.44, 0.5, max(se.x, se.y * 1.0)) * fade;
    float tone = sh21(vec2(ringI, floor(ang / 6.2832 * segs + ringI * 0.37)));
    #endif
    // pale granite setts with a few darker and warmer stones, a slate-dark inner disc, a brass-and-terracotta mosaic ring
    vec3 stone = mix(vec3(0.62, 0.63, 0.65), vec3(0.42, 0.43, 0.47), step(0.75, tone));
    stone = mix(stone, vec3(0.6, 0.48, 0.4), step(0.93, tone)) * (0.92 + 0.12 * fract(tone * 7.0));
    stone = mix(stone, vec3(0.2, 0.22, 0.26), smoothstep(12.5, 12.0, r));
    stone = mix(stone, mix(vec3(0.75, 0.6, 0.32), vec3(0.55, 0.25, 0.18), step(0.5, fract(ang * 16.0 / 6.2832 + tone * 0.0))),
      smoothstep(0.8, 0.2, abs(r - 22.0)));
    // sidewalks: square slabs; streets: asphalt with dashed lane lines
    vec2 tile = abs(fract(wp.xz / 2.0) - 0.5);
    float grout = smoothstep(0.46, 0.5, max(tile.x, tile.y)) * fade;
    vec3 walk = vec3(0.5, 0.5, 0.52) * (0.95 + 0.1 * n2);
    vec3 asphalt = vec3(0.09, 0.095, 0.11) * (0.85 + 0.3 * n2 + 0.1 * n3);
    float dash = (1.0 - smoothstep(0.08, 0.14, fcm)) * step(0.5, fract((fc.x < fc.y ? wp.z : wp.x) / 6.0));
    asphalt = mix(asphalt, vec3(0.85, 0.8, 0.6), dash * 0.8);
    col = mix(walk * (1.0 - 0.22 * grout), asphalt, street);
    col = mix(col, vec3(0.7, 0.7, 0.72), kerb);
    col = mix(col, stone * (1.0 - 0.3 * jointP), plaza);
    col *= 0.92 + 0.12 * n2;
    float ring = smoothstep(0.6, 0.0, abs(r - 30.0)) * plaza;
    glow += vec3(0.5, 0.8, 1.0) * ring * (0.25 + 0.9 * (1.0 - uDay));
    float lane = street * (1.0 - plaza) * (1.0 - smoothstep(0.1, 0.4, fcm)) * step(0.5, fract(dot(wp.xz, vec2(1.0)) / 6.0));
    glow += vec3(1.0, 0.8, 0.4) * lane * (0.05 + 0.6 * (1.0 - uDay));
    // warm pools of light under the plaza lamps at night (14 lamps on a 38 m circle)
    #ifdef TLOW
      glow += vec3(1.0, 0.75, 0.45) * col * exp(-(r - 37.5) * (r - 37.5) / 20.0) * 0.8 * (1.0 - uDay);
    #else
      float la = (floor(ang / 6.2832 * 14.0 + 0.5)) / 14.0 * 6.2832;
      float ld = length(wp.xz - vec2(cos(la), sin(la)) * 38.0);
      glow += vec3(1.0, 0.75, 0.45) * col * exp(-ld * ld / 30.0) * 3.0 * (1.0 - uDay);
    #endif
    hd = -grout * 0.01 - jointP * 0.01 + kerb * 0.06 - street * 0.04 + (n3 - 0.5) * 0.004 * fade;`,
};

export function terrainMaterial(spec, low) {
  const c = spec.colors || {};
  const kind = KIND_FRAG[spec.kind] ? spec.kind : 'rock';
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  // the planet's map around the site: how the ground's colour changes with distance (texels hold a third of the factor)
  const map = spec.site?.map ?? null;
  let tint = null;
  if (map) {
    const px = new Uint8Array(4 * map.n * map.n).fill(255);
    for (let i = 0; i < map.n * map.n; i++) for (let k = 0; k < 3; k++) px[4 * i + k] = Math.round(map.tint[3 * i + k] * 85);
    tint = new THREE.DataTexture(px, map.n, map.n);
    tint.minFilter = tint.magFilter = THREE.LinearFilter; tint.needsUpdate = true;
    mat.addEventListener('dispose', () => tint.dispose());
  }
  const u = {
    uC1: { value: new THREE.Color().fromArray(c.ground || [0.5, 0.5, 0.5]) },
    uC2: { value: new THREE.Color().fromArray(c.ground2 || c.ground || [0.4, 0.4, 0.4]) },
    uTime: { value: 0 },
    uDay: { value: 1 },
    uWater: { value: -1e6 },
    uWind: { value: new THREE.Vector2(1, 0) },
    uHot: { value: Math.min(1, Math.max(0, ((spec.tempK || 200) - 300) / 900)) },
    uSunCol: { value: new THREE.Color(1, 1, 1) },
    uSunDirW: { value: new THREE.Vector3(0, 1, 0) },
    tMap: { value: tint }, uMapHalf: { value: map?.half ?? 1 },
  };
  mat.userData.u = u;
  mat.defines = { ...(low && { TLOW: '' }), ...(map && { SITE_MAP: '' }) };
  patchMaterial(mat, 'terrain-' + kind + (low ? '-low' : '') + (map ? '-map' : ''), {
    uniforms: u,
    ...TERRAIN_GLSL,
    fragPars: `${GLSL_NOISE}
      uniform vec3 uC1; uniform vec3 uC2; uniform float uTime; uniform float uDay; uniform float uWater; uniform vec2 uWind; uniform float uHot;
      #ifdef SITE_MAP
        uniform sampler2D tMap; uniform float uMapHalf;
      #endif
      uniform vec3 uSunCol; uniform vec3 uSunDirW;
      varying float vAux; varying vec3 vWP; varying vec3 vWN;
      #ifdef TLOW
        varying vec2 vN01;
      #endif`,
    fragColor: `
      vec3 wp = vWP; vec3 wn = normalize(vWN);
      float slope = 1.0 - wn.y;
      float dist = length(vViewPosition);
      float fade = 1.0 - smoothstep(15.0, ${low ? '60.0' : '140.0'}, dist);
      float fw = length(fwidth(wp.xz));                 // metres per pixel: fade detail before it aliases
      #ifdef TLOW
        float n0 = vN01.x, n1 = vN01.y;
      #else
        float n0 = svn(wp.xz * 0.0021);
        float n1 = sfbm(wp.xz * 0.012);
      #endif
      float n2 = mix(0.5, svn(wp.xz * 0.4), 1.0 - smoothstep(0.6, 2.0, fw * 0.4));
      float n3 = mix(0.5, svn(wp.xz * 3.1), 1.0 - smoothstep(0.4, 1.5, fw * 3.1));
      ${low ? 'float n4 = 0.5;' : 'float n4 = mix(0.5, svn(wp.xz * 11.0 + 3.7), 1.0 - smoothstep(0.4, 1.5, fw * 11.0));'}
      // horizontal sedimentary / lava-flow layers for cliffs (wobbling a little with position); flat ground skips it
      #ifdef TLOW
        float strata = fract(wp.y * 0.45 + n1 * 2.5) * 0.6 + 0.2;
      #else
        float strata = svn(vec2(wp.y * 0.45 + n1 * 2.5 + n2 * 0.4, wp.x * 0.002 + wp.z * 0.002));
      #endif
      vec3 col = uC1; float hd = 0.0; vec3 glow = vec3(0.0);
      ${KIND_FRAG[kind]}
      #ifdef SITE_MAP
        col *= 3.0 * texture2D(tMap, vec2(wp.x, -wp.z) / uMapHalf * 0.5 + 0.5).rgb;
      #endif
      // cavity darkening: hollows in the bump field get less sky light
      col *= 0.85 + 0.15 * smoothstep(-0.15, 0.1, hd);
      diffuseColor.rgb = col;`,
    fragNormal: 'normal = sbump(-vViewPosition, normal, hd);',
    fragEmissive: 'totalEmissiveRadiance += glow;',
  });
  return mat;
}

export function createTerrain(spec, hf, low) {
  const N = low ? 84 : 128, M = low ? 112 : 168;
  const Rmax = groundRange(hf.R);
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

// Water: same polar layout at a constant level (with curvature). Waves are a sum of travelling sines (deep-water
// dispersion, omega = sqrt(g k)) plus scrolling noise ripples. Shading: Schlick Fresnel between the water body colour
// (absorption makes deep water dark and shallow water show the bottom) and the reflected sky, evaluated with the same
// scattering model as the dome; a sharp sun glint plus a broader sheen; foam where the water gets shallow.
export function createWater(spec, hf, level, Rmax, low, colors, atmoU) {
  const N = low ? 60 : 90, M = low ? 96 : 128;
  const radii = ringRadii(N, Rmax, 3);
  const geo = polarGrid(N, M);
  const depthA = new Float32Array(N * M);
  geo.setAttribute('depth', new THREE.BufferAttribute(depthA, 1));
  const u = {
    ...atmoU, ...THREE.UniformsLib.fog,
    uTime: { value: 0 }, uAmp: { value: spec.kind === 'ocean' ? 1 : 0.35 },
    uDeep: { value: colors.water.clone() }, uShallow: { value: colors.shallow },
  };
  const WAVES = `
    uniform float uTime; uniform float uAmp;
    const vec4 WK = vec4(0.11, 0.23, 0.53, 1.37), WA = vec4(0.35, 0.16, 0.06, 0.02);
    vec2 wavesD(vec2 p, float t) {   // returns d(height)/dx, d(height)/dz
      vec2 g = vec2(0.0); vec4 a = WA * uAmp;
      vec2 d0 = vec2(0.8, 0.6), d1 = vec2(-0.3, 0.95), d2 = vec2(0.95, -0.3), d3 = vec2(-0.7, -0.7);
      g += d0 * a.x * WK.x * cos(dot(p, d0) * WK.x - t * sqrt(9.8 * WK.x));
      g += d1 * a.y * WK.y * cos(dot(p, d1) * WK.y - t * sqrt(9.8 * WK.y));
      g += d2 * a.z * WK.z * cos(dot(p, d2) * WK.z - t * sqrt(9.8 * WK.z));
      g += d3 * a.w * WK.w * cos(dot(p, d3) * WK.w - t * sqrt(9.8 * WK.w));
      return g;
    }
    float wavesH(vec2 p, float t) {
      vec4 a = WA * uAmp;
      return a.x * sin(dot(p, vec2(0.8, 0.6)) * WK.x - t * sqrt(9.8 * WK.x)) + a.y * sin(dot(p, vec2(-0.3, 0.95)) * WK.y - t * sqrt(9.8 * WK.y))
        + a.z * sin(dot(p, vec2(0.95, -0.3)) * WK.z - t * sqrt(9.8 * WK.z)) + a.w * sin(dot(p, vec2(-0.7, -0.7)) * WK.w - t * sqrt(9.8 * WK.w));
    }`;
  const mat = new THREE.ShaderMaterial({
    uniforms: u, fog: true, transparent: true,
    defines: low ? { WATER_LOW: 1 } : {},
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      #include <fog_pars_vertex>
      attribute float depth; varying float vDepth; varying vec3 vWP;
      ${WAVES}
      void main() {
        vec3 p = position;
        // waves shoal and die out in very shallow water
        p.y += wavesH(p.xz, uTime) * smoothstep(0.0, 1.5, depth);
        vWP = (modelMatrix * vec4(p, 1.0)).xyz; vDepth = depth;
        vec4 mvPosition = viewMatrix * vec4(vWP, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      ${ATMO_GLSL}
      uniform vec3 uDeep, uShallow;
      varying float vDepth; varying vec3 vWP;
      ${WAVES}
      void main() {
        #include <logdepthbuf_fragment>
        // the water sheet runs under all the land too; bail out early there (depth is negative under dry ground)
        if (vDepth < -0.3) discard;
        vec3 V = cameraPosition - vWP; float dist = length(V); V /= dist;
        vec2 gw = wavesD(vWP.xz, uTime) * smoothstep(0.0, 1.5, vDepth);
        float fd = 1.0 - smoothstep(20.0, 180.0, dist);
        vec2 q = vWP.xz;
        gw += (vec2(svn(q * 1.3 + uTime * 0.4), svn(q.yx * 1.1 - uTime * 0.3)) - 0.5) * 0.22 * fd * (0.3 + uAmp);
        #ifndef WATER_LOW
          gw += (vec2(svn(q * 4.1 - uTime * 0.9), svn(q.yx * 3.7 + uTime * 0.8)) - 0.5) * 0.12 * fd * fd;
        #endif
        // far away the ripples average out: flatten the normal to avoid sparkly aliasing
        vec3 n = normalize(vec3(-gw.x, 1.0, -gw.y) + vec3(0.0, smoothstep(300.0, 3000.0, dist) * 2.0, 0.0));
        float nv = max(dot(n, V), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
        vec3 R = reflect(-V, n); R.y = abs(R.y);
        #ifdef WATER_LOW
          vec3 sky = mix(uSkyHor, uSkyZen, smoothstep(0.0, 0.5, R.y));
        #else
          vec3 T; vec3 sky = atmoSky(normalize(R + vec3(0.0, 0.02, 0.0)), T);
        #endif
        // sun: sharp glint plus a broader sheen (roughness of the unresolved ripples)
        float rs = max(dot(R, uSunDir), 0.0);
        vec3 spec = uSunG * (pow(rs, 900.0) * 60.0 + pow(rs, 60.0) * 0.8 * fd + pow(rs, 8.0) * 0.06);
        // water body: light scattered back from below, bluer with depth; the bottom shows through in the shallows
        float k = 1.0 - exp(-vDepth * 0.35);
        vec3 body = mix(uShallow, uDeep, k) * (uSkyAmb * 0.9 + uSunG * max(uSunDir.y, 0.0) * 0.35);
        vec3 col = mix(body, sky, fres) + spec;
        // foam: a band along the shore that breathes with the swell, broken up by noise
        #ifdef WATER_LOW
          float foamN = svn(q * 0.9 + uTime * 0.15);
        #else
          float foamN = svn(q * 0.9 + uTime * 0.15) * 0.6 + svn(q * 3.0 - uTime * 0.2) * 0.4;
        #endif
        // (only where waves break: a narrow, broken band on ocean shores, a faint fringe on lakes)
        float swash = vDepth + 0.15 * uAmp * sin(uTime * 0.9 + q.x * 0.05);
        float foam = smoothstep(0.35 * uAmp, 0.0, swash) * smoothstep(0.35, 0.65, foamN) * smoothstep(-0.2, 0.05, vDepth) * min(1.0, uAmp * 1.5);
        col = mix(col, (uSunG * max(uSunDir.y, 0.1) * 0.8 + uSkyAmb) * 0.9, foam * 0.85);
        float alpha = mix(mix(0.55, 0.97, smoothstep(0.0, 2.5, vDepth)), 1.0, max(fres, foam));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.userData.u = u;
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
        const curv = (x * x + z * z) / (2 * hf.R);
        p[3 * k] = x; p[3 * k + 1] = level - curv; p[3 * k + 2] = z;
        depthA[k] = i > N - 6 ? 50 : level - curv - hf.H(x, z);
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.depth.needsUpdate = true;
    // keep only the triangles that touch water: the rest would be hidden under the land anyway, and with a
    // logarithmic depth buffer (no early depth test) every hidden water pixel would still cost a full shader run
    const idx = [];
    for (let i = 0; i < N - 1; i++) {
      for (let j = 0; j < M; j++) {
        const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M;
        if (Math.max(depthA[a], depthA[b], depthA[c], depthA[d]) > -0.5) idx.push(a, b, c, b, d, c);
      }
    }
    geo.setIndex(idx);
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
