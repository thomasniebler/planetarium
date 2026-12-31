// The ground one stands on: a view of the planet's height field from the landing site (used for the mesh, walking and
// placement), its material, and a polar-grid mesh centred on the player whose rings grow exponentially outwards (fine
// underfoot, coarse at the horizon). The ground curves away with the globe, so Phobos has a horizon ~190 m away while on
// Earth it is ~4.7 km away for a 1.7 m eye height.
import { yardPicture } from '../earth/yards.js';
import * as THREE from 'three';
import { ZONES, HUES } from './zones.js';
import { noise, hash, smooth, GLSL_NOISE, patchMaterial } from './noise.js';
import { ATMO_GLSL } from './atmosphere.js';
import { GROUND_GLSL, HUE_GLSL } from './groundtex.js';
import { WAVE_GLSL, UNDER_GLSL, AFTER, sampleSwell } from './waves.js';
import { CLOUD_GLSL, CLOUD_SKY_GLSL } from './clouds.js';
import { groundRange } from '../solar/site.js';
import { createField } from './field.js';
import { createFrame } from './frame.js';
import { createPlan, PLAN_GLSL } from './city-map.js';
import { ROAD_GLSL } from './city-bridges.js';
import { PAVE_GLSL } from '../earth/roadpaint.js';
import { WALL } from './boroughs.js';
import { localGround, placeAxes } from './localground.js';


// The ground around a landing site, as a view of the planet's whole field (field.js) from the site's frame (frame.js):
// H(x, z): its height, falling away as the globe curves; raw: height above the bare globe; waterAt: where open water
// would stand at (x, z), or -1e9; aux: 0..1 molten rock; water: its level at the site, null where there is none.
// The ship stands on level ground: a pad, made in the field when one comes down there. use(frame): goes on in another
// frame (travel.js).
export function groundView(field, frame, cell = 0) {
  const u = [0, 0, 0];
  const at = (x, z, s) => { frame.place(x, s, z, u); const l = Math.hypot(u[0], u[1], u[2]); u[0] /= l; u[1] /= l; u[2] /= l; return u; };
  return {
    field, get frame() { return frame; }, use(f) { frame = f; }, R: frame.R, water: field.water(frame.u0), h0: field.height(frame.u0),
    H(x, z, c = cell) { const s = frame.sag(x, z); return s + field.height(at(x, z, s), c); },
    raw: (x, z) => field.height(at(x, z, frame.sag(x, z)), cell),
    waterAt(x, z) { const s = frame.sag(x, z), w = field.water(at(x, z, s)); return w === null ? -1e9 : w + s; },
    aux: (x, z) => field.glow(at(x, z, frame.sag(x, z))),
  };
}
export function landingPad(field, u, place = false) {
  const n = Math.hypot(...u), v = u.map((x) => x / n), h = field.height(v), w = field.water(v), wet = w !== null && h < w + 1.5;
  return wet ? { u: v, h: w + 4.5, r0: 46, r1: 105, island: true } : { u: v, h, r0: place ? 14 : 18, r1: place ? 32 : 70 };
}
// spec.ground: { field, frame } of the planet (src/surface/descent.js); without it a planet is made up from the seed
export function heightField(spec) {
  let { field, frame } = spec.ground ?? {};
  if (!field) {
    const R = Math.max(1000, spec.radiusKm * 1000), s = (spec.seed | 0) % 100000, a = hash(1, 2, s) * 6.28, z = hash(3, 4, s) * 1.4 - 0.7, r = Math.sqrt(1 - z * z);
    field = createField({ kind: spec.kind, living: spec.kind === 'terran' || spec.kind === 'ocean', seed: spec.seed, R });
    if (spec.place) { const l = localGround(spec.place.place, R), p = pointIn(spec.place, R); field.setLocal(l); frame = createFrame([[R, 0, 0], [0, R, 0], [0, 0, R]], p, l.axes.e); }
    else { const u = [r * Math.cos(a), z, r * Math.sin(a)]; frame = createFrame([[R, 0, 0], [0, R, 0], [0, 0, R]], field.boroughs?.where(u).b.u ?? u); }
    if (spec.kind !== 'gas') field.setPads([landingPad(field, frame.u0, !!spec.place)]);
  }
  return groundView(field, frame);
}
function pointIn(at, R) { const { c, e, s } = placeAxes(at.place); return c.map((v, k) => v + (at.ox * e[k] + at.oz * s[k]) / R); }

// Points round a middle c, over into another frame (m: carry in travel.js): only their heights change, sideways it is
// less than a millimetre a metre.
function tiltPoints(a, m, c) { const [p, q, r, s] = m[1]; for (let k = 0; k < a.length; k += 3) a[k + 1] = p * (a[k] + c.x) + q * a[k + 1] + r * (a[k + 2] + c.z) + s; }
function shift(c, m) { const { x, z } = c; c.x = m[0][0] * x + m[0][2] * z + m[0][3]; c.z = m[2][0] * x + m[2][2] * z + m[2][3]; }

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
// Grass seen from above, shared by the ground and the blades standing on it (vegetation.js) so that they match:
// three tones – deep (damp hollows), lush, and straw-coloured dry patches – blended by the large noises.
export const GRASS_GLSL = /* glsl */`
vec3 grassTone(vec3 c1, vec3 c2, float n0, float n1) {
  vec3 lush = mix(c1, c2, 0.12) * vec3(1.22, 1.0, 0.5), deep = c1 * vec3(0.78, 0.76, 0.42), dry = mix(c1, c2, 0.5) * vec3(1.35, 1.15, 0.75);
  vec3 col = mix(mix(deep, lush, smoothstep(0.25, 0.5, n1)), dry, smoothstep(0.36, 0.66, n1 * 0.55 + n0 * 0.45) * 0.85);
  return mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 0.8);   // real grass is less saturated than a swatch
}`;
// Real ground is darker than the colour one would name it by: share of the light that comes back, relative to the swatch.
// Green as plants really are: the planets' map colours are too pure and too bright for a meadow at one's feet.
export function natural(c) {
  const green = smooth(0, 0.1, (c[1] - Math.max(c[0], c[2])) / Math.max(1e-6, c[1]));   // (ice can be greenish by a hair)
  if (!green) return c;
  const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], m = [1.3, 0.95, 0.66];
  return c.map((v, i) => v + (0.62 * (l + (v - l) * 0.86) * m[i] - v) * green);
}
const FRESH = [new THREE.Color(1, 1, 1), new THREE.Color(0.6, 0.94, 0.55)];      // the meadows round Würzburg are greener than the globe's picture has them
export const ALBEDO = { terran: 0.8, ocean: 0.62, desert: 0.44, rock: 0.8, ice: 0.85, lava: 1, city: 0.9 };

const TERRAIN_GLSL = {
  vertexPars: `attribute vec3 more; varying float vAux; varying float vShade; varying float vAlt; varying vec3 vWP; varying vec3 vWN;
    #ifdef SKIN
      attribute float other; varying float vOther;
    #endif
    #ifdef CLIP
      attribute vec4 coarse; uniform vec4 uClip; uniform vec3 uEyeXZ; uniform float uSink; float clipK;   // see clipmap.js
    #endif
    #ifdef TLOW
      ${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')}
      varying vec2 vN01;
    #endif`,
  vertexNormal: `
    #ifdef CLIP
      vec2 ce = abs((modelMatrix * vec4(position, 1.0)).xz - uEyeXZ.xy) / uClip.w;
      clipK = max(smoothstep(0.56, 0.78, max(ce.x, ce.y)), uEyeXZ.z);
      objectNormal = normalize(mix(objectNormal, coarse.xyz, clipK));
    #endif`,
  vertexBegin: `
    #ifdef CLIP
      transformed.y = mix(transformed.y, coarse.w, clipK) + uSink * max(min(more.x, 0.0), -30.0);
    #endif`,
  vertexMain: `vAux = more.x; vAlt = more.y; vShade = more.z; vWP = sWorld.xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);
    #ifdef SKIN
      vOther = other;
    #endif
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
    float vr = 0.38 * (0.2 + 0.8 * vo.y * vo.y * vo.y), q = vo.x / vr, cf = vr / 0.38 * step(0.35, vo.y);   // (few large ones, many small, and gaps)
    cf *= 1.0 - smoothstep(0.3, 1.2, fw * 0.64);
    float bowl = q < 1.0 ? (q * q - 1.0) * 0.5 : 0.0;
    float rim = 0.12 * exp(-(q - 1.0) * (q - 1.0) * 8.0);
    hd = (bowl + rim) * cf;
    col *= 1.0 + (0.12 * smoothstep(1.6, 1.0, q) * smoothstep(0.85, 1.05, q) - 0.06 * smoothstep(1.0, 0.3, q)) * cf;
    // small craters (40 cm .. 2 m) (normal quality only)
    #ifndef TLOW
    vec2 vs = svor(wp.xz * 0.6 + 7.0);
    float qs = vs.x / 0.35, cs = 1.0 - smoothstep(0.3, 1.0, fw * 4.0);
    hd += (qs < 1.0 ? (qs * qs - 1.0) * 0.06 : 0.0) * cs;
    #endif
    hd += (n2 - 0.5) * 0.15 + (n3 - 0.5) * 0.05 * fade + (n4 - 0.5) * 0.012;
    col = mix(col, uC2 * (0.7 + 0.2 * strata), smoothstep(0.25, 0.6, slope));`,
  desert: `
    // wind-blown dust over darker basaltic ground; dune ripples across the wind; pebble lag and layered rock faces
    col = mix(uC1, uC2, smoothstep(0.35, 0.75, n1 * 0.7 + n0 * 0.3));
    col = mix(col, uC1 * vec3(1.12, 1.05, 0.95), smoothstep(0.55, 0.8, n0) * 0.5);   // bright dust deposits
    col = mix(vec3(dot(col, vec3(0.4, 0.45, 0.15))), col, 0.82) * vec3(0.98, 1.04, 1.0);      // dust is butterscotch, not orange
    col *= 0.88 + 0.22 * n2;
    float rip = sin(dot(wp.xz, uWind) * 6.0 + n2 * 4.0 + n3 * 1.5);
    float ripF = 1.0 - smoothstep(0.05, 0.25, fw);
    hd = rip * 0.025 * ripF + (n3 - 0.5) * 0.05 * fade + (n2 - 0.5) * 0.25 + (n4 - 0.5) * 0.01;
    col *= 1.0 + 0.06 * rip * ripF;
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
    #ifdef TLOW
      float sp = step(0.985, sh21(floor(wp.xz * 24.0))) * (1.0 - smoothstep(4.0, 25.0, dist));
      glow += uSunCol * sp * 0.6 * max(0.0, uSunDirW.y);
    #else
      float sp = step(0.99, sh21(floor(wp.xz * 110.0))) * (1.0 - smoothstep(3.0, 14.0, dist)) * step(0.0, uSunDirW.y);   // single crystals
    #endif`,
  lava: `
    col = mix(uC1, uC2, smoothstep(0.3, 0.7, n1)) * (0.75 + 0.4 * n2);
    // ropy pahoehoe wrinkles on the cooled crust
    float rope = sin(dot(wp.xz, vec2(0.8, 0.6)) * 9.0 + n2 * 9.0) * (1.0 - smoothstep(0.05, 0.2, fw)) * uHot;
    vec2 vo = svor(wp.xz * 0.11 + 3.0 + 0.55 * (vec2(svn(wp.xz * 0.16), svn(wp.zx * 0.16 + 9.0)) - 0.5) + 0.3 * (vec2(svn(wp.xz * 0.6), svn(wp.zx * 0.6 + 5.0)) - 0.5) + 0.07 * (vec2(n2, svn(wp.zx * 2.3)) - 0.5));
    float close = 1.0 - smoothstep(0.02, 0.12, fw), wideK = smoothstep(0.3, 0.75, 0.65 * svn(wp.xz * 0.075 + 40.0) + 0.35 * n2);
    // how far to the next seam between two slabs, its edge broken; most are nearly shut, some gape
    float seam = max(0.0, vo.y - vo.x + close * (0.034 * (svn(wp.xz * 3.7) - 0.5) + 0.016 * (svn(wp.xz * 11.0) - 0.5)));
    float cw = 0.007 + 0.11 * wideK * wideK + fw * 0.11;
    float shown = 1.0 - smoothstep(0.3, 1.5, fw * 0.66), crack = (1.0 - smoothstep(0.55 * cw, cw, seam)) * shown;
    crack *= 0.25 + 0.75 * uHot;          // cold volcanic moons (Io) only get faint fissures
    hd = (n2 - 0.5) * 0.4 + (n3 - 0.5) * 0.06 * fade + rope * 0.015 * fade + (n4 - 0.5) * 0.012 - crack * 0.08;
    float lava = smoothstep(0.35, 0.8, vAux);
    float hotZone = smoothstep(0.5 - 0.35 * uHot, 0.7 - 0.3 * uHot, n1);
    // the melt: a dark skin in floating pieces, bright only where it is torn, hottest in the middle of a stream
    float melt = max(crack, lava), temp = 0.0, skin = 0.0;
    if (melt > 0.003) {
      vec2 lp = wp.xz + uTime * vec2(0.05, -0.03) * lava; float swirl = svn(lp * 0.35);
      vec2 vc = svor(lp * mix(2.6, 0.7, lava) + 1.6 * vec2(swirl, svn(lp.yx * 0.35 + 7.0)) + 0.25 * vec2(svn(lp * 4.0), svn(lp.yx * 4.0 + 3.0)));
      float torn = 1.0 - smoothstep(0.01, 0.1 + 0.2 * swirl + 0.8 * fw, vc.y - vc.x + 0.05 * (svn(lp * 17.0) - 0.5) * close), deep_ = max(1.0 - seam / cw, lava * smoothstep(0.35, 1.0, vAux));
      skin = (0.35 + 0.65 * smoothstep(0.25, 0.6, svn(lp * 0.9 + 21.0))) * (1.0 - torn);
      temp = clamp((0.42 + 0.6 * deep_ + 0.3 * (swirl - 0.5)) * (1.0 - 0.68 * skin), 0.0, 1.0);
      temp = mix(temp, 0.36 + 0.3 * svn(lp * 0.045 + 5.0), smoothstep(0.15, 0.9, fw));      // from afar its mean
    }
    vec3 hot = vec3(1.0, 0.05 + 0.5 * temp * temp, 0.005 + 0.16 * temp * temp * temp) * (0.05 + 3.6 * temp * temp * temp);
    col = mix(col, vec3(0.045, 0.035, 0.03) * (0.7 + 0.6 * n2), melt);
    col = mix(col, uC2 * (0.6 + 0.3 * strata), smoothstep(0.3, 0.6, slope) * (1.0 - lava));
    glow += hot * max(crack * hotZone * (0.4 + 0.6 * uHot), lava);
    // its shine on the rock beside it
    glow += vec3(0.6, 0.07, 0.01) * (0.1 * exp(-9.0 * max(0.0, seam - cw)) * (0.15 + wideK) * hotZone * shown + 0.12 * smoothstep(0.0, 0.4, vAux)) * uHot * (1.0 - melt);
    glow += vec3(0.5, 0.1, 0.02) * uHot * 0.02 * (1.0 - lava);
    hd += lava * (0.12 * skin - 0.06);`,
  ocean: `
    float above = vAux;
    float wet = smoothstep(0.9, 0.15, above);
    col = mix(uC1, uC1 * vec3(0.92, 0.9, 0.85), smoothstep(0.3, 0.75, n1)) * (0.9 + 0.18 * n2);
    // vegetation on the island's crown, sand at the shore, darker wet sand at the water line
    float veg = smoothstep(2.5, 4.5, above + (n2 - 0.5) * 2.0) * (1.0 - smoothstep(0.25, 0.5, slope));
    col = mix(col, uC2 * (0.75 + 0.4 * n3), veg * 0.85);
    col *= 1.0 - wet * 0.42;
    float rip = sin(dot(wp.xz, uWind) * 5.0 + n2 * 5.0) * (1.0 - smoothstep(0.05, 0.25, fw));
    hd = (n2 - 0.5) * 0.15 + (n3 - 0.5) * 0.05 * fade + rip * 0.012 * (1.0 - veg) + (n4 - 0.5) * 0.008;`,
  terran: `
    float above = vAux;
    // grass, with dirt where it is worn; colours anchored on the world's ground colour
    col = grassTone(uC1, uC2, n0, n1);
    col = mix(col, col * vec3(1.12, 1.0, 0.75), smoothstep(0.55, 0.8, n2) * 0.4);   // small yellowing patches
    col *= 0.78 + 0.34 * n2;
    // blades at close range: streaky high-frequency variation and dark gaps between tufts
    #ifdef TLOW
      float tuft = svn(wp.xz * vec2(9.0, 3.0));
      float dirt = 0.0;
    #else
      float tuft = svn(wp.xz * vec2(9.0, 3.0)) * 0.5 + svn(wp.xz * vec2(3.0, 9.0) + 5.0) * 0.5;
      float dirt = smoothstep(0.76, 0.84, svn(wp.xz * 0.09) * 0.7 + n2 * 0.3) * (1.0 - smoothstep(1.5, 6.0, fw));
    #endif
    col *= 0.82 + 0.3 * mix(0.5, tuft, fade);
    col = mix(col, mix(uC2, uC1, 0.3) * vec3(0.4, 0.36, 0.31), dirt * 0.8);
    // distant hillsides read as forest canopy (dark, mottled) where the forest noise says so
    float forest = smoothstep(0.52, 0.62, n0 * 0.6 + n1 * 0.4) * smoothstep(500.0, 1500.0, dist);
    col = mix(col, uC1 * vec3(0.4, 0.5, 0.4) * (0.7 + 0.6 * n1), forest);
    vec3 rockC = mix(uC2, vec3(dot(uC2, vec3(0.33))), 0.4 + 0.45 * smoothstep(0.7, 1.0, alt / uSnow)) * (0.7 + 0.35 * strata);
    float rockF = smoothstep(0.2, 0.42, slope + (n2 - 0.5) * 0.12);
    // above the trees the meadows thin out into rubble
    bareK = smoothstep(0.62, 0.92, alt / uSnow + (n1 - 0.5) * 0.3); col = mix(col, rockC * (0.85 + 0.3 * n2), bareK * 0.9);
    col = mix(col, rockC, rockF);
    col = mix(col, vec3(0.5, 0.45, 0.34) * (0.85 + 0.2 * n2), smoothstep(1.6, 0.5, above));      // beach
    col = mix(col, col * 0.6, smoothstep(0.4, -0.2, above));                                    // wet
    // distant meadows lose saturation and turn bluer-grey (finer than the air alone would do: unresolved shadows)
    col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.9, 0.95, 1.0), smoothstep(150.0, 2500.0, dist) * 0.45);
    #ifndef PLACE
      float snow = smoothstep(uSnow, uSnow + 90.0, alt + n1 * 60.0) * smoothstep(0.6, 0.3, slope);
      col = mix(col, vec3(0.92, 0.94, 0.98), snow); snowK = snow;
    #endif
    hd = (n3 - 0.5) * 0.08 * fade + (n2 - 0.5) * 0.35 + (tuft - 0.5) * 0.03 * fade * (1.0 - rockF) + (n4 - 0.5) * 0.01
      + rockF * (strata - 0.5) * 0.3;`,
  city: `
    #ifdef TLOW
      const float ROOFS = 1300.0;
    #else
      const float ROOFS = 3400.0;
    #endif
    vec4 own; vec2 ways; vec4 lie = cityPlan(wp.xz, own, ways); vec2 pz = lie.xy; float edge = lie.z;      // same grid as city.js
    vec2 cell = pz / 52.0;
    vec2 fc = abs(fract(cell + 0.5) - 0.5) * 52.0;      // distance from street centre lines
    float fcm = min(fc.x, fc.y), fine = 1.0 - smoothstep(1.5, 6.0, fw), soft = max(0.1, fw * 0.7);
    float street = 1.0 - smoothstep(5.5, 5.5 + soft, fcm);
    float kerb = smoothstep(5.4, 5.6, fcm) * (1.0 - smoothstep(5.8, 6.0, fcm)) * (1.0 - smoothstep(0.2, 0.8, fw));
    float r = length(pz);
    float plaza = smoothstep(46.0, 45.0, r);
    // plaza: concentric rings of stone setts with radial joints, a mosaic ring and a darker inner disc
    #ifdef TLOW
      // LOW: square setts (no atan per pixel), same palette
      vec2 sq = pz / 1.6;
      vec2 se = abs(fract(sq) - 0.5);
      float jointP = smoothstep(0.44, 0.5, max(se.x, se.y)) * fade;
      float tone = sh21(floor(sq));
      float ang = 0.0;
    #else
    float ringI = floor(r / 1.6);
    float ang = atan(pz.y, pz.x);
    float segs = max(6.0, floor(ringI * 6.28));
    vec2 sett = vec2(fract(r / 1.6), fract(ang / 6.2832 * segs + ringI * 0.37));
    vec2 se = abs(sett - 0.5);
    float jointP = smoothstep(0.44, 0.5, max(se.x, se.y * 1.0)) * fade;
    float tone = sh21(vec2(ringI, floor(ang / 6.2832 * segs + ringI * 0.37)));
    #endif
    // pale granite setts with a few darker and warmer stones, a slate-dark inner disc, a brass-and-terracotta mosaic ring
    vec3 stone = mix(vec3(0.62, 0.63, 0.65), vec3(0.42, 0.43, 0.47), step(0.75, tone));
    stone = mix(stone, vec3(0.5, 0.44, 0.38), step(0.93, tone)) * (0.92 + 0.12 * fract(tone * 7.0));
    stone = mix(stone, vec3(0.2, 0.22, 0.26), smoothstep(12.5, 12.0, r));
    stone = mix(stone, mix(vec3(0.46, 0.4, 0.3), vec3(0.33, 0.24, 0.2), step(0.5, fract(ang * 16.0 / 6.2832 + tone * 0.0))),
      smoothstep(0.8, 0.2, abs(r - 22.0)));
    // sidewalks: square slabs; streets: asphalt with dashed lane lines
    vec2 tile = abs(fract(pz / 2.0) - 0.5);
    float grout = smoothstep(0.46, 0.5, max(tile.x, tile.y)) * fade;
    vec3 walk = vec3(0.4, 0.4, 0.41) * (0.95 + 0.1 * n2);
    vec3 asphalt = vec3(0.075, 0.08, 0.09) * (0.85 + 0.3 * n2 + 0.1 * n3);
    float dash = (1.0 - smoothstep(0.08, 0.14, fcm)) * step(0.5, fract((fc.x < fc.y ? pz.y : pz.x) / 6.0)) * (1.0 - smoothstep(0.1, 0.4, fw));
    asphalt = mix(asphalt, vec3(0.7, 0.68, 0.6), dash * 0.8);
    // beyond the houses that are built (city.js) the blocks show their roofs
    vec2 lot = floor(cell); float roof = sh21(lot + own.z * 91.0), roofs = smoothstep(ROOFS, 1.3 * ROOFS, dist);
    vec3 top = mix(vec3(0.34, 0.33, 0.31), mix(vec3(0.16, 0.17, 0.19), vec3(0.13, 0.17, 0.08), step(0.86, roof)), step(0.55, roof)) * (0.7 + 0.6 * fract(roof * 17.0));
    top = mix(vec3(0.24), top, 1.0 - smoothstep(18.0, 60.0, fw));
    col = mix(walk * (1.0 - 0.22 * grout), asphalt, street);
    col = mix(col, vec3(0.6, 0.6, 0.62), kerb);
    col = mix(col, mix(top, asphalt, street * 0.8), roofs);
    float lane = dash * street * (1.0 - plaza);
    vec3 lamps = vec3(1.0, 0.8, 0.4) * lane * (0.02 + 0.45 * (1.0 - uDay)) * fine;
    // boulevards from plaza to plaza (the same paving as on the bridges)
    if (ways.x < 14.0 + fw && ways.y > 40.0) {
      vec3 bc; ${ROAD_GLSL('ways', 'bg', 'bc')} float on = smoothstep(13.0 + soft, 13.0, ways.x) * smoothstep(44.0, 48.0, r); col = mix(col, bc, on); lamps = mix(lamps, bg, on); street *= 1.0 - on; kerb *= 1.0 - on; grout *= 1.0 - on;
    }
    // the promenade along the rim
    float rim = smoothstep(36.0 + soft, 36.0, edge) * lie.w; col = mix(col, vec3(0.47, 0.46, 0.44) * (0.92 + 0.12 * n2) * (1.0 - 0.2 * grout), rim * step(13.0, ways.x)); street *= 1.0 - rim;
    col = mix(col, stone * (1.0 - 0.3 * jointP), plaza);
    col *= 0.92 + 0.12 * n2;
    float ring = smoothstep(0.6, 0.0, abs(r - 30.0)) * plaza;
    glow += vec3(0.5, 0.8, 1.0) * ring * (0.25 + 0.9 * (1.0 - uDay));
    glow += lamps * (1.0 - plaza);
    // seen from afar at night: a carpet of lights
    glow += (vec3(1.0, 0.68, 0.34) * (0.05 + 0.5 * step(0.62, roof) * fract(roof * 31.0)) + vec3(0.6, 0.75, 1.0) * 0.4 * step(0.93, roof)) * roofs * (1.0 - uDay) * 0.35 * (1.0 - rim);
    // down the wall to the canal: storeys behind a stone front, a terrace every eight of them; on the quay slabs again
    float wall = smoothstep(${(WALL + 2).toFixed(1)}, ${(WALL - 1).toFixed(1)}, edge) * smoothstep(-2.0 - fw, 0.5, edge) * lie.w;
    if (wall > 0.0) {
      float hu = abs(wn.x) > abs(wn.z) ? wp.z : wp.x, up = alt - 3.0; vec2 wc = vec2(hu / 3.1, up / 3.6), wf = fract(wc), wi = floor(wc); float far = smoothstep(0.35, 1.3, max(fwidth(wc.x), fwidth(wc.y)));
      float terr = step(fract(up / 28.8), 0.10), win = step(0.2, wf.x) * step(wf.x, 0.8) * step(0.24, wf.y) * step(wf.y, 0.84) * (1.0 - terr), lit = step(0.6, sh21(wi)); vec3 lampC = mix(vec3(1.0, 0.7, 0.36), vec3(0.75, 0.88, 1.0), step(0.75, sh21(wi + 9.0)));
      vec3 front = mix(vec3(0.42, 0.38, 0.33), vec3(0.34, 0.35, 0.36), step(0.5, sh21(vec2(floor(hu / 24.8), 3.0)))) * (0.75 + 0.4 * svn(vec2(hu * 0.7, up * 0.06))); front = mix(front, vec3(0.5, 0.49, 0.46), terr);
      vec3 wcol = mix(front, vec3(0.03, 0.04, 0.05), mix(win, 0.33, far)); col = mix(col, wcol, wall);
      glow = mix(glow, lampC * mix(win * lit, 0.13, far) * (0.05 + 0.8 * (1.0 - uDay)), wall);
    }
    float quay = smoothstep(1.0, -1.0, edge) * lie.w; col = mix(col, vec3(0.36, 0.35, 0.33) * (0.9 + 0.2 * n2) * (1.0 - 0.25 * grout), quay); col = mix(col, vec3(0.05, 0.06, 0.05), smoothstep(0.8, -0.6, alt));
    glow = mix(glow, vec3(1.0, 0.75, 0.45) * (1.0 - uDay) * 0.35 * exp(-pow(abs(fract((pz.x + pz.y) / 30.0) - 0.5), 2.0) * 60.0) * step(-22.0, edge), quay);
    // warm pools of light under the plaza lamps at night (14 lamps on a 38 m circle)
    #ifdef TLOW
      glow += vec3(1.0, 0.75, 0.45) * col * exp(-(r - 37.5) * (r - 37.5) / 20.0) * 0.8 * (1.0 - uDay);
    #else
      float la = (floor(ang / 6.2832 * 14.0 + 0.5)) / 14.0 * 6.2832;
      float ld = length(pz - vec2(cos(la), sin(la)) * 38.0);
      glow += vec3(1.0, 0.75, 0.45) * col * exp(-ld * ld / 30.0) * 3.0 * (1.0 - uDay);
    #endif
    hd = (-grout * 0.01 - jointP * 0.01 + kerb * 0.06 - street * 0.04) * fine + (n3 - 0.5) * 0.004 * fade;`,
};

// Close-up textures (groundtex.js) per kind: a base, a second one where the mask says so, bare rock where it is steep.
// size: metres per tile of the two and of the bare rock (as large as what was scanned); w: weight of the three sizes they
// are laid at; wet: how far a film of water, ice or glass smooths the scan's own roughness; glint: added to the highlight;
// deep: metres between the lowest and the highest of the two scans;
// hue: how much of the scan's own play of colours the ground gets.
export const DETAIL = {
  rock: { a: 'regolith', b: 'stones', size: [3.1, 4.0, 2.7], w: [1.0, 0.7, 0.5], mask: 'smoothstep(0.35, 0.65, n2 * 0.5 + n1 * 0.5)', steep: [0.2, 0.42], deep: [0.05, 0.05], hue: 0.15, wet: '0.0' },
  desert: { a: 'sand', b: 'stones', r: 'strata', size: [2.5, 4.0, 1.8], w: [0.9, 0.6, 0.5], mask: 'smoothstep(0.42, 0.58, svn(wp.xz * 0.045) * 0.65 + n2 * 0.35)', steep: [0.12, 0.3], deep: [0.02, 0.05], hue: 0.8, wet: '0.0' },
  ice: { a: 'snow', b: 'rock', r: 'granite', size: [2.0, 2.7, 1.8], w: [0.45, 0.3, 0.3], mask: '0.3 * smoothstep(0.45, 0.7, n1)', steep: [0.16, 0.4], deep: [0.035, 0.03], hue: 0.4, wet: '0.35 + 0.4 * n2', glint: '30.0 * sp' },
  hazy: { a: 'sand', b: 'scree', r: 'rock', size: [2.5, 2.0, 2.7], w: [0.6, 0.6, 0.6], mask: '0.5 * smoothstep(0.45, 0.7, n1)', steep: [0.16, 0.4], deep: [0.025, 0.08], hue: 0.25, wet: '0.3 * n2' },   // ice of a Titan: grains and cobbles as hard as rock, and damp
  lava: { a: 'stones', b: 'basalt', r: 'basalt', size: [4.0, 2.0, 2.0], w: [0.95, 0.8, 0.6], mask: '0.75 * smoothstep(0.45, 0.65, n1 * 0.6 + n2 * 0.4)', steep: [0.2, 0.45], deep: [0.06, 0.05], hue: 0.5, wet: '0.5' },
  ocean: { a: 'sand', b: 'turf', r: 'basalt', size: [2.5, 2.0, 2.0], w: [0.8, 0.5, 0.4], mask: 'veg', steep: [0.3, 0.5], deep: [0.02, 0.04], hue: 0.6, wet: 'wet * 0.85' },
  terran: { a: 'turf', b: 'scree', size: [2.0, 2.0, 2.7], w: [0.85, 0.5, 0.45], mask: 'max(dirt, smoothstep(1.8, 0.6, above))', steep: [0.13, 0.27], deep: [0.04, 0.09], hue: 0.5, wet: 'smoothstep(0.5, -0.1, above) * 0.8' },
  city: { a: 'sand', b: 'sand', size: [2.4, 2.4, 2.7], w: [0.35, 0.3, 0.2], mask: '0.0', steep: [2, 3], deep: [0.004, 0.004], hue: 0.4, wet: 'street * 0.4' },
};
// what lies on the ground at a place: that of its kind, changed by its climate zone (zones.js)
export const detailOf = (spec) => ({ maskK: 1, patch: 0, tint: [0, 0], ...DETAIL[isHazyIce(spec) ? 'hazy' : DETAIL[spec.kind] ? spec.kind : 'rock'], ...ZONES[spec.site?.zone]?.ground });
// The uniforms for it. Another zone's pictures can be put into the same material on the way (zoneTo), hence slots for them.
const slot = (ref) => ({ ref, get value() { return this.ref.value; } });
const SCANS = (d) => [d.a, d.b, d.r ?? 'rock'].flatMap((n) => [n, `${n}-c`]), SLOTS = ['tGA', 'tCA', 'tGB', 'tCB', 'tGR', 'tCR'];
function detailUniforms(spec, env) {
  const d = detailOf(spec), names = SCANS(d), u = Object.fromEntries(SLOTS.map((k, i) => [k, slot(env.tex.use(names[i]))]));
  Object.assign(u, { uGW: { value: new THREE.Vector3() }, uGSize: { value: new THREE.Vector3() }, uGDeep: { value: new THREE.Vector2() }, uGHue: { value: 0 }, uPatch: { value: new THREE.Vector2() }, uTintA: { value: new THREE.Vector4() }, uTintB: { value: new THREE.Vector4() }, uTuft: { value: new THREE.Vector2(1, 1) } });
  setDetail(u, spec, 1); u.uTuft.value.set(...tuftOf(spec)); return u;
}
// k: how strongly the scans show, 1: fully (on the way from one zone into another they fade out and in again)
function setDetail(u, spec, k) {
  const d = detailOf(spec), hue = (n) => HUES[n] ?? [1, 1, 1];
  u.uGW.value.set(...d.w).multiplyScalar(k); u.uGSize.value.set(...d.size); u.uGDeep.value.set(...d.deep).multiplyScalar(k); u.uGHue.value = d.hue * k; u.uPatch.value.set(d.maskK, d.patch);
  u.uTintA.value.set(...hue(d.a), d.tint[0] * k); u.uTintB.value.set(...hue(d.b), d.tint[1] * k);
}
const TUFT = [1, 1], tuftOf = (spec) => ZONES[spec.site?.zone]?.grass ?? TUFT;
// from the ground of one place to that of another of the same kind, k 0..1
export function zoneTo(u, env, from, to, k) {
  const now = k < 0.5 ? from : to;
  // (both are asked for at the start, so that the new pictures have some seconds to arrive)
  if (u.uTuft.now !== now) { u.uTuft.now = now; SCANS(detailOf(to)).forEach((n) => env.tex.use(n)); const names = SCANS(detailOf(now)); SLOTS.forEach((s, i) => { u[s].ref = env.tex.use(names[i]); }); }
  setDetail(u, now, Math.abs(2 * k - 1)); const a = tuftOf(from), b = tuftOf(to); u.uTuft.value.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
}
// ice as hard as rock under a thick cold sky (Titan): sand and cobbles, never snow
export const isHazyIce = (spec) => spec.kind === 'ice' && spec.tempK < 130 && spec.pressureBar > 0.1;

// where the streets run (city-map.js): one for all the materials a city world's ground is drawn with
const plans = new WeakMap();
export function planOf(field) { if (!field?.boroughs) return null; let p = plans.get(field); if (!p) plans.set(field, p = createPlan(field)); return p; }

// env (normal quality): { tex: groundTextures(), relief: { value: 0..1, how deep the ground near by is }, cloudU }
// clip: for the pieces of clipmap.js: { clip, eye, mid, sink } (their uniforms); far: the globe's own picture of the
// region, for the ground further away than one can tell its kind: { tFar, uFarM, uFarO, uFarK } (descent.js);
// share: uniforms of another ground's material that this one has in common with it (the sun, say)
export function terrainMaterial(spec, low, env, { clip = null, far = spec.ground?.far ?? null, share = null, field = spec.ground?.field } = {}) {
  const c = spec.colors || {};
  const kind = KIND_FRAG[spec.kind] ? spec.kind : 'rock';
  const mat = low ? new THREE.MeshLambertMaterial({ color: 0xffffff }) : new THREE.MeshPhongMaterial({ color: 0xffffff, specular: new THREE.Color(0.04, 0.04, 0.04) });
  const hazy = isHazyIce(spec), det = DETAIL[hazy ? 'hazy' : kind], zoned = kind === 'terran' || kind === 'desert';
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
  const real = spec.place?.place ?? null, town = !low && !!real?.houses.length && !!real.photoNear, photo = (img) => {
    const t = new THREE.Texture(img);
    Object.assign(t, { flipY: false, colorSpace: THREE.NoColorSpace, anisotropy: 8, needsUpdate: true });
    mat.addEventListener('dispose', () => t.dispose());
    return t;
  };
  const u = {
    ...clip, ...far, ...(kind === 'city' && field && planOf(field).uniforms),
    ...(real && { tPhotoN: { value: town ? yardPicture(real, real.photoNear) : photo(real.photoNear) }, tPhotoF: { value: photo(real.photoFar) }, uPhoto: { value: new THREE.Vector4(spec.place.ox, spec.place.oz, real.near.half, real.far.half) }, ...(real.wide && { tPhotoW: { value: null }, uPhotoW: { value: new THREE.Vector4(real.wide.x0, real.wide.z0, real.wide.x1 - real.wide.x0, real.wide.z1 - real.wide.z0) }, uWideK: { value: 0 } }), tPave: { value: null }, uPave: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } }),
    uC1: { value: new THREE.Color().fromArray((low ? (v) => v : natural)(c.ground || [0.5, 0.5, 0.5])).multiply(FRESH[town ? 1 : 0]) },
    uC2: { value: new THREE.Color().fromArray((low || spec.kind !== 'ocean' ? (v) => v : natural)(c.ground2 || c.ground || [0.4, 0.4, 0.4])) },
    uTime: { value: 0 },
    uDay: { value: 1 }, 
    uSnow: { value: spec.site?.snowM ?? 1700 },
    uWind: { value: new THREE.Vector2(1, 0) },
    uHot: { value: Math.min(1, Math.max(0, ((spec.tempK || 200) - 300) / 900)) },
    uSunCol: { value: new THREE.Color(1, 1, 1) },
    uSunDirW: { value: new THREE.Vector3(0, 1, 0) },
    uSkin: { value: 0 },
    uMapO: { value: new THREE.Vector2(spec.ground?.frame.x0 ?? 0, spec.ground?.frame.z0 ?? 0) },   // where the middle of the map is
    tMap: { value: tint }, uMapHalf: { value: map?.half ?? 1 },
    ...(!low && { ...detailUniforms(spec, env), uRelief: env.relief, ...env.cloudU }),
    ...share,
  };
  mat.userData.u = u; mat.userData.tint = tint; let gone = false; mat.addEventListener('dispose', () => { gone = true; });
  if (real?.wide) real.wide.photo?.then((img) => { if (img && !gone) { u.tPhotoW.value = town ? yardPicture(real, img, true) : photo(img); u.uWideK.value = 1; } });
  mat.defines = { ...mat.defines, ...(low && { TLOW: '' }), ...(map && { SITE_MAP: '' }), ...(real && { PLACE: '' }), ...(town && { YARDS: '' }), ...(real?.wide && { WIDE: '' }), ...(clip ? { CLIP: '' } : { SKIN: '' }), ...(far && { FAR: '' }) };
  patchMaterial(mat, 'terrain-' + kind + (hazy ? '-hazy' : '') + (low ? '-low' : '') + (map ? '-map' : '') + (real ? '-place' : '') + (town ? '-town' : '') + (real?.wide ? '-wide' : '') + (clip ? '-clip' : '-skin') + (far ? '-far' : ''), {
    uniforms: u,
    ...TERRAIN_GLSL,
    fragPars: `${GLSL_NOISE}${GRASS_GLSL}${kind === 'city' ? PLAN_GLSL : ''}
      ${low ? '' : `${GROUND_GLSL}${HUE_GLSL}${CLOUD_GLSL} uniform sampler2D tGA, tGB, tGR, tCA, tCB, tCR; uniform vec3 uGW, uGSize; uniform vec2 uGDeep, uPatch; uniform vec4 uTintA, uTintB; uniform float uRelief, uGHue;`}
      varying float vShade, vAlt;
      uniform vec3 uC1; uniform vec3 uC2; uniform float uTime; uniform float uDay; uniform vec2 uWind; uniform float uHot;
      #ifdef CLIP
        uniform vec4 uClip; uniform vec3 uMid; uniform float uSink;
      #endif
      #ifdef FAR
        uniform sampler2D tFar; uniform mat3 uFarM; uniform vec3 uFarO, uFarK;
      #endif
      #ifdef SITE_MAP
        uniform sampler2D tMap; uniform float uMapHalf; uniform vec2 uMapO;
      #endif
      #ifdef PLACE   // the ground's true colour, from a satellite: share of light reflected
        uniform sampler2D tPhotoN, tPhotoF; uniform vec4 uPhoto;
        #ifdef WIDE
          uniform sampler2D tPhotoW; uniform vec4 uPhotoW; uniform float uWideK;
        #endif
        // the streets (earth/roadpaint.js): their colour, and how much of one is here
        ${PAVE_GLSL}
        float yardK = 0.5;      // what the ground between the houses is (earth/yards.js)
        vec3 photoAt(vec2 p) {
          p += uPhoto.xy; vec2 a = abs(p) / uPhoto.z; vec2 q = vec2(p.x, -p.y) * 0.5;
          vec3 f = texture2D(tPhotoF, q / uPhoto.w + 0.5).rgb; vec4 n = texture2D(tPhotoN, q / uPhoto.z + 0.5); float far = smoothstep(0.9, 0.99, max(a.x, a.y)), yF = 0.5;
          #ifdef WIDE     // the country around, sharper than the picture of everything
            vec2 w = (p - uPhotoW.xy) / uPhotoW.zw, e = min(w, 1.0 - w); float in_ = uWideK * smoothstep(0.0, 0.02, min(e.x, e.y)); vec4 c = texture2D(tPhotoW, vec2(w.x, 1.0 - w.y)); f = mix(f, c.rgb, in_); yF = mix(yF, c.a, in_);
          #endif
          #ifdef YARDS
            yardK = mix(n.a, yF, far);
          #endif
          return mix(n.rgb, f, far) * 0.356;
        }
      #endif
      uniform vec3 uSunCol; uniform vec3 uSunDirW; uniform float uSnow;
      varying float vAux; varying vec3 vWP; varying vec3 vWN;
      #ifdef SKIN
        varying float vOther; uniform float uSkin;
      #endif
      #ifdef TLOW
        varying vec2 vN01;
      #endif`,
    fragColor: `
      vec3 wp = vWP; vec3 wn = normalize(vWN);
      #ifdef CLIP
        if (max(abs(wp.x - uClip.x), abs(wp.z - uClip.y)) < uClip.z) discard;   // the finer grid is there
        vec3 upW = normalize(wp - uMid);
      #else
        const vec3 upW = vec3(0.0, 1.0, 0.0);
      #endif
      #ifdef SKIN    // two kinds of ground meet: they lie in patches among one another (uSkin 0: the first, 1: the second)
        if (vOther > 0.0 || uSkin > 0.5) {
          float t = 0.15 + 0.7 * (0.5 * svn(wp.xz * 0.013) + 0.3 * svn(wp.xz * 0.11 + 7.0) + 0.2 * svn(wp.xz * 1.1));
          if ((vOther > t) != (uSkin > 0.5)) discard;
        }
      #endif
      float slope = 1.0 - dot(wn, upW), alt = vAlt;   // height above the globe, not above the site's level
      float dist = length(vViewPosition);
      float fade = 1.0 - smoothstep(15.0, ${low ? '60.0' : '140.0'}, dist);
      float fw = length(fwidth(wp.xz));                 // metres per pixel: fade detail before it aliases
      #ifdef TLOW
        float n0 = vN01.x, n1 = vN01.y;
      #else
        float n0 = svn(wp.xz * 0.0021);
        float n1 = mix(0.5, sfbm(wp.xz * 0.012), 1.0 - smoothstep(0.35, 1.0, fw * 0.045));
      #endif
      #ifdef FAR
        // from high up: patches of many sizes, not a carpet of the ones that suit a walk
        vec2 fr = vec2(0.83 * wp.x - 0.56 * wp.z, 0.56 * wp.x + 0.83 * wp.z);
        vec2 wq = wp.xz + 700.0 * (vec2(svn(fr * 0.0009), svn(fr * 0.0009 + 17.0)) - 0.5) + 160.0 * (vec2(svn(wp.xz * 0.0043), svn(wp.xz * 0.0043 + 31.0)) - 0.5); fr += wq - wp.xz;
        float wide = 0.2 * svn(wp.xz * 0.00005) + 0.19 * svn(fr * 0.00013 + 3.0) + 0.17 * svn(wq * 0.00031 + 9.0) + 0.15 * svn(fr * 0.0008) + 0.12 * svn(wq * 0.0021) + 0.1 * mix(svn(fr * 0.0052), 0.5, smoothstep(0.5, 1.5, fw * 0.0052)) + 0.07 * mix(svn(wq * 0.013), 0.5, smoothstep(0.5, 1.5, fw * 0.013)), highK = smoothstep(250.0, 2500.0, dist);
        n0 = mix(n0, 0.5 + 0.9 * (wide - 0.5), highK); n1 = mix(n1, 0.5 + 0.9 * (wide - 0.5), highK);
      #endif
      float n2 = mix(0.5, svn(wp.xz * 0.4), 1.0 - smoothstep(0.6, 2.0, fw * 0.4));
      ${low ? 'float n3 = mix(0.5, svn(wp.xz * 3.1), 1.0 - smoothstep(0.4, 1.5, fw * 3.1));' : 'float n3 = 0.5;'}   // (normal quality: from the close-up textures below)
      float n4 = 0.5;
      // horizontal sedimentary / lava-flow layers for cliffs (wobbling a little with position); flat ground skips it
      #ifdef TLOW
        float strata = fract(alt * 0.45 + n1 * 2.5) * 0.6 + 0.2;
      #else
        float strata = svn(vec2(alt * 0.45 + n1 * 2.5 + n2 * 0.4, wp.x * 0.002 + wp.z * 0.002));
      #endif
      vec3 col = uC1; float hd = 0.0; vec3 glow = vec3(0.0);
      float bareK = 0.0, snowK = 0.0;   // rubble instead of plants, and how much snow lies on it all
      ${KIND_FRAG[kind]}
      #ifdef PLACE
        vec2 pe = abs(wp.xz + uPhoto.xy) / uPhoto.w; float inK = 1.0 - smoothstep(${real?.wide ? '0.84' : '0.62'}, 0.97, max(pe.x, pe.y) + 0.12 * (n1 - 0.5)); vec3 madeUp = col; float made = snowK;
        vec3 seen = (photoAt(wp.xz) * vec3(1.45, 1.32, 1.05) + vec3(0.004, 0.003, 0.0));
        float green = smoothstep(0.86, 1.06, seen.g / max(seen.r, 0.004));
        #ifdef YARDS
          float lawn = smoothstep(0.42, 0.2, yardK + 0.1 * (n2 - 0.5)) * inK, plaza = smoothstep(0.6, 0.72, yardK + 0.05 * (n2 - 0.5)) * inK, fine = smoothstep(0.84, 0.94, yardK);
          green = max(green, lawn);
        #endif
        // at one's feet grass and earth in the tone of the picture, further away the picture itself
        vec3 bare = seen * (0.75 + 0.5 * n2);
        vec3 feet = mix(bare, col * clamp(0.55 + 9.0 * seen.g, 0.6, 1.4), green);
        #ifdef YARDS
          feet = mix(feet, col * (0.75 + 0.5 * n1), lawn); seen = mix(seen, feet * ${low ? '1.0' : ALBEDO[kind].toFixed(2)}, 0.75 * lawn);
        #endif
        col = mix(feet, seen * (0.85 + 0.3 * n1) / ${low ? '1.0' : ALBEDO[kind].toFixed(2)}, smoothstep(60.0, 500.0, dist));
        // what is white in the picture is snow and ice, and whiter than the picture can show; on a glacier it is cracked
        snowK = smoothstep(0.3, 0.46, min(seen.r, seen.g)) * smoothstep(0.86, 0.98, 1.38 * seen.b / max(seen.r, 0.01)) * smoothstep(0.62, 0.4, slope); col = mix(col, vec3(0.86, 0.9, 0.96) * (0.9 + 0.12 * n1), snowK);
        bareK = max(1.0 - green, snowK); col = mix(madeUp, col, inK);
      #endif
      #ifdef PLACE
        vec4 pv = uPave[3].w > 0.0 ? paveAt(wp.xz + uPhoto.xy) : vec4(0.0);
        #ifdef YARDS     // squares and yards, where no street of the map is
          vec2 sq = wp.xz * 7.0; sq.x += 0.5 * mod(floor(sq.y), 2.0); vec3 yard = mix(vec3(0.085, 0.081, 0.075), vec3(0.19, 0.17, 0.15) * (1.0 - 0.45 * clamp(1.0 - fw * 10.0, 0.0, 1.0) * smoothstep(0.36, 0.48, max(abs(fract(sq.x) - 0.5), abs(fract(sq.y) - 0.5)))), fine);
          pv = vec4(mix(yard, pv.rgb, pv.a), max(pv.a, plaza));
        #endif
        float paved = pv.a;
        vec3 street = pv.rgb * (0.84 + 0.32 * svn(wp.xz * 0.9)) * (0.9 + 0.2 * mix(0.5, svn(wp.xz * 14.0), clamp(1.0 - fw * 9.0, 0.0, 1.0)));
        #ifdef TLOW
          col = mix(col, street, paved);
        #endif
      #endif
      #ifdef SITE_MAP
        col *= 3.0 * texture2D(tMap, vec2(wp.x - uMapO.x, uMapO.y - wp.z) / uMapHalf * 0.5 + 0.5).rgb;
      #endif
      ${low ? '' : `
      col *= ${ALBEDO[kind].toFixed(2)};
      float mB = ${det.mask}${zoned ? ' * uPatch.x' : ''};
      ${zoned ? 'if (uPatch.y > 0.0) mB = max(mB, smoothstep(0.62, 0.74, (0.65 * svn(wp.xz * 0.11 + 23.0) + 0.35 * n2) + 0.3 * uPatch.y) * (1.0 - smoothstep(400.0, 1500.0, dist)));' : ''}
      mB = clamp(max(mB, bareK), 0.0, 1.0); float fwUp = length(fwidth(wp)), cliff = smoothstep(${det.steep[0].toFixed(2)}, ${det.steep[1].toFixed(2)}, slope + (n2 - 0.5) * 0.12);
      // near by the ground has depth, and its stones throw shadows on one another
      vec2 gp = wp.xz; float dug = 1.0, reliefK = uRelief * (1.0 - smoothstep(9.0, 16.0, dist)) * (1.0 - cliff);
      if (reliefK > 0.01) {
        vec2 gs = uGSize.xy, deep = reliefK * uGDeep; float gh;
        gp = grelief(tCA, tCB, gp, gs, mB, normalize(cameraPosition - wp), deep, fw, gh);
        if (uSunDirW.y > 0.0) dug = mix(1.0, gshade(tCA, tCB, gp, gs, mB, uSunDirW, deep, fw, gh), reliefK);
      }
      // (only what is there is looked up: at the edges of these ifs its share is next to nothing, so no seam shows)
      vec4 gA = vec4(0.0, 0.0, 1.0, 1.0), gB = gA, hA = vec4(1.0, 1.0, 1.0, 0.9), hB = hA; float hueK = uGHue * (1.0 - smoothstep(120.0, 260.0, dist));
      if (cliff < 0.999) {
        if (mB < 0.999) { gA = gdetail(tGA, gp, uGSize.x, uGW, fw); if (hueK > 0.0) hA = ghue(tCA, gp, uGSize.x); }
        if (mB > 0.001) { gB = gdetail(tGB, gp + 3.7, uGSize.y, uGW * vec3(1.0, 0.7, 0.7), fw); if (hueK > 0.0) hB = ghue(tCB, gp + 3.7, uGSize.y); }
      }
      mB = clamp(mB + 1.6 * mB * (1.0 - mB) * (gB.w * gB.z - gA.w * gA.z), 0.0, 1.0);   // what stands out shows first
      vec4 gd = mix(gA, gB, mB), hue = mix(hA, hB, mB);
      vec3 gN = vec3(-gd.x, 0.0, -gd.y);
      if (cliff > 0.001) {
        float cbr, cop; vec3 cN = gcliff(tGR, wp, wn, uGSize.z, fwUp, cbr, cop);
        gN = mix(gN, cN, cliff); gd.z = mix(gd.z, cbr, cliff); gd.w = mix(gd.w, cop, cliff);
        if (hueK > 0.0) hue = mix(hue, gcliffhue(tCR, wp, wn, uGSize.z), cliff);
      }
      if (snowK > 0.0) { float s = snowK * (1.0 - cliff); gN *= 1.0 - 0.75 * s; gd.zw = mix(gd.zw, vec2(1.0), 0.8 * s); hue.rgb = mix(hue.rgb, vec3(1.0), s); }
      ${zoned ? `{ // litter, straw and clay have a colour of their own, whatever tone the map gives the country
        vec4 own = mix(uTintA, uTintB, mB); own.w *= (1.0 - cliff) * (1.0 - snowK) * (1.0 - 0.85 * smoothstep(20.0, 160.0, dist));
        col = mix(col, own.rgb * dot(col, vec3(0.3, 0.59, 0.11)), own.w);
      }` : ''}
      col *= mix(vec3(1.0), clamp(hue.rgb, 0.5, 1.6), hueK) * gd.z * mix(0.45, 1.0, gd.w);
      #ifdef PLACE
        #ifdef YARDS     // lawns are watered and mown: greener than the meadows, and not two alike
          float turf = 0.75 * lawn * (0.55 + 0.45 * smoothstep(0.3, 0.6, svn(wp.xz * 0.045 + 7.0))); col = mix(col, vec3(0.74, 1.15, 0.48) * dot(col, vec3(0.3, 0.59, 0.11)), turf);
        #endif
        col = mix(col, street * mix(0.8, 1.0, gd.w), paved); gN *= 1.0 - 0.75 * paved; hd *= 1.0 - paved;
      #endif
      hd *= ${kind === 'rock' ? '0.8' : kind === 'desert' ? '0.6' : '0.5'} * (1.0 - smoothstep(150.0, 900.0, dist));   // far away it would only sparkle
      // sunlight that gets here: not behind a mountain, not under a cloud, not down between the stones
      // roughness of the scan, smoothed by water or ice; further away slopes too small to see add to it
      float wetK = clamp(${det.wet}, 0.0, 1.0), rough = mix(mix(hue.a, 0.28, wetK), 0.95, 0.8 * (1.0 - wetK) * smoothstep(30.0, 300.0, dist));
      float sunVis = dug * clamp(vShade, 0.0, 1.0) * cloudSun(wp) * smoothstep(0.1, 0.75, gd.w);`}
      // cavity darkening: hollows in the bump field get less sky light
      col *= 0.85 + 0.15 * smoothstep(-0.15, 0.1, hd);
      #ifdef FAR
        vec3 fq = uFarM * wp + uFarO; vec3 seenFar = texture2D(tFar, fq.xy / fq.z * 0.5 + 0.5).rgb * uFarK.z;
        // (the map's colours are purer than any ground is: they come in slowly, on the way up)
        const vec3 LUM = vec3(0.3, 0.59, 0.11); seenFar = mix(col * clamp(dot(seenFar, LUM) / max(dot(col, LUM), 0.004), 0.3, 3.0), seenFar, 0.25 + 0.75 * smoothstep(log(uFarK.y), log(uFarK.y * 40.0), log(dist)));
        seenFar *= 0.8 + 0.4 * wide; seenFar = mix(seenFar, col, max(snowK, 0.6 * smoothstep(0.16, 0.4, slope)));     // (the globe's picture is too coarse for peaks)
        float farK = smoothstep(uFarK.x, uFarK.y, dist);
        #ifdef PLACE
          farK *= mix(1.0, smoothstep(log(4e4), log(2e5), log(dist)), inK);
        #endif
        #ifdef CLIP
          // open water, until the real sheet of it takes over close by (uSink)
          float seaK = ${['terran', 'ocean', 'desert', 'ice', 'city'].includes(kind) ? 'smoothstep(0.4, -0.6, vAux) * (1.0 - uSink)' : '0.0'};
          col = mix(col, mix(vec3(0.012, 0.045, 0.07), seenFar, farK), seaK); hd *= 1.0 - seaK; glow *= 1.0 - farK * 0.5;
        #endif
        col = mix(col, seenFar, farK); hd *= 1.0 - farK;
        ${low ? '' : 'gN *= 1.0 - farK;'}
        #ifdef CLIP
          ${low ? '' : 'gN *= 1.0 - seaK; sunVis = mix(sunVis, vShade, max(farK, seaK));'}
        #endif
      #endif
      diffuseColor.rgb = max(col, 0.0);`,
    fragNormal: `normal = sbump(-vViewPosition, normal, hd);
      ${low ? '' : 'normal = normalize(normal + mat3(viewMatrix) * gN);'}`,
    ...(!low && { sunVis: 'sunVis', fragSpecular: `specularStrength = gd.w * (1.0 + ${det.glint ?? '0.0'});`, fragShininess: '2.0 / max(rough * rough * rough * rough, 0.002) - 2.0 + 0.5' }),
    fragEmissive: 'totalEmissiveRadiance += glow;',
  });
  return mat;
}

// Steps out from the player that a ring lies at (the inverse of ringRadii).
const ringAt = (r, N, Rmax, near) => Math.log(r / near + 1) / Math.log(Rmax / near + 1) * (N - 1);

// now: false: the first picture of the ground is worked out bit by bit by follow(), too
export function createTerrain(spec, hf, low, env = null, now = true) {
  const N = low ? 84 : 200, M = low ? 112 : 288, NEAR = 2.2;
  const Rmax = groundRange(hf.R);
  const radii = ringRadii(N, Rmax, NEAR);
  const geo = polarGrid(N, M);
  const more = new Float32Array(3 * N * M).fill(1);   // height above water or how molten, height above the globe, share of sun
  geo.setAttribute('more', new THREE.BufferAttribute(more, 3));
  const other = new Float32Array(N * M), OT = new Float32Array(N * M); geo.setAttribute('other', new THREE.BufferAttribute(other, 1));   // share of a second kind of ground
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * M * 3).fill(0), 3));
  const cosT = new Float32Array(M), sinT = new Float32Array(M);
  for (let j = 0; j < M; j++) { cosT[j] = Math.cos(j / M * Math.PI * 2); sinT[j] = Math.sin(j / M * Math.PI * 2); }
  const mat = terrainMaterial(spec, low, env, { field: hf.field });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const centre = new THREE.Vector2(1e9, 1e9);

  // Everything is worked out ring by ring into spare arrays and swapped in when complete, so that a walking player
  // never waits for the whole ground at once.
  const P = new Float32Array(N * M * 3), NN = new Float32Array(N * M * 3), AX = new Float32Array(3 * N * M).fill(1);
  const sd = new THREE.Vector3(); let sl = 0, shaded = false, elev = 0;
  const setSun = (d) => { sd.fromArray(d).normalize(); sl = Math.hypot(sd.x, sd.z); shaded = !low && sd.y > -0.05 && sl > 0.05; elev = sd.y / Math.max(sl, 1e-3); };
  setSun(spec.sun?.dir ?? [0, 1, 0]);
  // (the points are kept relative to the grid's middle c: far out x and z are too large for a graphics card's numbers)
  function* work(c) {
    for (let i = 0; i < N; i++) {
      const cell = i > 0 && radii[i] - radii[i - 1] > 12 ? (radii[i] - radii[i - 1]) * 0.5 : 0;
      for (let j = 0; j < M; j++) {
        const k = i * M + j, px = radii[i] * cosT[j], pz = radii[i] * sinT[j], x = c.x + px, z = c.z + pz, y = hf.H(x, z, cell);
        P[3 * k] = px; P[3 * k + 1] = y; P[3 * k + 2] = pz;
        AX[3 * k] = spec.kind === 'lava' ? hf.aux(x, z) : hf.water === null ? 1e4 : y - hf.waterAt(x, z); AX[3 * k + 1] = y - hf.frame.sag(x, z);
        OT[k] = self.second ? self.second(x, z, AX[3 * k + 1]) : 0;
      }
      yield;
    }
    for (let i = 0; i < N; i++) {
      const a = Math.max(1, i - 1) * M, b = Math.min(N - 1, Math.max(i, 1) + 1) * M;
      for (let j = 0; j < M; j++) {
        // across the ring and along it
        const p = 3 * (a + j), q = 3 * (b + j), c = Math.max(1, i) * M, l = 3 * (c + (j + M - 1) % M), r = 3 * (c + (j + 1) % M);
        const ux = P[q] - P[p], uy = P[q + 1] - P[p + 1], uz = P[q + 2] - P[p + 2], vx = P[r] - P[l], vy = P[r + 1] - P[l + 1], vz = P[r + 2] - P[l + 2];
        const nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux, n = Math.hypot(nx, ny, nz) || 1, k = 3 * (i * M + j);
        NN[k] = nx / n; NN[k + 1] = ny / n; NN[k + 2] = nz / n;
      }
      if (i % 8 === 0) yield;
    }
    // the innermost ring is one single point
    for (let k = 0; k < 3 * M; k++) NN[k] = [0, 1, 0][k % 3];
    // Shadows of the terrain on itself, far beyond the reach of the shadow map: look from each point towards the sun
    // and find how high the ground in between rises, as the tangent of an angle, against the sun's.
    if (shaded) {
      const dx = sd.x / sl, dz = sd.z / sl;
      for (let i = 1; i < N; i++) {
        const step = radii[Math.min(N - 1, i + 1)] - radii[i], t0 = Math.max(6, 2.5 * Math.max(step, radii[i] * 6.28 / M));
        for (let j = 0; j < M; j++) {
          const k = 3 * (i * M + j), x = P[k], y = P[k + 1], z = P[k + 2];
          let top = -1;
          for (let t = t0; t < 14000; t *= 1.38) {
            const px = x + dx * t, pz = z + dz * t, r = Math.hypot(px, pz);
            if (r >= Rmax) break;
            const fi = ringAt(r, N, Rmax, NEAR), ii = Math.min(N - 2, Math.floor(fi)), u = fi - ii;
            let fj = Math.atan2(pz, px) / 6.283185307 * M; if (fj < 0) fj += M;
            const jj = Math.floor(fj) % M, v = fj - Math.floor(fj), jn = (jj + 1) % M;
            const h = (P[3 * (ii * M + jj) + 1] * (1 - v) + P[3 * (ii * M + jn) + 1] * v) * (1 - u)
              + (P[3 * (ii * M + M + jj) + 1] * (1 - v) + P[3 * (ii * M + M + jn) + 1] * v) * u;
            top = Math.max(top, (h - y) / t);
          }
          AX[k + 2] = smooth(-0.02, 0.02, elev - top);
        }
        yield;
      }
    }
  }
  function swap(c) {
    centre.set(c.x, c.z); for (const m of self.meshes) m.position.set(c.x, 0, c.z); const d = self.done; self.done = null; d?.();
    for (const [name, a] of [['position', P], ['normal', NN], ['more', AX], ['other', OT]]) { geo.attributes[name].array.set(a); geo.attributes[name].needsUpdate = true; }
  }
  // second(x, z, height above the globe): 0..1, how much of a second kind of ground there is; meshes: one for each kind
  const self = { second: null, meshes: [mesh] };
  let job = null;
  const start = (x, z) => { const c = { x, z }; return { c, it: work(c) }; };
  if (now) { const j = start(hf.frame.x0, hf.frame.z0); for (const _ of j.it); swap(j.c); } else job = start(hf.frame.x0, hf.frame.z0);
  return Object.assign(self, {
    mesh, Rmax, setSun,
    // the same ground once more in another material, and without one of them again
    dress(m) { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.receiveShadow = mesh.receiveShadow; o.position.copy(mesh.position); self.meshes.push(o); return o; },
    undress(o) { self.meshes.splice(self.meshes.indexOf(o), 1); if (self.mesh === o) self.mesh = self.meshes[0]; o.removeFromParent(); o.material.dispose(); },
    // everything again, where the grid is; done: called when it is there to see
    again(done) { job = start(centre.x, centre.y); self.done = done; }, isReady: () => centre.x < 1e8,
    // over into another frame; m: the matrix of it (carry in travel.js)
    carry(m) {
      if (job) { tiltPoints(P, m, job.c); shift(job.c, m); }
      const c = { x: centre.x, z: centre.y }; tiltPoints(geo.attributes.position.array, m, c); shift(c, m); geo.attributes.position.needsUpdate = true;
      centre.set(c.x, c.z); for (const o of self.meshes) o.position.set(c.x, 0, c.z);
    },
    // share of the sun that the terrain lets through to (x, z)
    shadeAt(x, z) {
      const px = x - centre.x, pz = z - centre.y, i = Math.min(N - 1, Math.max(1, Math.round(ringAt(Math.hypot(px, pz), N, Rmax, NEAR))));
      return more[3 * (i * M + ((Math.round(Math.atan2(pz, px) / 6.283185307 * M) + M) % M)) + 2];
    },
    // height of the ground as it is drawn at (x, z): between the grid's points it can differ a little from H
    meshAt(x, z) {
      const px = x - centre.x, pz = z - centre.y, p = geo.attributes.position.array, fi = Math.min(N - 1.001, ringAt(Math.hypot(px, pz), N, Rmax, NEAR)), i = Math.floor(fi);
      let fj = Math.atan2(pz, px) / 6.283185307 * M; if (fj < 0) fj += M;
      const j = Math.floor(fj) % M, jn = (j + 1) % M, v = fj - Math.floor(fj), h = (a, b) => p[3 * (a * M + b) + 1];
      const u = (Math.hypot(px, pz) - radii[i]) / (radii[i + 1] - radii[i]);
      return (h(i, j) * (1 - v) + h(i, jn) * v) * (1 - u) + (h(i + 1, j) * (1 - v) + h(i + 1, jn) * v) * u;
    },
    // Re-centre the fine part of the grid under the player once they have walked far enough: a few milliseconds per
    // picture, or at once after a jump. A fast vehicle asks for the place where it will be, earlier and with more time.
    follow(x, z, ms = 2.5, off = 30) {
      const d = Math.hypot(x - centre.x, z - centre.y);
      if (d > 200 + 8 * off && centre.x < 1e8) { job = null; const j = start(x, z); for (const _ of j.it); swap(j.c); return; }
      if (!job && d > off) job = start(x, z);
      if (!job) return;
      const t = performance.now();
      while (performance.now() - t < ms) if (job.it.next().done) { swap(job.c); job = null; return; }
    },
    // draw it only as far as `m` metres round its middle (tube.js draws the rest)
    only(m) { let n = N - 1; while (n > 1 && radii[n] > m) n--; geo.setDrawRange(0, n === N - 1 ? Infinity : 6 * M * (n + 1)); },
    dispose() { geo.dispose(); for (const m of self.meshes) m.material.dispose(); },
  });
}

// Water: same polar layout at a constant level (with curvature). Waves are a sum of travelling sines (deep-water
// dispersion, omega = sqrt(g k)) plus scrolling noise ripples. Shading: Schlick Fresnel between the water body colour
// (absorption makes deep water dark and shallow water show the bottom) and the reflected sky, evaluated with the same
// scattering model as the dome; a sharp sun glint plus a broader sheen; foam where the water gets shallow.
// Reading the picture without the water: rgb the light, a the distance along the view axis.
const SCENE_GLSL = /* glsl */`
uniform sampler2D tScene; uniform float uScene; uniform vec2 uScenePx; uniform mat4 uProj;
vec3 through(vec3 n, vec3 V, float dist, float sunVis, out float way) {
  vec2 uv = gl_FragCoord.xy * uScenePx;
  float w0 = texture2D(tScene, uv).a, under = max(0.0, w0 - vW);
  vec2 bend = (mat3(viewMatrix) * vec3(n.x, 0.0, n.z)).xy * min(under, 3.0) * 0.3 / max(vW, 0.3);
  vec4 s = texture2D(tScene, clamp(uv + bend * vec2(uProj[0][0], uProj[1][1]) * 0.5, 0.001, 0.999));
  if (s.a < vW) s = texture2D(tScene, uv);                  // something in front of the water: not that
  way = max(0.0, s.a - vW) * dist / vW;
  float down = way * max(V.y, 0.0);
  if (down < 9.0 && down > 0.02) s.rgb *= mix(1.0, caustic((cameraPosition - V * (dist + way)).xz, uTime), sunVis * smoothstep(0.02, 0.5, down) * exp(-down * 0.3) * smoothstep(60.0, 15.0, dist) * smoothstep(0.0, 0.25, uSunDir.y));
  return s.rgb;
}
// along the ray through the picture: rgb what it meets, a how sure that is
vec4 mirrored(vec3 from, vec3 R) {
  vec3 p = (viewMatrix * vec4(from, 1.0)).xyz, d = mat3(viewMatrix) * R;
  float t = 0.4 + 0.02 * vW, last = 0.0; vec2 uv; float k = -1.0;
  for (int i = 0; i < 22; i++) {
    vec3 q = p + d * t; if (q.z > -0.1) return vec4(0.0);
    uv = vec2(uProj[0][0] * q.x, uProj[1][1] * q.y) / -q.z * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y < 0.0) return vec4(0.0);
    float w = texture2D(tScene, uv).a, gap = -q.z - w;
    if (gap > 0.0 && cameraPosition.y + dot(viewMatrix[1].xyz, q * (w / -q.z)) > from.y - 0.1) { k = gap; break; }      // (the bottom of the water is no mirror image)
    last = t; t *= 1.42;
  }
  if (k < 0.0) return vec4(0.0);
  float hi = t;
  for (int i = 0; i < 5; i++) { float m = 0.5 * (last + hi); vec3 q = p + d * m; uv = vec2(uProj[0][0] * q.x, uProj[1][1] * q.y) / -q.z * 0.5 + 0.5; if (-q.z > texture2D(tScene, uv).a) hi = m; else last = m; }
  vec3 q = p + d * hi; vec4 s = texture2D(tScene, uv);
  float off = abs(-q.z - s.a), sure = 1.0 - smoothstep(0.04, 0.12, off / max(1.0, hi));       // passed behind something: not hit
  vec2 e = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - uv);
  vec3 T, L = atmoAerial(R, hi, from.y, T);                 // and the air on the way there
  return vec4(s.rgb * T + L, sure * e.x * e.y);
}
// the surface seen from under water: a window onto the world above, and round it a mirror
vec3 fromBelow(vec3 n, vec3 V, float dist) {
  vec3 d = -V; float c = max(dot(n, d), 0.0), s2 = 1.7689 * (1.0 - c * c);
  vec3 water = uDeep * (uSkyAmb * 1.6 + uSunG * max(uSunDir.y, 0.0) * 0.6) * 2.0 * exp(-ABSORB * 3.0);      // what it mirrors is the depth
  if (s2 >= 1.0) return water;
  vec3 r = normalize(1.33 * d + (sqrt(1.0 - s2) - 1.33 * c) * n), T;
  r.y = max(r.y, 0.02);
  vec3 sky = atmoSky(normalize(r), T); vec4 cl = cloudSky(normalize(r)); sky = sky * cl.a + cl.rgb;
  sky += uSunG * pow(max(dot(r, uSunDir), 0.0), 400.0) * 12.0;
  vec4 s = texture2D(tScene, clamp(gl_FragCoord.xy * uScenePx + (mat3(viewMatrix) * vec3(n.x, 0.0, n.z)).xy * 0.12, 0.001, 0.999));
  if (s.a < 3000.0 && s.a > vW) sky = s.rgb;                 // the shore, the ship
  float f = 0.02 + 0.98 * pow(1.0 - sqrt(1.0 - s2), 5.0);
  return mix(sky, water, f);
}`;

export function createWater(spec, hf, Rmax, low, colors, atmoU, cloudU = {}, now = true) {
  const N = low ? 60 : 90, M = low ? 96 : 128;
  const radii = ringRadii(N, Rmax, 3);
  const geo = polarGrid(N, M);
  const depthA = new Float32Array(N * M);
  geo.setAttribute('depth', new THREE.BufferAttribute(depthA, 1));
  const u = {
    ...atmoU, ...cloudU, ...THREE.UniformsLib.fog,
    uTime: { value: 0 }, uAmp: { value: spec.kind === 'ocean' ? 1 : 0.16 },
    uGravity: { value: Math.max(0.001, spec.g || 9.81) }, uWaveOrigin: { value: new THREE.Vector2() },
    ...(low ? {} : { tScene: { value: null }, uScene: { value: 0 }, uScenePx: { value: new THREE.Vector2() }, uProj: { value: new THREE.Matrix4() } }),      // the picture without the water (post.js)
    uFrameO: { value: new THREE.Vector2(hf.frame.x0, hf.frame.z0) },   // where the globe is level: the frame's own place
    uDeep: { value: colors.water.clone() }, uShallow: { value: low || spec.kind === 'ocean' ? colors.shallow : new THREE.Color(0.055, 0.075, 0.05) },      // lakes: brown-green, not a lagoon
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, fog: true, transparent: true, side: low ? THREE.FrontSide : THREE.DoubleSide,
    defines: low ? { WATER_LOW: 1 } : {},
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      #include <fog_pars_vertex>
      attribute float depth; varying float vDepth, vW; varying vec3 vWP; varying vec2 vWave;
      ${WAVE_GLSL}
      void main() {
        vec3 p = position;
        // waves shoal and die out in very shallow water
        // Geometry and normals use the same world phase, even when the polar mesh moves.
        vWave = (modelMatrix * vec4(p, 1.0)).xz + uWaveOrigin;
        float cell = length(p.xz) * 0.055;
        p.y += swell(vWave, cell).x * smoothstep(0.0, 1.8, depth);
        vWP = (modelMatrix * vec4(p, 1.0)).xyz; vDepth = depth;
        vec4 mvPosition = viewMatrix * vec4(vWP, 1.0);
        vW = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      ${ATMO_GLSL}
      ${low ? '' : CLOUD_GLSL + CLOUD_SKY_GLSL}
      uniform vec3 uDeep, uShallow; uniform vec2 uFrameO;
      varying float vDepth, vW; varying vec3 vWP; varying vec2 vWave;
      ${WAVE_GLSL}${low ? '' : UNDER_GLSL + SCENE_GLSL}
      void main() {
        #include <logdepthbuf_fragment>
        // the water sheet runs under all the land too; bail out early there (depth is negative under dry ground)
        if (vDepth < -0.3) discard;
        vec3 V = cameraPosition - vWP; float dist = length(V); V /= dist;
        vec2 q = vWave;
        float footprint = max(length(dFdx(q)), length(dFdy(q)));
        vec3 sw = swell(q, footprint);
        float shoal = smoothstep(0.0, 1.8, vDepth);
        vec2 gw = sw.yz * shoal;
        float fd = (1.0 - smoothstep(15.0, 140.0, dist)) * (1.0 - smoothstep(0.05, 0.4, footprint));
        // Crossed, travelling capillary ripples break up a glassy plane; fade at subpixel scale.
        gw += (vec2(svn(q * 1.3 + uTime * 0.4), svn(q.yx * 1.1 - uTime * 0.3)) - 0.5) * 0.30 * fd * (0.25 + 0.75 * uAmp) * shoal;
        #ifndef WATER_LOW
          vec2 ripple = vec2(sin(dot(q, vec2(9.4, 3.8)) - uTime * 4.8), sin(dot(q, vec2(-5.3, 10.1)) - uTime * 5.2));
          gw += ripple * 0.055 * fd * fd * (0.3 + 0.7 * uAmp) * shoal;
          gw += (vec2(svn(q * 4.1 - uTime * 0.9), svn(q.yx * 3.7 + uTime * 0.8)) - 0.5) * 0.18 * fd * shoal;
        #endif
        vec3 up = normalize(vec3((vWP.xz - uFrameO) / max(uRp, 1.0), 1.0).xzy);
        vec3 n = normalize(up - vec3(gw.x, 0.0, gw.y));
        #ifndef WATER_LOW
          if (uScene > 0.5 && !gl_FrontFacing) { gl_FragColor = vec4(fromBelow(n, V, dist), 1.0); return; }
        #endif
        float nv = clamp(dot(n, V), 0.0, 1.0);
        float fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
        vec3 R = reflect(-V, n); float into = R.y; R.y = abs(R.y);
        #ifndef WATER_LOW
          R.y = mix(R.y, sqrt(R.y * R.y + 0.0036), fd); R = normalize(R);      // no crease along the horizon in it
        #endif
        #ifdef WATER_LOW
          vec3 sky = mix(uSkyHor, uSkyZen, smoothstep(0.0, 0.5, R.y));
        #else
          vec3 T; vec3 Rs = normalize(R + vec3(0.0, 0.02, 0.0)), sky = atmoSky(Rs, T);
          vec4 cl = cloudSky(Rs); sky = sky * cl.a + cl.rgb;
          if (uScene > 0.5 && fres > 0.03) { vec4 seen = mirrored(vWP, Rs); sky = mix(sky, seen.rgb, seen.a); }      // what stands on the shore
        #endif
        #ifndef WATER_LOW
          sky = mix(sky, uDeep * (uSkyAmb * 1.1 + uSunG * max(uSunDir.y, 0.0) * 0.42), 0.8 * fd * smoothstep(0.03, -0.12, into));      // the back of one wave mirrors the next, not the sky
        #endif
        ${low ? 'const float sunVis = 1.0;' : 'float sunVis = cloudSun(vWP);'}
        // Broader glints at distance model the unresolved slope distribution.
        float rs = max(dot(R, uSunDir), 0.0);
        float rough = mix(0.012, 0.055, 1.0 - fd) + 0.04 * uAmp;
        float lobe = max(0.0, 2.0 / (rough * rough) - 2.0);
        vec3 spec = sunVis * uSunG * smoothstep(-0.02, 0.04, uSunDir.y) *
          (pow(rs, min(lobe, 1800.0)) * 20.0 + pow(rs, 45.0) * 0.95 + pow(rs, 8.0) * 0.06);
        // Beer-Lambert-inspired transmission: red light is lost sooner than blue-green.
        // The transparent sheet still shows the real terrain through the shallows.
        float depthM = max(vDepth, 0.0), pathM = depthM / max(nv, 0.22);
        vec3 transmission = exp(-vec3(0.70, 0.28, 0.14) * pathM);
        vec3 body = mix(uDeep, uShallow, transmission) *
          (uSkyAmb * 1.1 + sunVis * uSunG * max(uSunDir.y, 0.0) * 0.42);
        vec3 col = mix(body, sky, fres) + spec;
        // Breaking surf on ocean shores: narrow moving fronts plus filament-like foam.
        float swash = depthM + 0.50 * sw.x;
        float shore = (1.0 - smoothstep(0.10, 0.85, abs(swash - 0.26))) * smoothstep(-0.15, 0.06, vDepth);
        float foamN = svn(q * 0.65 + vec2(uTime * 0.08, -uTime * 0.06));
        #ifndef WATER_LOW
          if (fd > 0.02 && shore > 0.01) {
            vec2 flow = q * 1.8 + vec2(svn(q * 0.4), svn(q.yx * 0.4 + 19.0)) * 1.6;
            flow += (vec2(svn(q * 2.3 + 5.0), svn(q.yx * 2.3 + 11.0)) - 0.5) * 1.1 + (vec2(svn(q * 7.0), svn(q.yx * 7.0 + 3.0)) - 0.5) * 0.35;   // torn, not a net
            vec2 cells = svor(flow + vec2(uTime * 0.12, 0.0));
            float thick = 0.05 + 0.3 * smoothstep(0.35, 0.8, svn(q * 0.9 + 31.0));
            float filaments = (1.0 - smoothstep(0.2 * thick, thick, cells.y - cells.x)) * fd * (0.45 + 0.55 * svn(q * 3.1 - uTime * 0.05));   // along the borders between the cells
            foamN = max(foamN * 0.7, filaments);
          }
        #endif
        float froth = smoothstep(0.24, 0.66, foamN);
        float whitecaps = smoothstep(0.69, 1.05, sw.x) * smoothstep(0.10, 0.30, length(gw)) * (1.0 - smoothstep(80.0, 400.0, dist));
        float foam = clamp((shore * froth + whitecaps * foamN * 0.45) * min(1.0, uAmp * 1.35), 0.0, 1.0);
        col = mix(col, (uSunG * max(uSunDir.y, 0.05) * 0.85 + uSkyAmb) * 0.9, foam * 0.92);
        float absorption = 1.0 - dot(transmission, vec3(0.25, 0.5, 0.25));
        float alpha = clamp(mix(0.12, 0.97, absorption) + fres * (1.0 - absorption) + foam * 0.8, 0.0, 1.0);
        #ifndef WATER_LOW
          if (uScene > 0.5) {
            // the bottom, bent by the waves and seen through as much water as there really is
            float way; vec3 seen = through(n, V, dist, sunVis, way), tr = exp(-ABSORB * way);
            col = mix(seen * tr + mix(uDeep, uShallow, tr) * (1.0 - tr) * (uSkyAmb * 1.1 + sunVis * uSunG * max(uSunDir.y, 0.0) * 0.42), sky, fres) + spec;
            col = mix(col, (uSunG * max(uSunDir.y, 0.05) * 0.85 + uSkyAmb) * 0.9, foam * 0.92); alpha = 1.0;
          }
        #endif
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.userData.u = u;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2; mesh.layers.set(AFTER);
  const centre = new THREE.Vector2(1e9, 1e9);
  // worked out into spare arrays, ring by ring, and swapped in when complete
  const PW = new Float32Array(N * M * 3), DW = new Float32Array(N * M), ends = new Uint32Array(N);      // ends: where in the index a ring begins
  function* build(c) {
    const p = PW;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const k = i * M + j, t = j / M * Math.PI * 2;
        const px = radii[i] * Math.cos(t), pz = radii[i] * Math.sin(t), x = c.x + px, z = c.z + pz;
        const level = hf.waterAt(x, z), cell = i > 0 ? (radii[i] - radii[i - 1]) * 0.4 : 0;
        p[3 * k] = px; p[3 * k + 1] = level; p[3 * k + 2] = pz;
        DW[k] = level - hf.H(x, z, cell > 10 ? cell : 0);
      }
      yield;
    }
    centre.set(c.x, c.z); mesh.position.set(c.x, 0, c.z);
    geo.attributes.position.array.set(PW); depthA.set(DW);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.depth.needsUpdate = true;
    // keep only the triangles that touch water: the rest would be hidden under the land anyway, and with a
    // logarithmic depth buffer (no early depth test) every hidden water pixel would still cost a full shader run
    const idx = [];
    for (let i = 0; i < N - 1; i++) {
      ends[i] = idx.length;
      for (let j = 0; j < M; j++) {
        const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M;
        if (Math.max(depthA[a], depthA[b], depthA[c], depthA[d]) > -0.5) idx.push(a, b, c, b, d, c);
      }
    }
    geo.setIndex(idx);
    geo.computeBoundingSphere();
  }
  let job = null;
  const start = (x, z) => { const c = { x, z }; return { c, it: build(c) }; };
  if (now) for (const _ of start(hf.frame.x0, hf.frame.z0).it); else job = start(hf.frame.x0, hf.frame.z0);
  return {
    mesh, get ready() { return centre.x < 1e8; },
    // how far a wave lifts the water at (x, z) now, as drawn
    lift(x, z) { const d = hf.waterAt(x, z) - hf.H(x, z), k = Math.min(1, Math.max(0, d / 1.8)), o = u.uWaveOrigin.value; return sampleSwell(x + o.x, z + o.y, u.uTime.value, u.uGravity.value, u.uAmp.value, low ? 3 : undefined).h * k * k * (3 - 2 * k); },
    carry(m) {
      // Carry the phase at the centre through the translated tangent frame.
      // Rotation across very long journeys is approximated locally.
      u.uFrameO.value.set(hf.frame.x0, hf.frame.z0);
      const anchor = { x: centre.x, z: centre.y };
      if (centre.x < 1e8) {
        const old = { ...anchor }; shift(anchor, m);
        u.uWaveOrigin.value.x += old.x - anchor.x; u.uWaveOrigin.value.y += old.z - anchor.z;
      }
      if (job) { tiltPoints(PW, m, job.c); shift(job.c, m); }
      const c = { x: centre.x, z: centre.y }; tiltPoints(geo.attributes.position.array, m, c); shift(c, m); geo.attributes.position.needsUpdate = true;
      centre.set(c.x, c.z); mesh.position.set(c.x, 0, c.z);
    },
    follow(x, z, ms = 2) {
      const d = Math.hypot(x - centre.x, z - centre.y);
      if (d > 400 && centre.x < 1e8) { job = null; for (const _ of start(x, z).it); return; }
      if (!job && d > 45) job = start(x, z);
      const t = performance.now();
      while (job && performance.now() - t < ms) if (job.it.next().done) job = null;
    },
    // as in createTerrain
    only(m) { let n = N - 1; while (n > 1 && radii[n] > m) n--; geo.setDrawRange(0, n === N - 1 ? Infinity : ends[n + 1] ?? Infinity); },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

export { noise };
