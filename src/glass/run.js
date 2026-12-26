// The zoom without an end, as something one can start, steer and leave (dive.js has the numbers, micro.js the pictures).
// It uses the page's own bridge and the page's own universe: this module only holds their cameras.
import * as THREE from 'three';
import { FAR, END, WINE, NO_WAY_BACK, near, far, inside, realm, cloud, step, scale, sight, fill, again } from './dive.js';
import { createMicro } from './micro.js';
import { createBar } from './bar.js';

const PATIENCE = 60;                            // seconds to wait for the town
const FOR_KEYS = 'Wheel: faster, slower, backwards · drag: look around · space: hold · Esc: get out', FOR_FINGERS = 'Pinch: faster, slower, backwards · drag: look around';

// host: land() goes to the bridge, bridge() what is there or null, film(f) lends the camera, stand() leaves the visitor there, toSpace(),
// fly(metres) puts the universe's camera over Würzburg, freeSpace() gives it back, lost(realm): somebody else has taken over
export function createGlassRun({ root, renderer, low, touch, still, host }) {
  let S = null, micro = null, dom = null, shield = null, sky = null;
  function build() {
    if (dom) return; const make = (tag, cls, text = '') => { const o = document.createElement(tag); o.className = cls; o.textContent = text; return o; };
    sky = make('div', 'glass-sky'); shield = make('div', 'glass-shield'); const card = make('div', 'glass-card'), row = make('div', 'glass-buttons'); dom = { scale: make('b', 'glass-scale'), title: make('h2', ''), text: make('p', ''), kind: make('small', ''), help: make('small', 'glass-help'), hold: make('button', '', 'Hold'), leave: make('button', '', 'Get out') };
    for (const b of [dom.hold, dom.leave]) b.type = 'button'; dom.hold.onclick = () => hold(); dom.leave.onclick = () => stop(true); row.append(dom.hold, dom.leave);
    dom.title.setAttribute('role', 'status'); const words = make('div', 'glass-words'); words.append(dom.scale, dom.title, dom.text, dom.kind); card.append(words, row, dom.help); root.append(sky, shield, card);
    const at = new Map(); let gap = 0;
    shield.addEventListener('pointerdown', (e) => { at.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; shield.setPointerCapture?.(e.pointerId); });
    shield.addEventListener('pointermove', (e) => { const p = at.get(e.pointerId); if (!p || !S) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; at.set(e.pointerId, [e.clientX, e.clientY]);
      if (at.size === 1) { S.look[0] += dx * 0.005; S.look[1] = Math.max(-1.1, Math.min(1.1, S.look[1] + dy * 0.004)); S.idle = 0; } else { const [a, b] = [...at.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) push(Math.log(d / gap) * 9); gap = d; } });
    for (const t of ['pointerup', 'pointercancel']) shield.addEventListener(t, (e) => { at.delete(e.pointerId); gap = 0; });
    shield.addEventListener('wheel', (e) => { e.preventDefault(); push(-e.deltaY * (e.deltaMode ? 0.04 : 0.0022)); }, { passive: false });
  }
  const push = (v) => { if (S) S.push = Math.max(-4.5, Math.min(5, S.push + v)); };
  addEventListener('keydown', (e) => {
    if (!S || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return; const button = e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.key === 'Enter'); if (e.key === 'Tab') return;
    if (!button) { if (e.key === 'Escape') stop(true); else if (e.code === 'Space') { if (!e.repeat) hold(); } else if (['KeyW', 'ArrowUp', 'Equal', 'NumpadAdd'].includes(e.code)) push(0.5); else if (['KeyS', 'ArrowDown', 'Minus', 'NumpadSubtract'].includes(e.code)) push(-0.5); e.preventDefault(); }
    e.stopImmediatePropagation();
  }, true);
  function hold(on = !S?.held) { if (!S) return false; S.held = !!on; S.push = 0; dom.hold.textContent = S.held ? 'Go on' : 'Hold'; dom.hold.setAttribute('aria-pressed', S.held); return true; }

  function start() {
    if (S) return true; const no = host.why(); if (no) { host.say(no, 6); return false; }
    build(); root.hidden = false; document.body.classList.add('glass'); S = { x: 0, t: 0, round: 0, push: 0, held: false, look: [0, 0], idle: 0, stage: 'landing', waited: 0, words: null }; dom.help.textContent = touch() ? FOR_FINGERS : FOR_KEYS; hold(false); sky.style.opacity = 1;
    host.warm(); land(); show(); host.changed({ on: true }); return true;
  }
  function land() { S.stage = 'landing'; S.waited = 0; S.bar = null; host.film((camera) => film(camera)); Promise.resolve(host.land()).catch((e) => { console.error(e); if (S) stop(false, 'The way to the bridge is closed. Try again in a moment.'); }); }
  // the camera over the bridge: always looking at the one point in the wine, from the river's side
  const eye = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function film(camera) {
    if (!S?.bar) return; const e = near(S.x), d = 10 ** e, k = Math.max(0, Math.min(1, (e + 0.4) / 2.6)), rise = 0.62 + 0.55 * k * k * (3 - 2 * k) + S.look[1] * 0.45, turn = S.bar.yaw + 0.5 * k + 0.12 * Math.sin(1.3 * e) + S.look[0];
    eye.set(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise)).multiplyScalar(d); camera.up.copy(up); camera.position.copy(S.bar.at).add(eye); camera.lookAt(S.bar.at);
    camera.near = Math.max(0.002, Math.min(0.05, d * 0.06)); camera.fov = 60; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  function arrive() {
    const b = host.bridge(); if (!b) return false;
    const { group, dive } = createBar({ fill: fill(S.round) }); group.position.set(b.x, b.y, b.z); group.rotation.y = b.yaw + 0.5; host.place(group);
    S.bar = { at: new THREE.Vector3(b.x, b.y + dive, b.z), yaw: b.yaw }; S.stage = 'on'; S.x = 0; S.look = [0, 0]; const text = again(S.round); S.words = text && { until: 4.6, text }; return true;
  }
  // before the page draws
  function update(dt) {
    if (!S) return; S.t += dt;
    if (S.stage === 'landing') {
      S.waited += dt; sky.style.opacity = 1; if (!host.ready()) { if (S.waited > PATIENCE) stop(false, 'The way to the bridge is closed today. Try again in a moment.'); show(); return; }
      S.calm = (S.calm ?? 0) + dt; if (S.calm > 1.2) { S.calm = 0; arrive(); } show(); return;
    }
    const was = realm(S.x), here = host.where(); if (was === 'universe' && S.x >= FAR + 0.02 ? here !== 'space' : S.stage === 'on' && here !== 'ground' && S.x < NO_WAY_BACK) { stop(false); return; }
    // the push of the wheel wears off; the look around goes back by itself
    S.push *= Math.exp(-1.6 * dt); S.idle += dt; if (S.idle > 2.5) { const k = Math.exp(-0.9 * dt); S.look[0] *= k; S.look[1] *= k; }
    const least = S.stage === 'space' ? FAR + 0.02 : 0; S.x = step(S.x, dt, (S.held ? 0 : 1) * (still() ? 0.7 : 1) + S.push, least);
    if (S.stage === 'on' && S.x >= FAR - 0.02) { S.stage = 'space'; S.x = Math.max(S.x, FAR + 0.02); S.bar = null; host.film(null); host.toSpace(); }
    if (S.stage === 'space') { if (S.x >= END - 0.001) { S.round++; S.x = 0; host.freeSpace(); land(); show(); return; } host.fly(10 ** far(S.x)); }
    sky.style.opacity = cloud(S.x).toFixed(3); show();
  }
  function show() {
    document.body.classList.toggle('glass-far', S.x > 20.9 && S.x < 38.6); const s = sight(S.x), landing = S.stage === 'landing', text = S.words && S.x < S.words.until && S.x > 2.5 ? S.words.text : s.text, set = (o, v) => { if (o.textContent !== v) o.textContent = v; };
    set(dom.scale, landing ? '' : scale(S.x)); set(dom.title, landing ? 'Clouds over Franconia' : s.title); set(dom.text, landing ? (S.round ? 'Looking for the bridge. It was here a universe ago.' : 'Looking for the bridge.') : text); set(dom.kind, landing ? '' : s.kind);
    if (S.said !== dom.title.textContent) { S.said = dom.title.textContent; host.changed({ on: true, sight: S.said }); }
  }
  // message: something went wrong; own: the visitor wants to get out, and is left where the camera is
  function stop(own = false, message = null) {
    if (!S) return false; const { stage, bar, x } = S; S = null; root.hidden = true; document.body.classList.remove('glass', 'glass-far'); sky.style.opacity = 0; host.film(null); micro?.dispose(); micro = null;
    if (stage === 'space') host.freeSpace(); else host.stand(); if (message) host.say(message, 6); else if (own) host.say(stage === 'space' ? 'You are out of the glass. This is the universe it came with.' : x > WINE ? 'You climb out of the glass, slightly sticky.' : 'You leave the glass alone. Probably for the best.', 6);
    host.changed({ on: false }); return true;
  }
  return {
    start, stop, hold, push, update,
    get on() { return !!S; },
    // nothing else is to be seen: the page need not draw what lies behind
    get covers() { return !!S && S.stage === 'on' && S.x >= WINE + 0.22; },
    // over the finished picture
    draw() {
      if (!S || S.stage === 'landing') return; const k = inside(S.x); if (S.x < WINE || (S.stage === 'space' && k <= 0)) return; micro ??= createMicro({ renderer, low, touch: touch() });
      micro.render({ e: near(S.x), alpha: k, t: S.t, yaw: still() ? 0 : -S.look[0], pitch: S.look[1] * 0.8 });
    },
    // to a certain place on the way, for tests and scripts: only within the part one is in, or from the bridge into the wine
    seek(x) { if (!S || S.stage === 'landing' || !Number.isFinite(x)) return false; S.x = S.stage === 'space' ? Math.max(FAR + 0.02, Math.min(END - 0.01, x)) : Math.max(0, Math.min(FAR - 0.03, x)); S.push = 0; return true; },
    get state() { return S && { depth: +S.x.toFixed(3), of: +END.toFixed(2), round: S.round, held: S.held, stage: S.stage, sight: S.stage === 'landing' ? null : sight(S.x).title, scale: S.stage === 'landing' ? null : scale(S.x), invented: true }; },
  };
}
