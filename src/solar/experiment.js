import { AU_KM } from '../bodies.js';
import { replayScenario } from './scenario.js';

const difference = (a, b) => a.map((x, i) => x - b[i]);

// Each history uses the same fixed epoch and ordered commands as a shared recipe.
function track(input, stop, refine) {
  const positions = [], collisions = [];
  replayScenario(input, stop, { refine, sample(sim) {
    const orbit = sim.osculating(sim.index.get('Earth'));
    positions.push(orbit && sim.alive[0] ? orbit.r.map(x => x * AU_KM) : null);
    collisions.push(sim.events.length);
  } });
  return { positions, collisions };
}

export function compareScenario(input, stop = input.days) {
  const original = { ...input, commands: [] };
  const base = track(original, stop, false), changed = track(input, stop, false);
  const a = track(original, stop, true), b = track(input, stop, true);
  return base.positions.map((reference, day) => {
    const perturbed = changed.positions[day];
    const delta = reference && perturbed && difference(perturbed, reference);
    const fine = a.positions[day] && b.positions[day] && difference(b.positions[day], a.positions[day]);
    return { day, reference, perturbed, collisions: changed.collisions[day],
      separationKm: delta ? Math.hypot(...delta) : null,
      stepSensitivityKm: delta && fine ? Math.hypot(...difference(delta, fine)) : null };
  });
}

export function compareJupiter({ days = 30, factor = 1.01 } = {}) {
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new RangeError('days must be an integer from 1 to 365');
  if (!Number.isFinite(factor) || factor < 0.9 || factor > 1.1) throw new RangeError('Jupiter mass factor must be 0.9 to 1.1');
  const input = { version: 1, epochDays: 0, days, commands: [{ day: 0, body: 'Jupiter', op: 'mass', factor }] };
  const samples = compareScenario(input).map(({ collisions, ...sample }) => sample);
  return { epoch: 'J2000', factor, stepsPerDay: 256, frame: 'heliocentric ecliptic (km)', samples };
}
