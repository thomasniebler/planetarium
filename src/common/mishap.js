// A browser on a telephone closes the whole page when it takes too much memory, and the page cannot catch that. So while the
// ground is being loaded or stood on, a mark lies in this browser's storage; whoever leaves in an orderly way takes it along.
// If the mark is still there at the next start, the page died: it then starts in the simple version and says so.
const KEY = 'planetarium.crash', DAYS = 7, ALIVE = 10000;

const shop = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const get = (s) => { try { return JSON.parse(s.getItem(KEY)) ?? {}; } catch { return {}; } };
const put = (s, v) => { try { if (v) s.setItem(KEY, JSON.stringify(v)); else s.removeItem(KEY); } catch { /* storage refused: then without */ } };

// What happened last time. fresh: just now, so that it is worth a word; spare: start in the simple version (for a week, then the
// full one gets another chance); note: how far it had come. again: this page was loaded anew, as the browser does by itself after
// it closed one. Otherwise a mark renewed just now belongs to a second window that is still alive (two side by side on a tablet)
const reloaded = () => globalThis.performance?.getEntriesByType?.('navigation')[0]?.type === 'reload';
export function lastTime(storage = shop(), now = Date.now(), again = reloaded()) {
  const m = storage && get(storage), none = { spare: false, fresh: false, note: '' }; if (!m) return none;
  if (m.open && !again && Math.abs(now - m.at) < ALIVE) return { spare: !!m.since, fresh: false, note: String(m.note ?? '') };
  if (m.open) { const v = { since: now, note: String(m.open) }; put(storage, v); return { spare: true, fresh: true, note: v.note }; }
  if (!(now - m.since < DAYS * 864e5)) { if (m.since) put(storage, null); return none; }
  return { spare: true, fresh: false, note: String(m.note ?? '') };
}
let forgiven = false;
export const forgive = (storage = shop()) => { forgiven = true; put(storage, null); };

// step(): says in a few words what the page is doing. The mark is renewed every few seconds, and lifted while the page is hidden
// (a telephone ends hidden pages as it likes, which is no crash)
export function keepWatch(step, { storage = shop(), page = globalThis.document, win = globalThis, every = 3000 } = {}) {
  if (!storage) return () => {};
  const begun = Date.now(), before = get(storage), rest = before.since ? { since: before.since, note: before.note } : null; forgiven = false;
  const mark = () => { if (!page.hidden && !forgiven) put(storage, { ...rest, at: Date.now(), open: `${step()}, after ${Math.round((Date.now() - begun) / 1000)} s` }); };
  const lift = () => put(storage, forgiven ? null : rest), seen = () => (page.hidden ? lift() : mark());
  mark(); const timer = setInterval(mark, every);
  page.addEventListener('visibilitychange', seen); win.addEventListener('pagehide', lift);
  return () => { clearInterval(timer); page.removeEventListener('visibilitychange', seen); win.removeEventListener('pagehide', lift); lift(); };
}

// The word about it, with the way back
export function tellMishap(note, { again, details }) {
  const box = document.createElement('div'), p = document.createElement('p'), row = document.createElement('div'); box.id = 'mishap'; box.setAttribute('role', 'status');
  p.textContent = 'The page closed unexpectedly on the ground last time, probably for lack of memory. It now runs with simple graphics.';
  const button = (text, run) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = () => run(b); row.append(b); };
  button('Keep it simple', () => box.remove()); button('Full graphics again', again);
  button('Copy details', async (b) => { try { await navigator.clipboard.writeText(details(note)); b.textContent = 'Copied'; } catch { p.textContent = details(note); } });
  box.append(p, row); document.body.append(box); return box;
}
