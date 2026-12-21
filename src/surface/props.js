// Props for the surface worlds: the ship, the laser pistol, cargo crates, boulders, (alien) trees, city towers with
// lit windows, sky traffic, the gas-giant platform and its cloud sea. All procedural; instanced where numerous.
import * as THREE from 'three';
import { rng, GLSL_NOISE, patchMaterial } from './noise.js';

const C = (r, g, b) => new THREE.Color(r, g, b);

// ---- ship (persistent across worlds) -------------------------------------------------------------------------------
export function createShip() {
  const g = new THREE.Group();
  const hull = new THREE.MeshPhongMaterial({ color: 0xd8dde6, specular: 0x888888, shininess: 60, flatShading: true });
  const red = new THREE.MeshPhongMaterial({ color: 0xc8322b, specular: 0x444444, shininess: 30, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2d33 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x113355, emissive: 0x3388cc, emissiveIntensity: 0.6, shininess: 120 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffb060 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 6, 12), hull); body.position.y = 4.4;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.2, 12), red); nose.position.y = 9.0;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.7, 12), red); band.position.y = 2.2;
  const win = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), glass); win.position.set(0, 6.4, 1.05); win.scale.z = 0.6;
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.1, 1.0, 12, 1, true), dark); bell.position.y = 1.1;
  const flame = new THREE.Mesh(new THREE.CircleGeometry(0.72, 12), glow); flame.rotation.x = Math.PI / 2; flame.position.y = 0.62;
  g.add(body, nose, band, win, bell, flame);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 1.4), red);
    fin.position.set(ca * 1.6, 2.6, sa * 1.6); fin.rotation.y = -a + Math.PI / 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.0, 6), dark);
    leg.position.set(ca * 2.1, 1.25, sa * 2.1); leg.rotation.set(sa * 0.45, 0, -ca * 0.45);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.12, 8), dark);
    foot.position.set(ca * 2.75, 0.06, sa * 2.75);
    g.add(fin, leg, foot);
  }
  g.userData.hull = hull;
  g.userData.flame = flame;
  return g;
}

// ---- laser pistol (rendered in a separate overlay pass) ------------------------------------------------------------
export function createPistol() {
  const g = new THREE.Group();
  const metal = new THREE.MeshPhongMaterial({ color: 0xb8c0cc, specular: 0xffffff, shininess: 80 });
  const red = new THREE.MeshPhongMaterial({ color: 0xd0302a, specular: 0x666666, shininess: 40 });
  const grip = new THREE.MeshLambertMaterial({ color: 0x3a2a22 });
  const tipMat = new THREE.MeshBasicMaterial({ color: 0x66ffcc });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 12), red); body.rotation.x = Math.PI / 2;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), metal); barrel.rotation.x = Math.PI / 2; barrel.position.z = -0.17;
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 16), metal); ring1.position.z = -0.14;
  const ring2 = ring1.clone(); ring2.position.z = -0.2; ring2.scale.setScalar(0.8);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), tipMat); tip.position.z = -0.255;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.05, 0.1), metal); fin.position.set(0, 0.05, 0.03);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), grip); handle.position.set(0, -0.07, 0.07); handle.rotation.x = 0.35;
  g.add(body, barrel, ring1, ring2, tip, fin, handle);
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
export function rockGeometry(seed, sharp) {
  const g = new THREE.IcosahedronGeometry(1, sharp ? 0 : 1);
  const p = g.attributes.position, R = rng(seed);
  const cache = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!cache.has(k)) cache.set(k, 0.75 + 0.45 * R());
    const s = cache.get(k);
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.7, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
}

// ---- city towers ---------------------------------------------------------------------------------------------------
export function towerMaterial(c1, c2, low) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const u = { uDay: { value: 1 }, uC1: { value: new THREE.Color().fromArray(c1) }, uC2: { value: new THREE.Color().fromArray(c2) } };
  mat.userData.u = u;
  patchMaterial(mat, 'tower' + (low ? '-low' : ''), {
    uniforms: u,
    vertexPars: 'varying vec3 vWP; varying vec3 vON; varying vec3 vIP;',
    vertexMain: 'vWP = sWorld.xyz; vON = objectNormal; vIP = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;',
    fragPars: `${GLSL_NOISE} uniform float uDay; uniform vec3 uC1; uniform vec3 uC2; varying vec3 vWP; varying vec3 vON; varying vec3 vIP;`,
    fragColor: `
      float iseed = sh21(vIP.xz * 0.013);
      vec3 base = mix(uC1, uC2, iseed) * (0.8 + 0.35 * sh21(vIP.xz * 0.07));
      float side = step(abs(vON.y), 0.5);
      float hu = abs(vON.x) > 0.5 ? vWP.z : vWP.x;
      vec2 cell = vec2(hu / 2.6, vWP.y / 3.4);
      vec2 f = fract(cell), id = floor(cell);
      float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.8) * side;
      float aa = 1.0 - clamp(max(fwidth(cell.x), fwidth(cell.y)) * 1.5 - 0.3, 0.0, 1.0);
      float lit = step(0.45 + 0.3 * uDay + 0.15 * iseed, sh21(id + vIP.xz));
      vec3 wcol = mix(vec3(1.0, 0.78, 0.45), vec3(0.6, 0.85, 1.0), step(0.6, sh21(id * 1.7 + 3.0)));
      float winA = mix(0.42, win, aa);
      float litA = mix(0.45 - 0.25 * uDay, lit, aa);
      vec3 glassDay = vec3(0.35, 0.45, 0.55);
      diffuseColor.rgb = mix(base, glassDay * (0.6 + 0.4 * iseed), winA * 0.8 * uDay);
      diffuseColor.rgb *= 1.0 - 0.6 * winA * (1.0 - uDay);
      vec3 tglow = wcol * winA * litA * (0.25 + 1.1 * (1.0 - uDay));
      tglow += vec3(1.0, 0.2, 0.15) * step(0.5, vON.y) * step(0.97, sh21(vIP.xz)) * (0.5 + 0.5 * (1.0 - uDay));`,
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

// ---- gas giant platform ---------------------------------------------------------------------------------------------
export const PLATFORM_R = 20;
export const GATE = { a: -Math.PI / 2, half: 0.12 };   // gap in the railing (radians), towards -z

export function createPlatform() {
  const g = new THREE.Group();
  const dc = document.createElement('canvas'); dc.width = dc.height = 128;
  const dx = dc.getContext('2d');
  dx.fillStyle = '#9aa1aa'; dx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 400; i++) { dx.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; dx.fillRect(Math.random() * 128, Math.random() * 128, 3, 3); }
  dx.strokeStyle = '#5d636b'; dx.lineWidth = 3; dx.strokeRect(0, 0, 128, 128);
  dx.fillStyle = '#6a7078'; for (const [a, b] of [[10, 10], [118, 10], [10, 118], [118, 118]]) { dx.beginPath(); dx.arc(a, b, 3, 0, 7); dx.fill(); }
  const dtex = new THREE.CanvasTexture(dc); dtex.colorSpace = THREE.SRGBColorSpace;
  dtex.wrapS = dtex.wrapT = THREE.RepeatWrapping; dtex.repeat.set(PLATFORM_R / 1.5, PLATFORM_R / 1.5); dtex.anisotropy = 4;
  const deck = new THREE.MeshPhongMaterial({ color: 0xffffff, map: dtex, specular: 0x222222, shininess: 20 });
  const side = new THREE.MeshPhongMaterial({ color: 0x8a9099, specular: 0x333333, shininess: 30, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x3b4048 });
  const yellow = new THREE.MeshLambertMaterial({ color: 0xe8b828 });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(PLATFORM_R, PLATFORM_R * 0.92, 0.6, 24), [side, deck, side]);
  floor.position.y = -0.3;
  const under = new THREE.Mesh(new THREE.ConeGeometry(PLATFORM_R * 0.9, 9, 16), dark); under.position.y = -5.1; under.rotation.x = Math.PI;
  const pad = new THREE.Mesh(new THREE.RingGeometry(4.5, 5.2, 32), yellow); pad.rotation.x = -Math.PI / 2;
  g.add(floor, under, pad);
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

// Cloud sea below the platform: banded, slowly flowing, with puffy convective cloud tops.
export function createClouds(spec, low) {
  const g = new THREE.Group();
  const c1 = new THREE.Color().fromArray(spec.colors.ground || [0.85, 0.75, 0.6]);
  const c2 = new THREE.Color().fromArray(spec.colors.ground2 || [0.6, 0.45, 0.35]);
  const R = Math.max(1e6, spec.radiusKm * 1000);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const u = { uC1: { value: c1 }, uC2: { value: c2 }, uTime: { value: 0 } };
  mat.userData.u = u;
  patchMaterial(mat, 'clouds' + (low ? '-low' : ''), {
    uniforms: u,
    vertexPars: 'varying vec3 vWP;',
    vertexMain: 'vWP = sWorld.xyz;',
    fragPars: `${GLSL_NOISE} uniform vec3 uC1; uniform vec3 uC2; uniform float uTime; varying vec3 vWP;`,
    fragColor: `
      vec2 p = vWP.xz;
      float warp = sfbm(p * 0.0006 + vec2(uTime * 0.004, 0.0));
      float band = 0.5 + 0.5 * sin(p.y * 0.0045 + warp * 6.0);
      float fine = sfbm(p * 0.012 + vec2(uTime * 0.02, warp * 2.0));
      vec3 col = mix(uC2, uC1, smoothstep(0.3, 0.7, band));
      col = mix(col, uC2 * 0.75, smoothstep(0.62, 0.8, fine) * 0.6);
      col *= 0.7 + 0.5 * fine;
      float hd = fine * 30.0;
      diffuseColor.rgb = col;`,
    fragNormal: 'normal = sbump(-vViewPosition, normal, hd);',
  });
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
  // puffy cumulus tops
  const n = low ? 70 : 180, Rr = rng(spec.seed + 5);
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const ang = Rr() * Math.PI * 2, d = 90 + Math.pow(Rr(), 1.6) * 9000, s = 15 + Rr() * 90;
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d;
    m4.compose(new THREE.Vector3(x, -70 - d * d / (2 * R) + s * 0.1, z), new THREE.Quaternion(), new THREE.Vector3(s * 1.4, s * 0.55, s));
    puffs.setMatrixAt(i, m4);
    puffs.setColorAt(i, col.copy(Rr() < 0.5 ? c1 : c2).lerp(new THREE.Color(1, 1, 1), 0.1 + 0.3 * Rr()));
  }
  g.add(puffs);
  // distant convective towers (thunderheads) rising well above the platform: stacks of squashed spheres
  const nt = low ? 18 : 36, parts = 7;
  const towers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: 0xffffff }), nt * parts);
  for (let i = 0; i < nt; i++) {
    const ang = Rr() * Math.PI * 2, d = 1500 + Rr() * 14000, H = 120 + Rr() * 520, W = H * (0.35 + 0.25 * Rr());
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d, y0 = -70 - d * d / (2 * R);
    for (let k = 0; k < parts; k++) {
      const f = k / (parts - 1), anvil = k === parts - 1;
      const w = anvil ? W * 1.9 : W * (1.1 - 0.35 * f) * (0.85 + 0.3 * Rr());
      m4.compose(new THREE.Vector3(x + (Rr() - 0.5) * W * 0.4, y0 + H * (anvil ? 0.92 : f * 0.85), z + (Rr() - 0.5) * W * 0.4),
        new THREE.Quaternion(), new THREE.Vector3(w, anvil ? H * 0.1 : H * 0.24, w * (0.8 + 0.4 * Rr())));
      towers.setMatrixAt(i * parts + k, m4);
      towers.setColorAt(i * parts + k, col.copy(c1).lerp(new THREE.Color(1, 1, 1), 0.25 + 0.5 * f));
    }
  }
  g.add(towers);
  return { group: g, mat, sea };
}
