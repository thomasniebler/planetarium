// The small bodies: the main asteroid belt, Jupiter's Trojans, the Kuiper Belt, the scattered disc and the inner
// Oort cloud, as particles on Kepler ellipses round the Sun. Their orbits are worked out in the vertex shader from
// six elements each, so tens of thousands of them cost nothing on the CPU. They feel only the Sun (no planets), which
// is a fair picture over centuries; the real structure that the planets carve is put in by hand where it shows:
//  - Kirkwood gaps: Jupiter clears the main belt where an orbit would resonate with its own (3:1 at 2.50 AU, 5:2 at
//    2.82 AU, 7:3 at 2.95 AU, 2:1 at 3.27 AU).
//  - Trojans: two swarms that share Jupiter's orbit, 60° ahead of and behind it (Lagrange points L4 and L5).
//  - Plutinos: like Pluto, in a 3:2 resonance with Neptune (two orbits for every three of Neptune's), placed so they
//    are never near Neptune: their resonance angle 3λ − 2λN − ϖ swings around 180°.
//  - the cold classical belt (42–47 AU, nearly circular, flat) and the hot population (tilted up to ~30°).
//  - scattered disc: long, tilted ellipses out to ~100 AU and more, flung out by Neptune.
// Counts are illustrative: there are more than a million asteroids larger than 1 km, and probably 100,000 Kuiper Belt
// objects larger than 100 km. The Oort cloud is a guess by nature (nothing in it has been seen in place).
import * as THREE from 'three';
import { BODIES } from '../bodies.js';

const D = Math.PI / 180, K = 0.01720209895; // Gauss's constant: n = K / a^1.5 radians per day
let dice = 20260101;
const rnd = () => ((dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const rayleigh = (sigma) => sigma * Math.sqrt(-2 * Math.log(rnd() + 1e-12));
const elOf = (name) => BODIES.find((b) => b.name === name).el;

// a, e, i (rad), Ω, ϖ, mean longitude at J2000 (rad); colour; kind
function populations(scale) {
  dice = 20260101; const out = [];
  const add = (a, e, i, Om, varpi, L, col, size) => out.push([a, Math.min(e, 0.97), i, Om, varpi, L, ...col, size]);
  const n = (x) => Math.round(x * scale);
  // main belt
  const gaps = [[2.502, 0.03], [2.825, 0.02], [2.958, 0.015], [3.279, 0.04]];
  for (let k = 0; k < n(16000);) {
    const a = 2.1 + 1.25 * Math.pow(rnd(), 0.8);
    if (gaps.some(([g, w]) => Math.abs(a - g) < w * (0.6 + 0.8 * rnd()))) continue;
    const c = rnd() < 0.6 ? [0.62, 0.55, 0.48] : rnd() < 0.7 ? [0.5, 0.5, 0.52] : [0.72, 0.6, 0.5]; // C, S, M-ish types
    add(a, rayleigh(0.09), rayleigh(7 * D), rnd() * 360 * D, rnd() * 360 * D, rnd() * 360 * D, c, 1.4); k++;
  }
  // Jupiter Trojans: same mean motion as Jupiter, ±60° in longitude, librating by up to ~30°
  const J = elOf('Jupiter');
  for (let k = 0; k < n(3000); k++) {
    const lead = k % 2 ? 60 : -60, a = J[0] * (1 + 0.01 * gauss());
    add(a, rayleigh(0.06), rayleigh(12 * D), rnd() * 360 * D, rnd() * 360 * D, (J[3] + lead + 12 * gauss()) * D, [0.55, 0.45, 0.4], 1.3);
  }
  // plutinos: a = 39.4 AU, Pluto-like eccentricities; 3λ − 2λN − ϖ ≈ 180° ± libration
  const N = elOf('Neptune'), aN = N[0], aRes = aN * Math.pow(1.5, 2 / 3);
  for (let k = 0; k < n(4000); k++) {
    const varpi = rnd() * 360, phi = 180 + 70 * gauss() * 0.5;
    const L = (2 * N[3] + varpi + phi) / 3 + 120 * Math.floor(rnd() * 3);
    add(aRes * (1 + 0.003 * gauss()), 0.1 + 0.2 * rnd(), rayleigh(10 * D), rnd() * 360 * D, varpi * D, L * D, [0.7, 0.72, 0.8], 1.2);
  }
  // classical belt: cold (flat, circular) and hot (tilted)
  for (let k = 0; k < n(14000); k++) {
    const cold = rnd() < 0.55;
    const a = cold ? 42.5 + 4.5 * rnd() : 40.5 + 7 * rnd();
    add(a, cold ? rayleigh(0.04) : rayleigh(0.08), cold ? rayleigh(2 * D) : rayleigh(15 * D), rnd() * 360 * D, rnd() * 360 * D, rnd() * 360 * D,
      cold ? [0.85, 0.62, 0.5] : [0.72, 0.74, 0.82], 1.2); // the cold population is notably red
  }
  // scattered disc: perihelia near Neptune, aphelia far out
  for (let k = 0; k < n(5000); k++) {
    const q = 32 + 12 * rnd(), a = 50 + 150 * Math.pow(rnd(), 2.2);
    add(a, 1 - q / a, rayleigh(18 * D), rnd() * 360 * D, rnd() * 360 * D, rnd() * 360 * D, [0.66, 0.7, 0.8], 1.2);
  }
  // inner Oort cloud: a thick, round swarm (periods of millions of years: effectively still)
  for (let k = 0; k < n(6000); k++) {
    const a = 2000 * Math.pow(50, rnd());
    add(a, rayleigh(0.5), Math.acos(1 - 2 * rnd()), rnd() * 360 * D, rnd() * 360 * D, rnd() * 360 * D, [0.6, 0.66, 0.78], 1.4);
  }
  return out;
}

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aOrb;   // a (AU), e, i
attribute vec3 aAng;   // Ω, ϖ, L0
attribute vec4 aCol;   // rgb, size
uniform float uT;      // days since J2000
uniform vec3 uSun;     // the Sun in layer coordinates
uniform float uU;      // layer units per AU
uniform float uPx;
uniform float uFade;
uniform float uDist;   // from the camera to the star, AU
uniform float uN;      // √(star's mass): how much faster everything goes round
varying vec3 vCol;
void main(){
  float a=aOrb.x, e=aOrb.y, inc=aOrb.z, Om=aAng.x, w=aAng.y-aAng.x;
  float n=uN*0.01720209895/(a*sqrt(a));
  float M=mod(aAng.z-aAng.y+n*uT, 6.2831853);
  float E=M+e*sin(M);
  for(int k=0;k<6;k++) E-=(E-e*sin(E)-M)/(1.0-e*cos(E));
  float xp=a*(cos(E)-e), yp=a*sqrt(1.0-e*e)*sin(E);
  float cw=cos(w), sw=sin(w), ci=cos(inc), si=sin(inc), cO=cos(Om), sO=sin(Om);
  vec3 r=vec3((cw*cO-sw*sO*ci)*xp+(-sw*cO-cw*sO*ci)*yp, (cw*sO+sw*cO*ci)*xp+(-sw*sO+cw*cO*ci)*yp, sw*si*xp+cw*si*yp);
  vec3 p=uSun+vec3(r.x, r.z, -r.y)*uU;   // ecliptic (x, y, z) -> layer (x, z, -y)
  vec4 mv=modelViewMatrix*vec4(p,1.0);
  gl_Position=projectionMatrix*mv;
  #include <logdepthbuf_vertex>
  gl_PointSize=uPx*aCol.w;
  // each orbit comes out of the dark once it is wide enough in the sky: first the comet cloud, then the outer belt, then
  // the asteroids. From far away they would all fall on one pixel and shine like a star.
  // From deep inside a belt is all around, and only a faint background.
  float wide=a/uDist;
  vCol=aCol.rgb*uFade*smoothstep(0.02,0.15,wide)*(1.0-0.8*smoothstep(10.0,60.0,wide));
  // a few large ones and very many small ones, like the real belts, instead of equal dots
  float big=fract(sin(aAng.x*91.7+aAng.z*47.3)*4375.85); vCol*=0.22+1.5*pow(big,7.0);
}`;
// ---- every one of them as a place ----------------------------------------------------------------------------------------
// The rows are the same on every device (the lower level of graphics only draws fewer of them), so that a name means the same
// for everybody. name, first row, count, how large (km), ground, temperature at 1 AU
export const BESIDE = 200;       // AU: who is closer than this to a small body far out is with it, and its system goes along
export const SWARMS = [
  { name: 'Belt rock', type: 'Asteroid of the main belt', from: 0, n: 16000, km: [6, 90], ice: false },
  { name: 'Trojan rock', type: 'Trojan on the orbit of Jupiter', from: 16000, n: 3000, km: [6, 70], ice: false },
  { name: 'Kuiper object', type: 'Object of the Kuiper Belt', from: 19000, n: 18000, km: [15, 300], ice: true },
  { name: 'Scattered object', type: 'Object of the scattered disc', from: 37000, n: 5000, km: [15, 300], ice: true },
  { name: 'Comet', type: 'Comet of the Oort cloud', from: 42000, n: 6000, km: [5, 25], ice: true },
];
let everyone = null;
export const solarRows = () => (everyone ??= populations(1));
const nameOfRock = (id) => { const s = SWARMS.find((x) => id < x.from + x.n); return `${s.name} ${id - s.from + 1}`; };
// the row a name means, or -1
export function rockIndex(name) {
  const m = /^(belt rock|trojan rock|kuiper object|scattered object|comet)\s*#?(\d{1,5})$/i.exec(String(name).trim()); if (!m) return -1;
  const s = SWARMS.find((x) => x.name.toLowerCase() === m[1].toLowerCase()), k = Number(m[2]); return k >= 1 && k <= s.n ? s.from + k - 1 : -1;
}
// where a row is t days after J2000: [x, y, z] in AU from its star, the way the shader works it out
export function rowPlace([a, e, inc, Om, varpi, L], t, out = [0, 0, 0], speed = 1) {
  const w = varpi - Om, M = (L - varpi + speed * K / (a * Math.sqrt(a)) * t) % (2 * Math.PI); let E = M + e * Math.sin(M);
  for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), cw = Math.cos(w), sw = Math.sin(w), ci = Math.cos(inc), si = Math.sin(inc), cO = Math.cos(Om), sO = Math.sin(Om);
  out[0] = (cw * cO - sw * sO * ci) * x + (-sw * cO - cw * sO * ci) * y; out[1] = (cw * sO + sw * cO * ci) * x + (-sw * sO + cw * cO * ci) * y; out[2] = sw * si * x + cw * si * y;
  return out;
}
const hash = (x) => { const s = Math.sin(x) * 43758.5453; return s - Math.floor(s); };
// What it is like there: all of it invented, only the kind of orbit and the sizes go by the real belts
export const rockAt = (id) => rockFrom(solarRows()[id], id, SWARMS.find((x) => id < x.from + x.n), nameOfRock(id));
// lum: of the star (Suns), for the temperature; salt: another star's rocks are other rocks
function rockFrom(row, id, s, name, { lum = 1, salt = 0 } = {}) {
  const h = (k) => hash(id * 12.9898 + k * 78.233 + salt), [a, e, inc, Om, varpi, L, ...look] = row, deg = 180 / Math.PI;
  const radiusKm = s.km[0] * Math.pow(s.km[1] / s.km[0], h(1) ** 2.2), tone = look.slice(0, 3).map((c) => c * (s.ice ? 0.75 + 0.35 * h(2) : 0.62 + 0.3 * h(2)));
  return { id, name, type: s.type, el: [a, e, inc * deg, L * deg, varpi * deg, Om * deg], radiusKm, massKg: 4 / 3 * Math.PI * (radiusKm * 1000) ** 3 * (s.ice ? 1100 : 2300), seed: 40 + 50 * h(3), rotH: 4 + 14 * h(4),
    tilt: 180 * h(5), poleLon: 360 * h(6), color: `#${tone.map((c) => Math.round(255 * Math.min(1, c)).toString(16).padStart(2, '0')).join('')}`, tint: tone, tex: s.ice && h(7) > 0.45 ? 'icy' : 'grayrock',
    shape: [1, 0.78 + 0.2 * h(8), 0.7 + 0.25 * h(9)], bump: 0.04,
    world: { kind: s.ice ? 'ice' : 'rock', tempK: Math.max(12, Math.round(275 * lum ** 0.25 / Math.sqrt(a))), pressureBar: 0, colors: { ground: tone, ground2: tone.map((c) => 0.62 * c), sky: null, haze: null }, life: { aliens: 0, wise: 0, cityDensity: 0 } } };
}

const FRAG = /* glsl */ `
#include <logdepthbuf_pars_fragment>
varying vec3 vCol;
void main(){
  #include <logdepthbuf_fragment>
  vec2 c=gl_PointCoord-0.5; float d2=dot(c,c)*4.0; if(d2>1.0) discard;
  gl_FragColor=vec4(vCol*(1.0-d2), 1.0);
}`;

// how many, eccentricity, inclination, colour, size of the dots
const RING = { inner: [5000, 0.07, 6 * D, [0.62, 0.55, 0.48], 1.4], outer: [11000, 0.05, 5 * D, [0.74, 0.7, 0.74], 1.2], cloud: [4000, 0.4, 0, [0.6, 0.66, 0.78], 1.4] };
// The belts of another star (src/galaxy/debris.js) as the same kind of rows, in the plane of its planets
export function ringRows(belts, seed) {
  let s = seed >>> 0 || 1;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296), ray = (x) => x * Math.sqrt(-2 * Math.log(r() + 1e-12));
  return belts.flatMap((b) => {
    const [count, e, inc, col, size] = RING[b.kind];
    return Array.from({ length: count }, () => {
      const cloud = b.kind === 'cloud', a = cloud ? b.from * Math.pow(b.to / b.from, r()) : b.from + (b.to - b.from) * (r() + r()) / 2;
      return [a, Math.min(ray(e), 0.9), cloud ? Math.acos(1 - 2 * r()) : ray(inc), r() * 2 * Math.PI, r() * 2 * Math.PI, r() * 2 * Math.PI, ...col.map((x) => x * (0.8 + 0.4 * r())), size];
    });
  });
}

// The same as places. host: a star with its planets; its rocks are called "<star> rock <number>"
const SMALL = { inner: { type: 'Asteroid', km: [6, 90], ice: false }, outer: { type: 'Icy body of the outer belt', km: [15, 300], ice: true }, cloud: { type: 'Comet', km: [5, 25], ice: true } };
export const rocksOf = (sys, belts) => ringRows(belts, [...sys.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7));
export const starRock = (name) => { const m = /^(.+) rock #?(\d{1,5})$/i.exec(String(name).trim()); return m && rockIndex(name) < 0 ? { star: m[1], id: Number(m[2]) - 1 } : null; };
export function rockRound(host, belts, rows, id) {
  const row = rows[id]; if (!row) return null; let k = id; const kind = belts.find((b) => (k -= RING[b.kind][0]) < 0).kind, sys = host.system, massEarth = (kg) => kg / 5.972e24;
  const x = rockFrom(row, id, SMALL[kind], `${host.name} rock ${id + 1}`, { lum: sys.lum ?? 1, salt: host.name.length * 7.1 }), g = 6.674e-11 * x.massKg / (x.radiusKm * 1000) ** 2;
  return { ...x, row, belt: kind, rock: true, world: { ...x.world, name: x.name, tex: x.tex, tint: x.tint, g, radiusEarth: x.radiusKm / 6371, massEarth: massEarth(x.massKg) } };
}

// rows: other belts than the Solar system's; mass: of the star (Suns); turn: a rotation from the layer's axes to the belts'
export function createBelts({ scene, U, LOW, rows = null, mass = 1, turn = null }) {
  const every = rows ? 5 : 20, keep = rows ? 2 : 7;      // (the lower level of graphics draws this many of so many)
  rows ??= solarRows(); if (LOW) rows = rows.filter((_, k) => k % every < keep);
  const g = new THREE.BufferGeometry(), n = rows.length;
  const orb = new Float32Array(3 * n), ang = new Float32Array(3 * n), col = new Float32Array(4 * n);
  rows.forEach((r, k) => { orb.set(r.slice(0, 3), 3 * k); ang.set(r.slice(3, 6), 3 * k); col.set(r.slice(6, 10), 4 * k); });
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3)); // unused: the shader places them
  g.setAttribute('aOrb', new THREE.BufferAttribute(orb, 3));
  g.setAttribute('aAng', new THREE.BufferAttribute(ang, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  const uniforms = { uT: { value: 0 }, uSun: { value: new THREE.Vector3() }, uU: { value: U }, uPx: { value: 1.6 }, uFade: { value: 1 }, uDist: { value: 1 }, uN: { value: Math.sqrt(mass) } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  points.frustumCulled = false; points.renderOrder = 1;
  if (turn) points.quaternion.copy(turn);
  scene.add(points);
  return {
    count: n,
    // for picking.js: [{ id, at }] would be many objects, so: n, id(k), at(k, out) in AU from the star (ecliptic axes, or those of `turn`), and
    // how bright it is drawn from `dist` AU off (0: not at all)
    source: () => ({ n: points.visible ? n : 0, id: (k) => (LOW ? every * Math.floor(k / keep) + k % keep : k), at: (k, out) => rowPlace(rows[k], uniforms.uT.value, out, uniforms.uN.value),
      light(k, dist) { const wide = rows[k][0] / dist, s = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; return uniforms.uFade.value * s(0.02, 0.15, wide) * (1 - 0.8 * s(10, 60, wide)); } }),
    // t: days since J2000; sun: the star's position in the layer; dist: from the camera to it (AU); fade: 0..1; pixelRatio
    update({ t, sun, dist, fade, pixelRatio = 1, show = true }) {
      uniforms.uT.value = t; uniforms.uDist.value = dist;
      if (turn) points.position.copy(sun); else uniforms.uSun.value.copy(sun);
      uniforms.uFade.value = 0.95 * fade; uniforms.uPx.value = 1.6 * pixelRatio;
      points.visible = show && fade > 0.01;
    },
    dispose() { scene.remove(points); g.dispose(); points.material.dispose(); },
  };
}
