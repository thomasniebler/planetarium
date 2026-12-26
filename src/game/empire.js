// Conquering planets, and founding a dynasty the way Zeus did. All of it is invented. Here are the rules and what there is to say
// about them, without graphics: what one owns, how a siege goes, who rules where, and who has whose eyes. On the ground: reign.js.
const HOUR = 36e5;
export const COURT_MOST = 3, WORLDS_MOST = 500, GODS_MOST = 40, REFUSED_MOST = 300, HOLD_R = 14;
export const RANKS = [[0, 'Tourist'], [1, 'Owner of one world'], [2, 'Regional manager'], [3, 'Emperor on probation'], [5, 'Emperor'], [8, 'Galactic Emperor (self-employed)'], [12, 'Zeus, acting']];
export const rankOf = (n) => RANKS.findLast(([least]) => n >= least)[1];
export const GIFTS = {
  thunder: { name: 'thunder', does: 'throws lightning at whatever wants to eat you' },
  charm: { name: 'charm', does: 'wins over objectors just by standing there' },
  wings: { name: 'winged boots', does: 'makes you jump twice as high' },
  gold: { name: 'the golden touch', does: 'doubles every tribute' },
};
const STEMS = ['Herak', 'Pers', 'Achil', 'Orph', 'Thes', 'Hel', 'Pollux', 'Dionys', 'Atalant', 'Minos', 'Aene', 'Kast'], ENDS = { lantern: ['ael', 'iven', 'othyr'], murrak: ['umog', 'grek', 'ubor'], ikkar: ['ikka', 'axxi', 'rrek'], myco: ['oshu', 'umbo', 'ulum'], ool: ['ooli', 'ulo', 'oom'], pip: ['ipip', 'iki', 'itz'] };
const LAST = ['the Unplanned', 'Half-Price', 'Lightning-Allergic', 'Breaker of Chairs', 'the Reasonably Strong', 'of the Good Hair', 'Slayer of Snacks', 'Who Has Your Nose', 'the Punctual', 'Two-Thirds'];
const roll = (seed) => { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export function godFrom(seed, folk) { const r = roll(seed), of = (a) => a[Math.floor(r() * a.length)]; return { name: `${of(STEMS)}${of(ENDS[folk] ?? ENDS.lantern)} ${of(LAST)}`, gift: of(Object.keys(GIFTS)) }; }

// ---- what comes out of the storage may be anything
const text = (v, most = 120) => (typeof v === 'string' && v ? v.slice(0, most) : null), whole = (v, most = 1e9) => (Number.isFinite(v) && v >= 0 ? Math.min(most, Math.floor(v)) : 0);
export function soundEmpire(a) {
  const out = { worlds: {}, gods: [], expecting: null, refused: Array.isArray(a?.refused) ? a.refused.filter((r) => text(r, 300)).map((r) => r.slice(0, 300)).slice(-REFUSED_MOST) : [] };
  for (const [k, w] of Object.entries(a?.worlds ?? {}).slice(0, WORLDS_MOST)) if (w && k.includes('/')) out.worlds[k.slice(0, 160)] = { since: whole(w.since, 1e14), paid: whole(w.paid, 1e14), got: whole(w.got), statue: w.statue === true, shots: whole(w.shots, 99), folk: text(w.folk, 20) };
  for (const g of Array.isArray(a?.gods) ? a.gods.slice(0, GODS_MOST) : []) if (text(g?.name) && Object.hasOwn(ENDS, g.folk) && Object.hasOwn(GIFTS, g.gift) && Number.isFinite(g.seed)) out.gods.push({ name: text(g.name), folk: g.folk, parent: text(g.parent) ?? 'somebody', world: text(g.world) ?? '', gift: g.gift, seed: whole(g.seed, 2 ** 32), rules: Object.hasOwn(out.worlds, g.rules) ? g.rules : null });
  let along = 0; out.gods = out.gods.filter((g) => g.rules || ++along <= COURT_MOST);
  const x = a?.expecting; if (x && Object.hasOwn(ENDS, x.folk) && Number.isFinite(x.seed)) out.expecting = { left: Math.min(60, whole(x.left, 60)), folk: x.folk, parent: text(x.parent) ?? 'somebody', world: text(x.world) ?? '', seed: whole(x.seed, 2 ** 32) };
  return out;
}

// kept: from soundEmpire (progress.js), changed in place. away(): is this another universe or history, where nothing counts?
export function createEmpire({ kept = soundEmpire(null), save = () => {}, now = Date.now, dice = Math.random, away = () => false } = {}) {
  const e = kept, own = (key) => Object.hasOwn(e.worlds, key), along = () => e.gods.filter((g) => !g.rules), ruler = (key) => e.gods.filter((g) => g.rules === key);
  return {
    raiding: false,         // on the way to conquer something: whoever comes from the sheet has the button in front
    get away() { return !!away(); }, set away(f) { away = f; }, own: (key) => !away() && own(key), world: (key) => (own(key) ? e.worlds[key] : null), along, ruler,
    get expecting() { return e.expecting; }, get count() { return Object.keys(e.worlds).length; }, get rank() { return rankOf(Object.keys(e.worlds).length); },
    take(key, folk = null) { if (away() || own(key)) return false; const t = now(); e.worlds[key] = { since: t, paid: t, got: 0, statue: false, shots: 0, folk }; save(); return true; },
    lose(key) { if (!own(key)) return false; delete e.worlds[key]; for (const g of e.gods) if (g.rules === key) { if (along().length < COURT_MOST) g.rules = null; else e.gods = e.gods.filter((q) => q !== g); } save(); return true; },
    statue(key) { if (!this.own(key) || e.worlds[key].statue) return false; e.worlds[key].statue = true; save(); return true; },
    // how many pieces of tribute have piled up since the last visit: one an hour, at most 99
    tribute(key) {
      const w = this.own(key) ? e.worlds[key] : null; if (!w) return 0; const h = Math.min(99, Math.floor(Math.max(0, now() - w.paid) / HOUR)); if (!h) return 0;
      const n = h * ([...along(), ...ruler(key)].some((g) => g.gift === 'gold') ? 2 : 1); w.paid = now(); w.got += n; save(); return n;
    },
    // whoever shoots at the people there: the third time they leave, unless a demigod keeps the place together
    shot(key) { const w = this.own(key) ? e.worlds[key] : null; if (!w) return null; w.shots++; if (w.shots >= 3 && !ruler(key).length) { this.lose(key); return 'revolt'; } save(); return w.shots >= 3 ? 'held' : 'anger'; },
    // ---- the dynasty. A no is final, on the next visit too
    refused: (key, name) => e.refused.includes(`${key}: ${name}`.slice(0, 300)),
    refuse(key, name) { if (this.refused(key, name)) return; e.refused.push(`${key}: ${name}`.slice(0, 300)); if (e.refused.length > REFUSED_MOST) e.refused.shift(); save(); },
    room: () => along().length + (e.expecting ? 1 : 0) < COURT_MOST && e.gods.length < GODS_MOST,
    expect(folk, parent, world) { if (!this.room() || e.expecting) return false; e.expecting = { left: 26, folk, parent, world, seed: Math.floor(dice() * 2 ** 32) }; save(); return true; },
    // the time runs only while one is on foot somewhere. Returns the newborn (who is anything but small) once it is due
    wait(dt) { const x = e.expecting; if (!x || (x.left -= dt) > 0) return null; const { left, ...of } = x, g = { ...of, ...godFrom(x.seed, x.folk), rules: null }; e.expecting = null; e.gods.push(g); save(); return g; },
    appoint(g, key) { if (!this.own(key) || g.rules || ruler(key).length) return false; g.rules = key; save(); return true; },
    recall(g) { if (!g.rules || along().length >= COURT_MOST) return false; g.rules = null; save(); return true; },
    get state() {
      return { rank: this.rank, worlds: Object.entries(e.worlds).map(([key, w]) => { const [star, ...name] = key.split('/'); return { key, star, name: name.join('/'), since: new Date(w.since).toISOString().slice(0, 10), tribute: w.got, statue: w.statue, ruler: ruler(key)[0]?.name ?? null }; }),
        demigods: e.gods.map((g) => ({ name: g.name, people: g.folk, parent: g.parent, bornOn: g.world, gift: GIFTS[g.gift].name, does: GIFTS[g.gift].does, rules: g.rules })), expecting: e.expecting ? { parent: e.expecting.parent, inS: Math.ceil(e.expecting.left) } : null };
    },
  };
}

// A siege is an argument about a flag. people: does anybody live here who could object?
export function createSiege(people) {
  let away = 0;
  return {
    progress: 0, people,
    // inside: does the conqueror stand by the flag; objectors: how many stand there who are not convinced yet
    step(dt, { inside, objectors = 0 }) {
      if (!inside) { this.progress = Math.max(0, this.progress - 0.02 * dt); return (away += dt) > 10 ? 'lost' : null; } away = 0;
      this.progress = Math.max(0, this.progress + (people ? 1 / 38 - 0.01 * objectors : 1 / 13) * dt); return this.progress >= 1 ? 'won' : null;
    },
    get leaving() { return away > 0 ? 10 - away : null; }, martyr() { this.progress = Math.max(0, this.progress - 0.25); },
  };
}

// ---- words ----------------------------------------------------------------------------------------------------------------
export const WORDS = {
  begin: ['You plant the flag. Stay with it until nobody objects any more.', 'The flag stands. Technically this is an invasion. Emotionally it is a picnic.'],
  empty: ['Nobody lives here. The rocks have been given 13 seconds to object.', 'You plant the flag and wait for resistance. A pebble looks at you in a certain way.'],
  leaving: 'An emperor who walks away from the flag is called a hiker. Back!',
  caught: 'An emperor who is carried off cannot hold a flag. It falls over, embarrassed for you.',
  lost: ['The flag falls over. History will call it “the short one”.', 'You left. The locals fold your flag neatly and keep it as a tablecloth.'],
  wonEmpty: ['{w} is yours. The population of zero cheers.', '{w} is yours. Everything on it now belongs to you, including the maintenance.', 'Conquered! {w} surrenders without a word. It has no words.'],
  martyr: 'Now there is a martyr, with a song and a small parade. That sets you back.',
  revolt: ['{w} has declared independence. Shooting your own subjects counts against you in the staff survey.', 'Revolution! {w} is free. They sent a card. It says “no hard feelings” and is on fire.'],
  held: '{g} talks the crowd out of a revolution. You owe somebody a very nice chair.',
  anger: ['Your subjects are taking notes. In red.', 'A murmur goes round. It contains the word “guillotine”, with the correct spelling.'],
  earth: ['The Earth: conquest only in writing, form K-17, in triplicate. Alexander, Napoleon and two mice are ahead of you in the queue.', 'You unfold the flag. Somebody from the public order office asks for your permit. You fold the flag.'],
  elsewhere: 'This is another universe. Your counterpart already owns this place, and you do not want to meet their lawyers.',
  statue: ['Decree number 1: a statue. Of you. In gold. Modesty can be decree number 2.', 'A golden statue rises. The nose is a bit too large. Nobody dares to say it.'],
  decrees: ['Decree: gravity stays. You feel generous today.', 'Decree: Mondays are abolished. The day after Sunday is now called “Oops”.', 'Decree: everyone gets a chair. This turns out to be the most popular thing any emperor has ever done.', 'Decree: the horizon shall be a little further away. The Ministry of Horizons is working on it.',
    'Decree: taxes are to be paid in compliments. The treasury blushes.', 'Decree: your ship is now a holy site. Please do not lick it.', 'Decree: silence! … Fine. Decree: a little less noise after ten.', 'Decree: all maps shall show your landing site in the middle. It already was, on yours.'],
  tribute: 'Tribute since your last visit: {t}.',
};
// what the peoples say to it: against (they object), yields (they have been won over), treaty (it is done), tribute
export const FOLK = {
  lantern: { against: ['“We are not against you. We would just like to understand the flag first. All of it. Slowly.”', '“A riddle: who owns the river? — Take your time. We took 900 years.”', '“You may have the planet. May we keep the evenings?”'], yields: ['“That is a good answer. It was not an answer, but it was good.” The lantern is raised to you.', '“Very well. We have been conquered before. Tea was at four then, too.”'], treaty: 'The Lanternfolk surrender with great kindness. You are Emperor of {w}, and it is your turn to make the tea.', tribute: '{n} lantern-seeds and one riddle about you' },
  murrak: { against: ['“Conquests are Counter 9. Counter 9 is closed.”', '“This flag is A3. Flags are A4.”', '“An invasion needs two witnesses and a pet. Do you have a pet?”'], yields: ['“Stamped. You are now a lawful tyrant until Thursday.”', '“Everything seems to be in order. How disappointing.”'], treaty: 'The Murrak have approved your conquest. You are Emperor of {w}, reference number 48,114, renewable yearly.', tribute: '{n} receipts, each confirming the one before' },
  ikkar: { against: ['“You have not even shouted. Who conquers without shouting?”', '“My square. MINE. You may conquer the square next to it.”', '“The last conqueror stood right there. That is him, under the good chairs.”'], yields: ['“HA! That was nearly frightening.” The spear is lowered. “I will follow you, or eat you. Follow, for now.”', '“You talk like someone with a longer spear. I respect that.”'], treaty: 'The Ikkar bang their spears together. You are Warlord of {w}. The previous one retires, with sauce.', tribute: '{n} grilled somethings and a tooth (theirs, voluntary)' },
  myco: { against: ['“We object. And so do we. And we, over there.”', '“You cannot conquer us. You are standing on us.”', '“We had a vote. We won.”'], yields: ['“We have changed our mind. We have only the one.”', '“Fine. You may be a mushroom. That is what emperor means, no?”'], treaty: 'The Myco agree unanimously, as always. You are Emperor of {w} and, legally, a mushroom.', tribute: '{n} spores with your face on them' },
  ool: { against: ['It turns a deep, thoughtful “no”.', '“We have eight arms and none of them is raised.”', 'It flashes a long argument in ultraviolet. You nod in the wrong places.'], yields: ['It turns gold, from the head down. That is either a yes or a sunburn.', '“You may rule the surface. We never cared for the surface.”'], treaty: 'The Ool glow in your colours, a little too brightly. You are Emperor of {w}. All eight hands have been shaken.', tribute: '{n} shells, sorted by feeling' },
  pip: { against: ['“How much for the flag? And the pole? And you?”', '“We already sold this planet. Twice. Get in line, big one.”', '“Conquer, conquer, everybody wants to conquer, nobody wants to carry.”'], yields: ['“Deal! You get the planet, I get your left glove.” Your left glove is already gone.', '“Sold! No returns.”'], treaty: 'The Pip have sold you {w}. You do not remember paying. You are Emperor now, and somebody has your watch.', tribute: '{n} things that used to be in your ship' },
};
// Zeus came as a swan, a bull and a shower of gold, and never asked. Whoever does it here asks, and a no is a no
export const SHAPES = [
  { as: 'a swan', line: 'You spread your arms and do the swan. It worked for Zeus. The helmet does not help.', colours: [0xffffff, 0xe8f0ff, 0xffd46a] },
  { as: 'a golden rain', line: 'You empty a bag of glitter over yourself: golden rain, the classic. You will find it in the suit for years.', colours: [0xffd46a, 0xffb020, 0xfff2b0] },
  { as: 'a bull', line: 'You put two fingers to your helmet and snort. A white bull, very mythical. Somebody holds your drink.', colours: [0xffffff, 0xd8c8b0, 0xff8a5c] },
  { as: 'a cloud', line: 'You vent a little air and become a mysterious cloud. Rather small, but mysterious.', colours: [0xc8d4e8, 0xffffff, 0x9fb4d8] },
  { as: 'yourself', line: 'You come as yourself, without any disguise. Zeus would find that perverse.', colours: [0xff7ad9, 0xffd46a, 0x7ae0ff] },
];
export const COURT = {
  early: ['“We have not even talked yet,” says {n}. (E first. Olympus was in too much of a hurry as well.)', '{n} looks behind them, to see whom you mean. Perhaps say hello first. (E)'],
  afraid: ['{n} takes a step back. That is an answer, and you respect it.'],
  react: ['{n} laughs, or has a cough. Ask, if you mean it.', '{n} looks at you for a long time, and then for a little longer. Ask, if you mean it.', '{n}: “Does that usually work?” Ask, if you mean it.'],
  yes: ['You ask. {n}: “Yes. But no swans.”', 'You ask. {n}: “I thought you never would. Yes.”', 'You ask. {n} consults the stars, which are busy. “Yes.”'],
  no: ['You ask. {n}: “No. But you may finish the dance.” A no is a no, even for thunder gods.', 'You ask. {n}: “That is kind of you. No.” You bow and mean it. That already puts you ahead of Zeus.'],
  again: ['{n} has said no, and it still means no. The view is nice, though.'],
  ruler: ' (You rule this place, so you ask twice. It is still a yes.)',
  curtain: ['Clouds. Thunder. A tasteful distance.', 'The clouds draw a curtain. This is a public website.', 'Meanwhile, here is some weather.'],
  after: ['The clouds part. Your hair is on backwards, inside the helmet. {n} hums.', 'It is suddenly a very clear day. {n} hands you back your left boot.'],
  ache: ['You have a headache. A remarkably armoured one.', 'Something is knocking on your helmet. From the inside. (Ask Zeus about Athena.)'],
  born: 'Your helmet goes PING. Out steps {g}, fully grown, in armour, and already with opinions. Other parent: {p}. Divine gift: {f}, which {d}.',
  full: 'Three demigods share your cabin already, and one bathroom. Give one a world to rule first.',
  expecting: 'One headache at a time.',
};
export const GOD = {
  talk: ['“I strangled two snakes this morning. They were scarves. I panicked.”', '“Is there a labour? I was told there would be labours.”', '“I have your eyes. Do you want them back?”', '“My other parent sends greetings and asks whether you have eaten.”', '“I could lift this planet. I would only need somewhere to stand.”', '“Half god means I pay half price. I checked.”'],
  rules: ['{g} takes over {w}. The first official act is a holiday. The second is a bigger holiday.', '{g} sits down on a rock. It is a throne now. {w} is in good hands, two of them.'],
  back: ['{g} hands over the keys to {w} and comes along. Somebody left the oven on.'], cabin: '{g} would love to come, but three demigods already share your cabin.',
  along: ['{g} climbs out of the ship and asks whether there are monsters.', '{g} is already here. {g} took the short way, through the roof.'],
  bolt: ['{g} throws a bolt of lightning. The {c} remembers an appointment.', '“HANDS OFF MY PARENT!” {g} points at the sky, and the sky agrees.'],
};
