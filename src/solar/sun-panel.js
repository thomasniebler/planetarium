// The timeline of the Sun's life, over the scene: a slider, what is known at that age, and the Hertzsprung–Russell diagram.
// All numbers come from evolution.js; on.setAge(age) moves the scene there and returns the state to show.
import { ageAt, END_GYR, milestones, MODEL_TODAY, placeOf, planetsAt, START_GYR, sunAt, TODAY_GYR } from './evolution.js';
import { SOURCE } from './sun-track.js';

const NS = 'http://www.w3.org/2000/svg', W = 300, H = 190, STEPS = 1000, WHOLE_LIFE_S = 75;
const fmt = (x) => (x < 10 ? x.toFixed(2) : x < 100 ? x.toFixed(1) : Math.round(x).toLocaleString('en'));

export function createSunPanel(el, on) {
  let age = TODAY_GYR, place = placeOf(age), playing = 0, last = 0, dot = null, past = null, path = [];
  const stops = milestones();
  el.innerHTML = `<header><h3>Life of the Sun</h3><button type="button" class="sl-x" aria-label="Close, back to today" title="Back to today">×</button></header>
    <div class="sl-when"><b></b> <span></span></div>
    <div class="sl-row"><button type="button" class="sl-play" aria-label="Play">▶</button><input type="range" min="0" max="${STEPS}" step="1" aria-label="Age of the Sun"></div>
    <div class="sl-stops">${stops.map((s, i) => `<button type="button" data-stop="${i}">${s.label}</button>`).join('')}</div>
    <p class="sl-earth" role="status"></p>
    <details class="sl-numbers"><summary>Numbers</summary><dl></dl><p class="sl-planets"></p></details>
    <details class="sl-hr"><summary>Hertzsprung–Russell diagram</summary><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Brightness of the Sun against its surface temperature, over its life. Tap the line to go to that age."></svg></details>
    <details class="sl-about"><summary>What is behind this</summary>
      <p>Sun: a published stellar model, ${SOURCE.grid} (<a href="${SOURCE.url}" target="_blank" rel="noopener">MIST</a>; ${SOURCE.papers}), from ${START_GYR.toFixed(2)} to ${END_GYR.toFixed(2)} billion years. Between its rows straight lines, beyond its ends nothing. The model star is not tuned to be our Sun: today it is ${Math.round((MODEL_TODAY.luminosity - 1) * 100)} % too bright, so brightness and radius are given relative to the model’s own today.</p>
      <p>Orbits: an approximation. They widen as the Sun loses mass, nothing else. The tides that pull a planet into a giant star are left out; “probably gone” marks where an estimate (Zahn 1977, as in Schröder &amp; Smith 2008) says they matter. A planet disappears once the Sun reaches its orbit. Models disagree on how much the giant loses and swells: in that of Schröder &amp; Smith it takes the Earth already in the first giant phase. Sun and orbits are drawn to scale here; the planets keep going round at the usual time-lapse.</p>
      <p>Green ring: the habitable zone, where water could stay liquid under air like ours (Kasting et al. 1993, scaled with the Sun’s brightness). What the dry and the molten Earth look like is made up. Today’s continents and today’s stars are shown throughout.</p></details>`;
  const $ = (s) => el.querySelector(s), slider = $('input'), svg = $('svg');
  if (matchMedia('(min-width: 701px) and (min-height: 600px)').matches) $('.sl-numbers').open = true;
  if (matchMedia('(min-width: 701px) and (min-height: 860px)').matches) $('.sl-hr').open = true;

  // --- the diagram: hot is on the left, as astronomers draw it ---
  const X = (T) => 34 + (Math.log10(6400) - Math.log10(T)) / (Math.log10(6400) - Math.log10(2500)) * (W - 46), Y = (L) => H - 32 - (Math.log10(L) + 0.5) / 4.3 * (H - 44);
  const add = (tag, at, text) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (text !== undefined) n.textContent = text; svg.append(n); return n; };
  const line = (list) => list.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
  function draw() {
    for (let i = 0; i <= 600; i++) { const a = ageAt(i / 600), s = sunAt(a); path.push({ x: X(s.tempK), y: Y(s.luminosity), s: i / 600 }); }
    for (const L of [1, 10, 100, 1000]) { add('line', { x1: 34, x2: W - 12, y1: Y(L), y2: Y(L), class: 'grid' }); add('text', { x: 30, y: Y(L) + 3, 'text-anchor': 'end' }, L.toLocaleString('en')); }
    for (const T of [6000, 5000, 4000, 3000]) add('text', { x: X(T), y: H - 18, 'text-anchor': 'middle' }, `${T.toLocaleString('en')} K`);
    add('text', { x: (W + 22) / 2, y: H - 5, 'text-anchor': 'middle' }, '← hotter · surface temperature · cooler →'); add('text', { x: 34, y: 9 }, 'Brightness, today = 1');
    add('path', { d: line(path), class: 'track' }); past = add('path', { class: 'past' });
    const now = sunAt(TODAY_GYR); add('circle', { cx: X(now.tempK), cy: Y(now.luminosity), r: 3.5, class: 'today' }); add('text', { x: X(now.tempK) - 7, y: Y(now.luminosity) + 13, 'text-anchor': 'end', class: 'strong' }, 'today');
    dot = add('circle', { r: 5, class: 'now' });
  }
  draw();
  const pick = (e) => {
    const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W, y = (e.clientY - b.top) / b.height * H;
    if (Math.hypot(X(sunAt(TODAY_GYR).tempK) - x, Y(1) - y) < 7) { stop(); go(TODAY_GYR); return; }
    // where the track crosses itself: the branch the slider is on
    const best = path.reduce((m, p) => { const d = Math.hypot(p.x - x, p.y - y) + 6 * Math.abs(p.s - place); return d < m.d ? { d, p } : m; }, { d: Infinity });
    if (best.d < 30) { stop(); goPlace(best.p.s); }
  };
  svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); pick(e); });
  svg.addEventListener('pointermove', (e) => { if (e.buttons) pick(e); });

  function show(now) {
    const gone = planetsAt(age).filter((p) => p.state === 'swallowed'), unsure = planetsAt(age).filter((p) => p.state === 'unsure'), inZone = planetsAt(age).filter((p) => p.inZone && p.state === 'orbit');
    slider.value = Math.round(place * STEPS); slider.setAttribute('aria-valuetext', `${on.when(age - TODAY_GYR)}, ${now.phase}`);
    $('.sl-when b').textContent = on.when(age - TODAY_GYR); $('.sl-when span').textContent = now.phase;
    $('.sl-earth').textContent = now.earth.text;
    const rows = [['Age', `${age.toFixed(age > 11.4 ? 4 : 2)} billion years`], ['Radius', now.radius < 20 ? `${fmt(now.radius)} × today` : `${fmt(now.radius)} × today (${now.radiusAU.toFixed(2)} AU)`], ['Brightness', `${fmt(now.luminosity)} × today`],
      ['Surface', `${(Math.round(now.tempK / 10) * 10).toLocaleString('en')} K`], ['Mass', `${now.mass.toFixed(3)} × today`], ['Habitable zone', `${fmt(now.hz[0])} to ${fmt(now.hz[1])} AU`], ['Earth’s orbit', now.earth.state === 'swallowed' ? '–' : `${now.earth.a.toFixed(2)} AU`]];
    $('dl').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('.sl-planets').textContent = [gone.length && `Inside the Sun: ${gone.map((p) => p.name).join(', ')}.`, unsure.length && `Probably gone too: ${unsure.map((p) => p.name).join(', ')}.`, `In the habitable zone: ${inZone.map((p) => p.name).join(', ') || 'no planet'}.`].filter(Boolean).join(' ');
    dot.setAttribute('cx', X(now.tempK)); dot.setAttribute('cy', Y(now.luminosity));
    past.setAttribute('d', line([...path.filter((p) => p.s < place), { x: X(now.tempK), y: Y(now.luminosity) }]));
    el.querySelectorAll('[data-stop]').forEach((b) => b.setAttribute('aria-pressed', String(Math.abs(stops[b.dataset.stop].age - age) < 1e-6)));
  }
  function go(a) { age = a; place = placeOf(a); const now = on.setAge(a); if (now) show(now); }
  function goPlace(s) { place = s; age = ageAt(s); const now = on.setAge(age); if (now) show(now); }
  function stop() { cancelAnimationFrame(playing); playing = 0; $('.sl-play').textContent = '▶'; $('.sl-play').setAttribute('aria-label', 'Play'); }
  function tick(t) {
    const s = Math.min(1, place + Math.min(0.1, Math.max(0, t - last) / 1000) / WHOLE_LIFE_S); last = Math.max(last, t);
    goPlace(s); playing = s < 1 && !el.hidden ? requestAnimationFrame(tick) : 0; if (!playing) stop();
  }
  $('.sl-play').onclick = () => { if (playing) { stop(); return; } if (place >= 1) goPlace(placeOf(TODAY_GYR)); last = performance.now(); $('.sl-play').textContent = '❚❚'; $('.sl-play').setAttribute('aria-label', 'Pause'); playing = requestAnimationFrame(tick); };
  slider.oninput = () => { stop(); goPlace(slider.valueAsNumber / STEPS); };
  el.querySelectorAll('[data-stop]').forEach((b) => { b.onclick = () => { stop(); go(stops[b.dataset.stop].age); }; });
  $('.sl-x').onclick = () => on.close();
  el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // the page's own keys mean other things
  return {
    show(a) { el.hidden = false; document.body.classList.add('sun-life'); stop(); go(a); },
    hide() { stop(); el.hidden = true; document.body.classList.remove('sun-life'); },
  };
}
