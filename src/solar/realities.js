// Two realities in one sky: the same Solar system twice, day by day, once as it is and once with one thing changed.
// Both are replays of a recipe (scenario.js) from the same day, so tools/scenario.mjs gives the same places for the same
// day. Only the Sun, the planets and the dwarf planets are kept, not the moons. No page in here: it runs in a worker.
import { BODIES, AU_KM } from '../bodies.js';
import { replayScenario, validateScenario } from './scenario.js';

export const MAX_DAYS = 365;
// Sun first: names of the bodies in a track, in its order
export const TRACKED = BODIES.filter((b) => !b.parent && !b.guest && !b.rock).map((b) => b.name);
export const MAX_BYTES = 2 * (MAX_DAYS + 1) * TRACKED.length * 3 * Float64Array.BYTES_PER_ELEMENT;      // both tracks together

// t: the date to start from (days since J2000); a recipe starts on a whole day
export const jupiterRecipe = (t, { factor = 3, days = MAX_DAYS } = {}) => validateScenario({ version: 1, epochDays: Math.floor(t), days,
  commands: [{ day: 0, body: 'Jupiter', op: 'mass', factor }] });

// One history: AU from the Sun, ecliptic axes, [day][body][x, y, z] in one array. NaN: the body is gone.
function track(recipe, tell) {
  const pos = new Float64Array(3 * TRACKED.length * (recipe.days + 1)), index = TRACKED.map((name) => BODIES.findIndex((b) => b.name === name));
  let o = 0;
  const sim = replayScenario(recipe, recipe.days, { sample(s, day) {
    for (const i of index) for (let k = 0; k < 3; k++) pos[o++] = s.alive[i] && s.alive[0] ? s.pos[3 * i + k] - s.pos[k] : NaN;
    tell(day);
  } });
  return { pos, fell: sim.events.map((e) => ({ name: BODIES[e.dead].name, into: BODIES[e.into].name, day: Math.ceil(e.t - recipe.epochDays) })) };
}

// { recipe, days, here, there, fell }. here: nothing changed; there: with the recipe's commands; fell: who has collided there.
// progress: called with the share that is done (0 to 1)
export function makeTracks(recipe, progress = () => {}) {
  validateScenario(recipe);
  const { days } = recipe, all = 2 * (days + 1);
  const here = track({ ...recipe, commands: [] }, (day) => progress((day + 1) / all));
  const there = track(recipe, (day) => progress((days + 2 + day) / all));
  return { recipe, days, here: here.pos, there: there.pos, fell: there.fell };
}

// where body b (its place in TRACKED) is on that day, AU from the Sun, or null. gain: the way from here to there, drawn so many times as long
export function placeOn(tracks, side, b, day, gain = 1) {
  const o = 3 * (day * TRACKED.length + b), a = tracks.here, z = tracks.there, own = side === 'here';
  const out = [0, 1, 2].map((k) => (own ? a[o + k] : gain === 1 ? z[o + k] : a[o + k] + gain * (z[o + k] - a[o + k])));
  return out.every(Number.isFinite) ? out : null;
}
// how far apart the two are, km, in three dimensions and never magnified; null if one of them is gone
export function separationKm(tracks, name, day) {
  const b = TRACKED.indexOf(name), p = b < 0 ? null : placeOn(tracks, 'here', b, day), q = p && placeOn(tracks, 'there', b, day);
  return q ? Math.hypot(...p.map((x, k) => (q[k] - x) * AU_KM)) : null;
}
// the power of ten that makes the Earth's way easy to see (at most a quarter of its distance from the Sun)
export function usefulGain(tracks) {
  let far = 0; for (let day = 0; day <= tracks.days; day++) far = Math.max(far, separationKm(tracks, 'Earth', day) ?? 0);
  return far > 0 ? 10 ** Math.max(0, Math.min(3, Math.floor(Math.log10((0.25 * AU_KM) / far)))) : 1;
}
