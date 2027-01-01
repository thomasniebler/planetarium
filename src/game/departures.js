// The departures of a spaceport on a city world (src/surface/port.js): which stars are on the board, and the sheet to pick
// one. The stars, their distances and most of their planets are real; that a flight leaves for them is not.
import { lightYears, delay } from '../surface/port-words.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LY = 3.26156;
// hosts: stars with planets (local: parsecs from the Sun), here: the one whose world one stands on → [{ name, ly }], nearest first
export function listOf(hosts, here, most = 24) {
  const o = here?.isSun || !here?.local ? [0, 0, 0] : here.local, out = [];
  for (const h of hosts) { if (h === here || !h.system || !(h.local || h.isSun)) continue; const p = h.isSun ? [0, 0, 0] : h.local, ly = LY * Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]); if (Number.isFinite(ly)) out.push({ name: h.name, ly }); }
  return out.sort((a, b) => a.ly - b.ly).slice(0, most);
}

// host: { flights(): as listOf gives them, name(): of the port, go(star) }
export function createDepartures({ sheet, host }) {
  function draw() {
    const f = host.flights(), port = host.name();
    sheet.innerHTML = `<header><div><h2 id="departures-title">Departures</h2><p>${esc(port)} · light-years from here</p></div><button type="button" class="xp-close" aria-label="Close">×</button></header><div class="xp-body">
      <ul>${f.map((q) => `<li><span><b>${esc(q.name === 'Sun' ? 'Sun (home)' : q.name)}</b> <small>${lightYears(q.ly)} ly · ${esc(delay(q.ly).toLowerCase())}</small></span><button type="button" data-star="${esc(q.name)}">Board</button></li>`).join('') || '<li><span>Nothing leaves today.</span></li>'}</ul>
      <p class="xp-foot">The stars and their distances are measured. The port, its flights and its excuses are invented. Your own ship takes you: it waits for nobody else.</p></div>`;
  }
  sheet.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const { star } = b.dataset; api.hide(); if (star) host.go(star); });
  for (const t of ['keydown', 'keyup']) sheet.addEventListener(t, (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  addEventListener('keydown', (e) => { if (sheet.hidden || e.key !== 'Escape' || document.querySelector('dialog[open]')) return; e.preventDefault(); e.stopImmediatePropagation(); api.hide(); }, true);
  const api = {
    get on() { return !sheet.hidden; },
    show() { if (document.pointerLockElement) document.exitPointerLock(); draw(); sheet.hidden = false; sheet.scrollTop = 0; document.body.classList.add('office'); return true; },
    hide() { if (sheet.hidden) return; if (sheet.contains(document.activeElement)) document.activeElement.blur(); sheet.hidden = true; document.body.classList.remove('office'); },
  };
  return api;
}
