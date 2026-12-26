// The tear in the sky and the way through it. Out here, in the universe, hangs a painted canvas (rules.js: where); its tear
// shows the workshop, drawn with a camera that stands to the workshop as the page's camera stands to the canvas. So the
// step from the one side to the other is no cut: the picture in the tear and the picture after it are the same picture.
// Behind it one walks. The workshop itself (room.js) is fetched when somebody comes near.
import * as THREE from 'three';
import './workshop.css';
import { CANVAS, TEAR, NOTCHES, notchOf, nextNotch, clampG, through, inTear, touch, G0 } from './rules.js';
import { paintSky } from './paint.js';

const S = CANVAS.kpcPerM, EYE = CANVAS.eye, FAR = 60, NEAR = 26;      // m: from FAR to NEAR the canvas fades in
export const TEAR_NAME = 'The Tear in the Sky';
// In the plane of the Milky Way, scene axes (x: to its centre, y: its north): away from the clusters, where no survey has looked
const DIR = new THREE.Vector3(-0.34, 0, 0.94).normalize();
const vs = `#include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 vAt; varying vec3 vN, vE;
  void main() { vAt = position.xy; vec4 q = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = -q.xyz; gl_Position = projectionMatrix * q;
  #include <logdepthbuf_vertex>
  }`;

// host: { today(), aboard(), place(pos, quat, aboard), gravity(), setGravity(g), bodies, pass(seconds), tell(text, s), emit(type, data), hint(text), changed() }
export function createBackstage({ renderer, scene, camera, level, picture, HDR, pointPx, host }) {
  const low = level === 'low', B = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), DIR.clone().negate()), new THREE.Vector3(0, 1, 0), DIR.clone().negate()), QB = new THREE.Quaternion().setFromRotationMatrix(B), QBi = QB.clone().invert();
  const mid = new THREE.Vector3(), group = new THREE.Group(); group.quaternion.copy(QB); group.scale.setScalar(S); group.visible = false; scene.add(group);
  let made = null, room = null, loading = null, failed = 0, rt = null, still = null, inside = null, wantIn = false, armed = true, fade = 0, pulled = false;
  const at = new THREE.Vector3(), was = new THREE.Vector3(1e9, 0, 1e9), q = new THREE.Quaternion(), v = new THREE.Vector3(), cam = new THREE.PerspectiveCamera(60, 1, 0.04, 90);
  const toHall = (p, out) => out.copy(p).sub(mid).applyQuaternion(QBi).divideScalar(S).add(v.set(0, EYE, 0));
  const toSky = (p, out) => out.copy(p).sub(v.set(0, EYE, 0)).multiplyScalar(S).applyQuaternion(QB).add(mid);
  const target = (w, h, samples) => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, colorSpace: THREE.SRGBColorSpace }); t.isXRRenderTarget = true; return t; };      // (encoded like the screen: common/picture.js)

  // ---- the canvas, made when somebody first comes near
  function make() {
    const { width: W, height: Hh } = CANVAS, y0 = 6.2 - Hh / 2, U = { map: { value: null }, uFade: { value: 0 }, uGlow: { value: low ? 1 : 1.7 } };
    const g = new THREE.PlaneGeometry(W, Hh, 1, 1).translate(0, y0 + Hh / 2, 0);
    // two paintings: the whole sky, and the few metres round the tear again at four times the detail
    const painted = low ? 1024 : 2048; U.map.value = paintSky(painted, Math.round(painted * Hh / W), { seed: 5, signed: 'SKY No. 3 · THIS SIDE OUT' });
    const cloth = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform sampler2D map; uniform float uFade, uGlow; varying vec2 vAt; varying vec3 vN, vE;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        #include <logdepthbuf_fragment>
        vec2 half2 = vec2(${(W / 2).toFixed(2)}, ${(Hh / 2).toFixed(2)}), c = vAt - vec2(0.0, ${(y0 + Hh / 2).toFixed(3)});
        // towards its rim the paint runs out in single strokes, and the ordinary sky goes on
        float rim = min(half2.x - abs(c.x), half2.y - abs(c.y)), ragged = 2.6 * n2(vAt * vec2(0.35, 1.3)) + 1.6 * n2(vAt * vec2(1.1, 5.0)), a = smoothstep(0.4, 2.2, rim - ragged) * uFade; if (a < 0.004) discard;
        vec2 uv = c / (2.0 * half2) + 0.5; vec3 col = texture2D(map, uv).rgb;
        // linen: seen close by the threads show through, and the brush has left ridges
        float px = max(fwidth(vAt.x), fwidth(vAt.y)), close = smoothstep(0.006, 0.0012, px); vec2 w = vAt * 330.0; float weave = 0.5 + 0.25 * sin(w.x) * (0.6 + 0.4 * sin(w.y * 0.5)) + 0.25 * sin(w.y) * (0.6 + 0.4 * sin(w.x * 0.5));
        float ridge = n2(vec2(vAt.x * 14.0 + 3.0 * n2(vAt * 2.0), vAt.y * 90.0)), near2 = smoothstep(0.02, 0.004, px); col *= 1.0 + near2 * 0.45 * (ridge - 0.5); col = mix(col, col * (0.62 + 0.7 * weave), close);
        // light from the workshop falls out on the folds round the tear
        float d = length(vec2(max(abs(vAt.x) - 0.75, 0.0), max(vAt.y - 3.0, 0.0) + max(-vAt.y, 0.0))), folds = 0.75 + 0.5 * n2(vec2(atan(vAt.x, vAt.y - 1.6) * 9.0, d * 1.5));
        vec3 warm = vec3(1.0, 0.66, 0.32); col += (warm * 0.34 + col * warm * 2.2) * uGlow * exp(-d * 1.15) * folds * 0.55;
        if (!gl_FrontFacing) col = vec3(0.30, 0.26, 0.21) * (0.7 + 0.4 * weave) * 0.5;
        gl_FragColor = vec4(col, a);
      }` })); cloth.renderOrder = 60;
    const edge = [...TEAR.left.map(([y, x]) => [-x, y]), ...TEAR.right.slice(0, -1).reverse().map(([y, x]) => [x, y])];
    const P = { tRoom: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uReady: { value: 0 }, uFade: U.uFade };
    const hole = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(edge.map((e) => new THREE.Vector2(...e)))).translate(0, 0, 0.004), new THREE.ShaderMaterial({ uniforms: P, transparent: true, vertexShader: vs, fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform sampler2D tRoom; uniform vec2 uSize; uniform float uReady, uFade; varying vec2 vAt; varying vec3 vN, vE;
      void main() {
        #include <logdepthbuf_fragment>
        vec3 glow = vec3(1.0, 0.72, 0.42) * (0.75 + 0.35 * exp(-vAt.y * 0.7)); gl_FragColor = vec4(mix(glow, texture2D(tRoom, gl_FragCoord.xy / uSize).rgb, uReady), uFade);
      }` })); hole.renderOrder = 61;
    // rags of canvas curling out at its rim: painted outside, bare linen where they turn over
    const V = []; for (let i = 0; i < edge.length; i++) { const a = edge[i], b = edge[(i + 1) % edge.length]; if (a[1] < 0.02 && b[1] < 0.02) continue; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, s = Math.sign(mx || 1), l = 0.22 + 0.3 * Math.abs(Math.sin(i * 12.9)); V.push(a[0], a[1], 0.006, b[0], b[1], 0.006, mx + s * l * 0.35, my - 0.08, 0.1 + l * 0.7, a[0], a[1], 0.006, mx + s * l * 0.35, my - 0.08, 0.1 + l * 0.7, mx + s * l * 0.95, my - 0.22, 0.12 + 0.3 * l, b[0], b[1], 0.006, mx + s * l * 0.95, my - 0.22, 0.12 + 0.3 * l, mx + s * l * 0.35, my - 0.08, 0.1 + l * 0.7); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); rg.computeVertexNormals();
    const rags = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: { uFade: U.uFade, uGlow: U.uGlow }, transparent: true, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform float uFade, uGlow; varying vec2 vAt; varying vec3 vN, vE;
      void main() {
        #include <logdepthbuf_fragment>
        float weave = 0.8 + 0.2 * sin(vAt.x * 330.0) * sin(vAt.y * 330.0), lit = 0.25 + 0.75 * abs(normalize(vN).x); gl_FragColor = vec4(vec3(0.62, 0.45, 0.28) * weave * lit * (0.55 + 0.3 * uGlow), uFade);
      }` })); rags.renderOrder = 62;
    for (const m of [cloth, hole, rags]) { m.frustumCulled = false; group.add(m); }
    made = { cloth, hole, U, P };
  }
  function load() {
    if (room || loading || performance.now() < failed) return loading;
    return (loading = import('./room.js').then((m) => m.createRoom({ renderer, level, hdr: () => !!picture, bodies: host.bodies })).then(async (r) => { const t = target(4, 4, 0); await r.warm(cam, t); t.dispose(); room = r; room.setGravity(clampG(host.gravity())); }).catch((e) => { console.error('the workshop failed to load', e); failed = performance.now() + 15000; }).finally(() => { loading = null; }));
  }
  function forget() { room?.dispose(); room = null; rt?.dispose(); rt = null; still?.dispose(); still = null; }

  // ---- in the universe: every picture. Afterwards it says whether somebody has just gone through
  const box = new THREE.Box2(), c = new THREE.Vector3(), walker = { x: 0, y: 0, z: 0 };
  function outside(dt, sun, beta) {
    mid.copy(DIR).multiplyScalar(CANVAS.kpc).add(sun); group.position.copy(mid);
    toHall(camera.position, at); const d = at.length(), on = host.today() && !(beta > 0.001);
    fade = on ? 1 - THREE.MathUtils.smoothstep(d, NEAR, FAR) : 0; group.visible = fade > 0.003;
    if (!group.visible) { was.copy(at); if (d > 2 * FAR && room && !wantIn) forget(); return false; }
    if (!made) make(); if (d < 45) load();
    group.updateMatrixWorld(true); made.U.uFade.value = fade;
    if (at.z > 2.5 || at.z < 0) armed = true;
    const aboard = host.aboard();
    if (was.z < 1e8 && armed) {
      const way = through(was.toArray(), at.toArray());
      if (way > 0 || wantIn || (!aboard && at.z > 0 && at.z < 2.2 && inTear(at.x, Math.min(3, Math.max(0.2, at.y)), -0.5))) {
        if (room) { was.copy(at); return true; }
        if (way > 0) { at.z = 0.6; host.place(toSky(at, c), camera.quaternion, aboard); toHall(camera.position, at); }      // (not ready yet: wait in front of it)
      } else if (aboard && was.z > 0 && at.z <= 0 && was.z < 400 && Math.abs(at.x) < CANVAS.width / 2 - 3 && Math.abs(at.y - 6.2) < CANVAS.height / 2 - 3) {      // into the cloth
        at.z = 0.7; host.place(toSky(at, c), camera.quaternion, aboard); host.tell('Thump. That was the sky. It is painted. The way in is the tear.', 7); toHall(camera.position, at);
      }
    }
    was.copy(at);
    made.P.uReady.value = Math.min(1, room ? made.P.uReady.value + dt * 1.5 : 0);
    if (room && at.z > 0) window_(dt);
    return false;
  }
  // the workshop as seen through the tear, only as much of the picture as the tear covers
  function window_(dt) {
    renderer.getDrawingBufferSize(made.P.uSize.value); const { x: W, y: Hh } = made.P.uSize.value;
    box.makeEmpty(); let behind = 0; for (const x of [-1, 1]) for (const y of [0, TEAR.top]) { c.set(x, y, 0).applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse); if (c.z > -camera.near) { behind++; continue; } c.applyMatrix4(camera.projectionMatrix); box.expandByPoint(c); }
    if (behind === 4) return; if (behind) box.set(new THREE.Vector2(-1, -1), new THREE.Vector2(1, 1));
    const x0 = Math.max(0, Math.floor((box.min.x * 0.5 + 0.5) * W) - 2), x1 = Math.min(W, Math.ceil((box.max.x * 0.5 + 0.5) * W) + 2), y0 = Math.max(0, Math.floor((box.min.y * 0.5 + 0.5) * Hh) - 2), y1 = Math.min(Hh, Math.ceil((box.max.y * 0.5 + 0.5) * Hh) + 2);
    if (x1 <= x0 || y1 <= y0) return;
    if (!rt || rt.width !== W || rt.height !== Hh) { rt?.dispose(); rt = target(W, Hh, low ? 0 : 4); made.P.tRoom.value = rt.texture; }
    Object.assign(cam, { fov: camera.fov, aspect: camera.aspect }); cam.updateProjectionMatrix(); cam.position.copy(at); cam.quaternion.copy(QBi).multiply(camera.quaternion); cam.updateMatrixWorld();
    walker.x = at.x; walker.y = 0; walker.z = Math.min(at.z, 8);
    room.update(dt, walker, clampG(host.gravity())); room.door.visible = false;
    const prev = renderer.getRenderTarget(); rt.scissorTest = true; rt.scissor.set(x0, y0, x1 - x0, y1 - y0);
    renderer.setRenderTarget(rt); room.render(cam); renderer.setRenderTarget(prev);
  }

  // ---- inside: on foot
  const root = document.createElement('section'); root.id = 'workshop'; root.hidden = true; root.setAttribute('aria-label', 'The workshop behind the scenery (invented)');
  root.innerHTML = `<header><b>Behind the scenery</b><span>invented</span><button type="button" data-do="leave">Leave</button></header><p class="ws-says" role="status"></p><button type="button" class="ws-use" data-do="use" hidden></button><div class="ws-lever" role="group" aria-label="Gravity"><i>Gravity</i>${NOTCHES.map((n) => `<button type="button" data-g="${n.g}" title="${n.says}">${n.g < 0 ? '−1' : n.g === 0.17 ? '⅙' : n.g}<small>${n.name}</small></button>`).join('')}</div>`;
  document.body.append(root);
  const says = root.querySelector('.ws-says'), use = root.querySelector('.ws-use'), panel = root.querySelector('.ws-lever'), keys = new Set(), stick = { x: 0, y: 0 };
  let saysUntil = 0;
  const say = (text, s = 7) => { says.textContent = host.hint(text); says.hidden = !text; saysUntil = performance.now() + s * 1000; };
  root.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !inside) return; if (b.dataset.do === 'leave') leave(); else if (b.dataset.do === 'use') act(); else if (b.dataset.g !== undefined) pull(Number(b.dataset.g)); if (e.detail) b.blur(); });

  function enter() {
    const aboard = host.aboard(); wantIn = false; takeStill(); toHall(camera.position, at);
    const e = new THREE.Euler().setFromQuaternion(q.copy(QBi).multiply(camera.quaternion), 'YXZ');
    if (at.z > -0.25) at.z = -0.25; at.x = Math.max(-0.6, Math.min(0.6, at.x)); at.y = Math.max(0.5, Math.min(3, at.y));
    inside = { p: at.clone(), v: new THREE.Vector3(0, 0, -1.2), yaw: e.y, pitch: e.x, roll: e.z, fov: camera.fov, aboard, bob: 0, near: null, t: 0, said: new Map(), old: at.clone(), out: false, prev: document.activeElement };
    keys.clear(); stick.x = stick.y = 0; document.exitPointerLock?.(); document.body.classList.add('backstage'); root.hidden = false; room.door.visible = true; room.still.uniforms.tSky.value = still.texture;
    room.setGravity(clampG(host.gravity()) * 1); showLever(); fitCamera();
    say('Oh. So that is what is behind it. (All of this is invented, except the average colour of the universe.)', 9); host.emit('backstage', { what: 'enter' }); host.changed();
  }
  // the universe as one sees it when one looks back out, 110 degrees wide. It is far away: walking about in here does not change it
  function takeStill() {
    const px = low ? 1024 : Math.min(2048, Math.round(2.856 * pointPx())), T = Math.tan(55 * Math.PI / 180); still?.dispose(); still = target(px, px, 0); still.texture.minFilter = THREE.LinearFilter;
    const o = new THREE.PerspectiveCamera(110, 1, camera.near, camera.far); o.position.copy(mid); o.quaternion.copy(QB).multiply(q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)); o.updateMatrixWorld();
    const prev = renderer.getRenderTarget(), h = HDR.value; group.visible = false; HDR.value = picture ? 1 : 0; renderer.setRenderTarget(still); renderer.render(scene, o); renderer.setRenderTarget(prev); HDR.value = h; group.visible = true;
    room.still.uniforms.uTan.value = T; room.still.uniforms.uTo.value.set(-1, 0, 0, 0, 1, 0, 0, 0, -1);      // (it looks along +z: turned round about y)
  }
  function fitCamera() { const { x: w, y: h } = renderer.getSize(new THREE.Vector2()); cam.aspect = w / h; }
  // out through the tear at the same place and with the same eyes; or, with `by` metres, that far in front of it, looking back at it
  function leave(by = 0) {
    if (!inside) return false; const s = inside; inside = null; armed = false;
    document.body.classList.remove('backstage'); root.hidden = true; document.exitPointerLock?.(); renderer.domElement.style.cursor = ''; keys.clear();
    if (by !== null) { at.copy(s.p); if (s.out) at.z = Math.max(at.z, 0.35); else at.set(0, EYE, by || 9); q.setFromEuler(new THREE.Euler(s.out ? s.pitch : 0, s.out ? s.yaw : 0, 0, 'YXZ')); host.place(toSky(at, c), q.premultiply(QB), s.aboard); }
    was.set(1e9, 0, 1e9); still?.dispose(); still = null; made.hole.visible = true;
    const g = host.gravity(); host.tell(g !== 1 ? `You left the gravity lever at ${g < 0 ? '−' : ''}${Math.abs(g)}. The planets have noticed. (Solar system → Reset everything puts it back.)` : 'Back in front of the scenery. From here it looks quite convincing.', 9);
    host.emit('backstage', { what: 'leave' }); host.changed(); if (s.prev?.isConnected) s.prev.focus?.({ preventScroll: true }); return true;
  }
  function showLever() { const g = clampG(host.gravity()), n = notchOf(g); for (const b of panel.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.g) === NOTCHES[n].g && Math.abs(g - NOTCHES[n].g) < 0.005)); }
  // the lever: here, among the planets and among the galaxies
  function pull(to, quiet = false) {
    const g = clampG(to); host.setGravity(g); pulled = g !== 1; room?.setGravity(g); showLever(); const n = NOTCHES[notchOf(g)], exact = Math.abs(n.g - g) < 0.005;
    if (inside && !quiet) say(`${exact ? `${n.name}. ${n.says}` : `Gravity × ${g}.`} ${g === 1 ? 'The Solar system goes round again, from wherever it is now.' : 'It also holds for the real planets: look at the table behind the lever.'}`, 9);
    host.emit('backstage', { what: 'gravity', g }); return g;
  }
  function act() {
    const s = inside; if (!s) return false; const n = s.near; if (!n) return false;
    if (n.lever) { pull(nextNotch(host.gravity())); return true; }
    if (n.who) { const { who, text } = room.people.talk(n.who); say(`${who} (${n.who.job}): “${text}”`, 9); return true; }
    const i = s.said.get(n) ?? 0; s.said.set(n, i + 1); say(n.lines[i % n.lines.length], 8); return true;
  }
  const FEET = new THREE.Vector3(), look = new THREE.Vector3(), side = new THREE.Vector3(), wish = new THREE.Vector3();
  function step(dt) {
    const s = inside, g = clampG(host.gravity()) * G0, float = Math.abs(g) < 0.3, up = g < 0 ? -1 : 1, H = 7.2; s.t += dt;
    const on = (...k) => k.some((x) => keys.has(x)), auto = s.auto?.left > 0 ? s.auto : null, turn = (on('ArrowLeft') ? 1 : 0) - (on('ArrowRight') ? 1 : 0) - (auto?.turn ?? 0); if (auto) auto.left -= dt; const leap = on('Space') || !!auto?.jump; s.yaw += turn * 1.9 * dt * Math.cos(s.roll);
    const want = g < 0 && !float ? Math.PI : 0; s.roll += (want - s.roll) * (1 - Math.exp(-(float ? 1.2 : 3.4) * dt));
    cam.quaternion.setFromEuler(new THREE.Euler(s.pitch, s.yaw, s.roll, 'YXZ'));
    look.set(0, 0, -1).applyQuaternion(cam.quaternion); side.set(1, 0, 0).applyQuaternion(cam.quaternion); if (!float) { look.y = 0; if (look.lengthSq() < 1e-6) look.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)); look.normalize(); side.y = 0; side.normalize(); }
    const fwd = Math.max(-1, Math.min(1, (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) + stick.y + (auto?.y ?? 0))), str = Math.max(-1, Math.min(1, (on('KeyD') ? 1 : 0) - (on('KeyA') ? 1 : 0) + stick.x + (auto?.x ?? 0))), m = Math.min(1, Math.hypot(fwd, str)), run = on('ShiftLeft', 'ShiftRight') || (stick.y && Math.hypot(stick.x, stick.y) > 0.93) ? 2.1 : 1;
    wish.copy(look).multiplyScalar(fwd).addScaledVector(side, str); if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(m * 2.1 * run);
    const ground = up > 0 ? s.p.y - EYE : H - EYE - s.p.y, standing = !float && ground < 0.02;
    if (float) { wish.y += (leap ? 1 : 0) - (on('KeyC') ? 1 : 0); s.v.addScaledVector(wish, 1.1 * dt).multiplyScalar(Math.exp(-0.45 * dt)); if (s.v.length() > 3) s.v.setLength(3); }
    else { const k = 1 - Math.exp(-(standing ? 11 : 1.3) * dt); s.v.x += (wish.x - s.v.x) * k; s.v.z += (wish.z - s.v.z) * k; if (standing && leap && !s.jumped) { s.v.y = up * 3.3; s.jumped = true; } if (!leap) s.jumped = false; s.v.y -= g * dt; }
    s.old.copy(s.p); s.p.addScaledVector(s.v, dt);
    // the body: two balls, one at the hips and one at the head
    const lo = float ? 0.45 : EYE, hi = float ? 0.45 : 0.25, y0 = up > 0 ? lo : hi, y1 = H - (up > 0 ? hi : lo);
    if (s.p.y < y0) { s.p.y = y0; if (s.v.y < 0) s.v.y *= float ? -0.4 : 0; } else if (s.p.y > y1) { s.p.y = y1; if (s.v.y > 0) s.v.y *= float ? -0.4 : 0; }
    const all = [...room.solids, ...room.people.solids()];
    for (const off of float ? [0] : [0, -up * 0.75, -up * 1.3]) for (const o of all) {
      FEET.copy(s.p); FEET.y += off; const n = touch(FEET.toArray(), 0.3, o); if (!n) continue; if (!float) { const l = Math.hypot(n[0], n[2]); if (l < 0.3) continue; n[0] /= l; n[2] /= l; n[1] = 0; }
      s.p.x += n[0] * n[3]; s.p.y += n[1] * n[3]; s.p.z += n[2] * n[3]; const vn = s.v.x * n[0] + s.v.y * n[1] + s.v.z * n[2]; if (vn < 0) { s.v.x -= vn * n[0]; s.v.y -= vn * n[1]; s.v.z -= vn * n[2]; }
    }
    s.p.x = Math.max(-13.65, Math.min(13.65, s.p.x)); s.p.z = Math.max(-25.6, s.p.z);
    if (s.old.z < 0 && s.p.z >= 0 && inTear(s.p.x, s.p.y, -0.2)) { s.out = true; return false; }
    if (s.p.z > -0.3 && !(Math.abs(s.p.x) < 0.8 && s.p.y < TEAR.top)) s.p.z = -0.3;
    const sp = Math.hypot(s.v.x, s.v.z); room.physics.kick([s.p.x, s.p.y - up * (EYE - 0.3), s.p.z], 0.34, s.v.toArray()); room.physics.kick(s.p.toArray(), 0.3, s.v.toArray());
    s.bob += standing ? sp * dt : 0; cam.position.copy(s.p); if (standing) cam.position.y += up * 0.022 * Math.sin(s.bob * 4.4) * Math.min(1, sp / 1.5);
    // what is in reach, and looked at
    cam.quaternion.setFromEuler(new THREE.Euler(s.pitch, s.yaw, s.roll, 'YXZ')); look.set(0, 0, -1).applyQuaternion(cam.quaternion); let best = null, most = 0.35;
    const see = (n, x, y, z, r) => { FEET.set(x - s.p.x, (y - s.p.y) * 0.5, z - s.p.z); const d = FEET.length(); if (d > r) return; const k = look.dot(FEET.normalize()) + 0.25 * (1 - d / r); if (k > most) { most = k; best = n; } };
    for (const n of room.things) see(n, n.x, n.y, n.z, n.r); for (const a of room.people.all) if (a.c) see((a.near ??= { who: a, use: 'Talk' }), a.c.obj.position.x, a.y + 1.2, a.c.obj.position.z, 2.4);
    s.near = best; const text = best ? (host.touch() ? best.use : `E: ${best.use}`) : ''; if (use.textContent !== text) use.textContent = text; use.hidden = !best || host.touch(); panel.classList.toggle('near', !!best?.lever);
    if (performance.now() > saysUntil) says.hidden = true; return true;
  }
  // draws the workshop. false: that was the way out, the universe goes on
  function frame(dt) {
    const s = inside; fitCamera(); if (!step(dt)) { leave(); return false; }
    host.pass(dt); s.fov += ((cam.aspect < 1 ? 74 : 64) - s.fov) * (1 - Math.exp(-3 * dt)); cam.fov = s.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    FEET.set(s.p.x, 0, s.p.z); room.update(dt, FEET, clampG(host.gravity())); room.render(cam); return true;
  }
  const steer = (dx, dy, k = 0.0024) => { if (!inside) return; const c = Math.cos(inside.roll) < 0 ? -1 : 1; inside.yaw -= dx * k * c; inside.pitch = Math.max(-1.5, Math.min(1.5, inside.pitch - dy * k * c)); };

  // the keys mean other things in here, so nobody else hears them
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '') || document.querySelector('dialog[open]');
  addEventListener('keydown', (e) => {
    if (!inside || typing(e) || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return; e.stopImmediatePropagation();
    if ((e.code === 'Space' || e.code === 'Enter') && root.contains(e.target) && e.target.tagName === 'BUTTON') return;      // a button with the focus
    e.preventDefault(); if (e.repeat) return; if (e.code === 'Escape') return void leave(); if (e.code === 'KeyE') return void act(); if (/^Digit[1-5]$/.test(e.code)) return void pull(NOTCHES[Number(e.code[5]) - 1].g); keys.add(e.code);
  }, true);
  addEventListener('keyup', (e) => { if (!inside) return; keys.delete(e.code); if (!root.contains(e.target)) e.stopImmediatePropagation(); }, true); addEventListener('blur', () => keys.clear());
  const dom = renderer.domElement; let drag = null;
  dom.addEventListener('pointerdown', (e) => { if (!inside || e.pointerType !== 'mouse') return; e.stopImmediatePropagation(); drag = { x: e.clientX, y: e.clientY }; dom.requestPointerLock?.()?.catch?.(() => {}); }, true);
  addEventListener('pointermove', (e) => { if (!inside || e.pointerType !== 'mouse') return; if (document.pointerLockElement === dom) steer(e.movementX, e.movementY, 0.0021); else if (drag) { steer(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; } }, true);
  addEventListener('pointerup', () => { drag = null; }, true);

  return {
    // for the catalogue: a place like any other, only that it says what it is
    item: (toEq) => ({ kind: 'web', name: TEAR_NAME, local: toEq(DIR.toArray()).map((x) => x * CANVAS.kpc * 1000), distPc: CANVAS.kpc * 1000, prio: 41, type: 'Tear in a painted canvas (invented)', col: [1, 0.8, 0.5], flightPc: 10 * S * 1000,
      note: 'The sky ends here, in linen and oil paint. No survey has noticed: the dust of the Milky Way is in the way. Convenient. There is a light on behind it. Fly through.' }),
    // for scripts: walk({ forward, right, turn, jump, seconds })
    control({ forward = 0, right = 0, turn = 0, jump = false, seconds = 1 } = {}) { if (!inside) return false; inside.auto = { x: Number(right) || 0, y: Number(forward) || 0, turn: Number(turn) || 0, jump: !!jump, left: Math.min(60, Number(seconds) || 0) }; return true; },
    outside, enter, frame, leave, pull, act, steer,
    get inside() { return !!inside; }, get me() { return inside; }, get active() { return group.visible; }, get ready() { return !!room; }, get pulled() { return pulled; }, set pulled(x) { pulled = x; }, get room() { return room; },
    set wantIn(x) { wantIn = x; armed = x || armed; }, get wantIn() { return wantIn; }, load,
    stick(x, y) { stick.x = x; stick.y = y; },
    // the place and the view `m` metres in front of the tear
    before(sun, m = 9) { mid.copy(DIR).multiplyScalar(CANVAS.kpc).add(sun); return { pos: toSky(at.set(0, EYE, m), new THREE.Vector3()), quat: QB.clone() }; },
    // how far it is, for the ship's speed limit (kpc), and what is the least one moves at to get across
    pace(pos) { if (!group.visible) return null; toHall(pos, c); return { near: Math.hypot(Math.max(0, Math.abs(c.x) - 14), Math.max(0, Math.abs(c.y - 5) - 9), c.z) * S, floor: 2.2 * S }; },
    get state() { if (!inside) return null; const s = inside, r = (x) => +x.toFixed(2); return { x: r(s.p.x), y: r(s.p.y), z: r(s.p.z), headingDeg: Math.round(((-s.yaw * 180 / Math.PI) % 360 + 360) % 360), gravity: host.gravity(), near: s.near ? (s.near.who ? s.near.who.c.name : s.near.use) : null, says: says.hidden ? null : says.textContent, invented: true }; },
    get use() { return inside?.near?.use ?? null; },
    say,
  };
}
