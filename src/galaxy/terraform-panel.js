// The panel for making Mars habitable (invented, src/solar/terraform.js). It shows itself while Mars is what one looks at,
// flies around or stands on. The page gives a host:
//   near() → Mars is here; ready() → its measured map is loaded; year(), to() → the year it is in, and the one it is on the way to (or null)
//   go(year, seconds), stop()
import { END, marsIn, factsIn } from '../solar/terraform.js';

export function createTerraformPanel({ root, host }) {
  root.innerHTML = `<button type="button" class="tf-open">Terraform Mars</button>
    <div class="tf-body"><div class="tf-head"><b>Terraforming Mars</b> <span>invented</span><button type="button" class="tf-close" aria-label="Close">×</button></div>
      <div class="tf-year" role="status"></div><div class="tf-facts"></div>
      <input type="range" min="0" max="${END}" step="10" value="0" aria-label="Year of the terraforming">
      <div class="tf-buttons"><button type="button" class="tf-run"></button><button type="button" class="tf-back">Back to today</button></div>
      <details><summary>What is real about this?</summary><p>Measured: the heights (MOLA), today’s colours (Viking), today’s air. The sea fills the real basins. All the ice we know of would take it to −4.6 km.</p>
        <p>Invented: the years, the thick air, the water beyond that, and every plant. The carbon dioxide within reach is thought to give about 20 millibars, not a dense atmosphere (Jakosky & Edwards 2018).</p></details></div>`;
  const $ = (c) => root.querySelector(`.${c}`), range = root.querySelector('input'), open = $('tf-open'), body = $('tf-body'), run = $('tf-run'), back = $('tf-back'), yearEl = $('tf-year'), factsEl = $('tf-facts');
  let shown = false, dragging = false, seen = '';
  root.hidden = true;
  const free = (e) => { if (e.detail) e.currentTarget.blur(); };          // or the ship's keys would go to the button
  open.onclick = (e) => { free(e); shown = true; update(); };
  $('tf-close').onclick = (e) => { free(e); shown = false; update(); };
  run.onclick = (e) => { free(e); if (host.to() !== null) host.stop(); else host.go(END, null); update(); };
  back.onclick = (e) => { free(e); host.go(0, null); update(); };
  range.addEventListener('input', () => { dragging = true; host.go(Number(range.value), 'drag'); update(); });
  range.addEventListener('change', () => { dragging = false; host.go(Number(range.value), 'drop'); range.blur(); });
  for (const el of root.querySelectorAll('button, input, summary')) el.addEventListener('keydown', (e) => { if (/^(Space|Enter|Arrow)/.test(e.code)) e.stopPropagation(); });

  function update() {
    const near = host.near(), year = host.year(), to = host.to(), at = dragging ? Number(range.value) : year, key = [near, shown, at, to, host.ready()].join(); if (key === seen) return; seen = key;
    root.hidden = !near || !host.ready(); open.hidden = shown; body.hidden = !shown; if (root.hidden || !shown) return;
    yearEl.textContent = at ? `Year ${at.toLocaleString('en')}` : 'Today'; factsEl.textContent = factsIn(marsIn(at)).join(' · ');
    if (!dragging) range.value = at; range.setAttribute('aria-valuetext', yearEl.textContent);
    run.textContent = to !== null ? 'Stop' : at ? 'Run on' : `Run ${END.toLocaleString('en')} years`; run.disabled = to === null && at >= END; back.disabled = !at || to === 0;
  }
  return { update, open() { shown = true; seen = ''; update(); } };
}
