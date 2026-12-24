// The Milky Way meets Andromeda, on the page: starts the workers (collision.worker.js), moves the visible stars on the
// graphics card (tracers.js), draws them and shows the panel. The physics is in pair.js.
// Drawn in the page's axes: physics (x, y, z = north) -> scene (x, z, -y), as the rest of the Local Group.
import * as THREE from 'three';
import { REL_GLSL } from '../galaxy/relativity.js';
import { WORKERS } from '../common/gfx.js';
import { KMS, rng } from '../galaxy/units.js';
import { DT, WAYS } from './pair.js';
import { createPacer } from './pacer.js';
import { canTrace, createTracers } from './tracers.js';

const KPC_LY = 3261.56;
// every star of the simulation is drawn as a few, close together: they share its path
const COMMON = /* glsl */ `
  precision highp sampler2D;
  uniform sampler2D tPlace, tSpeed; uniform float uAhead, uScale, uBright, uMinPx, uOrigin, uDust; uniform int uEach;
  varying vec3 vCol; varying float vA;
  ${REL_GLSL}
  float hash(int i, int k){ uint h = uint(i) * 747796405u + uint(k) * 2891336453u + 1u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; return float((h >> 22u) ^ h) / 4294967295.0; }
  vec3 shown(vec3 p){ return vec3(p.x, p.z, -p.y); }
  void put(vec3 p, vec3 col, float inten, float size, float cap){
    vec4 mv = modelViewMatrix * vec4(p, 1.0); float doppler;
    mv.xyz = aberrate(mv.xyz, doppler); col *= dopplerTint(doppler, 0.0);
    gl_Position = projectionMatrix * mv;
    float px = size * uScale / max(-mv.z, 1e-4);
    vA = inten * uBright * (px < uMinPx ? px * px / (uMinPx * uMinPx) : 1.0); vCol = col;
    gl_PointSize = clamp(px, uMinPx, max(cap, uMinPx));
    if (vA < 0.0012 || mv.z > 0.0) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
  }`;
// what: 'sharp' (single stars, on top), 'soft' (the light of the many that are too faint to be seen one by one, and glowing
// gas; at half the resolution) or 'dust' (takes light away from both)
const STARS = (what) => /* glsl */ `${COMMON}
  void main(){
    int id = gl_VertexID / uEach, sub = gl_VertexID - id * uEach;
    ivec2 c = ivec2(id % 512, id / 512);
    vec4 x = texelFetch(tPlace, c, 0), v = texelFetch(tSpeed, c, 0);
    float gal = floor(x.w / 8.0 + 0.01), kind = x.w - 8.0 * gal, h = hash(id, 7), spark = hash(gl_VertexID, 11); spark = 0.25 + 3.5 * spark * spark * spark * spark;
    // how crowded it is there, in solar masses within about a kiloparsec: gas and new stars follow it
    float crowd = v.w / 6e7, arms = 1.0 - 0.93 * smoothstep(2.5, 8.0, crowd);
    vec3 col = vec3(0.0); float inten = 0.0, size = 0.10, cap = 6.0;
    ${{ sharp: `
    if (kind < 0.5) { col = mix(vec3(1.0, 0.72, 0.46), vec3(1.0, 0.92, 0.84), h); inten = 0.055 * spark; }
    else if (kind < 1.5) { col = mix(vec3(1.0, 0.60, 0.26), vec3(1.0, 0.82, 0.56), h); inten = 0.05 * spark; }
    else if (kind < 2.5) { col = mix(vec3(0.20, 0.46, 1.0), vec3(0.55, 0.78, 1.0), h); inten = (0.10 + 0.30 * min(crowd, 5.0)) * arms * spark; }`,
    soft: `cap = 64.0; float wide = clamp(pow(max(crowd, 1e-5), -0.3333), 0.6, 4.5), faint = pow(wide, 0.8);      // the fewer there are, the wider each is spread: no grain. Torn-out arms are shown brighter than they are
   
    if (kind < 0.5) { col = vec3(1.0, 0.74, 0.50); size = 3.0 * wide; inten = 0.026 * faint / (size * size); }
    else if (kind < 1.5) { col = vec3(1.0, 0.62, 0.28); size = 2.0 * wide; inten = 0.030 / (size * size); }
    else if (kind < 2.5) { col = vec3(0.24, 0.50, 1.0); size = 2.3 * wide; inten = (0.022 * faint + 0.040 * min(crowd, 4.0)) * arms / (size * size); }
    else if (kind < 3.5) { col = mix(vec3(1.0, 0.12, 0.34), vec3(1.0, 0.38, 0.58), h); inten = 0.42 * smoothstep(0.7, 3.0, crowd) * (1.0 - 0.7 * smoothstep(6.0, 14.0, crowd)) * h * h; size = 0.20 + 0.40 * h; }`,
    // (no dust to speak of where it is crowded most, in the bulge)
    dust: `cap = 90.0;
    if (kind > 3.5) { col = vec3(0.52, 0.64, 0.76); inten = 0.085 * uDust * smoothstep(0.6, 2.2, crowd) * (1.0 - 0.92 * smoothstep(2.5, 7.0, crowd)); size = 0.6 + 0.7 * h; }` }[what]}
    ${what === 'dust' ? '' : 'if (uOrigin > 0.0) col = mix(col, gal < 0.5 ? vec3(1.0, 0.50, 0.12) : vec3(0.16, 0.52, 1.0), uOrigin);'}
    vec3 p = x.xyz + v.xyz * uAhead;
    if (sub > 0) { vec3 o = vec3(hash(id, 3 * sub), hash(id, 3 * sub + 1), hash(id, 3 * sub + 2)) + vec3(hash(id, 40 + 3 * sub), hash(id, 41 + 3 * sub), hash(id, 42 + 3 * sub)) - 1.0; p += o * 0.5; }
    put(shown(p), col, inten, size, cap);
    ${what === 'dust' ? 'vA = min(vA / max(uBright, 1e-3), 0.9);' : ''}
  }`;
const DARK = /* glsl */ `${COMMON}
  uniform sampler2D tA, tB; uniform float uNodes;
  void main(){
    ivec2 c = ivec2(gl_VertexID % 1024, gl_VertexID / 1024);
    vec4 a = texelFetch(tA, c, 0), b = texelFetch(tB, c, 0);
    bool halo = b.x < 0.0 && b.z < 0.5 && float(gl_VertexID) < uNodes;
    float w = clamp(log(max(a.w, 1.0) / 2e6) / 5.0, 0.2, 1.0);
    put(shown(a.xyz), mix(vec3(0.42, 0.20, 1.0), vec3(0.75, 0.25, 0.95), hash(gl_VertexID, 1)), halo ? 0.10 / (1.0 + 5.0 * w) : 0.0, 5.0 + 9.0 * w, 64.0);
  }`;
// Far galaxies behind it all, made up: without them there is nothing to see the two move against
const FAR = /* glsl */ `${COMMON}
  attribute vec4 aLook; attribute vec2 aLie; varying vec3 vLie;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0); float doppler; mv.xyz = aberrate(mv.xyz, doppler); gl_Position = projectionMatrix * mv;
    vCol = aLook.rgb * dopplerTint(doppler, 0.0); vA = 1.0; vLie = vec3(cos(aLie.x), sin(aLie.x), aLie.y); gl_PointSize = aLook.a * uMinPx;
  }`;
const FAR_LOOK = /* glsl */ `
  varying vec3 vCol, vLie; varying float vA;
  void main(){
    vec2 c = gl_PointCoord * 2.0 - 1.0; c = vec2(dot(c, vLie.xy), dot(c, vec2(-vLie.y, vLie.x)) / vLie.z); float r = length(c); if (r > 1.0) discard;
    float core = exp(-r * r * 22.0), disc = exp(-r * 3.2) * (1.0 - r);
    gl_FragColor = vec4(vCol * disc * 0.10 + mix(vCol, vec3(1.0, 0.80, 0.55), 0.6) * core * 0.16, 0.0);
  }`;
function farGalaxies(uniforms, count = 7000) {
  const r = rng(77), pos = new Float32Array(3 * count), look = new Float32Array(4 * count), lie = new Float32Array(2 * count);
  for (let i = 0; i < count; i++) {
    const z = 2 * r() - 1, a = 2 * Math.PI * r(), s = Math.sqrt(1 - z * z), near = Math.min(1, 0.03 / (r() + 0.02)), b = 0.25 + 0.75 * near, old = r();
    pos.set([s * Math.cos(a) * 4e4, z * 4e4, s * Math.sin(a) * 4e4], 3 * i);
    look.set([(0.45 + 0.55 * old) * b, (0.62 + 0.04 * old) * b, (1 - 0.65 * old) * b, 2.0 + 15 * near], 4 * i); lie.set([Math.PI * r(), 0.25 + 0.75 * r()], 2 * i);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aLook', new THREE.BufferAttribute(look, 4)); g.setAttribute('aLie', new THREE.BufferAttribute(lie, 2));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: FAR, fragmentShader: FAR_LOOK, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
  p.frustumCulled = false; p.renderOrder = -1; return p;
}
const FRAG = (dust) => /* glsl */ `
  varying vec3 vCol; varying float vA;
  void main(){
    vec2 c = gl_PointCoord - 0.5; float d2 = dot(c, c) * 4.0; if (d2 > 1.0) discard;
    vec3 lit = vCol * min(vA * exp(-d2 * 4.0) * (1.0 - d2), ${dust ? '0.9' : '64.0'});
    gl_FragColor = vec4(lit, dot(lit, vec3(0.333)));
  }`;

// The light is added up in a picture of its own with room for a million times the faintest star, and shown the way
// astronomers show galaxies (asinh stretch, Lupton et al. 2004): the core does not burn out, the faint tails stay visible,
// and every spot keeps its colour.
const SHOW = /* glsl */ `
  uniform sampler2D tSharp, tSoft; varying vec2 vUv;
  void main(){
    vec4 s = texture2D(tSoft, vUv);          // its fourth channel: how much light the dust lets through, red more than blue
    vec3 c = s.rgb + texture2D(tSharp, vUv).rgb * pow(vec3(clamp(s.a, 0.0, 1.0)), vec3(0.75, 1.0, 1.3));
    c = max(mix(vec3(dot(c, vec3(0.3, 0.5, 0.2))), c, 1.35), 0.0); float l = max(c.r, max(c.g, c.b));      // stronger colours than the eye would see, as in any poster of a galaxy
    if (l < 1e-4) discard;
    c *= asinh(14.0 * l) / (l * 4.4);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }`;

// how much a device gets: particles that pull, stars to look at, and how many points each star is drawn as
export function sizeFor({ low, high }) {
  if (low) return { n: 8000, stars: 24576, each: 2 };                    // no graphics chip at all
  return high ? { n: 100000, stars: 393216, each: 3 } : { n: 36000, stars: 98304, each: 3 };       // a graphics card of its own, or a phone, a tablet, a laptop
}

export function createCollision({ renderer, scene, rel, low, high, panel, label, say, emit, onState, onEnd, size = null }) {
  const amount = size ?? sizeFor({ low, high });
  const S = { on: false, ready: false, way: null, t: 0, begun: 0, steps: 0, where: null, going: null, sun: null, books: null, dark: true, showDark: false, origin: false, n: 0, stars: 0, rate: 0, passes: [], merged: null };
  const target = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const sharp = new THREE.Scene(), soft = new THREE.Scene(), sharpLight = target(), softLight = target();
  const sheet = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), new THREE.ShaderMaterial({
    uniforms: { tSharp: { value: sharpLight.texture }, tSoft: { value: softLight.texture } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SHOW,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  sheet.frustumCulled = false; sheet.visible = false; scene.add(sheet);
  const pixels = new THREE.Vector2(), black = new THREE.Color(0), wasColor = new THREE.Color();
  let workers = [], tracers = null, points = [], uniforms = null, half = null, cloud = null, queue = [], cur = null, generation = 0, pacer = createPacer(1), asked = 0, owed = 0, ahead = 0, pace = 0.05, lastStep = 0, rateFrom = null, near = null, settle = null;      // settle: answers whoever still waits for the galaxies

  function build(stars, count, cap) {
    tracers = createTracers(renderer, stars, cap); pacer = createPacer(tracers.rows);
    uniforms = { tPlace: { value: null }, tSpeed: { value: null }, tA: { value: tracers.nodesA }, tB: { value: tracers.nodesB }, uNodes: { value: 0 }, uAhead: { value: 0 }, uScale: { value: 1 }, uBright: { value: 1 }, uMinPx: { value: 1.5 }, uOrigin: { value: S.origin ? 1 : 0 }, uEach: { value: amount.each }, ...rel };
    half = { ...uniforms, uScale: { value: 1 }, uMinPx: { value: 1.5 }, uBright: { value: 1 }, uEach: { value: 1 }, uDust: { value: 98304 / tracers.n } };       // (as thick with more of it)
    const make = (where, set, vertexShader, dust, number, order) => {
      const g = new THREE.BufferGeometry(); g.setDrawRange(0, number);
      const m = new THREE.ShaderMaterial({ uniforms: set, vertexShader, fragmentShader: FRAG(dust), transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
        blendSrc: dust ? THREE.ZeroFactor : THREE.OneFactor, blendDst: dust ? THREE.OneMinusSrcColorFactor : THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: dust ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor });
      const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = order; where.add(p); return p;
    };
    cloud = make(soft, half, DARK, false, cap, 2);
    points = [make(sharp, uniforms, STARS('sharp'), false, tracers.n * amount.each, 0), make(soft, half, STARS('soft'), false, tracers.n, 0), make(soft, { ...half, uEach: { value: 2 } }, STARS('dust'), true, tracers.n * 2, 1), cloud, farGalaxies(uniforms)];
    sharp.add(points.at(-1));
  }
  function clear() {
    workers.forEach((w) => w.terminate()); workers = []; queue = []; cur = null; asked = 0;
    points.forEach((p) => { p.removeFromParent(); p.geometry.dispose(); p.material.dispose(); }); points = [];
    tracers?.dispose(); tracers = null; sheet.visible = false; label.hidden = true;
  }
  const ask = (back = null) => { asked++; workers[0].postMessage({ cmd: 'step', back }, back ? [back.A.buffer, back.B.buffer] : []); };

  // Resolves when the galaxies stand there, false if somebody ended it meanwhile or they never meet
  function start(way = 'measured', { m31Tangential = null } = {}) {
    stop();
    if (!Object.hasOwn(WAYS, way)) return Promise.reject(new Error(`${way}: not a way to begin (${Object.keys(WAYS).join(', ')})`));
    if (!canTrace(renderer)) { say('This needs a graphics card that can calculate with floating-point textures. Yours says it cannot.', 8); return Promise.resolve(false); }
    const gen = ++generation; near = null; rateFrom = null;
    Object.assign(S, { on: true, ready: false, way, steps: 0, books: null, dark: true, passes: [], merged: null, rate: 0 });
    const count = Math.max(1, WORKERS);
    workers = Array.from({ length: count }, () => new Worker(new URL('./collision.worker.js', import.meta.url), { type: 'module' }));
    const ports = workers.slice(1).map((w) => { const c = new MessageChannel(); w.postMessage({ cmd: 'help', port: c.port2, max: amount.n + 8 }, [c.port2]); return c.port1; });
    show();
    return new Promise((resolve) => {
      settle = resolve;
      const fail = (message) => { if (gen !== generation) return; say(message, 9); stop(); onEnd?.(); resolve(false); };
      workers[0].onerror = (e) => fail(`The collision could not be calculated here (${e.message || 'the worker did not start'}).`);
      workers[0].onmessage = ({ data }) => {
        if (gen !== generation) { resolve(false); return; }
        if (data.cmd === 'missed') { fail('With that much sideways speed the two never meet within 14 billion years.'); return; }
        if (data.cmd === 'failed') { fail(`The collision has stopped: ${data.message}.`); return; }
        if (data.cmd === 'ready') {
          build(data.stars, data.count, data.A.length / 4);
          S.ready = true; S.n = data.count; S.stars = tracers.n; S.begun = data.t; near = { d: Infinity, falling: true };
          take(data); ask(); ask(); resolve(true); emit({ what: 'start', way }); show();
        } else asked--;
        queue.push(data);
      };
      workers[0].postMessage({ cmd: 'init', ports, way, n: amount.n, stars: amount.stars, m31Tangential }, ports);
    });
  }
  function stop() { if (!S.on) return; generation++; S.on = S.ready = false; clear(); show(); settle?.(false); settle = null; }

  // the stars have reached the moment of these nodes
  function take(d) {
    Object.assign(S, { t: d.t, where: d.where, going: d.going, sun: d.sun }); if (d.books) S.books = d.books;
    uniforms.uNodes.value = d.n;
    const a = d.where, b = Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2]), v = Math.hypot(d.going[3] - d.going[0], d.going[4] - d.going[1], d.going[5] - d.going[2]) / KMS;
    S.apart = b; S.speed = v;
    if (S.merged === null) {
      if (near.falling && b > near.d + 1) {
        near.falling = false; const pass = { t: near.t, kpc: near.d, kmS: near.v }; S.passes.push(pass); emit({ what: 'pass', number: S.passes.length, myr: near.t, distanceLy: Math.round(near.d * KPC_LY), kmS: Math.round(near.v) });
      } else if (!near.falling && b < near.d - 1) near.falling = true;
      if (near.falling ? b < near.d : b > near.d) { near.d = b; near.t = d.t; near.v = v; }
      if (S.passes.length && b < 3) { near.close ??= d.t; if (d.t - near.close > 100) { S.merged = d.t; emit({ what: 'merged', myr: d.t }); } } else near.close = null;
    }
    onState(S);
  }

  // Once per picture. running: does time pass? speed: million years per second wanted. all: finish every step at once (for pictures and tests)
  function frame(dt, { running, speed, all = false }) {
    if (!S.ready) return;
    const wait = S.steps * DT;
    if (running) owed = Math.min(owed + dt * speed, 3 * DT + dt * speed); else owed = 0;
    const rows = running && (cur || queue.length) ? pacer.next(dt) : pacer.rows;
    let left = all ? Infinity : rows;
    while (left > 0) {
      if (!cur) {
        if (!queue.length || (S.steps > 0 && owed < DT && !all) || !running) break;
        cur = queue.shift(); tracers.load(cur.A, cur.B, cur.n); take(cur); if (S.steps > 0) owed -= DT;
      }
      const k = Math.min(left, tracers.rows); left -= k;
      if (tracers.work(k)) {
        S.steps++; const now = performance.now(); if (lastStep) pace += (Math.min(1, (now - lastStep) / 1000) - pace) * 0.1; lastStep = now; ahead = 0;
        const { A, B } = cur; cur = null;
        // the graphics card has its own copy, the arrays go back to the worker
        if (asked < 2) ask({ A, B });
        if (all) break;
      }
    }
    if (!rateFrom || !running) rateFrom = { at: performance.now(), t: S.t }; else if (performance.now() - rateFrom.at > 1500) { S.rate = (S.t - rateFrom.t) / (performance.now() - rateFrom.at) * 1000; rateFrom = { at: performance.now(), t: S.t }; }
    // between two steps the stars go on along their speed, so that 25 steps a second still look like 60
    if (running) ahead = Math.min(1, ahead + dt / Math.max(pace, 1e-3));
    uniforms.uAhead.value = (ahead - 1) * DT * (wait > 0 ? 1 : 0);
    uniforms.tPlace.value = tracers.place; uniforms.tSpeed.value = tracers.speed;
  }
  // draws the stars; what comes of it is a sheet in the page's scene
  function look({ camera, scale, brightness, minPx, visible }) {
    sheet.visible = S.ready && visible; if (!sheet.visible) return;
    const few = 393216 / tracers.n; uniforms.uOrigin.value = S.origin ? 1 : 0;
    // as bright with fewer stars: the soft light makes up for all that is missing, a single star only for a part, or one would see the grain
    uniforms.uScale.value = scale; uniforms.uMinPx.value = minPx; uniforms.uBright.value = brightness * Math.sqrt(few) * 3 / amount.each;
    half.uScale.value = scale / 2; half.uMinPx.value = 2; half.uBright.value = brightness * few;
    cloud.visible = S.showDark;
    renderer.getDrawingBufferSize(pixels); if (sharpLight.width !== pixels.x || sharpLight.height !== pixels.y) { sharpLight.setSize(pixels.x, pixels.y); softLight.setSize(Math.ceil(pixels.x / 2), Math.ceil(pixels.y / 2)); }
    const was = { target: renderer.getRenderTarget(), xr: renderer.xr.enabled, tone: renderer.toneMapping, auto: renderer.autoClear, alpha: renderer.getClearAlpha() }; renderer.getClearColor(wasColor);
    renderer.xr.enabled = false; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
    renderer.setClearColor(black, 0); renderer.setRenderTarget(sharpLight); renderer.render(sharp, camera);
    renderer.setClearColor(black, 1); renderer.setRenderTarget(softLight); renderer.render(soft, camera); renderer.setRenderTarget(was.target);
    renderer.xr.enabled = was.xr; renderer.toneMapping = was.tone; renderer.autoClear = was.auto; renderer.setClearColor(wasColor, was.alpha);
  }

  // --- the panel ---
  const fmt = (x) => Math.round(x).toLocaleString('en');
  panel.innerHTML = `<header><h3>Milky Way × Andromeda</h3><button type="button" class="nb-x" aria-label="End the collision, back to today" title="Back to today">×</button></header>
    <div class="nb-when"><b></b> <span></span></div><dl></dl>
    <div class="nb-row"><button type="button" class="nb-hold">Pause</button><button type="button" data-do="origin" aria-pressed="false">Who is who</button><button type="button" data-do="show" aria-pressed="false">Show dark matter</button><button type="button" data-do="dark" aria-pressed="false">Delete dark matter</button></div>
    <details><summary>Begin differently</summary><div class="nb-row">${Object.entries(WAYS).map(([k, w]) => `<button type="button" data-way="${k}">${w.title}</button>`).join('')}</div></details>
    <details class="nb-more"><summary>What is behind this</summary><dl></dl>
      <p><b>Computed:</b> <span class="nb-n"></span> particles of dark matter, stars and gas clouds, and every one pulls on every other (Barnes–Hut tree, leapfrog, one million years per step). Nobody told the galaxies to merge: their haloes brake each other. <span class="nb-s"></span> stars without mass of their own follow that gravity on your graphics card; each is drawn as a few points.</p>
      <p><b>Measured:</b> where Andromeda is and how it moves (van der Marel et al. 2012), and how both discs are tilted. The masses are estimates. The quiet flight until they are 650,000 light-years apart is taken from the page’s simpler model.</p>
      <p><b>Not certain:</b> with today’s measurements and the pull of the Triangulum galaxy and the Large Magellanic Cloud, which are left out here, a collision within 10 billion years is only about as likely as a coin toss (<a href="https://www.nature.com/articles/s41550-025-02563-1" target="_blank" rel="noopener">Sawala et al. 2025</a>). This is one possible future.</p>
      <p><b>Made up:</b> colours, and faint arms are shown brighter than they are. New stars (blue), glowing gas (pink) and dust get stronger where it is crowded, by a rule of thumb; there is no gas pressure here and no starburst is computed. The faint galaxies far behind are made up, too. “The Sun, perhaps” is a particle that starts as far from the centre as the Sun.</p></details>`;
  const $ = (s) => panel.querySelector(s);
  function toggle(what, on = null) {
    if (!S.ready) return false;
    if (what === 'origin') S.origin = on ?? !S.origin;
    else if (what === 'show') S.showDark = on ?? !S.showDark;
    else if (what === 'dark') { S.dark = !(on ?? S.dark); S.books = null; workers[0].postMessage({ cmd: 'dark', on: S.dark }); emit({ what: S.dark ? 'dark-matter-back' : 'dark-matter-deleted' }); if (!S.dark) say('Dark matter deleted. The stars keep their speed, but nothing holds them any more.', 7); }
    show(); return true;
  }
  panel.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => toggle(b.dataset.do); });
  panel.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  function show() {
    panel.hidden = !S.on; document.body.classList.toggle('collision', S.on);
    if (!S.on) return;
    $('[data-do=origin]').setAttribute('aria-pressed', String(S.origin)); $('[data-do=show]').setAttribute('aria-pressed', String(S.showDark)); $('[data-do=dark]').setAttribute('aria-pressed', String(!S.dark)); $('[data-do=dark]').textContent = S.dark ? 'Delete dark matter' : 'Dark matter is gone';
    panel.querySelectorAll('[data-way]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.way === S.way)));
    if (!S.ready) { $('.nb-when b').textContent = 'Building two galaxies…'; $('.nb-when span').textContent = 'a few seconds'; $('dl').innerHTML = ''; return; }
    $('.nb-when b').textContent = `Today + ${(S.t / 1000).toFixed(2)} billion years`;
    const last = S.passes.at(-1);
    $('.nb-when span').textContent = !S.dark ? 'Without dark matter the discs fly apart.' : S.merged !== null ? 'One galaxy is left. Some call it Milkomeda.' : last && near.falling ? 'Falling back towards each other.' : last ? `Pass ${S.passes.length} is over: ${fmt(last.kpc * KPC_LY)} light-years apart at ${fmt(last.kmS)} km/s.` : S.apart > 90 ? 'Falling towards each other.' : 'Here they come.';
    const rows = [['Distance', `${fmt(S.apart * KPC_LY / 1000)} thousand light-years`], ['Relative speed', `${fmt(S.speed)} km/s`], ['Computing', S.rate ? `${fmt(S.rate)} million years per second` : 'getting going']];
    if (S.books) rows.push(['Energy error so far', `${(Math.abs(S.books.energy) * 100).toFixed(2)} %`], ['Momentum error', `${(S.books.drift / KMS).toFixed(2)} km/s`]);
    const html = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); panel.querySelectorAll('dl').forEach((dl) => { dl.innerHTML = html; });
    $('.nb-n').textContent = fmt(S.n); $('.nb-s').textContent = fmt(S.stars);
  }
  return {
    state: S, label, start, stop, frame, look, toggle, show, amount,
    get on() { return S.on; }, get ready() { return S.ready; },
    get waiting() { return !queue.length && !cur; }, get rows() { return pacer.rows; },
    onWay(cb) { panel.querySelectorAll('[data-way]').forEach((b) => { b.onclick = () => cb(b.dataset.way); }); $('.nb-x').onclick = () => cb(null); },
    onHold(cb) { $('.nb-hold').onclick = cb; }, held(on) { const b = $('.nb-hold'), t = on ? 'Go on' : 'Pause'; if (b.textContent !== t) b.textContent = t; },
    tell: () => (!S.on ? null : { way: S.way, ready: S.ready, myr: S.t, apartLy: S.ready ? Math.round(S.apart * KPC_LY) : null, kmS: S.ready ? Math.round(S.speed) : null, passes: S.passes.map((p) => ({ myr: p.t, distanceLy: Math.round(p.kpc * KPC_LY), kmS: Math.round(p.kmS) })), mergedMyr: S.merged, darkMatter: S.dark, particles: S.n, stars: S.stars, energyError: S.books?.energy ?? null }),
  };
}
