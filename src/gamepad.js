// A game controller (Xbox and everything a browser reports in its "standard" layout). As in touch.js, the buttons press
// the same keys as a keyboard would, so everything they do is written once, where the keys are handled. What the page is
// doing at the moment decides which button is which key (see buttonsFor). Sticks and triggers are passed on as numbers.
// The browser tells nobody about a controller before one of its buttons has been pressed on this page.
import { keyOf, stickAt } from './touch.js';

const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Menu: 9, LS: 10, RS: 11, up: 12, down: 13, left: 14, right: 15 };
const ARROW = { up: 'D-pad ↑', down: 'D-pad ↓', left: 'D-pad ←', right: 'D-pad →' };
const DEAD = 0.16;

// s: as in touch.js, and the modes 'scene' (something that fills the page and knows Space and Esc only), 'sheet' and
// 'dialog'. → { button: [code, what it does] }
export function buttonsFor(s) {
  switch (s.mode) {
    case 'ship': return { A: ['Space', 'fire'], B: ['KeyX', 'stop'], X: s.byhand ? ['KeyG', 'land by hand'] : s.local && s.near && ['KeyL', 'land'], Y: ['KeyJ', 'fly there'],
      LB: ['KeyQ', 'roll left'], RB: ['KeyE', 'roll right'], LS: ['ShiftLeft', 'boost (hold)'], View: ['Escape', 'leave the ship'],
      up: ['KeyV', 'ship view'], down: ['KeyO', 'next ship'], left: ['KeyY', 'other weapon'], right: s.local ? s.sideways && ['KeyN', 'race'] : ['KeyG', 'next drive'] };
    case 'low': return { A: ['Space', 'fire'], B: ['KeyX', 'stop'], X: ['KeyL', 'land'], Y: ['KeyG', s.holding ? 'free height' : 'hold height'],
      LB: ['KeyQ', 'roll left'], RB: ['KeyE', 'roll right'], LS: ['ShiftLeft', 'boost (hold)'], View: ['Escape', 'leave the ship'],
      down: ['KeyO', 'next ship'], left: ['KeyY', 'other weapon'], right: ['KeyN', 'race'] };
    case 'lander': return { A: ['Space', 'engine (hold)'], RT: ['Space', 'engine (hold)'], Y: ['KeyG', 'autopilot'] };
    case 'walk': return { A: ['Space', 'jump'], B: s.carrying && ['KeyG', 'drop'], X: ['KeyE', s.use ? s.use.toLowerCase() : 'use, talk'], Y: s.takeoff && ['KeyT', 'take off'],
      LB: s.scan && ['KeyX', 'scan'], RB: s.flash ? ['KeyL', 'flash'] : s.court && ['KeyL', s.court.toLowerCase()], LT: ['KeyC', 'dive (hold)'], RT: ['KeyF', 'laser'], RS: ['KeyK', 'map scale'],
      View: s.roll ? ['KeyU', s.roll.toLowerCase()] : s.conquer && ['KeyU', s.conquer.toLowerCase()],
      up: s.call && ['KeyV', 'call the rover'], down: s.callship && ['KeyB', 'call the ship'], left: ['KeyH', 'drink'], right: ['KeyN', 'mountains'] };
    case 'drive': return { A: ['Space', 'brake (hold)'], B: ['KeyF', 'laser'], X: ['KeyE', 'get out'], Y: s.takeoff && ['KeyT', 'take off'],
      LB: s.scan && ['KeyX', 'scan'], RB: ['ShiftLeft', 'booster (hold)'], RS: ['KeyK', 'map scale'], View: ['KeyC', 'view'],
      up: ['KeyL', 'lights'], down: s.callship && ['KeyB', 'call the ship'], left: ['KeyQ', 'radio'], right: ['KeyR', 'upright'] };
    case 'indoors': return { A: ['Space', s.floating ? 'up (hold)' : 'jump'], X: s.use && ['KeyE', s.use.toLowerCase()], LT: s.floating && ['KeyC', 'down (hold)'], View: ['Escape', 'leave'] };
    case 'space': return { A: ['KeyF', 'spaceship'], B: ['Space', s.paused ? 'run' : 'pause'], X: ['KeyL', 'stand there'], Y: ['KeyJ', 'fly there'], View: ['KeyE', 'view from Earth'], left: ['Comma', 'time −'], right: ['Period', 'time +'] };
    case 'earth': return { B: ['KeyE', 'back into space'], View: ['KeyE', 'back into space'] };
    case 'scene': return { A: ['Space', 'hold, go on'], B: ['Escape', 'leave'] };
    case 'sheet': return { B: ['Escape', 'close'] };
    default: return {};
  }
}
// what the sticks and triggers do, in words
const AXES = {
  ship: 'left stick: steer · RT / LT: faster / slower', low: 'left stick: steer · right stick: look · RT / LT: faster / slower', lander: 'left stick: lean · right stick: turn the view',
  walk: 'left stick: walk · right stick: look', drive: 'left stick: steer · RT / LT: throttle / reverse', indoors: 'left stick: walk · right stick: look',
  space: 'sticks: turn · RT / LT: closer / further away', earth: 'sticks: look around · RT / LT: zoom',
};
// the line at the bottom of the page. On board there are so many buttons that the line keeps to the more important ones
const padKeys = (s) => {
  const aboard = s.mode === 'ship' || s.mode === 'low', out = [];
  for (const [b, v] of Object.entries(buttonsFor(s))) if (v && !(aboard && (b in ARROW || b === 'RB'))) out.push(aboard && b === 'LB' ? ['LB / RB', 'roll'] : [ARROW[b] ?? b, v[1]]);
  return out;
};
export const padHelp = (s) => [AXES[s.mode], ...padKeys(s).map(([b, what]) => `${b}: ${what}`), 'Menu: every button'].filter(Boolean).join(' · ');

// Texts that name keys, for somebody with a controller in their hands
const WORDS = [
  [/^E: /, 'X: '], [/^T: /, 'Y: '], [/\bPress T to take off\b/, 'Press Y to take off'], [/\bE gets in\b/, 'X gets in'], [/\b([Pp])ress E\b/g, '$1ress X'], [/\bB calls the ship\b/, 'D-pad ↓ calls the ship'],
  [/, or press L\./, ', or press X.'], [/W or the wheel: throttle up/, 'RT: throttle up'], [/then W or the wheel – or J to fly there by itself/, 'then RT – or Y to fly there by itself'], [/Hovering\. W: throttle up/, 'Hovering. RT: throttle up'],
  [/hold W and fly/, 'hold RT and fly'], [/Steer or press X\b/, 'Steer or press B'], [/Then J flies there/, 'Then Y flies there'],
  [/W ?A ?S ?D drives, Shift is the booster, Space brakes all four wheels/, 'RT and the left stick drive, RB is the booster, A brakes all four wheels'], [/W A S D drives/, 'RT and the left stick drive'],
  [/Arrows or A \/ D steer, G holds the height above the hills, Q \/ E roll, L lands/, 'The left stick steers, Y holds the height above the hills, LB and RB roll, X lands'], [/In the air S pushes you down, Space with WASD does/, 'In the air pull the stick back to come down, A with the stick does'],
  [/with W A S D, look with the mouse/, 'with the left stick, look with the right one'], [/\(W A S D\)/, '(left stick)'],
];
export const forPad = (text) => WORDS.reduce((t, [a, b]) => t.replace(a, b), text);

// A stick as numbers from -1 to 1, y: forwards. Worn sticks never rest at 0, so there is a dead zone; fine: small movements count less
export function axis(x = 0, y = 0, fine = 1) {
  const v = stickAt(x, y, 1, DEAD), m = Math.hypot(v.x, v.y), k = m ? m ** (fine - 1) : 0;
  return { x: v.x * k, y: v.y * k };
}
const trigger = (b) => { const v = b?.value ?? 0; return v < 0.06 ? 0 : (v - 0.06) / 0.94; };
const busy = (p) => p.buttons.some((b) => b.pressed || b.value > 0.3) || p.axes.slice(0, 4).some((v) => Math.abs(v) > 0.3);

// state(): see buttonsFor. move(mode, { left, right, pull (RT less LT), held(name) }, dt): sticks and triggers, every picture;
// once more with everything at 0 when they come to rest or the mode changes. menu(): the Menu button. cancel(): B in a dialog.
// used(): called when somebody takes up the controller. pads and focused: for tests.
export function createGamepad({ state, move, menu, cancel, used = () => {}, found = () => {}, odd = () => {}, pads = () => navigator.getGamepads?.() ?? [], focused = () => document.hasFocus(), send = press }) {
  const held = new Map();         // button → key it holds down
  let on = false, index = -1, mode = null, was = [], moving = false, told = false, toldOdd = false;
  const REST = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, pull: 0, held: () => false };
  function letGo(b) { const code = held.get(b); held.delete(b); if (![...held.values()].includes(code)) send('keyup', code); }
  function release() { for (const b of [...held.keys()]) letGo(b); if (moving) { moving = false; move(mode, REST, 0); } }
  function list() { try { return [...pads()].filter((p) => p?.connected); } catch { return []; } }       // (a page in a frame may not be allowed to)
  return {
    get on() { return on; }, get id() { return on ? list().find((p) => p.index === index)?.id ?? null : null; },
    get mode() { return mode; },
    // somebody is back at the mouse, the keyboard or the screen: the page names keys again. What is still held goes on
    off() { on = false; },
    poll(dt) {
      const all = list(), good = all.filter((p) => p.mapping === 'standard');
      if (!good.length || !focused()) {
        if (all.length && !good.length && !toldOdd && all.some(busy)) { toldOdd = true; odd(all[0].id); }
        release(); was = good.length ? was.map(() => true) : []; if (!good.length) { on = false; index = -1; } return;
      }
      const p = good.find((q) => q.index !== index && busy(q) && !(on && good.some((o) => o.index === index && busy(o)))) ?? good.find((q) => q.index === index) ?? good[0];
      if (p.index !== index) { release(); index = p.index; was = []; }
      if (!on) {
        if (busy(p)) { on = true; used(); if (!told) { told = true; found(p.id); } }
        else if (!held.size && !moving) { was = []; return; }
      }
      const s = state();
      if (s.mode !== mode) { release(); mode = s.mode; }
      const down = p.buttons.map((b, k) => b.pressed || b.value > (was[k] ? 0.3 : 0.5)), to = buttonsFor(s), name = (b) => down[B[b]];
      for (const b of [...held.keys()]) if (!name(b)) letGo(b);
      for (const b of Object.keys(B)) {
        if (!name(b) || was[B[b]]) continue;
        if (b === 'Menu') menu(); else if (mode === 'dialog') { if (b === 'B') cancel(); } else if (to[b]) { held.set(b, to[b][0]); send('keydown', to[b][0]); }
      }
      was = down;
      if (state().mode !== mode) { release(); return; }             // a button has just led somewhere else
      const fly = mode === 'ship' || mode === 'low' ? 1.6 : 1, now = { left: axis(p.axes[0], p.axes[1], fly), right: axis(p.axes[2], p.axes[3], 1.4), pull: trigger(p.buttons[B.RT]) - trigger(p.buttons[B.LT]), held: name };
      const any = !!(now.left.x || now.left.y || now.right.x || now.right.y || now.pull);
      if (any || moving) { move(mode, now, dt); moving = any; }
    },
  };
}
function press(type, code) { document.body.dispatchEvent(new KeyboardEvent(type, { code, key: keyOf(code), bubbles: true, cancelable: true })); }
