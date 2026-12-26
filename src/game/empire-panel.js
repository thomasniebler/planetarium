// What an empire puts on the screen: the gauge while a flag is up, clouds for when nobody is supposed to look, and the sheet
// with one's worlds and family. The rules: empire.js.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// host: practise(): on foot on the Moon; people(): { star, world, distLy } of the nearest city world, or null; go(star, world): fly there and land; can(): may one leave from here?
export function createEmpirePanel({ sheet, gauge, curtain, empire, host }) {
  gauge.innerHTML = '<u><i></i></u><p></p>'; const bar = gauge.querySelector('i'), line = gauge.querySelector('p');
  function draw() {
    const e = empire.state, near = host.people();
    const world = (w) => `<li><span><b>${esc(w.name)}</b> <small>${w.star === 'Sun' ? 'Solar system' : esc(w.star)}, since ${w.since}${w.ruler ? `, ruled by ${esc(w.ruler)}` : ''}</small></span><button type="button" data-star="${esc(w.star)}" data-world="${esc(w.name)}">Inspect</button></li>`;
    const god = (g) => `<li><span><b>${esc(g.name)}</b> <small>child of ${esc(g.parent)}; ${esc(g.does)}</small></span><small>${g.rules ? `rules ${esc(g.rules.split('/').slice(1).join('/'))}` : 'travels with you'}</small></li>`;
    sheet.innerHTML = `<header><div><h2 id="empire-title">Your empire</h2><p>${esc(e.rank)} · <b>${s(e.worlds.length, 'world')}</b> · ${s(e.demigods.length, 'demigod')}</p></div><button type="button" class="xp-close" aria-label="Close">×</button></header><div class="xp-body">
      <p>Land anywhere but on the Earth, plant your flag (<b>U</b>, or <b>Conquer</b>) and hold the ring until it is gold. Where somebody lives, they come and object. You win by being convincing (<b>E</b>), not by shooting.</p>
      <p>Say hello to the people of a city world and you may flirt, too (<b>L</b>). Zeus came as a swan. The children are demigods.</p>
      <div class="xp-go"><button type="button" data-go="moon">Practise on the Moon</button>${near ? `<button type="button" data-go="people">Fly to ${esc(near.world)}, somebody lives there</button>` : ''}</div>
      <h3>Worlds</h3><ul>${e.worlds.map(world).join('') || '<li><span>None yet. Everybody starts small. Try a moon.</span></li>'}</ul>
      <h3>Family</h3><ul>${e.demigods.map(god).join('') || '<li><span>No demigods so far.</span></li>'}${e.expecting ? `<li><span>A strange headache, since you met ${esc(e.expecting.parent)}. Take a walk.</span></li>` : ''}</ul>
      <p class="xp-foot">The worlds of the Solar system are real, and nobody can own them (Outer Space Treaty, article II). The empire, the peoples and the demigods are invented. It all stays in this browser.</p></div>`;
  }
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const { go, star, world } = b.dataset, near = go === 'people' ? host.people() : null; api.hide();
    if (go === 'moon') host.practise(); else if (near) host.go(near.star, near.world); else if (star) host.go(star, world);
  });
  for (const t of ['keydown', 'keyup']) sheet.addEventListener(t, (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  addEventListener('keydown', (e) => { if (sheet.hidden || e.key !== 'Escape' || document.querySelector('dialog[open]')) return; e.preventDefault(); e.stopImmediatePropagation(); api.hide(); }, true);
  const api = {
    get on() { return !sheet.hidden; },
    show() { if (document.pointerLockElement) document.exitPointerLock(); draw(); sheet.hidden = false; sheet.scrollTop = 0; document.body.classList.add('office'); },
    hide() { if (sheet.hidden) return; if (sheet.contains(document.activeElement)) document.activeElement.blur(); sheet.hidden = true; document.body.classList.remove('office'); },
    // g: { share, text }, or null when there is no flag to hold
    siege(g) { if (gauge.hidden !== !g) gauge.hidden = !g; if (!g) return; bar.style.width = `${(100 * g.share).toFixed(1)}%`; if (line.textContent !== g.text) line.textContent = g.text; },
    curtain(on, text = '') { if (on) curtain.querySelector('p').textContent = text; curtain.classList.toggle('drawn', !!on); },
  };
  return api;
}
