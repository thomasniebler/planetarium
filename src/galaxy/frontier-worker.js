import { field } from './frontier-sector.js';
self.onmessage = ({ data }) => {
  const out = field(data.x, data.low);
  self.postMessage(out, [out.positions.buffer, out.colors.buffer]);
};
