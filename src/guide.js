// What to do next: a small card that leads somebody who picked an idea (src/ideas.js) or set out on a first expedition through
// its first steps. One step at a time, ticked off by what really happens on the page, with the way there where there is one.
// It asks for nothing: whoever closes it, or simply goes elsewhere, is left alone.

// The end of the Old Main Bridge on the side of the old town (OpenStreetMap), degrees north and east
export const BRIDGE = { lat: 49.79295, lon: 9.92755 };
export const arrowAt = (deg) => '↑↗→↘↓↙←↖'[((Math.round(deg / 45) % 8) + 8) % 8];
export const farText = (m) => (m < 1000 ? `${Math.max(1, Math.round(m / (m < 100 ? 1 : 10)) * (m < 100 ? 1 : 10))} m` : `${(m / 1000).toFixed(1)} km`);

const away = (s) => !!s.onSurface && s.onSurface !== 'Earth';
// a name can only be picked while it is in the picture: this turns the ship to it
const turnTo = (name) => (s) => (s.mode === 'ship-local' ? [`Turn to ${name}`, `aim:${name}`] : null);
const nearest = (s, ...whats) => (s.nearby ?? []).filter((n) => whats.includes(n.what)).sort((a, b) => a.distM - b.distM)[0] ?? null;
const drives = (s) => !!s.rover?.driving;
const toRover = (s) => (s.rover && !drives(s) ? nearest(s, 'rover') : null);
const intoRover = { say: (t) => (t ? 'Walk up to the rover and tap Drive.' : 'Walk up to the rover (W A S D) and press E to get in.'), way: toRover, done: drives };
const toBridge = (s) => s.wayTo?.(BRIDGE) ?? null, atBridge = (s) => (toBridge(s)?.distM ?? 1e9) < 90;

// s: planetarium.where() with everything near by, { wayTo(place), sun, eclipse } from the page, and { t: seconds into this step,
// had(type, test): has that happened since the step began }
// here(s): still at it? · say(t): what to do, t: by touch · way(s): { distM, bearingDeg } · done(s) · go: [label, what the page does], or go(s) for one
// that is not always offered
export const GUIDES = {
  wuerzburg: { title: 'Würzburg', here: (s) => s.onSurface === 'Earth', steps: [
    { say: (t) => (t ? 'Drag on the left to walk. Go to somebody and tap Talk.' : 'Walk with W A S D, look with the mouse. Go to somebody and press E.'), way: (s) => nearest(s, 'person'), done: (s) => s.had('talk') || drives(s) || atBridge(s) },
    { ...intoRover, done: (s) => drives(s) || atBridge(s) },
    { say: () => 'Down to the Old Main Bridge, the one with the statues. Hedges are optional.', way: toBridge, done: atBridge }],
  end: 'The Old Main Bridge. Locals stand here with a glass of wine. You came by moon rover, which is also fine.' },
  tube: { title: 'Würzburg in a tube', here: (s) => !!s.tube, steps: [
    { say: () => 'Stand still and look up. The town folds over you, which takes a quarter of a minute.', done: (s) => !!s.tube?.closed },
    { say: (t) => (t ? 'The fortress hangs overhead. Aim up there and tap Laser.' : 'The fortress hangs overhead. Aim up there and press F.'), done: (s) => s.had('tube', (e) => e.what === 'shot') }],
  end: 'You have shot at the ceiling, and it lives there. The rover takes you all the way round, 4.6 km.' },
  slowlight: { title: 'Light at 30 km/h', here: (s) => !!s.slowLight, steps: [
    { say: (t) => (t ? 'Push the stick all the way and keep running down the street.' : 'Hold Shift and W and keep running down the street.'), done: (s) => s.slowLight?.beta > 0.7 },
    { say: () => 'Run on, past the speed camera. When it flashes, its light comes after you.', done: (s) => s.slowLight?.flashBehindM != null || s.slowLight?.caught > 0 || s.had('slowlight-camera') },
    { say: (t) => `Now stand still and ${t ? 'tap Flash' : 'press L'}. Watch your own light crawl over the houses.`, done: (s) => s.had('slowflash') }],
  end: 'You are now younger than Würzburg would like. Look back while running, it is worth it.' },
  uncharted: { title: 'Off the map', here: (s) => !!s.uncharted && !s.onSurface, steps: [
    { say: () => 'Sit back. The yellow dots are measured galaxies. Where they end, the violet ones begin, and those are made up.', done: (s) => !!s.uncharted?.bubble },
    { say: () => 'Wait until the ship has stopped in front of the spiral galaxy. It is there for everybody who asks for it by its name.', done: (s) => s.had('arrive') },
    { say: (t) => `${t ? 'Tap' : 'Click'} another violet or turquoise dot and fly there, or land in it.`, done: (s) => s.had('arrive') }],
  end: 'It goes on like this for 40 billion light-years. Every galaxy has a name that leads back to it.' },
  empire: { title: 'Conquest', here: (s) => (s.onSurface ? s.onSurface !== 'Earth' : !!s.course || s.system !== 'Sun' || s.t < 25), steps: [
    { say: () => 'Sit back until you stand on the ground of your future empire.', done: away },
    { say: (t) => (t ? 'Tap Conquer to plant your flag, and stay inside the ring until it is gold. Persuade whoever objects.' : 'Press U to plant your flag, and stay inside the ring until it is gold. Persuade whoever objects with E.'), done: (s) => s.had('conquest', (e) => e.what === 'won') },
    { say: (t) => (t ? 'It is yours. Your first decree: More, then Decree.' : 'It is yours. Press U again for your first decree.'), done: (s) => s.had('decree') }],
  end: 'Long live you. Seen from space, your world now wears a crown.' },
  mars: { title: 'Mars', here: (s) => s.onSurface === 'Mars', steps: [
    intoRover,
    { say: (t) => (t ? 'Drive with the stick. Get 300 m away from the ship.' : 'W A S D drives. Get 300 m away from the ship.'), done: (s) => drives(s) && s.rover.distM > 300 },
    { say: (t) => (t ? 'Now hold Boost over a crest and get all four wheels off the ground.' : 'Now hold Shift over a crest and get all four wheels off the ground.'), done: (s) => s.had('jump') }],
  end: 'Airborne on Mars. The nearest garage is 100 million kilometres away, roughly.' },
  aliens: { title: 'The neighbours', here: (s) => s.course || s.system !== 'Sun' || s.t < 5, steps: [
    { say: () => 'Sit back. The ship flies there and lands by itself, which takes a minute or two.', done: (s) => !!s.onSurface },
    { say: (t) => (t ? 'Go and look for somebody. Tap Talk when you are close.' : 'Go and look for somebody. Press E when you are close.'), way: (s) => nearest(s, 'sage', 'alien'), done: (s) => s.had('talk') }],
  end: 'First contact. It went better than in most films.' },
  spaceport: { title: 'The spaceport', here: (s) => s.course || s.system !== 'Sun' || s.t < 5, steps: [
    { say: () => 'Sit back. The ship flies to a city world and lands by itself, which takes a minute or two.', done: (s) => !!s.onSurface },
    { say: () => 'Walk to the building with the coloured roof and the tower, and go in through the front door.', way: (s) => nearest(s, 'spaceport'), done: (s) => !!s.spaceport?.room },
    { say: (t) => `The bar is through the door on the left. Order something at the counter: ${t ? 'tap Order' : 'press E'}.`, done: (s) => s.had('spaceport', (e) => e.what === 'drink') },
    { say: (t) => `Back in the hall, stand under the departure board. ${t ? 'Tap Read' : 'Press E'} and pick a star. Or stay for another one.`, done: (s) => s.had('spaceport', (e) => e.what === 'depart') }],
  end: 'You have caught your flight. Your luggage has caught another one.' },
  market: { title: 'The market', here: (s) => s.course || s.system !== 'Sun' || s.t < 5, steps: [
    { say: () => 'Sit back. The ship flies to a city world and lands by itself, which takes a minute or two.', done: (s) => !!s.onSurface },
    { say: () => 'Follow the arrow to the coloured lights. The locals step aside, the cars wait.', way: (s) => nearest(s, 'market'), done: (s) => nearest(s, 'market')?.distM < 24 },
    { say: (t) => `Step up to a stall. ${t ? 'Tap Talk' : 'Press E'} to look at the wares.`, way: (s) => nearest(s, 'seller'), done: (s) => s.had('talk', (e) => e.who === 'seller') },
    { say: () => 'Now a second opinion: ask somebody in the crowd, or at the next stall.', done: (s) => s.had('talk') }],
  end: 'You have bought nothing and carry everything in your heart. The sellers would have preferred it the other way round.' },
  alps: { title: 'Grossglockner', here: (s) => s.onSurface === 'Earth', steps: [
    intoRover,
    { say: () => 'Up to the cross on the summit. The rover climbs further than you would think.', way: (s) => s.at?.summit ?? null, done: (s) => s.had('summit') || s.at?.summit?.distM < 25 }],
  end: 'The top. There is a book to sign, and a view that needed no filter.' },
  billiards: { title: 'Planet billiards', here: (s) => s.mode === 'free' && !s.sunGone, steps: [
    { say: (t) => `${t ? 'Put a finger on' : 'Drag'} a planet${t ? ', pull and let go' : ' and let go'}. The longer the pull, the faster it flies.`, done: (s) => s.had('fling') },
    { say: () => 'Now hit something. Venus and the Earth are close neighbours. Were.', done: (s) => s.had('impact') || s.had('collision') }],
  end: 'Direct hit. “Put the planets back” does exactly that.' },
  cat: { title: 'The cat', here: (s) => !!s.cat || s.t < 20, steps: [
    { say: (t) => `She is thinking about it. ${t ? 'Tap' : 'Press'} No! and see how much that helps.`, done: (s) => s.cat?.no > 0 || s.cat?.fallen > 0 },
    { say: () => 'Now watch it fall. In space, “down” is the Sun.', done: (s) => s.cat?.fallen > 0 },
    { say: () => 'It is not her fault, says her face. Stroke her.', done: (s) => !!s.cat?.purring }],
  end: 'She purrs. The planet is still gone. Choose her next one under “Next, please”, or shoo her.' },
  collision: { title: 'Two galaxies', here: (s) => !!s.collision || s.t < 20, steps: [
    { say: () => 'Watch them fall towards each other. The first pass comes by itself.', done: (s) => s.collision?.passes?.length > 0 },
    { say: () => 'Now press Delete dark matter, and see what held a galaxy together.', done: (s) => s.collision?.darkMatter === false }],
  end: 'Without dark matter nothing holds the stars. Bring it back, or begin differently.' },
  pizza: { title: 'Pizza express', here: (s) => !!s.pizza || s.t < 8, steps: [
    { say: () => 'The ship flies to the pizzeria by itself. Give it a minute.', done: (s) => s.pizza?.phase === 'flying' },
    { say: (t) => (t ? 'Hold Faster, and Slower before the door. Whose clock runs slowest?' : 'Hold W to fly, and S to brake before the door. Whose clock runs slowest?'), done: (s) => s.pizza?.phase === 'done' }],
  end: 'Delivered. “Next customer” is even closer to the hole.' },
  eclipse: { title: 'Solar eclipse', here: (s) => !!s.eclipse || s.t < 12, steps: [
    { say: (t) => `The dark spot on the Earth is the Moon’s shadow. ${t ? 'Tap' : 'Press'} Stand in its way.`, done: (s) => !!s.eclipse?.here },
    { say: () => 'Look up at the Sun and wait for the shadow. Here you may.', done: (s) => !!s.eclipse?.here?.totality }],
  end: 'Totality. It lasts minutes, so do not read this.' },
  terraform: { title: 'Green Mars', here: (s) => s.onSurface === 'Mars' || !s.onSurface, steps: [
    { say: () => 'Watch the seas fill. A thousand years pass in half a minute.', done: (s) => (s.mars?.year ?? 0) >= 990 },
    { say: () => 'Go down and stand on it. Bring rubber boots.', go: ['Take me there', 'mars'], done: (s) => s.onSurface === 'Mars' }],
  end: 'Grass on Mars, invented but well watered. The slider takes the years back.' },
  oops: { title: 'No Sun', here: (s) => !s.onSurface, steps: [
    { say: () => 'Nothing holds the planets any more. Watch them leave in straight lines.', done: (s) => s.t > 14 || !s.sunGone && s.t > 3 },
    { say: () => 'Seen enough? Put the Sun back, with the red button.', done: (s) => !s.sunGone }],
  end: 'The Sun is back. Nobody has to know.' },
  histories: { title: 'Another Earth', here: (s) => !!s.history || s.mode === 'ship-local' || s.t < 6, steps: [
    { say: () => 'Pick a branch of the tree and compare it with our Earth. Then jump across.', done: (s) => !!s.history },
    { say: (t) => (t ? 'You are in another history. Tap Land and have a look, or go back home.' : 'You are in another history. Press L to land and have a look, or go back home.'), done: (s) => !!s.onSurface || !s.history }],
  end: 'So that is how it could have gone (invented). Back home, everything is as it was.' },
  sun: { title: 'The old Sun', here: (s) => !s.onSurface && s.mode === 'free', steps: [
    { say: () => 'Pull the slider to the right until the Sun is a red giant. Mind Mercury.', done: (s) => s.sun?.radius > 20 },
    { say: () => 'Now look at what became of the Earth, then go back to today.', done: (s) => !s.sun || s.sun.age < 5 }],
  end: 'Home again. There are about five billion years left, so no rush.' },
  backstage: { title: 'Behind the sky', here: (s) => !!s.backstage || s.mode === 'ship-interstellar', steps: [
    { say: (t) => `There is a tear in the canvas. ${t ? 'Hold Faster' : 'Hold W'} and fly right through it.`, done: (s) => !!s.backstage },
    { say: (t) => `The note says do not touch the lever. ${t ? 'Go there and tap Pull the lever.' : 'Go there (W A S D) and press E.'}`, done: (s) => s.had('backstage', (e) => e.what === 'gravity') },
    { say: (t) => `The crew has its break at the back. ${t ? 'Go to somebody and tap Talk.' : 'Go to somebody and press E.'}`, done: (s) => s.had('backstage', (e) => e.what === 'talk') }],
  end: 'Now you know how it is made. The way out is the tear. Leave the lever as you like it.' },
  // the first time anybody sets out (src/game/expedition.js)
  expedition: { title: 'First expedition', here: (s) => !!s.expedition?.on, steps: [
    { say: (t) => (t ? 'Pick a world: tap the name Mars, then Fly there.' : 'Pick a world: click the name Mars, then press J.'), go: turnTo('Mars'), done: (s) => away(s) || (s.near !== 'Earth' && s.near !== 'Moon' && s.altKm < 40000) },
    { say: (t) => (t ? 'Tap Land. The ship does the rest.' : 'Press L to land. The ship does the rest.'), done: away },
    { say: (t) => (t ? 'Tap Scan. It shows what lies around here.' : 'Press X to scan. It shows what lies around here.'), done: (s) => away(s) && (!!nearest(s, 'find', 'ruin') || s.expedition?.bag?.n > 0 || s.had('expedition', (e) => e.what === 'find')) },
    { say: (t) => (t ? 'Follow the light to a find and tap Pick up.' : 'Follow the light to a find and press E.'), way: (s) => nearest(s, 'find', 'ruin'), done: (s) => s.expedition?.bag?.n > 0 || s.expedition?.aboard?.n > 0 },
    { say: () => 'Take more, or go back. The ship refills your air and keeps the finds.', way: (s) => s.at?.ship ?? null, done: (s) => s.expedition?.aboard?.n > 0 },
    { say: (t) => (t ? 'Now home: Take off, tap the name Earth, then Land.' : 'Now home: T takes off, click the name Earth, then press L.'), go: turnTo('Earth'), done: (s) => s.had('expedition', (e) => e.what === 'home') }],
  end: null },
};

const LOST = 4, FAREWELL = 14;      // s: this long somewhere else and it is over; the last words stay this long
// the order of things, without a page: step(state, dt) → { step, of, text, way, go, end } or null
export function createSteps({ touch = () => false } = {}) {
  let id = null, k = 0, t = 0, lost = 0, seen = false, over = 0, log = [];
  const stop = () => { id = null; log = []; };
  return {
    get id() { return id; }, get over() { return over > 0; }, stop,
    start(which) { stop(); if (!Object.hasOwn(GUIDES, which)) return false; id = which; k = 0; t = lost = over = 0; seen = false; return true; },
    event(e) { if (id && !over) log.push(e); },
    step(where, dt) {
      if (!id) return null; const g = GUIDES[id];
      if (over > 0) { over -= dt; if (over <= 0) { stop(); return null; } return { title: g.title, step: g.steps.length, of: g.steps.length, text: g.end, end: true }; }
      t += dt; const s = { ...where, t, had: (type, test = () => true) => log.some((e) => e.type === type && test(e)) };
      const finished = g.steps[k].done(s);                          // (asked first: the last step of an expedition ends it)
      if (!finished) { if (g.here(s)) { seen = true; lost = 0; } else if (seen && (lost += dt) > LOST) { stop(); return null; } }
      if (!seen && !finished) { if (t > 90) stop(); return null; }                       // still loading
      if (finished) { k++; t = 0; log = []; if (k === g.steps.length) { if (!g.end) { stop(); return null; } over = FAREWELL; return this.step(where, 0); } }
      const now = g.steps[k]; return { title: g.title, step: k + 1, of: g.steps.length, text: now.say(touch()), way: now.way?.(s) ?? null, go: (typeof now.go === 'function' ? now.go(s) : now.go) ?? null };
    },
  };
}

// host: where(), touch(), go(what), ideas()
export function createGuide({ root, host }) {
  root.innerHTML = '<p class="gd-head"><b></b><span></span></p><p class="gd-text" role="status"></p><p class="gd-way" aria-hidden="true"></p><button type="button" class="gd-go"></button><button type="button" class="gd-close" aria-label="Close these hints">×</button>';
  const $ = (q) => root.querySelector(q), title = $('.gd-head b'), count = $('.gd-head span'), text = $('.gd-text'), way = $('.gd-way'), go = $('.gd-go'), steps = createSteps({ touch: host.touch });
  let wait = 0, now = null, todo = null; const put = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  for (const b of [go, $('.gd-close')]) for (const type of ['mousedown', 'keydown']) b.addEventListener(type, (e) => { if (type === 'mousedown' || e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); if (type === 'mousedown') e.preventDefault(); });
  const api = {
    start(id) { wait = 0; now = null; root.hidden = true; return steps.start(id); },
    stop() { steps.stop(); now = null; root.hidden = true; },
    event: (e) => steps.event(e), get id() { return steps.id; },
    get state() { return now && { idea: steps.id, step: now.step, of: now.of, text: now.text, done: !!now.end, ...(now.way && { distM: Math.round(now.way.distM) }) }; },
    update(dt) {
      if (!steps.id || (wait += dt) < 0.3) return; const n = steps.step(steps.over ? {} : host.where(), wait); wait = 0; now = n; root.hidden = !n; if (!n) return;
      root.classList.toggle('end', !!n.end); put(title, n.title); put(count, n.end ? 'done' : `${n.step} / ${n.of}`); put(text, host.words?.(n.text) ?? n.text);
      const w = n.way; way.hidden = !w; if (w) put(way, `${Number.isFinite(w.bearingDeg) ? `${arrowAt(w.bearingDeg)} ` : ''}${farText(w.distM)}`);
      todo = n.end ? ['More ideas', 'ideas'] : n.go; go.hidden = !todo; if (todo) put(go, todo[0]);
    },
  };
  go.onclick = () => { const what = todo?.[1]; go.blur(); if (what === 'ideas') { api.stop(); host.ideas(); } else if (what) host.go(what); };
  $('.gd-close').onclick = (e) => { e.currentTarget.blur(); api.stop(); };
  root.hidden = true; return api;
}
