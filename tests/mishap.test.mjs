import test from 'node:test';
import assert from 'node:assert/strict';
import { lastTime, forgive, keepWatch } from '../src/common/mishap.js';

const shelf = (m = new Map()) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), get size() { return m.size; } });
const stage = () => Object.assign(new EventTarget(), { hidden: false });
const DAY = 864e5;

test('a page that died on the ground starts simple for a week, then gets another chance', () => {
  const storage = shelf(), page = stage(), win = new EventTarget();
  assert.equal(lastTime(storage).spare, false);
  const stop = keepWatch(() => 'loading the ground', { storage, page, win });       // ... and never comes back: no orderly end
  const t = Date.now() + 15000, first = lastTime(storage, t);
  assert.deepEqual([first.spare, first.fresh], [true, true]); assert.match(first.note, /^loading the ground, after \d+ s$/);
  assert.deepEqual([lastTime(storage, t + DAY).spare, lastTime(storage, t + DAY).fresh], [true, false]);
  assert.equal(lastTime(storage, t + 8 * DAY).spare, false); assert.equal(storage.size, 0); stop();
});

test('closing the page, hiding it or leaving is no crash', () => {
  const storage = shelf(), page = stage(), win = new EventTarget(), stop = keepWatch(() => 'on the ground', { storage, page, win });
  assert.equal(storage.size, 1); page.hidden = true; page.dispatchEvent(new Event('visibilitychange')); assert.equal(storage.size, 0);
  page.hidden = false; page.dispatchEvent(new Event('visibilitychange')); assert.equal(storage.size, 1);
  win.dispatchEvent(new Event('pagehide')); assert.equal(storage.size, 0); stop(); assert.equal(storage.size, 0);
});

test('an orderly visit in the simple version does not end it, asking for full graphics does', () => {
  const storage = shelf(), page = stage(), win = new EventTarget(); storage.setItem('planetarium.crash', '{"open":"x"}'); lastTime(storage);
  keepWatch(() => 'on the ground', { storage, page, win })(); assert.equal(lastTime(storage).spare, true);
  const stop = keepWatch(() => 'on the ground', { storage, page, win }); forgive(storage); win.dispatchEvent(new Event('pagehide')); stop();   // (the page is being loaded anew)
  assert.equal(lastTime(storage).spare, false);
});

test('storage that is refused or spoiled changes nothing', () => {
  const no = () => { throw new Error('refused'); }, refused = { getItem: no, setItem: no, removeItem: no };
  assert.equal(lastTime(refused).spare, false); keepWatch(() => 'x', { storage: refused, page: stage(), win: new EventTarget() })();
  const spoiled = shelf(); spoiled.setItem('planetarium.crash', '{nonsense'); assert.equal(lastTime(spoiled).spare, false); assert.equal(lastTime(null).spare, false);
});

test('a second window that is alive is no crash, a page the browser loaded anew is', () => {
  const storage = shelf(), stop = keepWatch(() => 'on the ground', { storage, page: stage(), win: new EventTarget() }), t = Date.now();
  assert.equal(lastTime(storage, t + 2000, false).spare, false); assert.equal(storage.size, 1);      // (its mark stays)
  assert.equal(lastTime(storage, t + 2000, true).fresh, true); stop();
});
