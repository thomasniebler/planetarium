// Many runs without a picture: the same first inhabitants with each kind of player
import { KINDS, SPANS, run, summary, table } from './rules.js';
import { playerOf } from './players.js';

self.onmessage = ({ data: { seeds } }) => {
  const runs = [], kinds = Object.keys(KINDS), all = kinds.length * seeds.length;
  for (const seed of seeds) for (const kind of kinds) { const W = run(seed, kind, playerOf(kind)); runs.push(Object.fromEntries(Object.entries(SPANS).map(([k, span]) => [k, summary(W, span)]))); self.postMessage({ done: runs.length, all }); }
  self.postMessage({ result: { seeds, spans: SPANS, table: table(runs), runs } });
};
