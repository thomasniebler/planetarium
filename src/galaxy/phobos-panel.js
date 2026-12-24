// What the panel says while Phobos becomes a ring (the show itself: src/solar/phobos.js)
import { inWords } from '../solar/phobos.js';

const fmt = (x) => Math.round(x).toLocaleString('en');
const YEAR = 365.25 * 86400;

export function createPhobosPanel(el, { end, again, hold }) {
  el.innerHTML = `<header><h3>Phobos becomes a ring</h3><button type="button" class="nb-x" aria-label="Put Phobos back" title="Put Phobos back">×</button></header>
    <div class="nb-when"><b></b> <span></span></div><dl></dl>
    <div class="nb-row"><button type="button" class="nb-hold">Pause</button><button type="button" class="ph-skip">Skip ahead</button><button type="button" class="ph-again">Once more</button></div>
    <details class="nb-more"><summary>What is behind this</summary><dl></dl>
      <p><b>Real:</b> Phobos comes about 2 cm closer to Mars every year, because of the tides. In 20 to 40 million years it will fall apart or fall down (<a href="https://doi.org/10.1038/ngeo2583" target="_blank" rel="noopener">Black &amp; Mittal 2015</a>).</p>
      <p><b>Computed:</b> the break-up. <span class="ph-n"></span> boulders pull on each other, touch and rub, and Mars pulls on all of them. Nobody tells Phobos when to break or how. Afterwards every piece keeps its orbit; as these differ a little, the inner pieces overtake the outer ones and close the ring within weeks.</p>
      <p><b>A guess:</b> how firmly the boulders stick together. Nobody knows. It is chosen so that Phobos gives way at about 1.7 radii of Mars, as weak rock would. The last few hundred kilometres pass in hours instead of ages.</p>
      <p><b>Made up:</b> how the ring flattens and spreads in the end, its bands and its colour, and the speed at which its pieces turn. In the shadow of Mars it would be darker.</p></details>`;
  const $ = (s) => el.querySelector(s); let show = null, key = '';
  $('.nb-x').onclick = end; $('.ph-again').onclick = again; $('.nb-hold').onclick = hold; $('.ph-skip').onclick = () => show?.skip();
  el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  const tell = (s) => (!s?.state.on ? null : { act: s.state.act, seconds: s.state.t, distanceKm: s.state.act === 'ring' ? null : Math.round(s.state.a), loose: s.state.loose, bondsLeft: s.state.bonds, boulders: s.amount.n });
  return {
    tell,
    // once per picture; writes only what has changed
    update(s, paused) {
      show = s; const S = s?.state, on = !!S?.on;
      if (el.hidden === on) { el.hidden = !on; document.body.classList.toggle('phobos', on); }
      if (!on) { key = ''; return; }
      const inn = S.act === 'in', ring = S.act === 'ring', when = inn ? `Today + ${(S.t / YEAR / 1e6).toFixed(0)} million years` : ring ? `${inWords(S.t)} later` : S.loose > 0.002 ? 'Phobos breaks' : 'The last hours';
      const what = inn ? 'Phobos circles closer and closer.' : !ring ? (S.loose < 0.002 ? 'Its own gravity can hardly hold it any more.' : S.loose < 0.6 ? 'Mars pulls it apart, along the orbit.' : 'The inner pieces run ahead, the outer ones fall behind.') : S.x < 0.42 ? 'Every piece on its own orbit: the ring closes.' : S.x < 0.6 ? 'They bump into each other until all go the same way.' : S.x < 1 ? 'The ring spreads, inwards and outwards.' : 'Mars has rings.';
      const rows = [ring ? ['Pieces drawn', fmt(s.amount.ring)] : ['Distance from the middle of Mars', `${fmt(S.a)} km`], ring ? ['Computed boulders', fmt(s.amount.n)] : inn ? ['Distance today', '9,376 km'] : ['Bonds that still hold', `${Math.round(100 * S.bonds)} %`]];
      if (S.act === 'heap') rows.push(['Torn away', `${Math.round(100 * S.loose)} %`], ['Hours gone by', (S.t / 3600).toFixed(1)]);
      const now = [when, what, ...rows.flat(), paused, inn || ring].join('|'); if (now === key) return; key = now;
      $('.nb-when b').textContent = when; $('.nb-when span').textContent = what; $('.nb-hold').textContent = paused ? 'Go on' : 'Pause'; $('.ph-n').textContent = fmt(s.amount.n);
      $('.ph-skip').hidden = S.act === 'heap' || (ring && S.x >= 1);
      const html = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); el.querySelectorAll('dl').forEach((d) => { d.innerHTML = html; });
    },
  };
}
