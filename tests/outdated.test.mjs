import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { entryOf, isOutdated, walkAddress, watchParts, NEW_VERSION, NO_CONNECTION } from '../src/outdated.js';

const page = (id) => `<head><script type="module" crossorigin src="/assets/main-${id}.js"></script></head>`;

test('a page knows whether the server has another version', async () => {
  assert.equal(entryOf(page('Ab_1-x')), '/assets/main-Ab_1-x.js');
  assert.equal(await isOutdated('/assets/main-old.js', async () => page('new')), true);
  assert.equal(await isOutdated('/assets/main-old.js', async () => page('old')), false);
  assert.equal(await isOutdated('/assets/main-old.js', async () => '<h1>Bad gateway</h1>'), false);      // no reason to reload
  assert.equal(await isOutdated('/assets/main-old.js', async () => { throw new Error('offline'); }), false);
  assert.equal(await isOutdated(null, async () => page('new')), false);      // the development server
});

test('the new version starts on foot, wherever the old tab was opened', () => {
  assert.equal(walkAddress('https://x.org/?ship&focus=Vega&quality=high&eclipse=Spain#sun'), 'https://x.org/?quality=high&walk=');
  assert.equal(walkAddress('https://x.org/'), 'https://x.org/?walk=');
});

test('a missing part is explained, once', async () => {
  for (const [old, text] of [[true, NEW_VERSION], [false, NO_CONNECTION]]) {
    const target = new EventTarget(), said = [];
    watchParts({ target, outdated: async () => old, say: (t) => said.push(t) });
    target.dispatchEvent(new Event('vite:preloadError')); target.dispatchEvent(new Event('vite:preloadError'));
    await new Promise((done) => setImmediate(done));
    assert.deepEqual(said, [text]);
  }
});

test('the deployment leaves the parts of earlier versions for the pages still open', () => {
  const yml = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const uploads = yml.split('\n').filter((l) => /^\s+(upload|rsync) .*dist\//.test(l));
  assert.equal(uploads.length, 2);
  assert.match(uploads[0], /dist\/assets\//); assert.doesNotMatch(uploads[0], /--delete/);      // the new parts come before the page that asks for them
  assert.match(uploads[1], /--delete/); assert.match(uploads[1], /--exclude=\/assets\//);
});
