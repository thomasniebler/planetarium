// A civilization falls silent: the panel, its own fictional clock and the order of things. What is to be seen comes from
// silence.js, how it looks from silence-view.js. The page gives a host that knows the camera:
//   sites()            → a promise of the stars (local-signals.js)
//   prepare()          → ends what does not go together with it
//   why()              → null, or why it does not work here and now
//   enter()            → hold the world and take the camera; returns what leave() needs
//   leave(kept, whole) → whole: date, camera and ship back as they were; false: somebody has gone elsewhere meanwhile
//   fly(kpc, dir)      → the camera to this distance from the Sun, seen from this side
//   holds()            → is the camera still with it? sun(v) → where the Sun is on the page
//   say(text, s), told(state)
import * as THREE from 'three';
import { LAST_YEAR, OPENS_AT, SEED, VIEWS, eventText, pictureAt, sentence, silenceStory } from './silence.js';
import { createSilenceView } from './silence-view.js';
import { pin, portrait, roomBeside } from './encounter.js';
import { LY_KPC, eqToScene } from './skymath.js';

const YEARS_PER_SECOND = 1.5, SIDE = [0.27, 0.96, 0.05];      // from there (equatorial axes) none of the five senders of seed 2026 and the Earth hides another
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function createSilence({ scene, camera, glow, root, host }) {
  root.hidden = true;
  root.innerHTML = `<div class="enc-head"><b>A civilization falls silent</b><button type="button" class="enc-close" aria-label="Leave, everything back as it was" title="Everything back as it was">×</button></div>
    <p class="enc-sub">Invented history · real stars and distances</p>
    <div class="sl-views" role="group" aria-label="Whose view">${Object.entries(VIEWS).map(([id, name]) => `<button type="button" data-view="${id}">${name}</button>`).join('')}</div>
    <p class="sl-year"></p><p class="sl-text" role="status"></p>
    <div class="enc-play"><button type="button" class="enc-pause"></button><input type="range" min="0" max="${LAST_YEAR}" step="0.1" aria-label="Year of the invented history"></div>
    <details><summary>Events so far, and what is behind this</summary><ol class="sl-events"></ol>
      <p>Invented: who lives where, for how long they send, and their probes at a tenth of the speed of light (seed ${SEED}). Real: the stars, where they are, and so how long every signal takes. A full rim is the first signal, a dashed one the last. Glows are drawn large to be seen.</p></details>`;
  const $ = (q) => root.querySelector(q), range = $('input'), pause = $('.enc-pause'), list = $('.sl-events');
  const names = document.createElement('div'); names.id = 'silence-names'; names.hidden = true; document.body.append(names);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, side = new THREE.Vector3(...eqToScene(SIDE)).normalize();
  let on = null, opening = 0, story = null;

  const state = () => on && { seed: story.seed, year: on.year, view: on.view, playing: on.playing, invented: true, text: sentence(story, on.picture), hearing: [...on.picture.hearing], events: structuredClone(on.picture.events),
    settlements: on.picture.settlements.map(({ id, since, silent }) => ({ star: id, since, silent })), probes: on.picture.probes.map(({ from, to, since, arrived }) => ({ from, to, since, arrived })) };

  // the only place where a year becomes something to see: figures, names, words and the answer to a script all come from this picture
  function show(tell = false) {
    const { year, view } = on, p = on.picture = pictureAt(story, year, view);
    $('.sl-year').textContent = `Year ${year.toFixed(1)}`; const text = sentence(story, p); if ($('.sl-text').textContent !== text) $('.sl-text').textContent = text;
    root.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view))); $('.sl-views').classList.toggle('fresh', on.fresh);
    if (document.activeElement !== range || on.playing) range.value = year; range.setAttribute('aria-valuetext', `Year ${year.toFixed(1)}`);
    pause.textContent = on.playing ? '❚❚' : '▶'; pause.setAttribute('aria-label', on.playing ? 'Pause' : 'Play');
    const key = JSON.stringify([view, p.events]), news = key !== on.key;
    if (news) {
      on.key = key; list.innerHTML = p.events.map((e) => `<li>${e.at.toFixed(2)}: ${esc(eventText(e, view))}</li>`).join('') || '<li>None.</li>';
      for (const n of on.names) { if (!n.id) continue; const s = p.settlements.find((x) => x.id === n.id); n.known = !!s; n.el.className = !s ? '' : s.silent === null ? 'live' : 'gone';
        n.el.innerHTML = esc(n.id) + (s ? `<small>${view === 'earth' ? (s.silent === null ? `heard since ${s.since.toFixed(2)}` : `last heard ${s.silent.toFixed(2)}`) : s.silent === null ? `sending since ${s.since.toFixed(2)}` : `silent since ${s.silent.toFixed(2)}`}</small>` : ''); }
      on.names.sort((a, b) => !!a.id - !!b.id || b.known - a.known);      // (who may keep its name where two are on top of each other: only what this view knows counts)
    }
    if (tell || news) host.told(state());
  }

  function aim(force) {
    const key = `${innerWidth} ${portrait()}`; if (!force && key === on.aimed) return; on.aimed = key;
    const { w, h } = roomBeside(root); host.fly(13 * LY_KPC * innerHeight / 2 / Math.tan(22.5 * Math.PI / 180) / (Math.min(w, h) / 2), side);
  }
  async function open() {
    if (on) return state();
    const id = ++opening;
    try {
      const sites = await host.sites(); if (id !== opening) throw new Error('cancelled');
      story ??= silenceStory(sites); host.prepare(); const no = host.why(); if (no) throw new Error(no);
    } catch (e) { if (e.message !== 'cancelled') host.say(e.message, 7); throw e; }
    const kept = host.enter(), view = createSilenceView({ scene, glow, sites: story.sites });
    const label = (id, at) => { const el = document.createElement('div'); el.textContent = id ?? 'Earth'; names.append(el); return { id, el, at, known: false }; };
    on = { kept, view3d: view, year: OPENS_AT, view: 'source', playing: false, fresh: true, t: 0, key: '', picture: null, names: [label(null, view.place([0, 0, 0])), ...story.sites.map((s) => label(s.id, view.place(s.xyz)))] };
    on.names[0].el.classList.add('home'); $('details').open = false; root.hidden = names.hidden = false; document.body.classList.add('silence');
    aim(true); show(true);
    return state();
  }
  function close({ whole = true } = {}) {
    opening++; if (!on) return false;
    const { kept, view3d } = on; on = null;      // first: leaving moves the ship, and that asks to close again
    view3d.dispose(); root.hidden = names.hidden = true; names.replaceChildren(); document.body.classList.remove('silence');
    camera.clearViewOffset(); host.leave(kept, whole); host.told(null);
    return true;
  }
  function move({ year, view, playing } = {}) {
    if (!on) throw new Error('not open');
    pictureAt(story, year ?? on.year, view ?? on.view);      // refuses what does not exist, before anything changes
    if (view !== undefined) on.fresh = false;
    on.year = year ?? on.year; on.view = view ?? on.view; on.playing = playing ?? (year === undefined && on.playing);
    if (on.playing && on.year >= LAST_YEAR) on.year = 0;
    show(true); return state();
  }
  const step = (by) => move({ year: Math.max(0, Math.min(LAST_YEAR, +(on.year + by).toFixed(1))) });

  $('.enc-close').onclick = () => close(); pause.onclick = () => move({ playing: !on.playing }); range.oninput = () => move({ year: range.valueAsNumber });
  root.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => move({ view: b.dataset.view }); });
  root.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });      // the page's keys are for flying
  addEventListener('keydown', (e) => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const inside = root.contains(e.target), typing = /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName), by = { ArrowLeft: -0.5, ArrowRight: 0.5 }[e.code];
    if (e.key === 'Escape') close();
    else if (inside || typing) return;
    else if (e.code === 'Space') move({ playing: !on.playing });
    else if (by) step(by * (e.shiftKey ? 10 : 1));
    else if (![',', '.', 'b', 'B'].includes(e.key)) return;      // (the galaxies' pace, and blowing up the star in focus: that is the Sun just now)
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  const at = new THREE.Vector3(), sun = new THREE.Vector3();
  function label() {
    const taken = [];
    for (const n of on.names) {
      pin(camera, n.el, at.copy(n.at).add(sun), true); if (n.el.hidden) continue;
      n.box ??= {}; if (n.box.key !== n.el.innerHTML) n.box = { key: n.el.innerHTML, w: n.el.offsetWidth, h: n.el.offsetHeight };
      const [x0, y0] = n.el.style.transform.match(/-?[\d.]+/g).map(Number), { w, h } = n.box;
      const free = ([dx, dy]) => { const x = x0 + dx, y = y0 + dy; return x > -8 && !taken.some((b) => x < b.x + b.w + 6 && x + w + 6 > b.x && y < b.y + b.h && y + h > b.y); };
      const spot = [[0, 0], [-w - 18, 0], [0, 12 - h], [0, 12]].find(free);      // beside the star, on its other side, above, below
      if (!spot) { n.el.hidden = true; continue; }
      const x = x0 + spot[0], y = y0 + spot[1]; n.el.style.transform = `translate(${x}px,${y}px)`; taken.push({ x, y, w, h });
    }
  }
  return {
    get on() { return !!on; }, get state() { return state(); }, open, close, move,
    // for scripts: undefined tells, true opens, false leaves, { year, view, playing } opens if need be and goes there
    ask(what) {
      if (what === undefined) return state();
      if (what === false) return close();
      return open().then((s) => (what === true ? s : move(what)));
    },
    check() { if (on && !host.holds()) close({ whole: false }); },      // somebody went elsewhere
    update(dt) {
      if (!on) return;
      on.t += dt;
      if (on.playing) { on.year = Math.min(LAST_YEAR, on.year + dt * YEARS_PER_SECOND); if (on.year >= LAST_YEAR) on.playing = false; show(); }
      aim(); host.sun(sun); on.view3d.map.position.copy(sun);
      const { x, y } = roomBeside(root); camera.setViewOffset(innerWidth, innerHeight, x, y, innerWidth, innerHeight);
      on.view3d.update(on.picture, { t: on.t, calm, width: innerWidth, height: innerHeight });
      label();
    },
  };
}
