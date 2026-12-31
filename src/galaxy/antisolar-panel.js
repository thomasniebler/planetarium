// Who can see the Earth cross the Sun: the panel, the day and the star one has picked. What is in the band says antisolar.js,
// how it looks antisolar-view.js. The host is that of silence-panel.js, with stars() for sites(), date() → the page's date in
// ms, and px() → pixels of the picture per CSS pixel.
import * as THREE from 'three';
import { CLASSES, EPOCH, PILOT, SHOWN_LY, YEARS, antisolarPoint, closestPassage, count, daysIn, eclToEq, pilotSpan, turn, yearStart } from './antisolar.js';
import { NEAR_DAYS, createAntisolarView } from './antisolar-view.js';
import { layNames, portrait, roomBeside } from './encounter.js';
import { LY_KPC, eqToScene } from './skymath.js';

const DAY = 864e5, DAYS_PER_SECOND = 9, SIDE = [-0.22, -0.5, 0.84];      // seen from north of the ecliptic, with the pilot's part at the side
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dayText = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), shortDay = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const inPilot = (lon) => { const [a, b] = pilotSpan(); return turn(lon, a) >= 0 && turn(b, lon) >= 0; };

export function createAntisolar({ scene, camera, glow, root, host }) {
  root.hidden = true;
  root.innerHTML = `<div class="enc-head"><b>Who can see the Earth cross the Sun?</b><button type="button" class="enc-close" aria-label="Leave, everything back as it was" title="Everything back as it was">×</button></div>
    <p class="enc-sub">Measured stars · a real search · nothing invented</p>
    <p class="as-date"></p><p class="as-text"></p>
    <div class="enc-play"><button type="button" class="enc-pause"></button><input type="range" min="0" step="1" aria-label="Day of the year"></div>
    <div class="as-step"><button type="button" data-step="-1">‹ Star before</button><button type="button" data-step="1">Next star ›</button></div>
    <div class="as-star" role="status"></div>
    <details><summary>The search, and what this shows</summary>
      <p><b>The band.</b> From these stars the Earth can be seen passing in front of the Sun, once a year. The bright beam points at the place opposite the Sun: when it reaches a star, somebody there could know that we are looking their way.</p>
      <p class="as-count"></p>
      <p><b>The search.</b> The ${PILOT.telescope} listened there for ${PILOT.nights} nights, about ${PILOT.hours} hours, between ${PILOT.raHours[0].toFixed(2)} and ${PILOT.raHours[1].toFixed(2)} hours of right ascension (turquoise), at ${PILOT.mhz.join(' to ')} MHz. It found no narrow-band signal from the sky; every candidate looked at was interference from Earth. A transmitter as strong as the Arecibo radar (about ${PILOT.transmitterTW} TW) would have been noticed out to ${PILOT.reachLy.join(' to ')} light-years, depending on the frequency (weakest detectable: ${PILOT.fluxJy.join(' to ')} Jy). Weaker, rarer or other signals would not. The telescope’s beam covered a small part of the band’s height, so a star in the turquoise part was not necessarily observed. <a href="${PILOT.url}" target="_blank" rel="noopener">${PILOT.source}</a></p>
      <p><b>Light takes its time.</b> For a star d light-years away, an immediate reply to an observed Earth transit would reach us about 2d years after the transit, generally at a different point in Earth’s orbit.</p>
      <p><b>Limits.</b> The dates are worked out for the closest passage of the antisolar point, and do not promise a transit. The stars stay at their catalogue positions, HYG at epoch 2000 and Gaia at 2016.0; how they have moved since is not included. A hollow violet mark means: too close to the edge to say. Dots are drawn large to be seen.</p></details>`;
  const $ = (q) => root.querySelector(q), range = $('input'), pause = $('.enc-pause');
  const names = document.createElement('div'); names.id = 'antisolar-names'; names.hidden = true; document.body.append(names);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, side = new THREE.Vector3(...eqToScene(eclToEq(SIDE))).normalize();
  let on = null, opening = 0, all = null, near = null, sums = null;

  const tellStar = (s) => ({ id: s.id, name: s.name, ly: +s.ly.toFixed(2), lon: +s.lon.toFixed(4), lat: +s.lat.toFixed(4), class: s.class, marginDeg: +s.margin.toFixed(4), positions: EPOCH[s.source], closest: new Date(closestPassage(s.lon, on.year)).toISOString().slice(0, 10) });
  const passing = () => near.filter((s) => Math.abs(turn(s.lon, on.point.lon)) <= NEAR_DAYS);
  const ms = () => yearStart(on.year) + on.day * DAY;
  const state = () => on && { date: new Date(ms()).toISOString().slice(0, 10), playing: on.playing, antisolar: { ra: +on.point.ra.toFixed(4), dec: +on.point.dec.toFixed(4) }, passing: passing().map(tellStar), star: on.star && tellStar(on.star),
    counts: structuredClone(sums), pilot: { ...structuredClone(PILOT), here: inPilot(on.point.lon) } };

  function show(tell = false) {
    on.point = antisolarPoint(ms()); const now = passing(), p = on.point;
    $('.as-date').textContent = dayText(ms());
    const known = now.filter((s) => s.name), rest = now.length - known.length;
    const list = [...known.map((s) => `${s.name} (${s.ly.toFixed(1)} ly)`), ...(rest ? [`${rest} unnamed star${rest > 1 ? 's' : ''}`] : [])], text = now.length ? `The antisolar point is passing ${list.join(' and ')}.` : 'No star of this map near the antisolar point just now.';
    const full = text + (inPilot(p.lon) ? ' A radio telescope has listened in this part: no signal found.' : ''); if ($('.as-text').textContent !== full) $('.as-text').textContent = full;
    range.max = daysIn(on.year) - 1; if (document.activeElement !== range || on.playing) range.value = on.day; range.setAttribute('aria-valuetext', dayText(ms()));
    const label = on.playing ? 'Pause' : 'Play'; if (pause.getAttribute('aria-label') !== label) { pause.textContent = on.playing ? '❚❚' : '▶'; pause.setAttribute('aria-label', label); }
    on.beam.at = on.view3d.at(p.lon, SHOWN_LY * 1.04, on.beam.at); on.beam.el.textContent = shortDay(ms());
    const key = now.map((s) => s.id).join(); if (tell || key !== on.key) { on.key = key; host.told(state()); }
  }
  function choose(s) {
    on.star = s; const box = $('.as-star'); box.classList.toggle('edge', s?.class === 'edge');
    box.innerHTML = s ? `<b>${esc(s.name ?? 'Unnamed star')}</b>, ${s.ly.toFixed(1)} light-years<small>${CLASSES[s.class]} · ${Math.abs(s.margin).toFixed(3)}° ${s.margin >= 0 ? 'within' : 'beyond'} the nominal edge</small><small>Closest passage of the antisolar point: ${shortDay(closestPassage(s.lon, on.year))}</small><small>Position: ${EPOCH[s.source]}</small>`
      : `<small>${document.body.classList.contains('touch') ? 'Tap' : 'Click'} a star, or go through them by date.</small>`;
    const l = on.chosen; l.el.className = s?.class === 'edge' ? 'edge' : 'live'; l.at = s ? on.view3d.place(s.xyz, l.at) : l.at; l.off = !s; l.el.innerHTML = s ? `${esc(s.name ?? 'Unnamed star')}<small>${s.ly.toFixed(1)} ly</small>` : '';
  }
  function aim(force) {
    const key = `${innerWidth} ${portrait()}`; if (!force && key === on.aimed) return; on.aimed = key;
    const { w, h } = roomBeside(root), tan = Math.tan(22.5 * Math.PI / 180); host.fly(SHOWN_LY * 1.38 * LY_KPC * innerHeight / 2 / tan / Math.min(w / 2, h / 2 / 0.8), side);
  }
  async function open({ playing = !calm } = {}) {
    if (on) return state();
    const id = ++opening;
    try {
      const stars = await host.stars(); if (id !== opening) throw new Error('cancelled');
      all = stars; near = all.filter((s) => s.ly <= SHOWN_LY); sums = { all: count(all), shown: { ...count(near), withinLy: SHOWN_LY } }; host.prepare(); const no = host.why(); if (no) throw new Error(no);
    } catch (e) { if (e.message !== 'cancelled') host.say(e.message, 7); throw e; }
    const date = host.date(), kept = host.enter(), view = createAntisolarView({ scene, glow, stars: near });
    const label = (text, at, cls = '') => { const el = document.createElement('div'); el.innerHTML = text; el.className = cls; names.append(el); return { el, at }; };
    const year = Math.max(YEARS[0], Math.min(YEARS[1], new Date(date).getUTCFullYear())), [a, b] = pilotSpan(), mid = a + turn(b, a) / 2;
    on = { kept, view3d: view, year, day: Math.max(0, Math.min(daysIn(year) - 1, Math.floor((date - yearStart(year)) / DAY) || 0)), playing, star: null, key: null, point: null, t: 0 };
    on.chosen = label('', new THREE.Vector3()); on.beam = label('', new THREE.Vector3(), 'beam');
    on.names = [on.chosen, on.beam, label('Sun and Earth', view.at(0, 0), 'home'), label('Radio search: no signal<small>Allen Telescope Array, 3 nights</small>', view.at(mid, SHOWN_LY * 1.05), 'pilot'),
      ...near.filter((s) => s.name).map((s) => Object.assign(label(`${esc(s.name)}<small>${s.ly.toFixed(1)} ly</small>`, view.place(s.xyz), s.class), { star: s })),
      ...PILOT.reachLy.map((ly) => label(`<small>${ly} ly</small>`, view.at(b, ly), 'pilot'))];
    $('.as-count').innerHTML = `On this map, out to ${SHOWN_LY} light-years: <b>${sums.shown.inside}</b> stars inside the band and <b>${sums.shown.edge}</b> near its edge, uncertain. In our catalogues at any distance: ${sums.all.inside} and ${sums.all.edge}.`;
    $('details').open = false; root.hidden = names.hidden = false; document.body.classList.add('antisolar');
    choose(null); aim(true); show(true);
    return state();
  }
  function close({ whole = true } = {}) {
    opening++; if (!on) return false;
    const { kept, view3d } = on; on = null;      // first: leaving moves the ship, and that asks to close again
    view3d.dispose(); root.hidden = names.hidden = true; names.replaceChildren(); document.body.classList.remove('antisolar');
    camera.clearViewOffset(); host.leave(kept, whole); host.told(null);
    return true;
  }
  const find = (what) => near.find((s) => s.id === what || s.name?.toLowerCase() === String(what).toLowerCase());
  function goTo(s) { on.day = Math.floor((closestPassage(s.lon, on.year) - yearStart(on.year)) / DAY); on.playing = false; choose(s); }
  function move({ date, star, playing, day } = {}) {
    if (!on) throw new Error('not open');
    let to = null, s = null;      // refuses what does not exist, before anything changes
    if (date !== undefined) { to = new Date(date); const y = to.getUTCFullYear(); if (!(y >= YEARS[0] && y <= YEARS[1])) throw new RangeError(`date: ${YEARS.join(' to ')}, such as 2026-07-30`); }
    if (star !== undefined && star !== null && !(s = find(star))) throw new RangeError(`no such star in the band within ${SHOWN_LY} light-years: ${star}`);
    if (to) { on.year = to.getUTCFullYear(); on.day = Math.floor((to - yearStart(on.year)) / DAY); }
    if (day !== undefined) on.day = Math.max(0, Math.min(daysIn(on.year) - 1, day));
    if (s) { if (to) choose(s); else goTo(s); } else if (star === null) choose(null); else if (to && on.star) choose(on.star);      // (another year, another day)
    on.playing = playing ?? (to || s || day !== undefined ? false : on.playing);
    show(true); return state();
  }
  function step(by) {      // through the stars in the order of their dates, round the year
    const list = near.map((s) => ({ s, t: closestPassage(s.lon, on.year) })).sort((a, b) => a.t - b.t || a.s.ly - b.s.ly), i = list.findIndex((x) => x.s === on.star), n = list.length;
    let k = i + by; if (i < 0) { k = list.findIndex((x) => x.t >= ms()); if (k < 0) k = n; if (by < 0) k--; }
    goTo(list[(k + n) % n].s); show(true);
  }

  $('.enc-close').onclick = () => close(); pause.onclick = () => move({ playing: !on.playing }); range.oninput = () => move({ day: range.valueAsNumber });
  root.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => step(+b.dataset.step); });
  $('details').ontoggle = (e) => { if (e.target.open) e.target.scrollIntoView({ block: 'start' }); };      // (on a phone it opens below the edge)
  root.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });      // the page's keys are for flying
  addEventListener('keydown', (e) => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const inside = root.contains(e.target), typing = /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName), by = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (e.key === 'Escape') close();
    else if (inside || typing) return;
    else if (e.code === 'Space') move({ playing: !on.playing });
    else if (by && e.shiftKey) step(by);
    else if (by) move({ day: on.day + by });
    else if (![',', '.', 'b', 'B'].includes(e.key)) return;      // (the galaxies' pace, and blowing up the star in focus: that is the Sun just now)
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  const sun = new THREE.Vector3(), v = new THREE.Vector3();
  return {
    get on() { return !!on; }, get state() { return state(); }, open, close, move, step,
    // for scripts: undefined tells, true opens, false leaves, { date, star, playing } opens if need be and goes there
    ask(what) {
      if (what === undefined) return state();
      if (what === false) return close();
      return open({ playing: false }).then((s) => (what === true ? s : move(what)));
    },
    pick(x, y, reach) {      // the star nearest to this point of the screen; of two that all but touch, the one with a name
      let best = null, d = reach;
      for (const s of near) { on.view3d.place(s.xyz, v).add(sun).project(camera); if (v.z > 1) continue; const e = Math.hypot((v.x + 1) * innerWidth / 2 - x, (1 - v.y) * innerHeight / 2 - y) - (s.name ? 5 : 0); if (e < d) { d = e; best = s; } }
      if (best) { goTo(best); show(true); } else choose(null);
    },
    check() { if (on && !host.holds()) close({ whole: false }); },      // somebody went elsewhere
    update(dt) {
      if (!on) return;
      if (on.playing) { on.t += Math.min(dt, 0.2) * DAYS_PER_SECOND; const whole = Math.floor(on.t); if (whole) { on.t -= whole; on.day = (on.day + whole) % daysIn(on.year); show(); } }
      aim(); host.sun(sun); on.view3d.map.position.copy(sun);
      const { x, y } = roomBeside(root); camera.setViewOffset(innerWidth, innerHeight, x, y, innerWidth, innerHeight);
      const smooth = antisolarPoint(ms() + (on.playing ? on.t * DAY : 0)).lon;
      on.view3d.update({ lon: smooth, chosen: on.star ? near.indexOf(on.star) : -1, px: host.px() });
      layNames(camera, on.names.filter((n) => !(n.off || (n.star && n.star === on.star)) || (n.el.hidden = true, false)), sun);
    },
  };
}
