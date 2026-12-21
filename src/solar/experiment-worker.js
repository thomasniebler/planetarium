import { compareScenario } from './experiment.js';

self.onmessage = ({ data: { input, stop } }) => {
  try {
    const samples = compareScenario(input, stop);
    self.postMessage({ samples });
  } catch (e) { self.postMessage({ error: e.message }); }
};
