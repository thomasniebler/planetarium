import { createNeighbours, differences } from './parallel.js';

// First { state, day }, then any number of { w }: each answered with { w, state, diff } or { w, error }.
let home = null, neighbour = null;
self.onmessage = ({ data }) => {
  try {
    if (data.state) { home = data.state; neighbour = createNeighbours(home, data.day); return; }
    if (!neighbour) throw new Error('No universe to start from');
    const state = neighbour(data.w);
    self.postMessage({ w: data.w, state, diff: differences(home, state) });
  } catch (e) { self.postMessage({ w: data.w ?? null, error: e.message }); }
};
