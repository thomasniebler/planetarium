import { compareResearch, runResearchSweep } from './research.js';
self.onmessage = ({ data }) => {
  try {
    const report = data.kind === 'sweep' ? runResearchSweep(data.options, (done, total) => self.postMessage({ progress: { done,total } }))
      : data.kind === 'compare' ? compareResearch(data.options) : (() => { throw new Error('Unknown research operation'); })();
    self.postMessage({ report });
  } catch (e) { self.postMessage({ error: e.message }); }
};
