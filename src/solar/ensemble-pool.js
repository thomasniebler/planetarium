import { sampleFlybys } from './ensemble.js';

// Results retain input order even if workers finish out of order.
export async function runEnsemble(options, { workers = 2, signal, onProgress } = {}) {
  if (!Number.isInteger(workers) || workers < 1 || workers > 8) throw new RangeError('Use 1 to 8 workers');
  signal?.throwIfAborted();
  const inputs = sampleFlybys(options);
  return new Promise((resolve, reject) => {
    const pool = [], results = [];
    let next = 0, done = 0, stopped = false;
    const abort = () => finish(signal.reason);
    function finish(error) {
      if (stopped) return;
      stopped = true;
      signal?.removeEventListener('abort', abort);
      for (const worker of pool) worker.terminate();
      if (error !== undefined) reject(error);
      else resolve(results);
    }
    function dispatch(worker) {
      if (!stopped && next < inputs.length) worker.postMessage(inputs[next++]);
    }
    signal?.addEventListener('abort', abort, { once: true });
    try {
      for (let i = 0; i < Math.min(workers, inputs.length); i++) {
        const worker = new Worker(new URL('./ensemble-worker.js', import.meta.url), { type: 'module' });
        pool.push(worker);
        worker.onerror = event => finish(new Error(event.message || 'Flyby worker failed'));
        worker.onmessageerror = () => finish(new Error('Invalid flyby message'));
        worker.onmessage = ({ data }) => {
          if (stopped) return;
          try {
            results[data.input.index] = data;
            done++;
            onProgress?.(done, inputs.length);
            if (done === inputs.length) finish();
            else dispatch(worker);
          } catch (error) { finish(error); }
        };
        dispatch(worker);
      }
    } catch (error) { finish(error); }
  });
}
