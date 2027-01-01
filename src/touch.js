// Controls for fingers: a stick, a free area to look around with, and buttons. The buttons press the same keys as a
// keyboard would, so everything they do is written once, where the keys are handled. What the page offers at the moment
// decides which buttons are there (see buttonsFor). A mouse takes the controls off the screen, the next touch brings
// them back; ?touch=1 or ?touch=0 settles it.

const KEYS = { Escape: 'Escape', Space: ' ', Comma: ',', Period: '.', ShiftLeft: 'Shift' };
export const keyOf = (code) => KEYS[code] ?? code.replace('Key', '').toLowerCase();

// The stick as numbers from -1 to 1 (y: forwards), from the finger's way in pixels. A small dead zone in the middle.
export function stickAt(dx, dy, radius, dead = 0.12) {
  const d = Math.hypot(dx, dy) / radius;
  if (d <= dead) return { x: 0, y: 0 };
  const m = (Math.min(1, d) - dead) / (1 - dead) / d / radius;
  return { x: dx * m, y: 0 - dy * m };
}
// The same as pedals and wheel. Fine steering in the middle, and enough throttle left with the stick held diagonally.
export function pedalsAt({ x, y }) {
  const throttle = Math.max(-1, Math.min(1, Math.abs(y) < 0.15 ? 0 : y * 1.6));
  return { throttle, steer: Math.sign(x) * Math.abs(x) ** 1.5 };
}
// How fast one walks: up to walking speed over most of the way, a run at the rim. In multiples of walking speed.
export const paceAt = (m, run) => (m < 0.75 ? m / 0.75 : 1 + (Math.min(1, m) - 0.75) / 0.25 * (run - 1));

// s: { mode: 'space' | 'earth' | 'ship' | 'low' | 'lander' | 'walk' | 'drive' | 'indoors', byhand, local, near, weapon, paused, use, scan, takeoff, call, callship, roll, carrying, floating }
// → [code, label, options]; hold: works as long as it is held; more: behind the "More" button; now: only offered here
export function buttonsFor(s) {
  switch (s.mode) {
    case 'walk': return [
      ['Space', 'Jump'], ['KeyF', 'Laser', { look: true }], s.scan && ['KeyX', 'Scan'],
      s.use && ['KeyE', s.use, { now: true }], s.flash && ['KeyL', 'Flash', { now: true }], s.court && ['KeyL', s.court], s.takeoff && ['KeyT', 'Take off', { now: true }], s.conquer && ['KeyU', s.conquer, { more: !s.eager }],
      s.call && ['KeyV', 'Call rover', { more: true }], s.callship && ['KeyB', 'Call ship', { more: true }], s.roll && ['KeyU', s.roll, { more: true }], s.carrying && ['KeyG', 'Drop', { more: true }],
      ['KeyN', 'Mountains', { more: true }], ['KeyH', 'Drink', { more: true }], ['KeyP', 'You know', { more: true }], ['KeyM', 'Sound', { more: true }]].filter(Boolean);
    case 'drive': return [
      ['ShiftLeft', 'Boost', { hold: true }], ['Space', 'Brake', { hold: true }], ['KeyE', 'Get out'], s.scan && ['KeyX', 'Scan'],
      s.takeoff && ['KeyT', 'Take off', { now: true }],
      ['KeyC', 'View', { more: true }], ['KeyF', 'Laser', { more: true, look: true }], ['KeyL', 'Lights', { more: true }],
      s.callship && ['KeyB', 'Call ship', { more: true }], s.roll && ['KeyU', s.roll, { more: true }],
      ['KeyR', 'Upright', { more: true }], ['KeyQ', 'Radio', { more: true }], ['KeyM', 'Sound', { more: true }]].filter(Boolean);
    case 'indoors': return [['Space', s.floating ? 'Up' : 'Jump', { hold: s.floating }], s.floating && ['KeyC', 'Down', { hold: true }], s.use && ['KeyE', s.use, { now: true }], ['Escape', 'Leave']].filter(Boolean);
    case 'lander': return [['Space', 'Thrust', { hold: true }], ['KeyG', 'Autopilot'], ['KeyM', 'Sound', { more: true }]];
    case 'low': return [
      ['KeyW', 'Faster', { hold: true }], ['KeyS', 'Slower', { hold: true }], ['ShiftLeft', 'Boost', { hold: true }],
      ['KeyG', s.holding ? 'Free height' : 'Hold height'], ['KeyL', 'Land', { now: true }],
      ['KeyO', 'Next ship', { more: true }], ['KeyN', 'Race', { more: true }], ['KeyQ', 'Roll left', { more: true }], ['KeyE', 'Roll right', { more: true }], ['Space', s.weapon ?? 'Fire', { more: true, look: true }],
      ['KeyX', 'Stop', { more: true }], ['KeyM', 'Sound', { more: true }], ['Escape', 'Leave ship', { more: true }]];
    case 'ship': return [
      ['KeyW', 'Faster', { hold: true, left: true }], ['KeyS', 'Slower', { hold: true, left: true }],
      ['Space', s.weapon ?? 'Fire', { look: true }], ['KeyJ', 'Fly there'], ['KeyX', 'Stop'],
      s.byhand ? ['KeyG', 'Land by hand', { now: true }] : s.local && s.near && ['KeyL', 'Land', { now: true }],
      ['ShiftLeft', 'Boost', { hold: true, more: true }], ['KeyV', 'Ship view', { more: true }], ['KeyO', 'Next ship', { more: true }], ['KeyY', 'Weapon', { more: true }],
      ['KeyU', s.beacon ? 'Clear beacon' : 'Beacon', { more: true }],
      ['KeyP', 'Pizza', { more: true }], ['KeyM', 'Sound', { more: true }],
      s.sideways && ['KeyN', 'Race', { more: true }],
      s.sideways && ['KeyK', 'Other universes', { more: true }],
      ['KeyQ', 'Roll left', { hold: true, more: true }], ['KeyE', 'Roll right', { hold: true, more: true }],
      ...(s.local ? [] : [['KeyG', 'Next drive', { more: true }], ['Comma', 'Time −', { more: true }], ['Period', 'Time +', { more: true }]]),
      ['Escape', 'Leave ship', { more: true }]].filter(Boolean);
    case 'space': return [['Space', s.paused ? 'Run' : 'Pause'], ['Period', 'Time +'], ['Comma', 'Time −'], ['KeyJ', 'Fly there'], ['KeyM', 'Sound', { more: true }]];
    default: return [];
  }
}

// Texts that name keys, for people without any
const WORDS = [
  [/^(E: .*|T: take off)$/, ''],                                               // the button itself says so
  [/ E gets in\./, ' Go to it to get in.'], [/ Press T to take off\./, ' You can take off here.'],
  [/ B calls the ship\./, ' Call ship brings it.'], [/ and press E\./, '.'], [/ WASD drives, Shift is the booster.*$/, ' The stick drives. In the air, hold Brake and move the stick for flips and rolls.'],
  [/Press R to put everything back\./, 'Solar system → Reset puts everything back.'], [/ R brings everything back\./, ''],
  [/press F to take the ship/, 'take the Spaceship'], [/Steer or press X to take over/, 'Steer or tap Stop to take over'], [/, or press L\./, ', or tap Land.'],
  [/W or the wheel: throttle up; click a name/, 'Hold Faster; tap a name'], [/Click a name to turn towards it, then W or the wheel – or J to fly there by itself\./, 'Tap a name to turn towards it, then hold Faster, or tap Fly there.'],
  [/hold W and fly through/, 'hold Faster and fly through'], [/click its name/, 'tap its name'], [/Then J flies there/, 'Then Fly there takes you'],
];
export const forFingers = (text) => WORDS.reduce((t, [a, b]) => t.replace(a, b), text);

const R = 56;   // px: how far the stick moves

// state(): see buttonsFor. move(x, y): the stick; look(dx, dy): pixels dragged. Both only on the ground: elsewhere the
// canvas has its own dragging.
export function createTouch({ canvas, state, move, look, forced = null }) {
  const root = document.createElement('div'); root.id = 'touch'; root.hidden = true;
  root.innerHTML = '<div class="stick" aria-hidden="true"><i></i></div><div class="left"></div><div class="right"></div>';
  document.body.append(root);
  const stick = root.querySelector('.stick'), knob = stick.firstChild, left = root.querySelector('.left'), right = root.querySelector('.right');
  const menu = document.createElement('button'); menu.type = 'button'; menu.id = 'touch-menu'; menu.textContent = 'Menu'; menu.setAttribute('aria-expanded', 'false');
  document.body.append(menu);
  const shut = () => { document.body.classList.remove('menu'); menu.setAttribute('aria-expanded', 'false'); };
  // whatever was chosen in a dialog opened from the menu is behind it (`close` does not bubble)
  document.addEventListener('close', (e) => { if (e.target instanceof HTMLDialogElement) shut(); }, true);
  menu.onclick = () => { const open = document.body.classList.toggle('menu'); menu.setAttribute('aria-expanded', String(open)); };
  let on = false, shown = '', more = false, ground = false, thumb = null, eye = null;
  const held = new Map();   // pointer → { code, x, y, look, button }

  const send = (type, code) => document.body.dispatchEvent(new KeyboardEvent(type, { code, key: keyOf(code), bubbles: true, cancelable: true }));
  function letGo(id) {
    const h = held.get(id); if (!h) return;
    held.delete(id); h.button.classList.remove('down');
    if (![...held.values()].some((o) => o.code === h.code)) send('keyup', h.code);
  }
  function centre() { thumb = null; stick.classList.remove('live'); stick.style.left = stick.style.top = knob.style.transform = ''; move(0, 0); }
  function release() { for (const id of [...held.keys()]) letGo(id); if (thumb) centre(); eye = null; }

  function button([code, label, o = {}]) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.code = code;
    if (o.now) b.className = 'now';
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();                                                       // no focus, no second click
      try { b.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      held.set(e.pointerId, { code, x: e.clientX, y: e.clientY, look: o.look && ground, button: b }); b.classList.add('down');
      send('keydown', code);
      update();
    });
    b.addEventListener('pointermove', (e) => { const h = held.get(e.pointerId); if (h?.look) { look(e.clientX - h.x, e.clientY - h.y); h.x = e.clientX; h.y = e.clientY; } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, (e) => { letGo(e.pointerId); update(); });
    b.addEventListener('click', (e) => { if (e.detail === 0) { send('keydown', code); send('keyup', code); } });   // a screen reader's click
    return b;
  }
  function draw(list) {
    const l = list.filter((b) => b[2]?.left), extra = list.filter((b) => b[2]?.more), main = list.filter((b) => !b[2]?.left && !b[2]?.more);
    left.replaceChildren(...l.map(button));
    const all = main.map(button);
    if (extra.length) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = more ? 'Less' : 'More'; b.className = 'more'; b.setAttribute('aria-expanded', String(more));
      // A finger that lets go of a button which then makes room for this one would open it: the click goes to what is there by then
      let pressed = false; b.addEventListener('pointerdown', () => { pressed = true; });
      b.onclick = (e) => { if (e.detail && !pressed) return; pressed = false; more = !more; update(); };
      all.push(b); if (more) all.push(...extra.map(button));
    }
    right.replaceChildren(...all);
  }
  function update() {
    if (!on) return;
    const s = state(), g = s.mode === 'walk' || s.mode === 'drive' || s.mode === 'lander' || s.mode === 'low' || s.mode === 'indoors';
    if (document.body.dataset.touch !== s.mode) {
      document.body.dataset.touch = s.mode; more = false; release();
      shut();
    }
    ground = g; stick.hidden = !g;
    const list = buttonsFor(s), sign = JSON.stringify([list, more]);
    if (sign === shown || held.size) return;                                    // never swap a button under a finger
    shown = sign; draw(list);
  }
  function setOn(v) {
    if (v === on) return;
    on = v; root.hidden = !v; document.body.classList.toggle('touch', v);
    if (v) update(); else { release(); document.body.classList.remove('menu'); delete document.body.dataset.touch; }
  }

  // The left part of the picture is the stick (it comes to the thumb), the rest is for looking around.
  canvas.addEventListener('pointerdown', (e) => {
    if (!on || !ground || e.pointerType === 'mouse') return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (!thumb && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3) {
      thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
      stick.classList.add('live'); stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`;
    } else if (!eye) eye = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (thumb?.id === e.pointerId) {
      const dx = e.clientX - thumb.x, dy = e.clientY - thumb.y, k = Math.min(1, R / Math.max(1, Math.hypot(dx, dy)));
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      const v = stickAt(dx, dy, R); move(v.x, v.y);
    } else if (eye?.id === e.pointerId) { look(e.clientX - eye.x, e.clientY - eye.y); eye.x = e.clientX; eye.y = e.clientY; }
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { if (thumb?.id === e.pointerId) centre(); else if (eye?.id === e.pointerId) eye = null; });
  // A drag may well start on a name: hand it over to the canvas once it is clearly not a tap.
  let name = null;
  addEventListener('pointerdown', (e) => { name = on && !ground && e.pointerType !== 'mouse' && e.target.closest?.('.label') ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; }, true);
  addEventListener('pointermove', (e) => {
    if (name?.id !== e.pointerId || Math.hypot(e.clientX - name.x, e.clientY - name.y) < 8) return;
    const { x, y } = name; name = null;
    canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: 0, buttons: 1, clientX: x, clientY: y }));
  }, true);
  // A finger is blunter than a mouse: a tap beside a name means the nearest one within reach.
  let tap = null;
  canvas.addEventListener('pointerdown', (e) => { tap = on && !ground && e.isTrusted && e.isPrimary && e.pointerType !== 'mouse' ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : null; });
  canvas.addEventListener('pointerup', (e) => {
    if (tap?.id !== e.pointerId || e.timeStamp - tap.t > 350 || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) return;
    let best = null, reach = 16;
    for (const l of document.querySelectorAll('.label:not(.gs, .sat)')) {
      const r = l.getBoundingClientRect(); if (!r.width) continue;
      const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
      if (d < reach) { reach = d; best = l; }
    }
    best?.click();
  });
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  if (forced === null) {
    addEventListener('pointerdown', (e) => setOn(e.pointerType !== 'mouse'), true);
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) setOn(false); }, true);
  }
  setOn(forced ?? matchMedia('(pointer: coarse)').matches);
  setInterval(update, 150);
  return { get on() { return on; }, update,
    hide() { if (forced === null) setOn(false); } };      // (a game controller has taken over)
}
