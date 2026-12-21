import test from 'node:test';
import assert from 'node:assert/strict';
import { civilizations, observe, routeMessages } from '../src/galaxy/civilizations.js';

const sites = ['A', 'B', 'C', 'D'].map((id, x) => ({ id, xyz: [x, 0, 0] }));

test('fixed seeds replay, no births means no signals, a probe can outlive its sender', () => {
  const local = sites.slice(0, 2);
  assert.deepEqual(civilizations(local, { birthChance: 0, expansionChance: 1 }), []);
  const options = { seed: 1, birthWindow: 0, expansionChance: 1 };
  const history = civilizations(local, options);
  assert.deepEqual(civilizations(local, options), history);
  assert.equal(history[0].died, 2);
  assert.equal(history[1].from, 'A');
  assert.equal(history[1].born, 10);
  assert.equal(civilizations(local, { ...options, range: 0.9 }).length, 1);
  assert.throws(() => civilizations(local, { speed: 1.5 }), RangeError);
});

test('Earth receives a finite signal after extinction and learns only what arrived', () => {
  const history = civilizations([sites[3]], { birthWindow: 0, birthChance: 1 });
  assert.equal(history[0].died, 2);
  assert.deepEqual(observe(history, 2.99), []);
  const first = { id: 'D', at: 3, event: 'signal' };
  assert.deepEqual(observe(history, 3), [first]);
  assert.deepEqual(observe(history, 5), [first, { id: 'D', at: 5, event: 'silence' }]);
  assert.deepEqual(observe(history, 1, sites[2].xyz), [{ ...first, at: 1 }]);
});

const input = {
  sites, until: 20, capacity: 1,
  messages: [{ id: 'm', from: 'A', to: 'D', at: 1 }],
  contacts: [
    { at: 1, node: 'A', peers: ['B', 'C'] },
    { at: 2, node: 'B', peers: ['D'] },
    { at: 3, node: 'C', peers: ['D'] },
    { at: 10, node: 'A', peers: ['D'] },
  ],
};

test('relay and direct share a contact plan, duplicates are counted once at the destination', () => {
  const relay = routeMessages(input);
  assert.deepEqual(relay.deliveries, [{ id: 'm', at: 4, age: 3 }]);
  assert.equal(relay.duplicates, 1);
  assert.deepEqual(routeMessages(input, false).deliveries, [{ id: 'm', at: 13, age: 12 }]);
  assert.deepEqual(routeMessages({ ...input, until: 3.99 }).deliveries, []);
});

test('a disconnected probe cannot exploit a future contact at the source', () => {
  const contacts = [input.contacts[0], input.contacts[3]];
  const relay = routeMessages({ ...input, contacts });
  assert.equal(relay.queued, 2);
  assert.equal(relay.deliveries.length, 0);
  assert.equal(routeMessages({ ...input, contacts }, false).deliveries.length, 1);
});

test('full queues drop new arrivals, and contact windows before reception are missed', () => {
  const messages = [...input.messages, { ...input.messages[0], id: 'later' }];
  const contacts = [input.contacts[0], { at: 1.9, node: 'B', peers: ['D'] }];
  const result = routeMessages({ ...input, messages, contacts });
  assert.equal(result.peakBuffer, 1);
  assert.equal(result.dropped, 1);
  assert.deepEqual(result.deliveries, []);
  assert.throws(() => routeMessages({ ...input, capacity: 0 }), RangeError);
});

test('the catalogue demo keeps future signals hidden and compares the same relay schedule', async () => {
  const { localSites, relayDemo } = await import('../src/galaxy/local-signals.js');
  const { readFileSync } = await import('node:fs');
  const read = file => readFileSync(new URL('../public/sky/' + file, import.meta.url));
  const meta = JSON.parse(read('sky.json')), bytes = read('stars.bin');
  const sites = localSites(meta, new Float32Array(bytes.buffer, bytes.byteOffset, 3 * meta.stars.n));
  const history = civilizations(sites, { seed: 2026 });
  assert.equal(observe(history, 15).length, 0);
  assert.deepEqual(observe(history, 16).map(e => e.id), ['Wolf 359']);
  const { direct, relayed } = relayDemo(sites);
  assert.equal(direct.deliveries[0].age.toFixed(2), '24.23');
  assert.equal(relayed.deliveries[0].age.toFixed(2), '7.32');
});
