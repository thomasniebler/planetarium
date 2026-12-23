// Genesis is a fictional, bounded stochastic thought experiment, not an evolution forecast.
export const GENESIS_VERSION = 1, STEP_MYR = 10, END_MYR = 5000;
export const STAGES = Object.freeze(['Sterile', 'Microbial', 'Complex life', 'Technological', 'Spacefaring']);
export const GENESIS_DEFAULT = Object.freeze({ version: GENESIS_VERSION, seed: 42, habitability: 40, after: 85, hazard: 35, interventionMyr: 1500 });
const advancement = [0.12, 0.045, 0.022, 0.065];

export function genesisRecipe(value) {
  if (value?.version !== GENESIS_VERSION) throw new RangeError('Unsupported Genesis recipe version');
  const bound = (key, min, max, step = 1) => {
    const n = value[key];
    if (!Number.isInteger(n) || n < min || n > max || n % step !== 0) throw new RangeError('Invalid Genesis ' + key);
    return n;
  };
  return { version: GENESIS_VERSION, seed: bound('seed', 0, 0xffffffff), habitability: bound('habitability', 0, 100),
    after: bound('after', 0, 100), hazard: bound('hazard', 0, 100), interventionMyr: bound('interventionMyr', 0, END_MYR, STEP_MYR) };
}

// Mulberry32. Every epoch consumes exactly three draws, independently of life stage and intervention.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function advance(stage, quality, strike, severity, roll) {
  // A severe impact can erase a milestone, or sterilize a weak biosphere.
  // An impact which actually causes a loss takes precedence over an advance.
  if (strike && stage > 0 && severity > 0.45 + quality * 0.35) {
    return { stage: severity > 0.95 - (1 - quality) * 0.10 ? 0 : stage - 1, event: 'setback' };
  }
  if (stage < STAGES.length - 1 && roll < advancement[stage] * quality ** 2) return { stage: stage + 1, event: 'advance' };
  return { stage, event: null };
}

export function simulateGenesis(input = GENESIS_DEFAULT) {
  const recipe = genesisRecipe(input), rng = random(recipe.seed), hazard = recipe.hazard / 100;
  const baseline = [{ myr: 0, stage: 0, event: null }], fork = [{ myr: 0, stage: 0, event: null }];
  for (let myr = STEP_MYR; myr <= END_MYR; myr += STEP_MYR) {
    const strike = rng() < 0.005 + 0.09 * hazard, severity = rng(), roll = rng();
    const before = recipe.habitability / 100, changed = myr - STEP_MYR >= recipe.interventionMyr ? recipe.after / 100 : before;
    baseline.push({ myr, ...advance(baseline.at(-1).stage, before, strike, severity, roll) });
    fork.push({ myr, ...advance(fork.at(-1).stage, changed, strike, severity, roll) });
  }
  return { recipe, stepMyr: STEP_MYR, endMyr: END_MYR, baseline, fork };
}

export function genesisAt(run, myr) {
  if (!Number.isInteger(myr) || myr < 0 || myr > END_MYR || myr % STEP_MYR) throw new RangeError('Invalid Genesis time');
  const index = myr / STEP_MYR;
  const view = points => {
    const past = points.slice(0, index + 1);
    return { stage: past.at(-1).stage, setbacks: past.filter(p => p.event === 'setback').length,
      firstSpaceMyr: past.find(p => p.stage === STAGES.length - 1)?.myr ?? null, events: past.filter(p => p.event) };
  };
  return { myr, baseline: view(run.baseline), fork: view(run.fork) };
}
