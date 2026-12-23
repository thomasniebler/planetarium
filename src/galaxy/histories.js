// Other histories of the Earth (F3 of docs/fifth-axis.md). All invented: the dice of Genesis (genesis.js) decide what
// lives when, and the names and looks are ours. No drawing and no page in here.
//
// Every history is one Genesis recipe with the same seed. A neighbour differs from home only by its intervention: from
// the fork on the planet is more or less habitable. The draws stay the same, so up to the fork both are the same history,
// not two similar ones. The epoch is the age of the Earth in millions of years, and has nothing to do with the date of the
// simulation: the planets stay where they are today.
import { simulateGenesis, genesisAt, GENESIS_VERSION, STEP_MYR, END_MYR, STAGES } from './genesis.js';
import { digest, freeze, RealityNavigation } from './reality.js';

export { STEP_MYR, END_MYR };
export const NOW_MYR = 4540;      // the age of the Earth, on the grid of Genesis
// Picked from some hundred million seeds because its undisturbed history resembles ours: life after 500 Myr, animals after
// 4,010 (really about 4,000), technology after 4,510 (30 million years early, or five minutes ago, as geology goes).
const BASE = { version: GENESIS_VERSION, seed: 455083, habitability: 25, hazard: 5 };

// fork: Myr. after: habitability from then on. see: where to look first, if today there is nothing to see yet. look: see src/solar/history-view.js
export const HISTORIES = freeze([
  { id: 'home', name: 'Our own history', color: '#ffffff', fork: null, after: BASE.habitability,
    what: 'The Earth as you know it.', cause: 'It ends today. What comes next is not known here.' },
  { id: 'elder', name: 'The early ones', color: '#ffc94d', fork: 2100, after: 95,
    what: 'Somebody was here first', cause: 'Oxygen comes early and life never looks back.' },
  { id: 'purple', name: 'The purple Earth', color: '#d86bff', fork: 2100, after: 10,
    what: 'Purple seas, no plants, no animals', cause: 'Oxygen never comes. Microbes that live on green light, and so look purple, keep the sea.' },
  { id: 'snow', name: 'The endless winter', color: '#7fd8ff', fork: 3890, after: 0,
    what: 'Ice down to the equator', cause: 'The snowball Earth never thaws.' },
  { id: 'saur', name: 'The asteroid missed', color: '#5dff8f', fork: 4470, after: 100,
    what: 'Dinosaurs with a space programme', cause: 'It was close. Nobody down there noticed, and lunch went on.' },
  { id: 'garden', name: 'The long summer', color: '#ff9a5d', fork: NOW_MYR, after: 100, see: 4700,
    what: 'A garden with a ring round it', cause: 'From today on, everybody is sensible. (Invented, as mentioned.)' },
  { id: 'last', name: 'The last light', color: '#ff5d6e', fork: NOW_MYR, after: 0, see: 4600,
    what: 'The cities go dark, one by one', cause: 'From today on, nobody is.' },
]);
const byId = new Map(HISTORIES.map((h) => [h.id, h]));
export const historyOf = (id) => { const h = byId.get(id); if (!h) throw new RangeError(`No such history: ${[...byId.keys()].join(', ')}`); return h; };
export const lastEpoch = (id) => (historyOf(id).fork === null ? NOW_MYR : END_MYR);
// to the grid, and to what this history knows
export const epochIn = (id, myr) => Math.max(0, Math.min(lastEpoch(id), Math.round((Number.isFinite(myr) ? myr : NOW_MYR) / STEP_MYR) * STEP_MYR));

// the age to begin with, coming from `myr`
export const firstLook = (id, myr) => (myr === NOW_MYR && historyOf(id).see) || epochIn(id, myr);

// the age a script lands at that names no age: today at home, where one is in the history one is in, else a good first look
export const ageFor = (id, cur, myr) => (id === 'home' ? NOW_MYR : id === cur ? myr : firstLook(id, myr));

export const recipeOf = (h) => ({ ...BASE, after: h.after, interventionMyr: h.fork ?? END_MYR });
const runs = new Map();   // seven short lists, worked out when first asked for
const runOf = (id) => { if (!runs.has(id)) runs.set(id, simulateGenesis(recipeOf(historyOf(id)))); return runs.get(id); };

function checkEpoch(id, myr) {
  if (!Number.isInteger(myr) || myr % STEP_MYR || myr < 0 || myr > lastEpoch(id)) throw new RangeError(`${historyOf(id).name} covers 0 to ${lastEpoch(id)} Myr, in steps of ${STEP_MYR}`);
}
// What there is at that age: { stage, stageName, events, shared }. shared: before the fork, where it still is our own past
export function historyAt(id, myr) {
  checkEpoch(id, myr);
  const h = historyOf(id), { fork } = genesisAt(runOf(id), myr);
  return { id, myr, stage: fork.stage, stageName: STAGES[fork.stage], events: fork.events, shared: h.fork !== null && myr <= h.fork };
}
// all events of a history as far as it goes: [{ myr, stage, event }]
export const eventsOf = (id) => historyAt(id, lastEpoch(id)).events;

// ---- addresses ---------------------------------------------------------------------------------------------------------
// The same interface as RealityRegistry, so that RealityNavigation works with it, for the one model its scenario adapter
// does not cover. Lineage (parent) and links (ways) are separate: the ways go in circles, the lineage cannot.
export class HistoryRegistry {
  #nodes = new Map(); #links = new Map();
  static async create() {
    const r = new HistoryRegistry(); let home = null;
    for (const h of HISTORIES) {
      const recipe = { schemaVersion: 1, modelVersion: `genesis-v${GENESIS_VERSION}`, world: 'Earth', genesis: recipeOf(h),
        parent: home && { realityId: home, epochMyr: h.fork } };
      const id = await digest('history:', recipe);
      r.#nodes.set(id, freeze({ id, history: h.id, recipe })); home ??= id;
    }
    for (const a of HISTORIES) for (const b of HISTORIES) if (a !== b) r.#links.set(chartOf(a.id, b.id), freeze({ chartId: chartOf(a.id, b.id), from: r.idOf(a.id), to: r.idOf(b.id), mappingVersion: 1 }));
    return r;
  }
  get size() { return this.#nodes.size; }
  idOf(history) { for (const n of this.#nodes.values()) if (n.history === history) return n.id; throw new RangeError('Unknown history'); }
  get(id) { const n = this.#nodes.get(id); if (!n) throw new RangeError('Unknown reality'); return n; }
  // whose history that is at that age: before the fork the parent's
  resolve(id, epochMyr) {
    const n = this.get(id); checkEpoch(n.history, epochMyr);
    return n.recipe.parent && epochMyr <= n.recipe.parent.epochMyr ? this.get(n.recipe.parent.realityId) : n;
  }
  address({ realityId, epochMyr, body, ...more }) {
    if (Object.keys(more).length || body !== 'Earth') throw new RangeError('Invalid address');
    this.resolve(realityId, epochMyr);
    return freeze({ realityId, epochMyr, body });
  }
  // same place, same age. An age the other history does not know is refused, not rounded
  preview(address, chartId, alpha) {
    const source = this.address(address), l = this.#links.get(chartId);
    if (!l || l.from !== source.realityId || !(alpha >= 0 && alpha <= 1)) throw new RangeError('Invalid way');
    return freeze({ source, target: this.address({ ...source, realityId: l.to }), chartId, alpha, station: alpha < 0.5 ? 0 : 1 });
  }
}
export const chartOf = (from, to) => `earth.${from}-${to}`;
export async function openHistories() {
  const registry = await HistoryRegistry.create();
  return { registry, nav: navigationAt(registry, 'home', NOW_MYR) };
}
export const navigationAt = (registry, id, epochMyr) => new RealityNavigation(registry, { realityId: registry.idOf(id), epochMyr, body: 'Earth' });

// ---- what it looks like, as numbers from 0 to 1 --------------------------------------------------------------------------
const clamp = (x) => Math.max(0, Math.min(1, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const SLOW = 40; // Myr a change takes to show, so that the slider does not flicker. The dice themselves change at once.
// how much of stage n or more there is, softened after each event
function reached(events, n, myr) {
  let v = 0, before = 0, at = -Infinity;
  for (const e of events) { const to = e.stage >= n ? 1 : 0; if (to !== v) { before = v; v = to; at = e.myr; } }
  return before + (v - before) * ease(0, SLOW, myr - at + STEP_MYR);
}
// null: the Earth as the page always shows it
export function lookOf(id, myr) {
  const { events, shared } = historyAt(id, myr), h = historyOf(id);
  if (id === 'home' && myr === NOW_MYR) return null;
  const life = reached(events, 1, myr), green = reached(events, 2, myr), tech = reached(events, 3, myr), space = reached(events, 4, myr);
  const since = shared || h.fork === null ? 0 : ease(0, id === 'garden' || id === 'last' ? 120 : 60, myr - h.fork);   // how far it has gone its own way
  const kind = since > 0 ? id : 'home', fallen = events.some((e, i) => e.event === 'setback' && events[i - 1].stage === 4);
  return {
    kind, since,
    molten: 1 - ease(60, 420, myr),                                    // the young Earth
    life, green, tech, space,
    ruins: fallen ? 1 - space : 0,                                     // there was a ring once
    ice: kind === 'snow' ? since : 0,
    dry: kind === 'last' ? since * (1 - 0.35 * tech) : 0,
  };
}
