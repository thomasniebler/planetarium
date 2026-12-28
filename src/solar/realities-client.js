// One worker at a time for the two histories. A new request or cancel() ends the one before, and nothing it may still
// have sent is heard.
export function createTrackRunner(makeWorker = () => new Worker(new URL('./realities-worker.js', import.meta.url), { type: 'module' })) {
  let job = null;      // { worker, reject }
  function end() {
    if (!job) return null;
    const { worker, reject } = job; job = null;
    if (worker) { worker.onmessage = worker.onerror = worker.onmessageerror = null; worker.terminate(); }
    return reject;
  }
  const cancel = () => { const reject = end(); reject?.(new Error('cancelled')); return !!reject; };
  return {
    get busy() { return !!job; },
    cancel,
    run(recipe, progress = () => {}) {
      cancel();
      return new Promise((resolve, reject) => {
        const mine = job = { worker: null, reject }, fail = (text) => { if (job === mine) { end(); reject(new Error(text)); } };
        try {
          const worker = mine.worker = makeWorker();
          worker.onmessage = ({ data }) => {
            if (job !== mine) return;
            if (data.error) fail(data.error); else if (data.tracks) { end(); resolve(data.tracks); } else progress(data.progress);
          };
          worker.onerror = (e) => fail(e?.message || 'The worker has failed'); worker.onmessageerror = () => fail('Unreadable answer');
          worker.postMessage(recipe);
        } catch (e) { fail(e.message); }
      });
    },
  };
}
