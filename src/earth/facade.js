// What the houses of a real place look like. The map only has their footprints and, for some, a height: what sort of house it
// is follows from size, height and how near the old centre it stands. Doors, windows, shops, colours and chimneys are invented.
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial, hash } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { wallGlsl } from '../surface/walltex.js';
import { USE } from './survey.js';

export const SHED = 0, OLD = 1, HOME = 2, FLATS = 3, HALL = 4, CHURCH = 5, DORMER = 6, STACK = 7, PALACE = 8, STONE = 9;
// Where pitched roofs stand wall to wall there is an old centre, with narrow streets, shops and paving: at least a third of the
// ground is built on, 140 m around. Tells each house of a list whether it stands in one (b.core); the list is one square of the map
const C = 47;
export function findCores(houses) {
  if (!houses.length || houses[0].core !== undefined) return houses.coreAt; const sum = new Map(), at = (i, j) => i * 100003 + j;
  for (const b of houses) if (b.kind !== 1 && b.h > 6) { const k = at(Math.floor(b.x / C), Math.floor(b.z / C)); sum.set(k, (sum.get(k) ?? 0) + b.l * b.w); }
  const coreAt = (x, z) => { const i = Math.floor(x / C), j = Math.floor(z / C); let s = 0; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) s += sum.get(at(i + p, j + q)) ?? 0; return s > DENSE * 9 * C * C; };
  for (const b of houses) b.core = coreAt(b.x, b.z); houses.coreAt = coreAt; return coreAt;
}
const DENSE = 0.33;
// b: as in place.houses → one of the sorts above
export function sortOf(b) {
  const area = b.area ?? b.l * b.w; if (b.kind === 2 || b.use === USE.church) return CHURCH;
  if (b.use) {      // the official register says what it is used for
    if (b.use === USE.stone) return STONE; if (b.use === USE.palace) return PALACE; if (b.use === USE.garage || b.use === USE.canopy) return SHED;
    const old = b.kind !== 1 && b.h > 6 && b.core; if (b.use === USE.trade) return b.h < 7.5 && area < 170 ? SHED : area > 500 && b.h < 16 && !old ? HALL : old ? OLD : FLATS;
    if (b.h < 3.7 && area < 60) return SHED; return old ? OLD : b.use === USE.home && area < 300 && b.h < 12.5 ? HOME : FLATS;
  }
  if (b.h < 3.7 && area < 90) return SHED;
  if (area > 700 && b.h < 14 && b.kind === 1) return HALL;
  if (b.kind !== 1 && b.h > 6 && b.core) return OLD;
  return area < 300 && b.h < 12.5 ? HOME : FLATS;
}
// which pitched roofs slope on all four sides
export const hipped = (b, sort, seed) => b.eaves !== undefined ? b.hip && b.l > 1.05 * b.w : b.kind === 0 && b.l < 4 * b.w && b.l > 1.05 * b.w && b.w > 6 && hash(Math.round(b.x), Math.round(b.z), seed + 3) < (sort === OLD ? 0.3 : sort === HOME ? 0.22 : 0.3);

// Walls and roofs near by and in full quality: scans for plaster, stone, brick, tiles and slate (walltex.js); storeys and windows
// that fit the wall they are in. iHouse: a number for each house, where the ground is and where the eaves are (metres above the
// foot of the wall), what sort of house (+ 10: the triangle under the roof, which begins at the eaves)
// real: for the surveyed houses of survey.js, whose corners know themselves where they are on their wall or roof
export function fineMaterial(kind, cloudU, walls, real = false) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }), roof = kind === 'roof', u = { uDay: { value: 1 }, ...cloudU, ...walls };
  mat.userData.u = u;
  const tail = {
    fragNormal: 'normal = normalize((viewMatrix * vec4(normalize(faceN - faceT * slopeT.x - faceB * slopeT.y), 0.0)).xyz);',
    fragEmissive: 'totalEmissiveRadiance += glowT;', sunVis: 'cloudSun(vWP)',
  };
  const pars = (vary) => `${GLSL_NOISE}${CLOUD_GLSL}${wallGlsl('town')} uniform float uDay; ${vary}
      vec3 glowT, faceN, faceT, faceB; vec2 slopeT;
      float pickT(float k) { return fract(HOUSE * 97.31 + k * 0.618034); }                       // another number of the same house
      float inBox(vec2 p, vec2 lo, vec2 hi, vec2 w) { return wallBox(p, lo, hi, w); }`;
  const start = 'glowT = vec3(0.0); slopeT = vec2(0.0); faceN = normalize(vNw); bool behind = dot(faceN, cameraPosition - vWP) < 0.0; if (behind) faceN = -faceN;';
  if (real) {
    const vary = `varying vec3 vWP, vNw; ${roof ? 'varying vec4 vR;' : 'varying vec2 vA; flat varying vec4 vH; flat varying vec3 vG;'}\n#define HOUSE ${roof ? 'houseR' : 'vH.x'}\n`;
    return patchMaterial(mat, `town-${kind}-real`, {
      uniforms: u, vertexPars: `${roof ? 'attribute vec4 aRoof;' : 'attribute vec2 aAt; attribute vec4 aWall; attribute vec3 aGable;'} ${vary}`,
      vertexMain: `vWP = sWorld.xyz; vNw = normal; ${roof ? 'vR = aRoof;' : 'vA = aAt; vH = aWall; vG = aGable;'}`,
      fragPars: pars(roof ? `${vary} float houseR;` : vary),
      fragColor: `${start} vec3 out_ = normalize(vNw); faceT = length(out_.xz) > 1e-3 ? normalize(vec3(out_.z, 0.0, -out_.x)) : vec3(1.0, 0.0, 0.0); faceB = cross(faceN, faceT); if (faceB.y < 0.0) faceB = -faceB;
        ${roof ? `${ROOF_REAL}${ROOF}${EDGE}` : `${WALL_REAL}${WALL}`}`, ...tail,
    });
  }
  return patchMaterial(mat, `town-${kind}-fine2`, {
    uniforms: u,
    vertexPars: 'attribute vec4 iHouse; varying vec3 vP, vN, vWP, vT, vNw; varying float vUp; flat varying vec4 vH; flat varying vec3 vSize;',
    vertexMain: `vWP = sWorld.xyz; vN = objectNormal; vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = position * sc; vH = iHouse; vSize = sc;
      vNw = mat3(instanceMatrix) * (objectNormal / (sc * sc)); vUp = position.y * length(vec2(sc.y, sc.z * 0.5)); vT = instanceMatrix[abs(objectNormal.x) > 0.5 ? 2 : 0].xyz;`,
    fragPars: pars('varying vec3 vP, vN, vWP, vT, vNw; varying float vUp; flat varying vec4 vH; flat varying vec3 vSize;\n#define HOUSE vH.x\n'),
    fragColor: `${start} faceT = normalize(vT); faceB = cross(faceN, faceT); if (faceB.y < 0.0) faceB = -faceB;
      ${roof ? `${ROOF_BOX}${ROOF}` : `${WALL_BOX}${WALL}`}`, ...tail,
  });
}

const ROOF_BOX = /* glsl */`
  float flatR = step(0.999, abs(vN.y)), crest = smoothstep(0.965, 0.985, vP.y / vSize.y), wide_ = max(fwidth(vP.x), 1e-4), sheet = 0.0; vec2 at = flatR > 0.5 ? vP.xz : vec2(abs(vN.x) > 0.5 ? vP.z : vP.x, vUp);`;
// aRoof: metres along the eaves and up the slope, kind (0 tiles, 1 flat, 2 its edge, 3 hardly sloping: sheet metal or felt) + the house's number, metres from the top
const ROOF_REAL = /* glsl */`
  float part = floor(vR.z), flatR = step(0.5, part) * step(part, 1.5), sheet = step(2.5, part), wide_ = max(max(fwidth(vR.x), fwidth(vR.y)), 1e-4), crest = 1.0 - smoothstep(0.12, 0.16, vR.w); houseR = fract(vR.z) / 0.999; vec2 at = vR.xy;`;
const EDGE = /* glsl */`
  if (part == 2.0) { float zinc = 0.65 + 0.35 * smoothstep(-0.16, -0.02, vR.w); diffuseColor.rgb = (pickT(15.0) < 0.6 ? vec3(0.25, 0.26, 0.27) : pickT(15.0) < 0.8 ? vec3(0.2, 0.11, 0.07) : vec3(0.42, 0.41, 0.39)) * zinc; slopeT = vec2(0.0); }`;
const ROOF = /* glsl */`
  float k = pickT(1.0), age = pickT(2.0), mk = flatR + sheet > 0.5 ? 5.0 : k < 0.84 ? 3.0 : 4.0;
  at += (1.0 - flatR) * floor(HOUSE * 97.0) * vec2(0.37, 0.71);
  // clay from fresh over weathered to brown and grey concrete tiles; slate; flat roofs of gravel and felt, a few of them green
  vec3 scan = wallAt(at, mk); float grey = dot(scan, vec3(0.3, 0.59, 0.11)); vec3 shade;
  if (mk < 3.5) { scan = mix(vec3(grey), scan, k < 0.14 ? 0.12 : mix(0.62, 0.3, age)); shade = k < 0.14 ? vec3(0.3, 0.29, 0.29) : mix(vec3(0.46, 0.4, 0.37), vec3(0.24, 0.215, 0.2), age); }
  else if (mk < 4.5) { scan = vec3(grey); shade = vec3(0.27, 0.28, 0.31); }
  else { scan = vec3(grey); shade = vec3(mix(0.42, 0.7, age)); }
  float blot = svn(vWP.xz * 0.55) * 0.6 + svn(vWP.xz * 2.1) * 0.4, fw = wide_;
  diffuseColor.rgb = scan * shade * (0.74 + 0.5 * blot);
  if (flatR < 0.5) {      // moss and soot run down; the ridge has its own row of tiles
    float run = svn(vec2(at.x * 1.7, at.y * 0.25)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.09, 0.06), 0.42 * age * smoothstep(0.52, 0.85, run));
    diffuseColor.rgb *= 1.0 - 0.3 * crest * (1.0 - smoothstep(0.05, 0.3, fw));
    if (sheet > 0.5) diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(0.05, 0.02, abs(fract(at.x / 0.6) - 0.5) * 0.6) * (1.0 - smoothstep(0.03, 0.15, fw));      // seams of the sheets
    if (behind) diffuseColor.rgb = vec3(0.16, 0.115, 0.075);      // seen from below: boards
  } else if (pickT(3.0) > 0.86) diffuseColor.rgb = mix(vec3(0.1, 0.12, 0.045), vec3(0.17, 0.14, 0.07), blot);
  slopeT = wallSlope(at, mk) * (1.0 - 0.6 * flatR);`;

// side: 1 at the short ends, under: 1 above the eaves; across, up: metres from the left end and from the ground; tall: up to the eaves;
// tip, rise: where the gable's tip is, and how high above the eaves; cover: up to where the house next door hides the wall; raised: it does not begin at the ground
const WALL_BOX = /* glsl */`
  float sort = mod(vH.w, 10.0), under = step(9.5, vH.w), side = abs(vN.x) > 0.5 ? 1.0 : 0.0, len = side > 0.5 ? vSize.z : vSize.x, raised = 0.0, cover = 0.0;
  float across = (side > 0.5 ? vP.z : vP.x) + 0.5 * len, up = vP.y + (under > 0.5 ? vH.z : 0.0) - vH.y, tall = vH.z - vH.y, tip = 0.5 * len, rise_ = vSize.y; bool front = vN.x * (pickT(8.0) - 0.5) >= 0.0;`;
const WALL_REAL = /* glsl */`
  float sort = mod(vH.y, 10.0), side = mod(floor(vH.y / 10.0), 2.0), raised = step(19.5, vH.y), len = vH.w, across = vA.x, up = vA.y, tall = vH.z, under = step(tall, up), tip = vG.x, rise_ = vG.y, cover = vG.z; bool front = side < 0.5; if (sort == 0.0) side = 1.0;`;
const WALL = /* glsl */`
  bool noble = sort == 8.0, stony = sort == 9.0; if (noble) sort = 1.0; if (stony) sort = 5.0;
  vec2 at = vec2(across, up) + floor(vH.x * 97.0) * vec2(0.37, 0.71), fw = vec2(max(fwidth(across), 1e-4), max(fwidth(up), 1e-4)); float px = max(fw.x, fw.y), close = 1.0 - smoothstep(0.12, 0.5, px);
  // ---- plaster, stone, brick. Reflected light as measured on such walls: white ones about 0.6, old ones less
  float a = pickT(4.0), b = pickT(5.0), old = pickT(6.0), mk = 0.0; vec3 paint;
  if (sort == 1.0) {      // the old town: sandy, ochre, grey and pale red, some of shell limestone
    paint = a < 0.3 ? vec3(0.5, 0.43, 0.33) : a < 0.52 ? vec3(0.57, 0.51, 0.42) : a < 0.66 ? vec3(0.49, 0.38, 0.23) : a < 0.78 ? vec3(0.45, 0.42, 0.38) : a < 0.9 ? vec3(0.46, 0.33, 0.26) : vec3(0.44, 0.43, 0.35); mk = old > 0.9 || noble ? 1.0 : 0.0;
  } else if (sort == 5.0) { paint = a < 0.5 ? vec3(0.54, 0.49, 0.38) : vec3(0.5, 0.44, 0.35); mk = a < 0.6 || stony ? 1.0 : 0.0; }
  else if (sort == 4.0) { paint = a < 0.5 ? vec3(0.46, 0.47, 0.48) : a < 0.7 ? vec3(0.58, 0.58, 0.56) : a < 0.85 ? vec3(0.2, 0.25, 0.31) : vec3(0.4, 0.38, 0.34); mk = 5.0; }
  else if (sort == 7.0) { paint = vec3(0.4, 0.37, 0.33); mk = a < 0.6 ? 2.0 : 0.0; }
  else { paint = a < 0.42 ? vec3(0.63, 0.585, 0.52) : a < 0.64 ? vec3(0.59, 0.52, 0.42) : a < 0.76 ? vec3(0.48, 0.45, 0.41) : a < 0.86 ? vec3(0.55, 0.45, 0.3) : a < 0.95 ? vec3(0.5, 0.4, 0.33) : vec3(0.36, 0.34, 0.32); mk = sort == 2.0 && old > 0.95 ? 2.0 : 0.0; if (sort == 0.0 && old > 0.7) mk = 5.0; }
  paint *= (0.88 + 0.2 * b) * vec3(1.02, 0.96, 0.98); vec3 scan = wallAt(at, mk); float grain = dot(scan, vec3(0.3, 0.59, 0.11)) / 0.36;
  vec3 wall = mk == 1.0 ? mix(vec3(grain * 0.36), scan, 0.6) * vec3(1.18, 1.12, 0.98) : mk == 2.0 ? mix(vec3(grain * 0.36), scan, 0.75) * vec3(0.72, 0.66, 0.62) : paint * mix(1.0, grain, 0.55);
  vec3 trim = sort == 1.0 ? (mk == 1.0 || a < 0.64 ? vec3(0.45, 0.4, 0.31) : vec3(0.42, 0.27, 0.21)) * mix(1.0, grain, 0.5) : paint * 1.06;
  if (noble) wall = mix(wall, vec3(0.47, 0.41, 0.3) * mix(1.0, grain, 0.3), 0.6);      // dressed stone, finely jointed
  slopeT = wallSlope(at, mk) * (noble ? 0.25 : mk == 0.0 ? 0.5 : 1.0);
  if (sort == 4.0) { float rib = fract(across * 3.2); wall *= mix(1.0, 0.8 + 0.32 * smoothstep(0.1, 0.3, rib) * smoothstep(1.0, 0.8, rib), close); }       // ribbed sheet metal
  // rain leaves streaks, the ground splashes up, and under the eaves it stays dark
  float streak = svn(vec2(across * 2.6, up * 0.22) + vH.x * 50.0), blot = svn(at * 0.45);
  wall *= (0.86 + 0.2 * blot) * (1.0 - 0.16 * smoothstep(0.55, 0.9, streak)); if (under < 0.5) wall *= 1.0 - 0.32 * smoothstep(0.9, 0.0, tall - up) * step(sort, 3.5);
  float foot = sort == 1.0 ? 0.75 : sort == 2.0 || sort == 3.0 ? 0.42 : 0.0; if (under < 0.5 && foot > 0.0) wall = mix(wall, (sort == 1.0 ? trim * 0.85 : paint * 0.52), 1.0 - smoothstep(foot - fw.y, foot + fw.y, up));
  wall *= 0.7 + 0.3 * smoothstep(-0.1, 0.9 + 0.5 * blot, up);

  // ---- openings: storeys and axes that divide the wall evenly, so that no window is cut off at a corner or by the roof
  float storey = noble ? 4.4 : sort == 1.0 ? 3.15 : sort == 5.0 ? 99.0 : 2.85, floors = max(1.0, floor(tall / storey + 0.3)), sh = tall / floors;
  float bay = noble ? 3.6 : sort == 1.0 ? mix(1.9, 2.5, b) : sort == 2.0 ? mix(2.7, 3.7, b) : sort == 3.0 ? mix(2.9, 3.6, b) : sort == 4.0 ? 5.5 : sort == 5.0 ? 5.2 : 3.2, bays = max(1.0, floor((len - 0.7) / bay + 0.25)), bw = (len - 0.7) / bays;
  if (under > 0.5) sh = 2.9; float v = under > 0.5 ? up - tall : up;
  vec2 id = vec2(floor((across - 0.35) / bw), floor(v / sh)), p = vec2((fract((across - 0.35) / bw) - 0.5) * bw, v - id.y * sh);
  float dice = sh21(id + vH.x * 91.0), dice2 = sh21(id.yx * 1.7 + vH.x * 57.0), hw = noble ? 0.68 : sort == 1.0 ? 0.5 : sort == 2.0 ? mix(0.55, 0.8, pickT(7.0)) : mix(0.6, 0.95, pickT(7.0)), lo = sort == 1.0 ? 0.85 : 0.95, hi = noble ? sh - 0.9 : sort == 1.0 ? min(2.55, sh - 0.4) : min(2.3, sh - 0.35);
  float has = 1.0, door = 0.0, shop = 0.0, arch = 0.0; bool edge = id.x < 0.0 || id.x > bays - 0.5; if (len < 2.4 || edge) has = 0.0;
  bool ground = under < 0.5 && id.y == 0.0 && raised < 0.5; if (id.y * sh + (under > 0.5 ? tall : 0.0) < cover - 0.6 || stony || (raised > 0.5 && tall < 2.4)) has = 0.0; bool bare_ = has == 0.0; float way = floor(pickT(8.0) * bays);
  if (sort == 2.0) { if (dice2 < (side > 0.5 ? 0.34 : 0.1)) has = 0.0; if (dice2 > 0.8 && !ground && under < 0.5) { lo = 0.12; } }                                        // blank stretches; French windows
  if (sort == 3.0 && side > 0.5 && len < 16.0 && id.x != floor(bays * 0.5)) has = 0.0;                                                                                  // blocks of flats: hardly anything at the short ends
  if ((sort == 1.0 || sort == 2.0 || sort == 3.0) && ground && side < 0.5 && id.x == way) { door = 1.0; has = 1.0; hw = sort == 3.0 ? 0.95 : 0.55; lo = 0.0; hi = sort == 1.0 ? min(2.9, sh - 0.3) : 2.15; }
  else if (sort == 1.0 && !noble && ground && pickT(9.0) < 0.42) { shop = 1.0; has = 1.0; hw = 0.5 * bw - 0.2; lo = mix(0.3, 0.8, pickT(16.0)); hi = min(2.6, sh - 0.7); }
  if (sort == 4.0) { if (ground && dice < 0.2 && tall > 4.0) { door = 2.0; hw = 1.9; lo = 0.0; hi = min(3.8, tall - 0.8); } else { hw = bw * 0.42; hi = sh - 0.55; lo = max(1.2, hi - 1.1); if (dice2 < 0.35) has = 0.0; } }
  if (sort == 5.0) { hw = 0.75; lo = min(3.2, tall * 0.3); hi = tall * 0.8; arch = 1.0; if (tall > 15.0 && tall > 1.6 * len) { hi = tall - 1.4; lo = hi - 3.4; if (len > 3.0 && abs(id.x + 0.5 - bays * 0.5) > 0.9) has = 0.0; } if (under > 0.5) { hw = 0.6; lo = 1.2; hi = 2.8; if (id.y > 0.5 || abs(id.x + 0.5 - bays * 0.5) > 0.6) has = 0.0; } else if (tall < 5.0) has = 0.0; }
  if (bare_ && !(sort == 0.0 && raised + cover < 0.5)) { has = 0.0; door = 0.0; shop = 0.0; }
  if (sort == 0.0) { if (side > 0.5 && len < 8.0 && raised + cover < 0.5) { p.x = across - 0.5 * len; id.x = 0.0; hw = min(1.25, len * 0.5 - 0.35); door = 2.0; lo = 0.0; hi = min(2.15, tall - 0.3); has = under > 0.5 || hw < 0.7 || !front ? 0.0 : 1.0; } else has = 0.0; }
  if (sort == 6.0) { has = side; p = vec2(across - 0.5 * len, up + vH.y * step(raised, 0.5)); id = vec2(0.0); hw = min(0.46, len * 0.5 - 0.22); lo = 0.28; hi = rise_ - 0.12; } if (sort == 7.0) has = 0.0;
  // under the roof only where the window has room below the slope
  if (under > 0.5) { if (sort == 2.0 || sort == 3.0) hw = min(hw, 0.55); float share = (id.y * sh + hi + 0.35) / max(rise_, 0.01), mid_ = (id.x + 0.5) * bw + 0.35; if (mid_ - hw - 0.25 < tip * share || mid_ + hw + 0.25 > len - (len - tip) * share) has = 0.0; if (sort == 0.0 || sort == 4.0) has = 0.0; }
  vec2 A = vec2(-hw, lo), B = vec2(hw, hi); float round_ = arch > 0.5 ? 1.0 - smoothstep(-px, px, length(vec2(p.x, max(0.0, p.y - (hi - hw)))) - hw) : 1.0, win = inBox(p, A, B, fw) * has * round_;
  vec3 V = normalize(cameraPosition - vWP); float deep = door > 1.5 ? 0.1 : sort == 1.0 || sort == 5.0 ? 0.24 : 0.15; vec2 q = p + vec2(dot(-V, faceT), -V.y) / max(dot(V, faceN), 0.1) * deep;
  float open = win * inBox(q, A, B, fw) * (arch > 0.5 ? 1.0 - smoothstep(-px, px, length(vec2(q.x, max(0.0, q.y - (hi - hw)))) - hw) : 1.0);
  // surround of stone, sill, shutters (few houses still have them), the dirt under the sill
  if (has > 0.5 && sort != 4.0 && sort != 0.0 && door < 1.5) {
    float band = sort == 1.0 || sort == 5.0 ? 0.14 : 0.05, rim = inBox(p, A - band, B + band, fw) * (1.0 - win) * round_; if (arch > 0.5) rim = (1.0 - smoothstep(-px, px, length(vec2(p.x, max(0.0, p.y - (hi - hw)))) - hw - band)) * step(lo - band, p.y) * (1.0 - win);
    wall = mix(wall, trim, rim * (sort == 2.0 || sort == 3.0 ? 0.7 : 1.0)); slopeT *= 1.0 - rim;
    if (lo > 0.2) { wall = mix(wall, sort == 1.0 ? trim * 1.12 : vec3(0.42), inBox(p, vec2(-hw - 0.1, lo - 0.09), vec2(hw + 0.1, lo), fw)); wall *= 1.0 - 0.3 * close * inBox(p, vec2(-hw, lo - 0.6), vec2(hw, lo - 0.09), fw + 0.12) * smoothstep(lo - 0.7, lo - 0.1, p.y) * (0.4 + 0.9 * streak); }
    if (pickT(10.0) > (sort == 1.0 ? 0.8 : 0.86) && sort < 2.5 && lo > 0.4 && shop + door < 0.5 && bw > 4.0 * hw + 0.3) {
      float leaf = inBox(vec2(abs(p.x), p.y), vec2(hw + 0.03, lo - 0.02), vec2(2.0 * hw + 0.02, hi + 0.02), fw); vec3 tone = pickT(11.0) < 0.45 ? vec3(0.05, 0.085, 0.06) : pickT(11.0) < 0.75 ? vec3(0.085, 0.052, 0.036) : vec3(0.23, 0.225, 0.21);
      wall = mix(wall, tone * mix(0.95, 0.7 + 0.5 * smoothstep(0.1, 0.4, fract(p.y * 17.0)), close), leaf); slopeT *= 1.0 - leaf;
    }
  }
  // what is behind the opening: glass that shows the sky or the house opposite, curtains, blinds; frames in front of it
  float rise = 0.5 + 0.5 * reflect(-V, faceN).y, fres = pow(1.0 - clamp(dot(V, faceN), 0.0, 1.0), 4.0), lit = step(sort == 4.0 ? 0.9 : 0.72, dice); vec3 R = reflect(-V, faceN), sky = mix(vec3(0.05, 0.05, 0.045), vec3(0.34, 0.41, 0.5), smoothstep(0.42, 0.62, rise + 0.05 * svn(vWP.xz * 0.3 + vWP.y * 0.4)));
  vec3 glass = mix(vec3(0.022, 0.024, 0.026) * (0.6 + 0.8 * dice2), sky, 0.16 + 0.75 * fres); float dim = 1.0;
  if (sort < 3.5 && shop + door < 0.5) {
    float cloth = step(0.4, dice2) * smoothstep(0.32, 0.4, abs(q.x) / hw + 0.05 * sin(q.x * 45.0)); glass = mix(glass, vec3(0.36, 0.35, 0.33) * (0.75 + 0.25 * sin(q.x * 60.0) * close), cloth * 0.75 * (1.0 - fres));
    if (sort > 1.5 && dice2 < 0.34) { float down = hi - (hi - lo) * (0.12 + 2.4 * dice2), slat = smoothstep(down - fw.y, down + fw.y, q.y); glass = mix(glass, vec3(0.42) * mix(0.92, 0.75 + 0.4 * smoothstep(0.1, 0.35, fract(q.y * 19.0)), close), slat); dim = 1.0 - slat; }       // roller blinds, half down
  }
  if (shop > 0.5) { glass = mix(vec3(0.05, 0.045, 0.04) * (0.5 + svn(vec2(q.x * 2.3 + dice * 30.0, q.y * 1.6)) * 1.6), sky, 0.14 + 0.7 * fres); lit = 1.0; }
  if (arch > 0.5) glass = mix(vec3(0.03, 0.032, 0.036) * (0.7 + 0.9 * sh21(floor(q * 5.0))), sky, 0.1 + 0.4 * fres);
  vec2 rimq = min(q - A, B - q); float e = min(rimq.x, rimq.y), wide = arch > 0.5 ? 0.0 : 0.065, bar = wide > 0.0 ? 1.0 - smoothstep(wide, wide + px, e) : 0.0, thin = min(1.0, 0.1 / px);
  if (door < 0.5 && arch < 0.5) { float mid = shop > 0.5 ? step(1.2, hw) : hw > 0.42 ? 1.0 : 0.0; bar = max(bar, mid * (1.0 - smoothstep(0.04, 0.04 + px, abs(q.x)))); if (sort == 1.0 && shop < 0.5) bar = max(bar, 1.0 - smoothstep(0.03, 0.03 + px, abs(q.y - mix(lo, hi, 0.68)))); }
  if (arch > 0.5) bar = close * 0.7 * max(1.0 - smoothstep(0.015, 0.015 + px, abs(fract(q.x * 2.5) - 0.5) / 2.5), 1.0 - smoothstep(0.015, 0.015 + px, abs(fract(q.y * 1.3) - 0.5) / 1.3));
  float fc = pickT(12.0); vec3 frame = shop > 0.5 ? vec3(0.06, 0.055, 0.05) : arch > 0.5 ? vec3(0.03) : sort == 1.0 || fc < 0.72 ? vec3(0.55, 0.55, 0.53) : fc < 0.87 ? vec3(0.09, 0.095, 0.1) : vec3(0.16, 0.09, 0.05);
  if (door > 0.5) {
    float wood = 0.75 + 0.4 * svn(vec2(q.x * 26.0, q.y * 1.6)); vec3 tone = door > 1.5 ? (sort == 0.0 ? mix(vec3(0.5), vec3(0.17, 0.1, 0.06), step(0.62, fc)) : vec3(0.36, 0.37, 0.38)) : fc < 0.4 ? vec3(0.13, 0.075, 0.045) : fc < 0.6 ? vec3(0.06, 0.09, 0.075) : fc < 0.8 ? vec3(0.45, 0.45, 0.44) : vec3(0.1, 0.105, 0.115);
    glass = tone * (door > 1.5 ? mix(1.0, 0.72 + 0.4 * smoothstep(0.05, 0.2, fract(q.y * (sort == 0.0 ? 2.2 : 5.0))), close) : wood); dim = 0.0; frame = tone * 0.7;
    if (door < 1.5) { float pane = inBox(vec2(abs(q.x), q.y), vec2(sort == 3.0 ? 0.08 : -1.0, sort == 3.0 ? 0.25 : 1.35), vec2(hw - 0.17, hi - 0.2), fw); glass = mix(glass, mix(vec3(0.03), sky, 0.2 + 0.6 * fres), pane); dim = pane * 0.7; lit = 1.0; }
  }
  glass = mix(glass, frame, bar * thin); if (sort == 4.0 || sort == 0.0) slopeT *= 1.0 - win;
  // the strip over the shops
  if (sort == 1.0 && ground && pickT(9.0) < 0.42 && side < 0.5) { float strip = inBox(vec2(across, up), vec2(0.35, sh - 0.55), vec2(len - 0.35, sh - 0.18), fw); vec3 tone = 0.8 * mix(vec3(0.05, 0.06, 0.06), pickT(13.0) < 0.5 ? vec3(0.22, 0.05, 0.04) : vec3(0.06, 0.13, 0.12), step(0.45, pickT(14.0))); wall = mix(wall, tone, strip); }
  // rain pipes of zinc at the ends of the long sides
  if (side < 0.5 && under < 0.5 && sort > 0.5 && sort < 3.5) { float d = abs(across - 0.2) - 0.05; float pipe = 1.0 - smoothstep(-px, px, d); wall = mix(wall, vec3(0.27, 0.28, 0.29) * (0.7 + 0.6 * smoothstep(-0.05, 0.05, across - 0.2)), pipe * min(1.0, 0.1 / px)); }
  wall = mix(wall, wall * 0.55, win * (1.0 - open)); slopeT *= 1.0 - win;
  // far away only the share of the glass is left
  float far = smoothstep(0.35, 1.1, px), part = has > 0.0 ? 1.0 : 0.0; float w = mix(open, clamp(2.0 * hw * (hi - lo) / (bw * sh), 0.0, 0.5) * part, far);
  diffuseColor.rgb = mix(wall, glass, w);
  glowT = mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.8, 0.55), step(0.6, dice2)) * w * mix(lit, 0.28, far) * dim * (1.0 - bar * thin) * (0.35 + 0.35 * dice2) * (1.0 - uDay);`;
