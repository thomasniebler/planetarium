// A game controller, and the ship's helm that it shares with the keyboard
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axis, buttonsFor, createGamepad, forPad, padHelp } from '../src/gamepad.js';
import { keyOf } from '../src/touch.js';
import { createHelm, SHIP_KEYS } from '../src/solar/helm.js';

const A = 0, B = 1, MENU = 9, LT = 6, RT = 7;
function desk(first = { mode: 'ship' }) {
  const pad = { connected: true, mapping: 'standard', index: 0, id: 'Xbox', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const d = { pad, s: first, keys: [], moves: [], menus: 0, cancels: 0, odds: 0, focus: true, list: [null, pad],
    press(k, v = 1) { pad.buttons[k] = { pressed: v > 0.5, value: v }; }, last: () => d.moves.at(-1) };
  d.g = createGamepad({ state: () => d.s, move: (mode, v) => d.moves.push([mode, v]), menu: () => d.menus++, cancel: () => d.cancels++, odd: () => d.odds++, pads: () => d.list, focused: () => d.focus, send: (type, code) => d.keys.push(`${type === 'keydown' ? '+' : '-'}${code}`) });
  return d;
}

test('sticks: worn ones rest at zero, the rim is full, forwards is up', () => {
  assert.deepEqual(axis(0.1, -0.1), { x: 0, y: 0 });
  assert.ok(Math.abs(axis(0, -1).y - 1) < 1e-9 && Math.abs(axis(1, 0, 1.6).x - 1) < 1e-9);
  assert.ok(axis(0.5, 0, 1.6).x < axis(0.5, 0).x && axis(0.5, 0, 1.6).x > 0);
});

test('a button is a key: down once, up once, and nothing happens before one is touched', () => {
  const d = desk(); d.g.poll(0.016); assert.equal(d.g.on, false); assert.deepEqual(d.keys, []);
  d.press(A); d.g.poll(0.016); d.g.poll(0.016); d.press(A, 0); d.g.poll(0.016);
  assert.equal(d.g.on, true); assert.deepEqual(d.keys, ['+Space', '-Space']);
});

test('the same button held does nothing new when the ship has landed, and keys do not stick', () => {
  const d = desk(); d.press(A); d.g.poll(0.016); d.s = { mode: 'walk' }; d.g.poll(0.016); d.g.poll(0.016);
  assert.deepEqual(d.keys, ['+Space', '-Space']);
  d.press(A, 0); d.g.poll(0.016); d.press(A); d.g.poll(0.016); assert.deepEqual(d.keys.slice(2), ['+Space']);
  d.focus = false; d.g.poll(0.016); assert.equal(d.keys.at(-1), '-Space');
  d.focus = true; d.g.poll(0.016); assert.equal(d.keys.length, 4, 'still held after coming back: not pressed again');
});

test('sticks and triggers: a last zero when they come to rest, when the mode changes and when the controller is gone', () => {
  const d = desk(); d.pad.axes[0] = 1; d.press(RT); d.g.poll(0.016);
  assert.equal(d.last()[0], 'ship'); assert.equal(d.last()[1].left.x, 1); assert.equal(d.last()[1].pull, 1);
  d.pad.axes[0] = 0; d.press(RT, 0); d.g.poll(0.016); assert.equal(d.last()[1].left.x, 0); const n = d.moves.length; d.g.poll(0.016); assert.equal(d.moves.length, n);
  d.press(LT); d.g.poll(0.016); assert.equal(d.last()[1].pull, -1);
  d.s = { mode: 'low' }; d.g.poll(0.016); assert.deepEqual(d.moves.slice(-2).map(([m, v]) => [m, v.pull]), [['ship', 0], ['low', -1]]);
  d.list = []; d.g.poll(0.016); assert.equal(d.last()[1].pull, 0); assert.equal(d.g.on, false);
});

test('the mouse takes over the hints, but not what is held', () => {
  const d = desk(); d.press(A); d.g.poll(0.016); d.g.off(); d.press(A, 0); d.g.poll(0.016);
  assert.equal(d.g.on, false); assert.deepEqual(d.keys, ['+Space', '-Space']);
});

test('dialogs: B closes, Menu opens the list, other buttons stay out', () => {
  const d = desk({ mode: 'dialog' }); d.press(A); d.press(B); d.press(MENU); d.g.poll(0.016);
  assert.deepEqual([d.keys.length, d.cancels, d.menus], [0, 1, 1]);
});

test('an unknown layout is said once and never guessed', () => {
  const d = desk(); d.pad.mapping = ''; d.press(A); d.g.poll(0.016); d.g.poll(0.016);
  assert.equal(d.odds, 1); assert.deepEqual(d.keys, []);
});

test('buttons: only what works here, and the texts name them', () => {
  assert.ok(!buttonsFor({ mode: 'ship' }).X); assert.equal(buttonsFor({ mode: 'ship', local: true, near: true }).X[0], 'KeyL');
  assert.equal(buttonsFor({ mode: 'ship', local: true, near: true, byhand: true }).X[0], 'KeyG');
  assert.match(padHelp({ mode: 'walk', use: 'Talk' }), /X: talk/); assert.ok(!/undefined|false/.test(padHelp({ mode: 'walk' })));
  assert.equal(forPad('E: talk'), 'X: talk'); assert.equal(forPad('Welcome to Mars.'), 'Welcome to Mars.');
  assert.equal(forPad('Go to somebody and press E.'), 'Go to somebody and press X.');
});

test('helm: A and D steer like the arrows, unless a slider has them', () => {
  const h = createHelm(), turn = (...k) => h.turn(new Set(k), 0.1);
  assert.ok(SHIP_KEYS.has('KeyA') && SHIP_KEYS.has('KeyD'));
  assert.deepEqual(turn('KeyA'), turn('ArrowLeft')); assert.deepEqual(turn('KeyD', 'ArrowRight'), turn('KeyD')); assert.ok(turn('KeyA')[0] > 0);
  assert.equal(turn('KeyA', 'KeyD'), null); assert.equal(turn('KeyW'), null);
  h.taken = () => true; assert.equal(turn('KeyD'), null); assert.ok(turn('ArrowRight'));
});

test('helm: stick, triggers and a script', () => {
  const h = createHelm(), none = new Set(); h.stick(0.5, -1, 0.25);
  const [yaw, pitch] = h.turn(none, 0.1); assert.ok(Math.abs(yaw + 0.045) < 1e-9 && Math.abs(pitch + 0.09) < 1e-9);
  assert.equal(h.throttle(none), 0.25); assert.equal(h.throttle(new Set(['KeyW'])), 1); h.stick();
  h.control({ x: 1, seconds: 0.15 }); const a = h.turn(none, 0.1)[0], b = h.turn(none, 0.1)[0]; assert.ok(Math.abs(a + b + 0.9 * 0.15) < 1e-9, 'exactly as long as asked'); assert.equal(h.turn(none, 0.1), null);
});

test('every key a button sends is named as a real keyboard names it', () => {
  assert.equal(keyOf('Escape'), 'Escape'); assert.equal(keyOf('KeyE'), 'e'); assert.equal(keyOf('Space'), ' ');
  const all = { local: true, near: true, sideways: true, byhand: false, use: 'x', takeoff: true, call: true, callship: true, carrying: true, conquer: 'x', court: 'x', scan: true, floating: true };
  for (const mode of ['ship', 'low', 'lander', 'walk', 'drive', 'indoors', 'space', 'earth', 'scene', 'sheet']) for (const v of Object.values(buttonsFor({ ...all, mode }))) if (v) assert.match(keyOf(v[0]), /^([a-z ,.]|Escape|Shift)$/, v[0]);
});
