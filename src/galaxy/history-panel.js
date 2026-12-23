// The panel for other histories of the Earth: a tree one can tap, a slider for the age, and the way there, across and
// home. What the histories are is in histories.js, what they look like in src/solar/history-view.js. The host is the page:
//   why()                     → null, or why it does not work here and now
//   prepare()              → called before something is opened: ends what does not go together with it
//   near()                    → is the Earth in front of the ship
//   show(here, there, half)   → looks (lookOf) side by side, or only `here`
//   sweep(there)              → the seam runs across, and `there` is what is
//   hide()                    → our own Earth
//   arrive() / leave(place)   → put the ship before the Earth: gives the place it was at, or null if it was there already; and back
//   say(text, s), changed(), jumped(state), universes()
import { HISTORIES, NOW_MYR, END_MYR, STEP_MYR, historyOf, historyAt, eventsOf, lastEpoch, epochIn, firstLook, lookOf, openHistories, chartOf, navigationAt } from './histories.js';

const TEXT = {
  any: ['Nothing lives here.', 'Microbes, and nobody to look at them.', 'Plants and animals.', 'Somebody has invented things.', 'Cities, and ships in orbit.'],
  elder: ['Nothing lives here.', 'Microbes in a hurry.', 'Plants and animals, long before ours.', 'The whole planet is one city.', 'The whole planet is one city, and so is the sky.'],
  purple: ['An empty sea.', 'Purple microbes from coast to coast.'],
  snow: ['Ice, and nothing under it.', 'Microbes under a kilometre of ice. No complaints so far.'],
  saur: ['', '', 'Dinosaurs, looking up briefly.', 'Dinosaurs with cities. The doors are very high.', 'Dinosaurs with a space programme. Short arms, long levers.'],
  garden: ['', '', 'Plants and animals.', 'Everybody has planted something.', 'Gardens all the way up. The ring is open to the public.'],
  last: ['Nothing.', 'Microbes. They were here first, and they are here last.', 'No more lamps. Something rustles.', 'The lamps go out, one by one.'],
};
const ageText = (t) => `${(t / 1000).toFixed(2)} billion years old`;
const whenText = (t) => (t === NOW_MYR ? 'today' : t < NOW_MYR ? `${(NOW_MYR - t).toLocaleString('en')} million years ago` : `in ${t - NOW_MYR} million years`);
// what is there at that age, in words
export function describeHistory(id, myr) {
  const h = historyOf(id), at = historyAt(id, myr);
  if (id === 'home' && myr === NOW_MYR) return h.what;
  if (at.shared && h.fork !== NOW_MYR) return `${TEXT.any[at.stage]} Up to here it is our own past; the ways part ${whenText(h.fork)}.`;
  if (at.shared) return 'Up to today it is our own history. Move on to see the rest.';
  const fell = at.events.some((e, i) => e.event === 'setback' && at.events[i - 1].stage === 4) && at.stage < 4;
  return `${(id === 'home' ? TEXT.any : TEXT[id])[at.stage] || TEXT.any[at.stage]}${fell ? ' The ring did not survive the last impact.' : ''}`;
}

// Age to place on the tree and back: much room for the forks, little for the billions of years before
const KNOTS = [[0, 0], [2100, 0.24], [3890, 0.4], [4470, 0.5], [NOW_MYR, 0.58], [END_MYR, 1]];
const along = (v, a, b) => { let i = 1; while (i < KNOTS.length - 1 && v > KNOTS[i][a]) i++; const p = KNOTS[i - 1], q = KNOTS[i]; return p[b] + (q[b] - p[b]) * Math.max(0, Math.min(1, (v - p[a]) / (q[a] - p[a]))); };
export const placeOf = (myr) => along(myr, 0, 1);
export const ageAt = (x) => Math.round(along(x, 1, 0) / STEP_MYR) * STEP_MYR;

const X = (myr) => 8 + 324 * placeOf(myr), LANE = { elder: 16, purple: 42, snow: 68, home: 96, saur: 124, garden: 150, last: 176 };
function drawTree() {
  const width = (stage) => 1.2 + 1.7 * stage;
  return HISTORIES.map((h) => {
    const y = LANE[h.id], y0 = LANE.home, from = h.fork ?? 0, end = lastEpoch(h.id), bend = h.fork === null ? 0 : 24, start = X(from) + bend;
    let stage = historyAt(h.id, from).stage, t = from, parts = bend ? `<path d="M${X(from)},${y0} C${X(from) + 14},${y0} ${X(from) + 8},${y} ${start},${y}" stroke-width="${width(stage)}"/>` : '';
    for (const e of [...eventsOf(h.id).filter((e) => e.myr > from), { myr: end, stage: 0 }]) {
      const a = Math.max(start, X(t)), b = Math.max(start, X(e.myr));
      if (b > a) parts += `<path d="M${a},${y} H${b}" stroke-width="${width(stage)}"/>`;
      stage = e.stage; t = e.myr;
    }
    const label = h.id === 'home' ? `<text x="${X(end) + 7}" y="${y + 4}">Today. Ours ends here</text>` : `<text x="332" y="${y - 6}" text-anchor="end">${h.name}</text>`;
    return `<g data-id="${h.id}" style="--c:${h.color}" tabindex="0" role="button" aria-label="${h.name}"><rect x="${bend ? start - 6 : 0}" y="${y - 13}" width="${340 - (bend ? start - 6 : 0)}" height="26"/>${parts}${label}</g>`;
  }).join('');
}

export function createHistoryPanel({ root, host }) {
  root.innerHTML = `<div class="his-top"><div class="lat-head"><b>Histories of the Earth</b> <span>invented</span></div>
    <svg viewBox="0 0 340 190" role="group" aria-label="Tree of histories: thicker means more advanced life">${drawTree()}<line class="now" y1="2" y2="188"/></svg></div><div class="his-bottom">
    <div class="his-age"><button type="button" class="play" aria-label="Let time run">▶</button><input type="range" min="0" max="1" step="0.001" aria-label="Age of the Earth"></div>
    <div class="lat-text" role="status"></div>
    <div class="lat-buttons"><button type="button" class="go">Jump</button><button type="button" class="stop">Cancel</button><button type="button" class="other">Universes</button></div></div>`;
  const $ = (q) => root.querySelector(q), range = $('input'), play = $('.play'), textEl = $('.lat-text'), go = $('.go'), stop = $('.stop'), other = $('.other'), line = $('.now');
  root.hidden = true;
  let open = false, cur = 'home', pick = 'home', myr = NOW_MYR, playing = false, running = 0;
  let ways = null, loading = null, failed = null, from = null;       // from: where the ship was before it was put in front of the Earth

  const load = () => (loading ??= openHistories().then((w) => { ways = w.registry; }, (e) => { console.warn('histories:', e); failed = 'The histories cannot be opened in this browser.'; }).then(show));
  const state = () => (cur === 'home' ? null : { id: cur, name: historyOf(cur).name, myr, forkMyr: historyOf(cur).fork, stage: historyAt(cur, myr).stageName, shared: historyAt(cur, myr).shared, invented: true });

  function look() {
    if (!open && cur === 'home') { host.hide(); return; }
    const here = lookOf(cur, epochIn(cur, myr));
    if (open && pick !== cur && host.near()) host.show(here, lookOf(pick, epochIn(pick, myr)), true); else host.show(here, here, false);
  }
  function show() {
    root.hidden = !open; document.body.classList.toggle('histories', open); if (!open) return;
    const h = historyOf(pick), t = epochIn(pick, myr), text = describeHistory(pick, t), moving = pick !== cur;
    for (const g of root.querySelectorAll('g[data-id]')) { g.classList.toggle('on', g.dataset.id === pick); g.classList.toggle('here', g.dataset.id === cur); g.setAttribute('aria-pressed', g.dataset.id === pick); }
    line.setAttribute('x1', X(t)); line.setAttribute('x2', X(t));
    if (Math.abs(ageAt(Number(range.value)) - t) >= STEP_MYR || document.activeElement !== range) range.value = placeOf(t);
    range.setAttribute('aria-valuetext', `${ageText(t)}, ${whenText(t)}`);
    root.style.setProperty('--c', h.color);
    let html = `<p><b>${h.name}</b> · ${ageText(t)} (${whenText(t)})</p><p>${failed ?? text}</p>`;
    if (h.id !== 'home') html += `<p class="cause">${h.cause}</p>`; else if (cur === 'home') html += '<p class="cause">Tap a branch to see how else it could have gone.</p>';
    if (moving && !host.near()) html += '<p class="warn">The jump puts the ship in front of the Earth.</p>';
    if (textEl.innerHTML !== html) textEl.innerHTML = html;
    go.hidden = !moving && cur === 'home'; go.disabled = moving && !ways;
    go.textContent = !moving || pick === 'home' ? 'Back home' : cur === 'home' ? 'Jump' : 'Cross over';
    stop.textContent = cur === 'home' ? 'Cancel' : 'Hide'; other.hidden = cur !== 'home';
    play.textContent = playing ? '❚❚' : '▶'; play.setAttribute('aria-label', playing ? 'Stop time' : 'Let time run');
  }
  const refresh = () => { show(); look(); };
  function choose(id) { pick = historyOf(id).id; myr = firstLook(pick, myr); refresh(); load(); }
  function setAge(t) { const to = epochIn(pick, t); if (to === myr) return; myr = to; refresh(); }

  function start() {
    if (open) return true;
    host.prepare(); const no = host.why(); if (no) { host.say(no, 7); return false; }
    open = true; pick = cur; load(); refresh(); host.changed(); return true;
  }
  function close() { if (!open) return; open = playing = false; pick = cur; if (cur === 'home') myr = NOW_MYR; refresh(); host.changed(); }
  function jump() {
    if (pick === cur || pick === 'home') return cur !== 'home' && home();
    if (!ways) return false;
    host.prepare(); const no = host.why(); if (no) { host.say(no, 7); return false; }
    const shared = Math.min(epochIn(cur, myr), epochIn(pick, myr));      // one crosses at an age both know, and goes on from there
    const nav = navigationAt(ways, cur, shared), plan = nav.begin(chartOf(cur, pick), 1);
    ways.address({ ...plan.target, epochMyr: myr });
    const was = host.arrive(); if (cur === 'home') from = was;
    nav.commit(plan.token); cur = pick; host.sweep(lookOf(cur, myr)); show(); host.changed(); host.jumped(state());
    host.say(`${historyOf(cur).name}: ${historyOf(cur).what.toLowerCase()}. ${historyOf(cur).cause}`, 9);
    return true;
  }
  function home(quiet = false) {
    if (cur === 'home') return false;
    cur = pick = 'home'; myr = NOW_MYR; playing = open = false;
    if (quiet) host.hide(); else { host.sweep(null); if (from) host.leave(from); host.say('Home again. The Earth is the one you know.', 6); }
    from = null; show(); host.changed(); host.jumped(null); return true;
  }

  for (const g of root.querySelectorAll('g[data-id]')) {
    g.addEventListener('click', () => { choose(g.dataset.id); g.blur(); });
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); choose(g.dataset.id); } });
  }
  range.addEventListener('input', () => { playing = false; setAge(ageAt(Number(range.value))); show(); });
  range.addEventListener('pointerup', () => range.blur());       // or the ship's keys would go to the slider
  range.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.stopPropagation(); jump(); } else if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  const press = (b, run) => { b.onclick = (e) => { run(); if (e.detail) b.blur(); }; b.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); }); };
  press(go, jump); press(stop, close); press(other, () => { close(); host.universes(); });
  press(play, () => { playing = !playing; if (playing) { running = myr >= lastEpoch(pick) ? 0 : placeOf(myr); setAge(ageAt(running)); } show(); });

  return {
    get on() { return open; },
    get away() { return state(); },
    toggle() { if (open) close(); else start(); },
    close, home, jump,
    slide(d) { if (open) { playing = false; setAge(ageAt(Math.max(0, Math.min(1, placeOf(myr) + d)))); show(); } },
    forget() { if (cur === 'home') { close(); return false; } return home(true); },
    // for scripts: there in one go, or to another age of the history one is in
    async to(id, age) {
      const h = historyOf(id), t = age === undefined ? (id === cur ? myr : firstLook(id, myr)) : age;
      historyAt(id, t);                                                   // refuses an age this history does not know
      if (h.id === 'home') { if (t !== NOW_MYR) throw new RangeError('At home it is today'); home(); return null; }
      host.prepare(); const no = host.why(); if (no) throw new Error(no);
      await load(); if (failed) throw new Error(failed);
      playing = false; myr = t; pick = h.id;
      if (h.id === cur) { refresh(); return state(); }
      if (!jump()) throw new Error('the jump did not happen');
      return state();
    },
    update(dt) {
      if (open && cur === 'home') { const no = host.why(); if (no) { close(); host.say(no, 7); return; } }
      if (!playing) return;
      running = Math.min(placeOf(lastEpoch(pick)), running + dt / 24); setAge(ageAt(running));
      if (running >= placeOf(lastEpoch(pick))) { playing = false; show(); }
    },
  };
}
