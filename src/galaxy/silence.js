// A civilization falls silent: what is to be seen in a year, at the source and from the Earth. No clock, no page.
// Both views come from one history (civilizations.js). The Earth's goes through observe() first, and nothing that has
// not been received leaves this file: whoever draws, writes a label or answers a script cannot give it away.
import { civilizations, observe } from './civilizations.js';

export const SEED = 2026, OPENS_AT = 12, LAST_YEAR = 60;
export const VIEWS = { source: 'What has happened', earth: 'What Earth has received' };
const YEAR = (y) => y.toFixed(2), length = (v) => Math.hypot(...v);

export function silenceStory(sites, seed = SEED) {
  return { seed, sites, places: new Map(sites.map((s) => [s.id, s.xyz])), history: civilizations(sites, { seed }) };
}

// The year's picture. lead, trail: how far the first and the last signal have come, in light-years (trail 0: still sending)
export function pictureAt(story, year, view = 'source') {
  if (!Object.hasOwn(VIEWS, view)) throw new RangeError(`view must be one of ${Object.keys(VIEWS).join(', ')}`);
  if (!(Number.isFinite(year) && year >= 0 && year <= LAST_YEAR)) throw new RangeError(`year must be from 0 to ${LAST_YEAR}`);
  const { history, places } = story, received = observe(history, year);
  const heard = new Map();      // what the Earth knows of a star: nothing but the two edges, and how far away it is
  for (const e of received) heard.set(e.id, { ...heard.get(e.id), [e.event]: e.at });
  const hearing = [...heard].filter(([, h]) => h.silence === undefined).map(([id]) => id);
  if (view === 'earth') {
    const settlements = [...heard].map(([id, h]) => {
      const xyz = places.get(id), way = length(xyz);
      return { id, xyz, since: h.signal, silent: h.silence ?? null, lead: year - (h.signal - way), trail: h.silence === undefined ? 0 : year - (h.silence - way) };
    });
    return { year, view, settlements, probes: [], hearing, events: received };      // (a probe sends nothing, so nobody here knows of it)
  }
  const born = history.filter((h) => h.born <= year), events = [];
  const settlements = born.map(({ id, xyz, born: since, died, from }) => {
    const silent = died <= year ? died : null;
    events.push({ id, at: since, event: 'signal', ...(from && { from }) });
    if (silent !== null) events.push({ id, at: died, event: 'silence' });
    return { id, xyz, since, silent, lead: year - since, trail: silent === null ? 0 : year - died };
  });
  // the model keeps only probes that found an empty star; each set out when its sender began. Where one is bound for stays untold until it is there
  const probes = history.filter((h) => h.from).flatMap((h) => {
    const start = history.find((s) => s.id === h.from), { born: set } = start;
    if (set > year) return [];
    events.push({ id: h.from, at: set, event: 'probe' });
    const done = h.born <= year, f = done ? 1 : (year - set) / (h.born - set);
    return [{ from: h.from, to: done ? h.id : null, a: start.xyz, b: start.xyz.map((x, k) => x + (h.xyz[k] - x) * f), since: set, arrived: done ? h.born : null }];
  });
  return { year, view, settlements, probes, hearing, events: events.sort((a, b) => a.at - b.at) };
}

// one sentence for the year
export function sentence(story, picture) {
  const { year, view, settlements, probes, hearing } = picture;
  if (view === 'earth') {
    if (!settlements.length) return 'Earth has received nothing yet. Whatever has happened out there, its signals are still on their way.';
    if (hearing.length) return `Earth is receiving ${hearing.join(' and ')}. Whether anybody there is still sending, it cannot know.`;
    const last = settlements.reduce((a, b) => (b.silent > a.silent ? b : a));
    return `Earth last heard ${last.id}, until year ${YEAR(last.silent)}. Silence does not say what became of them.`;
  }
  const arrives = (s) => s.since + length(s.xyz), unheard = settlements.filter((s) => arrives(s) > year).sort((a, b) => arrives(a) - arrives(b));
  const gone = unheard.find((s) => s.silent !== null), late = settlements.find((s) => s.silent !== null && hearing.includes(s.id));
  if (gone) return `${gone.id} has been silent since year ${YEAR(gone.silent)}, but on Earth it is still unknown: its first signal has to cross ${length(gone.xyz).toFixed(1)} light-years and arrives in year ${YEAR(arrives(gone))}.`;
  if (late) return `Earth is hearing ${late.id} now. It has been silent since year ${YEAR(late.silent)}.`;
  if (unheard.length) return `${unheard[0].id} is sending. On Earth nobody knows yet: the signal arrives in year ${YEAR(arrives(unheard[0]))}.`;
  if (!settlements.length) return 'Nobody is sending yet.';
  return probes.some((p) => !p.arrived) ? `All are silent. A probe from ${probes.find((p) => !p.arrived).from} flies on, at a tenth of the speed of light.` : 'All are silent, and Earth has heard them all.';
}

export function eventText(e, view) {
  if (e.event === 'probe') return `${e.id} sends out a probe`;
  if (view === 'earth') return e.event === 'signal' ? `First signal from ${e.id}` : `${e.id} is no longer heard`;
  return e.event === 'silence' ? `${e.id} falls silent` : e.from ? `The probe from ${e.from} settles ${e.id}` : `${e.id} begins to send`;
}
