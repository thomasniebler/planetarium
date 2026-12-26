// "Light at 30 km/h": what there is to do with it in Würzburg. Two clocks, flashes that crawl down the street, and a speed
// camera that has to chase whoever it has caught. The physics is in slowlight.js, the picture in slowview.js.
import * as THREE from 'three';
import { C, KMH, TOP, betaOf, gammaOf, dopplerAt, runnerwards } from './slowlight.js';
import { createBox, createSign, develop } from './speedtrap.js';

const AFAR = 5000;                    // m from the middle of the town: there light is fast again
const ECHO_ENDS = 700;                // m of light way
const FLASH = [0.55, 0.85, 1.15], RED = [1.7, 0.45, 0.28];
const s1 = (v) => v.toFixed(1), clock = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// hooks: H(x, z), free(x, z): is there room for a post, say(text, s), event(e), photo(eye, target) → canvas or null, buttons: { flash(), stop() }
// three flashes can be under way at once; the oldest makes room, but never the one that is after somebody
export function makeRoom(echoes, keep = null) { if (echoes.length > 2) echoes.splice(echoes.findIndex((e) => e !== keep), 1); return echoes; }

export function createSlowTown({ scene, low, hooks }) {
  let on = false, own = 0, town = 0, pace = 0, box = null, sign = null, up = false, wait = 0, chase = null, due = null, el = null, letter = null, parts = null, said = 0, tick = 0, gone = 0;
  const b = new THREE.Vector3(), v = new THREE.Vector3(), dir = new THREE.Vector3(), echoes = [], hits = [], best = { kmh: 0, caught: 0 };

  function show() {
    el = document.createElement('section'); el.id = 'slowlight'; el.setAttribute('aria-label', 'Light at 30 km/h');
    el.innerHTML = `<header><b>Light: ${KMH} km/h</b><span>limit invented, formulas real</span></header>
      <div class="sl-speed"><strong></strong><i><s></s></i><small></small></div>
      <div class="sl-clocks"><div><small>Your watch</small><b></b></div><div><small>Town hall clock</small><b></b></div><div><small>You are younger by</small><b></b></div></div>
      <p class="sl-now" role="status"></p><div class="sl-do"><button type="button">Flash</button><button type="button">Fast light again</button></div>`;
    const q = (s) => el.querySelector(s), all = el.querySelectorAll('.sl-clocks b'), [flashB, stopB] = el.querySelectorAll('button');
    parts = { speed: q('.sl-speed strong'), bar: q('.sl-speed s'), small: q('.sl-speed small'), own: all[0], town: all[1], gap: all[2], now: q('.sl-now') };
    flashB.onclick = () => { flashB.blur(); flash(); }; stopB.onclick = () => { stopB.blur(); stop(); };
    for (const x of [flashB, stopB]) x.addEventListener('keydown', (e) => { if (/^(Space|Enter)/.test(e.code)) e.stopPropagation(); });
    document.body.append(el);
  }
  function start() {
    if (on) return true; on = true; own = town = pace = wait = said = 0; b.set(0, 0, 0); best.kmh = best.caught = 0; if (typeof document !== 'undefined' && document.body?.append) try { show(); } catch { el = null; }
    hooks.event({ type: 'slowlight', on: true, kmh: KMH }); return true;
  }
  function stop(text = 'Light is back to 299,792 km per second. The town hall clock is being set back by hand.') {
    if (!on) return false; on = false; takeDown(); echoes.length = hits.length = 0; chase = due = null; el?.remove(); el = parts = null; closeLetter(); b.set(0, 0, 0);
    if (text) hooks.say(text, 6); hooks.event({ type: 'slowlight', on: false, youngerS: +(town - own).toFixed(1) }); return true;
  }
  const spare = () => makeRoom(echoes, chase?.e);
  // the visitor's own flash: light leaves in all directions and comes back from the walls one after another
  let me = new THREE.Vector3();
  function flash() {
    if (!on) return false; spare().push({ at: me.clone(), s: 0, colour: FLASH, mine: true });
    if (!said) { said = 1; hooks.say('That was the flash. The light crawls out at 30 km/h, and you see each wall once it is back.', 6); } hooks.event({ type: 'slowflash' }); return true;
  }

  function takeDown() { if (box) scene.remove(box.group, sign); up = false; }
  // the speed camera goes up ahead of whoever runs, beside the way, where there is room
  function putUp() {
    if (!box) { box = createBox(low, 'Relativitätsdezernat', [1.6, 0.4, 0.25]); sign = createSign(low, KMH); }
    for (const far of [48, 40, 58, 32, 70]) for (const side of [4, -4, 2.6, -2.6, 5.5, -5.5]) {
      const x = me.x + dir.x * far - dir.z * side, z = me.z + dir.z * far + dir.x * side; if (!hooks.free(x, z)) continue;
      const sx = x - dir.x * 16, sz = z - dir.z * 16; box.group.position.set(x, hooks.H(x, z), z); sign.position.set(sx, hooks.H(sx, sz), sz);
      box.group.rotation.set(0, Math.atan2(dir.x, dir.z), 0); sign.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0);      // (it looks after those who have passed)
      if (hooks.free(sx, sz)) scene.add(sign); scene.add(box.group); up = true; return;
    }
    wait = 2;
  }
  function camera(dt, speed) {
    wait -= dt; const beta = betaOf(speed), run = beta > 0.42; if (run) dir.set(v.x, 0, v.z).normalize();
    if (!up) { if (run && wait <= 0) putUp(); return; }
    const p = box.group.position, dx = me.x - p.x, dz = me.z - p.z, d = Math.hypot(dx, dz); if (d > 260 && !chase) { takeDown(); return; }
    const past = run ? dx * dir.x + dz * dir.z : 0;
    if (!chase && !due && wait <= 0 && past > 3 && past < 22 && d < 26) {
      const lens = p.clone().setY(p.y + 2.52); wait = 25; const e = { at: lens, s: 0, colour: RED, box: true }; spare().push(e);
      chase = { e, own, town, kmh: beta * KMH, from: d, most: d }; hooks.event({ type: 'slowlight-camera', kmh: +chase.kmh.toFixed(1) }); hooks.say('The speed camera has flashed. You cannot see it: its light is still running after you.', 5);
    }
    if (chase) {
      const gap = chase.gap = me.distanceTo(chase.e.at) - chase.e.s; chase.most = Math.max(chase.most, gap);
      if (gap <= 0) {
        const c = chase; chase = null; best.caught++; const t = own - c.own, T = town - c.town, D = dopplerAt(lookTo(c.e.at), b.toArray());
        hooks.say(`Caught. The flash was after you for ${s1(T)} s by the town hall clock, ${s1(t)} s by yours${D < 0.8 ? ', and arrives as a dull red' : ''}.`, 6); hooks.event({ type: 'slowlight-caught', ownS: +t.toFixed(2), townS: +T.toFixed(2), kmh: +c.kmh.toFixed(1) });
        due = { t: 2.5, kmh: c.kmh, own: t, town: T, photo: hooks.photo(...sight(c.e.at)) }; if (due.photo) due.photo = develop(due.photo, `WÜRZBURG  LIMIT ${KMH}  MEASURED ${s1(c.kmh)} km/h`);
      }
    }
  }
  // from just outside the box down the street, wide enough to show some of it
  const sight = (lens) => { const d = me.clone().setY(me.y - 0.5).sub(lens), far = d.length(); d.divideScalar(far); return [lens.clone().addScaledVector(d, 0.6), lens.clone().addScaledVector(d, 0.6 + Math.min(8, far * 0.5))]; };
  const lookTo = (p) => { const d = p.clone().sub(me).normalize(); return runnerwards(d.toArray(), b.toArray()); };

  function closeLetter() { clearTimeout(gone); letter?.remove(); letter = null; }
  function showLetter(d) {
    closeLetter(); const row = (a, x) => `<tr><td>${a}</td><th>${x}</th></tr>`; letter = document.createElement('section'); letter.id = 'slow-letter'; letter.setAttribute('role', 'status');
    letter.innerHTML = `<div class="from"><span>Ordnungsamt Würzburg, Relativitätsdezernat</span><span>No. c-${String(best.caught).padStart(4, '0')}</span></div><h3>Verfahren eingestellt <small>(case dropped)</small></h3>
      <div class="both"><div data-photo></div><table>${row('Measured', `${s1(d.kmh)} km/h`)}${row('Allowed', `${KMH} km/h`)}${row('Too fast by', '0 km/h')}${row('Flash on its way', `${s1(d.town)} s`)}${row('By your watch', `${s1(d.own)} s`)}</table></div>
      <p>Nobody can be faster than ${KMH} km/h here: it is not only the limit, it is the speed of light. This camera has therefore never earned a cent. The photo shows the place where you had just been.</p>
      <p class="made-up">The office is invented. The two times are computed, and both are right.</p>`;
    letter.onclick = closeLetter; document.body.append(letter); if (d.photo) letter.querySelector('[data-photo]').append(d.photo); gone = setTimeout(closeLetter, 16000);
  }

  function write(speed) {
    if (!parts) return; const beta = betaOf(speed), g = gammaOf(speed), kmh = beta * KMH; best.kmh = Math.max(best.kmh, kmh);
    parts.speed.textContent = `${s1(kmh)} km/h`; parts.bar.style.width = `${(100 * beta).toFixed(1)}%`; parts.small.textContent = `${Math.round(100 * beta)} % of light`;
    parts.own.textContent = clock(own); parts.town.textContent = clock(town); parts.gap.textContent = `${s1(town - own)} s`;
    const e = echoes.findLast?.((x) => x.mine);
    parts.now.textContent = chase ? `The flash is ${s1(Math.max(0, chase.gap))} m behind you${chase.gap > 0 && beta > 0.05 ? ` and gains ${s1(C * (1 - beta))} m every second` : ''}. You cannot see it coming.`
      : beta > 0.3 ? `The street ahead has shrunk to ${Math.round(100 / g)} % of its length. Light from there arrives with ${s1(dopplerAt([0, 0, -1], [0, 0, -beta]))} times its frequency.`
        : e ? `Your flash is back from walls ${Math.round(e.s / 2)} m away.` : beyondMoon();
  }
  const beyondMoon = () => (matchMediaTouch() ? 'Push the stick all the way and keep running. Then look back.' : 'Hold Shift and W, and keep running. Then look back. L: flash.');
  const matchMediaTouch = () => document.body.classList.contains('touch');

  return {
    get on() { return on; }, start, stop, flash,
    get beta() { return b; }, get echoes() { return echoes; },
    get at() { return up ? box.group.position : null; }, hit() { if (!up) return; takeDown(); chase = null; wait = 15; },
    info: () => (on ? { kmh: KMH, speedKmh: +(b.length() * KMH).toFixed(2), beta: +b.length().toFixed(4), gamma: +(1 / Math.sqrt(1 - b.lengthSq())).toFixed(4), ownS: +own.toFixed(2), townS: +town.toFixed(2), flashBehindM: chase ? +chase.gap?.toFixed(1) : null, caught: best.caught } : null),
    // how fast one may run by now: longer and longer strides, as long as one keeps running
    stride(speed, dt) { if (speed < 3) { pace = Math.max(0, pace - 20 * dt); return speed; } pace = Math.min(TOP - speed, pace + 2.2 * dt); return speed + pace; },
    // something that happens when light has been there and back: metres each way
    later(m, f) { hits.push({ s: 2 * m, f }); },
    // eye, vel: metres of the site, m/s by one's own watch; far: from the middle of the town. → how many seconds pass in the town in one of one's own
    update(dt, eye, vel, far) {
      if (!on) return 1; if (far > AFAR) { stop('You have left the town. Out here light is in a hurry again.'); return 1; }
      me.copy(eye); v.set(vel.x, 0, vel.z); const speed = v.length(), g = gammaOf(speed), T = dt * g; own += dt; town += T;
      b.copy(v).multiplyScalar(betaOf(speed) / (speed || 1));
      for (const e of [...echoes]) { e.s += C * T; if (e.s > ECHO_ENDS && chase?.e !== e) echoes.splice(echoes.indexOf(e), 1); }
      for (const h of [...hits]) if ((h.s -= C * T) <= 0) { hits.splice(hits.indexOf(h), 1); h.f(); }
      camera(dt, speed); if (due && (due.t -= dt) < 0) { const d = due; due = null; if (el) showLetter(d); }
      if (box) { const e = echoes.find((x) => x.box), late = e ? e.s - me.distanceTo(e.at) : -1, o = late > 0 ? Math.exp(-late * 0.6) : 0; box.flash.material.opacity = o; box.flash.visible = o > 0.01; }
      if ((tick -= dt) <= 0) { tick = 0.1; write(speed); } return g;
    },
    carry(M, Q) { for (const e of echoes) e.at.applyMatrix4(M); if (up) for (const o of [box.group, sign]) { o.position.applyMatrix4(M); o.quaternion.premultiply(Q); } },
  };
}
