// What covers the ground around the walker (normal quality only): dense grass on living worlds, loose stones on barren
// ones. Tens of thousands of pieces, none of them known to the processor: each has a fixed place in a square that
// repeats, the vertex shader shifts it to the copy nearest to the camera and reads the ground's height there from a
// small height map that travels with the walker. So walking costs next to nothing.
import * as THREE from 'three';
import { rng, GLSL_NOISE, patchMaterial } from './noise.js';
import { nearOnly } from './sun-shadow.js';
import { GRASS_GLSL, ALBEDO } from './terrain.js';
import { CLOUD_GLSL } from './clouds.js';
import { HIGH, LEAN } from '../common/gfx.js';
import { boulderGeometry, ROCK_FRAG } from './props.js';

const NT = 128, TEX_M = 0.75, WIDE_M = 3, SHORT = 0.5;       // texels per side, metres per texel: 96 m square; 384 m for the meadow further out

// The height map: a texel (i, j) always stands for the world position nearest to the walker that is i, j modulo the
// size, so moving on by one texel means filling in one row or column.
// ok(x, z): height, or null where nothing may stand; shade(x, z): share of the sun not blocked by the terrain
// ok2: the same for a second kind of cover, where two kinds of ground meet. mown(x, z): whether what grows there is kept short
// wide(): the coarse one round it, made when somebody asks for it; it goes along with this one
export function createNearMap(H, ok, shade = () => 1, ok2 = () => null, mown = () => false, TEXEL = TEX_M) {
  let wide = null;
  const data = new Float32Array(NT * NT * 4);
  const tex = new THREE.DataTexture(data, NT, NT, THREE.RGBAFormat, THREE.FloatType);
  let ci = null, cj = null, old = NT;       // old: rows up to there have been gone over again (see refresh)
  const mod = (a) => ((a % NT) + NT) % NT;
  function fill(i, j) {
    const x = (i + 0.5) * TEXEL, z = (j + 0.5) * TEXEL, k = 4 * (mod(j) * NT + mod(i)), full = mown(x, z) ? SHORT : 1;
    data[k] = H(x, z); data[k + 1] = ok(x, z) === null ? 0 : full; data[k + 2] = shade(x, z); data[k + 3] = ok2(x, z) === null ? 0 : full;
  }
  function update(x, z) {
    wide?.update(x, z);
    const ni = Math.round(x / TEXEL) - NT / 2, nj = Math.round(z / TEXEL) - NT / 2;
    if (old < NT && ci !== null) { const to = Math.min(NT, old + 6); for (; old < to; old++) for (let i = ci; i < ci + NT; i++) fill(i, cj + old); tex.needsUpdate = true; }
    if (ni === ci && nj === cj) return;
    const all = ci === null || Math.abs(ni - ci) > 24 || Math.abs(nj - cj) > 24;
    for (let j = nj; j < nj + NT; j++) {
      const row = all || j < cj || j >= cj + NT;
      if (row) for (let i = ni; i < ni + NT; i++) fill(i, j);
      else if (ni > ci) for (let i = ci + NT; i < ni + NT; i++) fill(i, j);
      else for (let i = ni; i < ci; i++) fill(i, j);
    }
    ci = ni; cj = nj; tex.needsUpdate = true;
  }
  // over into another frame (carry in travel.js); far: x and z start again
  function carry(m, far) {
    wide?.carry(m, far);
    if (far || ci === null) { ci = cj = null; return; }
    for (let j = cj; j < cj + NT; j++) for (let i = ci; i < ci + NT; i++) { const k = 4 * (mod(j) * NT + mod(i)); data[k] = m[1][0] * (i + 0.5) * TEXEL + m[1][1] * data[k] + m[1][2] * (j + 0.5) * TEXEL + m[1][3]; }
    tex.needsUpdate = true;
  }
  return { tex, update, carry, refresh() { old = 0; wide?.refresh(); }, dispose() { tex.dispose(); wide?.dispose(); },
    wide: () => (wide ??= createNearMap(H, ok, shade, ok2, mown, WIDE_M)) };
}

const nearGlsl = (texel) => /* glsl */`
uniform highp sampler2D tNear; uniform vec3 uEye; uniform vec2 uFoot;    // uFoot: whole metres near the eye, which all points are drawn relative to
vec4 nearAt(vec2 p) {
  vec2 q = p / ${texel.toFixed(3)} - 0.5, b = floor(q), f = q - b; ivec2 i = ivec2(b);
  #define NTAP(a, c) texelFetch(tNear, ((i + ivec2(a, c)) % ${NT} + ${NT}) % ${NT}, 0)
  return mix(mix(NTAP(0, 0), NTAP(1, 0), f.x), mix(NTAP(0, 1), NTAP(1, 1), f.x), f.y);
}`;

function scatter(geo, n, side, seed) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index;
  for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
  const R = rng(seed), spot = new Float32Array(n * 2), dice = new Float32Array(n * 4);
  for (let i = 0; i < n * 2; i++) spot[i] = R() * side;
  for (let i = 0; i < n * 4; i++) dice[i] = R();
  g.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 2));
  g.setAttribute('dice', new THREE.InstancedBufferAttribute(dice, 4));
  g.instanceCount = n;
  return g;
}

// ---- grass ---------------------------------------------------------------------------------------------------------
// A tuft of bent, tapering blades. position = (offset across, height 0..1, offset along), blade = (side -1..1, turn, height, its own random number)
function tuft(blades, segs) {
  const pos = [], bl = [], idx = [], R = rng(23);
  for (let b = 0; b < blades; b++) {
    const turn = R() * 6.283, r = Math.sqrt(R()) * 0.17, a = R() * 6.283, h = 0.55 + 0.45 * R(), own = R(), base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      for (const side of s === segs ? [0] : [-1, 1]) { pos.push(Math.cos(a) * r, s / segs, Math.sin(a) * r); bl.push(side, turn, h, own); }
      if (s < segs - 1) { const i = base + 2 * s; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } else if (s < segs) { const i = base + 2 * s; idx.push(i, i + 1, i + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('blade', new THREE.Float32BufferAttribute(bl, 4));
  g.setIndex(idx);
  return g;
}

// second: it grows where ok2 allows
export function createGrass({ spec, near, ground, windK, cloudU, second = false }) {
  const u = {
    tNear: { value: near.tex }, uEye: { value: new THREE.Vector3() }, uFoot: { value: new THREE.Vector2() }, uTime: { value: 0 }, uWindK: { value: windK },
    uC1: ground.uC1, uC2: ground.uC2, tMap: ground.tMap, uMapHalf: ground.uMapHalf, uMapO: ground.uMapO, uTuft: ground.uTuft, uSunCol: ground.uSunCol, uSunDirW: ground.uSunDirW, ...cloudU,
  };
  const sea = spec.kind === 'ocean', map = !!ground.tMap.value;
  const group = new THREE.Group(), meshes = [];
  // three belts: thick and fine at one's feet, thinner and coarser further out, and last single broad tufts, so that a slope
  // 50 to 170 m away still has a nap and an uneven edge against the sky instead of looking like clay
  for (const [n, side, blades, segs, wide, seed] of [[42000, 30, 13, 4, 2.6, 3], [42000, 92, 7, 2, 7, 7], [HIGH ? 140000 : 70000, 320, 5, 1, HIGH ? 22 : 30, 13]].slice(0, LEAN ? 2 : 3)) {
    const far = side > 100;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    patchMaterial(mat, `grass-${side}${sea ? '-sea' : ''}${map ? '-map' : ''}${second ? '-2' : ''}`, {
      uniforms: far ? { ...u, tNear: { value: near.wide().tex } } : u,
      vertexPars: `${GLSL_NOISE.replace(/\/\/ Bump the[\s\S]*$/, '')}${GRASS_GLSL}${nearGlsl(far ? WIDE_M : TEX_M)}
        attribute vec4 blade; attribute vec2 spot; attribute vec4 dice; uniform float uTime, uWindK, uMapHalf; uniform vec2 uMapO, uTuft; uniform vec3 uC1, uC2; uniform sampler2D tMap;
        varying vec3 vTone; varying vec3 vGN; varying vec3 vWPg; varying vec2 vTS, vBl;`,
      vertexNormal: `
        vec2 gxz = spot + floor((uEye.xz - spot) / ${side.toFixed(1)} + 0.5) * ${side.toFixed(1)};
        float gd = distance(gxz, uEye.xz) / ${(side / 2).toFixed(1)};
        vec4 gnd = nearAt(gxz);
        float n0 = svn(gxz * 0.0021), n1 = sfbm(gxz * 0.012), patchy = svn(gxz * 0.13) * 0.6 + svn(gxz * 0.47) * 0.4;
        // each tuft has its own distance at which it disappears, so the meadow thins out instead of ending
        // grow: 1 a meadow, about a half a mown lawn (short, dense and even), 0 nothing
        float grow = gnd.${second ? 'w' : 'y'}, lawn = 1.0 - smoothstep(0.55, 0.9, grow);
        float size = smoothstep(1.0, 0.86, gd / (0.45 + 0.55 * dice.x)) * step(mix(0.99, 0.42, lawn), grow) * max(smoothstep(0.24, 0.5, patchy + 0.12 * dice.y), lawn);
        size *= max(step(fract(dice.x * 13.7 + dice.w * 5.1), uTuft.x), lawn);       // (thinner in some climate zones)
        ${far ? 'size *= smoothstep(26.0, 48.0, distance(gxz, uEye.xz)) * 1.7;' : side > 50 ? 'size *= smoothstep(6.0, 13.0, distance(gxz, uEye.xz));' : ''}                                    // (coarse blades: not at one's feet)
        size *= mix(1.0, 0.62, (1.0 - lawn) * smoothstep(0.76, 0.84, svn(gxz * 0.09) * 0.7 + svn(gxz * 0.4) * 0.3));      // worn spots of the ground texture
        float gh = size * (0.13 + 0.2 * dice.y * dice.y + 0.22 * smoothstep(0.45, 0.85, patchy)) * blade.z * uTuft.y;
        gh = mix(gh, size * (0.035 + 0.03 * dice.y + 0.02 * patchy) * blade.z, lawn);${far ? ' gh *= 1.0 - lawn;' : ''}
        float gt = position.y, turn = blade.y + dice.z * 6.283;
        vec2 gdir = vec2(cos(turn), sin(turn));
        // bend: each blade its own way, all of them with the gusts that run over the meadow
        float gust = svn(gxz * 0.07 - vec2(uTime * 0.9, uTime * 0.5)), ripple = sin(uTime * 3.1 + gxz.x * 1.7 + gxz.y * 1.3 + dice.w * 6.0);
        vec2 lean = gdir * (0.12 + 0.5 * blade.w * blade.w) + vec2(0.85, 0.5) * uWindK * (gust * 0.9 + 0.12 * ripple);
        vec2 off = lean * gt * gt * gh;
        float gw = (0.0017 + 0.0019 * dice.w) * ${wide.toFixed(1)} * (1.0 - 0.75 * gt) * size * (1.0 + ${far ? '1.0' : '1.4'} * gd);
        vec2 at = gxz - uFoot + position.xz * size * ${(far ? 4.5 : side > 50 ? 1.9 : 1.3).toFixed(1)} + off + vec2(-gdir.y, gdir.x) * blade.x * gw;
        vec3 gP = vec3(at.x, nearAt(gxz + position.xz * size).x - ${far ? '0.05' : '0.015'} + gt * gh * (1.0 - 0.28 * dot(lean, lean) * gt), at.y);
        objectNormal = normalize(vec3(gdir.x * 0.5 + blade.x * -gdir.y * 0.35, 1.0, gdir.y * 0.5 + blade.x * gdir.x * 0.35));
        vGN = objectNormal; vWPg = vec3(gP.x + uFoot.x, gP.y, gP.z + uFoot.y); vTS = vec2(gt, gnd.z); vBl = blade.xw;
        vec3 tone = ${sea ? `uC2 * (0.75 + 0.5 * n1)${far ? ' * 1.6' : ''}` : 'grassTone(uC1, uC2, n0, n1)'} * ${(ALBEDO[spec.kind] ?? 0.45).toFixed(2)};
        float straw = step(mix(0.86, 0.96, lawn), fract(dice.w * 7.0 + blade.w)); tone = mix(tone, vec3(0.74, 1.15, 0.48) * dot(tone, vec3(0.3, 0.59, 0.11)) * 1.15, 0.7 * lawn);
        tone = mix(tone, dot(tone, vec3(0.4, 0.5, 0.1)) * vec3(1.75, 1.45, 0.75), straw * 0.8) * (0.8 + 0.5 * fract(blade.w * 5.0 + dice.w));
        ${map ? 'tone *= 3.0 * texture2D(tMap, vec2(gxz.x - uMapO.x, uMapO.y - gxz.y) / uMapHalf * 0.5 + 0.5).rgb;' : ''}
        vTone = tone * mix(${far ? '0.8' : 'mix(0.3, 0.6, lawn)'}, ${far ? '1.2' : '1.25'}, gt);                       // little light gets down to the roots`,
      vertexBegin: 'transformed = gP;',
      fragPars: `${GLSL_NOISE.replace(/\/\/ Bump the[\s\S]*$/, '')}${CLOUD_GLSL} varying vec3 vTone; varying vec3 vGN; varying vec3 vWPg; varying vec2 vTS, vBl; uniform vec3 uSunCol, uSunDirW;`,
      fragColor: `vec3 tone = max(vTone, 0.0);
        // close by: the fold along the middle, fibres, blotches, and a dry tip on some
        float bx = clamp(vBl.x, -1.0, 1.0), fineK = 1.0 - smoothstep(0.12, 0.5, fwidth(vBl.x));
        if (fineK > 0.0) {
          float fib = 0.5 + 0.5 * sin(bx * 21.0 + vBl.y * 40.0), blot = svn(vec2(bx * 1.5 + vBl.y * 90.0, vTS.x * 9.0));
          tone *= mix(1.0, (0.86 + 0.2 * fib) * (0.82 + 0.36 * blot) * (1.0 - 0.3 * exp(-bx * bx * 60.0)) * (bx > 0.0 ? 1.08 : 0.92), fineK);
          tone = mix(tone, dot(tone, vec3(0.4, 0.5, 0.1)) * vec3(1.7, 1.35, 0.7), fineK * step(0.55, fract(vBl.y * 13.0)) * smoothstep(0.72, 0.95, vTS.x + 0.2 * (blot - 0.5)));
        }
        diffuseColor.rgb = tone; float sunVis = clamp(vTS.y, 0.0, 1.0) * cloudSun(vWPg);`,        // (blades thinner than a pixel can get values from beyond their edges)
      fragNormal: 'normal = normalize(mat3(viewMatrix) * vGN);',
      // blades let light through: bright when one looks towards the sun
      fragEmissive: `vec3 toEye = normalize(cameraPosition - vWPg);
        totalEmissiveRadiance += tone * vec3(1.05, 1.0, 0.45) * uSunCol * sunVis * clamp(vTS.x, 0.0, 1.0) * 0.32 * pow(max(dot(-toEye, uSunDirW), 0.0), 3.0);`,
      sunVis: 'sunVis',
    });
    const mesh = new THREE.Mesh(scatter(tuft(blades, segs), n, side, spec.seed * 5 + seed), mat);
    mesh.frustumCulled = false; mesh.userData.full = n; mesh.userData.far = far;
    group.add(mesh); meshes.push(mesh);
  }
  return {
    mesh: group,
    update(x, y, z, t) { near.update(x, z); u.uEye.value.set(x, y, z); u.uFoot.value.set(Math.round(x), Math.round(z)); group.position.set(Math.round(x), 0, Math.round(z)); u.uTime.value = t; },
    // (the far belt is the first to go: a million corners for the finest part of the picture)
    setDensity(k) { for (const m of meshes) { m.geometry.instanceCount = Math.round(m.userData.full * k); if (m.userData.far) m.visible = k > 0.7; } },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

// ---- stones --------------------------------------------------------------------------------------------------------
// Pebbles to knee-high blocks, many small and few large ones, lying in drifts.
export function createStones({ spec, near, rockU, cloudU, count = 9000, dens = 1, second = false }) {
  const side = 64, sharp = spec.kind === 'ice' || spec.kind === 'lava';   // (small ones are broken pieces: always with flat faces)
  const u = { tNear: { value: near.tex }, uEye: { value: new THREE.Vector3() }, uFoot: { value: new THREE.Vector2() }, ...rockU, ...cloudU };
  const PLACE = `
    vec2 gxz = spot + floor((uEye.xz - spot) / ${side.toFixed(1)} + 0.5) * ${side.toFixed(1)};
    vec4 gnd = nearAt(gxz);
    float drift = svn(gxz * 0.12) * 0.6 + svn(gxz * 0.5) * 0.4;
    float size = (0.018 + 0.05 * dice.x + 0.42 * pow(dice.x, 14.0)) * smoothstep(${(0.62 - 0.3 * dens).toFixed(2)}, 0.62, drift + 0.25 * (dice.y - 0.5));
    // small ones vanish first with distance
    float gd = distance(gxz, uEye.xz);
    size *= step(0.99, gnd.${second ? 'w' : 'y'}) * smoothstep(${(side / 2).toFixed(1)}, ${(side / 2 - 4).toFixed(1)}, gd) * smoothstep(0.0011, 0.0022, size / max(gd, 1.0));
    float a1 = dice.z * 6.283, a2 = (dice.w - 0.5) * 0.9;
    mat3 turn = mat3(cos(a1), 0.0, -sin(a1), 0.0, 1.0, 0.0, sin(a1), 0.0, cos(a1)) * mat3(1.0, 0.0, 0.0, 0.0, cos(a2), sin(a2), 0.0, -sin(a2), cos(a2));
    vec3 form = vec3(1.0, 0.65 + 0.5 * dice.w, 0.7 + 0.5 * dice.y);
    vec3 gP = turn * (position * form) * size + vec3(gxz.x - uFoot.x, gnd.x + size * 0.18, gxz.y - uFoot.y);`;
  const PARS = `${GLSL_NOISE.replace(/\/\/ Bump the[\s\S]*$/, '')}${nearGlsl(TEX_M)} attribute vec2 spot; attribute vec4 dice;`;
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  mat.shadowSide = THREE.DoubleSide;
  patchMaterial(mat, 'stones' + (sharp ? '-sharp' : '') + dens + (second ? '-2' : ''), {
    uniforms: u,
    vertexPars: `${PARS} varying vec3 vWP; varying vec3 vWN; varying vec4 vRk;`,
    vertexNormal: `${PLACE}
      objectNormal = normalize(turn * (objectNormal / form));
      vWP = vec3(gP.x + uFoot.x, gP.y, gP.z + uFoot.y); vWN = objectNormal; vRk = vec4(fract(dice.w * 13.0 + dice.y), smoothstep(-0.7, 0.3, position.y), gnd.z, 0.35);`,
    vertexBegin: 'transformed = gP;',
    ...ROCK_FRAG,
  });
  const base = boulderGeometry(spec.seed + 5, sharp, 2);
  const mesh = new THREE.Mesh(scatter(base, count, side, spec.seed * 5 + 11), mat);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; nearOnly(mesh);
  const dm = new THREE.MeshDepthMaterial();
  dm.customProgramCacheKey = () => 'stones-depth' + dens + (second ? '-2' : '');
  dm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <begin_vertex>', `${PLACE} vec3 transformed = gP;`);
  };
  mesh.customDepthMaterial = dm;
  return {
    mesh,
    update(x, y, z) { near.update(x, z); u.uEye.value.set(x, y, z); u.uFoot.value.set(Math.round(x), Math.round(z)); mesh.position.set(Math.round(x), 0, Math.round(z)); },
    setDensity(k) { mesh.geometry.instanceCount = Math.round(count * k); },
    dispose() { mesh.geometry.dispose(); mat.dispose(); dm.dispose(); },
  };
}
