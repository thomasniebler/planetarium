// Two things on orbits round the Sun that are not worlds: a car and a teapot. They fall along with the planets as
// massless tracers (physics.js), so whatever happens to the Solar system happens to them.
import { G0 } from '../bodies.js';
import { elementsToState } from '../physics.js';

const J2000_MS = Date.UTC(2000, 0, 1, 12), day = (...utc) => (Date.UTC(...utc) - J2000_MS) / 86400000;

export const ODDITIES = [
  // Real. The elements are JPL Horizons' for target -143205 (solution #10; heliocentric, J2000 ecliptic, osculating at
  // JD 2464436.73434, taken from where-is-tesla-roadster.space/elements), carried to this epoch by integrating the pull
  // of the Sun and the planets. The same integration, taken on to 1 January 2022, meets the position Horizons gives
  // for that day to one arcminute (tests/oddities.test.mjs has the numbers).
  { name: 'Starman', title: 'Tesla Roadster (Starman)', aliases: ['Roadster', 'Tesla Roadster', 'Tesla', 'Elon Musk’s car'], color: '#e8412f',
    epoch: day(2026, 11, 22), a: 1.32525047, e: 0.25596117, I: 1.07476677, node: 316.87203244, peri: 177.78967706, M: -64.71945741,
    since: day(2018, 1, 6, 20, 45),      // launched on 6 February 2018; before that it was a car
    radiusKm: 0.0023, spinS: 285.5,      // turned once in 4.76 minutes when it was last seen (2018)
    dot: true, listed: true },
  // Invented, as Bertrand Russell's was ("Is There a God?", 1952): he only says china, elliptical, between the Earth
  // and Mars. Not listed anywhere, for he was careful to add that nobody can see it.
  { name: 'Russell’s teapot', title: 'Russell’s teapot (invented)', aliases: ['Teapot', 'Teekanne', 'Russell', 'Russells Teekanne', 'Russell\'s teapot'], color: '#dfe8ff',
    epoch: day(2026, 11, 22), a: 1.2614, e: 0.0752, I: 4.18, node: 52, peri: 18, M: 72,
    since: -Infinity, radiusKm: 0.00014, spinS: 42, dot: false, listed: false },
  // One of the satellites of the swarm (swarm.js), whichever somebody has picked: system.js moves it along with the swarm, and it
  // is there only as long as the swarm is.
  { name: 'Satellite', title: 'Satellite', aliases: [], color: '#ffd27a', epoch: day(2026, 11, 22), a: 1, e: 0, I: 0, node: 0, peri: 0, M: 200,
    since: Infinity, radiusKm: 0.0004, spinS: 90, dot: true, listed: false, sat: true },
];

const plain = (s) => String(s).toLowerCase().replace(/[\s'’‐‑–-]/g, '');
const names = new Map(ODDITIES.flatMap((o, i) => [o.name, o.title, ...o.aliases].map((n) => [plain(n), i])));
// which one a name means, or -1
export const oddityIndex = (name) => names.get(plain(name)) ?? -1;

// Position and velocity relative to the Sun (AU, AU/day) `t` days after J2000, on the unperturbed orbit.
export function oddityState(o, t) {
  return elementsToState([o.a, o.e, o.I, o.M + o.peri + o.node, o.peri + o.node, o.node], G0, t - o.epoch);
}
export const placeOddities = (sim) => sim.trace(ODDITIES.map((o) => oddityState(o, sim.t)));
