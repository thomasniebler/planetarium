// Music: who is heard when, the radio's stations, and that every recording may be used and is named
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mix, createMusic } from '../src/music/player.js';
import { SPACE, STATIONS } from '../src/music/tracks.js';

test('nothing while the sound is off, a voice in space, the radio in the rover', () => {
  assert.deepEqual([mix({ on: false, space: true }).space, mix({ on: false, rover: { driving: true } }).radio], [0, 0]);
  assert.deepEqual([mix({ on: true, space: true }).space, mix({ on: true, space: true }).radio], [1, 0]);
  assert.deepEqual([mix({ on: true, rover: { driving: true, air: 0 } }).space, mix({ on: true, rover: { driving: true, air: 0 } }).radio], [0, 1]);
  assert.ok(mix({ on: true, space: true, quiet: 1 }).space < 0.2);
});
test('from outside: fainter with the distance, muffled, silent without air or if it was never on', () => {
  const at = (dist, air = 1.2, tuned = true) => mix({ on: true, tuned, rover: { driving: false, dist, air } });
  assert.ok(at(2).radio > at(10).radio && at(10).radio > 0 && at(80).radio === 0 && at(2).cut < 1000);
  assert.equal(at(1, 0).radio, 0); assert.equal(at(1, 1.2, false).radio, 0);
  assert.ok(at(2, 0.02).radio < at(2).radio);
});

const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = () => ({ connect() {}, gain: param(), frequency: param(), Q: param(), start() {}, stop() {} });
const context = () => ({ currentTime: 0, sampleRate: 100, destination: {}, resume: async () => {}, createGain: node, createBiquadFilter: node, createMediaElementSource: node, createBufferSource: node, createBuffer: () => ({ getChannelData: () => new Float32Array(100) }) });
function audio() { const on = {}; return { on, paused: true, currentTime: 0, set src(v) { this.url = v; this.currentTime = 0; }, async play() { this.paused = false; }, pause() { this.paused = true; }, addEventListener(t, f) { on[t] = f; } }; }
const T = (file) => ({ file, title: file, by: 'x' });
function make() { const said = []; return { said, m: createMusic({ base: '', audio, context, page: null, say: (t, s) => said.push([t?.file ?? null, s?.id ?? null]), space: [T('a'), T('b')], stations: [{ id: 'one', name: '1', tracks: [T('c'), T('d')] }, { id: 'none', name: '0', says: '', tracks: [] }] }) }; }

test('one after the other, each named once; paused when it has faded away', () => {
  const { m, said } = make(), rover = { driving: true, dist: 0, air: 1 };
  m.update({ space: true }, 0); assert.equal(m.state.playing, null);
  m.set(true); m.update({ space: true }, 0); m.update({ space: true }, 16);
  const { space, radio } = m._debug.players;
  assert.deepEqual([space.el.url, space.el.paused, said.length], ['a', false, 1]);
  space.el.on.ended(); m.update({ space: true }, 32); assert.equal(space.el.url, 'b');
  m.update({ rover }, 100); assert.deepEqual([radio.el.url, space.el.paused], ['c', false]);
  m.update({ rover }, 9000); assert.equal(space.el.paused, true);
  assert.deepEqual(said, [['a', null], ['b', null], ['c', 'one']]);
  m.set(false); m.update({ rover }, 9100); m.update({ rover }, 20000); assert.equal(radio.el.paused, true); assert.equal(m.state.playing, null);
});
test('refused before the first tap: not said to be playing, and the next tap starts it', async () => {
  const on = {}, page = { hidden: false, addEventListener: (t, f) => { on[t] = f; } }; let allowed = false;
  const strict = () => Object.assign(audio(), { async play() { if (!allowed) throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); this.paused = false; } });
  const m = createMusic({ base: '', audio: strict, context, page, space: [T('a')], stations: [] }), settle = () => new Promise((r) => setTimeout(r, 0));
  m.set(true); m.update({ space: true }, 0); await settle(); m.update({ space: true }, 16);
  assert.equal(m.state.playing, null);
  allowed = true; on.pointerup(); await settle(); m.update({ space: true }, 32);
  assert.equal(m.state.playing.title, 'a'); assert.equal(m._debug.players.space.el.paused, false);
});
test('the radio: a station goes on where it was left, an unknown one changes nothing, a missing file does not turn in circles', () => {
  const { m } = make(), rover = { driving: true, dist: 0, air: 1 }; m.set(true); m.update({ rover }, 0);
  const { radio } = m._debug.players; m.skip(); radio.el.currentTime = 42;
  assert.equal(m.tune('next'), 'none'); m.update({ rover }, 20); assert.equal(radio.el.paused, true); assert.equal(m.state.playing, null);
  assert.equal(m.tune('nonsense'), null); assert.equal(m.tune(), 'none');
  assert.equal(m.tune('next'), 'one'); m.update({ rover }, 40);
  assert.deepEqual([radio.el.url, radio.el.currentTime, radio.el.paused], ['d', 42, false]);
  for (let i = 0; i < 5; i++) radio.el.on.error(); assert.ok(radio.bad >= 2);
});
test('every recording is there, may be used commercially, and is named with its source', () => {
  const all = [...SPACE, ...STATIONS.flatMap((s) => s.tracks)], legal = readFileSync(new URL('../public/music/LICENSE.txt', import.meta.url), 'utf8');
  assert.ok(SPACE.length && STATIONS[0].tracks.length);
  for (const t of all) {
    assert.ok(existsSync(new URL(`../public/music/${t.file}`, import.meta.url)), t.file);
    assert.match(t.licence, /^(Public domain|CC0|CC BY(-SA)? [1-4]\.0)/); assert.ok(t.title && t.by && /^https:/.test(t.source));
    assert.ok(legal.includes(t.file) && legal.includes(t.source), t.file);
  }
  for (const f of readdirSync(new URL('../public/music/', import.meta.url))) assert.ok(f === 'LICENSE.txt' || all.some((t) => t.file === f), `${f} is not played`);
});
