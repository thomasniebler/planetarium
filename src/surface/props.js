// Props for the surface worlds: the ship, the laser pistol, cargo crates, boulders, (alien) trees, city towers with
// lit windows, sky traffic, the gas-giant platform and its cloud sea. All procedural; instanced where numerous.
import * as THREE from 'three';
import { rng, fbm3, GLSL_NOISE, patchMaterial } from './noise.js';
import { glowTexture } from './sky.js';
import { GROUND_GLSL } from './groundtex.js';
import { CLOUD_GLSL } from './clouds.js';
import { ALBEDO } from './terrain.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const C = (r, g, b) => new THREE.Color(r, g, b);

// ---- ship (persistent across worlds) -------------------------------------------------------------------------------
// Hull livery painted on a canvas: panel seams, rivet rows, a roll-pattern checker band and vertical lettering.
function hullTexture(low) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), R = rng(77);
  x.fillStyle = '#eef0f3'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.035})`; x.fillRect(R() * W, R() * H, 2 + R() * 20, 1 + R() * 3); }
  // soot streaks rising from the bottom (the engine)
  for (let i = 0; i < 60; i++) {
    const gx = R() * W, g = x.createLinearGradient(0, H, 0, H * (0.55 + 0.3 * R()));
    g.addColorStop(0, 'rgba(40,36,32,0.35)'); g.addColorStop(1, 'rgba(40,36,32,0)');
    x.fillStyle = g; x.fillRect(gx, 0, 3 + R() * 10, H);
  }
  x.strokeStyle = 'rgba(70,76,86,0.75)'; x.lineWidth = 2;
  for (const y of [70, 190, 330, 450]) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * W / 8 + 30, 0); x.lineTo(i * W / 8 + 30, H); x.stroke(); }
  x.fillStyle = 'rgba(90,96,106,0.8)';
  for (const y of [64, 76, 184, 196, 324, 336, 444, 456]) for (let k = 0; k < W; k += 16) { x.beginPath(); x.arc(k + 4, y, 1.6, 0, 7); x.fill(); }
  // roll-pattern checker band near the top
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#1c1e22' : '#eef0f3'; x.fillRect(i * W / 8, 8, W / 8, 46); }
  // lettering, written down the side
  x.save(); x.translate(W * 0.5 + 18, 110); x.rotate(Math.PI / 2);
  x.fillStyle = '#1c1e22'; x.font = 'bold 44px sans-serif'; x.fillText('PLANETARIUM', 0, 0); x.restore();
  x.save(); x.translate(W * 0.5 - 30, 110); x.rotate(Math.PI / 2);
  x.fillStyle = '#c8322b'; x.font = 'bold 30px monospace'; x.fillText('PX-7  \u2605', 0, 0); x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 1 : 8;
  return t;
}

export function createShip(low) {
  const g = new THREE.Group();
  // LOW: Phong (much cheaper per pixel on software renderers); otherwise PBR with the sky as environment light
  const Std = low ? ({ roughness, metalness, ...o }) => new THREE.MeshPhongMaterial({ ...o, shininess: 60 * (1 - roughness), specular: 0x555555 })
    : (o) => new THREE.MeshStandardMaterial(o);
  const hull = Std({ color: 0xd8dde6, map: hullTexture(low), roughness: 0.38, metalness: low ? 0.1 : 0.45 });
  const red = low ? Std({ color: 0xc8322b, roughness: 0.4, metalness: 0.05 })
    : new THREE.MeshPhysicalMaterial({ color: 0xc8322b, roughness: 0.5, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 });
  const dark = Std({ color: 0x2a2d33, roughness: 0.55, metalness: low ? 0.2 : 0.7 });
  const steel = Std({ color: 0x9aa2ad, roughness: 0.3, metalness: low ? 0.3 : 0.9 });
  const glass = Std({ color: 0x0c2238, emissive: 0x2a7fc0, emissiveIntensity: 0.5, roughness: 0.05, metalness: 0.2 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffb060 });
  const seg = low ? 16 : 32;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 6, seg, 1, true), hull); body.position.y = 4.4;
  // ogive nose (lathe profile) instead of a plain cone
  const prof = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(1.25 * Math.sqrt(1 - t * t * 0.98) * (1 - t * 0.15), t * 3.4)); }
  const nose = new THREE.Mesh(new THREE.LatheGeometry(prof, seg), red); nose.position.y = 7.4;
  const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 6), steel); tipCap.position.y = 10.8;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.7, seg), red); band.position.y = 2.2;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.27, 0.06, 6, seg), steel); collar.rotation.x = Math.PI / 2; collar.position.y = 7.4;
  const win = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), glass); win.position.set(0, 6.4, 1.17); win.scale.z = 0.45;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.07, 8, 24), steel); rim.position.set(0, 6.4, 1.2);
  rim.rotation.x = -0.035;
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.12, 1.0, seg, 1, true), dark); bell.position.y = 1.1;
  const bellIn = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.08, 0.98, seg, 1, true), new THREE.MeshBasicMaterial({ color: 0x4a2a18, side: THREE.BackSide }));
  bellIn.position.y = 1.1;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.2, 0.5, seg), dark); base.position.y = 1.55;
  const flame = new THREE.Mesh(new THREE.CircleGeometry(0.72, 16), glow); flame.rotation.x = Math.PI / 2; flame.position.y = 0.62;
  g.add(body, nose, tipCap, band, collar, win, rim, bell, bellIn, base, flame);
  // swept fins: an extruded, bevelled trapezoid
  const fs = new THREE.Shape();
  fs.moveTo(0, 0); fs.lineTo(1.5, -0.6); fs.lineTo(1.6, 0.4); fs.lineTo(0, 2.9); fs.lineTo(0, 0);
  const finGeo = new THREE.ExtrudeGeometry(fs, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  finGeo.translate(0, 0, -0.04);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
    const fin = new THREE.Mesh(finGeo, red);
    fin.position.set(ca * 1.38, 1.3, sa * 1.38); fin.rotation.y = -a;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.0, 8), steel);
    leg.position.set(ca * 2.1, 1.25, sa * 2.1); leg.rotation.set(-sa * 0.45, 0, ca * 0.45);   // from the hull out to the foot
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), dark);
    strut.position.set(ca * 1.75, 1.0, sa * 1.75); strut.rotation.set(-sa * 0.9, 0, ca * 0.9);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.12, 12), dark);
    foot.position.set(ca * 2.75, 0.06, sa * 2.75);
    g.add(fin, leg, strut, foot);
  }
  g.userData.hull = hull;
  g.userData.flame = flame;
  return g;
}

// ---- laser pistol (rendered in a separate overlay pass) ------------------------------------------------------------
export function createPistol(low) {
  const g = new THREE.Group();
  const metal = low ? new THREE.MeshPhongMaterial({ color: 0xb8c0cc, specular: 0xffffff, shininess: 80 })
    : new THREE.MeshStandardMaterial({ color: 0xc8d0dc, roughness: 0.22, metalness: 0.95 });
  const red = low ? new THREE.MeshPhongMaterial({ color: 0xd0302a, specular: 0x666666, shininess: 40 })
    : new THREE.MeshPhysicalMaterial({ color: 0xd0302a, roughness: 0.45, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.8, metalness: 0 });
  const tipMat = new THREE.MeshBasicMaterial({ color: 0x66ffcc });
  const coil = new THREE.MeshBasicMaterial({ color: 0x3affc0 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 24), red); body.rotation.x = Math.PI / 2;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal); cap.rotation.x = Math.PI / 2; cap.position.z = 0.11;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 16), metal); barrel.rotation.x = Math.PI / 2; barrel.position.z = -0.17;
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 24), metal); ring1.position.z = -0.14;
  const ring2 = ring1.clone(); ring2.position.z = -0.2; ring2.scale.setScalar(0.8);
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.0375, 0.004, 6, 24), coil); glowRing.position.z = -0.05;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), tipMat); tip.position.z = -0.255;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.05, 0.1), metal); fin.position.set(0, 0.05, 0.03);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.03), metal); sight.position.set(0, 0.048, -0.09);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), grip); handle.position.set(0, -0.07, 0.07); handle.rotation.x = 0.35;
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.004, 6, 16, Math.PI), metal); guard.position.set(0, -0.045, 0.02); guard.rotation.set(0, Math.PI / 2, Math.PI);
  g.add(body, cap, barrel, ring1, ring2, glowRing, tip, fin, sight, handle, guard);
  g.userData.tip = tip;
  g.userData.tipMat = tipMat;
  return g;
}

// ---- cargo crate ---------------------------------------------------------------------------------------------------
let crateMat = null;
export function crateMaterial() {
  if (crateMat) return crateMat;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#9a6b3a'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#8d5f31' : '#a77543'; x.fillRect(0, i * 21 + 2, 128, 19); }
  x.strokeStyle = '#5a3b1c'; x.lineWidth = 8; x.strokeRect(4, 4, 120, 120);
  x.beginPath(); x.moveTo(8, 8); x.lineTo(120, 120); x.stroke();
  x.fillStyle = 'rgba(20,20,20,0.85)'; x.font = 'bold 22px monospace'; x.textAlign = 'center';
  x.fillText('CARGO', 64, 40); x.font = 'bold 13px monospace'; x.fillText('THIS WAY UP', 64, 92); x.fillText('(PROBABLY)', 64, 108);
  x.font = 'bold 26px monospace'; x.fillText('\u2191', 64, 72);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  crateMat = new THREE.MeshLambertMaterial({ map: t });
  return crateMat;
}
const itemGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
export function createItem(id) {
  const mat = id === 'crate' ? crateMaterial() : new THREE.MeshLambertMaterial({ color: 0x7799bb });
  const m = new THREE.Mesh(itemGeo, mat);
  m.userData.shared = true;
  return m;
}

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
  fragPars: `${GLSL_NOISE}${GROUND_GLSL}${CLOUD_GLSL} uniform sampler2D tGA, tGR; uniform vec3 uC1, uC2; uniform float uAlb;
    varying vec3 vWP; varying vec3 vWN; varying vec4 vRk;`,
  fragColor: `
    vec3 rn = normalize(vWN), rp = vWP + vRk.x * vec3(3.1, 7.7, 5.3);
    float rbr, rop;
    vec3 rN = gcliff(tGR, rp, rn, vRk.w * 3.0, rbr, rop);
    vec4 rt = gtap(tGA, rp.xz / vRk.w);
    float top = smoothstep(0.45, 0.9, rn.y);
    rN = mix(rN, vec3(-rt.g, 0.0, -rt.b), top * 0.7) * 0.8;
    float big = svn(rp.xy * 1.7 + rp.z * 1.3);
    vec3 col = mix(uC2, uC1, 0.25 + 0.4 * vRk.x + 0.25 * big) * (0.72 + 0.5 * fract(vRk.x * 7.7)) * mix(rbr, rt.r * 2.0, top * 0.6);
    col = mix(col, uC1 * 1.05 * rt.r * 2.0, smoothstep(0.7, 0.97, rn.y) * 0.5);                // dust settled on top
    diffuseColor.rgb *= col * uAlb * mix(0.4, 1.0, vRk.y) * mix(0.55, 1.0, rop);
    float sunVis = vRk.z * cloudSun(vWP);`,
  fragNormal: 'normal = normalize(normal + mat3(viewMatrix) * rN);',
  sunVis: 'sunVis',
};
// living worlds have weathered grey-brown field stones, not lumps of the colour of their grass
export function rockUniforms(spec, env) {
  const living = spec.kind === 'terran' || spec.kind === 'ocean', c = spec.colors;
  const g = c.ground2 ?? c.ground, l = (g[0] + g[1] + g[2]) / 3;
  const c1 = living ? g.map((v) => 0.55 * l + 0.45 * v) : c.ground, c2 = living ? c1.map((v) => v * 0.6) : c.ground2;
  return { uC1: { value: new THREE.Color().fromArray(c1) }, uC2: { value: new THREE.Color().fromArray(c2) }, uAlb: { value: living ? 0.6 : (ALBEDO[spec.kind] ?? 0.8) * 0.95 },
    tGA: { value: env.tex.sand }, tGR: { value: env.tex.rock } };
}
export function rockMaterialHQ(spec, env, sharp) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: !!sharp });
  patchMaterial(mat, 'rock-hq' + (sharp ? '-sharp' : ''), {
    uniforms: { ...rockUniforms(spec, env), ...env.cloudU },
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
// r = building seed, g = facade style (0 glass curtain wall, 0.5 punched windows, 1 ribbon windows), b = 1 on the topmost
// part (gets aircraft-warning lights). Windows sit on a 3.4 m floor grid in world space, so all parts of a building
// line up. Glass reflects a sky gradient with Schlick Fresnel (grazing views up the facade mirror the sky) and glints
// in the sun; at night a random share of rooms is lit, warm or cool, with whole office floors sometimes on.
export function towerMaterial(c1, c2, low, atmoU) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const u = {
    uDay: { value: 1 }, uC1: { value: new THREE.Color().fromArray(c1) }, uC2: { value: new THREE.Color().fromArray(c2) },
    uSkyZen: atmoU.uSkyZen, uSkyHor: atmoU.uSkyHor, uSunG: atmoU.uSunG, uSunDir: atmoU.uSunDir, uGround: { value: 0 },
  };
  mat.userData.u = u;
  patchMaterial(mat, 'tower' + (low ? '-low' : ''), {
    uniforms: u,
    vertexPars: 'varying vec3 vWP; varying vec3 vON; varying vec3 vData;',
    vertexMain: `vWP = sWorld.xyz; vON = objectNormal; vData = vec3(0.0);
      #ifdef USE_INSTANCING_COLOR
        vData = instanceColor;
      #endif`,
    fragPars: `${GLSL_NOISE} uniform float uDay; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uSkyZen; uniform vec3 uSkyHor;
      uniform vec3 uSunG; uniform vec3 uSunDir; uniform float uGround;
      varying vec3 vWP; varying vec3 vON; varying vec3 vData;`,
    fragColor: `
      float seed = vData.r, style = vData.g;
      // facade palette: the world's own colours plus sandstone, pale concrete, dark steel and terracotta
      ${low ? `
      // LOW: the world colour, sandstone, pale concrete and dark steel from two mixes (no branch chain)
      float pk = fract(seed * 7.13);
      vec3 base = mix(mix(uC1, vec3(0.66, 0.56, 0.44), step(0.3, pk)), mix(vec3(0.78, 0.78, 0.76), vec3(0.2, 0.23, 0.28), step(0.78, pk)), step(0.5, pk))
        * (0.8 + 0.35 * fract(seed * 13.7));` : `
      float pk = fract(seed * 7.13);
      vec3 base = pk < 0.3 ? mix(uC1, uC2, fract(seed * 3.1)) : pk < 0.5 ? vec3(0.66, 0.56, 0.44) : pk < 0.7 ? vec3(0.78, 0.78, 0.76)
        : pk < 0.88 ? vec3(0.2, 0.23, 0.28) : vec3(0.55, 0.3, 0.24);
      base *= 0.8 + 0.35 * fract(seed * 13.7);`}
      float side = step(abs(vON.y), 0.5);
      float hu = abs(vON.x) > 0.5 ? vWP.z : vWP.x;
      float bay = style < 0.25 ? 1.6 : 2.8;
      vec2 cell = vec2(hu / bay, (vWP.y - uGround) / 3.4);
      vec2 f = fract(cell), id = floor(cell);
      // window opening per style: curtain wall = nearly all glass; punched = small holes; ribbon = continuous bands
      vec2 lo = style < 0.25 ? vec2(0.06, 0.12) : style < 0.75 ? vec2(0.22, 0.3) : vec2(0.0, 0.28);
      vec2 hi = style < 0.25 ? vec2(0.94, 0.95) : style < 0.75 ? vec2(0.78, 0.82) : vec2(1.0, 0.8);
      float win = step(lo.x, f.x) * step(f.x, hi.x) * step(lo.y, f.y) * step(f.y, hi.y) * side;
      float aa = 1.0 - clamp(max(fwidth(cell.x), fwidth(cell.y)) * 1.5 - 0.3, 0.0, 1.0);
      float cover = (hi.x - lo.x) * (hi.y - lo.y);
      float winA = mix(cover * side, win, aa);
      // which rooms are lit tonight: random per window, more on some floors, fewer late at night
      ${low ? 'float lit = step(0.7 + 0.2 * uDay, sh21(id + seed * 57.0));' : `
      float floorOn = step(0.82, sh21(vec2(id.y, seed * 91.0)));
      float lit = max(step(0.7 + 0.2 * uDay, sh21(id + seed * 57.0)), floorOn * step(0.3, sh21(id + seed * 3.0)));`}
      float litA = mix(0.3 - 0.2 * uDay, lit, aa);
      float wh = sh21(id * 1.7 + 3.0);
      vec3 wcol = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.88, 1.0), step(0.65, wh)) * (0.25 + 0.5 * fract(wh * 13.0));
      // glass: reflect the sky (gradient by the reflected ray's elevation), Fresnel-weighted, with a sun glint
      vec3 tintG = mix(vec3(0.02, 0.05, 0.07), vec3(0.03, 0.06, 0.05), step(0.5, fract(seed * 5.3)));   // blue or green glass
      ${low ? `
      // LOW: no per-pixel reflection maths, just a fixed share of the sky's colour
      vec3 glass = tintG + mix(uSkyHor, uSkyZen, 0.6) * 0.3;` : `
      vec3 V = normalize(cameraPosition - vWP);
      vec3 Nw = normalize(vON);
      vec3 Rr = reflect(-V, Nw);
      float fres = 0.06 + 0.94 * pow(1.0 - max(dot(V, Nw), 0.0), 5.0);
      // the reflected sky, with the zenith's blue weighted up (facades mostly mirror the sky high above the street)
      vec3 skyR = mix(uSkyHor, uSkyZen * 1.6, smoothstep(-0.05, 0.5, Rr.y)) * (Rr.y < 0.0 ? 0.35 : 1.0);
      skyR *= 0.85 + 0.3 * svn(vec2(id.x * 0.37, id.y * 0.21) + seed * 5.0);
      vec3 glass = tintG + skyR * (0.25 + 0.6 * fres) + uSunG * pow(max(dot(Rr, uSunDir), 0.0), 300.0) * 6.0;`}
      // facade frame: spandrels slightly darker, pilasters between bays
      vec3 frame = base * (0.85 + 0.15 * step(0.5, f.y)) * (style < 0.25 ? 0.55 : 1.0);
      vec3 roof = base * 0.55;
      diffuseColor.rgb = side > 0.5 ? frame * (1.0 - winA) : roof;
      // ground-level grime / ambient occlusion
      ${low ? '' : 'diffuseColor.rgb *= 0.65 + 0.35 * smoothstep(0.0, 10.0, vWP.y - uGround);'}
      vec3 tglow = glass * winA * side;
      tglow += wcol * winA * litA * side * (0.15 + 0.85 * (1.0 - uDay));
      // shop fronts glow at street level at night
      ${low ? '' : 'tglow += vec3(1.0, 0.8, 0.55) * side * step(vWP.y - uGround, 4.0) * winA * (1.6 * (1.0 - uDay));'}
      // red aircraft-warning lights on the crowns, blinking
      tglow += vec3(4.0, 0.3, 0.2) * vData.b * step(0.5, vON.y) * step(0.93, sh21(floor(vWP.xz * 0.35)))
        * (0.4 + 0.6 * (1.0 - uDay));`,
    fragEmissive: 'totalEmissiveRadiance += tglow;',
  });
  return mat;
}

// Lights of flying traffic moving along straight sky lanes (animated entirely in the vertex shader).
export function createTraffic(seed, n, radius) {
  const R = rng(seed + 99), lanes = Math.max(8, Math.round(n / 24));
  const a0 = new Float32Array(n * 3), a1 = new Float32Array(n * 4), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const lane = i % lanes, L = rng(seed + lane * 17);
    const ang = L() * Math.PI, off = (L() * 2 - 1) * radius * 0.6, alt = 40 + L() * L() * 380;
    const dir = [Math.cos(ang), Math.sin(ang)], nrm = [-dir[1], dir[0]];
    const way = R() < 0.5 ? 1 : -1;
    a0.set([nrm[0] * off + nrm[0] * way * 4, alt + (way > 0 ? 0 : 6), nrm[1] * off + nrm[1] * way * 4], 3 * i);
    a1.set([dir[0] * way, dir[1] * way, 18 + R() * 40, R() * radius * 2], 4 * i);
    const k = R();
    col.set(k < 0.5 ? [1, 0.95, 0.85] : k < 0.8 ? [1, 0.6, 0.2] : [1, 0.2, 0.2], 3 * i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a0, 3));
  g.setAttribute('lane', new THREE.BufferAttribute(a1, 4));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uL: { value: radius * 2 }, uScale: { value: 400 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 lane; attribute vec3 color; varying vec3 vCol; uniform float uTime, uL, uScale;
      void main() {
        float s = mod(lane.w + uTime * lane.z, uL) - uL * 0.5;
        vec3 p = position + vec3(lane.x, 0.0, lane.y) * s;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(2.5 * uScale / -mv.z, 1.5, 9.0);
        vCol = color * (0.6 + 0.4 * clamp(1.0 - (-mv.z) / 6000.0, 0.0, 1.0));
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vCol;
      void main() {
        #include <logdepthbuf_fragment>
        float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vCol * a, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

// ---- city plaza furniture -------------------------------------------------------------------------------------------
// Street lamps on the 38 m circle (their light pools are painted by the terrain shader at night), stone planters with
// shrubs and benches. setNight(k) switches the lamps on (k = 0 day .. 1 night).
export function createPlaza(H, low, spec) {
  const g = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0x3c424c });
  const stone = new THREE.MeshLambertMaterial({ color: new THREE.Color().fromArray(spec.colors.ground).multiplyScalar(0.8) });
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5a3c });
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
  g.add(rings, rims, dirts, shrubs, seats, backs, legM);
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
  cir.rotation.x = -Math.PI / 2; cir.position.y = 900; cir.renderOrder = 3;
  if (!low) g.add(cir); else { cir.geometry.dispose(); cir.material.dispose(); }
  return { group: g, mat, sea, update(t) { u.uTime.value = t; } };
}
