import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker as NodeWorker } from 'node:worker_threads';
import { runFlyby, sampleFlybys } from '../src/solar/ensemble.js';
import { runEnsemble } from '../src/solar/ensemble-pool.js';

test('seeded draws reproduce their prefix and retain units and input bounds', () => {
  const options = { seed: 0, count: 2, days: 1, speedKmS: [70, 70] };
  const draws = sampleFlybys(options);
  assert.deepEqual(draws, sampleFlybys({ ...options, count: 3 }).slice(0, 2));
  assert.equal(draws[0].speedKmS, 70);
  assert.notEqual(draws[0].offsetAU, sampleFlybys({ ...options, seed: 1 })[0].offsetAU);
  assert.deepEqual(runFlyby(draws[0]), runFlyby(draws[0]));
  for (const invalid of [{ seed: -1 }, { days: 2.5 }, { count: 1024, days: 100 }, { speedKmS: [80, 20] },
    { offsetAU: [0, NaN] }, { solarMass: [0, 1] }]) assert.throws(() => sampleFlybys(invalid), RangeError);
  assert.throws(() => runFlyby({ ...draws[0], days: Infinity }), RangeError);
});

test('differentiate premature stops, escape candidates and bound orbits at both steps', () => {
  const [first, second] = sampleFlybys({ count: 2 });
  assert.equal(runFlyby({ ...first, days: 1 }).outcome, 'unresolved');
  const escape = runFlyby(first);
  assert.equal(escape.outcome, 'escape');
  assert.equal(escape.coarse.outcome, escape.fine.outcome);
  assert.equal(runFlyby(second).outcome, 'bound');
  const distance = Math.hypot(...escape.fine.delta);
  assert.equal(escape.ratePerDay, Math.log(distance / escape.perturbationAU) / first.days);
  assert.ok(escape.relativeDrift < 0.1);
});

test('direct collision stops the trial and suppresses growth estimates', () => {
  const result = runFlyby({ days: 25, offsetAU: 0, speedKmS: 300, solarMass: 1 });
  assert.equal(result.outcome, 'collision');
  assert.equal(result.ratePerDay, null);
  assert.equal(result.fine.collisions[0].into, 'Sun');
  assert.equal(result.fine.collisions[0].body, 'Second Sun');
});

// Run the actual browser worker module in separate Node isolates.
test('parallel batch matches serial order and terminates on completion and cancellation', async t => {
  const live = new Set();
  globalThis.Worker = class {
    constructor(url) {
      this.thread = new NodeWorker(new URL('data:text/javascript,' + encodeURIComponent(`
        import { parentPort } from 'node:worker_threads';
        globalThis.self = { postMessage: value => parentPort.postMessage(value) };
        await import('${url.href}');
        parentPort.on('message', data => self.onmessage({ data }));
      `)));
      this.thread.on('message', data => this.onmessage({ data }));
      this.thread.on('error', error => this.onerror(error));
      live.add(this);
    }
    postMessage(data) { this.thread.postMessage(data); }
    terminate() { live.delete(this); this.thread.terminate(); }
  };
  t.after(() => {
    for (const worker of live) worker.terminate();
    delete globalThis.Worker;
  });
  const options = { count: 4, days: 1 };
  const progress = [];
  const parallel = await runEnsemble(options, { onProgress: done => progress.push(done) });
  assert.deepEqual(parallel, sampleFlybys(options).map(runFlyby));
  assert.deepEqual(progress, [1, 2, 3, 4]);
  assert.equal(live.size, 0);
  const controller = new AbortController();
  const hooks = { signal: controller.signal, onProgress: () => controller.abort() };
  await assert.rejects(runEnsemble(options, hooks), { name: 'AbortError' });
  assert.equal(live.size, 0);
  await assert.rejects(runEnsemble(options, hooks), { name: 'AbortError' });
  await assert.rejects(runEnsemble(options, { workers: 0 }), RangeError);
});
