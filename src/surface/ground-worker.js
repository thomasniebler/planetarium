// Keeps the ground of one planet away from the picture: builds the pieces of it that clipmap.js asks for.
import { createField } from './field.js';
import { frameFrom } from './frame.js';
import { createPatches } from './patch.js';
import { localGround } from './localground.js';

let field = null, patches = null, sun = null, frame = null;
self.onmessage = ({ data: d }) => {
  if (d.planet) { field = createField(d.planet); patches = null; }
  else if (d.grid) { field.add(d.key, d.grid); patches?.forget(); }
  else if (d.local !== undefined) { field.setLocal(d.local && localGround(d.local, field.R)); patches?.forget(); }
  else if (d.pads) { field.setPads(d.pads); patches?.forget(); }
  else if (d.frame) { frame = frameFrom(d.frame); sun = d.sun; patches = createPatches(field, frame, sun); }
  else if (d.build) {
    const [k, i, j, m] = d.build, out = patches.build(k, i, j, m, field.p.kind === 'lava');
    self.postMessage({ id: d.id, k, i, j, ...out }, [out.place.buffer, out.normal.buffer, out.coarse.buffer, out.more.buffer]);
  }
};
