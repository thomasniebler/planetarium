// What the settings panel shows where (src/galaxy/settings.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SHOWN, createSettings } from '../src/galaxy/settings.js';

const shown = (s) => Object.keys(SHOWN).filter((k) => SHOWN[k](s));
const has = (s, yes, no) => { const on = shown(s); for (const k of yes) assert.ok(on.includes(k), `${k} belongs here`); for (const k of no) assert.ok(!on.includes(k), `${k} does nothing here`); };

test('only what does something where one is', () => {
  has({ planets: true, drive: 'cruise' }, ['time', 'clock', 'backwards', 'solar', 'size', 'sky', 'belts', 'labels'], ['map', 'ship', 'far', 'earth', 'lapse', 'beacon', 'nova']);
  has({ ground: true, planets: true, drive: 'cruise', nova: true, beacon: true }, ['map'], ['time', 'clock', 'solar', 'sky', 'labels', 'far', 'beacon', 'nova']);
  has({ ground: true, ship: true, local: true, drive: 'cruise' }, ['map'], ['ship', 'sky', 'time']);
  has({ far: true, drive: 'cruise' }, ['far', 'masses', 'clock'], ['solar', 'backwards', 'belts', 'ship']);
  has({ far: true, collision: true, drive: 'cruise' }, ['far'], ['masses']);
  has({ earth: true, horizon: true, drive: 'cruise' }, ['earth', 'horizon', 'place', 'sky'], ['time', 'clock', 'solar', 'far']);
  has({ earth: true, home: true, horizon: true, drive: 'cruise' }, ['earth'], ['horizon', 'place']);
});

test('on board only the drives that have thrust or a time-lapse show one', () => {
  has({ ship: true, far: true, drive: 'cruise' }, ['ship', 'drive'], ['thrust', 'lapse', 'time']);
  has({ ship: true, far: true, drive: 'engine' }, ['ship', 'drive', 'thrust', 'lapse'], ['clock']);
  has({ ship: true, far: true, drive: 'sublight', nova: true, beacon: true }, ['lapse', 'nova', 'beacon', 'time'], ['thrust', 'novaClock', 'beaconClock', 'clock']);
  has({ ship: true, far: true, drive: 'warp', nova: true, beacon: true }, ['lapse', 'beaconClock'], ['novaClock']);      // the warp does not drive the beacon's clock
  has({ ship: true, far: true, drive: 'cruise', nova: true, beacon: true }, ['novaClock', 'beaconClock'], ['lapse']);
  has({ ship: true, planets: true, local: true, drive: 'engine' }, ['ship', 'solar'], ['size', 'drive', 'thrust', 'lapse', 'clock']);
  has({ ship: true, planets: true, local: true, drive: 'cruise', nova: true, beacon: true }, ['time', 'nova', 'beaconClock'], ['clock', 'novaClock']);
});

test('a control is only touched when that changes', () => {
  const calls = [], settings = createSettings(), c = { show: (on) => calls.push(on) };
  assert.equal(settings.only('map', c), c);
  settings.update({ ground: false }); settings.update({ ground: false }); settings.update({ ground: true });
  assert.deepEqual(calls, [false, true]);
  assert.throws(() => settings.only('nonsense', c), /nonsense/);
});

test('every rule is used', async () => {
  const text = (await Promise.all(['galaxy/universe.js', 'solar/system.js'].map((f) => readFile(new URL(`../src/${f}`, import.meta.url), 'utf8')))).join('\n');
  const used = new Set([...text.matchAll(/\bonly\('(\w+)'/g)].map((m) => m[1]));
  assert.deepEqual([...used].sort(), Object.keys(SHOWN).sort());
});
