// How smoothly the page runs: a small display with a report one can copy and send, and a guard that lowers the resolution
// of the space view when a device cannot keep up. Nothing of it leaves the page by itself.
import * as THREE from 'three';

const KEEP = 600;       // pictures the figures are taken from: about ten seconds
export const STEPS = [1, 0.85, 0.7, 0.55];        // share of the full resolution

// ms: how long each of the last pictures took. The slow ones matter more than the mean: they are what one feels
export function figures(ms) {
  if (!ms.length) return null;
  const s = [...ms].sort((a, b) => a - b), at = (q) => s[Math.min(s.length - 1, Math.floor(q * s.length))];
  return { n: s.length, fps: 1000 / (s.reduce((a, b) => a + b, 0) / s.length), medianMs: at(0.5), p95Ms: at(0.95), p99Ms: at(0.99), worstMs: s[s.length - 1] };
}

// Says when to go one step down: three windows of two seconds in a row below about 26 pictures a second. A telephone that
// saves its battery is held at 30 by the system, whatever one draws, so 30 must not count as too slow.
export function createGuard({ limitMs = 38, windowS = 2, rows = 3 } = {}) {
  let t = 0, n = 0, bad = 0;
  return {
    rest() { t = n = bad = 0; },
    tick(ms) {
      if (!(ms > 0) || ms > 500) return false;            // a tab that was asleep, or a part that was being loaded
      t += ms; n++;
      if (t < windowS * 1000) return false;
      bad = t / n > limitMs ? bad + 1 : 0; t = n = 0;
      if (bad < rows) return false;
      bad = 0; return true;
    },
  };
}

// Which step of detail a world is drawn with (0: everything). A step down needs two windows of two seconds in a row that are too
// slow, one alone is mostly the town still being built. limits[k]: ms per picture that are too slow for step k. Eight seconds
// close to 60 pictures a second lead one step up again; a step that turned out too slow twice is not tried a third time
export function createPace({ limits, quickMs = 18.5, windowS = 2 }) {
  let t = 0, n = 0, bad = 0, good = 0; const failed = limits.map(() => 0);
  return {
    // → -1: one step less detail, 1: one step more, 0: stay
    tick(ms, step) {
      if (!(ms > 0) || ms > 250) return 0;             // something was being made, or the tab was asleep
      t += ms; n++; if (t < windowS * 1000) return 0;
      const mean = t / n; t = n = 0; bad = mean > (limits[step] ?? Infinity) ? bad + 1 : 0; good = mean < quickMs ? good + 1 : 0;
      if (bad > 1) { bad = good = 0; failed[step]++; return -1; }
      if (good > 3 && step > 0 && failed[step - 1] < 2) { bad = good = 0; return 1; }
      return 0;
    },
  };
}

// renderer; name: of the graphics card; level: of graphics (gfx.js); place(): where one is, in words; more(): further lines for the report
export function createPerformance({ renderer, name, level, place, more = () => ({}), resized = () => {} }) {
  const ms = new Float32Array(KEEP), guard = createGuard(), full = renderer.getPixelRatio(), size = new THREE.Vector2();
  let head = 0, n = 0, step = 0, el = null, shown = 0;
  const list = () => Array.from(ms.subarray(0, n));
  const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v]));
  function report() {
    renderer.getDrawingBufferSize(size);
    return { ...round(figures(list()) ?? {}), place: place(), pixels: `${size.x} × ${size.y}`, resolution: `${Math.round(STEPS[step] * 100)} %`, quality: level, graphics: name, ...more() };
  }
  const LABEL = { fps: 'Pictures per second', medianMs: 'Typical picture', p95Ms: '95 % faster than', worstMs: 'Slowest', place: 'Place', pixels: 'Pixels', resolution: 'Resolution', quality: 'Graphics level', detail: 'Detail on the ground', graphics: 'Graphics chip' };
  const text = () => { const r = report(); return Object.keys(LABEL).filter((k) => r[k] !== undefined).map((k) => `${LABEL[k]}: ${r[k]}${/Ms$/.test(k) ? ' ms' : ''}`).join('\n'); };
  function draw() {
    const host = document.querySelector('#frontier[open]') ?? document.body;      // (an open dialog lies above everything outside it)
    if (el.parentNode !== host) host.append(el);
    const g = el.querySelector('canvas'), x = g.getContext('2d'), w = g.width, h = g.height;
    el.querySelector('pre').textContent = text();
    x.clearRect(0, 0, w, h);
    for (const [v, c] of [[1000 / 60, 'rgba(120,220,150,.5)'], [1000 / 30, 'rgba(240,190,90,.5)']]) { x.fillStyle = c; x.fillRect(0, h - v, w, 1); }       // one pixel is one millisecond
    for (let k = 0; k < Math.min(n, w); k++) { const v = ms[(head - 1 - k + KEEP) % KEEP]; x.fillStyle = v < 20 ? '#7fdc9a' : v < 36 ? '#f0be5a' : '#ff7a66'; x.fillRect(w - 1 - k, h - Math.min(h, v), 1, Math.min(h, v)); }
  }
  function open(on = !el) {
    if (!on) { el?.remove(); el = null; return false; }
    if (el) return true;
    el = document.createElement('section'); el.id = 'performance'; el.className = 'card'; el.setAttribute('aria-label', 'Frame rate');
    el.innerHTML = '<canvas width="240" height="60" role="img" aria-label="Time taken by the last pictures; the lines are 60 and 30 pictures a second"></canvas><pre></pre><div><button type="button" data-do="copy">Copy</button><button type="button" data-do="new">Measure anew</button><button type="button" data-do="close">Close</button></div>';
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.do === 'close') open(false);
      else if (b.dataset.do === 'new') { n = head = 0; }
      else try { await navigator.clipboard.writeText(text()); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); }
      catch { const r = document.createRange(); r.selectNodeContents(el.querySelector('pre')); getSelection().removeAllRanges(); getSelection().addRange(r); }      // then it can be copied by hand
    });
    draw(); return true;
  }
  return {
    open, report, text,
    get step() { return step; },
    // raw: ms since the last picture; watch: whether this is a view the guard looks after, with nothing being made in the background
    tick(raw, watch) {
      if (raw > 0 && raw < 2000) { ms[head] = raw; head = (head + 1) % KEEP; n = Math.min(KEEP, n + 1); }
      if (!watch) guard.rest(); else if (step < STEPS.length - 1 && guard.tick(raw)) { step++; renderer.setPixelRatio(full * STEPS[step]); resized(); }
      if (el && (shown += raw) > 400) { shown = 0; draw(); }
    },
  };
}
