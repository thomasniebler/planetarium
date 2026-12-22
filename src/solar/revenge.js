// Pluto's revenge (invented, all of it): Pluto comes back with the mass of Jupiter and flies at the Earth, where the
// astronomers voted it out of the planets on 24 August 2006. What its mass does to everyone on the way is the usual
// real gravity; only Pluto itself does not care for orbits any more and steers.
import { AU_KM } from '../bodies.js';

export const GRUDGE_KM_S = 150;
const V = (GRUDGE_KM_S * 86400) / AU_KM; // AU/day
const YEAR = 365.25;

export function createRevenge(sim) {
  const P = sim.index.get('Pluto'), E = sim.index.get('Earth'), C = sim.index.get('Charon'), J = sim.index.get('Jupiter');
  let on = false, daysLeft = Infinity;

  // Turns Pluto towards the Earth. Far out it aims at where the Earth will be; for the last days it follows it.
  // Returns the days left until they meet.
  function steer() {
    const { pos, vel } = sim, at = (i, k) => pos[3 * i + k] - pos[k];
    const e = [0, 1, 2].map((k) => at(E, k)), p = [0, 1, 2].map((k) => at(P, k));
    let aim = e, left = 0;
    for (let q = 0; q < 6; q++) {
      left = Math.hypot(aim[0] - p[0], aim[1] - p[1], aim[2] - p[2]) / V;
      const a = (2 * Math.PI * left) / YEAR, c = Math.cos(a), s = Math.sin(a);
      aim = [e[0] * c - e[1] * s, e[0] * s + e[1] * c, e[2]];
    }
    const now = Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) / V, close = now < 5;
    const to = close ? e : aim, d = Math.hypot(to[0] - p[0], to[1] - p[1], to[2] - p[2]) || 1;
    const u = [0, 1, 2].map((k) => (to[k] - p[k]) / d);
    // close: keep pace with the Earth's motion across the line of sight, and put the rest of the speed into closing in
    const w = close ? [0, 1, 2].map((k) => vel[3 * E + k] - vel[k]) : [0, 0, 0], along = w[0] * u[0] + w[1] * u[1] + w[2] * u[2];
    const side = w.map((x, k) => x - along * u[k]), on = Math.sqrt(Math.max(0.1 * V * V, V * V - side[0] ** 2 - side[1] ** 2 - side[2] ** 2));
    for (let k = 0; k < 3; k++) vel[3 * P + k] = vel[k] + side[k] + u[k] * on;
    return (daysLeft = close ? now : left);
  }

  return {
    get on() { return on; },
    get daysLeft() { return daysLeft; },
    pluto: P, earth: E,
    // false: there is nobody to be angry with, or nobody left to be angry
    start() {
      if (!sim.alive[P] || !sim.alive[E]) return false;
      if (sim.alive[C]) { sim.merge(P, C); sim.events.pop(); } // Charon would not survive the new gravity: it comes along inside
      sim.baseMass[P] = sim.mass0[J];
      sim.updateMasses();
      daysLeft = Infinity;
      return (on = true);
    },
    stop() { on = false; },
    // Advances the simulation by up to `days`, steering on the way. seconds: how long the frame lasts for the
    // spectator; the clock slows down before the impact, or nobody would see it.
    advance(days, seconds) {
      let done = 0, left = steer();
      const want = Math.min(days, 16, seconds * Math.max(0.15, left / 1.5));
      while (on && done < want * 0.999) {
        const got = sim.advance(Math.min(want - done, 1, Math.max(0.01, left * 0.05)));
        if (!(got > 0)) break;
        done += got;
        if (!sim.alive[P] || !sim.alive[E]) on = false; else left = steer();
      }
      return done;
    },
  };
}
