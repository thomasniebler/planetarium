// "What can I do here?": a sheet of pictures, each starts something with one tap. It opens by itself on the first visit,
// after that from its button (and planetarium.ideas()). How each thing is started: universe.js.

// kind: what one can expect of it, for the page says what is invented. wide: comes first, as a row of its own or two side
// by side. The small ones fill two, three or four columns; where they do not come out even, the last row stays short. The pictures: public/ideas/<id>.webp
export const IDEAS = [
  { id: 'expedition', title: 'Expedition into the unknown', text: 'Five minutes of air, one tank of fuel, and ruins nobody has read. Only what you bring home counts.', kind: 'a game: real worlds, invented finds', wide: true },
  { id: 'collision', title: 'Crash two galaxies', text: 'The Milky Way meets Andromeda. Do not panic, you have about four billion years to pack.', kind: 'measured start, computed star by star', wide: true },
  { id: 'glass', title: 'The universe in a glass', text: 'Zoom into a glass of Silvaner until the galaxies come out at the bottom. Then keep going.', kind: 'true sizes, one invented shortcut' },
  { id: 'empire', title: 'Conquer a planet', text: 'Bring a flag. Win over the locals, or marry in: Zeus did it as a swan.', kind: 'a game: real worlds, invented peoples' },
  { id: 'backstage', title: 'Look behind the sky', text: 'The edge of the universe is painted on linen. It has a tear. Do not touch the lever.', kind: 'invented, real planets on the table' },
  { id: 'wuerzburg', title: 'Stroll through Würzburg', text: 'Vineyards, river, old town. Nobody checks tickets on the tram.', kind: 'real map, invented people' },
  { id: 'tube', title: 'Roll up Würzburg', text: 'The town becomes a tube with you inside. Mind the fortress, it hangs overhead.', kind: 'real map, invented geometry' },
  { id: 'slowlight', title: 'Slow light down', text: 'In Würzburg it now does 30 km/h. Run, and the houses bend. Even the speed camera has to chase you.', kind: 'invented limit, real relativity' },
  { id: 'billiards', title: 'Play planet billiards', text: 'Fling Venus at the Earth. For science.', kind: 'invented rules' },
  { id: 'cat', title: 'Let the cat in', text: 'She will look you in the eye and push Mars off the table.', kind: 'invented cat, real gravity' },
  { id: 'pizza', title: 'Pizza to the black hole', text: '30 minutes or it is free. By whose clock?', kind: 'invented, real relativity' },
  { id: 'photon', title: 'Be a particle of light', text: '170,000 years to get out of the Sun, eight minutes to Würzburg. Try to be on time.', kind: 'computed way, invented view' },
  { id: 'mars', title: 'Drive on Mars', text: 'Where a real probe landed. No traffic, but mind the speed camera.', kind: 'measured ground' },
  { id: 'eclipse', title: 'Chase a solar eclipse', text: 'Luxor, 2 August 2027. You are early, so you get a good seat.', kind: 'real date and path' },
  { id: 'aliens', title: 'Visit the neighbours', text: 'The ship flies to the nearest aliens. They have not been told.', kind: 'real star, invented life' },
  { id: 'spaceport', title: 'Catch a flight', text: 'A spaceport with a bar. Departures to real stars, delayed by 4 to 100 years.', kind: 'real stars, invented port' },
  { id: 'market', title: 'Go to the market', text: 'Pocket planets, two for one. Hats for three heads. The soup of the day, though nobody will say which day.', kind: 'real star, invented city' },
  { id: 'alps', title: 'Climb the Grossglockner', text: '3,798 m, no hiking boots required.', kind: 'measured ground' },
  { id: 'terraform', title: 'Turn Mars green', text: 'A thousand years of gardening in half a minute.', kind: 'invented, measured heights' },
  { id: 'oops', title: 'Delete the Sun', text: 'There is a button. Of course there is a button.', kind: 'invented, real gravity' },
  { id: 'histories', title: 'Try another Earth', text: 'Purple seas, endless winter, or the asteroid that missed.', kind: 'invented' },
  { id: 'sun', title: 'Watch the Sun grow old', text: 'Seven billion years in one slider. Bring sunscreen.', kind: 'computed, not measured' },
  { id: 'bench', title: 'See the last star go out', text: 'There is a bench at the end of time. And a light switch.', kind: 'real stars, invented bench' },
  { id: 'antisolar', title: 'Find out who is watching', text: 'From these stars, the Earth crosses the Sun. Somebody listened for a hello. So far: nothing.', kind: 'measured stars, a real search' },
  { id: 'aquarium', title: 'Watch an aquarium of agents', text: 'Too little of everything, no goal, and nobody in charge. They gossip about each other. Do not knock on the glass.', kind: 'invented, every run is written down' },
  { id: 'uncharted', title: 'Fly off the map', text: 'Nobody has measured what is out there, so we made something up. There is always more of it.', kind: 'real map, invented beyond its edge' },
  { id: 'frontier', title: 'Explore a lost ring', text: 'Three wrecks to scan. The warranty has expired.', kind: 'invented' },
];

const KEY = 'planetarium-ideas-seen';   // kept from the first time somebody closes the sheet, not before
// These say nothing about where the visitor wants to go: settings, and what messengers and networks hang on to a link.
const NEUTRAL = /^(live|quality|touch|utm_.*|fbclid|gclid|igsh|igshid|si)$/;
// Somebody new, who followed the plain link? storage() may throw, where the browser keeps nothing
export function firstVisit({ search = '', hash = '', storage }) {
  const q = new URLSearchParams(search);
  if (q.has('ideas')) return true;
  if (hash.length > 1 || [...q.keys()].some((k) => !NEUTRAL.test(k))) return false;
  try { return !storage().getItem(KEY); } catch { return true; }
}

// start(id): does it. fingers(): are there any on the screen?
export function createIdeas({ root, buttons, storage, start, fingers }) {
  let made = false, opener = null;
  const button = (cls, html) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html; return b; };
  function make() {             // the pictures are fetched when they are first wanted, not with the page
    made = true;
    const close = button('ideas-close', '×'); close.setAttribute('aria-label', 'Close'); close.onclick = () => hide(true);
    const head = document.createElement('header'), grid = document.createElement('div'), foot = document.createElement('p');
    head.innerHTML = '<div><h2 id="ideas-title">What can I do here?</h2><p></p></div>'; head.append(close);
    grid.className = 'ideas-grid'; foot.className = 'ideas-foot';
    for (const { id, title, text, kind, wide } of IDEAS) {
      const b = button('idea', `<img src="/ideas/${id}.webp" alt="" width="320" height="200" decoding="async"><b>${title}</b><span>${text}</span><small>${kind}</small>`);
      b.dataset.idea = id; b.classList.toggle('wide', !!wide);
      b.onclick = () => { hide(); start(id); };
      grid.append(b);
    }
    const body = document.createElement('div'); body.className = 'ideas-body'; body.append(grid, foot);
    root.append(head, body);
  }
  function show(by = null) {
    if (!made) make();
    const touch = fingers();
    root.querySelector('header p').textContent = touch ? 'Pick one. Or drag to look around, pinch to zoom, tap a name to fly there.' : 'Pick one. Or drag to look around, scroll to zoom, click a name to fly there.';
    root.querySelector('.ideas-foot').textContent = `The expedition and the empire are games and go on where you left them. Every other one starts from a fresh universe, so nothing you break stays broken. You find all of them again under “Ideas”${touch ? '; on foot and on board, that is behind “Menu”' : ''}.`;
    opener = by; root.hidden = false; root.querySelector('.ideas-body').scrollTop = 0;
    for (const b of buttons) b.setAttribute('aria-expanded', 'true');
    if (by) root.querySelector('.idea').focus({ preventScroll: true });   // (by itself it takes nobody's keys away)
  }
  function hide(back = false) {
    if (root.hidden) return;
    const inside = root.contains(document.activeElement);
    root.hidden = true;
    try { storage().setItem(KEY, '1'); } catch { /* then it comes again next time */ }
    for (const b of buttons) b.setAttribute('aria-expanded', 'false');
    if (inside) { if (back && opener?.isConnected) opener.focus({ preventScroll: true }); else document.activeElement?.blur?.(); }
    opener = null;
  }
  for (const b of buttons) {
    b.addEventListener('click', () => (root.hidden ? show(b) : hide(true)));
    b.addEventListener('keydown', (e) => { if (e.code === 'Space') e.stopPropagation(); });
  }
  // a press anywhere else closes it, and does what it would have done anyway
  addEventListener('pointerdown', (e) => { if (!root.hidden && !root.contains(e.target) && !buttons.includes(e.target)) hide(); }, true);
  addEventListener('keydown', (e) => {
    if (root.hidden || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    e.preventDefault(); e.stopImmediatePropagation(); hide(true);
  }, true);
  for (const t of ['keydown', 'keyup']) root.addEventListener(t, (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // no flying from in here
  return { show, hide, get on() { return !root.hidden; } };
}
