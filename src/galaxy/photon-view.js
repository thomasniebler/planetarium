// The journey of a particle of light (photon.js), as one sees it: acts, camera, the card with the clocks. What this file knows
// about the page comes in as `host`. Acts: 'sun' (its own picture, photon-look.js), 'space' (the page's planets, true sizes),
// 'air' (white, while the ground is being built), 'ground' (the real Würzburg), 'eye' and 'end'.
import * as THREE from 'three';
import { BOIL, BOIL_YEARS, C_KMS, LIGHT_RADIUS_S, big, clock, collisions, epitaph, flown, inside, kindOfLight, walkOut, watched, years } from './photon.js';
import { createCompany, createEye, createInside } from './photon-look.js';

const AU_KM = 149597870.7, T_WALK = 26, T_BOIL = 7, T_SPACE = 44, T_GROUND = 9, T_EYE = 3, STOP_KM = 450;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// on a tall screen the card covers the lower half, so what one looks at moves up by this share of half the height
const lift = () => (innerHeight > innerWidth ? 0.34 : 0);
const PUSHES = ['You push outwards. The next electron sends you back in.', 'Outwards again! And in again.', 'That was the right way. For a millimetre.', 'The Sun has noticed your effort. It does not care.', 'You are pushing against a trillion trillion electrons.', 'Any direction is fine. You will not keep it.'];

// host: { renderer, low, still(): less motion wanted?, start(): a fresh page, or false; space(): board; sky(): { toSun: [x, y, z] AU from the Earth, spot: [x, y, z] AU: Würzburg
// from the Earth's centre, planets: [{ name, s }] light seconds from the Sun }; fly(rel, quat); land(): Promise; ground(): { sun, eye } | null; film({ pos, at, fov } | null); stay(); leave(); emit }
export function createPhoton({ root, veil, host }) {
  root.innerHTML = `<header><b>You are light</b><span></span><button type="button" data-do="end" aria-label="Close">×</button></header>
    <div class="ph-now"><canvas width="184" height="184" role="img" aria-label="Your way through the Sun"></canvas><div><b class="ph-big"></b><small></small><small></small></div></div>
    <p role="status"></p><div class="ph-do"></div><p class="ph-note"></p>`;
  const $ = (q) => root.querySelector(q), head = $('header span'), chart = $('canvas'), big_ = $('.ph-big'), [one, two] = root.querySelectorAll('.ph-now small'), text = $('p[role=status]'), row = $('.ph-do'), note = $('.ph-note'), ink = chart.getContext('2d');
  root.hidden = true;
  let act = null, t = 0, trips = 0, run = null, inner = null, company = null, eye = null, shown = '', tick = 0, mark = 0;
  const look = { yaw: 0, pitch: 0 }, V = () => new THREE.Vector3(), d = V(), p = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), rel = new THREE.Quaternion();
  const say = (s) => { if (text.textContent !== s) text.textContent = s; };
  function buttons(list) { const s = list.map(([id, label]) => `<button type="button" data-do="${id}">${label}</button>`).join(''); if (s !== shown) { shown = s; row.innerHTML = s; } }
  const veiled = (on, colour) => { if (colour) veil.style.setProperty('--c', colour); veil.classList.toggle('on', on); };
  function to(next) { act = next; t = 0; tick = 0; look.yaw = look.pitch = 0; host.emit({ what: { sun: 'born', space: 'out', air: 'air', ground: 'ground', eye: 'eye', end: 'absorbed' }[next], ...(next === 'end' && { years: Math.round(run.walk.years), pushes: run.pushes }) }); words(); }

  function start(seed = Math.floor(Math.random() * 4294967296)) {
    if (host.start() === false) return false;
    run = { seed: seed >>> 0, walk: walkOut(seed), pushes: 0, r: 0, i: 0, carried: false, u: 0, s: 0, real: false, back: null, told: new Set(), sky: null, landed: null, here: null };
    d.fromArray(run.walk.at.at(-1)).normalize(); p.crossVectors(d, Math.abs(d.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : X).normalize(); run.e1 = d.clone().multiplyScalar(0.8).addScaledVector(p, -0.6).toArray(); run.e2 = d.clone().multiplyScalar(0.6).addScaledVector(p, 0.8).toArray();
    inner?.dispose(); inner = createInside(host.low); root.hidden = false; document.body.classList.add('photon'); drawSun(true); to('sun'); return true;
  }
  // how: 'stay' on the bridge, or nothing: wherever that leaves one
  function end() {
    if (!act) return false; const was = act; act = null; root.hidden = true; document.body.classList.remove('photon'); delete document.body.dataset.photon; delete root.dataset.act; veiled(false); shown = '';
    for (const x of [inner, company, eye]) x?.dispose(); inner = company = eye = null; run.over = true; host.film(null);
    if (was === 'ground' || was === 'eye' || was === 'end') host.stay(); else if (was !== 'sun') host.leave();
    host.emit({ what: 'closed' }); return true;
  }
  function act_(what) {
    if (what === 'again') return start(); if (!act) return false;
    if (what === 'end' || what === 'stay') return end();
    if (what === 'push') { if (act !== 'sun' || run.carried) return false; run.pushes++; inner.bump(); say(PUSHES[(run.pushes - 1) % PUSHES.length]); run.hold = 3.5; return true; }
    if (what === 'skip') { if (act === 'sun') { if (!run.carried) t = T_WALK; else t = T_WALK + T_BOIL; } else if (act === 'space') { run.real = false; run.u = Math.max(run.u, watched(run.total - 1.6, run.total)); } else if (act === 'ground') t = Math.max(t, T_GROUND); else return false; tick = 0; return true; }
    if (act !== 'space') return false;
    if (what === 'back') { run.back = !facingBack(); look.yaw = look.pitch = 0; tick = 0; return true; }
    if (what === 'real') { run.real = !run.real; if (!run.real) run.u = watched(run.s, run.total); tick = 0; return true; }
    return false;
  }
  const facingBack = () => run.back ?? run.u < 0.17;
  row.addEventListener('click', (e) => { const w = e.target.dataset?.do; if (w) { act_(w); e.target.blur(); } }); $('header button').onclick = () => end();
  for (const k of ['keydown', 'keyup']) addEventListener(k, (e) => {      // (the ship's and the feet's keys mean nothing to light)
    if (!act || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || e.target.closest?.('#ideas, input, select, textarea')) return;
    if (e.key === 'Tab' || (root.contains(e.target) && /^(Enter|Space)$/.test(e.code))) return;
    e.stopImmediatePropagation(); if (k === 'keyup' || e.repeat) return;
    if (e.key === 'Escape') end(); else if (e.code === 'Space') { e.preventDefault(); act_(act === 'sun' ? 'push' : 'back'); } else if (e.code === 'KeyN') act_('skip');
  }, true);
  let grab = null; const canvas = host.renderer.domElement;
  addEventListener('pointerdown', (e) => { if (act && e.target === canvas) grab = [e.clientX, e.clientY]; }, true); addEventListener('pointerup', () => { grab = null; }, true); addEventListener('pointercancel', () => { grab = null; }, true);
  addEventListener('pointermove', (e) => { if (!grab || !act) return; look.yaw -= (e.clientX - grab[0]) * 0.005; look.pitch = Math.max(-1.4, Math.min(1.4, look.pitch + (e.clientY - grab[1]) * 0.005)); grab = [e.clientX, e.clientY]; }, true);

  // ---- the Sun, cut open, with the way so far
  const base = document.createElement('canvas'), line = base.getContext('2d'); base.width = base.height = chart.width;
  function drawSun(fresh) {
    const S = chart.width, c = S / 2, R = c - 4, at = run.walk.at, P = (v) => [c + (v[0] * run.e1[0] + v[1] * run.e1[1] + v[2] * run.e1[2]) * R, c - (v[0] * run.e2[0] + v[1] * run.e2[1] + v[2] * run.e2[2]) * R];      // (cut so that the way out lies in the picture)
    if (fresh) { const g = line.createRadialGradient(c, c, 0, c, c, R); for (const [k, v] of [[0, '#e8f6ff'], [0.12, '#7cc6ff'], [0.3, '#8a4bd8'], [0.55, '#c22e7c'], [0.71, '#d9481f'], [0.72, '#ff9b30'], [1, '#ffd36b']]) g.addColorStop(k, v); line.clearRect(0, 0, S, S); line.globalAlpha = 0.62; line.fillStyle = g; line.beginPath(); line.arc(c, c, R, 0, 7); line.fill(); line.globalAlpha = 1; line.lineJoin = 'round'; line.strokeStyle = 'rgba(255,255,255,.82)'; line.lineWidth = 1.3; run.drawn = 0; }
    line.beginPath(); line.moveTo(...P(at[run.drawn])); while (run.drawn < run.i) line.lineTo(...P(at[++run.drawn])); line.stroke(); ink.clearRect(0, 0, S, S); ink.drawImage(base, 0, 0);
    const last = at[run.i], now = last.map((v) => v * (run.carried ? run.r / BOIL : 1)); if (run.carried) { ink.strokeStyle = '#fff'; ink.lineWidth = 2; ink.beginPath(); ink.moveTo(...P(last)); ink.lineTo(...P(now)); ink.stroke(); }
    ink.fillStyle = '#fff'; ink.shadowColor = '#fff'; ink.shadowBlur = 12; ink.beginPath(); ink.arc(...P(now), 4.5, 0, 7); ink.fill(); ink.shadowBlur = 0;
  }
  const ageNow = () => (run.carried ? run.walk.years + BOIL_YEARS * smooth(BOIL, 1, run.r) : run.walk.years * run.i / (run.walk.at.length - 1));

  // ---- each picture
  function step(dt) {
    if (!act) return; t += dt; mark = dt; if (run.hold > 0) run.hold -= dt;
    if (act === 'sun') stepSun(dt); else if (act === 'space') stepSpace(dt); else if (act === 'ground') stepGround(dt); else if (act === 'eye' || act === 'end') stepEye(dt);
    if (act && (tick -= dt) < 0) { tick = 0.1; words(); }
  }
  function stepSun(dt) {
    const at = run.walk.at; if (!run.carried) { run.i = Math.min(at.length - 1, Math.floor(at.length * t / T_WALK)); run.r = Math.hypot(...at[run.i]); if (t >= T_WALK) { run.i = at.length - 1; run.carried = true; } }
    if (run.carried) { const k = (t - T_WALK) / T_BOIL; run.r = BOIL + (1 - BOIL) * Math.min(1, k); if (k > 0.88) veiled(true, '#fff3d6'); if (k >= 1.05) { leaveSun(); return; } }
    inner.step(dt, run.r, run.carried, look);
  }
  function leaveSun() {
    host.space(); run.sky = host.sky(); d.fromArray(run.sky.toSun); run.total = d.length() * AU_KM / C_KMS - LIGHT_RADIUS_S; host.prepare(); inner.dispose(); inner = null; company = createCompany(host.low); to('space'); stepSpace(0); setTimeout(() => act === 'space' && veiled(false), 350);
  }
  // where one is: on the straight line from the Sun to the place, `left` km before it
  function stepSpace(dt) {
    if (run.real) run.s = Math.min(run.total, run.s + dt); else { run.u = Math.min(1, run.u + dt / T_SPACE); run.s = flown(run.u, run.total); }
    const left = (run.total - run.s) * C_KMS; if (left < STOP_KM && act === 'space') { arrive(); return; }
    place(Math.max(left, STOP_KM));
  }
  let turned = 1;
  function place(left) {
    d.fromArray(run.sky.toSun).normalize(); p.fromArray(run.sky.spot).addScaledVector(d, left / AU_KM); m.lookAt(p, p.clone().sub(d), Y); q.setFromRotationMatrix(m);
    const want = facingBack() && act === 'space' ? 1 : 0; if (t < 0.05) turned = want; turned += (want - turned) * (1 - Math.exp(-2.2 * mark)); if (Math.abs(turned - want) < 1e-3) turned = want;
    q2.setFromAxisAngle(Y, turned * Math.PI + look.yaw).multiply(rel.setFromAxisAngle(X, -look.pitch - 0.41 * lift())); q.multiply(q2); host.fly(p.toArray(), q); rel.copy(q2).invert();
  }
  // into the air: the ground is built behind the white
  function arrive() {
    veiled(true, '#cfe6ff'); to('air'); const mine = run;
    setTimeout(async () => {
      if (run !== mine || act !== 'air') return; let ok = false; try { ok = await host.land(); } catch (e) { console.error(e); }
      if (run !== mine || act !== 'air') return; if (!ok) { end(); return; } company?.dispose(); company = null; eye = createEye(host.low); to('ground');
    }, 800);
  }
  function stepGround(dt) {
    if (!run.here) { run.here = host.ground(t > 9); if (!run.here) { t = Math.min(t, 9.5); return; } run.wait = 0; }
    else run.here = host.ground(true) ?? run.here;      // (nobody stands quite still)
    const { sun, eye: e, dark } = run.here; eye.u.uSkin.value.set(...(dark ? [0.4, 0.24, 0.17] : [0.8, 0.56, 0.44])); eye.u.uBrown.value = dark ? 1 : 0; if (run.wait < 1.2) { run.wait += dt; t = 0; } else if (veil.classList.contains('on')) veiled(false);      // (the houses and people near by come in the first pictures)
    const k = Math.min(1, t / T_GROUND), far = 2600 * Math.exp(-Math.log(2600 / 0.36) * (0.35 * k + 0.65 * k * k)); p.fromArray(sun).multiplyScalar(far).add(d.fromArray(e)); run.far = far;
    const fov = 62 - 24 * smooth(30, 0.5, far), at = V().copy(Y).addScaledVector(d.fromArray(sun), -sun[1]).normalize().multiplyScalar(-far * lift() * Math.tan(fov * Math.PI / 360)).add(d.fromArray(e)); host.film({ pos: p.toArray(), at: at.toArray(), fov });
    const u = eye.u; u.uA.value = smooth(0.75, 0.4, far); u.uNear.value = 0; u.uOpen.value = 1; u.uT.value += dt; if (k >= 1) { u.uA.value = 1; to('eye'); }
  }
  function stepEye(dt) {
    const u = eye.u; u.uT.value += dt; u.uA.value = 1; u.uGaze.value.set(0.012 * Math.sin(u.uT.value * 1.1), 0.008 * Math.sin(u.uT.value * 1.7));
    if (act === 'eye') { const k = t / T_EYE; u.uNear.value = 0.9 * k * k; u.uOpen.value = 1 - smooth(0.52, 0.86, k); u.uGlow.value = 0.35 * k ** 6; if (k >= 1) { trips++; to('end'); } return; }
    u.uGlow.value = 0.35 * Math.exp(-3 * t); u.uRed.value = 0.85 * smooth(0, 0.12, t) * Math.exp(-1.1 * Math.max(0, t - 0.4)); u.uNear.value = 0.9 * Math.exp(-0.7 * Math.max(0, t - 1.2));
    const w = (t - 2.6) % 5.2, shut = t < 2.6 ? 1 : t < 3.1 ? 1 - smooth(2.6, 3.1, t) : Math.max(0, 1 - Math.abs(w - 5) / 0.13); u.uOpen.value = 1 - shut; if (t > 3) u.uGaze.value.x += 0.13 * smooth(3.4, 3.8, t) - 0.2 * smooth(5.4, 5.7, t) + 0.07 * smooth(7, 7.3, t);
  }

  function words() {
    if (!act) return; const free = !(run.hold > 0), was = root.dataset.act; if (was !== act) root.dataset.act = document.body.dataset.photon = act;
    if (act === 'sun') {
      const n = inside(run.r), age = ageNow(); head.textContent = run.carried ? '2 of 4 · the boiling gas' : '1 of 4 · inside the Sun'; big_.textContent = years(age);
      one.textContent = `${run.r > 0.999 ? 5500 : n.kelvin > 2e6 ? `${(n.kelvin / 1e6).toFixed(1)} million` : (Math.round(n.kelvin / 1000) * 1000).toLocaleString('en')} °C · ${kindOfLight(n.nm)}`; two.textContent = run.carried ? 'carried by gas, in about a month' : `${big(collisions(age))} collisions`; drawSun();
      if (free) say(run.carried ? 'The gas is cool enough here to swallow you, and boils. It takes you up with it.' : t < 7 ? 'Born in the core. The surface is 2.3 light seconds away. You will need rather longer.' : t < 13 ? 'Something is in the way every millimetre, and each time you leave in any direction at all.' : t < 19 ? (run.r < 0.3 ? 'Still near the middle. Nothing has gone wrong, this is how it works.' : 'You have been this far out before. And in again.') : run.walk.years > 60000 ? 'When you set out there were Neanderthals. There are not any more.' : 'A quick one, as these things go. Most of the others are still in here.');
      note.textContent = 'Computed: this walk, its time and temperatures. Invented: the colours, and that you stay the same particle; really each collision swallows one and sends out another.'; buttons(run.carried ? [['skip', 'Skip ahead']] : [['push', 'Push outwards'], ['skip', 'Skip ahead']]);
    } else if (act === 'space' || act === 'air') {
      const left = Math.max(0, run.total - run.s), rate = run.real ? 1 : (flown(Math.min(1, run.u + 1e-4), run.total) - flown(run.u, run.total)) / (1e-4 * T_SPACE); head.textContent = '3 of 4 · on the way'; big_.textContent = act === 'air' ? clock(run.total) : `${clock(run.s)} of ${clock(run.total)}`;
      const km = left * C_KMS; one.textContent = `${km > 2e6 ? `${(km / 1e6).toFixed(1)} million` : (Math.round(km / 1000) * 1000).toLocaleString('en')} km to go`; two.textContent = `your own clock: 0:00 · ${run.real ? 'real time' : rate > 1.3 ? `${Math.round(rate)}× faster` : rate < 0.75 ? `${Math.round(1 / rate)}× slower` : 'real time'}`;
      const passed = run.sky.planets.filter((b) => b.s < run.s + LIGHT_RADIUS_S && b.s < run.total).at(-1);
      say(act === 'air' ? 'Air. The blue ones among you are thrown out of the way: that is the sky.' : left < 0.9 ? 'Germany. It is noon there, and somebody is standing on a bridge.' : left < 6 ? 'The Moon’s distance: 1.3 seconds to go. Look for something blue.' : passed ? `As far out as ${passed.name}. ${passed.name === 'Mercury' ? 'The others beside you left with you, and nobody overtakes anybody.' : 'If the Sun went out now, the Earth would hear of it after you.'}` : run.s < 4 ? 'Out! That was the Sun. From here on nothing is in the way.' : `Straight ahead for ${clock(run.total)} minutes. The Earth is not there yet: it still has 15,000 km to go, too.`);
      note.textContent = 'Real: distances, sizes and places of the planets, and the time. Invented: the view. For light no time passes on the way.'; buttons(act === 'air' ? [] : [['back', facingBack() ? 'Look ahead' : 'Look back'], ['real', run.real ? 'Faster' : `Real time (${clock(run.total)})`], ['skip', 'Skip ahead']]);
    } else if (act === 'ground') {
      head.textContent = '4 of 4 · Würzburg'; const f = run.far ?? 2600; big_.textContent = f > 1.5 ? `${f > 10 ? Math.round(f) : f.toFixed(1)} m` : `${Math.round(f * 100)} cm`; one.textContent = 'to go'; two.textContent = 'the last 0.00001 seconds, stretched'; say(f > 120 ? 'The old bridge over the Main. There is a tourist on it, looking at the Sun.' : 'Of all the places in the universe, right into this eye.'); buttons([['skip', 'Skip ahead']]); note.textContent = 'Real: town, bridge and the Sun’s place. Invented: the tourist.';
    } else if (act === 'eye') { big_.textContent = 'Nearly'; one.textContent = two.textContent = ''; say('A pupil. After all this time somebody will see you.'); buttons([]); note.textContent = ''; } else {
      const e = epitaph({ years: run.walk.years + BOIL_YEARS, seconds: run.total, pushes: run.pushes, turn: trips - 1 }); head.textContent = ''; big_.textContent = e.title; one.textContent = two.textContent = ''; say(`${e.text} ${e.pushes}`); note.textContent = 'The tourist has not noticed anything. Drawn: the eye. Another trip is another walk.'; buttons([['again', 'Once more'], ['stay', 'Get off in Würzburg']]);
    }
  }
  return {
    start, end, act: act_, step, get on() { return !!act; }, get flying() { return act === 'space' || act === 'air'; }, get drawn() { return act === 'sun' || act === 'eye' || act === 'end'; }, get grounded() { return act === 'ground'; },
    // the whole picture ('sun', 'eye', 'end')
    render(aspect) { if (act === 'sun') inner.render(host.renderer, aspect); else eye?.render(host.renderer, aspect, lift()); },
    // over the page's picture: company on the way, the eye as it comes near
    over(dt, aspect) {
      if (act === 'space') { const pace = run.real ? 0.05 : Math.sin(Math.PI * Math.min(1, run.u)) ** 2; company.render(host.renderer, host.still() ? 0 : dt, rel, aspect, pace, smooth(0, 3, run.s) * smooth(0.02, 0.5, run.total - run.s)); }
      else if (act === 'ground' && eye.u.uA.value > 0) eye.render(host.renderer, aspect, lift());
    },
    // as plain numbers, for window.planetarium
    get state() { return act && { act, seed: run.seed, pushes: run.pushes, radius: +run.r.toFixed(4), years: Math.round(ageNow()), seconds: +run.s.toFixed(2), ofSeconds: run.total ? +run.total.toFixed(2) : null, kmToGo: act === 'space' ? Math.round((run.total - run.s) * C_KMS) : null, realTime: run.real }; },
  };
}
