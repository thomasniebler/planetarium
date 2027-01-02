// Which cells of beyond.js are there, while the camera flies. Only those round it are kept; a worker works out the missing
// ones, the nearest first. One worker, one job at a time, BATCH cells in each; what comes back too late is thrown away.
// No three.js and no page in here.
import { CLASSES, mayHold } from './beyond.js';

export const BATCH = 48;
const spawnWorker = () => new Worker(new URL('./beyond-worker.js', import.meta.url), { type: 'module' });
// how many cells of space lie between the camera's cell and another one, squared
const gap = (o) => o.reduce((s, x) => s + Math.max(0, Math.abs(x) - 1) ** 2, 0);

// reach: how far one sees, in cells of each class. Everything nearer than that is there, whichever corner of its cell the camera is in
export function createStream({ reach, spawn = spawnWorker }) {
  const R = Math.ceil(reach), ring = [];
  for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) if (gap([x, y, z]) < reach * reach) ring.push([x, y, z, Math.hypot(x, y, z)]);
  ring.sort((a, b) => a[3] - b[3]);
  const sets = CLASSES.map(() => ({ centre: null, want: new Map(), cells: new Map(), changed: false }));
  let worker = null, job = 0, busy = false, queue = [], failed = false;

  function fail(e) { console.error('the galaxies beyond the surveys cannot be worked out', e); stop(); failed = true; }
  function stop() {
    if (worker) { worker.onmessage = worker.onerror = worker.onmessageerror = null; worker.terminate(); worker = null; }
    job++; busy = false; queue = []; failed = false;
    for (const s of sets) { s.centre = null; s.want = new Map(); s.cells = new Map(); s.changed = true; }
  }
  function take({ data }) {
    if (data.job !== job) return;
    busy = false;
    for (const g of data.cells) { const s = sets[g.level], key = g.c.join(); if (s.want.has(key)) { s.cells.set(key, g); s.changed = true; } }
    next();
  }
  function next() {
    if (busy || !queue.length || failed) return;
    try {
      if (!worker) { worker = spawn(); worker.onmessage = take; worker.onerror = worker.onmessageerror = fail; }
      busy = true; worker.postMessage({ job: ++job, cells: queue.splice(0, BATCH) });
    } catch (e) { fail(e); }
  }
  return {
    sets, most: ring.length * CLASSES.length, stop,
    get state() { return { cells: sets.reduce((n, s) => n + s.cells.size, 0), galaxies: sets.reduce((n, s) => { for (const g of s.cells.values()) n += g.n; return n; }, 0), waiting: sets.reduce((n, s) => n + s.want.size - s.cells.size, 0), failed }; },
    // at: the camera, Mpc from the Sun
    update(at) {
      let moved = false;
      sets.forEach((s, level) => {
        const c = at.map((x) => Math.floor(x / CLASSES[level].cell)); if (s.centre && c.every((x, k) => x === s.centre[k])) return;
        const want = new Map(), cells = new Map(); moved = true;
        for (const o of ring) { const p = [c[0] + o[0], c[1] + o[1], c[2] + o[2]], key = p.join(); if (!mayHold(level, p)) continue; want.set(key, [level, p, o[3]]); if (s.cells.has(key)) cells.set(key, s.cells.get(key)); }
        Object.assign(s, { centre: c, want, cells, changed: true });
      });
      if (moved) queue = sets.flatMap((s) => [...s.want].filter(([key]) => !s.cells.has(key)).map(([, w]) => w)).sort((a, b) => a[2] - b[2]);
      next();
    },
    // the nearest one within a cell or so: { level, c, k, d: Mpc }, or null
    nearest(at) {
      let best = null;
      sets.forEach((s, level) => {
        if (!s.centre) return; const { cell } = CLASSES[level];
        for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
          const g = s.cells.get(`${s.centre[0] + x},${s.centre[1] + y},${s.centre[2] + z}`); if (!g?.n) continue;
          const p = g.c.map((i, k) => i * cell - at[k]);
          for (let i = 0; i < g.n; i++) { const d = Math.hypot(p[0] + g.at[3 * i], p[1] + g.at[3 * i + 1], p[2] + g.at[3 * i + 2]); if (!best || d < best.d) best = { level, c: g.c, k: g.id[i], d }; }
        }
      });
      return best;
    },
  };
}
