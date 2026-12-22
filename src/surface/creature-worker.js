// Sculpts creatures away from the picture: a body takes a few hundred milliseconds, too long for a landing without a hitch.
import { sculpt } from './creature-plans.js';

self.onmessage = ({ data: { id, genome, options } }) => {
  const d = sculpt(genome, options), move = [];
  for (const g of [d.near, d.far, d.clothNear, d.clothFar]) if (g) for (const v of Object.values(g)) move.push(v.buffer);
  self.postMessage({ id, d }, move);
};
