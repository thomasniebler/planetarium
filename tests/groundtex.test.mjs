import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { sharpList } from '../src/surface/groundtex.js';
import { DETAIL } from '../src/surface/terrain.js';

test('the scans asked for last stay sharp, the oldest go', () => {
  const l = sharpList(2);
  assert.deepEqual(l.want('a'), { now: true, drop: [] });
  assert.deepEqual(l.want('b'), { now: true, drop: [] });
  assert.deepEqual(l.want('a'), { now: false, drop: [] });       // used again: now b is the oldest
  assert.deepEqual(l.want('c'), { now: true, drop: ['b'] });
  assert.ok(l.has('a') && !l.has('b'));
  assert.equal(l.want('b').now, true);                           // and is loaded anew when it is needed again
  l.lost('b'); assert.ok(!l.has('b'));                           // did not arrive: may be asked for again
});

test('every ground has its scans in both sizes', () => {
  for (const d of Object.values(DETAIL)) for (const n of [d.a, d.b, d.r ?? 'rock']) for (const f of [n, `${n}-c`, `${n}-2k`, `${n}-c-2k`]) assert.ok(existsSync(new URL(`../public/surface/${f}.avif`, import.meta.url)), f);
});
