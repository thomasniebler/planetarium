// One transfer per worker. Invalidate callbacks before releasing the worker.
export function sectorLoader(spawn = () => new Worker(
  new URL('./frontier-worker.js', import.meta.url), { type: 'module' }
)) {
  let active;
  function cancel() {
    const job = active;
    active = undefined;
    if (!job) return;
    job.onmessage = job.onerror = job.onmessageerror = null;
    job.terminate();
  }

  function load(request, ready, failed) {
    cancel();
    let job;
    try {
      job = spawn();
    } catch (error) {
      failed(error);
      return;
    }
    active = job;
    function finish(callback, value) {
      if (active !== job) return;
      cancel();
      callback(value);
    }
    job.onmessage = event => finish(ready, event.data);
    job.onerror = job.onmessageerror = event => finish(failed, event);
    try {
      job.postMessage(request);
    } catch (error) {
      finish(failed, error);
    }
  }
  return { load, cancel };
}
