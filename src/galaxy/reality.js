/** F0: immutable, local reality graph. Only the bounded Solar scenario adapter
 * is supported; no renderer, network, persistent state or physical 5D metric. */
import { BODIES } from '../bodies.js';
import { validateScenario, replayScenario, snapshot } from '../solar/scenario.js';

export const REALITY_LIMITS = Object.freeze({ realities: 128, depth: 16, links: 256 });
const MODEL = 'solar-scenario-v1';
const GENERATOR = 'solar-catalogue-v1';
const names = new Set(BODIES.filter(b => !b.guest).map(b => b.name));
const check = (ok, message) => { if (!ok) throw new RangeError(message); };
const integer = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const fields = (o, keys) => check(o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k)), 'Invalid fields: ' + keys.join(', '));
export const freeze = o => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    for (const v of Object.values(o)) freeze(v);
    Object.freeze(o);
  }
  return o;
};
// Only called on validated JSON structures. Array order is significant.
const canonical = o => Array.isArray(o) ? '[' + o.map(canonical).join(',') + ']' :
  o && typeof o === 'object' ? '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canonical(o[k])).join(',') + '}' :
  JSON.stringify(o);
export async function digest(prefix, value) {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)));
  return prefix + Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
}
function vector(v) {
  return Array.isArray(v) && v.length === 3 && [...v].every(n => Number.isFinite(n) && Math.abs(n) <= 1e6);
}
function immutableScenario(s) {
  validateScenario(s);
  // Copy only the supported fields, not arbitrary enumerable extensions.
  return freeze({ version: 1, epochDays: s.epochDays || 0, days: s.days, commands: s.commands.map(c =>
    c.op === 'mass' ? { day: c.day || 0, op: c.op, body: c.body, factor: c.factor || 0 } :
      { day: c.day || 0, op: c.op, body: c.body, deltaKmS: [...c.deltaKmS].map(n => n || 0) }) });
}

// Registry insertion is append-only. A child must reference an already-known
// immutable parent, so even concurrent additions cannot introduce lineage cycles.
export class RealityRegistry {
  #nodes = new Map();
  #links = new Map();
  get size() { return this.#nodes.size; }
  get(id) {
    const node = this.#nodes.get(id);
    check(node, 'Unknown reality');
    return node;
  }
  async #insert(recipe, scenario, depth) {
    const id = await digest('reality:', recipe);
    const existing = this.#nodes.get(id);
    if (existing) return existing;
    check(this.size < REALITY_LIMITS.realities, 'Reality budget exceeded');
    const node = freeze({ id, recipe, scenario, depth });
    this.#nodes.set(id, node);
    return node;
  }
  async root(input) {
    fields(input, ['schemaVersion', 'generatorVersion', 'modelVersion', 'seed', 'scenario']);
    check(input.schemaVersion === 1 && input.generatorVersion === GENERATOR && input.modelVersion === MODEL, 'Unsupported reality version');
    check(typeof input.seed === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(input.seed), 'Invalid seed');
    const scenario = immutableScenario(input.scenario);
    const recipe = freeze({ schemaVersion: 1, generatorVersion: GENERATOR, modelVersion: MODEL,
      seed: input.seed, parent: null, epochDays: scenario.epochDays, days: scenario.days, events: scenario.commands });
    return this.#insert(recipe, scenario, 0);
  }
  // At forkDay the parent's commands have already run. Child commands at that
  // day execute afterward. Parent commands later than forkDay are NOT inherited.
  async fork(parentId, forkDay, commands) {
    const parent = this.resolve(parentId, forkDay);
    check(parent.depth < REALITY_LIMITS.depth, 'Lineage depth exceeded');
    check(Array.isArray(commands) && commands.length <= 64, 'Too many events');
    const day = forkDay - parent.scenario.epochDays;
    const local = immutableScenario({ version: 1, epochDays: parent.scenario.epochDays,
      days: parent.scenario.days, commands });
    check(local.commands.every(c => c.day >= day), 'Event before fork');
    const scenario = immutableScenario({ ...local, commands: [...parent.scenario.commands.filter(c => c.day <= day), ...local.commands] });
    // This is a content address of a logical replay boundary, NOT a hash of the
    // materialized physics checkpoint. Materialization remains explicit.
    const checkpoint = await digest('checkpoint:', { realityId: parent.id, epochDays: forkDay });
    const recipe = freeze({ ...parent.recipe, parent: { realityId: parent.id, epochDays: forkDay, checkpoint }, events: local.commands });
    return this.#insert(recipe, scenario, parent.depth + 1);
  }
  resolve(id, epochDays) {
    let n = this.get(id);
    check(integer(epochDays, n.scenario.epochDays, n.scenario.epochDays + n.scenario.days), 'Epoch outside reality domain');
    // Pre-fork history is the ancestor's immutable recipe. Bounded by depth.
    while (n.recipe.parent && epochDays < n.recipe.parent.epochDays) n = this.get(n.recipe.parent.realityId);
    return n;
  }
  address(input) {
    fields(input, ['realityId', 'epochDays', 'spatial']);
    this.resolve(input.realityId, input.epochDays);
    const s = input.spatial;
    if (s?.frame === 'solar-ecliptic-au') {
      fields(s, ['frame', 'xyzAU']);
      check(vector(s.xyzAU), 'Invalid ecliptic position');
      return freeze({ realityId: input.realityId, epochDays: input.epochDays || 0, spatial: { frame: s.frame, xyzAU: [...s.xyzAU].map(n => n || 0) } });
    }
    fields(s, ['frame', 'body', 'offsetAU']);
    check(s.frame === 'solar-body-au' && names.has(s.body) && vector(s.offsetAU), 'Invalid body anchor');
    return freeze({ realityId: input.realityId, epochDays: input.epochDays || 0, spatial: { frame: s.frame, body: s.body, offsetAU: [...s.offsetAU].map(n => n || 0) } });
  }
  // Explicit bounded replay; only this method performs N-body integration.
  // The returned physics state belongs to the caller, not to the registry.
  materialize(input) {
    const a = this.address(input);
    const node = this.resolve(a.realityId, a.epochDays);
    const sim = replayScenario(node.scenario, a.epochDays - node.scenario.epochDays);
    if (a.spatial.frame === 'solar-body-au') check(sim.alive[sim.index.get(a.spatial.body)], 'Destination anchor absent');
    return snapshot(sim);
  }
  // Directed links may form cycles. They carry a local chart coordinate; the
  // only supported mapping is same frame/anchor and epoch. No automatic fallback.
  link(input) {
    fields(input, ['chartId', 'from', 'to', 'mappingVersion']);
    check(typeof input.chartId === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(input.chartId), 'Invalid chart');
    check(input.from !== input.to && input.mappingVersion === 1, 'Invalid mapping');
    const from = this.get(input.from), to = this.get(input.to);
    check(Math.max(from.scenario.epochDays, to.scenario.epochDays) <=
      Math.min(from.scenario.epochDays + from.scenario.days, to.scenario.epochDays + to.scenario.days), 'No shared epoch');
    check(!this.#links.has(input.chartId) && this.#links.size < REALITY_LIMITS.links, 'Chart exists or link budget exceeded');
    const link = freeze({ chartId: input.chartId, from: input.from, to: input.to, mappingVersion: 1 });
    this.#links.set(link.chartId, link);
    return link;
  }
  preview(address, chartId, alpha) {
    const a = this.address(address), l = this.#links.get(chartId);
    check(l && l.from === a.realityId && Number.isFinite(alpha) && alpha >= 0 && alpha <= 1, 'Invalid lateral cursor');
    const target = this.address({ ...a, realityId: l.to });
    // Two canonical endpoints in F0 (continuous visual cursor only).
    return freeze({ source: a, target, chartId, alpha, station: alpha < 0.5 ? 0 : 1 });
  }
}

// Session-only navigation transaction. The caller integrates actual scene
// preparation, validates anchor presence (materialize) and commits only when
// ready. Tokens prevent stale async previews committing after cancellation.
export class RealityNavigation {
  #registry; #current; #pending = null; #previous = null; #serial = 0;
  #instanceId = globalThis.crypto.randomUUID();
  constructor(registry, address) {
    this.#registry = registry;
    this.#current = registry.address(address);
  }
  get current() { return this.#current; }
  get instanceId() { return this.#instanceId; }
  begin(chartId, alpha) {
    const preview = this.#registry.preview(this.#current, chartId, alpha);
    this.#pending = freeze({ ...preview, token: ++this.#serial });
    return this.#pending;
  }
  cancel() { this.#pending = null; return this.#current; }
  commit(token) {
    check(this.#pending && this.#pending.token === token, 'Stale or absent navigation');
    const plan = this.#pending;
    this.#pending = null;
    if (plan.station === 1) {
      this.#previous = this.#current;
      this.#current = plan.target;
    }
    return this.#current;
  }
  back() {
    this.cancel();
    if (this.#previous) {
      this.#current = this.#previous;
      this.#previous = null;
    }
    return this.#current;
  }
}
