// Planet billiards: grab a planet, fling it, and see what is left. The physics is in shards.js, the aiming in cue.js, the look
// in impact-fx.js; this is the finger or the mouse, and the words.
import * as THREE from 'three';
import { AU_KM, BODIES } from '../bodies.js';
import { FASTEST, KM_S, assist, fly, layTable, shotAt, speedOf, throwBody } from './cue.js';
import { MAX_SHARDS, largestLeft } from './shards.js';
import { createImpactFx } from './impact-fx.js';

const the = (name) => (/^(Sun|Earth|Moon|Second Sun)$/.test(name) ? `the ${name}` : name), cap = (s) => s[0].toUpperCase() + s.slice(1);
const fate = (left) => (left >= 0.95 ? 'they merge' : left > 0.5 ? 'pieces fly' : left > 0.1 ? 'it shatters' : 'nothing much is left');

// host: what system.js lends: radiusOf(i) (scene units), magOf(i), origin, params, shared, say, focusOn(i, distance), playing(): whether this layer has the camera
export function createBilliards({ scene, camera, dom, labelRoot, sim, bodies, U, LOG_V, LOG_F, LOW, host }) {
  const own = Float64Array.from(bodies, (b) => b.radiusAU);  // sizes as in the catalogue
  const fx = createImpactFx({ scene, U, LOG_V, LOG_F, LOW });
  const grown = new Float64Array(sim.n), tag = document.createElement('div');
  tag.className = 'cue'; tag.hidden = true; labelRoot.append(tag);
  const known = new Uint8Array(MAX_SHARDS), remember = () => { const S = sim.shards; for (let s = 0; s < MAX_SHARDS; s++) known[s] = S && S.mass[s] > 0 ? 1 : 0; };
  let on = false, thrown = false, cue = null, due = null, lastTold = -1e9;
  // As drawn, so that what looks like a hit is one. At true size Mars is a hole 7000 km wide in a gap of 80 million.
  const reach = (i) => (sim.radius[i] > 0 ? bodies[i].radiusAU * Math.min(host.magOf(i), 100) : 0);
  const canThrow = (i) => i > 0 && !!sim.alive[i] && !sim.isMoon[i];

  function fling(i, v) {
    thrown = true; sim.breakup = true;
    for (let k = 0; k < sim.n; k++) grown[k] = reach(k);
    throwBody(sim, i, v); fx.comet(i, bodies[i].def.color); host.flung(i);
  }
  // the clock is set so that the hit comes after a few seconds; the camera waits where it will be
  function letFly(i, shot) {
    fling(i, shot.v);
    const p = host.params, days = shot.hit?.days ?? 60;
    p.speedExp = Math.min(1.7, Math.max(-0.5, Math.log10(days / 5))); p.reverse = false; host.shared.paused = false;
    if (shot.hit && shot.hit.body !== 0) host.focusOn(shot.hit.body, 0.1 * U + 6 * host.radiusOf(shot.hit.body));
    due = shot.hit && { i, at: sim.t + shot.hit.days };
    host.refresh();
    return { body: BODIES[i].name, kmS: +(Math.hypot(...shot.v) / KM_S).toFixed(1), hits: shot.hit ? BODIES[shot.hit.body].name : null, inDays: shot.hit ? +shot.hit.days.toFixed(1) : null };
  }

  // --- finger and mouse -----------------------------------------------------------------------------------
  function under(x, y, touch) {
    let best = -1, near = 1; const k = innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360), slack = touch ? 34 : 20;
    for (const b of bodies) {
      if (!canThrow(b.i) || !b.onScreen) continue;
      const r = (k * host.radiusOf(b.i)) / Math.max(1e-9, b.group.position.distanceTo(camera.position)), d = Math.hypot(b.sx - x, b.sy - y) / Math.max(slack, r + 8);
      if (d < near) { near = d; best = b.i; }
    }
    return best;
  }
  const right = new THREE.Vector3(), ahead = new THREE.Vector3();
  function velocity(dx, dy) { // the drag, laid on the plane of the planets
    const kmS = speedOf(Math.hypot(dx, dy)); if (!kmS) return null;
    camera.getWorldDirection(ahead); const tilt = Math.max(0.3, Math.abs(ahead.y)), over = ahead.y <= 0 ? 1 : -1;
    right.setFromMatrixColumn(camera.matrixWorld, 0); right.y = 0; right.normalize();
    ahead.set(right.z, 0, -right.x);                                  // away from the viewer
    const v = right.multiplyScalar(dx).addScaledVector(ahead, (-dy / tilt) * over).normalize().multiplyScalar(kmS * KM_S);
    return [v.x, -v.z, 0];
  }
  function draw() {
    const { i, dx, dy } = cue, v = velocity(dx, dy);
    cue.dirty = false; cue.shot = v && assist(cue.table, v);
    const s = cue.shot, h = s?.hit;
    fx.aim = s && { path: s.path, steps: s.steps, mark: h && { p: s.path.slice(3 * s.steps), r: host.radiusOf(h.body) } };
    const km = s && Math.round(Math.hypot(...s.v) / KM_S);
    tag.textContent = !s ? `${BODIES[i].name}: pull to where it should fly` : !h ? `${km} km/s` : h.body === 0 ? `${km} km/s · into the Sun`
      : `${km} km/s · hits ${the(BODIES[h.body].name)} at ${Math.round(h.kmS)} km/s: ${fate(largestLeft(sim.mass[i], sim.mass[h.body], h.kmS))}`;
  }
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  function drop() { cue = null; fx.aim = null; tag.hidden = true; }
  function grab(e) {
    if (!on || !host.playing()) return;
    if (cue) { if (cue.id !== e.pointerId) drop(); stop(e); return; }  // a second finger: never mind (the same one: touch.js hands it over from a name)
    if (e.button > 0) return;
    const name = e.target.closest?.('.label'), named = name ? bodies.findIndex((b) => b.label === name) : -1;
    const i = canThrow(named) ? named : under(e.clientX, e.clientY, e.pointerType !== 'mouse'); // the name of a star may lie over a planet
    if (i < 0) return;
    if (!name) { stop(e); try { dom.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } }
    cue = { id: e.pointerId, i, name, x: e.clientX, y: e.clientY, dx: 0, dy: 0, table: layTable(sim, i, { reach }), dirty: true, shot: null }; tag.hidden = false;
  }
  dom.addEventListener('pointerdown', grab, true); labelRoot.addEventListener('pointerdown', grab, true);
  addEventListener('pointermove', (e) => { if (cue?.id !== e.pointerId) return; cue.dx = e.clientX - cue.x; cue.dy = e.clientY - cue.y; cue.dirty = true; }, true);
  addEventListener('pointerup', (e) => {
    if (cue?.id !== e.pointerId) return;
    cue.dx = e.clientX - cue.x; cue.dy = e.clientY - cue.y; draw(); const { i, shot, name } = cue; drop();
    if (!sim.alive[i]) return;
    if (shot) host.threw(letFly(i, shot)); else if (!name) host.focusOn(i); // a tap: look at it, as ever (a name does that by itself)
  }, true);
  addEventListener('pointercancel', (e) => { if (cue?.id === e.pointerId) drop(); }, true);
  addEventListener('blur', drop);
  addEventListener('keydown', (e) => { if (cue && e.key === 'Escape') { drop(); e.stopImmediatePropagation(); } }, true);

  return {
    get on() { return on; }, get thrown() { return thrown; }, get aiming() { return !!cue; },
    turn(want) { on = want; if (!on) drop(); return on; },
    // for scripts: at a body (at), or with a velocity in km/s relative to the Sun, ecliptic axes. null: that cannot be done
    throwNow(name, { at, speed = 45, velocity: w } = {}) {
      const i = sim.index.get(name); if (i === undefined || !canThrow(i) || !host.playing()) return null;
      drop();
      const table = layTable(sim, i, { reach });
      if (Array.isArray(w)) { const l = Math.hypot(...w); if (w.length !== 3 || !w.every(Number.isFinite) || !(l > 0 && l <= FASTEST)) return null; const v = w.map((x) => x * KM_S); return letFly(i, { v, ...fly(table, v) }); }
      const j = sim.index.get(at); if (j === undefined || j === i || !(speed > 0 && speed <= FASTEST)) return null;
      const shot = shotAt(table, j, speed); return shot && letFly(i, shot);
    },
    // body i gets velocity v (relative to the Sun, AU/day), without aiming and without the camera
    shove(i, v) { due = null; fling(i, v); },
    // before the physics of a frame
    before(flying) {
      if (!thrown) return;
      if (due && (!sim.alive[due.i] || sim.t > due.at + 1)) due = null;
      if (due) host.params.speedExp = Math.min(host.params.speedExp, Math.log10(Math.max(0.4, (due.at - sim.t) / 1.2))); // slower towards the end, or nobody would see it
      if (flying) { sim.grown = null; return; }                       // on board everything has its true size
      for (let k = 0; k < sim.n; k++) grown[k] = reach(k); sim.grown = grown;
    },
    molten: (i) => i > 0 && i < sim.n && sim.radius[i] !== own[i],     // not the world it was: nothing to land on
    resized: (i) => { own[i] = sim.radius[i]; },                       // another body has taken this place (seatRock in system.js)
    // a collision has happened (with breakup). Returns what to say about it: '' for nothing, null for the usual words
    hit({ dead, into, kmS, left, pieces }) {
      if (kmS === undefined) return null;
      const a = bodies[dead], b = bodies[into], far = camera.position.distanceTo(b.group.position), R = Math.max(host.radiusOf(dead), into ? host.radiusOf(into) : 0);
      if (into) b.radiusAU = sim.radius[into];
      const small = own[dead] < 0.2 * own[into];
      fx.hit(into, a.def.color, b.def.color, Math.min(0.55 * far, Math.max(R * (small ? 6 : 14), 0.05 * far)), into === 0 ? 0.6 : small ? 0.55 : 0.8 + 0.6 * (1 - left), into ? b.tilt : null);
      if (pieces) { const S = sim.shards; let k = 0; for (let s = 0; s < S.n; s++) if (S.mass[s] > 0 && !known[s]) fx.piece(s, (k++ % 2 ? a : b).def.color); }
      remember();
      if (into === 0) return null;
      const now = performance.now(); if (sim.defs[dead].parent && now - lastTold < 6000) return '';
      lastTold = now;
      const x = the(BODIES[dead].name), y = the(BODIES[into].name), v = Math.round(kmS);
      if (!pieces) return `${cap(x)} met ${y} at ${v} km/s, and they are one world now. It is still called ${BODIES[into].name}: the heavier one keeps the name.`;
      if (left > 0.5) return `${cap(x)} hit ${y} at ${v} km/s. ${pieces} pieces got away with ${Math.round(100 * (1 - left))} % of the mass. Some of them will be back.`;
      return `${cap(x)} hit ${y} at ${v} km/s: ${pieces} pieces. The largest one, with ${left < 0.1 ? 'less than a tenth' : `${Math.round(left * 100)} %`} of the mass, is still called ${BODIES[into].name}, out of politeness.`;
    },
    // pieces that came down since the last frame
    fallback() {
      const S = sim.shards; if (!S?.hits.length) return false;
      for (const i of S.hits) if (sim.alive[i]) { if (i) bodies[i].radiusAU = sim.radius[i]; fx.hit(i, '#ffb050', bodies[i].def.color, Math.max(host.radiusOf(i) * 3.5, 0.02 * camera.position.distanceTo(bodies[i].group.position)), 0.45, null); }
      S.hits.length = 0; remember();
      return true;
    },
    // everything back on the table
    reset() {
      drop(); thrown = false; due = null; sim.breakup = false; sim.grown = null; sim.shards = null; known.fill(0); fx.reset();
      bodies.forEach((b, i) => { b.radiusAU = own[i]; if (i) sim.radius[i] = own[i]; });
    },
    update(dt, view) {
      if (cue) { if (cue.dirty) draw(); const b = bodies[cue.i], x = Math.max(8, Math.min(innerWidth - tag.offsetWidth - 8, b.sx + 14)); tag.style.transform = `translate(${x.toFixed(0)}px,${Math.max(8, b.sy - 44).toFixed(0)}px)`; }
      if (thrown || cue || fx.busy) fx.update(dt, view);
      fx.busy = thrown || !!cue;                                      // one more frame after the last, to put things away
    },
  };
}
