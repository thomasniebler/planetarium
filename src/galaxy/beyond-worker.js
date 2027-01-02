import { cellGalaxies } from './beyond.js';
self.onmessage = ({ data }) => {
  const cells = data.cells.map(([level, c]) => { const g = cellGalaxies(level, c); return { ...g, id: Uint16Array.from(g.id), at: Float32Array.from(g.at), tint: Float32Array.from(g.tint) }; });
  self.postMessage({ job: data.job, cells }, cells.flatMap((g) => [g.id.buffer, g.at.buffer, g.tint.buffer]));
};
