import test from 'node:test';
import assert from 'node:assert/strict';
import { sectorLoader } from '../src/galaxy/frontier-loader.js';

function fake() {
  const jobs = [], results = [];
  const loader = sectorLoader(() => {
    const job = { stops: 0, terminate() { this.stops++; }, postMessage(r) { this.request = r; } };
    jobs.push(job);
    return job;
  });
  function start(x) {
    loader.load({ x, low: true }, value => results.push(value), () => results.push('failed'));
    return jobs.at(-1);
  }
  return { loader, start, results, jobs };
}

test('replacing a sector or leaving releases the job and ignores queued callbacks', () => {
  const { loader, start, results, jobs } = fake();
  const first = start(1), late = first.onmessage, error = first.onerror;
  const second = start(2);
  assert.deepEqual(second.request, { x: 2, low: true });
  late({ data: 1 });
  error();
  second.onmessage({ data: 2 });
  const third = start(3), afterClose = third.onmessage;
  loader.cancel();
  loader.cancel();
  afterClose({ data: 3 });
  assert.deepEqual(results, [2]);
  assert.ok(jobs.every(job => job.stops === 1 && job.onmessage === null));
});

test('both worker error paths terminate once, and a later request can succeed', () => {
  const { start, results } = fake();
  for (const key of ['onerror', 'onmessageerror']) {
    const job = start(1), late = job.onmessage;
    job[key]();
    late({ data: 1 });
    assert.equal(job.stops, 1);
  }
  start(2).onmessage({ data: 2 });
  assert.deepEqual(results, ['failed', 'failed', 2]);
});

test('construction and postMessage failures leave no live job', () => {
  let stops = 0, errors = 0;
  const fail = () => { throw Error('unavailable'); };
  for (const spawn of [fail, () => ({ postMessage: fail, terminate() { stops++; } })]) {
    const loader = sectorLoader(spawn);
    loader.load({}, assert.fail, () => errors++);
    loader.cancel();
  }
  assert.equal(stops, 1);
  assert.equal(errors, 2);
});
