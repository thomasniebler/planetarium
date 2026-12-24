// The air of invented worlds (src/solar/exoair.js) follows from what the page says about them
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { worldOf } from '../src/galaxy/exoworlds.js';
import { airOf } from '../src/solar/exoair.js';

const { systems } = JSON.parse(await readFile(new URL('../public/sky/exo.json', import.meta.url)));
test('every world of the catalogue gets air that can be drawn, or none', () => {
  let some = 0, none = 0;
  for (const sys of systems) for (const p of sys.planets ?? []) {
    const w = worldOf(sys, p, new Set()), a = airOf(w, [1, 0.8, 0.6]);
    if (!w.pressureBar) { assert.equal(a, null); none++; continue; }
    some++; assert.ok(a.height >= 0.0012 && a.height <= 0.014, `${w.name} ${a.height}`); assert.ok(a.dense > 0 && a.dense < 0.6);
    for (const v of [...a.color, ...a.haze]) assert.ok(Number.isFinite(v) && v >= 0 && v <= 1.01, `${w.name} ${a.color} ${a.haze}`);
  }
  assert.ok(some > 1000 && none > 10, `${some} ${none}`);
});
test('an Earth has the air of the Earth, and a red star makes it redder', () => {
  const w = { kind: 'terran', pressureBar: 1, tempK: 288, g: 9.81, radiusEarth: 1, tint: [0.3, 0.4, 0.2], colors: { sky: [0.4, 0.55, 0.9], haze: [0.7, 0.8, 0.9] } }, a = airOf(w), r = airOf(w, [1, 0.6, 0.3]);
  assert.ok(Math.abs(a.height - 0.0026) < 0.0003); assert.ok(a.color[2] > a.color[0]); assert.ok(r.color[2] / r.color[0] < a.color[2] / a.color[0]);
});
