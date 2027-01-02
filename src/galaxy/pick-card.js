// What was pointed at: a ring round the dot, and a card that says what it is, what about it is measured or invented, and
// takes one there (the view alone, or the ship with a landing on the way).
export function createPickCard({ root, ring, fly, land, stand, closed }) {
  root.innerHTML = `<header><strong></strong><button type="button" data-act="close" aria-label="Close">×</button></header>
    <p class="pick-what"></p><table class="pick-facts"></table><p class="pick-tag"></p>
    <div><button type="button" data-act="fly">Fly there</button><button type="button" data-act="land">Land there</button></div>`;
  const $ = (s) => root.querySelector(s);
  let item = null;
  root.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act; if (!act || !item) return;
    const it = item; if (act === 'close') { api.hide(); closed?.(); return; }
    api.hide(); (act === 'fly' ? fly : land)(it);
  });
  const api = {
    get item() { return item; },
    // what: one line; tag: { text, kind: 'measured' | 'mixed' | 'invented' }; lands: false if there is nothing to land on
    show(it, { what, tag, lands = true }) {
      item = it; $('strong').textContent = it.title ?? it.name; $('.pick-what').textContent = what; $('.pick-tag').textContent = tag.text;
      $('.pick-facts').hidden = !it.facts; $('.pick-facts').replaceChildren(...(it.facts ?? []).map((f) => { const r = document.createElement('tr'); for (const t of f) r.insertCell().textContent = t; return r; }));
      $('.pick-tag').dataset.kind = tag.kind;
      $('[data-act=land]').hidden = !lands; root.hidden = false; stand?.();
    },
    hide() { item = null; root.hidden = true; ring.hidden = true; },
    // at: [x, y] on the screen, or null (behind the camera)
    mark(at) { ring.hidden = !at; if (at) ring.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`; },
  };
  return api;
}
// what is measured about a place and what is not, in one line
export function originOf(it) {
  if (it.kind === 'rock' && it.host) return { kind: 'invented', text: 'Invented, like everything small round other stars' };
  if (it.kind === 'rock') return { kind: 'invented', text: 'The belt is real, this one in it is invented' };
  if (it.kind === 'sat') return { kind: 'mixed', text: 'Computed orbit. Nothing to land on, but the ship keeps it company' };
  if (it.kind === 'star' && it.island) return { kind: 'invented', text: it.island.beyond ? 'Invented star in an invented galaxy' : it.island.dot ? 'Invented star in a galaxy whose place is measured' : 'Invented star: no telescope tells single ones apart here' };
  if (it.island?.beyond) return { kind: 'invented', text: 'Invented, and so is its distance: the surveys have no galaxy here' };
  if (it.island) return it.invented ? { kind: 'invented', text: 'Invented galaxy in a real cluster' } : { kind: 'mixed', text: `Place measured (${it.entry ? '6dF Galaxy Survey' : 'Sloan survey'}). Stars and planets invented` };
  if (it.assumed) return { kind: 'mixed', text: 'Direction and brightness measured. Distance assumed, planets invented' };
  if (it.system && !it.system.invented) return { kind: 'measured', text: 'Star and planets measured. Their surfaces are invented' };
  if (it.kind === 'star' || it.kind === 'exo') return { kind: 'mixed', text: 'Star measured. Planets invented' };
  return { kind: 'mixed', text: 'Measured. The planets to land on are invented' };
}
