import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import test from 'node:test';

const moduleUrl = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
const gfxUrl = new URL('../src/common/gfx.js', import.meta.url).href;
const startupUrl = new URL('../src/galaxy/startup.js', import.meta.url).href;
const three = moduleUrl(`
  export class WebGLRenderer {
    constructor() {
      this.domElement = document.createElement('canvas');
      if (!this.domElement.getContext('webgl2')) throw new Error('No WebGL 2 context');
      if (startupTest.failRenderer) throw new Error('Renderer rejected the context');
    }
    setPixelRatio() {}
    setSize() {}
  }
`);
const universe = moduleUrl(`
  import { createRenderer } from ${JSON.stringify(gfxUrl)};
  createRenderer();
  if (startupTest.failScene) throw new Error('Scene initialization failed');
  startupTest.finish();
`);
register(moduleUrl(`
  export function resolve(specifier, context, nextResolve) {
    if (specifier === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true };
    if (specifier === './universe.js') {
      const scenario = new URL(context.parentURL).search.slice(1);
      return { url: ${JSON.stringify(universe)} + '#' + scenario, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  }
`));

test('the page routes startup failures to an alert', async () => {
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /id="startup-error" role="alert"/);
  assert.match(index, /src="\/src\/galaxy\/startup\.js"/);
});

for (const [scenario, { hasContext = true, failRenderer = false, failScene = false }] of [
  ['starts with WebGL 2', {}],
  ['reports a missing WebGL 2 context', { hasContext: false }],
  ['reports renderer failure with WebGL 2 available', { failRenderer: true }],
  ['reports another startup failure without attributing it to WebGL 2', { failScene: true }],
]) {
  test(scenario, { timeout: 2000 }, async (t) => {
    const loading = { removed: false, remove() { this.removed = true; } };
    const alert = { textContent: '' };
    const classes = new Set();
    const canvases = [];
    const context = hasContext ? { getExtension: () => null, getParameter: () => 'GPU' } : null;
    let finish;
    const finished = new Promise((resolve) => { finish = resolve; });
    const globals = {
      location: { search: '' }, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600,
      startupTest: { failRenderer, failScene, finish: () => finish(true) },
      document: {
        body: { classList: classes, prepend: (canvas) => canvases.push(canvas) },
        createElement: () => ({ getContext: (type) => type === 'webgl2' ? context : null }),
        getElementById: (id) => ({ loading, 'startup-error': alert })[id],
      },
    };
    Object.assign(globalThis, globals);
    t.after(() => { for (const key of Object.keys(globals)) delete globalThis[key]; });
    const errorLog = t.mock.method(console, 'error', () => finish(false));
    await import(`${startupUrl}?${encodeURIComponent(scenario)}`);
    const rendererReady = hasContext && !failRenderer;
    const started = rendererReady && !failScene;
    assert.equal(await finished, started);
    assert.equal(canvases.length, Number(rendererReady));
    assert.equal(loading.removed, !started);
    assert.equal(classes.has('startup-failed'), !started);
    assert.equal(errorLog.mock.callCount(), Number(!started));
    if (started) assert.equal(alert.textContent, '');
    else if (failScene) assert.match(alert.textContent, /could not start/i);
    else assert.match(alert.textContent, /could not initialize WebGL 2/i);
  });
}
