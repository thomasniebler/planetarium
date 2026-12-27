// Chasing the Moon's shadow: from space the camera goes along with it, on the ground one stands (or drives) in its way.
// The dates and places are real, the clock is the simulation's. What this file knows about the page comes in as `host`.
import { contacts, nextEclipse, placeAt, seenFrom, shadowOf, skyOf } from '../solar/eclipse.js';

const day = (y, m, d, h) => Date.UTC(y, m - 1, d, h);
export const ECLIPSES = [
  { at: day(2027, 8, 2, 10), name: 'Luxor 2027', place: 'Luxor, Egypt', lat: 25.72, lon: 32.6, note: 'The longest one on land for the rest of this century.' },
  { at: day(2026, 8, 12, 18), name: 'Spain 2026', place: 'near León, Spain', lat: 42.6, lon: -5.4, note: 'A black Sun close to the horizon, in the evening light.' },
  { at: day(1999, 8, 11, 11), name: 'Stuttgart 1999', place: 'south of Stuttgart, Germany', lat: 48.66, lon: 9.2, note: 'Most of Germany remembers the clouds. Here it is clear (invented).' },
  { at: day(1973, 6, 30, 12), name: 'Concorde 1973', place: 'the Sahara in Niger', lat: 18.6, lon: 8, note: 'Concorde flew along with this shadow for 74 minutes, at Mach 2.' },
  { at: day(2024, 4, 8, 18), name: 'Mexico 2024', place: 'near Torreón, Mexico', lat: 25.6, lon: -103.3, note: '' },
  { at: day(2081, 9, 3, 9), name: 'Lake Constance 2081', place: 'by Lake Constance', lat: 47.75, lon: 9.1, note: 'The next total one in Germany. Do put it in your calendar.' },
];
const LEAD = 75, FAST = 20, SPACE_SPEED = -2.55;      // s before the shadow comes; how much faster; 10^x days per second from space
const clock = (s) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`;
export const spoken = (s) => { const t = Math.round(s), m = Math.floor(t / 60); return m ? `${m} min ${t % 60} s` : `${t} s`; };
const c0 = (e) => (e.c.from ?? e.c.max) / 1000;
const compass = (deg) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
const kmh = (kmS) => `${(Math.round(kmS * 360) * 10).toLocaleString('en')} km/h`;

// Which one is meant: a name from the list, a date (the eclipse next to it), nothing (the first of the list) or 'next'
export function pickEclipse(what, now = Date.now()) {
  let e = null;
  if (what === undefined || what === null || what === true || what === '') e = ECLIPSES[0];
  else if (what !== 'next') {
    const s = String(what).toLowerCase(); e = ECLIPSES.find((q) => q.name.toLowerCase().includes(s)) ?? ECLIPSES.find((q) => new Date(q.at).toISOString().startsWith(s));
    if (!e) { const t = what instanceof Date ? +what : Date.parse(what); if (!Number.isFinite(t)) return null; now = t - 86400000; }
  }
  const got = nextEclipse(e ? e.at - 5 * 86400000 : now); if (!got) return null;
  if (e) return { ...e, ...got };
  const { hit } = shadowOf(skyOf(got.ms)), day_ = new Date(got.ms).toISOString().slice(0, 10);
  return { ...got, name: day_, place: 'where it lasts longest', lat: hit.lat, lon: hit.lon, note: '' };
}
// from when to when the shadow's middle is on the ground
export function crossing(ms) {
  const on = (t) => !!shadowOf(skyOf(t)).hit; let a = ms, b = ms; const step = 60000;
  while (on(a - step)) a -= step; while (on(b + step)) b += step; return { from: a, to: b };
}
// what it was worth to run after it. mine, still: seconds of totality; drove: metres
export function verdict({ mine, still, drove, kmS, ring }) {
  const what = ring ? 'The ring' : 'Totality', pace = kmS ? ` The shadow left at ${kmh(kmS)}.` : '';
  if (drove < 150) return `${what} lasted ${spoken(mine)}.${pace} Try again with the rover: whoever drives along keeps it longer. A little.`;
  const more = mine - still, km = (drove / 1000).toFixed(1);
  if (more >= 0.5) return `You held on to the shadow for ${spoken(mine)}. Standing still: ${spoken(still)}. ${km} km of flooring it bought you ${more.toFixed(1)} s.${pace} The Moon wins, but it noticed you.`;
  if (more <= -0.5) return `${spoken(mine)} in the shadow. Whoever stayed where you started had ${spoken(still)}. You drove ${km} km the wrong way.${pace}`;
  return `${spoken(mine)} in the shadow, just as if you had stayed put, only with ${km} km more on the clock.${pace}`;
}

// host: { solar, surface(), standing(): on the Earth's ground?, landed(): on any ground?, busy(): is something else going on that needs the Solar system or the same corner of the screen?, home(run), stand(ms, lat, lon), toSpace(), toast, emit, paused(v) }
export function createChase(host) {
  const { solar } = host, card = document.createElement('section');
  card.id = 'eclipse-card'; card.className = 'card'; card.hidden = true; card.setAttribute('aria-label', 'Solar eclipse');
  card.innerHTML = `<header><label>Eclipse <select aria-label="Which eclipse">${ECLIPSES.map((e, i) => `<option value="${i}">${e.name}</option>`).join('')}</select></label><button type="button" data-do="end" aria-label="Close">×</button></header>
    <div class="big"></div><p class="now"></p><div class="do"></div>`;
  document.body.append(card);
  const big = card.querySelector('.big'), now = card.querySelector('.now'), row = card.querySelector('.do'), select = card.querySelector('select');
  let on = null, shown = '', tick = 0, late = false;             // on: the eclipse, and how one is doing; late: over, but still standing there
  const button = (id, label) => `<button type="button" data-do="${id}">${label}</button>`;
  function buttons(list) { const s = list.map(([a, b]) => button(a, b)).join(''); if (s !== shown) { shown = s; row.innerHTML = s; } }
  card.addEventListener('click', (e) => { const what = e.target.dataset?.do; if (what) { act(what); e.target.blur(); } });
  for (const t of ['keydown', 'keyup']) card.addEventListener(t, (e) => { if (e.code !== 'Escape') e.stopPropagation(); });
  select.onchange = () => { const was = host.standing(); start(ECLIPSES[select.value].name, was); select.blur(); };

  function start(what, ground = false) {
    const e = pickEclipse(what); if (!e) return false;
    if (solar.sim.gMult !== 1) solar.setG(1);      // (the shadow's real way needs the real gravity, whatever somebody did to the lever)
    const i = ECLIPSES.findIndex((q) => q.name === e.name), known = [...select.options].find((o) => o.value === '-1');
    if (i < 0) { const o = known ?? new Option('', '-1'); o.textContent = e.name; if (!known) select.add(o); } else known?.remove();
    select.value = String(i);
    on = { ...e, ...crossing(e.ms), rate: 1, over: false, speed: on?.speed }; card.hidden = false; shown = '';      // (speed: of the time before the first one)
    if (ground) return stand();
    return fromSpace();
  }
  function fromSpace() {
    const e = on; e.had = false; host.toSpace();
    return host.home(() => {
      if (on !== e) return;
      e.speed ??= solar.params.speedExp; e.over = false;
      solar.setDate(e.from - 240000); solar.markEclipse(e.ms); solar.setFocus('Earth'); solar.chaseShadow();
      solar.params.speedExp = SPACE_SPEED; solar.params.reverse = false; host.paused(false);
      host.toast(`${e.total ? 'Total' : 'Annular'} solar eclipse of ${new Date(e.ms).toISOString().slice(0, 10)}. The dark spot is the real shadow of the Moon, on its real way over the Earth. Drag to look from elsewhere.${e.note ? ` ${e.note}` : ''}`, 12);
      host.emit('eclipse', { date: new Date(e.ms).toISOString(), total: e.total });
    });
  }
  function stand() {
    const c = contacts(on.ms, on.lat, on.lon), e = on, first = c.from ?? c.max;
    Object.assign(e, { c, had: false, mine: 0, still: 0, was: false, done: false, begin: null, drove: 0, last: null, rate: 1, faced: false, up: false });
    solar.markEclipse(null); host.stand(first - LEAD * 1000, e.lat, e.lon).then((ok) => {
      if (!ok || on !== e) return; tick = 0;
      host.toast(`${e.place[0].toUpperCase()}${e.place.slice(1)}. The Moon’s shadow is on its way. Watch the horizon, then the Sun. Or race it: into the rover, and ${compass(solar.shadowNow()?.heading ?? 135)} as fast as it goes.`, 12);
    });
    return true;
  }
  function end() {
    if (!on) return; const e = on; on = null; card.hidden = true;
    solar.markEclipse(null); solar.chaseShadow(false); if (host.surface()) { host.surface().glass = false; host.surface().clearSky = false; }
    if (e.speed !== undefined) solar.params.speedExp = e.speed;
    if (host.landed()) late = true; else solar.resetSim();
  }
  function act(what) {
    if (!on) return false; const s = host.surface();
    if (what === 'end') end(); else if (what === 'stand' || what === 'again') host.standing() || what === 'stand' ? stand() : fromSpace(); else if (what === 'space') fromSpace();
    else if (what === 'glass' && host.standing()) s.glass = !s.glass; else if (what === 'fast' && host.standing()) on.rate = on.rate > 1 ? 1 : FAST;
    else return false;
    tick = 0; return true;
  }

  // on the ground, every picture. Returns how the eclipse looks from there (eclipse-sky.js), or null
  function ground(dt) {
    const s = host.surface(), sky = solar.eclipseSky(); if (!sky) { s.setEclipse(null); if (on) end(); return null; }
    solar.pass(dt * (on?.rate ?? 1));
    const heavens = solar.eclipseSky(), v = s.setEclipse(heavens, s.spot); if (!v) return null;
    if (on?.c) {
      const e = on, full = (q) => q.inside > 0 || (!e.total && q.d < Math.abs(q.rm - q.rs)), t = dt * e.rate;
      const left = c0(e) - solar.dateMs() / 1000;
      // a low Sun and the coming shadow fit into one picture; with a high Sun one looks at the horizon first
      if (!e.faced) { e.faced = true; if (e.c.alt > 30) s.faceShadow(); else { s.faceSun(); e.up = true; } }
      if (!e.up && left < 14) { e.up = true; s.faceSun(true); }
      if (!e.begin) { e.begin = placeAt(v.lat, v.lon); e.c = contactsHere(e) ?? e.c; }
      const here = placeAt(v.lat, v.lon);
      if (e.last && !e.done) e.drove += 1000 * Math.min(1, Math.hypot(...here.map((x, k) => x - e.last[k]))); e.last = here;
      const st = full(seenFrom(heavens, e.begin)), me = full(v);
      if (st) e.still += t; if (me) e.mine += t;
      if (me && !e.was) { e.rate = 1; host.toast(e.total ? 'Totality. The Sun is a black hole in the sky, and the horizon glows all the way round.' : 'The ring of fire. The Moon is too far away to cover all of the Sun.', 6); host.emit('totality', { began: true }); }
      if (e.was && !me && !e.done && !st) finish(v);
      else if (!me && !st && e.still > 0 && !e.done) finish(v);
      if (me) e.was = true;
    }
    if ((tick -= dt) < 0) { tick = 0.1; showGround(v); }
    return v;
  }
  // When it begins and ends right here, by the simulation's own Sun and Moon (they are a kilometre or two from the tables': seconds)
  function contactsHere(e) {
    if (!e.c.from) return null; const t0 = solar.dateMs(), mid = (e.c.max - t0) / 1000;
    const inside = (s) => { const k = solar.eclipseSky(s); if (!k) return false; const q = seenFrom(k, e.begin); return q.d < Math.abs(q.rm - q.rs); };
    if (!inside(mid)) return null;
    const edge = (out) => { let a = mid, b = out; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (inside(m)) a = m; else b = m; } return t0 + 1000 * a; };
    const half = (e.c.to - e.c.from) / 1000; return { ...e.c, from: edge(mid - half), to: edge(mid + half) };
  }
  function finish() {
    const e = on; e.done = true; const sh = solar.shadowNow(), r = { mine: e.mine, still: e.still, drove: e.drove, kmS: sh?.kmS, ring: !e.total };
    host.toast(verdict(r), 16); host.emit('totality', { began: false, seconds: +e.mine.toFixed(1), standingStill: +e.still.toFixed(1), droveM: Math.round(e.drove) });
  }
  function showGround(v) {
    if (!on) return; card.classList.add('ground'); const e = on, t = solar.dateMs(), c = e.c, s = host.surface(), sh = solar.shadowNow();
    const to = c?.from ? (c.from - t) / 1000 : null, inside = v.total || (!e.total && c?.from && t > c.from && t < c.to);
    big.textContent = inside ? `${clock(e.mine)} in the shadow` : to > 0 ? `Shadow in ${clock(to)}` : e.done ? `${clock(e.mine)} in the shadow` : `${Math.round(100 * v.share)} % covered`;
    big.classList.toggle('in', !!inside);
    const deg = sh && v.shadow ? Math.atan2(-v.shadow.to[2] * Math.cos(v.lon * Math.PI / 180) - v.shadow.to[0] * Math.sin(v.lon * Math.PI / 180), v.shadow.to[1] / Math.cos(v.lat * Math.PI / 180)) * 180 / Math.PI : null;
    now.textContent = `${new Date(t).toISOString().slice(0, 19).replace('T', ' ')} UTC · ${(100 * v.share).toFixed(v.share > 0.99 && v.share < 1 ? 1 : 0)} % covered${sh && v.shadow ? ` · its middle: ${Math.round(v.shadow.km)} km ${compass(deg)}, running ${compass(sh.heading)} at ${kmh(sh.kmS)}` : ''}`;
    buttons([['glass', s.glass ? 'Bare eyes' : 'Telescope'], ['fast', e.rate > 1 ? 'Real time' : `${FAST}× faster`], ['stand', 'Once more'], ['space', 'From space']]);
  }
  // from space, every picture
  function space() {
    if (late && !host.landed()) { late = false; if (!on) solar.resetSim(); }      // back to today on leaving
    if (!on || host.standing()) return; const e = on, t = solar.dateMs();
    // it is over for whoever goes elsewhere or to another time (had: one was there already)
    if (host.landed() || (e.had && (host.busy() || !solar.owns))) { end(); return; } if (Math.abs(t - e.ms) > 5 * 3600000) { if (e.had) end(); return; } if (solar.owns) e.had = true;
    if (tick-- > 0) return; tick = 6; card.classList.remove('ground'); big.classList.remove('in');
    const h = solar.shadowNow();
    if (!e.over && t > e.to + 120000 && solar.chasing) { e.over = true; host.paused(true); host.toast('The shadow has left the Earth and goes on into space. Next time stand in its way.', 8); }
    big.textContent = h ? `${Math.abs(h.lat).toFixed(1)}° ${h.lat < 0 ? 'S' : 'N'}, ${Math.abs(h.lon).toFixed(1)}° ${h.lon < 0 ? 'W' : 'E'}` : t < e.ms ? 'The shadow is coming' : 'The shadow has gone';
    now.textContent = `${new Date(t).toISOString().slice(0, 16).replace('T', ' ')} UTC${h ? ` · ${e.total ? 'full shadow' : 'ring'} ${Math.round(2 * Math.abs(h.km))} km wide, ${kmh(h.kmS)} over the ground` : ''}`;
    buttons([['stand', 'Stand in its way'], ['space', 'From the start']]);
  }
  return {
    start, end, act, ground, space, get active() { return !!on; },
    // as plain numbers, for window.planetarium
    info() {
      if (!on && !solar.eclipseSky()) return null; const h = solar.shadowNow(), s = host.standing() && host.surface()?.eclipse;
      return { name: on?.name ?? null, date: new Date(solar.dateMs()).toISOString(), greatest: on ? new Date(on.ms).toISOString() : null, total: on?.total ?? null,
        shadow: h && { lat: +h.lat.toFixed(3), lon: +h.lon.toFixed(3), widthKm: Math.round(2 * h.km), kmh: Math.round(h.kmS * 3600), headingDeg: Math.round(h.heading) },
        here: s ? { covered: +s.share.toFixed(4), totality: s.total, inS: on?.c?.from ? Math.round((on.c.from - solar.dateMs()) / 1000) : null, seconds: +(on?.mine ?? 0).toFixed(1), standingStill: +(on?.still ?? 0).toFixed(1) } : null };
    },
  };
}
