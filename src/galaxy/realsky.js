// The real sky around the Sun, from catalogues instead of a simulation (assets built by tools/sky/build.mjs):
// stars with measured distances, the 88 constellations, nebulae and star clusters with photographs, globular
// clusters and the galaxies of the Local Group and its surroundings. Everything is stored in equatorial J2000
// parsecs relative to the Sun and drawn in a group that sits at the Sun's place in the Milky Way model, so the
// camera can travel from one star to the next and out to the neighbouring galaxy groups without a cut.
import { starCost } from './picking.js';
import * as THREE from 'three';
import { EQ2SCENE, eqDir, temperatureFromBV, apparentMag, aberrateView, PC_LY, RAD } from './skymath.js';
import { REL_GLSL, relUniforms } from './relativity.js';
import { HDR } from '../common/picture.js';
import { handOver } from '../common/gfx.js';

const PC = 1e-3; // one parsec in scene units (kpc)
const ASSETS = `${import.meta.env?.BASE_URL ?? '/'}sky/`;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const additive = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

// The map of the Milky Way has a grey floor (0.12) where the sky between the stars should be black: taken off, and the
// rest gets more contrast. The black hole bends the same picture, so both use this.
export const MILKYWAY_GLSL = /* glsl */`vec3 milkyWay(vec3 c) { return pow(max(c - 0.121, 0.0) * 1.2, vec3(1.3)) * 1.65; }`;

// Stars: a point whose size and brightness follow the apparent magnitude at the camera's own position.
export function starMaterial(rel) {
  return new THREE.ShaderMaterial({
    uniforms: { uLimit: { value: 6.5 }, uPx: { value: 1 }, uFade: { value: 1 }, uHdr: HDR, ...rel },
    vertexShader: /* glsl */ `
      attribute float aMag; attribute float aTemp;
      uniform float uLimit; uniform float uPx; uniform float uFade; uniform float uHdr;
      varying vec3 vCol; varying float vA; varying float vCore; varying float vHot;
      ${REL_GLSL}
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float doppler;
        mv.xyz = aberrate(mv.xyz, doppler);
        gl_Position = projectionMatrix * mv;
        float d = length(mv.xyz) * 1000.0;                       // parsecs
        float m = aMag + 5.0 * log2(max(d, 1e-7) / 10.0) * 0.30103;
        if (uBeta > 0.0) m += dopplerMag(doppler, aTemp);
        float dm = uLimit - m;
        vA = clamp(0.2 + 0.8 * dm, 0.0, 1.0) * uFade;
        vCore = clamp(dm * 0.22, 0.0, 1.0);
        vCol = mix(vec3(1.0), bbColor(aTemp * doppler), uBeta > 0.0 ? 0.8 : mix(0.55, 0.85, uHdr)); // eyes see star colours as pale tints; on a photograph they are in the glow
        // where light above white is kept a star stays a point, and the glow round it says how bright it is
        gl_PointSize = (uHdr > 0.5 ? clamp(1.9 + 0.42 * dm, 1.9, 9.0) : clamp(1.7 + 0.95 * dm, 1.7, 26.0)) * uPx;
        vHot = uHdr * (0.5 * clamp(dm * 0.5, 0.0, 1.0) + 1.0 * clamp(dm - 1.5, 0.0, 10.0));
        // a star the camera sits on: 32-bit positions cannot place it better than a millionth of its distance from the Sun
        if (vA < 0.004 || d < 1e-6 * length(position) + 1e-10 || mv.z > 0.0) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vA; varying float vCore; varying float vHot;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float d2 = dot(c, c) * 4.0;
        if (d2 > 1.0) discard;
        float g = exp(-d2 * 5.0) * (1.0 - d2);
        vec3 col = mix(vCol, vec3(1.0), vCore * exp(-d2 * 14.0) * (vHot > 0.0 ? 0.35 : 1.0));  // bright stars burn out to white in the middle
        gl_FragColor = vec4(col * (vA * g * (1.0 + 1.5 * vCore + vHot)), 1.0);
      }`,
    ...additive,
  });
}

// Markers for things that are not single stars: a soft disc of a physical size that never gets smaller than a
// few pixels, so a distant cluster or dwarf galaxy can still be found.
export function markerMaterial(rel) {
  return new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1000 }, uPx: { value: 1 }, uFade: { value: 1 }, ...rel },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aMinPx; attribute float aAlpha; attribute vec3 aCol;
      uniform float uScale; uniform float uPx; uniform float uFade;
      varying vec3 vCol; varying float vA;
      ${REL_GLSL}
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float doppler;
        mv.xyz = aberrate(mv.xyz, doppler);
        gl_Position = projectionMatrix * mv;
        float px = aSize * 0.001 * uScale / max(length(mv.xyz), 1e-12);
        float ps = clamp(px, aMinPx * uPx, 420.0);
        vA = aAlpha * uFade * clamp(36.0 * uPx / max(px, 1.0), 0.12, 1.0); // the larger on screen, the more diffuse
        vCol = aCol * dopplerTint(doppler, 0.0);
        gl_PointSize = ps;
        if (vA < 0.004 || mv.z > 0.0) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vA;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float d2 = dot(c, c) * 4.0;
        if (d2 > 1.0) discard;
        gl_FragColor = vec4(vCol * (vA * exp(-d2 * 3.5) * (1.0 - d2)), 1.0);
      }`,
    ...additive,
  });
}
export function markerPoints(items, mat) {
  const n = items.length, g = new THREE.BufferGeometry();
  const pos = new Float32Array(3 * n), size = new Float32Array(n), minPx = new Float32Array(n), alpha = new Float32Array(n), col = new Float32Array(3 * n);
  items.forEach((it, i) => { pos.set(it.local, 3 * i); size[i] = it.sizePc; minPx[i] = it.minPx; alpha[i] = it.alpha; col.set(it.col, 3 * i); });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aMinPx', new THREE.BufferAttribute(minPx, 1));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  const p = new THREE.Points(g, mat); p.frustumCulled = false;
  return p;
}

const TYPE = {
  en: { label: 'Emission nebula', col: [1.0, 0.36, 0.5] }, pn: { label: 'Planetary nebula', col: [0.4, 0.9, 0.8] },
  snr: { label: 'Supernova remnant', col: [0.72, 0.62, 1.0] }, dn: { label: 'Dark nebula', col: [0.5, 0.42, 0.36] },
  oc: { label: 'Open star cluster', col: [0.62, 0.77, 1.0] }, x: { label: '', col: [1.0, 0.95, 0.85] },
};
const hex = (c) => `#${c.map((x) => Math.round(255 * x).toString(16).padStart(2, '0')).join('')}`;
const scaled = (v, s) => [v[0] * s, v[1] * s, v[2] * s];

export async function createRealSky({ scene, camera, labelRoot, low = false, onPick, rel = relUniforms() }) {
  const [meta, raw, gaia] = await Promise.all([
    fetch(`${ASSETS}sky.json`).then((r) => { if (!r.ok) throw new Error(`sky.json: ${r.status}`); return r.json(); }),
    fetch(`${ASSETS}stars.bin`).then((r) => { if (!r.ok) throw new Error(`stars.bin: ${r.status}`); return r.arrayBuffer(); }),
    fetch(`${ASSETS}gaia.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  const N = meta.stars.n, NK = meta.stars.known;
  const sPos = new Float32Array(raw, 0, 3 * N), sMag = new Int16Array(raw, 12 * N, N), sCi = new Uint8Array(raw, 14 * N, N);
  // bright members of nearby clusters: their individually measured distances scatter by more than the cluster is
  // deep, so they are put where the cluster is (tools/sky/build-gaia.py)
  for (const [i, x, y, z] of gaia?.moved ?? []) if (i < N) { sPos[3 * i] = x; sPos[3 * i + 1] = y; sPos[3 * i + 2] = z; }
  const starLocal = (i) => [sPos[3 * i], sPos[3 * i + 1], sPos[3 * i + 2]];
  // size of a star from its brightness and colour: L = 4πR²σT⁴, so R/R☉ = √L · (5772 K / T)². Visual brightness
  // stands in for the total, which makes the hottest and the coolest stars come out somewhat too small.
  const starTemp = (i) => temperatureFromBV(sCi[i] === 255 ? 0.65 : sCi[i] / 80 - 0.5);
  const starRadius = (absMag, T) => Math.min(1500, Math.max(0.08, Math.sqrt(Math.pow(10, -0.4 * (absMag - 4.83))) * (5772 / T) ** 2));
  const R_SUN_PC = 6.957e5 / 3.0857e13;

  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  scene.add(group);

  // --- stars: [0, NK) have a measured distance; the rest only a direction and are shown from the Sun alone -------
  function starPoints(a, b, withSun) {
    const n = b - a + (withSun ? 1 : 0), g = new THREE.BufferGeometry();
    const pos = new Float32Array(3 * n), mag = new Float32Array(n), temp = new Float32Array(n);
    pos.set(sPos.subarray(3 * a, 3 * b));
    for (let i = a; i < b; i++) {
      mag[i - a] = sMag[i] / 100;
      temp[i - a] = temperatureFromBV(sCi[i] === 255 ? NaN : sCi[i] / 80 - 0.5);
    }
    if (withSun) { mag[n - 1] = 4.83; temp[n - 1] = temperatureFromBV(0.656); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
    g.setAttribute('aTemp', new THREE.BufferAttribute(temp, 1));
    const p = new THREE.Points(g, starMaterial(rel)); p.frustumCulled = false; p.renderOrder = 6;
    group.add(p);
    return p;
  }
  const near = starPoints(0, low ? Math.min(NK, 45000) : NK, true);
  const far = starPoints(NK, low ? NK + Math.min(N - NK, 3000) : N, false);
  // Deeper than the eye: Gaia's stars within 50 parsecs and the members of famous clusters (tools/sky/build-gaia.py).
  // They arrive a moment after the rest, and not at all on small devices.
  let deep = null, deepStars = null, starIndex = null;
  if (!low) fetch(`${ASSETS}gaia.bin`).then((r) => { if (!r.ok) throw new Error(`gaia.bin: ${r.status}`); return r.arrayBuffer(); }).then((buf) => {
    const n = Math.floor(buf.byteLength / 15), g = new THREE.BufferGeometry();
    const gm = new Int16Array(buf, 12 * n, n), gc = new Uint8Array(buf, 14 * n, n), mag = new Float32Array(n), temp = new Float32Array(n);
    for (let i = 0; i < n; i++) { mag[i] = gm[i] / 100; temp[i] = temperatureFromBV(gc[i] / 80 - 0.5); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, 0, 3 * n), 3));
    g.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
    g.setAttribute('aTemp', new THREE.BufferAttribute(temp, 1));
    deep = new THREE.Points(g, starMaterial(rel)); deep.frustumCulled = false; deep.renderOrder = 6; group.add(deep);
    deepStars = { n, pos: g.attributes.position.array, mag, temp };
    state.deep = { n, ...gaia };
  }).catch((e) => console.error('Gaia stars failed to load', e));

  // --- constellation figures: lines between the real stars -------------------------------------------------------
  const lineMat = () => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 1 }, ...rel },
      vertexShader: `${REL_GLSL} void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'uniform float uOpacity; void main(){ gl_FragColor = vec4(vec3(0.373, 0.525, 0.784) * uOpacity, 1.0); }',
      ...additive,
    });
    Object.defineProperty(m, 'opacity', { get: () => m.uniforms.uOpacity.value, set: (v) => { m.uniforms.uOpacity.value = v; } });
    return m;
  };
  const segK = [], segF = [];
  for (const c of meta.constellations) for (const line of c.lines) for (let k = 0; k + 1 < line.length; k++) {
    const a = line[k], b = line[k + 1];
    (a < NK && b < NK ? segK : segF).push(...starLocal(a), ...starLocal(b));
  }
  const mkLines = (arr) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr), 3));
    const l = new THREE.LineSegments(g, lineMat()); l.frustumCulled = false; l.renderOrder = 4; group.add(l);
    return l;
  };
  const linesNear = mkLines(segK), linesFar = mkLines(segF);

  // --- labelled things ---------------------------------------------------------------------------------------
  // item: { kind, name, local (pc), prio (lower wins), plus what the kind needs }
  const items = [];
  const sun = { kind: 'star', name: 'Sun', local: [0, 0, 0], absMag: 4.83, prio: 5, isSun: true, sub: 'our star', index: near.geometry.attributes.position.count - 1 };
  items.push(sun);
  for (const [i, name, bayer] of meta.names) {
    if (i >= NK) continue;
    const local = starLocal(i);
    items.push({ kind: 'star', name, local, absMag: sMag[i] / 100, bayer, distPc: Math.hypot(...local), prio: 100, index: i });
  }
  for (const c of meta.constellations) {
    const d = [];
    for (const line of c.lines) for (const i of line) if (i < NK) d.push(Math.hypot(...starLocal(i)));
    d.sort((a, b) => a - b);
    items.push({ kind: 'con', name: c.name, id: c.id, local: scaled(eqDir(c.ra, c.dec), d[d.length >> 1] ?? 100), prio: 300 });
  }
  const dsos = meta.dsos.map((o, i) => {
    const dist = o.dist / PC_LY, t = TYPE[o.type];
    return { kind: 'dso', name: o.name, local: scaled(eqDir(o.ra, o.dec), dist), distPc: dist, prio: 10 + i, type: t.label, note: o.note, photoKey: o.photo,
      sizePc: Math.max(2 * dist * Math.tan((o.size / 120) * RAD), 0.2), minPx: o.type === 'oc' || o.type === 'dn' ? 5 : 7,
      alpha: o.type === 'oc' ? 0.2 : o.type === 'dn' ? 0.3 : 0.75, col: t.col, angular: o.size };
  });
  const rhPc = (o) => (o.rh ? o.dist * 1000 * Math.tan((o.rh / 60) * RAD) : 0);
  const globs = meta.globulars.map((o, i) => ({ kind: 'glob', name: o.name, local: scaled(eqDir(o.ra, o.dec), o.dist * 1000), distPc: o.dist * 1000,
    prio: (o.famous ? 60 : 400) + i * 0.1, famous: !!o.famous, mv: o.mv, photoKey: o.photo, type: 'Globular cluster',
    sizePc: Math.max(5 * rhPc(o), 12), minPx: 2.2 + 2.2 * smooth(-6, -10, o.mv ?? -6), alpha: 0.55, col: [1.0, 0.86, 0.62] }));
  const gals = meta.galaxies.map((o, i) => ({ kind: 'gal', name: o.name, local: scaled(eqDir(o.ra, o.dec), o.dist * 1000), distPc: o.dist * 1000,
    prio: 500 + i * 0.1, mv: o.mv, host: o.host, rh: o.rh, ell: o.ell, pa: o.pa, gas: o.gas, type: o.host === 'beyond' ? 'Galaxy beyond the Local Group' : `Dwarf galaxy (${o.host === 'Local Group' ? 'Local Group' : `satellite of ${o.host === 'Milky Way' ? 'the Milky Way' : o.host}`})`,
    sizePc: Math.max(4 * rhPc(o), (o.mv ?? 0) < -17 ? 12000 : 250), minPx: 2.2 + 5 * smooth(-7, -20, o.mv ?? -7),
    alpha: 0.3 + 0.6 * smooth(-5, -16, o.mv ?? -5), col: o.host === 'beyond' ? [1.0, 0.88, 0.74] : [0.8, 0.88, 1.0] }));
  items.push(...dsos, ...globs, ...gals);
  // a few clusters and dwarf galaxies carry the bare name of their constellation (Eridanus, Pyxis, …)
  const byName = new Map();
  for (const it of items) {
    if (byName.has(it.name.toLowerCase())) it.name += it.kind === 'glob' ? ' (globular cluster)' : it.kind === 'gal' ? ' (galaxy)' : ' (2)';
    byName.set(it.name.toLowerCase(), it);
  }

  const dsoPts = markerPoints(dsos, markerMaterial(rel)), globPts = markerPoints(globs, markerMaterial(rel)), galPts = markerPoints(gals, markerMaterial(rel));
  dsoPts.renderOrder = 3; globPts.renderOrder = 3; galPts.renderOrder = 3;
  group.add(galPts, globPts, dsoPts);

  // --- photographs: a flat picture at the object's place, facing the Sun, at its true size and orientation -------
  const photoMat = () => new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uOpacity: { value: 0 }, ...rel },
    vertexShader: `varying vec2 vUv; varying vec3 vTint; ${REL_GLSL}
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); vTint = dopplerTint(D, 1.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform sampler2D map; uniform float uOpacity; varying vec2 vUv; varying vec3 vTint;
      void main(){
        vec2 e = smoothstep(0.0, 0.07, vUv) * smoothstep(0.0, 0.07, 1.0 - vUv);
        gl_FragColor = vec4(texture2D(map, vUv).rgb * vTint, e.x * e.y * uOpacity);
      }`,
    // drawn over what is behind (not added to it): a close-up lying inside a wide-field picture replaces that part
    side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const loader = new THREE.TextureLoader(), plane = new THREE.PlaneGeometry(1, 1, 8, 8); // a few segments, so aberration can bend it
  const photos = meta.photos.map((p) => {
    const owner = items.find((it) => it.photoKey === p.key);
    const a = p.ra * RAD, d = p.dec * RAD, th = p.north * RAD, dist = owner.distPc;
    const los = eqDir(p.ra, p.dec), east = [-Math.sin(a), Math.cos(a), 0];
    const north = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)];
    const up = [0, 1, 2].map((k) => Math.cos(th) * north[k] - Math.sin(th) * east[k]);
    const right = [0, 1, 2].map((k) => -Math.sin(th) * north[k] - Math.cos(th) * east[k]);
    const w = 2 * dist * Math.tan((p.fov[0] / 120) * RAD), h = 2 * dist * Math.tan((p.fov[1] / 120) * RAD);
    const mesh = new THREE.Mesh(plane, photoMat());
    mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.visible = false;
    mesh.matrix.set(
      right[0] * w, up[0] * h, -los[0], los[0] * dist,
      right[1] * w, up[1] * h, -los[1], los[1] * dist,
      right[2] * w, up[2] * h, -los[2], los[2] * dist,
      0, 0, 0, 1);
    group.add(mesh);
    const ph = { ...p, mesh, owner, local: scaled(los, dist), los, heightPc: h, texture: null, loading: false };
    owner.photo = ph;
    return ph;
  });
  // wide fields first, close-ups on top
  [...photos].sort((a, b) => b.heightPc - a.heightPc).forEach((ph, k) => { ph.mesh.renderOrder = -5 + 0.01 * k; });

  // --- the Milky Way as seen from the Sun: a photograph-based map on a sphere around the camera ----------------
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uOpacity: { value: 0 }, ...rel },
    vertexShader: `varying vec3 vD; varying vec3 vTint; ${REL_GLSL}
      void main(){ vD = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); vTint = dopplerTint(D, 1.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform sampler2D map; uniform float uOpacity; varying vec3 vD; varying vec3 vTint; ${MILKYWAY_GLSL}
      void main(){
        vec3 d = normalize(vD);
        float u = 0.5 - atan(d.y, d.x) / 6.28318530718, v = 0.5 + asin(clamp(d.z, -1.0, 1.0)) / 3.14159265359;
        vec3 c = texture2D(map, vec2(u, v)).rgb;
        gl_FragColor = vec4(milkyWay(c) * uOpacity * vTint, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false,
  }));
  dome.matrixAutoUpdate = false; dome.frustumCulled = false; dome.renderOrder = -10; dome.visible = false;
  scene.add(dome);
  loader.load(`${ASSETS}milkyway.jpg`, (t) => {
    // the longitude wraps inside one triangle row, so no mip-maps (they would draw a seam at RA 12h)
    t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; handOver(t);
    dome.material.uniforms.map.value = t;
  });

  // --- label pool --------------------------------------------------------------------------------------------
  const pool = [];
  function labelEl(k) {
    if (!pool[k]) {
      const el = document.createElement('div');
      el.addEventListener('click', () => { if (el._item) onPick?.(el._item); });
      labelRoot.appendChild(el);
      pool[k] = el;
    }
    return pool[k];
  }
  const DOT = { star: null, dso: null, glob: '#ffdc9e', gal: '#cfe0ff', planet: null, mark: null, web: '#bfd0ff' };

  // --- per-frame update --------------------------------------------------------------------------------------
  const tmp = new THREE.Vector3(), camLocal = [0, 0, 0];
  const E = EQ2SCENE;
  const toWorld = (local, sunWorld, out) => out.set(
    sunWorld.x + PC * (E[0][0] * local[0] + E[0][1] * local[1] + E[0][2] * local[2]),
    sunWorld.y + PC * (E[1][0] * local[0] + E[1][1] * local[1] + E[1][2] * local[2]),
    sunWorld.z + PC * (E[2][0] * local[0] + E[2][1] * local[1] + E[2][2] * local[2]));
  const state = { dSunPc: 0, sunWorld: new THREE.Vector3(), shown: 0, camLocal };

  function update(ctx) {
    const { sunWorld, fadeNear, fadeFar, earth, show, pxScale, pixelRatio } = ctx;
    state.sunWorld.copy(sunWorld);
    group.matrix.set(
      E[0][0] * PC, E[0][1] * PC, E[0][2] * PC, sunWorld.x,
      E[1][0] * PC, E[1][1] * PC, E[1][2] * PC, sunWorld.y,
      E[2][0] * PC, E[2][1] * PC, E[2][2] * PC, sunWorld.z,
      0, 0, 0, 1);
    group.matrixWorldNeedsUpdate = true;
    group.visible = fadeFar > 0.002;

    tmp.subVectors(camera.position, sunWorld);
    for (let k = 0; k < 3; k++) camLocal[k] = (E[0][k] * tmp.x + E[1][k] * tmp.y + E[2][k] * tmp.z) / PC;
    const away = !!ctx.away; // the sky from another star: an "Earth view" that is not at the Sun
    const dSun = earth && !away ? 0 : Math.hypot(...camLocal);
    state.dSunPc = dSun;
    const fromSun = 1 - smooth(3, 15, dSun); // things that only have a direction are right from the Sun alone

    const limit = earth ? Math.min(13, 6.4 + 2.8 * Math.log10(60 / ctx.fov)) : 6.5 + (ctx.brightness - 0.7);
    for (const [p, f] of [[near, fadeNear], [far, fadeNear * fromSun], ...(deep ? [[deep, fadeNear]] : [])]) {
      p.visible = f > 0.002;
      const u = p.material.uniforms; u.uLimit.value = limit; u.uPx.value = pixelRatio; u.uFade.value = f;
    }
    // the Sun's own point would sit on the camera in the Earth view
    near.geometry.setDrawRange(0, near.geometry.attributes.position.count - (earth && !away ? 1 : 0));
    state.limit = limit;

    const cl = show.constellations ? fadeNear : 0;
    // (from another star the figures are kept, so one can see how they fall apart)
    linesNear.material.opacity = (earth ? 0.55 : 0.34) * cl * (away ? 1 : 1 - smooth(25, 160, dSun)); linesNear.visible = linesNear.material.opacity > 0.004;
    linesFar.material.opacity = 0.55 * cl * fromSun; linesFar.visible = linesFar.material.opacity > 0.004;

    // photographs fade in when they are big enough on screen to be worth it; the marker of the same object fades out
    const distTo = (local) => Math.hypot(local[0] - camLocal[0], local[1] - camLocal[1], local[2] - camLocal[2]);
    camera.getWorldDirection(tmp);
    const fwd = [0, 1, 2].map((k) => E[0][k] * tmp.x + E[1][k] * tmp.y + E[2][k] * tmp.z);
    const halfView = 0.5 * Math.hypot(camera.aspect, 1) * camera.fov * RAD; // to the corner of the screen, roughly
    for (const ph of photos) {
      const rel = [ph.local[0] - camLocal[0], ph.local[1] - camLocal[1], ph.local[2] - camLocal[2]];
      const dc = Math.max(Math.hypot(...rel), 1e-9), px = (ph.heightPc * pxScale) / dc;
      const facing = Math.abs(rel[0] * ph.los[0] + rel[1] * ph.los[1] + rel[2] * ph.los[2]) / dc;
      const off = Math.acos(Math.max(-1, Math.min(1, (rel[0] * fwd[0] + rel[1] * fwd[1] + rel[2] * fwd[2]) / dc)));
      const inView = off < halfView + Math.atan(ph.heightPc / dc) + 0.02;
      const want = show.photos && inView ? fadeNear * smooth(30, 130, px / pixelRatio) * smooth(0.12, 0.45, facing) : 0;
      if (want > 0.002 && !ph.texture && !ph.loading) {
        ph.loading = true;
        loader.load(`${ASSETS}photos/${ph.key}.jpg`, (t) => { t.anisotropy = 4; ph.texture = t; ph.mesh.material.uniforms.map.value = t; });
      }
      ph.opacity = ph.texture ? want : 0;
      ph.mesh.visible = ph.opacity > 0.002;
      ph.mesh.material.uniforms.uOpacity.value = ph.opacity;
    }
    for (const [pts, list, f] of [[dsoPts, dsos, fadeNear], [globPts, globs, fadeFar], [galPts, gals, fadeFar]]) {
      const u = pts.material.uniforms; u.uScale.value = pxScale; u.uPx.value = pixelRatio; u.uFade.value = f;
      pts.visible = f > 0.002;
    }
    const al = dsoPts.geometry.attributes.aAlpha;
    dsos.forEach((o, i) => { al.array[i] = o.alpha * (1 - (o.photo?.opacity ?? 0)); });
    al.needsUpdate = true;
    const ga = galPts.geometry.attributes.aAlpha; // a galaxy with a close-up: its marker steps back
    gals.forEach((o, i) => { ga.array[i] = o.alpha * (1 - (o.view?.opacity ?? 0.6 * (o.view2 ?? 0))) * (ctx.galaxyVisibility?.(o.name) ?? 1); });
    ga.needsUpdate = true;
    const om = globs.find((g) => g.photo); // Omega Centauri is the one globular with a picture
    if (om) { const a = globPts.geometry.attributes.aAlpha; a.array[globs.indexOf(om)] = om.alpha * (1 - om.photo.opacity); a.needsUpdate = true; }

    // the map resolves about 5 arcminutes; magnified beyond that it is only blur, so it bows out when zooming in
    // (near the black hole the same map stands in for the unknown sky of the Galactic centre: ctx.standIn)
    const domeOp = fadeNear * Math.max((earth && !away ? smooth(1.5, 9, ctx.fov) : (1 - smooth(150, 600, dSun)) * (away ? smooth(1.5, 9, ctx.fov) : 1)) * (show.milkyway ? 1 : 0), ctx.standIn ?? 0);
    dome.visible = domeOp > 0.002 && !!dome.material.uniforms.map.value;
    if (dome.visible) {
      // Any size between the near and the far plane looks the same. It must not be tiny: the camera's place is rounded to
      // about 1e-15 kpc (the origin is 8 kpc away), and on a sphere of 5e-12 kpc that shook the sky by several pixels.
      const r = Math.sqrt(camera.near * camera.far);
      dome.matrix.set(
        E[0][0] * r, E[0][1] * r, E[0][2] * r, camera.position.x,
        E[1][0] * r, E[1][1] * r, E[1][2] * r, camera.position.y,
        E[2][0] * r, E[2][1] * r, E[2][2] * r, camera.position.z,
        0, 0, 0, 1);
      dome.matrixWorldNeedsUpdate = true;
      dome.material.uniforms.uOpacity.value = domeOp;
    }
    state.domeOpacity = domeOp;

    // --- labels: collect what deserves a name here, most important first, and drop what would overlap -----------
    const cand = [];
    if (show.labels && fadeFar > 0.3) {
      const starLimit = earth ? Math.min(6, 1.9 + 2.6 * Math.log10(60 / ctx.fov)) : 2.2;
      const galLimit = earth ? 9.5 + 3 * Math.log10(60 / ctx.fov) : 14.5;
      const up = ctx.horizonUp;
      for (const it of items) {
        if (it.kind !== 'gal' && it.kind !== 'glob' && it.kind !== 'web' && fadeNear < 0.5) continue;
        if (it === sun && earth && !away) continue;
        if (it === ctx.away) continue;
        if (it.isSun && ctx.hideSun) continue; // the Solar system names its own Sun
        const dc = distTo(it.local);
        let prio = it.prio;
        if (it === ctx.focusItem) prio = 0;
        else if (it.kind === 'star') {
          if (it.isSun) { if (dc > 6e4) continue; } else {
            const m = apparentMag(it.absMag, dc);
            if (m > starLimit) continue;
            prio = 100 + 10 * m;
          }
        } else if (it.kind === 'con') {
          if (!show.constellations || (earth ? ctx.fov < 9 : dSun > 40)) continue;
        } else if (it.kind === 'dso') {
          if (dc > Math.max(3 * it.distPc, 3000) || (earth && ctx.fov > 100)) continue;
        } else if (it.kind === 'glob') {
          if (earth ? ctx.fov > (it.famous ? 70 : 12) : dc > (it.famous ? 6e4 : 1500)) continue;
        } else if (it.kind === 'gal') {
          if (apparentMag(it.mv ?? -6, dc) > galLimit) continue;
        } else if (it.kind === 'web') { // clusters and walls of galaxies: named once the camera is out among them
          if (earth || dSun < 4e6) continue;
        } else if (it.kind === 'exo') { // a star known for its planets: named once it is near, or when zoomed in on it
          if (show.exo === false || (earth ? ctx.fov > 3 : dc > 12)) continue;
          prio = 250 + dc;
        }
        if (up && it.local[0] * up[0] + it.local[1] * up[1] + it.local[2] * up[2] < 0) continue;
        cand.push([prio, it]);
      }
    }
    for (const ex of ctx.extra ?? []) cand.push([ex.prio ?? 1, ex]);
    cand.sort((a, b) => a[0] - b[0]);
    const w = innerWidth, h = innerHeight, boxes = ctx.occupied ? ctx.occupied.slice() : [];
    let used = 0;
    for (const [, it] of cand) {
      if (used >= (low ? 50 : 90)) break;
      toWorld(it.local, sunWorld, tmp).applyMatrix4(camera.matrixWorldInverse);
      if (ctx.beta > 0) aberrateView(tmp, ctx.beta);
      if (tmp.z >= 0) continue;
      tmp.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(tmp.x) > 1.02 || Math.abs(tmp.y) > 1.02) continue;
      const x = (tmp.x * 0.5 + 0.5) * w, y = (-tmp.y * 0.5 + 0.5) * h;
      const centred = it.kind === 'con' || it.kind === 'mark';
      const bw = it.name.length * 6.6 + 16, x0 = centred ? x - bw / 2 : x - 4, y0 = y - 8;
      if (ctx.discs?.some((d) => Math.hypot(x - d[0], y - d[1]) < d[2])) continue; // behind a planet
      if (it !== ctx.focusItem && boxes.some((b) => x0 < b[0] + b[2] && x0 + bw > b[0] && y0 < b[1] + 16 && y0 + 16 > b[1])) continue;
      boxes.push([x0, y0, bw]);
      const el = labelEl(used++);
      if (el._item !== it || el._focus !== (it === ctx.focusItem)) {
        el._item = it; el._focus = it === ctx.focusItem;
        el.className = `label sky ${it.kind}${el._focus ? ' focus' : ''}`;
        const dot = it.kind === 'con' || it.kind === 'mark' ? '' : `<i style="background:${it.color ?? (it.col ? hex(it.col) : DOT[it.kind] ?? '#fff')}"></i>`;
        el.innerHTML = dot; el.append(it.name);
      }
      el.style.display = '';
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    for (let k = used; k < pool.length; k++) if (pool[k].style.display !== 'none') pool[k].style.display = 'none';
    state.shown = used;
    return state;
  }

  // Where to put the camera to look at something (scene units): distance from it, and the direction from the
  // object towards the camera, chosen so that one looks at it the way we do from the Sun.
  function flight(it) {
    const d = it.distPc ?? 0, dir = d > 0 ? it.local.map((x) => -x / d) : null;
    let pc;
    if (it.flightPc && !it.isSun) pc = it.flightPc;
    else if (it.isSun) pc = it.flightPc ?? 4;
    else if (it.kind === 'star' && it.index !== undefined) pc = 15 * starRadius(it.absMag, starTemp(it.index)) * R_SUN_PC; // close enough to see it as a ball
    else if (it.kind === 'star') pc = Math.max(0.3, Math.min(15, 0.5 * d));
    else if (it.photo) pc = it.photo.heightPc * 1.9;
    else if (it.kind === 'dso') pc = it.angular ? Math.max(3, it.sizePc * 2.2) : 30;
    else if (it.kind === 'glob') pc = Math.max(80, it.sizePc * 3);
    else if (it.kind === 'gal') pc = Math.max(it.host === 'beyond' ? 60000 : 4000, it.sizePc * 3);
    else pc = 3; // a constellation: stay at the Sun, with the constellation behind it
    if (it.kind === 'con') { const l = Math.hypot(...it.local); return { target: sun, dist: pc * PC, dir: it.local.map((x) => -x / l) }; }
    return { target: it, dist: pc * PC, dir: it.flightDir ?? dir };
  }

  // Facts about an item for the panel in the corner (plain data; the page formats it).
  function describe(it) {
    const ly = (it.distPc ?? 0) * PC_LY;
    const out = { name: it.name, rows: [] };
    if (it.system) out.system = it.system;
    if (it.kind === 'star' || it.kind === 'exo') {
      if (it.note) out.note = it.note;
      out.kind = it.isSun ? 'Our star' : it.island ? `Invented star in ${it.island.name}` : it.kind === 'exo' ? 'Star with planets' : `Star${it.bayer ? ` · ${it.bayer}` : ''}`;
      if (!it.isSun) out.rows.push([it.assumed ? 'Assumed distance' : 'Distance from the Sun', ly >= 1e6 ? `${(ly / 1e6).toFixed(ly >= 1e8 ? 0 : 2)} million light-years` : `${ly < 100 ? ly.toFixed(2) : Math.round(ly).toLocaleString('en')} light-years`],
        ['Brightness seen from Earth', Number.isFinite(it.absMag) ? `magnitude ${apparentMag(it.absMag, it.distPc).toFixed(2)}` : '']);
      if (Number.isFinite(it.absMag)) out.rows.push(['Luminosity (visible light)', `${fmtLum(Math.pow(10, (4.83 - it.absMag) / 2.5))} × the Sun`]);
      if (it.index !== undefined && !it.isSun && Number.isFinite(it.absMag)) {
        const T = starTemp(it.index), r = starRadius(it.absMag, T);
        out.rows.push(['Surface temperature', `about ${Math.round(T / 100) * 100} K`], ['Size', `about ${r < 10 ? r.toFixed(1) : Math.round(r).toLocaleString('en')} × the Sun (from brightness and colour)`]);
      }
    } else if (it.kind === 'con') { out.kind = 'Constellation'; } else {
      out.kind = it.type;
      out.rows.push(['Distance from the Sun', ly >= 1e9 ? `${(ly / 1e9).toFixed(2)} billion light-years` : ly >= 1e6 ? `${(ly / 1e6).toFixed(ly >= 1e8 ? 0 : 2)} million light-years` : `${Math.round(ly).toLocaleString('en')} light-years`]);
      if (it.facts) out.rows.splice(-1, 1, ...it.facts);      // (they name the distance too, and where it is from)
      if (it.angular) out.rows.push(['Size', `${fmtSize(it.sizePc * PC_LY)} light-years across`]);
      if (it.mv !== null && it.mv !== undefined) out.rows.push(['Luminosity', `${fmtLum(Math.pow(10, (4.83 - it.mv) / 2.5))} × the Sun`]);
      if (it.note) out.note = it.note;
      if (it.photo) out.credit = { text: it.photo.credit, page: it.photo.page, license: 'CC BY 4.0' };
      else if (it.view) out.credit = { text: it.view.entry.credit, license: 'survey image' };
    }
    return out;
  }
  const fmtLum = (l) => (l >= 1e6 ? `${(l / 1e6).toFixed(l >= 1e7 ? 0 : 1)} million` : l >= 100 ? Math.round(l).toLocaleString('en') : l >= 1 ? l.toFixed(1) : l.toPrecision(2));
  const fmtSize = (s) => (s >= 10 ? Math.round(s) : s.toFixed(1));

  return {
    group, items, state, update, flight, describe,
    get domeMap() { return dome.material.uniforms.map.value; },
    find(name) { return byName.get(String(name).toLowerCase()) ?? this.lookFurther?.(String(name)); },
    lookFurther: null,    // names that are worked out, not listed: (name) → item (deepview.js)
    // more things to name and fly to (e.g. the stars with planets); a name already taken gets a suffix
    addItems(list, suffix) {
      for (const it of list) {
        if (byName.has(it.name.toLowerCase())) it.name += suffix;
        if (byName.has(it.name.toLowerCase())) continue;
        byName.set(it.name.toLowerCase(), it); items.push(it);
      }
    },
    starItem(index) { // by catalogue index (a map, rebuilt when the item list has grown)
      if (!starIndex || starIndex.size0 !== items.length) {
        starIndex = new Map(); starIndex.size0 = items.length;
        for (const it of items) if (it.kind === 'star' && !it.isSun && it.index !== undefined && !starIndex.has(it.index)) starIndex.set(it.index, it);
      }
      return starIndex.get(index);
    },
    PC,
    world: (it, out) => toWorld(it.local, state.sunWorld, out),
    constellations: meta.constellations.map((c) => c.name).sort(),
    counts: { stars: N, withDistance: NK, constellations: meta.constellations.length, nebulae: dsos.length, globulars: globs.length, galaxies: gals.length, photos: photos.length },
    photoCredits: photos.map((p) => ({ name: p.owner.name, credit: p.credit, page: p.page })),
    // overrides the absolute magnitude of one catalogue star (null: back to the catalogue value), e.g. once it has blown up
    setStarMag(it, mag) {
      if (it.island) this.hideField?.(it.name, mag === 99);
      const a = near.geometry.attributes.aMag;
      if (it.index === undefined || (!it.isSun && it.index >= a.count - 1)) return;
      const v = mag ?? it.absMag;
      if (a.array[it.index] !== v) { a.array[it.index] = v; a.needsUpdate = true; }
    },
    hideLabels() { for (const el of pool) el.style.display = 'none'; },
    // the k stars nearest to a point (parsecs from the Sun), with what is needed to draw them up close
    nearStars(at, k, focus) {
      const best = [];
      const n = near.geometry.attributes.aMag.count - 1; // the last one is the Sun
      for (let i = 0; i < n; i++) {
        const dx = sPos[3 * i] - at[0], dy = sPos[3 * i + 1] - at[1], dz = sPos[3 * i + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
        if (best.length < k || d2 < best[best.length - 1][0]) { best.push([d2, i]); best.sort((a, b) => a[0] - b[0]); if (best.length > k) best.pop(); }
      }
      // Low quality thins the background, but a searched star must still appear up close.
      if (focus?.kind === 'star' && !focus.isSun && focus.index >= n && focus.index < NK) {
        best.unshift([0, focus.index]);
      }
      return best.slice(0, k).map(([, i]) => { const T = starTemp(i), absMag = sMag[i] / 100; return { index: i, local: starLocal(i), absMag, T, rSun: starRadius(absMag, T), rPc: starRadius(absMag, T) * R_SUN_PC }; });
    },
    // the star a shot from `at` along `dir` (local pc, equatorial) would hit: of those within `cone` radians of the
    // line, the one that looks brightest from there (its catalogue item), or null
    aimStar(at, dir, cone = 0.01) {
      let best = null, bestMag = Infinity;
      const n = near.geometry.attributes.aMag.count - 1, cc = Math.cos(cone);
      for (let i = 0; i < n; i++) {
        const dx = sPos[3 * i] - at[0], dy = sPos[3 * i + 1] - at[1], dz = sPos[3 * i + 2] - at[2], d = Math.hypot(dx, dy, dz);
        if (d === 0 || (dx * dir[0] + dy * dir[1] + dz * dir[2]) / d < cc) continue;
        const m = sMag[i] / 100 + 5 * Math.log10(Math.max(d, 1e-9) / 10);
        if (m < bestMag) { bestMag = m; best = i; }
      }
      return best === null ? null : this.starItem(best) ?? { kind: 'star', index: best, name: `an unnamed star (no. ${best})`, local: starLocal(best), absMag: sMag[best] / 100, prio: 0 };
    },
    // the star nearest to `at` (local pc) among all drawn: the catalogue's and Gaia's – { key, index (catalogue) or
    // deep (Gaia), local, absMag, T, dPc }; null if none is within maxPc
    nearestStar(at, maxPc = Infinity) {
      let best = null, bd = maxPc * maxPc;
      const n = near.geometry.attributes.aMag.count - 1;
      for (let i = 0; i < NK && i < n; i++) {
        const dx = sPos[3 * i] - at[0], dy = sPos[3 * i + 1] - at[1], dz = sPos[3 * i + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bd) { bd = d2; best = { index: i }; }
      }
      if (deepStars) {
        const P = deepStars.pos;
        for (let i = 0; i < deepStars.n; i++) {
          const dx = P[3 * i] - at[0], dy = P[3 * i + 1] - at[1], dz = P[3 * i + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < bd) { bd = d2; best = { deep: i }; }
        }
      }
      if (!best) return null;
      if (best.index !== undefined) { const i = best.index; return { key: `hip${i}`, index: i, local: starLocal(i), absMag: sMag[i] / 100, T: starTemp(i), dPc: Math.sqrt(bd) }; }
      const i = best.deep, P = deepStars.pos;
      return { key: `gaia${i}`, deep: i, local: [P[3 * i], P[3 * i + 1], P[3 * i + 2]], absMag: deepStars.mag[i], T: deepStars.temp[i], dPc: Math.sqrt(bd) };
    },
    // where they all stand, for pace.js: [[positions, how many], …]
    starPlaces: () => [[sPos, Math.min(NK, near.geometry.attributes.aMag.count - 1)], ...(deepStars ? [[deepStars.pos, deepStars.n]] : [])],
    // the k stars nearest to `at` among all drawn, nearest first (same fields as nearestStar)
    starsNear(at, k) {
      const best = [], n = near.geometry.attributes.aMag.count - 1;
      const look = (P, count, deep) => {
        for (let i = 0; i < count; i++) {
          const dx = P[3 * i] - at[0], dy = P[3 * i + 1] - at[1], dz = P[3 * i + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
          if (best.length < k || d2 < best[best.length - 1][0]) { best.push([d2, i, deep]); best.sort((a, b) => a[0] - b[0]); if (best.length > k) best.pop(); }
        }
      };
      look(sPos, Math.min(NK, n), false);
      if (deepStars) look(deepStars.pos, deepStars.n, true);
      return best.map(([d2, i, deep]) => (deep
        ? { key: `gaia${i}`, deep: i, local: [deepStars.pos[3 * i], deepStars.pos[3 * i + 1], deepStars.pos[3 * i + 2]], absMag: deepStars.mag[i], T: deepStars.temp[i], dPc: Math.sqrt(d2) }
        : { key: `hip${i}`, index: i, local: starLocal(i), absMag: sMag[i] / 100, T: starTemp(i), dPc: Math.sqrt(d2) }));
    },
    // all drawn stars within maxPc of `at`, nearest first (same fields as nearestStar)
    starsWithin(at, maxPc, { allCatalogue = false, includeGaia = true } = {}) {
      const out = [], m2 = maxPc * maxPc, n = allCatalogue ? NK : near.geometry.attributes.aMag.count - 1;
      for (let i = 0; i < NK && i < n; i++) {
        const dx = sPos[3 * i] - at[0], dy = sPos[3 * i + 1] - at[1], dz = sPos[3 * i + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < m2) out.push({ key: `hip${i}`, index: i, local: starLocal(i), absMag: sMag[i] / 100, T: starTemp(i), dPc: Math.sqrt(d2) });
      }
      if (includeGaia && deepStars) {
        const P = deepStars.pos;
        for (let i = 0; i < deepStars.n; i++) {
          const dx = P[3 * i] - at[0], dy = P[3 * i + 1] - at[1], dz = P[3 * i + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < m2) out.push({ key: `gaia${i}`, deep: i, local: [P[3 * i], P[3 * i + 1], P[3 * i + 2]], absMag: deepStars.mag[i], T: deepStars.temp[i], dPc: Math.sqrt(d2) });
        }
      }
      return out.sort((a, b) => a.dPc - b.dPc);
    },
    // what is drawn as single stars now, for picking.js; far: those that only have a direction
    starSources(limit) {
      const cost = (mag, d) => starCost(mag + 5 * Math.log10(Math.max(d, 1e-9) / 10), limit);
      const of = (P, a, n, mag, extra) => ({ n, at: (i, q) => { const j = 3 * (a + i); q[0] = P[j]; q[1] = P[j + 1]; q[2] = P[j + 2]; }, cost: (i, d) => cost(mag(i), d), ...extra });
      const out = [];
      if (near.visible) out.push(of(sPos, 0, near.geometry.attributes.aMag.count - 1, (i) => near.geometry.attributes.aMag.array[i], { index: (i) => i }));
      if (deep?.visible) out.push(of(deepStars.pos, 0, deepStars.n, (i) => deepStars.mag[i], { deep: (i) => i }));
      if (far.visible && far.material.uniforms.uFade.value > 0.3) out.push(of(sPos, NK, far.geometry.attributes.aMag.count, (i) => far.geometry.attributes.aMag.array[i], { far: (i) => NK + i }));
      return out;
    },
    // everything that is drawn as a single star, as arrays (parsecs, absolute magnitude, kelvin; the last one of the first list is the Sun);
    // names: index → name. What only has a direction stands at the distance the file gives it. The third list, Gaia's, may be missing
    drawnStars() {
      const of = (p, names) => ({ n: p.geometry.attributes.aMag.count, pos: p.geometry.attributes.position.array, mag: p.geometry.attributes.aMag.array, temp: p.geometry.attributes.aTemp.array, names });
      const names = new Map(items.filter((it) => it.kind === 'star' && !it.isSun).map((it) => [it.index, it.name]));
      return [of(near, names), of(far), ...(deep ? [of(deep)] : [])];
    },
    starRecord: (i, deepOne = false) => (deepOne ? { key: `gaia${i}`, deep: i, local: [...deepStars.pos.subarray(3 * i, 3 * i + 3)], absMag: deepStars.mag[i], T: deepStars.temp[i] } : { key: `hip${i}`, index: i, local: starLocal(i), absMag: sMag[i] / 100, T: starTemp(i) }),
    starInfo: (index) => ({ absMag: sMag[index] / 100, T: starTemp(index), local: starLocal(index) }),
    starRadiusPc: (it) => (it.index !== undefined && !it.isSun ? starRadius(it.absMag, starTemp(it.index)) * R_SUN_PC : null),
  };
}
