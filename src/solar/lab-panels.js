import { runEnsemble } from './ensemble-pool.js';
import { civilizations, observe } from '../galaxy/civilizations.js';
import { localSites, relayDemo } from '../galaxy/local-signals.js';

function table(container, headings, rows) {
  const grid = document.createElement('table');
  const header = grid.createTHead().insertRow();
  for (const label of headings) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = label;
    header.append(th);
  }
  const body = grid.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const cell of row) tr.insertCell().textContent = cell;
  }
  container.replaceChildren(grid);
}

export function setupFlybys(panel) {
  const form = panel.querySelector('form'), out = panel.querySelector('output');
  const results = panel.querySelector('.lab-results');
  const stop = panel.querySelector('#stop-flybys'), save = panel.querySelector('#save-flybys');
  let active, batch;
  function cancel() {
    active?.abort();
    active = null;
    stop.disabled = true;
  }
  function clear() {
    cancel();
    out.textContent = '';
    results.replaceChildren();
    save.disabled = true;
    batch = null;
  }
  form.addEventListener('input', clear);
  stop.onclick = () => { cancel(); out.textContent = 'Cancelled'; };
  form.onsubmit = async event => {
    event.preventDefault();
    clear();
    const options = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, Number(v)]));
    const job = active = new AbortController();
    stop.disabled = false;
    out.textContent = 'Starting…';
    try {
      const trials = await runEnsemble(options, { signal: job.signal,
        workers: navigator.hardwareConcurrency <= 2 ? 1 : 2,
        onProgress: (done, count) => { out.textContent = done + ' / ' + count; },
      });
      if (job !== active) return;
      batch = trials;
      save.disabled = false;
      const escapes = trials.filter(t => t.outcome === 'escape').length;
      out.textContent = escapes + ' escape candidates in ' + trials.length + ' trials';
      table(results, ['Trial', 'km/s', 'Offset AU', 'M☉', 'Outcome'], trials.map(({ input: x, outcome }) =>
        [x.index + 1, x.speedKmS.toFixed(1), x.offsetAU.toFixed(2), x.solarMass.toFixed(2), outcome]));
    } catch (e) {
      if (job === active) out.textContent = e.message;
    } finally { if (job === active) cancel(); }
  };
  save.onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(batch)], { type: 'application/json' }));
    a.download = 'flybys-' + batch[0].input.seed + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return () => { if (active) clear(); };
}

export function setupSignals(panel) {
  const seed = panel.querySelector('#signal-seed'), year = panel.querySelector('#signal-year');
  const all = panel.querySelector('#all-signals'), out = panel.querySelector('output');
  const results = panel.querySelector('.lab-results');
  let sites, history, active;
  function render() {
    const t = year.valueAsNumber;
    panel.querySelector('#current-year').textContent = year.value;
    if (!history) return;
    const rows = all.checked
      ? history.flatMap(s => [
          { at: s.born, id: s.id, event: s.from ? 'probe from ' + s.from : 'starts transmitting' },
          { at: s.died, id: s.id, event: 'stops transmitting' },
        ]).filter(e => e.at <= t).sort((a,b) => a.at - b.at)
      : observe(history, t);
    out.textContent = (all.checked ? 'At the source' : 'Received on Earth') + ' · ' + rows.length + ' events';
    table(results, ['Year', 'Star', 'Event'], rows.map(e => [e.at.toFixed(2), e.id, e.event]));
  }
  function invalidate() {
    active?.abort();
    active = null;
    history = null;
    results.replaceChildren();
    out.textContent = '';
  }
  async function generate() {
    invalidate();
    if (!seed.reportValidity()) return;
    const job = active = new AbortController();
    try {
      if (!sites) {
        out.textContent = 'Loading nearby stars…';
        const read = async (file, type) => {
          const r = await fetch('./sky/' + file, { signal: job.signal });
          if (!r.ok) throw new Error('Could not load ' + file);
          return r[type]();
        };
        const [meta, bytes] = await Promise.all([read('sky.json', 'json'), read('stars.bin', 'arrayBuffer')]);
        if (job !== active) return;
        sites = localSites(meta, new Float32Array(bytes, 0, 3 * meta.stars.n));
      }
      history = civilizations(sites, { seed: seed.valueAsNumber });
      render();
      const { direct, relayed } = relayDemo(sites);
      table(panel.querySelector('#relay-result'), ['Route', 'Age on arrival', 'Peak queue', 'Drops'],
        [direct, relayed].map((r, i) => [i ? 'Relay' : 'Direct', r.deliveries[0].age.toFixed(2) + ' yr', r.peakBuffer, r.dropped]));
    } catch (e) { if (job === active) out.textContent = e.message; }
    finally { if (job === active) active = null; }
  }
  seed.oninput = invalidate;
  year.oninput = all.onchange = render;
  panel.querySelector('#generate-signals').onclick = generate;
  return { enter() { if (!history && !active) generate(); }, leave() { if (active) invalidate(); } };
}
