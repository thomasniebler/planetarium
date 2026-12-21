// Fixed positions in light-years, one shared inertial clock in years. No render loop.
import { rng } from './units.js';

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const point = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const time = t => Number.isFinite(t) && t >= 0;
const chance = p => time(p) && p <= 1;

function positions(sites) {
  const pos = new Map();
  for (const { id, xyz } of sites) {
    if (typeof id !== 'string' || !id || pos.has(id) || !point(xyz)) throw new RangeError('Invalid or duplicate site');
    pos.set(id, xyz);
  }
  return pos;
}

// Each site gets one independent birth opportunity. First arrival wins permanently.
// Each new settlement can launch one autonomous probe at birth, even if it dies in transit.
export function civilizations(sites, {
  seed = 2011, birthChance = 0.25, birthWindow = 20, lifetime = 2,
  expansionChance = 0.5, speed = 0.1, range = 10,
} = {}) {
  if (!Number.isInteger(seed) || seed < 1 || seed > 0xffffffff ||
      !chance(birthChance) || !time(birthWindow) || !time(lifetime) || lifetime === 0 ||
      !chance(expansionChance) || !chance(speed) || speed === 0 || !time(range)) {
    throw new RangeError('Invalid civilization model');
  }
  const pos = positions(sites), random = rng(seed);
  const pending = [], settled = new Set(), history = [];
  for (const id of pos.keys()) {
    if (random() < birthChance) pending.push({ id, born: random() * birthWindow, root: id, from: null });
  }
  // Small local samples. Stable order breaks ties by insertion order.
  while (pending.length) {
    pending.sort((a, b) => a.born - b.born);
    const arrival = pending.shift();
    const { id, born, root } = arrival;
    if (settled.has(id)) continue;
    settled.add(id);
    history.push({ ...arrival, xyz: [...pos.get(id)], died: born + lifetime });
    if (random() >= expansionChance) continue;
    const targets = [];
    for (const [other, xyz] of pos) {
      if (other === id) continue;
      const d = distance(xyz, pos.get(id));
      if (d > 0 && d <= range) targets.push({ id: other, born: born + d / speed, root, from: id });
    }
    if (targets.length) pending.push(targets[Math.floor(random() * targets.length)]);
  }
  return history;
}

// The observer sees only the leading and trailing edges received by the cutoff.
// Silence is not evidence that the sender is extinct.
export function observe(history, until, observer = [0, 0, 0]) {
  if (!time(until) || !point(observer)) throw new RangeError('Invalid observer or cutoff');
  const log = [];
  for (const { id, xyz, born, died } of history) {
    const delay = distance(xyz, observer);
    if (born + delay <= until) log.push({ id, at: born + delay, event: 'signal' });
    if (died + delay <= until) log.push({ id, at: died + delay, event: 'silence' });
  }
  return log.sort((a, b) => a.at - b.at);
}

// One outbound broadcast per contact slot. Forward the oldest eligible message.
// A probe only knows its own buffer, seen IDs and the peers available right now.
export function routeMessages({ sites, messages, contacts, capacity = 4, until }, relay = true) {
  if (!Number.isSafeInteger(capacity) || capacity < 1 || !time(until)) throw new RangeError('Invalid buffer or cutoff');
  const pos = positions(sites);
  const nodes = new Map(sites.map(({ id }) => [id, { queue: [], seen: new Set() }]));
  const pending = [], deliveries = [], sent = [], ids = new Set();
  let duplicates = 0, dropped = 0, peakBuffer = 0;
  for (const m of messages) {
    if (typeof m.id !== 'string' || !m.id || ids.has(m.id) || !time(m.at) ||
        !pos.has(m.from) || !pos.has(m.to) || m.from === m.to) throw new RangeError('Invalid message');
    ids.add(m.id);
    pending.push({ at: m.at, node: m.from, message: m });
  }
  for (const { at, node, peers } of contacts) {
    if (!time(at) || !pos.has(node) || !Array.isArray(peers) ||
        peers.some(id => !pos.has(id) || node === id || distance(pos.get(node), pos.get(id)) === 0)) {
      throw new RangeError('Invalid contact');
    }
    pending.push({ at, node, peers: [...new Set(peers)] });
  }
  // Enqueue arrivals before departures at equal timestamps. No access to future contacts in routing.
  while (pending.length) {
    pending.sort((a, b) => a.at - b.at || Number(!!a.peers) - Number(!!b.peers));
    const { at, node, message, peers } = pending.shift();
    if (at > until) break;
    const { queue, seen } = nodes.get(node);
    if (message) {
      if (seen.has(message.id)) { duplicates++; continue; }
      if (node === message.to) {
        deliveries.push({ id: message.id, at, age: at - message.at });
      } else {
        if (queue.length >= capacity) { dropped++; continue; }
        queue.push(message);
        peakBuffer = Math.max(peakBuffer, queue.length);
      }
      seen.add(message.id);
    } else if (peers.length) {
      const index = queue.findIndex(m => relay || peers.includes(m.to));
      if (index < 0) continue;
      const [m] = queue.splice(index, 1);
      const receivers = peers.includes(m.to) ? [m.to] : peers;
      for (const to of receivers) {
        sent.push({ id: m.id, from: node, to, at });
        pending.push({ at: at + distance(pos.get(node), pos.get(to)), node: to, message: m });
      }
    }
  }
  const queued = [...nodes.values()].reduce((sum, n) => sum + n.queue.length, 0);
  return { deliveries, sent, duplicates, dropped, peakBuffer, queued };
}
