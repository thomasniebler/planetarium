// A deliberately small photometry experiment. All stars have calibrated unit flux.
// The transit is trapezoidal, with Gaussian measurement noise and optional gaps.
const rng = seed => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return (seed + 0.5) / 4294967296;
};
export const transitShape = (day, period, epoch, duration = 0.5) => {
  const phase = ((day - epoch) % period + 1.5 * period) % period - 0.5 * period;
  return Math.max(0, Math.min(1, (duration / 2 - Math.abs(phase)) / (duration * 0.18)));
};

export function makeTransitChallenge(seed, gapped = false) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seed must be an unsigned 32-bit integer');
  const random = rng(seed);
  const period = gapped ? (random() < 0.5 ? 4 : 8) : [2.5, 3.5, 4, 5.5, 6][Math.floor(random() * 5)];
  const epoch = gapped ? 1 : [0.75, 1, 1.25][Math.floor(random() * 3)];
  const depth = 0.008 + 0.004 * random(), sigma = 0.0015, duration = 0.5;
  const samples = [];
  for (let i = 0; i <= 192; i++) {
    const day = i / 8;
    if (gapped && Math.min(Math.abs(day - 1), Math.abs(day - 9)) > 1) continue;
    const noise = sigma * Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
    samples.push({ day, flux: 1 - depth * transitShape(day, period, epoch, duration) + noise });
  }
  return { seed, gapped, duration, sigma, samples, truth: { period, epoch, depth } };
}

export function fitTransit(challenge, period, epoch) {
  if (!Number.isFinite(period) || period < 1 || period > 12 || !Number.isFinite(epoch) || epoch < 0 || epoch > 12)
    throw new RangeError('Period and epoch must be in the allowed range');
  const { samples, duration, sigma } = challenge;
  const shape = samples.map(p => transitShape(p.day, period, epoch, duration));
  const sum = shape.reduce((a, s, i) => a + s * (1 - samples[i].flux), 0);
  const sq = shape.reduce((a, s) => a + s * s, 0);
  const depth = sq ? Math.min(0.05, Math.max(0, sum / sq)) : 0;
  const chi2 = samples.reduce((a, p, i) => a + ((p.flux - 1 + depth * shape[i]) / sigma) ** 2, 0);
  return { period, epoch, depth, chi2, radiusRatio: Math.sqrt(depth) };
}

// Discrete scan of the same model the player can choose. Keep one phase per period.
export function scanPeriods(challenge) {
  const fits = [];
  for (let step = 4; step <= 48; step++) {
    const period = step / 4;
    let best;
    for (let i = 0; i < period * 4; i++) {
      const fit = fitTransit(challenge, period, i / 4);
      if (!best || fit.chi2 < best.chi2) best = fit;
    }
    fits.push(best);
  }
  return fits.sort((a, b) => a.chi2 - b.chi2);
}
