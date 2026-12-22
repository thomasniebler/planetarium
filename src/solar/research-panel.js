import { research } from './research-client.js';
import { scenarioLink } from './scenario.js';

export function setupResearch(panel) {
  const form = panel.querySelector('form'), out = panel.querySelector('output'), results = panel.querySelector('.lab-results');
  const stop = panel.querySelector('#stop-research'), save = panel.querySelector('#save-research'), link = panel.querySelector('#best-recipe');
  const run = form.querySelector('button[type=submit]');
  let active, report;
  function cancel() {
    active?.abort();
    active = null;
    stop.disabled = true; run.disabled = false;
  }
  function clear() {
    cancel(); report = null; save.disabled = true; link.hidden = true;
    results.replaceChildren(); out.textContent = '';
  }
  form.oninput = clear;
  stop.onclick = () => { clear(); out.textContent = 'Cancelled'; };
  const km = x => x == null ? 'unavailable' : x.toPrecision(5);
  form.onsubmit = async ev => {
    ev.preventDefault(); clear();
    const options = Object.fromEntries([...new FormData(form)].map(([k,v]) => [k, Number(v)]));
    const runner = active = new AbortController();
    stop.disabled = false; run.disabled = true;
    out.textContent = 'Running bounded sweep…';
    try {
      const r = await research.sweep(options, { signal: runner.signal, onProgress: (done,total) => {
        if (active === runner) out.textContent = 'Completed checks: ' + done + ' / ' + total;
      } });
      if (runner !== active) return;
      report = r; save.disabled = false;
      const best = r.best;
      out.textContent = (r.verdict === 'resolved-candidate' ? 'Resolved candidate' : 'Hypothesis not supported') +
        '\nNull control ×1: ' + (r.nullPass ? 'passed (0 km)' : 'failed') +
        (best ? '\nBest multiplier: ' + best.input.commands[0].factor + '\nRefined separation: ' + km(best.fine.separationKm) +
          ' km · step sensitivity ' + km(best.sensitivityKm) + ' km' : '');
      const table = document.createElement('table');
      const header = table.createTHead().insertRow();
      for (const name of ['Mass factor', 'Separation (km)', 'Collisions']) {
        const cell = document.createElement('th');cell.scope='col';cell.textContent=name;header.append(cell);
      }
      const body = table.createTBody();
      for (const row of r.recipes) {
        const tr = body.insertRow();
        for (const value of [row.recipe.commands[0].factor, km(row.separationKm), row.collisions]) tr.insertCell().textContent = value;
      }
      results.replaceChildren(table);
      if (best) { link.href = scenarioLink(best.input, location.href); link.hidden = false; }
    } catch (e) { if (runner === active) out.textContent = e.message; }
    finally { if (runner === active) cancel(); }
  };
  save.onclick = () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)], {type:'application/json'}));
    const a = document.createElement('a');a.href=url;a.download='planetarium-research.json';a.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  return () => { if (active) clear(); };
}
