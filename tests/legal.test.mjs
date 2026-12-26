// Impressum and privacy notice (src/legal.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { legalHtml, readImprint, STORED, wipe } from '../src/legal.js';

test('name, address and e-mail come from the build and are escaped', () => {
  const who = readImprint('Erika Mustermann\nHeidestraße 17\r\n51147 Köln\n\nerika@example.org\n');
  assert.deepEqual(who, { address: ['Erika Mustermann', 'Heidestraße 17', '51147 Köln'], email: 'erika@example.org' });
  for (const half of [undefined, '', 'Erika Mustermann\nerika@example.org', 'Erika Mustermann\nHeidestraße 17\n51147 Köln']) assert.equal(readImprint(half), null);
  assert.match(legalHtml(null), /fehlen noch/); assert.doesNotMatch(legalHtml(who), /fehlen noch/);
  assert.match(legalHtml({ address: ['<b>'], email: 'a@b.c' }), /&lt;b&gt;/);
});

test('the notice names everything the page keeps in the browser, and nothing else', async () => {
  const src = new URL('../src/', import.meta.url), used = new Set();
  for (const f of await readdir(src, { recursive: true })) {
    if (!f.endsWith('.js') || f === 'legal.js') continue;
    const text = await readFile(new URL(f, src), 'utf8');
    if (/localStorage|storage\b/i.test(text)) for (const [, key] of text.matchAll(/KEY = '([^']+)'/g)) used.add(key);
    for (const [, key] of text.matchAll(/(?:set|get|remove)Item\(['"`]([^'"`]+)/g)) used.add(key);
    assert.doesNotMatch(text, /document\.cookie|sessionStorage|indexedDB/, `${f}: a kind of storage the notice does not know`);
  }
  assert.deepEqual([...used].sort(), STORED.map((s) => s[0]).sort());
});

test('deleting takes only what is ours', () => {
  const store = { 'planetarium.pets': '1', 'planetarium-seen': '2', other: '3' };
  Object.defineProperty(store, 'removeItem', { value(k) { delete this[k]; } });
  assert.equal(wipe(store), 2); assert.deepEqual(store, { other: '3' });
});

test('the page has the button, and the deployment refuses to go live without the details', async () => {
  const root = new URL('../', import.meta.url);
  assert.match(await readFile(new URL('index.html', root), 'utf8'), /id="legal-btn"[^>]*>Impressum/);
  assert.match(await readFile(new URL('.github/workflows/deploy.yml', root), 'utf8'), /VITE_IMPRINT: \$\{\{ secrets\.IMPRINT \}\}/);
});
