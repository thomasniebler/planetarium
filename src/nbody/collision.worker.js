// Runs the collision (pair.js). One worker leads: it moves the particles and builds the tree. The others get a copy of the
// tree and work out the pull on their share of the particles; the leader does a share itself.
import { createPull, shares } from './pull.js';
import { Pair } from './pair.js';

let pair = null, pull = null, helpers = [], spare = [], chain = Promise.resolve(), steps = 0;

// --- helping ---
let helpWith = null;
async function help(port, max) {
  const own = await createPull(max);
  port.onmessage = ({ data: { A, B, n, eps2, from, to, out } }) => { own.pull({ A, B, n, eps2 }, from, to, out); port.postMessage({ A, B, out }, [A.buffer, B.buffer, out.buffer]); };
  helpWith = port;
}

// --- leading ---
async function force(tree, acc) {
  const { cut, before } = shares(tree, helpers.length + 1), used = 4 * tree.n;
  const waiting = helpers.map((h, k) => new Promise((done) => {
    const s = h.spare ?? { A: new Float32Array(tree.A.length), B: new Float32Array(tree.B.length), out: new Float32Array(4 * (Math.ceil(2 * tree.max / (helpers.length + 1)) + 256)) };
    s.A.set(tree.A.subarray(0, used)); s.B.set(tree.B.subarray(0, used));
    h.port.onmessage = ({ data }) => { h.spare = data; acc.set(data.out.subarray(0, 4 * (before[k + 2] - before[k + 1])), 4 * before[k + 1]); done(); };
    h.port.postMessage({ ...s, n: tree.n, eps2: tree.eps2, from: cut[k + 1], to: cut[k + 2] }, [s.A.buffer, s.B.buffer, s.out.buffer]);
  }));
  pull.pull(tree, cut[0], cut[1], acc);
  await Promise.all(waiting);
}
// the nodes go to the page (and its graphics card), other arrays take their place
function hand(cmd, more = {}, move = []) {
  const { tree } = pair.sys, { A, B, n } = tree;
  postMessage({ cmd, A, B, n, ...pair.state(steps % 25 === 0), ...more }, [A.buffer, B.buffer, ...move]);
  const s = spare.pop() ?? { A: new Float32Array(4 * tree.cap), B: new Float32Array(4 * tree.cap) };      // (what was sent has length 0 here)
  tree.use(s.A, s.B);
}
const run = {
  async init({ ports, ...how }) {
    pull = await createPull(how.n + 8);
    helpers = ports.map((port) => ({ port }));
    pair = new Pair({ ...how, force });
    if (pair.missed) { postMessage({ cmd: 'missed' }); return; }
    await pair.begin();
    const s = pair.stars;
    hand('ready', { stars: s, count: pair.sys.n, fast: pull.fast }, [s.pos.buffer, s.vel.buffer, s.type.buffer, s.gal.buffer]);
  },
  async step({ back }) { if (back) spare.push(back); await pair.step(); steps++; hand('step'); },
  async dark({ on }) { await pair.setDark(on); steps = 0; },
};
onmessage = ({ data }) => {
  if (data.cmd === 'help') { help(data.port, data.max); return; }
  chain = chain.then(() => run[data.cmd](data)).catch((e) => postMessage({ cmd: 'failed', message: String(e?.message ?? e) }));
};
