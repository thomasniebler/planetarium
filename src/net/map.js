// The others on the sky map: a mark with a name where they are, and a list of everybody with a way to follow them.
import { describe, wayTo, groups, canLocate, canPursue, resolveWay } from './whereabouts.js';

// extra(): somebody else to mark, or null: the ship one is following between the stars; know: see whereabouts.js; toScreen(player) → { x, y, au } or null (not in view); here() → the star whose system one is in; go(way, player)
export function createMap({ root, live, know, toScreen, here, distance, go, extra = () => null }) {
  const marks = new Map(), text = (tag, s, cls) => { const e = document.createElement(tag); e.textContent = s; if (cls) e.className = cls; return e; };
  const dlg = document.createElement('dialog'); dlg.id = 'players'; dlg.setAttribute('aria-labelledby', 'players-title'); document.body.appendChild(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  for (const t of ['keydown', 'keyup']) dlg.addEventListener(t, (e) => e.stopPropagation());       // (typed in the list, not on board)
  let drawn = '', all = new Map(), of = '', following = false;
  async function follow(p) {
    if(!p||following)return;
    following=true;
    try {
      const way=await resolveWay(p,know,live);
      if(way && live.on){if(dlg.open)dlg.close();go(way,p);}
      else if(live.on) { if(!dlg.open){fill();dlg.showModal();} const note=dlg.querySelector('p');if(note)note.textContent='That visitor could not be located. Try again.'; }
    } finally { following=false; }
  }
  function fill() {
    const people = [...live.everyone.values()].sort((a, b) => a.name.localeCompare(b.name)), rows = people.map((p) => [p, describe(p, know), wayTo(p, know) ?? (canLocate(p,know) ? { locate:true } : null)]);
    const now = JSON.stringify([live.me?.name, live.on, rows.map(([p, d, w]) => [p.id, d, !!w])]); if (now === drawn && dlg.childNodes.length) return; drawn = now;
    const focus = dlg.contains(document.activeElement) ? document.activeElement.dataset.id : null, head = document.createElement('header'), close = text('button', '×', 'close'); close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.onclick = () => dlg.close();
    const title = text('h2', 'Where everybody is'); title.id = 'players-title'; head.append(title, close);
    const list = document.createElement('ul');
    for (const [p, d, way] of rows) {
      const li = document.createElement('li'), who = document.createElement('div'); who.append(text('b', p.name), text('span', d)); li.append(who);
      if (way) { const b = text('button', way.look ? 'Look' : canPursue(p) ? 'Follow' : 'Go there'); b.type = 'button'; b.dataset.id = p.id; b.setAttribute('aria-label', `${b.textContent}: ${p.name}`); b.onclick = () => { const q = live.everyone.get(p.id); follow(q); };       // (where they are now, not when the list was drawn)
        li.append(b); }
      list.append(li);
    }
    const note = !live.on ? 'Switch on “See other visitors” in the panel first.' : !live.me ? 'No connection to the meeting point. The page keeps trying.' : `You are ${live.me.name}.${people.length ? '' : ' You have the universe to yourself. It is roomy.'}`;
    dlg.replaceChildren(head, text('p', note), list); if (focus) dlg.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
  }
  return {
    open() { live.ask(); fill(); if (!dlg.open) dlg.showModal(); },
    // every picture; show: false where names have no place
    update(show) {
      if (dlg.open) fill();
      const more = show && live.on ? extra() : null, star = show && live.on ? here() : null, now = `${show && live.on}|${live.news}|${star}|${more?.id}`, changed = now !== of;
      if (changed) { of = now; all = show && live.on ? groups([...live.everyone.values()].map((p) => (p.id === more?.id ? more : p)), star) : new Map(); }       // (only on news, not in every picture)
      if (changed) for (const [key, el] of marks) if (!all.has(key)) { el.remove(); marks.delete(key); }
      for (const [key, people] of all) {
        const p = people[0], at = toScreen(p); let el = marks.get(key);
        if (!el) { el = document.createElement('div'); el.className = 'label player'; el.append(document.createElement('i'), text('span', '')); el.onclick = () => { const way = wayTo(el.player, know); if ((way || canLocate(el.player,know)) && !el.many) follow(el.player); else dlg.open || (fill(), dlg.showModal()); }; el.onpointerenter = () => { el.title = el.people.map((q) => `${q.name}, ${describe(q, know)}`).join('\n'); }; marks.set(key, el); root.appendChild(el); }
        el.player = p; el.people = people; el.many = people.length > 1; el.style.display = at ? '' : 'none'; if (!at) continue;
        const s = `${people.length > 1 ? `${people.length} visitors` : p.name}${p.mode === 'ship' ? ` · ${distance(at.au)}` : ''}`; if (el.lastChild.textContent !== s) el.lastChild.textContent = s;
        el.style.transform = `translate(${at.x.toFixed(1)}px,${(at.y - 17).toFixed(1)}px)`;
      }
    },
    fill, get marks() { return marks; },
  };
}
