// "What can I do here?" (src/ideas.js): when it opens by itself, and that there is something behind every picture
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { IDEAS, firstVisit } from '../src/ideas.js';

const empty = () => ({ getItem: () => null }), seen = () => ({ getItem: () => '1' });

test('it opens for somebody new who follows the plain link, and only once', () => {
  assert.equal(firstVisit({ storage: empty }), true);
  assert.equal(firstVisit({ storage: seen }), false);
  assert.equal(firstVisit({ search: '?ideas', storage: seen }), true);
});

test('what messengers hang on to a link does not count, a link to somewhere does', () => {
  for (const search of ['?fbclid=abc', '?utm_source=x&utm_medium=y', '?quality=low', '?live=']) assert.equal(firstVisit({ search, storage: empty }), true, search);
  for (const search of ['?walk', '?focus=Saturn', '?live=&meet=3', '?pizza&utm_source=x', '?manual']) assert.equal(firstVisit({ search, storage: empty }), false, search);
  assert.equal(firstVisit({ hash: '#sun', storage: empty }), false);
});

test('a browser that keeps nothing shows it, instead of failing', () => {
  assert.equal(firstVisit({ storage: () => { throw new Error('denied'); } }), true);
});

test('every idea has a picture and something that starts it', async () => {
  const page = await readFile(new URL('../src/galaxy/universe.js', import.meta.url), 'utf8');
  const starts = [...page.match(/const IDEA = \{([\s\S]*?)\n\};/)[1].matchAll(/^  (\w+):/gm)].map((m) => m[1]);
  assert.deepEqual(starts.sort(), IDEAS.map((i) => i.id).sort());
  for (const { id, title, text, kind } of IDEAS) { assert.ok(title && text && kind, id); await access(new URL(`../public/ideas/${id}.webp`, import.meta.url)); }
});
