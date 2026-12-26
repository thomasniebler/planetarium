// Würzburg in the tube (invented, on the measured town): the ground rolls up along the river until its two ends meet. The
// Main then flows round in a circle, and the other half of the town hangs overhead.
// Nothing in the world is moved for that. Everybody goes on walking, driving and building on the flat map, and only on the
// way to the screen every point is put where the bent sheet has it, seen from the camera, which always stands at the
// bottom. So all shaders get the same few lines at their end (bendMaterial), and light and shadow stay those of the flat
// map: each street has the daylight it would have at home. Real sunlight would only come in at the two open ends.
import * as THREE from 'three';

// The piece of the map: from one bend of the river to another where it flows the same way, so that it closes on itself. Found
// by a search over the river's points for ends whose hills fit best (25 m apart on average). Metres from the place's middle.
export const PIECE = { dir: 'wuerzburg', a: [1487, 2560], b: [-893, -1428], half: 3000, stand: [600, 1960], fortress: [-628, 15] };
const [AX, AZ] = PIECE.a, [BX, BZ] = PIECE.b;
export const ROUND = Math.hypot(BX - AX, BZ - AZ), RADIUS = ROUND / (2 * Math.PI);        // once round, m
export const DIR = [(BX - AX) / ROUND, (BZ - AZ) / ROUND], MID = [(AX + BX) / 2, (AZ + BZ) / 2];
// s: along the river from the middle of the piece, -ROUND / 2 to ROUND / 2; t: across, along the axis of the tube
export const toSheet = (X, Z) => { const x = X - MID[0], z = Z - MID[1]; return [x * DIR[0] + z * DIR[1], -x * DIR[1] + z * DIR[0]]; };
export const fromSheet = (s, t) => [MID[0] + s * DIR[0] - t * DIR[1], MID[1] + s * DIR[1] + t * DIR[0]];
export const inPiece = (X, Z, room = 0) => { const [s, t] = toSheet(X, Z); return Math.abs(s) < ROUND / 2 - room && Math.abs(t) < PIECE.half - room; };

// While it rolls up, more of the country is still there; its rim comes closer until it fits (never more than once round)
export const spread = (k) => 1 + 12 * (1 - k) ** 6;

// da: metres along the river from the one who looks, y: height, y0: height at which the way round is ROUND long, k: 0 flat, 1 closed
const sinc = (a) => (Math.abs(a) < 1e-4 ? 1 : Math.sin(a) / a);
export function bend(da, y, y0, k) {
  const a = da * k / RADIUS, h = y - y0;
  return [da * sinc(a) - h * Math.sin(a), y0 + h * Math.cos(a) + da * Math.sin(a / 2) * sinc(a / 2)];
}
// and back: which place of the flat map is seen there (only for the closed tube)
export function unbend(along, up, y0) {
  const d = y0 + RADIUS - up; return [Math.atan2(along, d) * RADIUS, y0 + RADIUS - Math.hypot(along, d)];
}

// ---- the lines at the end of every shader --------------------------------------------------------------------------------
const HEAD = 'uniform vec4 uTubeAt, uTubeBy; uniform float uTubeLong; varying vec2 vTube;\n';
const WATER = /vW\s*=\s*-mvPosition\.z/;        // (createWater in terrain.js)
const MAIN = /void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
export function bendVertex(src) {
  if (!MAIN.test(src)) return null; const log = src.includes('logdepthbuf_vertex');
  return `${src.replace(MAIN, `${HEAD}${WATER.test(src) ? 'varying float vTubeUp;\n' : ''}void flatMain() {`)}
void main() {
  flatMain(); vTube = vec2(0.0);${WATER.test(src) ? ' vTubeUp = 1.0;' : ''}
  if (uTubeBy.z > 0.0) {
    // back from the screen to the flat place: with a camera in perspective w is the distance, and nothing is lost
    float w = gl_Position.w; mat3 turn = mat3(viewMatrix);
    vec3 d = vec3((gl_Position.x + projectionMatrix[2][0] * w) / projectionMatrix[0][0], (gl_Position.y + projectionMatrix[2][1] * w) / projectionMatrix[1][1], -w) * turn;
    vec2 u = uTubeAt.zw, n = vec2(-u.y, u.x), at = cameraPosition.xz + d.xz - uTubeAt.xy;
    vTube = vec2(dot(at, u) / uTubeBy.w, dot(at, n) / uTubeLong);
    float da = dot(d.xz, u), a = da * uTubeBy.z / uTubeBy.y, h = cameraPosition.y + d.y - uTubeBy.x, b = 0.5 * a;
    float s1 = abs(a) < 1e-3 ? 1.0 - a * a / 6.0 : sin(a) / a, s2 = abs(b) < 1e-3 ? 1.0 - b * b / 6.0 : sin(b) / b;
    float along = da * s1 - h * sin(a), up = uTubeBy.x + h * cos(a) + da * sin(b) * s2;
    vec3 q = turn * vec3(u.x * along + n.x * dot(d.xz, n), up - cameraPosition.y, u.y * along + n.y * dot(d.xz, n));
    gl_Position = projectionMatrix * vec4(q, 1.0);
    ${src.includes('gl_PointSize') ? 'gl_PointSize *= clamp(w / max(gl_Position.w, 0.1), 0.0, 4.0);' : ''}
    ${WATER.test(src) ? 'vW = gl_Position.w;' : ''}
    ${WATER.test(src) ? 'vTubeUp = dot(normalize(vec3(-along, cameraPosition.y - up, -dot(d.xz, n))), vec3(-sin(a), cos(a), 0.0));' : ''}
    ${log ? '#ifdef USE_LOGARITHMIC_DEPTH_BUFFER\n vFragDepth = 1.0 + gl_Position.w;\n #endif' : ''}
  }
}`;
}
export function bendFragment(src) {
  if (!MAIN.test(src)) return null; const water = src.includes('uniform vec3 uDeep, uShallow');
  const out = src.replace(MAIN, `varying vec2 vTube;${water ? ' varying float vTubeUp;' : ''}\nvoid main() {\n  if (abs(vTube.x) > 1.0 || abs(vTube.y) > 1.0) discard;`); if (!water) return out;
  // The river: how steeply one looks at it follows from the bent picture, and above it there is mostly town instead of sky.
  // Mirror images are looked for along straight rays, which is right only close by; so is the foam, on the even grid
  return out.replace('float nv = clamp(dot(n, V), 0.0, 1.0);', 'bool bent = vTube != vec2(0.0); float nv = clamp(bent ? dot(n, V) + vTubeUp - dot(up, V) : dot(n, V), 0.0, 1.0);')
    .replace('if (uScene > 0.5 && fres > 0.03)', 'if (bent) sky = mix(sky, vec3(0.17, 0.17, 0.12) * (uSkyAmb + 0.6 * uSunG * max(uSunDir.y, 0.0)), 0.6);\n          if (uScene > 0.5 && fres > 0.03 && (!bent || dist < 60.0))')
    .replace('col = mix(col, (uSunG', 'if (bent) foam *= 1.0 - smoothstep(60.0, 200.0, dist);\n        col = mix(col, (uSunG');
}

const uniforms = { uTubeAt: { value: new THREE.Vector4() }, uTubeBy: { value: new THREE.Vector4(0, RADIUS, 0, ROUND / 2) }, uTubeLong: { value: PIECE.half } };
const done = new WeakSet();
// once a material can bend it stays that way: with uTubeBy.z = 0 it draws what it always drew
function bendMaterial(m) {
  if (done.has(m)) return false; done.add(m); if (m.isRawShaderMaterial) return false;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey, own = key !== THREE.Material.prototype.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    before.call(this, sh, r); const v = bendVertex(sh.vertexShader), f = v && bendFragment(sh.fragmentShader);
    if (f) { sh.vertexShader = v; sh.fragmentShader = f; Object.assign(sh.uniforms, uniforms); }
  };
  m.customProgramCacheKey = function () { return `tube|${own ? key.call(this) : before.toString()}`; };
  m.needsUpdate = true; return true;
}

// ---- in the scene --------------------------------------------------------------------------------------------------------
const NEAR = 600, STEP = 20, SECONDS = 15, ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

// A cut through 80 m of Franconia (made up): turf, clay, shell limestone in beds with gaps between them, some of them broken
function strata() {
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, m = n / 80;
  x.fillStyle = '#6d5a45'; x.fillRect(0, 0, n, n);
  for (let y = 2.4 * m, k = 0; y < n; k++) {
    const h = (0.5 + 2.6 * r() ** 2) * m, clay = r() < 0.25, l = clay ? 38 + 8 * r() : 48 + 16 * r(); x.fillStyle = `hsl(${clay ? 24 : 36}, ${clay ? 20 : 15 + 8 * r()}%, ${l}%)`; x.fillRect(0, y, n, h);
    x.fillStyle = 'rgba(30, 22, 14, 0.55)'; x.fillRect(0, y + h - 2, n, 2); if (!clay) for (let q = r() * 60; q < n; q += (1.5 + 5 * r()) * m) x.fillRect(q, y, 1.5, h); y += h;
  }
  x.fillStyle = '#5a4026'; x.fillRect(0, 0, n, 2.4 * m); x.fillStyle = '#43562a'; x.fillRect(0, 0, n, 0.5 * m); for (let q = 0; q < n; q += 3) { x.fillStyle = r() < 0.5 ? '#43562a' : '#5a4026'; x.fillRect(q, 0.4 * m, 3, (0.2 + 0.8 * r()) * m); }
  for (let q = 0; q < 9000; q++) { x.fillStyle = r() < 0.5 ? 'rgba(20, 14, 8, 0.14)' : 'rgba(255, 240, 210, 0.12)'; x.fillRect(r() * n, 0.6 * m + r() * n, 1 + 5 * r(), 1 + 3 * r()); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// host: renderer, scene, camera, sun, S (the state of surface.js), straight: things that are not to be bent
export function createTube({ renderer, scene, camera, sun, S, straight = [], low = false, layer = 0 }) {
  let k = 0, t = 0, way = 0, group = null, busy = false, land = null, wet = null, cut = 1e9, origin = null, y0 = 0, of = null;
  const flat = new Set(straight), sphere = new THREE.Sphere(), v = new THREE.Vector3();
  const place = () => S.world?.place, here = () => !!place() && place().place.dir === PIECE.dir && !S.back;
  const sheetAt = (x, z) => { const p = place(); return toSheet(x + p.ox, z + p.oz); };

  // --- what is to be seen of the ground far away. The one round the visitor (terrain.js) gets coarser the further off it is,
  // which is right for a horizon, but not for a hillside overhead. So beyond NEAR an even grid takes over.
  function* build() {
    const w = S.world, hf = S.hf, p = w.place, nx = Math.ceil(ROUND / STEP) + 1, ny = 2 * PIECE.half / STEP + 1, n = nx * ny, [mx, mz] = [MID[0] - p.ox, MID[1] - p.oz];
    const pos = new Float32Array(3 * n), more = new Float32Array(3 * n), depth = new Float32Array(n), level = new Float32Array(3 * n), g = new THREE.BufferGeometry(), all = [], sea = [];
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const o = i * ny + j, s = (i / (nx - 1) - 0.5) * ROUND, q = (j / (ny - 1) - 0.5) * 2 * PIECE.half, x = s * DIR[0] - q * DIR[1], z = s * DIR[1] + q * DIR[0], X = x + mx, Z = z + mz, h = hf.H(X, Z, STEP), lake = hf.waterAt(X, Z);
        pos.set([x, h, z], 3 * o); level.set([x, lake, z], 3 * o); more.set([h - lake, h - hf.frame.sag(X, Z), w.terrain.shadeAt(X, Z)], 3 * o); depth[o] = lake - h;
      }
      if (i % 6 === 0) yield;
    }
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) { const a = i * ny + j, b = a + 1, c = a + ny, d = c + 1; all.push(a, b, c, b, d, c); if (Math.max(depth[a], depth[b], depth[c], depth[d]) > -0.5) sea.push(a, b, c, b, d, c); }
    yield;
    const set = (geo, name, a, size) => geo.setAttribute(name, new THREE.BufferAttribute(a, size));
    set(g, 'position', pos, 3); set(g, 'more', more, 3); set(g, 'other', new Float32Array(n), 1); g.setIndex(all); g.computeVertexNormals(); yield;
    group = new THREE.Group(); group.position.set(mx, 0, mz); origin = { x: mx, z: mz };
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.visible = false; m.userData.shared = true; group.add(m); return m; };
    land = { mesh: add(g, w.terrain.mesh.material), all: Uint32Array.from(all) }; land.mesh.receiveShadow = w.terrain.mesh.receiveShadow;
    if (w.water) { const s = new THREE.BufferGeometry(); set(s, 'position', level, 3); set(s, 'depth', depth, 1); s.setIndex(sea); wet = { mesh: add(s, w.water.mesh.material), all: Uint32Array.from(sea) }; wet.mesh.layers.set(layer); wet.mesh.renderOrder = 2; }
    for (const o of seam(pos, level, nx, ny)) group.add(o);
    cut = 1e9; w.group.add(group); of = w; yield;
  }
  // where the two ends of the map meet the hills do not: a cut through the ground, and a strip that says what to do there
  function seam(pos, level, nx, ny) {
    const P = [], T = [], I = [], last = (nx - 1) * ny, y = (o) => Math.max(pos[3 * o + 1], level[3 * o + 1] - 3);
    for (let j = 0; j < ny; j++) {
      const b = last + j, top = Math.max(y(j), y(b)) + 0.4, foot = Math.min(y(j), y(b)) - 1.5;
      for (const h of [top, foot]) { P.push(pos[3 * b] - 0.4 * DIR[0], h, pos[3 * b + 2] - 0.4 * DIR[1]); T.push(j * STEP / 80, (h - top) / 80); }
      if (j) I.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j, 2 * j - 1, 2 * j + 1);
    }
    const wall = new THREE.BufferGeometry(); wall.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); wall.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); wall.setIndex(I); wall.computeVertexNormals();
    const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#efe9d8'; x.fillRect(0, 0, 1024, 64); x.fillStyle = x.strokeStyle = '#33302a';
    x.lineWidth = 5; x.setLineDash([26, 18]); x.beginPath(); x.moveTo(0, 10); x.lineTo(1024, 10); x.stroke(); x.font = 'bold 34px sans-serif'; x.textBaseline = 'middle'; x.fillText('✂', 24, 38); x.fillText('GLUE HERE', 110, 40); x.font = '26px sans-serif'; x.fillText('Würzburg, edge A to edge B. Hold for 30 seconds.', 380, 40);
    const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const Q = [], U = [], K = []; for (let j = 0; j < ny; j++) for (const e of [0, 1]) { const o = j, q = o + ny; Q.push(pos[3 * o] + (0.5 + 13 * e) * DIR[0], Math.max(y(o), y(q), level[3 * o + 1]) + (y(o) < level[3 * o + 1] ? 0.5 : 1.1), pos[3 * o + 2] + (0.5 + 13 * e) * DIR[1]); U.push(-j * STEP / 200, 1 - e); if (e && j < ny - 1) K.push(2 * j, 2 * j + 1, 2 * j + 2, 2 * j + 1, 2 * j + 3, 2 * j + 2); }
    const flap = new THREE.BufferGeometry(); flap.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); flap.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); flap.setIndex(K); flap.computeVertexNormals();
    return [new THREE.Mesh(wall, new THREE.MeshLambertMaterial({ map: strata(), side: THREE.DoubleSide })), new THREE.Mesh(flap, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }))].map((m) => { m.visible = false; m.frustumCulled = false; m.userData.seam = true; return m; });
  }
  // the even grid without the piece that the finer ground round the visitor covers, and that one without the rest
  function share() {
    const w = S.world, c = w.terrain.mesh.position, x = c.x - origin.x, z = c.z - origin.z; if (cut !== 1e9 && Math.hypot(x - cut.x, z - cut.z) < 1) return; cut = { x, z };
    for (const q of [land, wet]) {
      if (!q) continue; const p = q.mesh.geometry.attributes.position.array, i = q.mesh.geometry.index, to = i.array, lim = (NEAR - 50) ** 2; let n = 0;
      for (let a = 0; a < q.all.length; a += 3) { let far = false; for (let e = 0; e < 3; e++) { const o = 3 * q.all[a + e], dx = p[o] - x, dz = p[o + 2] - z; if (dx * dx + dz * dz > lim) { far = true; break; } } if (far) { to[n++] = q.all[a]; to[n++] = q.all[a + 1]; to[n++] = q.all[a + 2]; } }
      i.needsUpdate = true; q.mesh.geometry.setDrawRange(0, n);
    }
  }
  const only = (m) => { S.world.terrain?.only?.(m); S.world.water?.only?.(m); };

  // --- every shader in the scene, and what the camera sees of it
  function dress() {
    let any = false;
    const go = (o) => {
      if (flat.has(o)) return;
      if (o.material) { for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (bendMaterial(m)) any = true; if (o.frustumCulled && !o.userData.bent) { o.userData.bent = true; o.intersectsFrustum = seen; } }
      for (const c of o.children) go(c);
    };
    go(scene); return any;
  }
  // (a bent piece is never larger than the flat one, so its sphere does for both. The shadow maps are drawn from the flat map)
  function seen(f) {
    if (!k || f === sun.shadow?._frustum || [0, 1].some((i) => sun.shadow?.getFrustum?.(i) === f)) return f.intersectsObject(this);
    const b = this.boundingSphere !== undefined ? this : this.geometry; if (!b.boundingSphere) b.computeBoundingSphere(); sphere.copy(b.boundingSphere).applyMatrix4(this.matrixWorld);
    const c = sphere.center, e = camera.position, [s, q] = sheetAt(c.x, c.z); if (Math.abs(s) > uniforms.uTubeBy.value.w + sphere.radius || Math.abs(q) > uniforms.uTubeLong.value + sphere.radius) return false;
    const da = (c.x - e.x) * DIR[0] + (c.z - e.z) * DIR[1], dn = -(c.x - e.x) * DIR[1] + (c.z - e.z) * DIR[0], [along, up] = bend(da, c.y, y0, k);
    c.set(e.x + along * DIR[0] - dn * DIR[1], up, e.z + along * DIR[1] + dn * DIR[0]); sphere.radius *= 1.03; return f.intersectsSphere(sphere);
  }

  function tell() {
    const p = place(), on = k > 0 && p; uniforms.uTubeBy.value.z = on ? k : 0; if (!on) return;
    y0 = p.water ?? 0; const e = S.hf.frame, X = MID[0] - p.ox, Z = MID[1] - p.oz; y0 += e.sag(X, Z);
    uniforms.uTubeAt.value.set(X, Z, DIR[0], DIR[1]); uniforms.uTubeBy.value.set(y0, RADIUS, k, ROUND / 2 * spread(k)); uniforms.uTubeLong.value = PIECE.half * spread(k);
  }
  function show(on) { if (group) for (const m of group.children) m.visible = on && (!m.userData.seam || k > 0.8); only(on ? NEAR : Infinity); }
  function drop() { if (group) { group.removeFromParent(); for (const m of group.children) { m.geometry.dispose(); if (m.userData.seam) { m.material.map?.dispose(); m.material.dispose(); } } } group = land = wet = of = null; }

  const api = {
    get on() { return k > 0 || way > 0; }, get closed() { return k === 1; }, get k() { return k; }, get busy() { return busy; },
    // can it be done where one stands?
    get possible() { return here() && inPiece(S.pos.x + place().ox, S.pos.z + place().oz, 20); },
    // up: roll it up, or flat again. fast: at once
    async roll(up, fast = false) {
      if (!up) { way = k > 0 ? -1 : 0; busy = api.wait = false; api.token = null; if (fast) { k = t = way = 0; tell(); show(false); } return true; }
      if (busy || way > 0 || k === 1) return true; if (!api.possible) return false; busy = true; const w = S.world, mine = {}; api.token = mine;
      // called off: what a later call has begun in the meantime is left alone (build() has not hung anything up yet by then)
      const gone = () => { if (api.token === mine && S.world === w && S.active) return false; if (api.token === mine) busy = api.wait = false; return true; };
      if (of !== w || !group) { drop(); for (const _ of build()) { await new Promise((r) => setTimeout(r, 0)); if (gone()) return false; } }
      // the shaders are put together before the first bent picture; meanwhile the last flat one stays
      if (dress()) { api.wait = true; try { await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 12000))]); } catch { /* then they are made as they are needed */ } if (api.token === mine) api.wait = false; }
      if (gone()) return false;
      busy = false; way = 1; if (fast) { t = 1; k = 1; } return true;
    },
    // → 'closed' or 'flat' when it has got there
    update(dt) {
      if (k > 0 && !here()) { api.roll(false, true); return 'flat'; }
      if (!way) return null; t = Math.min(1, Math.max(0, t + way * dt / (way > 0 ? SECONDS : 7))); k = ease(t);
      if (way > 0 && t === 1) { k = 1; way = 0; return 'closed'; } if (way < 0 && t === 0) { k = 0; way = 0; tell(); show(false); return 'flat'; } return null;
    },
    // just before the picture
    prepare() { if (!k) return; dress(); tell(); if (group && of === S.world) { show(true); share(); } },
    // over the seam, or off the end: [dx, dz, crossed, t was held back] to add to a place of the flat map, or null
    keep(x, z) {
      if (k < 1) return null; const [s, q] = sheetAt(x, z), end = PIECE.half - 25; let ds = 0, dq = 0;
      if (Math.abs(s) > ROUND / 2) ds = -Math.sign(s) * ROUND; if (Math.abs(q) > end) dq = Math.sign(q) * end - q; if (!ds && !dq) return null;
      return [ds * DIR[0] - dq * DIR[1], ds * DIR[1] + dq * DIR[0], ds !== 0, dq !== 0];
    },
    // distance to (x, z) the short way round
    // (the fortress is always near: one sees it from everywhere, and it shall look like itself)
    far(cx, cz, x, z) { const d = Math.hypot(cx - x, cz - z), p = place(); if (k > 0 && p && Math.hypot(cx + p.ox - PIECE.fortress[0], cz + p.oz - PIECE.fortress[1]) < 720) return 0; return k < 1 ? d : Math.min(d, Math.hypot(cx - x + ROUND * DIR[0], cz - z + ROUND * DIR[1]), Math.hypot(cx - x - ROUND * DIR[0], cz - z - ROUND * DIR[1])); },
    // What a straight look from `from` meets beyond `least` metres: { flat: that place on the map, seen: where it is in the picture, m }. ground(x, z): its height there
    look(from, dir, ground, least = 0) {
      if (k < 1) return null; const u = dir.x * DIR[0] + dir.z * DIR[1], n = -dir.x * DIR[1] + dir.z * DIR[0];
      const at = (m) => { const [s, y] = unbend(u * m, from.y + dir.y * m, y0), q = n * m; let x = from.x + s * DIR[0] - q * DIR[1], z = from.z + s * DIR[1] + q * DIR[0]; const e = api.keep(x, z); if (e?.[3]) return null; if (e) { x += e[0]; z += e[1]; } return { x, y, z }; };
      for (let m = Math.max(1, least), was = m; m < 7000; was = m, m += Math.max(2, Math.min(12, m * 0.02))) {
        const p = at(m); if (!p) return null; if (p.y >= ground(p.x, p.z)) continue;
        let a = was, b = m; for (let i = 0; i < 8; i++) { const c = (a + b) / 2, q = at(c); if (q && q.y < ground(q.x, q.z)) b = c; else a = c; }
        const q = at(b); return q && { flat: new THREE.Vector3(q.x, ground(q.x, q.z), q.z), seen: v.copy(dir).multiplyScalar(b).add(from).clone(), m: b };
      }
      return null;
    },
    get along() { return [...DIR]; },
    // over into another frame of the ground: the grid hangs on the old one
    carry(M, Q) { if (group && of === S.world) { group.position.applyMatrix4(M); group.quaternion.premultiply(Q); group.updateMatrixWorld(true); origin = { x: group.position.x, z: group.position.z }; cut = 1e9; } },
    forget() { busy = false; api.token = null; k = t = way = 0; uniforms.uTubeBy.value.z = 0; api.wait = false; drop(); },
    wait: false, token: null,
  };
  return api;
}
