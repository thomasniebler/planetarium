import { AU_KM } from '../bodies.js';
import { replayScenario, validateScenario } from './scenario.js';

const MAX_DAYS = 90, MAX_TRIALS = 12;
const check = (v, message) => { if (!v) throw new RangeError(message); };
const number = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
const shape = (x, keys) => x && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).every(k => keys.includes(k));

export function forkResearch(days = 30) {
  check(Number.isInteger(days) && number(days, 1, MAX_DAYS), 'Research duration: 1–90 days');
  return { version: 1, epochDays: 0, days, commands: [] };
}

export function boundedRecipe(input) {
  validateScenario(input);
  check(input.epochDays === 0 && input.days <= MAX_DAYS && input.commands.length <= 1, 'Expected a bounded J2000 research recipe');
  const c = input.commands[0];
  check(!c || (c.day === 0 && c.body === 'Jupiter' && c.op === 'mass' && number(c.factor, 0.9, 1.1)),
    'Research supports one Jupiter mass multiplier between 0.9 and 1.1');
  return input;
}
export function perturbResearch(input, factor) {
  boundedRecipe(input);
  check(number(factor, 0.9, 1.1), 'Factor: 0.9–1.1');
  return { ...input, commands: [{ day: 0, body: 'Jupiter', op: 'mass', factor }] };
}

function endpoint(input, refine) {
  const sim = replayScenario(input, input.days, { refine });
  const orbit = sim.osculating(sim.index.get('Earth'));
  return { pos: orbit && sim.alive[0] ? orbit.r.map(x => x * AU_KM) : null, collisions: sim.events.length };
}
function measure(base, changed) {
  const delta = base.pos && changed.pos ? changed.pos.map((v, i) => v - base.pos[i]) : null;
  return { deltaKm: delta, separationKm: delta ? Math.hypot(...delta) : null, collisions: changed.collisions + base.collisions };
}
export function compareResearch(input) {
  boundedRecipe(input);
  const base = forkResearch(input.days);
  const coarse = measure(endpoint(base, false), endpoint(input, false));
  const fine = measure(endpoint(base, true), endpoint(input, true));
  const sensitivityKm = coarse.deltaKm && fine.deltaKm ? Math.hypot(...coarse.deltaKm.map((v, i) => v - fine.deltaKm[i])) : null;
  return { input, coarse, fine, sensitivityKm, stepsPerDay: [256, 512] };
}

export function validateSweep(options = {}) {
  check(shape(options, ['days', 'minFactor', 'maxFactor', 'trials', 'thresholdKm']), 'Unknown sweep options');
  const { days = 30, minFactor = 0.9, maxFactor = 1.1, trials = 5, thresholdKm = 1 } = options;
  forkResearch(days);
  check(number(minFactor, 0.9, 1.1) && number(maxFactor, minFactor, 1.1), 'Use ordered mass factors in 0.9–1.1');
  check(Number.isInteger(trials) && number(trials, 2, MAX_TRIALS), 'Use 2–12 trials');
  check(number(thresholdKm, 0, 1e9), 'Threshold must be 0–1e9 km');
  return { days, minFactor, maxFactor, trials, thresholdKm };
}

// Fixed grid is the baseline agent policy. The null hypothesis uses an explicit ×1
// perturbation as a separate falsification run, with both time steps.
export function runResearchSweep(options, progress = () => {}) {
  const input = validateSweep(options);
  const base = forkResearch(input.days), reference = endpoint(base, false), rows = [];
  for (let i = 0; i < input.trials; i++) {
    const factor = input.minFactor + (input.maxFactor - input.minFactor) * i / (input.trials - 1);
    const recipe = perturbResearch(base, Number(factor.toPrecision(12)));
    rows.push({ recipe, ...measure(reference, endpoint(recipe, false)) });
    progress(i + 1, input.trials + 2);
  }
  const eligible = rows.filter(row => row.separationKm !== null && row.collisions === 0);
  const best = eligible.reduce((a,b) => !a || b.separationKm > a.separationKm ? b : a, null);
  const control = compareResearch(perturbResearch(base, 1));
  progress(input.trials + 1, input.trials + 2);
  const replay = best ? compareResearch(best.recipe) : null;
  progress(input.trials + 2, input.trials + 2);
  const nullPass = control.fine.separationKm === 0 && control.coarse.separationKm === 0 && control.fine.collisions === 0;
  // A step-halving sensitivity is an indicator, not a rigorous error bound.
  const survives = nullPass && replay && replay.fine.collisions === 0 && replay.fine.separationKm !== null &&
    replay.sensitivityKm !== null && replay.fine.separationKm > input.thresholdKm &&
    replay.fine.separationKm > 10 * replay.sensitivityKm;
  return { version: 1, policy: 'uniform-grid-max-endpoint-separation', units: 'km (heliocentric ecliptic)', input,
    stepsPerDay: [256,512], recipes: rows, best: replay, falsification: control,
    verdict: survives ? 'resolved-candidate' : 'hypothesis-not-supported', nullPass };
}
