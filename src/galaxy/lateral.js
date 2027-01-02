// The lateral drive (invented): from the ship among the planets sideways into a neighbouring Solar system, and back.
// This is the panel, the worker and the order of things; the neighbours are made in src/solar/parallel.js, and the page
// gives a host that knows the ship and the running simulation:
//   why()              → null, or why it does not work here and now
//   prepare()              → called before something is opened: ends what does not go together with it
//   capture()          → { state, ship, body }: the simulation, the ship, and the body the ship moves along with
//   ghost(home, there, alpha) / noGhost()
//   go(state, ship)    → put the ship and the simulation into that state; ship null: keep it next to its body, a name: next to that one
//   home(checkpoint)   → everything back as captured; false if the ship is somewhere else and stays there
//   say(text, s), changed(), histories(): the panel next door (history-panel.js)
import { STATIONS, W_MIN, W_MAX, stationAt, changeDay, openAddresses } from '../solar/parallel.js';

const KM = (km) => (km >= 1e6 ? `${(km / 1e6).toPrecision(3)} million km` : `${Math.round(km).toLocaleString('en')} km`);
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
export const dateOf = (day) => new Date(Date.UTC(2000, 0, 1, 12) + day * 86400000).toISOString().slice(0, 10);

// what a neighbour is like, in words
export function describe({ fell, left, moved }) {
  const out = [];
  for (const into of new Set(fell.map((f) => f.into))) { const names = fell.filter((f) => f.into === into).map((f) => f.name); out.push(`${list(names)} ${names.length > 1 ? 'have' : 'has'} fallen into ${into}.`); }
  if (left.length) out.push(`${list(left)} ${left.length > 1 ? 'have' : 'has'} left Jupiter and now ${left.length > 1 ? 'go' : 'goes'} round the Sun.`);
  const far = ['Earth', 'Jupiter'].map((n) => moved.find((m) => m.name === n)).filter(Boolean);
  if (far.length) out.push(`${far.map((m) => `${m.name} is ${KM(m.km)}`).join(', ')} from where it is at home.`);
  return out;
}
// for the panel on the ground, where the one of the drive is hidden: which universe one stands in, or nothing at home
export const standingIn = (away) => (away ? `Another universe (invented): ${away.name}. Take off to go home.` : '');
// the body to arrive at: the ship's own, or, if that is gone, the one that swallowed it
export function arrivalAt(body, diff) {
  const f = diff.fell.find((x) => x.name === body);
  return f ? { body: f.into, missing: body } : { body, missing: null };
}

export function createLateral({ root, host, makeWorker = () => new Worker(new URL('../solar/parallel-worker.js', import.meta.url), { type: 'module' }) }) {
  root.innerHTML = `<div class="lat-head"><b>Lateral drive</b> <span>invented</span></div>
    <div class="lat-pick"><input type="range" min="${W_MIN}" max="${W_MAX}" step="0.01" value="0" aria-label="Fifth axis: which neighbouring universe">
      <div class="lat-marks" aria-hidden="true">${STATIONS.map((s) => `<i style="left:${((s.w - W_MIN) / (W_MAX - W_MIN)) * 100}%">${s.w > 0 ? '+' : s.w < 0 ? '−' : ''}${Math.abs(s.w)}</i>`).join('')}</div></div>
    <div class="lat-text" role="status"></div>
    <div class="lat-buttons"><button type="button" class="go">Jump</button><button type="button" class="stop">Cancel</button><button type="button" class="other">Histories</button></div>`;
  const range = root.querySelector('input'), pick = root.querySelector('.lat-pick'), textEl = root.querySelector('.lat-text'), go = root.querySelector('.go'), stop = root.querySelector('.stop'), other = root.querySelector('.other');
  root.hidden = true;

  let open = null;    // while choosing: { from, worker, ready: Map(w → { state, diff }), asked, nav, chart, plan, w, failed }
  let away = null;    // over there: { station, from, diff, nav }
  let opening = 0, waiting = [];

  const settle = (error) => { const w = waiting; waiting = []; w.forEach((p) => p(error)); };
  function choose(w) {
    if (!open) return;
    open.w = Math.max(W_MIN, Math.min(W_MAX, w));
    const s = stationAt(open.w), before = open.station; open.station = s;
    if (s !== before) {
      open.plan = null; open.nav?.cancel();
      if (s.w !== 0) {
        if (!open.ready.has(s.w) && !open.asked.has(s.w)) { open.asked.add(s.w); open.worker.postMessage({ w: s.w }); }
        if (open.nav) open.plan = open.nav.begin(open.chart(s.w), 1);
      }
    }
    show();
  }
  const isReady = () => !!(open?.plan && open.ready.has(open.station.w));

  function show() {
    root.hidden = !open && !away;
    if (root.hidden) return;
    root.classList.toggle('away', !!away); pick.hidden = !!away; stop.hidden = other.hidden = !!away; go.disabled = false;
    if (away) {
      const s = away.station;
      textEl.innerHTML = `<p><b>${s.name}</b> (w ${s.w > 0 ? '+' : '−'}${Math.abs(s.w)}): ${s.text} since ${dateOf(away.day)}.</p><details${innerWidth > 700 ? ' open' : ''}><summary>What is different</summary><p>${describe(away.diff).join(' ')}</p><p>Invented: Jupiter’s mass. Computed: what gravity made of it.</p></details>`;
      go.textContent = 'Back home'; return;
    }
    if (document.activeElement !== range || Number(range.value) !== open.w) range.value = open.w;
    const s = open.station, r = open.ready.get(s.w);
    range.setAttribute('aria-valuetext', s.name);
    host.ghost(open.from.state, s.w ? r?.state : null, s.w ? Math.min(1, Math.abs(open.w / s.w)) : 0);
    go.textContent = 'Jump'; go.disabled = !isReady();
    let html;
    if (open.failed) html = `<p>${open.failed}</p>`;
    else if (s.w === 0) html = '<p><b>Home.</b> Move along the axis to see the universes next door. Purple: how it looks there.</p>';
    else {
      html = `<p><b>${s.name}:</b> ${s.text}, and has had it since ${dateOf(open.day)}.</p>`;
      if (!r) html += '<p>Working out the past year over there…</p>';
      else {
        html += `<p>${describe(r.diff).join(' ')}</p>`;
        const { body, missing } = arrivalAt(open.from.body, r.diff);
        if (missing) { html += `<p class="warn">${missing} is gone over there. You would arrive at ${body} instead.</p>`; go.textContent = `Jump to ${body}`; }
      }
      html += '<p class="sub">Invented: Jupiter’s mass. Computed: what gravity makes of it.</p>';
    }
    if (textEl.innerHTML !== html) textEl.innerHTML = html;
  }

  function close() {
    if (!open) return;
    open.worker.terminate(); open.nav?.cancel(); open = null; opening++;
    host.noGhost(); settle(new Error('cancelled')); show(); host.changed();
  }
  function start() {
    if (open || away) return !!open;
    host.prepare(); const no = host.why(); if (no) { host.say(no, 7); return false; }
    let from, worker;
    try { from = host.capture(); worker = makeWorker(); } catch (e) { console.warn('lateral drive:', e); host.say('The lateral drive does not start here.'); return false; }
    const id = ++opening, day = changeDay(from.state.t);
    const mine = open = { from, day, worker, ready: new Map(), asked: new Set(), nav: null, chart: null, plan: null, station: null, w: 0, failed: null };
    const fail = (e) => { if (open !== mine) return; console.warn('lateral drive:', e); mine.failed = 'The universes next door could not be worked out.'; settle(new Error(mine.failed)); show(); };
    worker.onmessage = ({ data }) => { // from an earlier session nothing arrives: its worker is gone
      if (open !== mine) return;
      if (data.error) { fail(data.error); return; }
      mine.ready.set(data.w, data); show(); if (isReady()) settle();
    };
    worker.onerror = (e) => fail(e.message); worker.onmessageerror = () => fail('unreadable answer');
    worker.postMessage({ state: from.state, day });
    openAddresses(from.state.t, from.body).then(({ nav, chart }) => {
      if (opening !== id || open !== mine) return;
      mine.nav = nav; mine.chart = chart;
      if (mine.station?.w) mine.plan = nav.begin(chart(mine.station.w), 1);
      show(); if (isReady()) settle();
    }, fail);
    choose(0); host.changed();
    return true;
  }
  function jump() {
    if (!isReady()) return false;
    host.prepare(); const no = host.why(); if (no) { host.say(no, 7); return false; }
    const { nav, plan, station, day } = open, { state, diff } = open.ready.get(station.w);
    const from = host.capture(); // the ship has flown on since the panel was opened
    const { body, missing } = arrivalAt(from.body, diff);
    host.go(state, missing ? body : null, from);
    nav.commit(plan.token);       // only now: if anything above throws, we are still at home
    open.worker.terminate(); open = null; opening++; host.noGhost();
    away = { station, from, diff, nav, day };
    waiting = []; show(); host.changed();
    host.say(`You are in another universe: ${station.text}. Your own waits as you left it.`, 9);
    host.jumped?.(station);
    return true;
  }
  function home() {
    if (!away) return false;
    const no = host.whyNotHome(); if (no) { host.say(no, 6); return false; }
    const shipToo = host.home(away.from); away.nav.back(); away = null; show(); host.changed();
    host.say(shipToo ? 'Home again. Here no time has passed.' : 'The Solar system is your own again. The ship stays where it is.', 7); host.jumped?.(null);
    return true;
  }

  range.addEventListener('input', () => choose(Number(range.value)));
  range.addEventListener('pointerup', () => range.blur());      // or the ship's keys would go to the slider
  range.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.stopPropagation(); jump(); } else if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  go.onclick = (e) => { if (away) home(); else jump(); if (e.detail) go.blur(); };
  stop.onclick = () => close();
  other.onclick = () => { close(); host.histories(); };
  for (const b of [go, stop, other]) b.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); });

  return {
    get on() { return !!open; },
    get away() { return away && { w: away.station.w, name: away.station.name, body: 'Jupiter', massFactor: away.station.factor, since: dateOf(away.day), invented: true, fell: away.diff.fell, left: away.diff.left }; },
    toggle() { if (away) home(); else if (open) close(); else start(); },
    close, home, jump,
    slide(d) { if (open) choose(open.w + d); },
    // the date was set anew or everything put back: that is the ordinary universe, there is nothing to go back to
    forget() { if (open) close(); if (!away) return false; away = null; show(); host.changed(); host.jumped?.(null); return true; },
    // for scripts: there in one go. elsewhere: also if the body the ship is at does not exist there
    async to(w, { elsewhere = false } = {}) {
      if (away) throw new Error('already in another universe: goHome() first');
      if (!STATIONS.some((s) => s.w === w && w !== 0)) throw new Error(`no such universe: ${STATIONS.filter((s) => s.w).map((s) => s.w).join(', ')}`);
      host.prepare(); const no = host.why(); if (no) throw new Error(no);
      if (!start()) throw new Error('the lateral drive does not start here');
      choose(w);
      if (open.failed) throw new Error(open.failed);
      if (!isReady()) { const error = await new Promise((resolve) => waiting.push(resolve)); if (error) throw error; }
      if (!open || open.station.w !== w) throw new Error('cancelled');
      const { missing, body } = arrivalAt(host.capture().body, open.ready.get(w).diff);
      if (missing && !elsewhere) { close(); throw new Error(`${missing} is gone over there; { elsewhere: true } arrives at ${body}`); }
      if (!jump()) throw new Error('the jump did not happen');
      return this.away;
    },
    update() { const no = open && host.why(); if (no) { close(); host.say(no, 7); } },
  };
}
