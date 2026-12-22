// Sculpts people and animals away from the picture (bodies.js).
import { build } from './bodies.js';

self.onmessage = ({ data: { id, name, far } }) => { const d = build(name, far); self.postMessage({ id, d }, Object.values(d).map((v) => v.buffer)); };
