// Two things on the screen: the gauge while one is out (air, bag, fuel and what the way home takes), and the sheet of the
// expedition office: assignments, equipment, setting out, and what the last trip brought in.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mins = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// exp: expedition.js. host: launch(), giveUp(), changed()
export function createExpeditionPanel({ gauge, sheet, exp, host }) {
  gauge.innerHTML = `<div class="xp-air"><span>Air</span><u><s></s></u><b></b></div><div class="xp-fuel"><span>Fuel</span><u><s></s><i></i></u><b></b></div><p class="xp-bag"></p><p class="xp-aim"></p>`;
  gauge.tabIndex = -1; const $ = (q) => gauge.querySelector(q), airRow = $('.xp-air'), air = $('.xp-air s'), airT = $('.xp-air b'), fuel = $('.xp-fuel s'), mark = $('.xp-fuel i'), fuelT = $('.xp-fuel b'), bag = $('.xp-bag'), aim = $('.xp-aim');
  const dark = document.createElement('div'); dark.id = 'xp-dark'; dark.setAttribute('aria-hidden', 'true'); document.body.append(dark);
  let shown = null, last = null, sure = 0, wait = 0; const put = (e, t) => { if (e.textContent !== t) e.textContent = t; }, tone = (e, v) => { if (e.dataset.is !== v) e.dataset.is = v; };
  gauge.addEventListener('mousedown', (e) => e.preventDefault()); gauge.addEventListener('click', () => api.show());

  function draw() {
    const s = exp.state, out = exp.open;
    const result = last && !out ? `<div class="xp-result"><b>${last.points + last.pay} points</b> ${last.finds.length ? `for ${last.finds.length} ${last.finds.length === 1 ? 'find' : 'finds'}${last.pay ? ` and ${last.tasks.length === 1 ? 'an assignment' : `${last.tasks.length} assignments`}` : ''}.` : 'and an empty hold. The office calls that “a walk”.'}${last.broken ? ` ${last.broken} broke in the landing.` : ''}${last.finds.length ? ' They are on show above Würzburg, next to the landing spot.' : ''}${last.grade === 'feather' ? ' Ten per cent extra for the soft landing.' : ''}${last.promoted ? ` You are now: <b>${esc(last.rank)}</b>.` : ''}
      <ul>${last.finds.toSorted((a, b) => b.points - a.points).slice(0, 8).map((f) => `<li><span>${esc(f.name)}, ${esc(f.place)}</span><b>${f.points}</b></li>`).join('')}</ul></div>` : '';
    sheet.innerHTML = `<header><div><h2 id="expedition-title">Expedition into the unknown</h2><p>${esc(s.rank)} · <b>${s.points}</b> points to spend · ${s.trips} ${s.trips === 1 ? 'trip' : 'trips'}</p></div><button type="button" class="xp-close" aria-label="Close">×</button></header><div class="xp-body">${result}
      <p>${out ? `You are out: ${s.fuel} of ${s.fuelMax} fuel left, ${s.homeCost} of it for the way home, ${s.aboard.n} ${s.aboard.n === 1 ? 'find' : 'finds'} on board (${s.aboard.points} points).${s.paused ? ' The ship waits at home; the way back was on you.' : ' Land on the Earth to cash in.'}`
        : 'Fly to any world, get out, scan, collect, and be back at the ship before your air runs out. Only what you bring home to the Earth counts. Go one world further, or turn back?'}</p>
      <div class="xp-go">${!out ? '<button type="button" data-go="launch">Set out</button>' : s.paused ? '<button type="button" data-go="launch">Go on</button>' : '<button type="button" data-go="close">Back to work</button>'}${out ? `<button type="button" class="quiet" data-go="over">${sure ? 'Really? All finds are lost' : 'Give up'}</button>` : ''}</div>
      <h3>Assignments</h3><ul class="xp-tasks">${s.tasks.map((t) => `<li><span>${esc(t.text)}</span><b>+${t.pay}</b></li>`).join('') || '<li><span>None left. The office is speechless.</span></li>'}</ul>
      <h3>Equipment</h3><div class="xp-gear">${s.gear.map((g) => { const m = exp.gearList.find((x) => x.id === g.id); return `<div><b>${g.name}</b><span>${m.tell(g.now)}</span>${g.cost === null ? '<small>The best there is</small>' : `<button type="button" data-buy="${g.id}" ${out || s.points < g.cost ? 'disabled' : ''}>${m.tell(m.levels[g.level + 1])} · ${g.cost}</button>`}</div>`; }).join('')}</div>
      <p class="xp-foot">The worlds are as we know them: heat, cold, pressure and weight cost air, distance costs fuel. The finds, ruins and points are invented. Your progress stays in this browser. Exploring without an expedition costs nothing, as ever.</p></div>`;
  }
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const { go, buy } = b.dataset;
    if (buy) { if (exp.buy(buy)) { host.changed(); draw(); sheet.querySelector(`[data-buy="${buy}"]`)?.focus({ preventScroll: true }); } return; }
    if (go === 'over') { if (!sure) { sure = 1; draw(); return; } host.giveUp(); last = null; sure = 0; draw(); return; }
    api.hide(); if (go === 'launch') { last = null; host.launch(); }
  });
  for (const t of ['keydown', 'keyup']) sheet.addEventListener(t, (e) => { if (e.key !== 'Escape') e.stopPropagation(); });       // no flying from in here
  addEventListener('keydown', (e) => { if (sheet.hidden || e.key !== 'Escape' || document.querySelector('dialog[open]')) return; e.preventDefault(); e.stopImmediatePropagation(); api.hide(); }, true);
  const api = {
    get on() { return !sheet.hidden; },
    show(result = null) { if (result) last = result; sure = 0; if (document.pointerLockElement) document.exitPointerLock(); draw(); sheet.hidden = false; sheet.scrollTop = 0; document.body.classList.add('office'); },
    hide() { if (sheet.hidden) return; if (sheet.contains(document.activeElement)) document.activeElement.blur(); sheet.hidden = true; document.body.classList.remove('office'); },
    // where: 'foot', 'ship' or null (nothing to see); to: { name, there, back } what one is heading for would cost, or null
    update(dt, where, to = null) {
      const on = exp.on && where; if (on !== shown) { shown = on; gauge.hidden = !on; document.body.classList.toggle('expedition', !!on); wait = 0; if (!on) dark.style.opacity = 0; } if (!on || (wait -= dt) > 0) return; wait = 0.15;
      const s = exp.state, foot = where === 'foot' && s.oxygenS !== undefined, k = foot ? s.oxygen : 1; if (airRow.hidden === foot) airRow.hidden = !foot;
      if (foot) { air.style.width = `${100 * k}%`; tone(air, s.oxygenS < 30 ? 'bad' : s.oxygenS < 75 ? 'mind' : 'good'); put(airT, mins(s.oxygenS)); } dark.style.opacity = foot ? Math.max(0, 1 - s.oxygenS / 25) * 0.9 : 0;
      const need = s.homeCost, bad = need > s.fuel; fuel.style.width = `${100 * s.fuel / s.fuelMax}%`; mark.style.left = `${Math.min(100, 100 * need / s.fuelMax)}%`; tone(fuel, bad ? 'bad' : s.fuel < need + 15 ? 'mind' : 'good'); put(fuelT, `${s.fuel}`);
      put(bag, foot ? `Bag ${s.bag.n} (${s.bag.room > 0 ? `room for ${s.bag.room}` : 'full'}) · on board ${s.aboard.points} pts` : `Aboard: ${s.aboard.n} ${s.aboard.n === 1 ? 'find' : 'finds'}, ${s.aboard.points} pts · home: ${need}`);
      const text = to ? `${to.name}: ${to.there} there${to.back ? `, ${to.back} from there home` : ''}` : bad ? 'Not enough fuel for the way home. The tow takes your finds.' : ''; put(aim, text); tone(aim, bad || (to && to.there + (to.back ?? 0) > s.fuel) ? 'bad' : ''); aim.hidden = !text;
    },
  };
  return api;
}
