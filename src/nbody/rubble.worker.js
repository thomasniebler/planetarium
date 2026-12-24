// The heap of boulders on its way into Mars's reach (rubble.js), a few seconds ahead of the picture.
// in: { cmd: 'init', n, from, shrink } and { cmd: 'more', back } for every frame shown; out: 'ready', 'frame', 'orbits'
import { Rubble, DT, elements } from './rubble.js';

const EVERY = 8, AHEAD = 24;             // steps per frame; frames that may wait
let heap = null, credit = AHEAD, running = false, spare = [], over = null, first = -1;

async function run() {
  if (running || over) return; running = true;
  while (credit > 0 && !over) {
    for (let k = 0; k < EVERY; k++) heap.step();
    const loose = heap.loose(), pos = spare.pop() ?? new Float32Array(3 * heap.n), c = heap.centre();
    pos.set(heap.pos); credit--;
    if (loose > 0.1) { heap.shrink = 0; if (first < 0) first = heap.t; }
    // torn apart, and the pieces are strung out: from here on everyone goes their own way
    const end = loose > 0.97 || (first >= 0 && heap.t - first > 4 * 3600);
    postMessage({ cmd: 'frame', t: heap.t, pos, c, loose, bonds: heap.bonds.n / heap.bonds.all, end }, [pos.buffer]);
    if (end) { over = elements(heap); postMessage({ cmd: 'orbits', orbits: over }, [over.buffer]); }
    await new Promise((r) => setTimeout(r));
  }
  running = false;
}
onmessage = async ({ data }) => {
  try {
    if (data.cmd === 'init') {
      heap = new Rubble({ n: data.n }); await heap.begin(); heap.launch(data.from); heap.shrink = data.shrink;
      postMessage({ cmd: 'ready', size: heap.size, dt: EVERY * DT }); await run();
    } else if (data.cmd === 'more') { credit++; if (data.back) spare.push(data.back); await run(); }
  } catch (e) { postMessage({ cmd: 'failed', message: String(e?.message ?? e) }); }
};
