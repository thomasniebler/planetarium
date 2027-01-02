// Props for the surface worlds: boulders, (alien) trees, city towers with
// lit windows, sky traffic, the gas-giant platform and its cloud sea. All procedural; instanced where numerous.
import * as THREE from 'three';
import { AFTER } from './waves.js';
import { rng, fbm3, GLSL_NOISE, patchMaterial } from './noise.js';
import { glowTexture } from './sky.js';
import { GROUND_GLSL, HUE_GLSL } from './groundtex.js';
import { CLOUD_GLSL } from './clouds.js';
import { wallGlsl, wallTextures } from './walltex.js';
import { ALBEDO, isHazyIce } from './terrain.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const C = (r, g, b) => new THREE.Color(r, g, b);

// ---- boulders / ice blocks -----------------------------------------------------------------------------------------
// An icosphere squashed and pushed around by 3D noise, with a few flat "fracture" planes cut into it so it reads as a
// broken rock rather than a potato. sharp = angular, faceted blocks (ice, fresh lava).
export function rockGeometry(seed, sharp, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, sharp ? Math.max(0, detail - 1) : detail);
  const p = g.attributes.position, R = rng(seed);
  const planes = [];
  for (let k = 0; k < 4; k++) {
    const n = new THREE.Vector3(R() * 2 - 1, R() * 1.2 - 0.2, R() * 2 - 1).normalize();
    planes.push([n, 0.55 + R() * 0.3]);
  }
  const v = new THREE.Vector3(), s = R() * 50;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1 + 0.35 * fbm3(v.x * 1.2 + s, v.y * 1.2, v.z * 1.2, seed & 1023, 3);
    v.multiplyScalar(k);
    for (const [n, d] of planes) {     // cut: clamp the point onto the plane if it sticks out past it
      const h = v.dot(n);
      if (h > d) v.addScaledVector(n, -(h - d) * 0.85);
    }
    p.setXYZ(i, v.x * 1.1, v.y * 0.68, v.z * 0.95);
  }
  // Icosahedra come non-indexed: weld the shared corners for smooth normals (sharp blocks keep their facets).
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const ng = sharp ? g : mergeVertices(g);
  if (ng !== g) g.dispose();
  ng.computeVertexNormals();
  return ng;
}

// The large ones, seen from close by: more cuts with worn edges, ledges, and roughness at several scales.
export function boulderGeometry(seed, sharp, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, R = rng(seed), v = new THREE.Vector3(), s = R() * 50;
  const planes = [];
  for (let k = 0; k < 13; k++) planes.push([new THREE.Vector3(R() * 2 - 1, R() * 1.5 - 0.5, R() * 2 - 1).normalize(), 0.42 + R() * 0.34]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.32 * fbm3(v.x * 1.1 + s, v.y * 1.1, v.z * 1.1, seed & 1023, 2));
    for (const [n, d] of planes) { const h = v.dot(n); if (h > d) v.addScaledVector(n, -(h - d) * 0.97); }
    const ledge = Math.sin((v.y + 0.15 * fbm3(v.x * 2 + s, v.y, v.z * 2, 7, 2)) * 17) * 0.012;
    v.multiplyScalar(1 + (sharp ? 0.05 : 0.07) * fbm3(v.x * 3.5 + s, v.y * 3.5, v.z * 3.5, 31, 4) + ledge);
    p.setXYZ(i, v.x * 1.1, v.y * 0.72, v.z * 0.95);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const ng = mergeVertices(g, 1e-4); g.dispose(); ng.computeVertexNormals();
  return ng;
}

// Rock shading: albedo from the world palette, horizontal strata and speckle in object space (so every instance looks
// different and nothing stretches), darker and dustier near the ground (ambient occlusion + settled dust), lighter on
// top. Bump from the same noise for a crisp, gritty surface.
// Normal quality: the close-up textures of groundtex.js in world space, dust on top, darker where it meets the ground.
// vRk = (the stone's own number, height within the stone 0..1, sun not blocked by the terrain, metres per tile)
export const ROCK_FRAG = {
  fragPars: `${GLSL_NOISE}${GROUND_GLSL}${HUE_GLSL}${CLOUD_GLSL} uniform sampler2D tGA, tGR, tCR; uniform vec3 uC1, uC2; uniform float uAlb;
    varying vec3 vWP; varying vec3 vWN; varying vec4 vRk;`,
  fragColor: `
    // (stones thinner than a pixel get values from beyond their edges: light below zero, which the glow spreads as a black spot)
    vec4 rk = clamp(vRk, vec4(0.0, 0.0, 0.0, 0.1), vec4(1.0, 1.0, 1.0, 3.0));
    vec3 rn = normalize(vWN), rp = vWP + rk.x * vec3(3.1, 7.7, 5.3);
    float rbr, rop;
    vec3 rN = gcliff(tGR, rp, rn, rk.w * 3.0, 0.0, rbr, rop);
    vec4 rt = gtap(tGA, rp.xz / rk.w);
    float top = smoothstep(0.45, 0.9, rn.y);
    rN = mix(rN, vec3(-rt.g, 0.0, -rt.b), top * 0.7) * 0.8;
    float big = svn(rp.xy * 1.7 + rp.z * 1.3);
    vec3 col = mix(uC2, uC1, 0.25 + 0.4 * rk.x + 0.25 * big) * (0.72 + 0.5 * fract(rk.x * 7.7)) * mix(rbr, rt.r * 2.0, top * 0.6) * mix(vec3(1.0), gcliffhue(tCR, rp, rn, rk.w * 3.0).rgb, 0.6 - 0.4 * top);
    col = mix(col, uC1 * 1.05 * rt.r * 2.0, smoothstep(0.7, 0.97, rn.y) * 0.5);                // dust settled on top
    diffuseColor.rgb *= col * uAlb * mix(0.4, 1.0, rk.y) * mix(0.55, 1.0, rop);
    float sunVis = rk.z * cloudSun(vWP);`,
  fragNormal: 'normal = normalize(normal + mat3(viewMatrix) * rN);',
  sunVis: 'sunVis',
};
// living worlds have weathered grey-brown field stones, not lumps of the colour of their grass
export function rockUniforms(spec, env) {
  const living = spec.kind === 'terran' || spec.kind === 'ocean', c = spec.colors;
  const g = c.ground2 ?? c.ground, l = (g[0] + g[1] + g[2]) / 3;
  const dry = spec.kind === 'desert';
  const c1 = living ? g.map((v) => 0.55 * l + 0.45 * v) : dry ? c.ground.map((v) => 0.35 * l + 0.62 * v) : c.ground;
  const c2 = living ? c1.map((v) => v * 0.6) : dry ? c.ground2.map((v) => 0.5 * l + 0.35 * v) : c.ground2;     // basalt under the dust
  const hazy = isHazyIce(spec), stone = hazy ? 'rock' : { terran: 'granite', ice: 'granite', lava: 'basalt', ocean: 'basalt' }[spec.kind] ?? 'rock';
  return { uC1: { value: new THREE.Color().fromArray(c1) }, uC2: { value: new THREE.Color().fromArray(c2) }, uAlb: { value: living ? 0.6 : (ALBEDO[spec.kind] ?? 0.8) * 0.95 },
    tGA: env.tex.use(spec.kind === 'ice' && !hazy ? 'snow' : 'sand'), tGR: env.tex.use(stone), tCR: env.tex.use(`${stone}-c`) };
}
export function rockMaterialHQ(spec, env, sharp, rockU = rockUniforms(spec, env)) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: !!sharp });
  mat.shadowSide = THREE.DoubleSide;        // (they stand in the ground: with their backs only, a strip of light stays at their feet)
  patchMaterial(mat, 'rock-hq' + (sharp ? '-sharp' : ''), {
    uniforms: { ...rockU, ...env.cloudU },
    vertexPars: 'varying vec3 vWP; varying vec3 vWN; varying vec4 vRk;',
    vertexMain: `vWP = sWorld.xyz; vWN = objectNormal; float seed = 0.0, sz = 1.0;
      #ifdef USE_INSTANCING
        vWN = mat3(instanceMatrix) * (objectNormal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
        seed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071); sz = length(instanceMatrix[1].xyz);
      #endif
      vRk = vec4(seed, smoothstep(-0.55, 0.15, position.y), 1.0, clamp(sz * 0.8, 0.6, 3.0));`,
    ...ROCK_FRAG,
  });
  return mat;
}

export function rockMaterial(c1, c2, low, sharp) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: false, flatShading: !!sharp });
  const u = { uC1: { value: new THREE.Color().fromArray(c1) }, uC2: { value: new THREE.Color().fromArray(c2) } };
  mat.userData.u = u;
  patchMaterial(mat, 'rock' + (low ? '-low' : '') + (sharp ? '-sharp' : ''), {
    uniforms: u,
    vertexPars: 'varying vec3 vOP; varying vec3 vONr; varying float vSeed;',
    vertexMain: `vOP = position; vONr = normal; vSeed = 0.0;
      #ifdef USE_INSTANCING
        vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071);
      #endif`,
    fragPars: `${GLSL_NOISE} uniform vec3 uC1; uniform vec3 uC2; varying vec3 vOP; varying vec3 vONr; varying float vSeed;`,
    fragColor: `
      vec3 op = vOP * 2.0 + vSeed * 17.0;
      float n1 = svn(op.xz * 1.3 + op.y * 0.7);
      float n2 = svn(op.xy * 4.0 + op.z * 3.1);
      ${low ? 'float n3 = 0.5;' : 'float n3 = svn(op.zy * 13.0 + op.x * 9.0);'}
      float strata = svn(vec2(vOP.y * 6.0 + n1 * 1.5, vSeed * 40.0));
      vec3 col = mix(uC2, uC1, 0.35 + 0.5 * n1) * (0.75 + 0.35 * strata) * (0.88 + 0.24 * n2);
      float top = clamp(normalize(vONr).y, -1.0, 1.0);
      col = mix(col, uC1 * 1.05, smoothstep(0.55, 0.95, top) * 0.45);                  // dust settled on top
      col *= mix(0.5, 1.0, smoothstep(-0.55, 0.1, vOP.y));                             // occluded underside
      diffuseColor.rgb *= col * 1.6;
      float hd = (n2 - 0.5) * 0.05 + (n3 - 0.5) * 0.015 + (strata - 0.5) * 0.03;`,
    fragNormal: 'normal = sbump(-vViewPosition, normal, hd);',
  });
  return mat;
}

// ---- city towers ---------------------------------------------------------------------------------------------------
// Towers are stacks of boxes (podium, shaft, setbacks, crown, rooftop plant). The per-instance colour is used as data:
// r = building seed, g = facade style (0 glass curtain wall, 0.5 punched windows, 1 ribbon windows, 2 bare stone), b = 1 on the topmost
// part (gets aircraft-warning lights). Windows sit on a 3.4 m floor grid in world space, so all parts of a building
// line up. Glass reflects a sky gradient with Schlick Fresnel (grazing views up the facade mirror the sky) and glints
// in the sun; at night a random share of rooms is lit, warm or cool, with whole office floors sometimes on.
// Every instance also says where it is in its building (aPart: x, y and z of the box's foot, m; w: the street's height
// above the building's), so that the windows go by the building and not by the place. mat.userData.loft is the same for
// bodies that are not boxes: they bring along how far round (`along`) a point is.
// walls: wallTextures(renderer, 'city')
// manner: mannerOf(spec) (city-manner.js), the paints of this world
export function towerMaterial(c1, c2, low, atmoU, walls = null, manner = null) {
  walls = low ? null : walls ?? wallTextures(null, 'city');
  const u = {
    uDay: { value: 1 }, uC1: { value: new THREE.Color().fromArray(c1) }, uC2: { value: new THREE.Color().fromArray(c2) },
    uSkyZen: atmoU.uSkyZen, uSkyHor: atmoU.uSkyHor, uSkyAmb: atmoU.uSkyAmb, uSunG: atmoU.uSunG, uSunDir: atmoU.uSunDir, ...walls,
    uPaint: { value: (manner?.walls ?? [[0.66, 0.56, 0.44], [0.78, 0.78, 0.76], [0.2, 0.23, 0.28], [0.34, 0.2, 0.16]]).map((c) => new THREE.Vector3(...c)) }, uCast: { value: new THREE.Vector3(...(manner?.cast ?? [1, 1, 1])) },
  };
  const mat = facade(false); mat.userData.loft = facade(true); return mat;
  function facade(loft) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }); mat.userData.u = u;
  return patchMaterial(mat, 'tower' + (loft ? '-loft' : '') + (low ? '-low' : ''), {
    uniforms: u,
    vertexPars: `flat varying vec3 vData; varying vec3 vWP, vON, vNw, vTw; varying vec2 vFac; attribute vec4 aPart; ${loft ? 'attribute vec2 along;' : ''}`,
    vertexMain: `vWP = sWorld.xyz; vON = objectNormal; vData = vec3(0.0);
      vec3 iS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), lp = position * iS + aPart.xyz;
      vNw = normalize(mat3(instanceMatrix) * (objectNormal / (iS * iS)));
      ${loft ? 'vFac = vec2(along.x, along.y * iS.y); vTw = normalize(cross(vNw, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0));'
        : 'bool ew = abs(objectNormal.x) > 0.5; vFac = vec2(ew ? lp.z : lp.x, lp.y); vTw = normalize(ew ? instanceMatrix[2].xyz : instanceMatrix[0].xyz);'} vFac.y -= aPart.w;
      #ifdef USE_INSTANCING_COLOR
        vData = instanceColor;
      #endif`,
    fragPars: `${GLSL_NOISE} ${low ? '' : wallGlsl('city')} uniform float uDay; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uPaint[4], uCast; uniform vec3 uSkyZen; uniform vec3 uSkyHor; uniform vec3 uSkyAmb;
      uniform vec3 uSunG; uniform vec3 uSunDir;
      flat varying vec3 vData; varying vec3 vWP, vON, vNw, vTw; varying vec2 vFac; vec2 wslope;`,
    fragColor: `
      float seed = vData.r, style = vData.g; wslope = vec2(0.0);
      // facade palette: the world's own colours plus sandstone, pale concrete, dark steel and terracotta
      ${low ? `
      // LOW: the world colour, sandstone, pale concrete and dark steel from two mixes (no branch chain)
      float pk = fract(seed * 7.13);
      vec3 base = mix(mix(uC1, uPaint[0], step(0.3, pk)), mix(uPaint[1], uPaint[2], step(0.78, pk)), step(0.5, pk))
        * (0.8 + 0.35 * fract(seed * 13.7));` : `
      float pk = fract(seed * 7.13);
      vec3 base = pk < 0.3 ? mix(uC1, uC2, fract(seed * 3.1)) : pk < 0.5 ? uPaint[0] : pk < 0.7 ? uPaint[1]
        : pk < 0.88 ? uPaint[2] : uPaint[3];
      base = mix(vec3(dot(base, vec3(0.33))), base, 0.7) * 0.8;
      base *= 0.8 + 0.35 * fract(seed * 13.7);
      // what the wall is made of: a scan (walltex.js), in the building's own shade. Plaster and concrete are painted, stone and brick are not
      float kind = fract(seed * 7.13), mk = style > 1.5 ? 3.0 : style < 0.25 ? 5.0 : style < 0.75 ? (kind < 0.24 ? 0.0 : kind < 0.4 ? 1.0 : kind < 0.62 ? 2.0 : kind < 0.8 ? 4.0 : 3.0) : kind < 0.4 ? 3.0 : kind < 0.7 ? 5.0 : 2.0;
      vec3 shade = mk > 2.5 && mk < 4.5 ? base / 0.36 : uCast * (mk < 0.5 ? 0.5 : mk < 1.5 ? 0.75 : 1.0) * (0.8 + 0.4 * fract(seed * 13.7));
      if (style < 0.25) shade = base * 1.5;`}
      float side = step(abs(vON.y), ${loft ? '0.86' : '0.5'}) * step(style, 1.5), hu = vFac.x, up = vFac.y;
      float bay = style < 0.25 ? 1.6 : 2.8;
      vec2 cell = vec2(hu / bay, up / 3.4);
      vec2 f = fract(cell), id = floor(cell);
      // window opening per style: curtain wall = nearly all glass; punched = small holes; ribbon = continuous bands
      vec2 lo = style < 0.25 ? vec2(0.06, 0.12) : style < 0.75 ? vec2(0.22, 0.3) : vec2(0.0, 0.28);
      vec2 hi = style < 0.25 ? vec2(0.94, 0.95) : style < 0.75 ? vec2(0.78, 0.82) : vec2(1.0, 0.8);
      ${low ? 'float win = step(lo.x, f.x) * step(f.x, hi.x) * step(lo.y, f.y) * step(f.y, hi.y) * side;' : `
      if (style > 0.75) { lo.x = -1.0; hi.x = 2.0; }      // (a ribbon has no ends)
      vec2 fw = max(fwidth(cell), vec2(1e-4)); float win = wallBox(f, lo, hi, fw) * side;`}
      float aa = 1.0 - clamp(max(fwidth(cell.x), fwidth(cell.y)) * 1.5 - 0.3, 0.0, 1.0);
      float cover = min(hi.x - lo.x, 1.0) * (hi.y - lo.y);
      float winA = mix(cover * side, win, aa);
      // which rooms are lit tonight: random per window, more on some floors, fewer late at night
      ${low ? 'float lit = step(0.7 + 0.2 * uDay, sh21(id + seed * 57.0));' : `
      float floorOn = step(0.82, sh21(vec2(id.y, seed * 91.0)));
      float lit = max(step(0.7 + 0.2 * uDay, sh21(id + seed * 57.0)), floorOn * step(0.3, sh21(id + seed * 3.0)));`}
      float litA = mix(${low ? '0.13 - 0.06 * uDay' : '0.3 - 0.2 * uDay'}, lit, aa);
      float wh = sh21(id * 1.7 + 3.0);
      vec3 wcol = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.88, 1.0), step(0.65, wh)) * (0.25 + 0.5 * fract(wh * 13.0));
      ${low ? 'wcol = mix(vec3(0.2, 0.17, 0.12), wcol, max(aa, 0.3));      // from afar nearer to their mean, or the fronts flicker' : ''}
      vec3 tintG = mix(vec3(0.02, 0.05, 0.07), vec3(0.03, 0.06, 0.05), step(0.5, fract(seed * 5.3)));   // blue or green glass
      vec3 roof = style > 1.5 ? vec3(0.5, 0.48, 0.45) : base * 0.45;
      ${low ? `
      // LOW: no per-pixel reflection maths, just a fixed share of the sky's colour
      vec3 glass = tintG + mix(uSkyHor, uSkyZen, 0.6) * 0.3;
      vec3 frame = base * (0.85 + 0.15 * step(0.5, f.y)) * (style < 0.25 ? 0.55 : 1.0);
      diffuseColor.rgb = side > 0.5 ? frame * (1.0 - winA) : roof;
      vec3 tglow = glass * winA * side + wcol * winA * litA * side * (0.15 + 0.85 * (1.0 - uDay));` : `
      vec3 V = normalize(cameraPosition - vWP), Nw = normalize(vNw), Tw = normalize(vTw);
      // the panes lie back in the wall: through an opening one sees, from the side, its jamb, lintel or sill
      float rec = style < 0.25 ? 0.06 : 0.22; vec2 q = f + vec2(dot(-V, Tw), -V.y) / max(dot(V, Nw), 0.08) * rec / vec2(bay, 3.4);
      float jamb = win * (1.0 - wallBox(q, lo, hi, fw)) * aa; winA *= 1.0 - jamb;
      float pane = sh21(id * 1.3 + seed * 11.0), pane2 = sh21(id * 2.1 + seed * 29.0), far = smoothstep(0.35, 1.2, max(fwidth(cell.x), fwidth(cell.y)));
      // every pane sits a little askew and bulges a little: that is what breaks a glass front's reflection into pieces
      vec3 Ng = normalize(Nw + Tw * ((pane - 0.5) * 0.035 + (f.x - 0.5) * 0.03) + vec3(0.0, (pane2 - 0.5) * 0.03 + (f.y - 0.5) * 0.02, 0.0));
      vec3 Rr = reflect(-V, Ng);
      float fres = 0.05 + 0.95 * pow(1.0 - max(dot(V, Ng), 0.0), 5.0);
      // mirrored: the sky, and in front of it the buildings across the street
      vec3 skyR = mix(uSkyHor, uSkyZen * 1.3, smoothstep(-0.05, 0.6, Rr.y));
      float az = atan(Rr.z, Rr.x) * 7.0 + vWP.x * 0.013 + vWP.z * 0.017, el = Rr.y / max(length(Rr.xz), 0.02), b0 = floor(az);
      float roofline = (0.15 + 1.1 * pow(sh21(vec2(b0, 3.0)), 2.0)) * (1.0 - 0.6 * smoothstep(20.0, 220.0, up)), bf = fract(az);
      float inB = smoothstep(roofline + 0.02, roofline - 0.02, el) * smoothstep(0.02, 0.05, bf);
      vec3 opp = mix(vec3(0.3, 0.29, 0.27), vec3(0.12, 0.14, 0.16), step(0.5, sh21(vec2(b0, 9.0)))) * (uSkyAmb * 0.8 + uSunG * 0.10);
      opp *= mix(1.0, 0.45, step(0.35, fract(el * 26.0)) * step(0.3, fract(bf * 9.0)) * (1.0 - far));
      skyR = mix(skyR, opp, inB);
      vec3 refl = skyR * (style < 0.25 ? 0.16 + 0.84 * fres : 0.07 + 0.93 * fres) + uSunG * pow(max(dot(Rr, uSunDir), 0.0), 900.0) * 30.0;
      // behind the glass: a real room. Follow the look into a box as wide as the window bay, as high as the floor
      vec3 D = -V; vec3 rd = vec3(dot(D, Tw), D.y, max(-dot(D, Nw), 0.02));
      vec2 rs = vec2(bay * 2.0, 3.4); vec2 rc = vec2(fract(hu / rs.x), f.y) * rs;
      float deep = 4.0 + 4.0 * pane, tx = (rd.x > 0.0 ? rs.x - rc.x : rc.x) / max(abs(rd.x), 1e-3), ty = (rd.y > 0.0 ? 3.0 - rc.y : rc.y) / max(abs(rd.y), 1e-3), tz = deep / rd.z;
      float th = max(min(tx, min(ty, tz)), 0.0); vec3 hp = vec3(rc, 0.0) + rd * th;
      float room = sh21(vec2(floor(hu / rs.x), id.y) + seed * 41.0);
      vec3 wall = mix(vec3(0.55, 0.52, 0.47), vec3(0.42, 0.47, 0.5), step(0.6, room)) * (0.7 + 0.5 * fract(room * 9.0)), rm = wall;
      float lampOn = 0.0;
      if (th == ty) { if (rd.y > 0.0) { rm = vec3(0.68); lampOn = step(0.35, fract(hp.x * 0.7)) * step(fract(hp.x * 0.7), 0.6) * step(0.3, fract(hp.z * 0.45)); } else rm = vec3(0.16, 0.14, 0.12) * (0.7 + 0.6 * room); }
      else {  // furniture and doors along the walls
        float w = th == tz ? hp.x : hp.z; float item = sh21(vec2(floor(w * 1.1), room * 91.0));
        rm *= hp.y < item * 1.9 * step(0.4, item) ? 0.25 + 0.4 * fract(item * 17.0) : 1.0;
      }
      float daylight = exp(-hp.z * 0.42);
      vec3 inside = rm * (uSkyAmb * 0.9 + uSunG * 0.05) * daylight * 0.8 + rm * wcol * lit * (0.25 + 1.1 * (1.0 - uDay)) + wcol * lit * lampOn * (0.5 + 2.0 * (1.0 - uDay));
      // blinds, drawn down to a different height in every window
      float bl = step(0.45, pane2) * step(1.0 - 0.75 * fract(pane2 * 7.0), f.y);
      vec3 blind = vec3(0.6, 0.58, 0.54) * (0.75 + 0.25 * step(0.3, fract(f.y * 34.0))) * (uSkyAmb * 0.55 + uSunG * 0.05 + wcol * lit * (0.15 + 0.5 * (1.0 - uDay)));
      inside = mix(inside, blind, bl);
      inside = mix(inside, vec3(0.06) * uSkyAmb + wcol * litA * 0.5 * (1.0 - uDay), far * 0.8);
      vec3 glass = inside * (style < 0.25 ? tintG * 9.0 + 0.1 : vec3(0.85)) * (1.0 - fres) + refl;
      // windows lie back in the wall: the lintel and the jamb throw a shadow on them
      float sn = max(dot(uSunDir, Nw), 0.0), sideS = dot(uSunDir, Tw);
      vec2 sh = vec2((hi.y - f.y) * 3.4, (sideS > 0.0 ? hi.x - f.x : f.x - lo.x) * bay);
      float recess = mix(1.0, smoothstep(0.0, 0.25, min(sh.x, style > 0.75 ? 9.0 : sh.y) / rec) * 0.35 + 0.65, aa);
      glass *= recess;
      vec2 mull = abs(q - vec2(0.5, 0.56)) * vec2(bay, 3.4), rim = min(q - lo, hi - q) * vec2(bay, 3.4);     // window crosses, and the frame all round
      vec2 px = fw * vec2(bay, 3.4); float edge = min(rim.x, rim.y), thick = style < 0.25 ? 0.03 : 0.055;
      float bar = max(style < 0.25 ? 0.0 : (1.0 - smoothstep(0.02, 0.02 + px.x, mull.x)) * step(0.3, style), 1.0 - smoothstep(thick, thick + max(px.x, px.y), edge)) * min(1.0, 2.0 * thick / max(px.x, px.y)) * aa * step(0.0, edge);
      // the wall: its scan, streaks under the sills, grime
      vec2 at = vec2(hu, up) + floor(seed * 97.0) * vec2(0.37, 0.71); vec3 scan = wallAt(at, mk);
      scan = mix(vec3(dot(scan, vec3(0.3, 0.59, 0.11))), scan, mk < 0.5 ? 0.9 : mk < 1.5 ? 0.7 : mk < 2.5 ? 0.6 : mk < 3.5 ? 0.3 : 0.8);
      wslope = wallSlope(at, mk) * (1.0 - winA) * side;
      float streak = svn(vec2(hu * 2.3, up * 0.09)) * svn(vec2(hu * 9.0, up * 0.3 + 4.0)), blot = sfbm(vec2(hu, up) * 0.12 + seed * 40.0);
      vec3 frame = scan * shade * (0.86 + 0.24 * blot) * (1.0 - 0.32 * streak);
      // a sill that sticks out, and its shadow; a course of stone at every floor of the plainer houses
      if (style > 0.25 && style < 0.75) {
        float sill = wallBox(f, vec2(lo.x - 0.03, lo.y - 0.028), vec2(hi.x + 0.03, lo.y), fw) * aa, under = wallBox(f, vec2(lo.x - 0.02, lo.y - 0.075), vec2(hi.x + 0.04, lo.y - 0.028), fw) * aa;
        vec3 stone = wallAt(at, 3.0) * 1.25; frame = mix(frame, stone, sill); frame *= 1.0 - 0.45 * under;
        if (fract(seed * 23.0) < 0.5) { float band = wallBox(f, vec2(-1.0, 0.0), vec2(2.0, 0.055), fw) * aa; frame = mix(frame, stone * 0.92, band); frame *= 1.0 - 0.35 * wallBox(f, vec2(-1.0, 0.965), vec2(2.0, 1.0), fw) * aa; }
      }
      frame *= 1.0 - 0.42 * jamb;
      vec3 sash = fract(seed * 31.0) < 0.4 && style > 0.25 ? vec3(0.62, 0.61, 0.58) : vec3(0.1, 0.105, 0.11);
      frame = mix(frame, sash, bar);
      winA *= 1.0 - bar;
      if (side < 0.5) { roof = wallAt(vWP.xz, 3.0) * (style > 1.5 ? vec3(1.35, 1.3, 1.22) : base * 1.3) * (0.7 + 0.5 * sfbm(vWP.xz * 0.4)); }
      diffuseColor.rgb = side > 0.5 ? frame * (1.0 - winA) : roof;
      diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 14.0, up);        // the street sees less sky
      vec3 tglow = glass * winA * side * (0.7 + 0.3 * smoothstep(0.0, 20.0, up));
      // shop fronts glow at street level at night
      tglow += vec3(1.0, 0.8, 0.55) * inside * side * step(up, 4.0) * winA * (2.6 * (1.0 - uDay));`}
      // red aircraft-warning lights on the crowns, blinking
      tglow += vec3(4.0, 0.3, 0.2) * vData.b * step(0.5, vON.y) * step(0.93, sh21(floor(vWP.xz * 0.35)))
        * (0.4 + 0.6 * (1.0 - uDay));`,
    ...(!low && { fragNormal: `if (abs(wslope.x) + abs(wslope.y) > 0.001) normal = normalize((viewMatrix * vec4(normalize(normalize(vNw) - normalize(vTw) * wslope.x - vec3(0.0, wslope.y, 0.0)), 0.0)).xyz);` }),
    fragEmissive: 'totalEmissiveRadiance += tglow;',
  });
  }
}

// ---- city plaza furniture -------------------------------------------------------------------------------------------
// Street lamps on the 38 m circle (their light pools are painted by the terrain shader at night), stone planters with
// shrubs and benches. setNight(k) switches the lamps on (k = 0 day .. 1 night).
export function createPlaza(H, low, spec) {
  const g = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0x3c424c });
  const stone = new THREE.MeshLambertMaterial({ color: new THREE.Color().fromArray(spec.colors.ground).multiplyScalar(0.8) });
  const wood = new THREE.MeshLambertMaterial({ color: 0x4e3a2a });
  const leaves = new THREE.MeshLambertMaterial({ color: 0x3f6b35 });
  const soil = new THREE.MeshLambertMaterial({ color: 0x2b2018 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0cc });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const lampN = 14;
  const pole = new THREE.CylinderGeometry(0.06, 0.09, 4.6, 8); pole.translate(0, 2.3, 0);
  const arm = new THREE.BoxGeometry(0.9, 0.06, 0.08); arm.translate(0.38, 4.5, 0);
  const head = new THREE.CylinderGeometry(0.28, 0.18, 0.16, 10); head.translate(0.78, 4.45, 0);
  const bulb = new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); bulb.translate(0.78, 4.4, 0);
  const poles = new THREE.InstancedMesh(pole, metal, lampN), arms = new THREE.InstancedMesh(arm, metal, lampN);
  const heads = new THREE.InstancedMesh(head, metal, lampN), bulbs = new THREE.InstancedMesh(bulb, bulbMat, lampN);
  bulbs.userData.noShadow = true;
  const halos = [];
  for (let i = 0; i < lampN; i++) {
    const a = i / lampN * Math.PI * 2, x = Math.cos(a) * 38, z = Math.sin(a) * 38, y = H(x, z);
    // arm points inwards, towards the plaza
    m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, -a + Math.PI), new THREE.Vector3(1, 1, 1));
    poles.setMatrixAt(i, m4); arms.setMatrixAt(i, m4); heads.setMatrixAt(i, m4); bulbs.setMatrixAt(i, m4);
    if (!low) {
      const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd9a0, blending: THREE.AdditiveBlending,
        depthWrite: false, transparent: true }));
      h.position.set(x - Math.cos(a) * 0.78, y + 4.35, z - Math.sin(a) * 0.78); h.scale.setScalar(2.2);
      g.add(h); halos.push(h);
    }
  }
  g.add(poles, arms, heads, bulbs);
  // planters with shrubs, and benches between them
  const pn = 10;
  const ring = new THREE.CylinderGeometry(1.5, 1.6, 0.6, 20, 1, true); ring.translate(0, 0.3, 0);
  const rim = new THREE.TorusGeometry(1.55, 0.09, 6, 24); rim.rotateX(Math.PI / 2); rim.translate(0, 0.6, 0);
  const dirt = new THREE.CircleGeometry(1.5, 20); dirt.rotateX(-Math.PI / 2); dirt.translate(0, 0.5, 0);
  const shrub = new THREE.IcosahedronGeometry(1, low ? 1 : 2);
  {
    const p = shrub.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.2 * Math.sin(x * 7 + y * 5) * Math.sin(z * 6 - y * 3);
      p.setXYZ(i, x * k, y * k * 0.8, z * k);
    }
    shrub.computeVertexNormals();
  }
  const rings = new THREE.InstancedMesh(ring, stone, pn), rims = new THREE.InstancedMesh(rim, stone, pn);
  const dirts = new THREE.InstancedMesh(dirt, soil, pn), shrubs = new THREE.InstancedMesh(shrub, leaves, pn * 3);
  const seat = new THREE.BoxGeometry(1.8, 0.08, 0.5); seat.translate(0, 0.45, 0);
  const back = new THREE.BoxGeometry(1.8, 0.45, 0.06); back.translate(0, 0.75, -0.24);
  const legs = new THREE.BoxGeometry(1.6, 0.42, 0.4); legs.translate(0, 0.21, 0);
  const seats = new THREE.InstancedMesh(seat, wood, pn), backs = new THREE.InstancedMesh(back, wood, pn), legM = new THREE.InstancedMesh(legs, metal, pn);
  const R = rng(spec.seed + 4242), col = new THREE.Color();
  for (let i = 0; i < pn; i++) {
    const a = (i + 0.5) / pn * Math.PI * 2, x = Math.cos(a) * 26, z = Math.sin(a) * 26, y = H(x, z);
    m4.makeTranslation(x, y, z);
    rings.setMatrixAt(i, m4); rims.setMatrixAt(i, m4); dirts.setMatrixAt(i, m4);
    for (let k = 0; k < 3; k++) {
      const s = 0.55 + R() * 0.45, ox = (R() - 0.5) * 1.2, oz = (R() - 0.5) * 1.2;
      shrubs.setMatrixAt(i * 3 + k, m4.compose(new THREE.Vector3(x + ox, y + 0.55 + s * 0.6, z + oz), q.setFromAxisAngle(up, R() * 6), new THREE.Vector3(s, s, s)));
      shrubs.setColorAt(i * 3 + k, col.setRGB(0.8 + 0.4 * R(), 0.85 + 0.3 * R(), 0.8 + 0.3 * R()));
    }
    const b = a + Math.PI / pn, bx = Math.cos(b) * 27, bz = Math.sin(b) * 27;
    m4.compose(new THREE.Vector3(bx, H(bx, bz), bz), q.setFromAxisAngle(up, -b - Math.PI / 2), new THREE.Vector3(1, 1, 1));
    seats.setMatrixAt(i, m4); backs.setMatrixAt(i, m4); legM.setMatrixAt(i, m4);
  }
  g.add(rings, rims, dirts, seats, backs, legM);
  if (low) g.add(shrubs); else shrub.dispose();             // (normal quality: real shrubs, see buildCity)
  g.userData.setNight = (k) => {
    bulbMat.color.setRGB(0.7 + 5.3 * k, 0.65 + 4.0 * k, 0.5 + 2.4 * k);
    for (const h of halos) { h.material.opacity = k; h.visible = k > 0.02; }
  };
  return g;
}

// ---- gas giant platform ---------------------------------------------------------------------------------------------
export const PLATFORM_R = 20;
export const GATE = { a: -Math.PI / 2, half: 0.12 };   // gap in the railing (radians), towards -z

// Deck plating: a canvas texture of riveted steel plates (each plate a slightly different tone, with wear, scuffs and a
// diamond anti-slip pattern) used as colour map and, via its luminance, as a bump map.
function deckTexture(low) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), R = rng(9);
  const P = 4, ps = S / P;
  for (let i = 0; i < P; i++) {
    for (let j = 0; j < P; j++) {
      const t = 140 + Math.floor(R() * 26);
      x.fillStyle = `rgb(${t},${t + 4},${t + 10})`; x.fillRect(i * ps, j * ps, ps, ps);
      // diamond tread
      x.fillStyle = 'rgba(255,255,255,0.10)';
      for (let u = 6; u < ps; u += 14) {
        for (let v = 6; v < ps; v += 14) {
          const o = (Math.floor(v / 14) % 2) * 7;
          x.save(); x.translate(i * ps + u + o, j * ps + v); x.rotate(((Math.floor(u / 14) + Math.floor(v / 14)) % 2 ? 1 : -1) * 0.785);
          x.fillRect(-4, -1, 8, 2); x.restore();
        }
      }
      // rivets along the plate edges
      for (let k = 8; k < ps; k += 21) {
        for (const [rx, ry] of [[k, 6], [k, ps - 6], [6, k], [ps - 6, k]]) {
          x.fillStyle = 'rgba(40,44,50,0.8)'; x.beginPath(); x.arc(i * ps + rx + 0.6, j * ps + ry + 0.6, 2.6, 0, 7); x.fill();
          x.fillStyle = 'rgba(225,230,236,0.9)'; x.beginPath(); x.arc(i * ps + rx - 0.4, j * ps + ry - 0.4, 1.7, 0, 7); x.fill();
        }
      }
    }
  }
  // seams: dark gap with a bright chamfer
  for (let k = 0; k <= P; k++) {
    x.fillStyle = 'rgba(30,33,38,0.95)'; x.fillRect(k * ps - 1.5, 0, 3, S); x.fillRect(0, k * ps - 1.5, S, 3);
    x.fillStyle = 'rgba(230,235,240,0.35)'; x.fillRect(k * ps + 1.5, 0, 1, S); x.fillRect(0, k * ps + 1.5, S, 1);
  }
  // wear: scuffs, grime and a few oily stains
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${R() * 0.05})`; x.fillRect(R() * S, R() * S, 1 + R() * 6, 1 + R() * 2); }
  for (let i = 0; i < 7; i++) {
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(20,18,15,0.22)'); g.addColorStop(1, 'rgba(20,18,15,0)');
    x.save(); x.translate(R() * S, R() * S); x.scale(10 + R() * 30, 6 + R() * 20); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = low ? 1 : 8;
  return t;
}

function hazardTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 16;
  const x = c.getContext('2d');
  x.fillStyle = '#e8b828'; x.fillRect(0, 0, 256, 16);
  x.fillStyle = '#1a1a1a';
  for (let i = -16; i < 256; i += 32) { x.beginPath(); x.moveTo(i, 16); x.lineTo(i + 16, 0); x.lineTo(i + 32, 0); x.lineTo(i + 16, 16); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(24, 1);
  return t;
}

export function createPlatform(low) {
  const g = new THREE.Group();
  const dtex = deckTexture(low);
  dtex.repeat.set(PLATFORM_R / 4, PLATFORM_R / 4);
  const deck = low ? new THREE.MeshLambertMaterial({ color: 0xffffff, map: dtex })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, map: dtex, bumpMap: dtex, bumpScale: 1.5, roughness: 0.62, metalness: 0.35 });
  const side = new THREE.MeshPhongMaterial({ color: 0x8a9099, specular: 0x333333, shininess: 30, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x3b4048 });
  const yellow = new THREE.MeshLambertMaterial({ color: 0xe8b828 });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_R, PLATFORM_R * 0.92, 0.6, 24), [side, deck, side]);
  floor.position.y = -0.3;
  const under = new THREE.Mesh(new THREE.ConeGeometry(PLATFORM_R * 0.9, 9, 16), dark); under.position.y = -5.1; under.rotation.x = Math.PI;
  const pad = new THREE.Mesh(new THREE.RingGeometry(4.5, 5.2, 32), yellow); pad.rotation.x = -Math.PI / 2;
  // hazard-striped band around the rim
  const hz = new THREE.Mesh(new THREE.RingGeometry(PLATFORM_R - 1.1, PLATFORM_R - 0.5, 96, 1),
    new (low ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial)({ map: hazardTexture(), polygonOffset: true, polygonOffsetFactor: -2 }));
  {   // map the stripe texture around the ring (u = angle)
    const p = hz.geometry.attributes.position, uv = hz.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, Math.atan2(p.getY(i), p.getX(i)) / (2 * Math.PI) + 0.5, Math.hypot(p.getX(i), p.getY(i)) > PLATFORM_R - 0.8 ? 1 : 0);
  }
  hz.rotation.x = -Math.PI / 2; hz.position.y = 0.005;
  g.add(floor, under, pad, hz);
  g.userData.pad = pad;
  // railing posts + top rail segments, leaving a gap (the "cargo gate")
  const n = 48, postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.1, 5);
  const posts = new THREE.InstancedMesh(postGeo, yellow, n);
  const rails = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 5), yellow, n * 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let ni = 0, nr = 0;
  const inGate = (a) => Math.abs(Math.atan2(Math.sin(a - GATE.a), Math.cos(a - GATE.a))) < GATE.half;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, a2 = (i + 1) / n * Math.PI * 2, r = PLATFORM_R - 0.25;
    if (inGate(a) && inGate(a2)) continue;
    if (!inGate(a)) posts.setMatrixAt(ni++, m4.makeTranslation(Math.cos(a) * r, 0.55, Math.sin(a) * r));
    if (inGate(a) || inGate(a2)) continue;
    const p1 = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), p2 = new THREE.Vector3(Math.cos(a2) * r, 0, Math.sin(a2) * r);
    const mid = p1.clone().add(p2).multiplyScalar(0.5), d = p2.clone().sub(p1);
    q.setFromUnitVectors(up, d.clone().normalize());
    for (const h of [1.1, 0.55]) {
      rails.setMatrixAt(nr++, m4.compose(new THREE.Vector3(mid.x, h, mid.z), q, new THREE.Vector3(1, d.length(), 1)));
    }
  }
  posts.count = ni; rails.count = nr;
  g.add(posts, rails);
  // a sign at the gate
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = '#e8b828'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#111'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center';
  x.fillText('MIND THE GAP', 128, 38); x.font = 'bold 17px sans-serif'; x.fillText('next stop: the core (~70 000 km)', 128, 72);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.82), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  const ga = GATE.a + GATE.half + 0.06;
  sign.position.set(Math.cos(ga) * (PLATFORM_R - 0.6), 1.9, Math.sin(ga) * (PLATFORM_R - 0.6));
  sign.lookAt(0, 1.9, 0);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 5), dark);
  pole.position.set(sign.position.x, 0.8, sign.position.z);
  g.add(sign, pole);
  // the lifting balloon (hot hydrogen: in a hydrogen atmosphere only hot H2 is lighter than its surroundings)
  const balloon = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 14), new THREE.MeshPhongMaterial({ color: 0xe06040, shininess: 50, specular: 0x333333 }));
  balloon.scale.y = 1.25; balloon.position.y = 62;
  g.add(balloon);
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * (PLATFORM_R - 1), 0, Math.sin(a) * (PLATFORM_R - 1)), new THREE.Vector3(Math.cos(a) * 9, 48, Math.sin(a) * 9));
  }
  const cables = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x222222 }));
  g.add(cables);
  // blinking beacons
  const bmat = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  const beacons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 8, 6), bmat, 6);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3;
    beacons.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * (PLATFORM_R - 0.25), 1.2, Math.sin(a) * (PLATFORM_R - 0.25)));
  }
  g.add(beacons);
  g.userData.beacon = bmat;
  return g;
}

// Cloud sea below the platform. The sea is a curved disc whose shader fakes a volumetric deck: banded, sheared flow,
// cauliflower cloud tops whose brightness depends on how high they bulge (tops catch the sun, valleys are shadowed and
// bluish from skylight), and a bright rim where the sun shines through thin edges. Convective towers are clusters of
// noise-displaced spheres with the same lighting rules; a thin transparent cirrus layer floats far above.
const CLOUD_LIGHT = /* glsl */`
  // h: 0 (deep in a valley) .. 1 (sunlit top). Returns the cloud colour for that height.
  vec3 cloudShade(vec3 base, float h, vec3 n, vec3 V) {
    float ndl = max(dot(n, uSunDir), 0.0);
    vec3 shadow = base * vec3(0.55, 0.62, 0.8) * 0.55;            // valleys: lit only by the blue-ish skylight
    vec3 lit = mix(shadow, base * 1.15, smoothstep(0.1, 0.9, h));
    float sil = pow(max(dot(-V, uSunDir), 0.0), 6.0) * (1.0 - ndl) * 0.8;  // forward scattering through thin edges
    return lit * (0.35 + 0.65 * ndl) * uSunG / 3.0 + base * uSkyAmb * 0.9 + uSunG * sil * 0.15;
  }`;

export function createClouds(spec, low, atmoU) {
  const g = new THREE.Group();
  const c1 = new THREE.Color().fromArray(spec.colors.ground || [0.85, 0.75, 0.6]);
  const c2 = new THREE.Color().fromArray(spec.colors.ground2 || [0.6, 0.45, 0.35]);
  const R = Math.max(1e6, spec.radiusKm * 1000);
  const shared = { uSunDir: atmoU.uSunDir, uSunG: atmoU.uSunG, uSkyAmb: atmoU.uSkyAmb };
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const u = { uC1: { value: c1 }, uC2: { value: c2 }, uTime: { value: 0 }, ...shared };
  mat.userData.u = u;
  patchMaterial(mat, 'clouds' + (low ? '-low' : ''), {
    uniforms: u,
    vertexPars: 'varying vec3 vWP;',
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `${GLSL_NOISE} uniform vec3 uC1; uniform vec3 uC2; uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunG; uniform vec3 uSkyAmb;
      varying vec3 vWP; ${CLOUD_LIGHT}`,
    fragColor: `
      vec2 p = vWP.xz;
      float dist = length(vWP - cameraPosition);
      float fw = length(fwidth(p));
      float warp = ${low ? 'svn' : 'sfbm'}(p * 0.0005 + vec2(uTime * 0.003, 0.0));
      float lat = p.y * 0.0042 + warp * 5.0;
      float band = 0.5 + 0.5 * sin(lat) * (0.7 + 0.3 * sin(lat * 2.7 + 1.0));
      vec2 flow = vec2(uTime * (2.0 + 2.0 * sin(lat)), 0.0);   // neighbouring bands drift at different speeds
      float big = sfbm(p * 0.0045 + flow * 0.004 + warp);
      float mid = mix(0.5, ${low ? 'svn' : 'sfbm'}(p * 0.025 + flow * 0.02 + big * 2.0), 1.0 - smoothstep(4.0, 30.0, fw));
      ${low ? 'float fine = 0.5;' : 'float fine = mix(0.5, svn(p * 0.12 + flow * 0.1 + mid * 3.0), 1.0 - smoothstep(1.0, 8.0, fw));'}
      float h = clamp(big * 0.5 + mid * 0.4 + fine * 0.2 - 0.1, 0.0, 1.0);
      vec3 base = mix(uC2, uC1, smoothstep(0.25, 0.75, band));
      base = mix(base, uC2 * 0.8, smoothstep(0.6, 0.85, big) * 0.5);
      // bump from the same height field
      vec3 vpos = -vViewPosition;
      vec3 nV = sbump(vpos, normalize(vNormal), h * 25.0);
      vec3 nW = normalize((vec4(nV, 0.0) * viewMatrix).xyz);
      vec3 V = normalize(cameraPosition - vWP);
      cloudCol = cloudShade(base, h, nW, V);
      diffuseColor.rgb = vec3(0.0);`,
    fragEmissive: 'totalEmissiveRadiance += cloudCol;',
  });
  // the shader computes its own lighting into "emissive"; declare the variable it writes
  mat.onBeforeCompile = ((orig) => (sh, r) => {
    orig(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'vec3 cloudCol = vec3(0.0);\nvoid main() {');
  })(mat.onBeforeCompile);
  // big polar disc with curvature (Jupiter's horizon from 150 m above the cloud tops is ~145 km away)
  const N = low ? 40 : 64, M = low ? 64 : 96, Rmax = 1.6e5;
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * M * 3), idx = [];
  const a = Math.log(Rmax / 20 + 1);
  for (let i = 0; i < N; i++) {
    const r = 20 * (Math.exp(a * i / (N - 1)) - 1);
    for (let j = 0; j < M; j++) {
      const t = j / M * Math.PI * 2, k = i * M + j;
      pos[3 * k] = r * Math.cos(t); pos[3 * k + 1] = -r * r / (2 * R); pos[3 * k + 2] = r * Math.sin(t);
      if (i < N - 1) { const b = i * M + (j + 1) % M; idx.push(k, b, k + M, b, b + M, k + M); }
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const sea = new THREE.Mesh(geo, mat);
  sea.position.y = -70; sea.frustumCulled = false;
  g.add(sea);

  // cumulus heads and thunderheads: clusters of lumpy spheres
  const puffMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const pu = { uTime: u.uTime, ...shared };
  patchMaterial(puffMat, 'puffs' + (low ? '-low' : ''), {
    uniforms: pu,
    vertexPars: `${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')} uniform float uTime; varying vec3 vWP; varying float vH;`,
    vertexBegin: `
      // cauliflower bumps: push vertices out along the normal by a little 2D noise on two planes
      vec3 q = position * 2.2;
      float bump = svn(q.xy + q.z * 0.7) * 0.6 + svn(q.zy * 2.1 + q.x) * 0.4;
      transformed += normal * (bump - 0.45) * 0.45;
      vH = clamp(position.y * 0.5 + 0.5 + (bump - 0.5) * 0.4, 0.0, 1.0);`,
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `uniform vec3 uSunDir; uniform vec3 uSunG; uniform vec3 uSkyAmb; varying vec3 vWP; varying float vH; ${CLOUD_LIGHT}`,
    fragColor: `
      vec3 nW = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz);
      vec3 V = normalize(cameraPosition - vWP);
      cloudCol = cloudShade(diffuseColor.rgb, vH, nW, V);
      diffuseColor.rgb = vec3(0.0);`,
    fragEmissive: 'totalEmissiveRadiance += cloudCol;',
  });
  puffMat.onBeforeCompile = ((orig) => (sh, r) => {
    orig(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'vec3 cloudCol = vec3(0.0);\nvoid main() {');
  })(puffMat.onBeforeCompile);
  const sphere = new THREE.IcosahedronGeometry(1, low ? 1 : 3);
  const n = low ? 50 : 140, per = low ? 3 : 6, Rr = rng(spec.seed + 5);
  const nt = low ? 12 : 30, tparts = low ? 7 : 16;
  const puffs = new THREE.InstancedMesh(sphere, puffMat, n * per + nt * tparts);
  const m4 = new THREE.Matrix4(), col = new THREE.Color(), qq = new THREE.Quaternion(), white = new THREE.Color(1, 1, 1);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const ang = Rr() * Math.PI * 2, d = 90 + Math.pow(Rr(), 1.6) * 9000, s = 12 + Rr() * 60;
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d, y0 = -70 - d * d / (2 * R);
    const tint = col.copy(Rr() < 0.5 ? c1 : c2).lerp(white, 0.15 + 0.3 * Rr()).clone();
    for (let j = 0; j < per; j++) {
      const ss = s * (j === 0 ? 1 : 0.45 + 0.4 * Rr());
      m4.compose(new THREE.Vector3(x + (Rr() - 0.5) * s * 1.6, y0 + ss * 0.15 + (j ? Rr() * s * 0.3 : 0), z + (Rr() - 0.5) * s * 1.6),
        qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Rr() * 6), new THREE.Vector3(ss * 1.2, ss * 0.6, ss));
      puffs.setMatrixAt(k, m4); puffs.setColorAt(k, tint); k++;
    }
  }
  // thunderheads: a widening column of heads with a flat anvil spreading downwind at the top
  for (let i = 0; i < nt; i++) {
    const ang = Rr() * Math.PI * 2, d = 1500 + Rr() * 14000, Hh = 150 + Rr() * 600, W = Hh * (0.3 + 0.2 * Rr());
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d, y0 = -70 - d * d / (2 * R);
    for (let j = 0; j < tparts; j++) {
      const f = j / (tparts - 1), anvil = f > 0.82;
      const w = anvil ? W * (1.2 + Rr() * 0.8) : W * (0.55 + 0.35 * Rr()) * (1 - 0.3 * f);
      const off = anvil ? W * 1.2 * (Rr() - 0.2) : (Rr() - 0.5) * W * 0.7;
      m4.compose(new THREE.Vector3(x + off, y0 + Hh * (anvil ? 0.9 + 0.08 * Rr() : f * 0.85), z + (Rr() - 0.5) * W * 0.7),
        qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Rr() * 6), new THREE.Vector3(w, anvil ? Hh * 0.07 : w * 0.8, w));
      puffs.setMatrixAt(k, m4);
      puffs.setColorAt(k, col.copy(c1).lerp(white, 0.3 + 0.5 * f)); k++;
    }
  }
  puffs.count = k;
  puffs.computeBoundingSphere();
  g.add(puffs);

  // high, thin cirrus: a transparent layer of wind-stretched streaks far above the platform
  const cir = new THREE.Mesh(new THREE.PlaneGeometry(4e4, 4e4, 1, 1), new THREE.ShaderMaterial({
    uniforms: { uTime: u.uTime, uSunG: atmoU.uSunG, uSkyAmb: atmoU.uSkyAmb, uCol: { value: c1.clone().lerp(white, 0.6) } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vP; varying vec3 vWP;
      void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      ${GLSL_NOISE.replace(/vec3 sbump[\s\S]*$/, '')}
      uniform float uTime; uniform vec3 uSunG, uSkyAmb, uCol; varying vec2 vP; varying vec3 vWP;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vP * vec2(0.0006, 0.004) + vec2(uTime * 0.002, 0.0);
        float c = smoothstep(0.55, 0.85, sfbm(p + sfbm(p * 3.0) * 0.6));
        float edge = 1.0 - smoothstep(0.6e4, 2e4, length(vP));
        vec3 colr = uCol * (uSunG / 3.0 * 0.8 + uSkyAmb);
        gl_FragColor = vec4(colr, c * edge * 0.3);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  cir.rotation.x = -Math.PI / 2; cir.position.y = 900; cir.renderOrder = 3; cir.layers.set(AFTER);
  if (!low) g.add(cir); else { cir.geometry.dispose(); cir.material.dispose(); }
  return { group: g, mat, sea, update(t) { u.uTime.value = t; } };
}
