// The Solar systems next door: the one we are in, with a different Jupiter for the past year (F1 of docs/fifth-axis.md).
//
// Invented is only that Jupiter weighs something else from a certain day on. What follows from it is computed with the same
// gravity as at home: the running system is integrated back to that day, Jupiter gets its other mass, and it is integrated
// forward again to the same moment. With an unchanged Jupiter that leads back to where it began, which is what makes the
// two comparable (tests/parallel.test.mjs). No drawing and no page in here, so it also runs in a worker.
import { BODIES, AU_KM } from '../bodies.js';
import { RealityRegistry, RealityNavigation } from '../galaxy/reality.js';
import { snapshot, restoreSnapshot } from './scenario.js';

export const SPAN = 365;          // whole days between the change and today
const STEP = 0.004, CHUNK = 1000; // days per step as in physics.js; steps between two looks at whether it is still wanted
const LOST_AU = 0.02;             // an unbound moon farther than this from its planet goes round the Sun by itself

// Where one can go along the fifth axis. w is a number of ours, not a distance in physics.
export const STATIONS = [
  { w: -1, factor: 0.01, name: 'Featherweight Jupiter', text: 'Jupiter has a hundredth of its mass' },
  { w: 0, factor: 1, name: 'Home', text: 'the Solar system you are in' },
  { w: 1, factor: 3, name: 'Heavy Jupiter', text: 'Jupiter has 3 times its mass' },
  { w: 2, factor: 10, name: 'Very heavy Jupiter', text: 'Jupiter has 10 times its mass' },
  { w: 3, factor: 100, name: 'Almost a star', text: 'Jupiter has 100 times its mass, a tenth of the Sun’s' },
];
export const W_MIN = STATIONS[0].w, W_MAX = STATIONS.at(-1).w;
export const stationAt = (w) => STATIONS.reduce((a, b) => (Math.abs(b.w - w) < Math.abs(a.w - w) ? b : a));
export const changeDay = (t) => Math.floor(t) - SPAN;

// Everything a simulation is made of, as plain data. The car and the teapot weigh nothing, but they come along.
export function capture(sim) {
  const T = sim.tracers;
  return { ...snapshot(sim), tracers: T && { n: T.n, pos: Array.from(T.pos), vel: Array.from(T.vel) } };
}
function unpack({ tracers, ...rest }) {
  const sim = restoreSnapshot(rest);
  if (tracers) { sim.tracers = { n: tracers.n, pos: Float64Array.from(tracers.pos), vel: Float64Array.from(tracers.vel), acc: new Float64Array(3 * tracers.n) }; sim.pullTracers(); }
  return sim;
}
// Put such a state into a simulation that is already in use: others hold on to it, so it stays the same object.
export function put(sim, state) {
  const from = unpack(state); // checks it first; nothing is touched if it is no good
  for (const key of ['pos', 'vel', 'baseMass', 'massMult', 'parent', 'isMoon', 'alive', 'mergedInto', 'period0', 'radius']) sim[key].set(from[key]);
  sim.t = from.t; sim.gMult = from.gMult; sim.sweep = 0; sim.events.length = 0; sim.tracers = from.tracers;
  sim.updateMasses();
}

function run(sim, days) {
  const n = Math.ceil(Math.abs(days) / STEP), dt = days / n;
  for (let left = n; left > 0; left -= CHUNK) sim.advance(dt * Math.min(CHUNK, left));
}
// state: from capture(). day: when Jupiter changes. Gives (w) -> the state at the same moment in that neighbour.
export function createNeighbours(state, day) {
  const past = unpack(state), t = past.t;
  if (!(day < t)) throw new RangeError('The change must lie in the past');
  run(past, day - t);
  if (past.events.length) throw new RangeError('Something collided on the way back');
  return (w) => {
    const station = STATIONS.find((s) => s.w === w);
    if (!station) throw new RangeError('No such station');
    const sim = past.fork();
    sim.massMult[sim.index.get('Jupiter')] *= station.factor; sim.updateMasses();
    run(sim, t - day);
    sim.t = t;                                                  // not off by the rounding of 91,000 steps
    for (let i = 1; i < sim.n; i++) if (sim.alive[i] && sim.isMoon[i]) { // moons that got away
      const el = sim.osculating(i);
      if (!el || el.bound || el.dist < LOST_AU) continue;
      sim.parent[i] = 0; sim.isMoon[i] = 0;
      sim.period0[i] = sim.osculating(i)?.period ?? 1e5;
    }
    sim.events.length = 0;
    return capture(sim);
  };
}

// What is different over there, for people: { fell: [{ name, into }], left: [names], moved: [{ name, km }] }, farthest first
export function differences(home, there) {
  const fell = [], left = [], moved = [];
  const at = (s, i) => [0, 1, 2].map((k) => s.pos[3 * i + k] - s.pos[k]);
  BODIES.forEach((d, i) => {
    if (d.guest || i === 0 || !home.alive[i]) return;
    if (!there.alive[i]) { let o = there.mergedInto[i]; while (o >= 0 && !there.alive[o]) o = there.mergedInto[o]; fell.push({ name: d.name, into: BODIES[o]?.name ?? null }); return; }
    if (home.isMoon[i] && !there.isMoon[i]) { left.push(d.name); return; }
    const a = at(home, i), b = at(there, i);
    if (!home.isMoon[i]) moved.push({ name: d.name, km: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * AU_KM });
  });
  return { fell, left, moved: moved.sort((a, b) => b.km - a.km) };
}

// The addresses for all this (docs/reality-contract.md): one root, a branch for each neighbour, and a way to each.
// Gives the navigation and chart(w), the name of the way to a neighbour.
export async function openAddresses(t, body) {
  const registry = new RealityRegistry(), epochDays = changeDay(t);
  const home = await registry.root({ schemaVersion: 1, generatorVersion: 'solar-catalogue-v1', modelVersion: 'solar-scenario-v1', seed: 'lateral-jupiter',
    scenario: { version: 1, epochDays, days: SPAN, commands: [] } });
  const chart = (w) => `jupiter.w${w}`;
  for (const s of STATIONS) if (s.w !== 0) {
    const there = await registry.fork(home.id, epochDays, [{ day: 0, body: 'Jupiter', op: 'mass', factor: s.factor }]);
    registry.link({ chartId: chart(s.w), from: home.id, to: there.id, mappingVersion: 1 });
  }
  const nav = new RealityNavigation(registry, { realityId: home.id, epochDays: Math.floor(t), spatial: { frame: 'solar-body-au', body, offsetAU: [0, 0, 0] } });
  return { nav, chart };
}
