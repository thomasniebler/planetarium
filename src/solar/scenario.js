import { BODIES, AU_KM } from '../bodies.js';
import { Sim } from '../physics.js';

function check(ok, message) {
  if (!ok) throw new RangeError(message);
}

function fields(value, keys) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)),
  'Expected exactly ' + keys.join(', '));
}

const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isInteger(value) && within(value, min, max);
const vector = (items, size, valid) => Array.isArray(items) && items.length === size && [...items].every(valid);
// The place kept for one of the belts' small bodies (the last one) is not part of it: it weighs nothing and is another one each time.
const CATALOGUE = BODIES.filter(body => !body.rock);
const names = CATALOGUE.map(body => body.name);
const arrays = ['pos', 'vel', 'baseMass', 'massMult', 'parent', 'isMoon', 'alive', 'mergedInto', 'period0', 'radius'];

// Checkpoints capture a completed integration step. Recompute the derived mass and acceleration.
export function snapshot(sim) {
  const n = names.length;
  check((sim.n === n || (sim.n === n + 1 && sim.defs[n].rock)) && names.every((name, i) => sim.defs[i].name === name), 'Unknown catalogue');
  const data = { version: 1, bodies: names.slice(), t: sim.t, gMult: sim.gMult, events: structuredClone(sim.events.filter(e => e.dead < n && e.into < n)) };
  for (const key of arrays) data[key] = Array.from(sim[key].subarray(0, n * (key === 'pos' || key === 'vel' ? 3 : 1)));
  restoreSnapshot(data); // Never export a checkpoint we cannot read back.
  return data;
}

export function restoreSnapshot(data) {
  fields(data, ['version', 'bodies', 't', 'gMult', 'events', ...arrays]);
  const n = names.length;
  check(data.version === 1 && vector(data.bodies, n, (name, i) => name === names[i]), 'Incompatible checkpoint');
  check(within(data.t, -1e9, 1e9) && within(data.gMult, -10, 1e6), 'Bad epoch or gravity');
  const sim = new Sim(CATALOGUE);
  const flag = x => x === 0 || x === 1;
  const index = x => integer(x, -1, n - 1);
  const signed = x => within(x, -1e15, 1e15);
  const validators = { pos: signed, vel: signed, alive: flag, isMoon: flag, parent: index, mergedInto: index };
  for (const key of arrays) {
    check(vector(data[key], sim[key].length, validators[key] ?? (x => within(x, 0, 1e15))), 'Bad ' + key);
    sim[key].set(data[key]);
  }
  // Sim.advance follows these chains. Every merger must terminate at a live body.
  for (let i = 0; i < n; i++) {
    if (sim.alive[i]) check(sim.mergedInto[i] === -1, 'Live merger victim');
    else if (sim.mergedInto[i] === -1) check(BODIES[i].guest, 'Missing merger target');
    else {
      let j = i;
      for (let k = 0; k < n && j >= 0 && !sim.alive[j]; k++) j = sim.mergedInto[j];
      check(j >= 0 && sim.alive[j], 'Invalid merger chain');
    }
    let j = i;
    for (let k = 0; k < n && j >= 0; k++) j = sim.parent[j];
    check(j === -1, 'Cyclic parent chain');
  }
  check(Array.isArray(data.events) && data.events.length <= 1024, 'Invalid events');
  for (const event of data.events) {
    fields(event, ['dead', 'into', 't']);
    check(integer(event.dead, 0, n - 1) && integer(event.into, 0, n - 1) &&
      event.dead !== event.into && Number.isFinite(event.t), 'Invalid collision');
    sim.events.push({ ...event });
  }
  sim.t = data.t;
  sim.gMult = data.gMult;
  sim.updateMasses();
  return sim;
}

export function validateScenario(input) {
  fields(input, ['version', 'epochDays', 'days', 'commands']);
  check(input.version === 1, 'Unsupported scenario version');
  check(integer(input.epochDays, -36525, 36525), 'Epoch must be within 36525 whole days of J2000');
  check(integer(input.days, 1, 365), 'Duration must be 1–365 whole days');
  check(Array.isArray(input.commands) && input.commands.length <= 64, 'Expected up to 64 commands');
  let previous = 0;
  for (const cmd of input.commands) {
    const mass = cmd?.op === 'mass';
    fields(cmd, ['day', 'body', 'op', mass ? 'factor' : 'deltaKmS']);
    check(integer(cmd.day, previous, input.days), 'Commands require ordered, in-range whole days');
    previous = cmd.day;
    check(BODIES.some(b => b.name === cmd.body && !b.guest && !b.rock), 'Unknown or inactive body');
    if (mass) check(within(cmd.factor, 0, 100), 'Mass factor must be 0–100');
    else check(cmd.op === 'kick' && vector(cmd.deltaKmS, 3, x => within(x, -100, 100)), 'Expected kick in km/s (±100 per axis)');
  }
  return input;
}

// Rewind by replaying the immutable recipe. Reversing the integrator cannot undo mergers.
export function replayScenario(input, untilDay = input.days, { refine = false, sample } = {}) {
  const steps = refine ? 512 : 256;
  validateScenario(input);
  check(integer(untilDay, 0, input.days), 'Invalid replay day');
  const sim = new Sim(CATALOGUE);
  sim.reset(input.epochDays);
  let next = 0;
  for (let day = 0; day <= untilDay; day++) {
    if (day > 0) for (let step = 0; step < steps; step++) sim.advance(1 / steps);
    while (input.commands[next]?.day === day) {
      const cmd = input.commands[next++];
      const i = sim.index.get(cmd.body);
      check(sim.alive[i], cmd.body + ' has already merged');
      if (cmd.op === 'mass') {
        sim.massMult[i] = cmd.factor;
        sim.updateMasses();
      } else {
        for (let k = 0; k < 3; k++) sim.vel[3 * i + k] += cmd.deltaKmS[k] * 86400 / AU_KM;
      }
    }
    sample?.(sim, day);
  }
  return sim;
}

export function scenarioLink(input, baseURL) {
  const url = new URL('./', baseURL);
  check(['http:', 'https:'].includes(url.protocol), 'Expected an HTTP(S) base URL');
  url.hash = 'scenario=' + encodeURIComponent(JSON.stringify(validateScenario(input)));
  check(url.hash.length <= 8192, 'Scenario too long for a link. Use a JSON file.');
  return url.href;
}

export function scenarioFromLink(url) {
  const { hash } = new URL(url);
  check(hash.startsWith('#scenario=') && hash.length <= 8192, 'Missing or oversized scenario');
  return validateScenario(JSON.parse(decodeURIComponent(hash.slice('#scenario='.length))));
}
