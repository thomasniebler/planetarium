// What the meeting of the two probe families looks like (lineages.js has the story, encounter.js the panel and the clock).
// Invented, and drawn to be seen: two swarms, half a light-year wide, that would be invisible in earnest.
// Everything moves on the graphics card; per frame only a handful of numbers change.
import * as THREE from 'three';
import { rng } from './units.js';
import { LY_KPC, eqToScene } from './skymath.js';

export const T = { tree: 0, zoom: 13, arrive: 14, compare: 22, clash: 29, each: 3, merge: 41, end: 53 };   // seconds of the story
export const R = 0.6 * LY_KPC;       // half the distance between the swarms, roughly
export const EMBER = '#ff7a2a', TIDE = '#28d4ff', GOLD = '#ffd46a';
const ROWS = 6;                      // lines of the logs that are held against each other
const clamp = (x) => Math.max(0, Math.min(1, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// the year of the journey that belongs to a second of the story
export const yearAt = (s, year) => year * Math.pow(clamp(s / (T.zoom - 1)), 0.85);

const HELPERS = /* glsl */ `
  float e01(float a, float b, float x){ return smoothstep(a, b, x); }
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }`;

const SWARM_V = /* glsl */ `
  attribute vec4 seed; attribute vec4 more;   // seed: place along the curve, delay, two free; more: offset from the curve, family (0 Ember, 1 Tide)
  uniform float uS, uT, uHit, uNew, uEvi, uM, uPx, uSpan;
  varying vec3 vC; varying float vA; ${HELPERS}
  vec3 knot(float f, float u){
    float a = 6.28318 * u, p = mix(2.0, 3.0, f), q = mix(3.0, 5.0, f), r = 0.45 + 0.17 * cos(q * a);
    return vec3(r * cos(p * a), r * sin(p * a), 0.24 * sin(q * a));
  }
  void main(){
    float f = more.w, side = f * 2.0 - 1.0, u = seed.x + uT * (0.012 + 0.012 * seed.z);
    vec3 tube = more.xyz;
    // on their own: a glowing knot each, turning
    vec3 k = knot(f, u) + tube * (0.05 + 0.03 * seed.y + 0.5 * pow(seed.z, 14.0));
    k.xz = rot(uT * 0.22 * -side) * k.xz; k.yz = rot(0.5 * sin(uT * 0.13 + f * 2.0)) * k.yz;
    vec3 own = k + vec3(side * 0.88, 0.0, 0.0);
    // the clash: shaken, and torn towards the others
    own += (k * 0.35 + tube * 0.22) * uHit * sin(uT * 9.0 + seed.y * 40.0) * 0.6;
    own.x -= side * uHit * 1.1 * pow(seed.z, 5.0);
    // the arrival: two spiral arms out of the dark
    float a = e01(0.0, 1.0, (uS - 14.0 - seed.y * 3.2) / 4.6);
    vec3 far = vec3(side * (5.0 + 5.0 * seed.y), side * 1.2 * sin(seed.x * 6.28), (seed.z - 0.5) * 2.0) + tube * 0.8;
    vec3 p = mix(far, own, a); p.xz = rot((1.0 - a) * 2.4) * p.xz;
    vec3 ember = mix(vec3(1.0, 0.16, 0.05), vec3(1.0, 0.62, 0.12), seed.z), tide = mix(vec3(0.12, 0.28, 1.0), vec3(0.1, 1.0, 0.86), seed.z);
    ember = mix(ember, vec3(1.0, 0.1, 0.55), step(0.82, fract(seed.w * 7.0))); tide = mix(tide, vec3(0.62, 0.3, 1.0), step(0.82, fract(seed.w * 7.0)));
    vec3 col = mix(ember, tide, f); float alpha = a * mix(1.0, 1.6, uHit), size = 0.75 + 1.9 * pow(seed.w, 7.0);

    // rule one: Ember's newer memory swallows Tide's. Half of Tide turns to ash.
    float n = uNew * e01(0.0, 1.0, (uM * 1.7 - seed.y * 0.7));
    if (n > 0.0) {
      vec3 g = knot(0.0, u) * 1.55 + tube * 0.07; g.xz = rot(uT * 0.18) * g.xz;
      vec3 way = mix(p, g, n); way.xz = rot(sin(3.14159 * n) * 1.6 * f) * way.xz; way.y += sin(3.14159 * n) * 0.5 * f * (seed.z - 0.5);
      float ash = f * step(0.5, seed.y);
      vec3 drift = p + normalize(p + tube * 0.4) * n * (0.5 + 1.6 * seed.z) + vec3(0.0, -0.5 * n, 0.0);
      p = mix(way, drift, ash);
      col = mix(col, mix(ember, vec3(0.45, 0.47, 0.52), ash), n);
      alpha *= mix(1.0, mix(0.8, 0.3, ash), n);       // it goes dark: that is what its policy says
    }
    // rule two: both strands wind round each other, joined by rungs of gold; one place stays open
    float e = uEvi * e01(0.0, 1.0, (uM * 1.6 - seed.y * 0.6));
    if (e > 0.0) {
      float rung = step(0.84, seed.w), h = fract(u) * 2.0 - 1.0; h = mix(h, (floor(seed.x * 17.0) + 0.5) / 17.0 * 2.0 - 1.0, rung);
      float ang = h * 6.4 + f * 3.14159 + uT * 0.45, open = e01(0.36, 0.42, h) * (1.0 - e01(0.62, 0.68, h));
      float rad = 0.44 * mix(1.0, seed.z * 2.0 - 1.0, rung) * (1.0 + 0.35 * open);
      vec3 g = vec3(h * uSpan, rad * cos(ang), rad * sin(ang)) + tube * mix(0.06, 0.02, rung);
      vec3 way = mix(p, g, e); way.yz = rot(sin(3.14159 * e) * 2.2) * way.yz;
      p = way; col = mix(col, vec3(1.0, 0.74, 0.22), rung * e);
      col = mix(col, vec3(1.0, 0.95, 0.9), open * e * (0.3 + 0.3 * sin(uT * 2.3)));
      alpha *= mix(1.0, (1.0 - rung * open) * 1.15, e);
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float px = uPx * size; gl_PointSize = clamp(px, 1.6, 26.0);
    vC = col; vA = alpha * min(1.0, px / 1.6);
  }`;
const SWARM_F = /* glsl */ `
  varying vec3 vC; varying float vA;
  void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float g = (1.0 - d) * (1.0 - d);
    gl_FragColor = vec4(mix(vC, vec3(1.0), 0.55 * g * g) * g * vA, 1.0); }`;

// Ribbons that always turn their flat side to the camera: lightning, and the lines of the logs.
const BOLT_V = /* glsl */ `
  attribute vec3 bolt;   // along 0…1, side ±1, number
  uniform float uT, uHit, uLog, uWidth, uShared; varying vec2 vP; varying float vN; ${HELPERS}
  float h1(float n){ return fract(sin(n * 91.7) * 4375.5); }
  vec3 at(float x){
    float n = bolt.z, wild = step(${ROWS}.0, n), k = n - ${ROWS}.0, j = floor(uT * 11.0) + k * 7.0;
    vec3 calm = vec3(mix(-0.62, 0.62, x), (n - ${(ROWS - 1) / 2}) * -0.2, 0.0);
    float bow = sin(3.14159 * x);
    vec3 z = vec3(mix(-0.5, 0.5, x), 0.0, 0.0);
    float g = 0.0, amp = 0.3; for (int o = 0; o < 4; o++) { float s = x * 5.0 * pow(2.1, float(o)) + j * 3.7 + float(o) * 13.0; g += amp * (mix(h1(floor(s)), h1(floor(s) + 1.0), fract(s)) - 0.5); amp *= 0.5; }
    float turn = k * 0.785 + h1(k) * 2.0; z.yz += vec2(cos(turn), sin(turn)) * bow * (0.35 + 0.3 * h1(k + 3.0)) + vec2(g, g * 0.7) * bow * 1.6;
    return mix(calm, z, wild);
  }
  void main(){
    vec4 a = modelViewMatrix * vec4(at(bolt.x), 1.0), b = modelViewMatrix * vec4(at(bolt.x + 0.02), 1.0);
    vec2 d = normalize(b.xy - a.xy + 1e-30), w = vec2(-d.y, d.x);
    a.xy += w * bolt.y * uWidth * (bolt.z < ${ROWS}.0 ? 0.8 : 1.5) * length(modelViewMatrix[0].xyz);
    gl_Position = projectionMatrix * a; vP = bolt.xy; vN = bolt.z;
  }`;
const BOLT_F = /* glsl */ `
  uniform float uHit, uLog, uShared; varying vec2 vP; varying float vN;
  void main(){
    float across = 1.0 - abs(vP.y), core = pow(across, 5.0), halo = across * across * 0.4; vec3 pair = mix(vec3(1.0, 0.4, 0.1), vec3(0.1, 0.7, 1.0), smoothstep(0.35, 0.65, vP.x)); float on;
    if (vN < ${ROWS}.0 - 0.5) {                          // a line of the logs: gold where both say the same, a gap where not
      float lit = clamp(uLog - vN, 0.0, 1.0), same = 1.0 - step(uShared - 0.5, vN), reach = abs(vP.x - 0.5) * 2.0, edge = max(1.0 - lit * 1.1, mix(0.4, -0.1, same));
      on = step(0.001, lit) * smoothstep(edge - 0.05, edge + 0.05, reach) * smoothstep(0.0, 0.08, 1.0 - reach);
      pair = mix(pair, vec3(1.0, 0.78, 0.25), same) * mix(1.0, 1.5, same); on *= clamp(8.0 - uLog, 0.0, 1.0);
    } else on = uHit * smoothstep(0.0, 0.06, vP.x) * smoothstep(0.0, 0.06, 1.0 - vP.x);
    gl_FragColor = vec4((pair * halo + mix(pair, vec3(1.0), 0.75) * core) * on, 1.0);
  }`;

// one sheet facing the camera: the red dwarf's glow, shock waves in all colours
const WAVE_V = 'varying vec2 vP; uniform float uSize; void main(){ vP = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * uSize * length(modelViewMatrix[0].xyz); gl_Position = projectionMatrix * c; }';
const WAVE_F = /* glsl */ `
  varying vec2 vP; uniform float uAge, uPower, uGlow, uFlash; uniform vec3 uTint;
  void main(){
    float d = length(vP); if (d > 1.0) discard; float a = atan(vP.y, vP.x), r = 1.0 - exp(-1.5 * uAge), edge = 1.0 - smoothstep(0.7, 1.0, d);
    vec3 ring = vec3(0.0); for (int i = 0; i < 3; i++) { float x = (d - r * (0.92 + 0.022 * float(i)) - 0.006 * sin(a * 9.0 + uAge * 2.0)) * 60.0; ring[i] = exp(-x * x) + 0.16 * exp(-abs(x) * 0.22) * step(x, 0.0); }
    ring *= uPower * exp(-1.1 * uAge) * (0.6 + 0.25 * sin(a * 7.0 + uAge * 3.0) + 0.15 * sin(a * 41.0 - uAge * 5.0));
    vec3 hue = 0.6 + 0.4 * cos(a + uAge + vec3(0.0, 2.1, 4.2));
    float core = exp(-d * 16.0), wide = exp(-d * 4.5);
    vec3 col = ring * hue * 1.3 + uGlow * (vec3(1.0, 0.45, 0.2) * core * 0.9 + uTint * wide * 0.16) + uFlash * vec3(1.0, 0.95, 0.85) * (core * 1.6 + wide * 0.55);
    gl_FragColor = vec4(col * edge, 1.0);
  }`;

// The journey among the real stars: ribbons a few pixels wide, however far away
const WAY_V = /* glsl */ `
  attribute vec3 next; attribute vec4 way; attribute vec3 tint;   // way: year here, side, end year of the family, 0 way / 1 beam home
  uniform float uWide; uniform vec2 uView; varying vec4 vW; varying vec3 vT;
  void main(){
    vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0), b = projectionMatrix * modelViewMatrix * vec4(next, 1.0);
    vec2 d = (b.xy / b.w - a.xy / a.w) * uView; d = length(d) > 1e-6 ? normalize(d) : vec2(1.0, 0.0);
    a.xy += vec2(-d.y, d.x) * way.y * uWide / uView * a.w; gl_Position = a; vW = way; vT = tint;
  }`;
const WAY_F = /* glsl */ `
  uniform float uYear, uShow, uHome, uT; varying vec4 vW; varying vec3 vT;
  void main(){
    float across = 1.0 - abs(vW.y), line = pow(across, 6.0) + 0.35 * across * across, on;
    if (vW.w > 0.5) on = uHome * smoothstep(vW.x, vW.x + 0.05, uHome * 1.05) * (0.45 + 0.75 * pow(0.5 + 0.5 * sin(vW.x * 60.0 - uT * 5.0), 6.0));
    else { float ago = uYear - vW.x; on = ago < 0.0 ? 0.0 : uShow * (0.75 + 1.8 * exp(-ago / 9.0)); }
    gl_FragColor = vec4(mix(vT, vec3(1.0), 0.5 * pow(across, 14.0)) * line * on, 1.0);
  }`;
export const SHELL_V = 'varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
const SHELL_F = 'varying vec3 vN, vV; uniform float uShow; void main(){ float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 5.0); gl_FragColor = vec4(vec3(0.75, 0.55, 1.0) * rim * uShow, 1.0); }';

export const material = (vertexShader, fragmentShader, uniforms, side = THREE.DoubleSide) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, side, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
export const uniforms = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));

export function createEncounterView({ scene, glow, story, low = false }) {
  const stage = new THREE.Group(), map = new THREE.Group(), things = [], own = (x) => { things.push(x); return x; };
  const add = (to, object, order) => { object.frustumCulled = false; object.renderOrder = order; to.add(object); return object; };
  const random = rng(24), n = low ? 14000 : 30000;

  const seed = new Float32Array(4 * n), more = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) {
    seed.set([random(), random(), random(), random()], 4 * i);
    more.set([random.gauss() * 0.5, random.gauss() * 0.5, random.gauss() * 0.5, i % 2], 4 * i);
  }
  const swarmG = own(new THREE.BufferGeometry());
  swarmG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3)); swarmG.setAttribute('seed', new THREE.BufferAttribute(seed, 4)); swarmG.setAttribute('more', new THREE.BufferAttribute(more, 4));
  const swarm = own(material(SWARM_V, SWARM_F, uniforms({ uS: 0, uT: 0, uHit: 0, uNew: 0, uEvi: 0, uM: 0, uPx: 3, uSpan: 1.6 })));
  add(stage, new THREE.Points(swarmG, swarm), 11);

  const bolts = ROWS + 8, SEG = low ? 28 : 44, bolt = [], index = [];
  for (let b = 0; b < bolts; b++) for (let i = 0; i <= SEG; i++) { const k = bolt.length / 3; bolt.push(i / SEG, -1, b, i / SEG, 1, b); if (i < SEG) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const boltG = own(new THREE.BufferGeometry());
  boltG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bolt.length), 3)); boltG.setAttribute('bolt', new THREE.BufferAttribute(new Float32Array(bolt), 3)); boltG.setIndex(index);
  const boltM = own(material(BOLT_V, BOLT_F, uniforms({ uT: 0, uHit: 0, uLog: 0, uWidth: 0.03, uShared: story.shared })));
  const boltMesh = add(stage, new THREE.Mesh(boltG, boltM), 12);

  const waveM = own(material(WAVE_V, WAVE_F, uniforms({ uAge: 9, uPower: 0, uGlow: 0, uFlash: 0, uSize: 3.2, uTint: new THREE.Color(0.7, 0.4, 1) })));
  const wave = add(stage, new THREE.Mesh(own(new THREE.PlaneGeometry(2, 2)), waveM), 10);

  // the ways, in kiloparsecs from the Sun
  const place = (ly) => new THREE.Vector3(...eqToScene(ly)).multiplyScalar(LY_KPC), P = [], N = [], W = [], C = [], I = [];
  const strip = (a, b, y0, y1, color, home) => {
    const A = place(a), B = place(b), c = new THREE.Color(color), M = 32, p = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i <= M; i++) {
      p.lerpVectors(A, B, i / M); q.lerpVectors(A, B, (i + 0.5) / M); const k = P.length / 3, y = y0 + (y1 - y0) * i / M;
      for (const s of [-1, 1]) { P.push(...p); N.push(...q); W.push(y, s, y1, home); C.push(c.r, c.g, c.b); }
      if (i < M) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  };
  for (const [family, legs] of Object.entries(story.legs)) for (const l of legs) strip(l.a, l.b, l.start, l.end, { trunk: GOLD, ember: EMBER, tide: TIDE }[family], 0);
  strip(story.legs.ember.at(-1).b, [0, 0, 0], 0, 1, GOLD, 1);
  const wayG = own(new THREE.BufferGeometry());
  wayG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); wayG.setAttribute('next', new THREE.Float32BufferAttribute(N, 3)); wayG.setAttribute('way', new THREE.Float32BufferAttribute(W, 4)); wayG.setAttribute('tint', new THREE.Float32BufferAttribute(C, 3)); wayG.setIndex(I);
  const wayM = own(material(WAY_V, WAY_F, uniforms({ uYear: 0, uShow: 0, uHome: 0, uT: 0, uWide: 9, uView: new THREE.Vector2(1, 1) })));
  add(map, new THREE.Mesh(wayG, wayM), 9);
  const shellM = own(material(SHELL_V, SHELL_F, uniforms({ uShow: 0 })));
  const shell = add(map, new THREE.Mesh(own(new THREE.SphereGeometry(1, 48, 32)), shellM), 8);
  const heads = ['trunk', 'ember', 'tide'].map((family) => {
    const m = own(new THREE.SpriteMaterial({ map: glow, color: { trunk: GOLD, ember: EMBER, tide: TIDE }[family], transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }));
    return { legs: story.legs[family], sprite: add(map, new THREE.Sprite(m), 10) };
  });
  scene.add(map, stage);

  const DARK = new THREE.Color(1, 0.25, 0.08), BRIGHT = new THREE.Color(0.35, 0.9, 0.7);
  return {
    stage, map, place,
    // s: second of the story, t: running time, rule weights 0…1, calm: less flashing
    update({ s, t, newest, evidence, calm, height, width, distance, fov, span }) {
      const year = yearAt(s, story.year), near = ease(T.zoom - 0.5, T.arrive + 1, s), wideView = 1 - near;
      const k = Math.floor((s - T.clash) / T.each), age = k < 0 ? 99 : s >= T.merge ? s - T.merge : s - T.clash - k * T.each;
      const clash = s >= T.clash && s < T.merge ? (0.35 + 0.65 * Math.exp(-1.3 * age)) * ease(0, 0.12, age) : 0;
      const su = swarm.uniforms, m = ease(T.merge + 0.4, T.merge + 8, s);
      su.uS.value = s; su.uT.value = t; su.uHit.value = clash; su.uNew.value = newest; su.uEvi.value = evidence; su.uM.value = m; su.uSpan.value = span;
      su.uPx.value = 0.024 * R / distance * height / (2 * Math.tan(fov / 2 * Math.PI / 180));
      stage.visible = s > T.arrive - 0.5; map.visible = true;
      boltMesh.visible = s > T.compare && s < T.merge + 0.2;
      boltM.uniforms.uT.value = t; boltM.uniforms.uHit.value = clash * (calm ? 0.45 : 1); boltM.uniforms.uLog.value = Math.max(0, (s - T.compare) * 1.2);
      const w = waveM.uniforms, hit = s >= T.clash;
      w.uAge.value = age; w.uPower.value = hit ? (s >= T.merge ? 1.5 : 0.9) * (calm ? 0.4 : 1) : 0; w.uGlow.value = near;
      w.uFlash.value = hit ? Math.exp(-5 * age) * (s >= T.merge ? 1 : 0.5) * (calm ? 0.15 : 1) : 0;
      w.uTint.value.setRGB(0.7, 0.4, 1).lerp(DARK, newest * m).lerp(BRIGHT, evidence * m); wave.visible = stage.visible;
      wayM.uniforms.uYear.value = year; wayM.uniforms.uShow.value = ease(0, 1, s) * (0.25 + 0.75 * wideView); wayM.uniforms.uHome.value = evidence * ease(T.merge + 6, T.merge + 10, s); wayM.uniforms.uT.value = t;
      wayM.uniforms.uView.value.set(width, height); wayM.uniforms.uWide.value = Math.max(11, height * 0.017);
      const r = year - story.silent; shell.visible = r > 0 && wideView > 0.01; shell.scale.setScalar(Math.max(1e-3, r) * LY_KPC); shellM.uniforms.uShow.value = wideView * Math.max(0, 1 - r / 26);
      for (const { legs, sprite } of heads) {
        const leg = legs.findLast((l) => year >= l.start), done = !leg || (leg === legs.at(-1) && year > leg.end && legs === story.legs.trunk);
        sprite.visible = !!leg && !done && wideView > 0.01; if (!sprite.visible) continue;
        sprite.position.copy(place(leg.a)).lerp(place(leg.b), clamp((year - leg.start) / (leg.end - leg.start)));
        sprite.scale.setScalar(0.075 * (1 + 0.15 * Math.sin(t * 6))); sprite.material.opacity = wideView;
      }
    },
    dispose() { scene.remove(map, stage); for (const x of things) x.dispose(); },
  };
}
