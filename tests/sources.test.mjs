// Every file that the page delivers and every package in it has a line under Sources (src/sources.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LICENCES, SOURCES, licenceLink, sourcesHtml } from '../src/sources.js';

const root = new URL('../', import.meta.url), items = SOURCES.flatMap((s) => s.items);
const pattern = (p) => new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*')}$`);
const files = readdirSync(new URL('public/', root), { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name !== 'LICENSE.txt' && !e.name.startsWith('.'))
  .map((e) => `${e.parentPath}/${e.name}`.replaceAll('\\', '/').split('/public/').at(-1).replace(/^\//, ''));

test('every file in public/ has a source, and every source has a file', () => {
  const all = items.flatMap((i) => i.files ?? []).map((p) => [p, pattern(p)]);
  assert.deepEqual(files.filter((f) => !all.some(([, r]) => r.test(f))), [], 'add these to src/sources.js');
  assert.deepEqual(all.filter(([, r]) => !files.some((f) => r.test(f))).map(([p]) => p), [], 'no such files');
});

test('every package that goes into the page is named', () => {
  const named = new Set(items.flatMap((i) => i.packages ?? []));
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).dependencies).filter((d) => !named.has(d)), []);
});

test('files and packages say who has to be named and under which licence', () => {
  for (const i of items) {
    assert.ok(i.name && i.by, i.name); if (!i.files && !i.packages) continue;
    assert.ok(i.licence?.length, `${i.name}: licence`);
    for (const l of i.licence) assert.ok(l in LICENCES || /^CC BY(-SA)? \d\.\d/.test(l) && licenceLink(l).includes('creativecommons.org'), `${i.name}: ${l}`);
  }
  const html = sourcesHtml(); for (const [, id] of html.matchAll(/href="#(l-\w+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('photographs and pictures of galaxies are credited as in the catalogues', () => {
  const sky = JSON.parse(readFileSync(new URL('public/sky/sky.json', root), 'utf8')), galaxies = JSON.parse(readFileSync(new URL('public/sky/galaxies.json', root), 'utf8'));
  for (const p of sky.photos) { const i = items.find((s) => s.files?.includes(`sky/photos/${p.key}.jpg`)); assert.deepEqual([i?.by, i?.url], [p.credit, p.page], p.key); }
  const surveys = items.filter((i) => i.credit); assert.deepEqual([...new Set(galaxies.map((g) => g.credit))].sort(), surveys.map((i) => i.credit).sort());
  for (const i of surveys) { const n = galaxies.filter((g) => g.credit === i.credit).length; assert.match(i.name, n === 1 ? /one galaxy/ : new RegExp(`\\b${n} galaxies`)); }
});
