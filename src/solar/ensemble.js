// A fast flyby survey using the same gravity and collision rules as the viewer.
// Omit moons so the four integrations per trial stay affordable.
import { AU_KM, BODIES, G0 } from '../bodies.js';
import { Sim } from '../physics.js';

const bodies = BODIES.filter(body => !body.parent);
const earth = bodies.findIndex(b => b.name === 'Earth');
const guest = bodies.findIndex(b => b.guest);
const perturbationAU = 1e-7;
const stepsPerDay = 256;

function check(value, lo, hi, name) {
  if (!Number.isFinite(value) || value < lo || value > hi) throw new RangeError(`${name} must be in [${lo}, ${hi}]`);
}

export function sampleFlybys({
  seed = 42, count = 4, days = 200, speedKmS = [50, 110], offsetAU = [0.1, 2.5], solarMass = [0.5, 2],
} = {}) {
  check(seed, 0, 0xffffffff, 'seed');
  check(count, 1, 1024, 'count');
  check(days, 1, 1000, 'days');
  if (![seed, count, days].every(Number.isInteger) || count * days > 32768) {
    throw new RangeError('Use integral seed, count and days, at most 32768 trial-days');
  }
  let state = seed;
  function draw(range, lo, hi, name) {
    if (!Array.isArray(range) || range.length !== 2) throw new TypeError(`${name} needs [min, max]`);
    check(range[0], lo, hi, name);
    check(range[1], range[0], hi, name);
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return range[0] + (range[1] - range[0]) * (state / 2 ** 32);
  }
  return Array.from({ length: count }, (_, index) => ({
    index, seed, days,
    speedKmS: draw(speedKmS, 10, 300, 'speedKmS'),
    offsetAU: draw(offsetAU, -5, 5, 'offsetAU'),
    solarMass: draw(solarMass, 0.1, 5, 'solarMass'),
  }));
}

function phase(sim, body, origin) {
  // AU and circular orbital speed at 1 AU serve as the two reference scales.
  const vector = [];
  for (const field of [sim.pos, sim.vel]) {
    const scale = field === sim.pos ? 1 : Math.sqrt(G0);
    for (let k = 0; k < 3; k++) vector.push((field[3 * body + k] - field[3 * origin + k]) / scale);
  }
  return vector;
}

function relative(sim, body, origin) {
  const [x, y, z, u, v, w] = phase(sim, body, origin);
  const distance = Math.hypot(x, y, z);
  const ratio = (u*u + v*v + w*w) * distance / (2 * (sim.mass[body] + sim.mass[origin]));
  return { distance, ratio, outward: x*u + y*v + z*w > 0 };
}

function outcome(sim) {
  if (sim.events.length) return 'collision';
  const stars = relative(sim, guest, 0);
  if (!stars.outward || stars.distance < 3 || stars.ratio < 1.01) return 'unresolved';
  const sun = relative(sim, earth, 0), visitor = relative(sim, earth, guest);
  if ([sun, visitor].every(r => r.outward && r.ratio > 1.01 && r.distance >= 3)) return 'escape';
  if (sun.ratio < 0.99 && visitor.distance > 3 * sun.distance) return 'bound';
  return 'unresolved';
}

const subtract = (a, b) => a.map((x, i) => x - b[i]);

function pair(input, subdivisions) {
  function run(shift) {
    const sim = new Sim(bodies);
    sim.reset(0);
    sim.pos[3 * earth] += shift;
    sim.massMult[guest] = input.solarMass;
    sim.summon(guest, [-3, input.offsetAU, 0], [input.speedKmS * 86400 / AU_KM, 0, 0]);
    const dt = 1 / subdivisions;
    for (let k = 0; k < input.days * subdivisions; k++) {
      sim.advance(dt);
      if (sim.events.length) break;
    }
    const collisions = sim.events.map(({ dead, into, t }) => ({
      body: bodies[dead].name, into: bodies[into].name, day: t,
    }));
    return { outcome: outcome(sim), collisions, state: phase(sim, earth, 0) };
  }
  const base = run(0), shifted = run(perturbationAU);
  const delta = subtract(shifted.state, base.state);
  const distance = Math.hypot(...delta);
  const comparable = !base.collisions.length && !shifted.collisions.length && distance > 0;
  return {
    outcome: base.outcome, shiftedOutcome: shifted.outcome,
    collisions: base.collisions, shiftedCollisions: shifted.collisions,
    delta: comparable ? delta : null,
    ratePerDay: comparable ? Math.log(distance / perturbationAU) / input.days : null,
  };
}

export function runFlyby(input) {
  const { days, speedKmS, offsetAU, solarMass } = input;
  check(days, 1, 1000, 'days');
  if (!Number.isInteger(days)) throw new RangeError('days must be integral');
  check(speedKmS, 10, 300, 'speedKmS');
  check(offsetAU, -5, 5, 'offsetAU');
  check(solarMass, 0.1, 5, 'solarMass');
  const coarse = pair(input, stepsPerDay), fine = pair(input, 2 * stepsPerDay);
  const same = (a, b) => a.length === b.length && a.every((e, i) => e.body === b[i].body && e.into === b[i].into);
  const agrees = coarse.outcome === fine.outcome && same(coarse.collisions, fine.collisions);
  const relativeDrift = coarse.delta && fine.delta
    ? Math.hypot(...subtract(coarse.delta, fine.delta)) / Math.hypot(...fine.delta) : null;
  const resolved = agrees && coarse.shiftedOutcome === fine.shiftedOutcome && relativeDrift !== null && relativeDrift < 0.1;
  return { input, outcome: agrees ? fine.outcome : 'unresolved', perturbationAU, stepsPerDay,
    ratePerDay: resolved ? fine.ratePerDay : null, relativeDrift, coarse, fine };
}
