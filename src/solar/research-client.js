import { forkResearch, perturbResearch, validateSweep, boundedRecipe } from './research.js';

function job(kind, options, { signal, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error('Cancelled')); return; }
    const worker = new Worker(new URL('./research-worker.js', import.meta.url), { type: 'module' });
    const close = () => { worker.terminate(); signal?.removeEventListener('abort', abort); };
    const abort = () => { close(); reject(new Error('Cancelled')); };
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.progress) { onProgress?.(data.progress.done, data.progress.total); return; }
      close();
      if (data.error) reject(new Error(data.error));
      else resolve(data.report);
    };
    worker.onerror = () => { close(); reject(new Error('Research worker failed')); };
    try { worker.postMessage({ kind, options }); }
    catch (e) { close(); reject(e); }
  });
}
let busy = false;
async function boundedJob(kind, options, callbacks) {
  if (busy) throw new Error('A research job is already running');
  busy = true;
  try { return await job(kind, options, callbacks); }
  finally { busy = false; }
}
export const research = Object.freeze({
  fork: forkResearch,
  perturb: perturbResearch,
  compare(recipe, callbacks) { return boundedJob('compare', boundedRecipe(recipe), callbacks); },
  sweep(options, callbacks) { return boundedJob('sweep', validateSweep(options), callbacks); },
});
