// The Universe That Forgot Itself: the panel, the clock and the order of things. The story is made in lineages.js, the picture
// in encounter-view.js, and the page gives a host that knows the camera and the catalogue:
//   why()            → null, or why it does not work here and now
//   ready()          → a promise: the catalogue is there
//   local(star)      → its place in light-years from the Sun, or null
//   arrive(star)     → make it the focus
//   fly(kpc, dir)    → bring the camera to this distance from the focus, seen from this side (a unit vector, or null)
//   star(v), sun(v)  → where the meeting star and the Sun are on the page
//   holds()          → false once the camera is no longer looking at the meeting star
//   quiet(on)        → put the constellation figures away while it runs, and back afterwards
//   changed(state)
import * as THREE from 'three';
import { RULES, SUBJECTS, encounter, judge, reconcile, sharedPast, starsOf } from './lineages.js';
import { T, R, yearAt, createEncounterView } from './encounter-view.js';
import { LY_KPC } from './skymath.js';

const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MARK = { right: 'as it was', wrong: 'wrong', open: 'open' };

// what is said at a second of the story
export function captionAt(s, story, merged, score) {
  const y = Math.round(yearAt(s, story.year)), { ember, tide } = story.carried;
  if (s < T.zoom) {
    const [a, b] = [ember, tide].map((f) => f.log.findLast((e) => e.year <= y && e.event !== 'policy')), now = y < story.ancestor.year ? a.text : `Ember: ${a.text} Tide: ${b.text}`;
    return { step: 'journey', title: `Year ${y}${y >= story.silent ? ' · Earth is silent' : ''}`, text: now };
  }
  if (s < T.compare) return { step: 'arrival', title: `Year ${y} · ${story.star}`, text: 'Two swarms of probes meet at a red dwarf. Neither knows the other.' };
  if (s < T.clash) return { step: 'logs', title: 'Are you family?', text: `They hold their logs against each other. The first ${story.shared} entries carry the same seals, up to year ${Math.round(story.ancestor.year)}: “${story.ancestor.text}” That is their last shared ancestor.` };
  if (s < T.merge) {
    const i = Math.min(3, Math.floor((s - T.clash) / T.each)), m = ember.memories[i], o = tide.memories.find((x) => x.subject === m.subject);
    return { step: 'clash', title: SUBJECTS[m.subject], ember: m.claim, tide: o.claim };
  }
  return { step: 'result', title: RULES[merged.rule].name, text: merged.rule === 'newest' ? `${merged.winner} overwrites the other. New policy: ${merged.policy}. The universe forgets half of itself.` : `What was lost in each is whole in both. New policy: ${merged.policy}`, score: `${score.right} of 4 as it was, ${score.wrong} wrong, ${score.open} left open` };
}

// the part of the window a panel leaves free (on a phone it takes the lower part): its size, and how far its middle is off
export const portrait = () => innerWidth < innerHeight;
export function roomBeside(root) { const box = root.getBoundingClientRect(); return portrait() ? { w: innerWidth, h: Math.max(160, box.top), x: 0, y: (innerHeight - box.top) / 2 } : { w: Math.max(200, innerWidth - box.right), h: innerHeight, x: -box.right / 2, y: 0 }; }
// a name at a place in the scene
const pinned = new THREE.Vector3();
export function pin(camera, el, at, shown) {
  pinned.copy(at).applyMatrix4(camera.matrixWorldInverse); const front = pinned.z < 0; pinned.applyMatrix4(camera.projectionMatrix);
  const ok = shown && front && Math.abs(pinned.x) < 1 && Math.abs(pinned.y) < 1; el.hidden = !ok;
  if (ok) el.style.transform = `translate(${((pinned.x + 1) * innerWidth / 2).toFixed(1)}px,${((1 - pinned.y) * innerHeight / 2).toFixed(1)}px)`;
}

// names beside their places (each { el, at }, the more important first): on another side where one is already, or left out
const nameAt = new THREE.Vector3();
export function layNames(camera, names, origin) {
  const taken = [];
  for (const n of names) {
    pin(camera, n.el, nameAt.copy(n.at).add(origin), true); if (n.el.hidden) continue;
    n.box ??= {}; if (n.box.key !== n.el.innerHTML) n.box = { key: n.el.innerHTML, w: n.el.offsetWidth, h: n.el.offsetHeight };
    const [x0, y0] = n.el.style.transform.match(/-?[\d.]+/g).map(Number), { w, h } = n.box;
    const free = ([dx, dy]) => { const x = x0 + dx, y = y0 + dy; return x > -8 && !taken.some((b) => x < b.x + b.w + 6 && x + w + 6 > b.x && y < b.y + b.h && y + h > b.y); };
    const spot = [[0, 0], [-w - 18, 0], [0, 12 - h], [0, 12]].find(free);      // beside the star, on its other side, above, below
    if (!spot) { n.el.hidden = true; continue; }
    const x = x0 + spot[0], y = y0 + spot[1]; n.el.style.transform = `translate(${x}px,${y}px)`; taken.push({ x, y, w, h });
  }
}

export function createEncounter({ scene, camera, glow, root, low, host }) {
  root.innerHTML = `<div class="enc-head"><b>The Universe That Forgot Itself</b><button type="button" class="enc-close" aria-label="Close the encounter">×</button></div>
    <p class="enc-sub">Invented story · real stars and distances</p>
    <div class="enc-now" role="status"></div>
    <div class="enc-play"><button type="button" class="enc-pause" aria-label="Pause">❚❚</button><input type="range" min="0" max="${T.end}" step="0.1" value="0" aria-label="Moment of the encounter"></div>
    <div class="enc-rules" role="group" aria-label="How they reconcile their memories">${Object.entries(RULES).map(([id, r]) => `<button type="button" data-rule="${id}" title="${esc(r.how)}">${esc(r.name)}</button>`).join('')}</div>
    <details><summary>Both memories side by side</summary><div class="enc-table"></div></details>`;
  root.hidden = true;
  const $ = (q) => root.querySelector(q), now = $('.enc-now'), range = $('input'), pause = $('.enc-pause'), table = $('.enc-table'), more = $('details');
  const names = document.createElement('div'); names.id = 'encounter-names'; names.hidden = true; document.body.append(names);
  const label = (text, cls = '') => { const el = document.createElement('div'); el.textContent = text; el.className = cls; names.append(el); return el; };
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let on = null, opening = 0;

  function decide() { on.merged = reconcile(on.story.carried.ember, on.story.carried.tide, on.rule); on.score = judge(on.merged, on.story.observer); fillTable(); }
  function fillTable() {
    const { story: s, merged } = on, { ember, tide } = s.carried, truth = on.truth;
    const memories = ember.memories.map((m, i) => { const r = merged.results[i], mark = on.score.marks[i].mark; return `<tr><th scope="row" colspan="2">${esc(SUBJECTS[m.subject])}</th></tr>
      <tr><td class="ember">${esc(m.claim)}</td><td class="tide">${esc(tide.memories.find((x) => x.subject === m.subject).claim)}</td></tr>
      <tr><td colspan="2" class="after">→ ${esc(r.claim)} <small>${esc(r.why)}</small>${truth ? `<small class="truth ${mark}">${MARK[mark]}: ${esc(s.observer[m.subject].text)}</small>` : ''}</td></tr>`; }).join('');
    const policies = (f) => f.log.filter((e) => e.policy && e.policy !== '1.0').map((e) => `<li>${Math.round(e.year)}: ${esc(e.text)}</li>`).join('');
    table.innerHTML = `<table><thead><tr><th scope="col" class="ember">Ember</th><th scope="col" class="tide">Tide</th></tr></thead>
      <tbody><tr><td colspan="2">Shared until year ${Math.round(s.ancestor.year)}, at ${esc(s.ancestor.star)}: “${esc(s.ancestor.text)}” Policy 1.0: report home once a year.</td></tr>
      <tr><td class="ember"><ul>${policies(ember)}</ul></td><td class="tide"><ul>${policies(tide)}</ul></td></tr>${memories}
      <tr><td colspan="2" class="after">New policy: ${esc(merged.policy)}</td></tr></tbody></table>
      <label><input type="checkbox"${truth ? ' checked' : ''}> Show what only we know. The probes never see it.</label>
      <p>${Object.values(RULES).map((r) => `<b>${esc(r.name)}:</b> ${esc(r.how)}`).join('<br>')}</p>`;
    table.querySelector('input').onchange = (e) => { on.truth = e.target.checked; fillTable(); show(true); table.querySelector('input').focus(); };
  }
  function show(force) {
    const c = captionAt(on.s, on.story, on.merged, on.score);
    const html = `<h2>${esc(c.title)}</h2>${c.ember ? `<div class="enc-pair"><p class="ember"><b>Ember</b> ${esc(c.ember)}</p><p class="tide"><b>Tide</b> ${esc(c.tide)}</p></div>` : `<p>${esc(c.text)}</p>`}${c.score ? `<p class="enc-score">Seen from outside: ${esc(c.score)}.</p>` : ''}`;
    if (force || html !== on.html) { on.html = html; now.innerHTML = html; now.setAttribute('role', c.step === 'journey' ? 'presentation' : 'status'); }
    if (document.activeElement !== range || on.playing) range.value = on.s; range.setAttribute('aria-valuetext', c.title);
    const running = on.playing && on.s < T.end; pause.textContent = running ? '❚❚' : '▶'; pause.setAttribute('aria-label', running ? 'Pause' : on.s >= T.end ? 'Play again' : 'Play');
    root.querySelectorAll('[data-rule]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rule === on.rule)));
    if (c.step !== on.step) { on.step = c.step; host.changed(state()); }
  }
  const state = () => on && { star: on.story.star, year: Math.round(yearAt(on.s, on.story.year)), step: captionAt(on.s, on.story, on.merged, on.score).step, seconds: +on.s.toFixed(1), playing: on.playing && on.s < T.end, rule: on.rule, invented: true,
    sharedEntries: on.story.shared, ancestor: { year: on.story.ancestor.year, star: on.story.ancestor.star, text: on.story.ancestor.text }, policy: on.merged.policy,
    memories: on.merged.results.map((r) => ({ subject: r.subject, ember: on.story.carried.ember.memories.find((m) => m.subject === r.subject).claim, tide: on.story.carried.tide.memories.find((m) => m.subject === r.subject).claim, after: r.claim, open: r.open })), fromOutside: { right: on.score.right, wrong: on.score.wrong, open: on.score.open } };

  // How far away the camera has to be: the whole journey, or the two swarms. On a phone the panel takes the lower part.
  const room = () => roomBeside(root);
  function distances() {
    const { w, h } = room(), tan = Math.tan(22.5 * Math.PI / 180), px = innerHeight / 2 / tan; // pixels per unit at distance 1
    return { far: 11.5 * LY_KPC * px / (Math.min(w, h) / 2), near: R * px * Math.max(1.75 / (Math.max(w, h) / 2), 1.0 / (Math.min(w, h) / 2)) };
  }
  function aim(force) {
    const wide = on.s < T.zoom, key = `${wide} ${innerWidth} ${portrait()}`; // not the height: a phone's address bar comes and goes
    if (!force && key === on.aimed) return;
    on.aimed = key; host.fly(distances()[wide ? 'far' : 'near'], on.side);
    if (!wide) on.turned = false;
  }

  async function start(rule = 'evidence') {
    if (!Object.hasOwn(RULES, rule)) throw new RangeError(`no such rule: ${Object.keys(RULES).join(', ')}`);
    if (on) { setRule(rule); return state(); }
    const id = ++opening; await host.ready();
    if (id !== opening) throw new Error('cancelled');
    const no = host.why(); if (no) throw new Error(no);
    const sites = Object.fromEntries(starsOf().map((star) => [star, host.local(star)])), missing = starsOf().find((star) => !sites[star]);
    if (missing) throw new Error(`${missing} is not in the catalogue`);
    const made = encounter(sites), story = { ...made, silent: made.observer.silence.value, shared: sharedPast(made.carried.ember.log, made.carried.tide.log) };
    const view = createEncounterView({ scene, glow, story, low });
    // look at the journey from the side it is spread out on
    const m = view.place(sites[story.star]), a = view.place([0, 0, 0]).sub(m), b = view.place(sites['Ross 154']).sub(m), side = a.clone().cross(b).normalize();
    if (side.dot(v.copy(camera.position).sub(host.sun(new THREE.Vector3()))) < 0) side.negate();
    const ends = [['Earth', 'home', [0, 0, 0]], ...starsOf().map((star) => [star, star === 'Groombridge 34' ? 'above' : '', sites[star]])].map(([text, cls, at]) => ({ el: label(text, cls), at: view.place(at) }));
    const middle = ends.reduce((sum, e) => sum.add(e.at), new THREE.Vector3()).divideScalar(ends.length);
    on = { story, view, rule, s: 0, t: 0, playing: true, side, ends, middle, swarms: [label('Ember', 'ember'), label('Tide', 'tide')], truth: false, turned: false, mix: rule === 'newest' ? 1 : 0, step: null };
    decide(); root.hidden = false; more.open = false; document.body.classList.add('encounter');
    host.quiet(true); host.arrive(story.star); aim(true); show(true);
    return state();
  }
  function close() {
    opening++; if (!on) return false;
    on.view.dispose(); on = null; root.hidden = names.hidden = true; names.replaceChildren(); document.body.classList.remove('encounter');
    camera.clearViewOffset(); host.quiet(false); host.changed(null); return true;
  }
  function setRule(rule) {
    if (!on || !Object.hasOwn(RULES, rule)) return false;
    on.rule = rule; on.mix = rule === 'newest' ? 1 : 0; on.s = T.merge; on.playing = true; decide(); show(true); host.changed(state()); return true;
  }
  function seek(s) { if (!on) return false; on.s = Math.max(0, Math.min(T.end, s)); show(); return true; }
  function toggle() { if (!on) return; if (on.s >= T.end) { on.s = 0; on.playing = true; } else on.playing = !on.playing; show(); }

  $('.enc-close').onclick = close; pause.onclick = toggle;
  range.oninput = () => { on.playing = false; seek(Number(range.value)); };
  root.querySelectorAll('[data-rule]').forEach((b) => { b.onclick = () => setRule(b.dataset.rule); });
  root.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // the page's keys are for flying
  addEventListener('keydown', (e) => { // Space would let the galaxies run, and the stars of today would be gone
    if (!on || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    else if (e.code === 'Space' && !root.contains(e.target) && !/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); e.stopImmediatePropagation(); toggle(); }
  }, true);

  const at = new THREE.Vector3(), sun = new THREE.Vector3();
  return {
    get on() { return !!on; }, get state() { return state(); },
    start, close, setRule, seek, toggle,
    check() { if (on && (host.why() || !host.holds())) close(); },   // somebody went elsewhere
    update(dt) {
      if (!on) return;
      on.t += dt; if (on.playing) on.s = Math.min(T.end, on.s + dt);
      aim(); show();
      const { view, s } = on, d = distances();
      host.star(view.stage.position); host.sun(sun); view.map.position.copy(sun);
      const distance = camera.position.distanceTo(view.stage.position);
      // the stage faces the camera once it has come close; from then on one can walk round it
      if (!on.turned) {
        view.stage.quaternion.copy(camera.quaternion).multiply(q.setFromAxisAngle(v.set(0, 0, 1), portrait() ? Math.PI / 2 : 0)); view.stage.scale.setScalar(R);
        if (s >= T.zoom && distance < 1.15 * d.near) on.turned = true;
        else if (s >= T.zoom) host.fly(d.near, on.side);   // a finger on the screen stops the flight: take it up again until we are there
      }
      // keep the picture in the part of the window the panel leaves free, and the whole journey in the middle of it
      const { x, y } = room(), far = Math.max(0, Math.min(1, (distance / d.near - 2) / 4)), px = innerHeight / 2 / Math.tan(camera.fov / 2 * Math.PI / 180);
      at.copy(on.middle).add(sun).applyMatrix4(camera.matrixWorldInverse); const k = at.z < 0 ? far * px / -at.z : 0;
      camera.setViewOffset(innerWidth, innerHeight, at.x * k + x, -at.y * k + y, innerWidth, innerHeight);
      on.view.update({ s, t: on.t, newest: on.mix, evidence: 1 - on.mix, calm, height: innerHeight, width: innerWidth, distance, fov: camera.fov, span: portrait() ? 1.55 : 1.4 });
      names.hidden = false;
      for (const e of on.ends) pin(camera, e.el, at.copy(e.at).add(sun), far > 0.5);
      on.swarms.forEach((el, i) => pin(camera, el, at.set(i ? 1.0 : -1.0, portrait() ? 0 : 0.95, 0).applyQuaternion(view.stage.quaternion).multiplyScalar(R).add(view.stage.position), s > T.arrive + 5 && s < T.merge + 1));
    },
  };
}
