import test from 'node:test';
import assert from 'node:assert/strict';
import { createModeExits } from '../src/galaxy/mode-exits.js';

function setup() {
  const events = [];
  const exits = createModeExits(() => scene);
  const scene = {
    backstage: { inside: true, leave() { events.push('leave'); this.inside = false; } },
    photon: { end: () => events.push('end') },
    glass: { stop: () => events.push('stop') },
  };
  const run = (...args) => { events.push(args); return 42; };
  return { events, search: exits.outFirst(run), api: exits.leavingFirst({ goHome: run, visit: run, photon: run, glass: run }) };
}
test('search and API exit before navigation and forward arguments and results', () => {
  const { events, search, api } = setup();
  assert.equal(search('Mars', 2), 42);
  assert.equal(api.goHome(), 42);
  assert.deepEqual(events, ['leave', 'end', 'stop', ['Mars', 2], 'end', 'stop', []]);
});
test('queries preserve the scene and a destination exits it', () => {
  const { events, api } = setup();
  api.visit(); api.visit('Mars');
  assert.deepEqual(events, [[], 'leave', 'end', 'stop', ['Mars']]);
});
test('explicit stops and self-managed modes only leave the workshop', () => {
  for (const key of ['visit', 'glass', 'photon']) {
    const { events, api } = setup();
    const value = key !== 'visit';
    api[key](value);
    assert.deepEqual(events, ['leave', [value]]);
  }
});
