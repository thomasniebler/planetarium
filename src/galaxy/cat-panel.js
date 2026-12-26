// What the panel says while the cat is there (she herself: src/solar/cat.js)
const num = (x, d = 0) => x.toLocaleString('en', { maximumFractionDigits: d });
const long = (d) => (d > 800 ? `${num(d / 365.25, 1)} years` : `${num(d)} days`);

export function createCatPanel(el, { shoo, no, stroke, offer, list }) {
  el.innerHTML = `<header><h3>The cat</h3><button type="button" class="nb-x" aria-label="Shoo the cat away" title="Shoo">×</button></header>
    <div class="nb-when"><b></b> <span role="status"></span></div><dl></dl>
    <div class="nb-row"><button type="button" class="cat-no">No!</button><button type="button" class="cat-stroke">Stroke her</button><button type="button" class="cat-shoo">Shoo</button></div>
    <label class="cat-next">Next, please: <select><option value="">she decides</option></select></label>
    <details class="nb-more"><summary>What is behind this</summary><dl></dl>
      <p><b>Computed:</b> everything after the paw. There is no floor in space for a planet to fall to. What keeps it up is its speed round the Sun. She takes nine tenths of that away, and the Sun is all the “down” there is. How long the fall takes, and who gets in the way, comes from the gravity between all the bodies.</p>
      <p><b>Invented:</b> the cat, the table, and the light on both, which comes from a little higher than the Sun really stands. The planets are drawn enlarged, as everywhere here, and the cat is as large as the planet needs her to be. She has refused to be weighed, so she pulls on nothing.</p></details>`;
  const $ = (s) => el.querySelector(s), select = $('select'); let key = '', names = '', near = false;
  $('.nb-x').onclick = $('.cat-shoo').onclick = shoo; $('.cat-no').onclick = no; $('.cat-stroke').onclick = stroke; select.onchange = () => { if (select.value) offer(select.value); };
  el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  return {
    // once per picture; writes only what has changed
    update(cat) {
      const s = cat?.state, on = !!s; if (el.hidden === on) { el.hidden = !on; document.body.classList.toggle('cat', on); } if (near !== !!cat?.seen) { near = !!cat?.seen; document.body.classList.toggle('cat-near', near); } if (!on) { key = ''; return; }
      const say = cat.words(), can = ['sit', 'reach', 'tap', 'stare'].includes(s.act), now = [s.body, say, s.act, s.fallen, can].join('|');
      const all = cat.list().filter((n) => n !== s.body).join(); if (all !== names) { names = all; select.replaceChildren(new Option('she decides', ''), ...all.split(',').filter(Boolean).map((n) => new Option(n, n))); }
      if (now === key) return; if (key && !key.startsWith(`${s.body}|`)) select.value = ''; key = now;
      $('.nb-when b').textContent = s.body; $('.nb-when span').textContent = say; $('.cat-no').disabled = !can;
      const rows = s.takenKmS ? [['Speed she took away', `${num(s.takenKmS, 1)} km/s`], ['Speed left', `${num(s.leftKmS, 1)} km/s`], ['Way down', `about ${long(s.fallDays)}`], ['Off the table so far', String(s.fallen)]] : [['Weight of the cat', 'refused'], ['Off the table so far', String(s.fallen)]];
      const html = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); el.querySelectorAll('dl').forEach((d) => { d.innerHTML = html; });
    },
  };
}
