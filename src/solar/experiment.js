import { AU_KM, BODIES } from '../bodies.js';
import { Sim } from '../physics.js';

// Both step sizes are exact binary fractions below Sim's internal 0.004-day cap.
const stepsPerDay = 256;

function earthKm(sim) {
  const orbit = sim.osculating(sim.index.get('Earth'));
  if (!orbit || !sim.alive[0]) throw new Error('Earth–Sun orbit no longer exists');
  return orbit.r.map(x => x * AU_KM);
}

function difference(a, b) {
  return a.map((x, i) => x - b[i]);
}

// Sample at the same coordinate times, independent of display frame rate.
export function compareJupiter({ days = 30, factor = 1.01 } = {}) {
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new RangeError('days must be an integer from 1 to 365');
  if (!Number.isFinite(factor) || factor < 0.9 || factor > 1.1) throw new RangeError('Jupiter mass factor must be 0.9 to 1.1');
  const baseline = new Sim(BODIES);
  baseline.reset(0); // J2000
  const changed = baseline.fork();
  changed.massMult[changed.index.get('Jupiter')] = factor;
  changed.updateMasses();
  const fine = baseline.fork(), fineChanged = changed.fork();
  const samples = [];
  for (let day = 0; day <= days; day++) {
    if (day > 0) {
      for (let i = 0; i < stepsPerDay; i++) {
        baseline.advance(1 / stepsPerDay);
        changed.advance(1 / stepsPerDay);
        for (let j = 0; j < 2; j++) {
          fine.advance(0.5 / stepsPerDay);
          fineChanged.advance(0.5 / stepsPerDay);
        }
      }
    }
    const reference = earthKm(baseline), perturbed = earthKm(changed);
    const delta = difference(perturbed, reference);
    const fineDelta = difference(earthKm(fineChanged), earthKm(fine));
    samples.push({
      day, reference, perturbed,
      separationKm: Math.hypot(...delta),
      stepSensitivityKm: Math.hypot(...difference(delta, fineDelta)),
    });
  }
  return { epoch: 'J2000', factor, stepsPerDay, frame: 'heliocentric ecliptic (km)', samples };
}
