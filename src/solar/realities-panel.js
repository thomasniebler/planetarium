// Two realities in one sky: the panel over the scene, the worker, and the order of things. The tracks are made in
// realities.js. The running Solar system is only held, never written to: the page gives a host that knows the scene:
//   why()                → null, or why it does not work here and now
//   prepare()            → ends what does not go together with it
//   enter()              → hold the planets, move the camera; returns what leave() needs
//   leave(kept, whole)   → let go; whole: camera and ship back as they were, false: somebody has gone elsewhere meanwhile
//   here()               → is the camera still among the planets? changed(kept) → has something changed the held system?
//   show(tracks, day, gain), focus() → name of the body the camera is with; date() → days since J2000
//   say(text, s), told(state)
import { dateOf } from '../galaxy/lateral.js';
import { createTrackRunner } from './realities-client.js';
import { MAX_DAYS, TRACKED, jupiterRecipe, separationKm, usefulGain } from './realities.js';

export const GAINS = [1, 10, 100, 1000];
const KM = (km) => `${Math.round(km).toLocaleString('en')} km`;

export function createRealities({ root, host, makeWorker }) {
  const runner = createTrackRunner(makeWorker);
  root.hidden = true;
  root.innerHTML = `<header><h3>Two realities</h3><button type="button" class="tr-x" aria-label="Leave, everything back as it was" title="Everything back as it was">×</button></header>
    <p class="tr-what"></p>
    <p class="tr-status" role="status"></p>
    <div class="tr-body">
      <div class="tr-row"><input type="range" min="0" step="1" aria-label="Day"><output class="tr-gain"></output></div>
      <div class="tr-when"><b></b> <span></span></div>
      <p class="tr-apart"><span></span> <b></b></p>
      <div class="tr-gains" role="group" aria-label="Draw the displacement so many times as large">Displacement drawn ${GAINS.map((g) => `<button type="button" data-gain="${g}">×${g.toLocaleString('en')}</button>`).join('')}</div>
      <details><summary>All planets, and what is behind this</summary><dl></dl><p class="tr-fell"></p>
        <p>Invented: Jupiter’s mass. Computed: what gravity makes of it, both years from the same positions on the same day. Distances are true, in three dimensions, relative to the Sun. Moons are left out of the picture.</p>
        <p>The far planets all shift by about the same: it is mostly the Sun that has moved, pulled by the heavier Jupiter.</p></details>
    </div>`;
  const $ = (s) => root.querySelector(s), slider = $('input');
  let on = null;      // { kept, recipe, tracks, day, gain, promise }

  const body = () => { const f = host.focus(); return f !== 'Sun' && TRACKED.includes(f) ? f : 'Earth'; };
  function state() {
    if (!on) return null;
    const { recipe, tracks, day, gain } = on, c = recipe.commands[0], name = body();
    return { ready: !!tracks, changed: { body: c.body, massFactor: c.factor }, invented: true, since: dateOf(recipe.epochDays), days: recipe.days, day, date: dateOf(recipe.epochDays + day), magnify: gain, recipe: structuredClone(recipe),
      body: name, separationKm: tracks && separationKm(tracks, name, day), separationsKm: tracks && Object.fromEntries(TRACKED.slice(1).map((n) => [n, separationKm(tracks, n, day)])), fell: tracks ? tracks.fell.filter((f) => f.day <= day) : [] };
  }
  let written = '';
  function paint() {
    root.hidden = !on; document.body.classList.toggle('realities', !!on);
    if (!on) return;
    const s = state(), key = JSON.stringify([s.ready, s.day, s.magnify, s.body]);
    on.shown = s.body; if (key === written) return; written = key;
    $('.tr-what').innerHTML = `What if Jupiter ${s.changed.massFactor === 1 ? 'weighed what it weighs' : `had ${s.changed.massFactor} times its mass`} from ${s.since} on? <i>Purple</i>: where the planets would be.`;
    $('.tr-body').hidden = !s.ready; $('.tr-status').hidden = s.ready;
    if (!s.ready) { $('.tr-status').textContent = 'Working out both years…'; return; }
    slider.max = s.days; slider.value = s.day; slider.setAttribute('aria-valuetext', `Day ${s.day}, ${s.date}`);
    $('.tr-gain').textContent = `Displacement ×${s.magnify.toLocaleString('en')}`; $('.tr-gain').title = s.magnify > 1 ? 'Only the way between a planet and its ghost is drawn larger' : 'To scale';
    $('.tr-when b').textContent = `Day ${s.day}`; $('.tr-when span').textContent = `of ${s.days} · ${s.date}`;
    $('.tr-apart span').textContent = `${s.body} and its ghost are really apart by`; $('.tr-apart b').textContent = s.separationKm === null ? '–' : KM(s.separationKm);
    root.querySelectorAll('[data-gain]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.gain) === s.magnify)));
    $('dl').innerHTML = Object.entries(s.separationsKm).map(([n, km]) => `<div><dt>${n}</dt><dd>${km === null ? 'gone' : KM(km)}</dd></div>`).join('');
    $('.tr-fell').textContent = s.fell.map((f) => `${f.name} has fallen into ${f.into} on day ${f.day}.`).join(' ');
  }
  function show() { if (on?.tracks) host.show(on.tracks, on.day, on.gain); paint(); }

  function close({ whole = true } = {}) {
    if (!on) return false;
    const { kept } = on; on = null; written = '';      // first: leaving moves the ship, and that asks to close again
    runner.cancel(); host.leave(kept, whole); paint(); host.told(null);
    return true;
  }
  function open({ factor = 3, days = MAX_DAYS } = {}) {
    if (on && on.recipe.commands[0].factor === factor && on.recipe.days === days) return on.promise;
    close();
    let recipe; try { host.prepare(); const no = host.why(); if (no) throw new Error(no); recipe = jupiterRecipe(host.date(), { factor, days }); }
    catch (e) { host.say(e.message, 7); return Promise.reject(e); }
    const mine = on = { kept: host.enter(), recipe, tracks: null, day: 0, gain: 1, promise: null };
    mine.promise = runner.run(recipe, (p) => { if (on === mine) $('.tr-status').textContent = `Working out both years… ${Math.round(100 * p)} %`; }).then((tracks) => {
      if (on !== mine) throw new Error('cancelled');
      mine.tracks = tracks; mine.gain = usefulGain(tracks); mine.day = days; show(); host.told(state());
      return state();
    }, (e) => {
      if (on === mine) { console.warn('two realities:', e); close(); host.say('The two years could not be worked out.', 7); }
      throw e;
    });
    mine.promise.catch(() => {});
    show();
    return mine.promise;
  }
  // day: a whole day of the track; magnify: one of GAINS
  function move({ day, magnify } = {}) {
    if (!on?.tracks) throw new Error('not ready');
    if (day !== undefined && !(Number.isInteger(day) && day >= 0 && day <= on.recipe.days)) throw new RangeError(`day must be a whole number from 0 to ${on.recipe.days}`);
    if (magnify !== undefined && !GAINS.includes(magnify)) throw new RangeError(`magnify must be one of ${GAINS.join(', ')}`);
    on.day = day ?? on.day; on.gain = magnify ?? on.gain; show(); host.told(state());
    return state();
  }

  slider.oninput = () => move({ day: slider.valueAsNumber });
  root.querySelectorAll('[data-gain]').forEach((b) => { b.onclick = () => move({ magnify: Number(b.dataset.gain) }); });
  $('.tr-x').onclick = () => close();
  root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });      // the page's own keys mean other things

  return {
    get on() { return !!on; }, get state() { return state(); }, open, close, move,
    step(by) { if (on?.tracks) move({ day: Math.max(0, Math.min(on.recipe.days, on.day + by)) }); },
    // for scripts: undefined tells, true opens, false leaves, { factor, days, day, magnify } opens if need be and goes there
    ask(what) {
      if (what === undefined) return state();
      if (what === false) return close();
      const { day, magnify, ...how } = what === true ? {} : what, same = on && how.factor === undefined && how.days === undefined;
      return (same ? on.promise : open(how)).then((s) => (day === undefined && magnify === undefined ? s : move({ day, magnify })));
    },
    // each frame
    update() {
      if (!on) return;
      if (!host.here()) close({ whole: false });
      else if (host.changed(on.kept)) { close(); host.say('The Solar system has been changed, so the comparison has ended.', 7); }
      else if (on.tracks && on.shown !== body()) paint();
    },
  };
}
