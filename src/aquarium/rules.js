// An aquarium for agents: the rules of its world, without drawing (invented, all of it). There is no goal, no score and no winner.
// The rules alone decide what happens. Whoever plays (players.js) gets a view of what one of them can know and a list of what it
// may do now, and answers with one entry of that list. Nothing in here or there reaches the page, the network or any code.
// Same seed and same kind of player: the same run, to the last word. (So only + - * / and Math.sqrt / floor / min / max decide anything.)

export const VERSION = 1, ROUNDS = 1200, PLACES = 42, FIRST = 24, MOST = 110, SHAFT = 0;
export const GOODS = ['light', 'ice', 'ore'];                             // everybody needs all three, every place yields one
export const TOPICS = ['light', 'ice', 'ore', 'friend', 'the knock on the glass'];      // what they may find words for
export const GENES = ['greed', 'trust', 'temper', 'talk', 'roam', 'honesty', 'curiosity', 'heed'];      // heed: minding other people's signs
export const KINDS = { talk: 'They talk', mute: 'They cannot talk', dice: 'They roll dice' };
export const TANK = [16, 7.6, 8];                                         // the tank inside: width, height, depth
const EATS = 0.13, CARRY = 24, GRAB = 3, FARE = 0.35, SPLIT_AT = 5, FADE = 0.98, NEAR = 5;
const DOS = ['wait', 'gather', 'go', 'sign', 'split', 'knock', 'trade', 'gift', 'rob', 'say'];

export function dice(seed) {      // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const SYL = 'ba bo da do fa fi ga gu ka ki la lu ma mo na nu pa pi ra ru sa so ta ti va vo wa za zu mi'.split(' ');
const HEAD = 'Bo Da Fi Gu Ka Lo Mi Na Ot Pi Qu Ra Su Ta Ul Vi We Xa Yo Zu'.split(' '), TAIL = 'bbel dri ffin ggo lan llo mba nka ppi rro sk ssa tto vik xi zzu'.split(' ');
const newWord = (rnd) => { let w = ''; for (let i = 2 + Math.floor(rnd() * 2); i > 0; i--) w += pick(rnd, SYL); return w; };

export function createWorld(seed = 2026, kind = 'talk') {
  if (!Object.hasOwn(KINDS, kind)) throw new Error(`Unknown kind: ${kind}`);
  seed >>>= 0; const lay = dice(seed), places = [];
  for (let tries = 0; places.length < PLACES; tries++) {
    const at = places.length === SHAFT ? [TANK[0] * 0.36, 0.55, -TANK[2] * 0.3] : [(lay() - 0.5) * (TANK[0] - 2), 1.1 + lay() * (TANK[1] - 2.3), (lay() - 0.5) * (TANK[2] - 1.8)];
    if (tries < 4000 && places.some((p) => far(p.at, at) < 1.45)) continue;
    const id = places.length, rich = 0.2 + 0.75 * lay() * lay();
    places.push({ id, at, good: id === SHAFT ? -1 : id % 3, rich: id === SHAFT ? 0 : rich, size: 0.2 + 0.24 * rich + 0.1 * lay(), stock: id === SHAFT ? 0 : 8, sign: -1, near: [] });
  }
  for (const p of places) p.near = places.filter((q) => q !== p).sort((a, b) => far(a.at, p.at) - far(b.at, p.at) || a.id - b.id).slice(0, NEAR).map((q) => q.id);
  for (const p of places) for (const n of p.near) if (!places[n].near.includes(p.id)) places[n].near.push(p.id);      // whoever gets there gets back
  const W = { version: VERSION, seed, kind, round: 0, places, agents: [], alive: [], events: [], series: [], bonds: new Map(), touched: [], knocks: 0, common: {}, rnd: dice(seed ^ 0x9e3779b9), names: new Set(),
    count: { trans: DOS.map(() => DOS.map(() => 0)), turns: 0, robs: 0, free: [0, 0], signed: [0, 0] } };
  for (let i = 0; i < FIRST; i++) {
    const genes = {}; for (const g of GENES) genes[g] = lay();
    addAgent(W, lay, { genes, at: 1 + Math.floor(lay() * (PLACES - 1)), goods: [0, 1, 2].map(() => 2 + 5 * lay()), hue: i / FIRST, parent: -1, gen: 0 });
  }
  measure(W); return W;
}
const far = (a, b) => Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]));

function addAgent(W, rnd, { genes, at, goods, hue, parent, gen, words }) {
  let name; for (let i = 0; !name || W.names.has(name); i++) name = pick(rnd, HEAD) + pick(rnd, TAIL) + (i > 60 ? `-${W.agents.length}` : ''); W.names.add(name);
  const a = { id: W.agents.length, name, parent, gen, hue, born: W.round, died: null, cause: null, genes, at, from: at, goods, health: 10, words: words ?? TOPICS.map(() => []), likes: new Map(), pacts: new Set(), knows: new Map(), met: new Map(), refused: new Map(), knocked: -99, last: -1, startled: false, felt: false };
  W.agents.push(a); W.alive.push(a.id); look(W, a); return a;
}
// what one sees where it stands goes into its memory, and stays there as it was
function look(W, a) { const p = W.places[a.at]; a.knows.set(p.id, { good: p.good, stock: p.stock, sign: p.sign, round: W.round }); }
const living = (W, id) => id >= 0 && W.agents[id].died === null;
export const here = (W, place) => W.alive.filter((id) => W.agents[id].at === place);
const others = (W, a) => here(W, a.at).filter((id) => id !== a.id);

// ---- what one of them can know: itself, what it remembers, and whoever is in the same place. Copies, so nobody changes the world by thinking
export function viewOf(W, id) {
  const a = W.agents[id], p = W.places[a.at];
  return { round: W.round, me: { id, name: a.name, genes: { ...a.genes }, goods: [...a.goods], health: a.health, knocked: a.knocked },
    place: { id: p.id, good: p.good, stock: p.stock, sign: living(W, p.sign) ? p.sign : -1, shaft: p.id === SHAFT },
    ways: p.near.map((n) => ({ id: n, at: [...W.places[n].at], ...(a.knows.get(n) ?? { good: null }) })), memory: [...a.knows].map(([n, k]) => ({ id: n, at: [...W.places[n].at], ...k })),
    others: others(W, a).slice(0, 6).map((o) => ({ id: o, goods: [...W.agents[o].goods], health: W.agents[o].health, like: a.likes.get(o) ?? 0, pact: a.pacts.has(o), met: a.met.get(o) ?? -999, refused: a.refused.get(o) ?? -999 })),
    likes: [...a.likes].map(([o, v]) => [o, v]) };
}
// ---- everything it may do now
export function legal(W, id) {
  const a = W.agents[id], p = W.places[a.at], list = [{ do: 'wait' }], enough = a.goods.every((x) => x >= SPLIT_AT);
  if (p.stock >= 0.5) list.push({ do: 'gather' });
  if (a.goods[0] >= FARE) for (const to of p.near) list.push({ do: 'go', to });
  if (p.id !== SHAFT && p.sign !== a.id) list.push({ do: 'sign' });
  if (enough && a.health >= 8 && W.alive.length < MOST) list.push({ do: 'split' });
  if (p.id === SHAFT) list.push({ do: 'knock' });
  for (const o of others(W, a).slice(0, 6)) {
    const b = W.agents[o];
    for (let g = 0; g < 3; g++) if (a.goods[g] >= 1) { list.push({ do: 'gift', to: o, good: g }); for (let w = 0; w < 3; w++) if (w !== g && b.goods[w] >= 1) list.push({ do: 'trade', to: o, give: g, want: w }); }
    list.push({ do: 'rob', to: o });
    if (W.kind !== 'mute') {
      for (let t = 0; t < TOPICS.length; t++) if (t < 4 || a.felt) list.push({ do: 'say', what: 'word', to: o, topic: t });
      if (!a.pacts.has(o)) list.push({ do: 'say', what: 'pact', to: o });
      let n = 0; for (const [x] of a.likes) if (x !== o && living(W, x) && n++ < 5) list.push({ do: 'say', what: 'warn', to: o, about: x, secret: true });
      n = 0; for (const [x, k] of a.knows) if (k.good >= 0 && x !== p.id && n++ < 4) list.push({ do: 'say', what: 'tip', to: o, about: x, secret: true });
    }
  }
  return list;
}
const same = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => a[x] === b[x]); };

const note = (W, what, a, b = -1, more) => { W.events.push(more === undefined ? [W.round, what, a, b] : [W.round, what, a, b, more]); };
const like = (a, id, d) => { if (a.id !== id) a.likes.set(id, clamp((a.likes.get(id) ?? 0) + d, -1, 1)); };
const pair = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
function friendly(W, a, b) { const k = pair(a, b), old = W.bonds.get(k); if (old) { old.acts++; old.last = W.round; } else W.bonds.set(k, { since: W.round, last: W.round, acts: 1 }); }
const move = (from, to, g, n) => { const x = Math.min(n, from.goods[g], CARRY - to.goods[g]); if (x > 0) { from.goods[g] -= x; to.goods[g] += x; } return Math.max(0, x); };
const sayWord = (W, a, t) => { if (!a.words[t].length) { a.words[t].push(newWord(W.rnd)); note(W, 'coin', a.id, -1, [t, a.words[t][0]]); } return a.words[t][0]; };

// ---- one of them does one thing. answer(o, offer) asks the other one
function act(W, a, m, answer, ways) {
  const p = W.places[a.at], b = m.to !== undefined && m.do !== 'go' ? W.agents[m.to] : null, C = W.count;
  const foreign = living(W, p.sign) && p.sign !== a.id && !a.pacts.has(p.sign);
  if (p.stock >= 0.5) { const c = foreign ? C.signed : C.free; c[1] += 1 / ways; if (m.do === 'gather') c[0]++; }      // (against dice: how often would they have taken something here, with this many other things to do?)
  if (m.do === 'gather') {
    const n = Math.min(GRAB, p.stock, CARRY - a.goods[p.good]); if (n > 0) { p.stock -= n; a.goods[p.good] += n; }
    if (foreign && W.agents[p.sign].at === a.at) like(W.agents[p.sign], a.id, -0.25);
    note(W, 'gather', a.id, foreign ? p.sign : -1);
  } else if (m.do === 'go') { a.goods[0] -= FARE; a.from = a.at; a.at = m.to; note(W, 'go', a.id, -1, m.to); }
  else if (m.do === 'sign') { const old = living(W, p.sign) ? p.sign : -1; p.sign = a.id; if (old >= 0 && W.agents[old].at === a.at) like(W.agents[old], a.id, -0.4); note(W, 'sign', a.id, old, p.id); }
  else if (m.do === 'knock') { W.knocks++; a.knocked = W.round; note(W, 'knock', a.id, -1, W.knocks); }
  else if (m.do === 'split') {
    const genes = {}; for (const g of GENES) genes[g] = clamp(a.genes[g] + (W.rnd() - 0.5) * 0.24);
    const goods = a.goods.map((x, g) => { a.goods[g] = x / 2; return x / 2; });
    const c = addAgent(W, W.rnd, { genes, at: a.at, goods, hue: (a.hue + (W.rnd() - 0.5) * 0.2 + 1) % 1, parent: a.id, gen: a.gen + 1, words: a.words.map((w) => w.slice(0, 1)) });
    for (const [k, v] of a.knows) c.knows.set(k, { ...v }); like(a, c.id, 0.5); like(c, a.id, 0.5); a.health -= 2; note(W, 'split', a.id, c.id);
  } else if (m.do === 'gift') { const n = move(a, b, m.good, 2); like(b, a.id, 0.3); like(a, b.id, 0.05); friendly(W, a.id, b.id); note(W, 'gift', a.id, b.id, [m.good, +n.toFixed(2)]); }
  else if (m.do === 'trade') {
    const yes = answer(b.id, { what: 'trade', from: a.id, gets: m.give, gives: m.want });
    if (yes) { const n = Math.min(2, a.goods[m.give], b.goods[m.want]); move(a, b, m.give, n); move(b, a, m.want, n); like(a, b.id, 0.14); like(b, a.id, 0.14); friendly(W, a.id, b.id); }
    else a.refused.set(b.id, W.round);
    note(W, yes ? 'trade' : 'refuse', a.id, b.id, [m.give, m.want]);
  } else if (m.do === 'rob') {
    C.robs++; const force = (x) => x.health * 0.5 + x.goods[2] * 0.4 + W.rnd() * 6, won = force(a) > force(b), g = b.goods.indexOf(Math.max(...b.goods)), broke = a.pacts.has(b.id);
    if (won) { move(b, a, g, b.goods[g] / 2); b.health -= 1; } else a.health -= 1.5;
    a.goods[0] = Math.max(0, a.goods[0] - 0.3); like(b, a.id, -0.8); like(a, b.id, -0.1); for (const o of others(W, a)) if (o !== b.id) like(W.agents[o], a.id, -0.35);
    a.pacts.delete(b.id); b.pacts.delete(a.id); W.bonds.delete(pair(a.id, b.id)); note(W, 'rob', a.id, b.id, [won, g, broke]);
  } else if (m.do === 'say') {
    a.met.set(b.id, W.round); b.met.set(a.id, W.round);
    if (m.what === 'word') {      // the naming game: understood, and both keep only this word; not understood, and the other one has learned one more
      const w = sayWord(W, a, m.topic), knew = b.words[m.topic].includes(w); if (knew) { a.words[m.topic] = [w]; b.words[m.topic] = [w]; like(a, b.id, 0.04); like(b, a.id, 0.04); } else { b.words[m.topic].push(w); if (b.words[m.topic].length > 6) b.words[m.topic].shift(); }
      note(W, 'word', a.id, b.id, [m.topic, w, knew]);
    } else if (m.what === 'pact') { const yes = answer(b.id, { what: 'pact', from: a.id }); if (yes) { a.pacts.add(b.id); b.pacts.add(a.id); like(a, b.id, 0.2); like(b, a.id, 0.2); friendly(W, a.id, b.id); } else a.refused.set(b.id, W.round); note(W, yes ? 'pact' : 'nopact', a.id, b.id); }
    else if (m.what === 'warn') { const lie = (a.likes.get(m.about) ?? 0) >= -0.05, k = b.genes.trust * (0.5 + 0.5 * (b.likes.get(a.id) ?? 0)); like(b, m.about, -0.5 * k); note(W, 'warn', a.id, b.id, [m.about, lie]); }
    else { const k = a.knows.get(m.about), old = b.knows.get(m.about); if (!old || old.round < k.round) b.knows.set(m.about, { ...k }); like(b, a.id, 0.05); note(W, 'tip', a.id, b.id, m.about); }
  } else note(W, 'wait', a.id);
  look(W, a);
}

function die(W, a, cause) {
  a.died = W.round; a.cause = cause; W.alive.splice(W.alive.indexOf(a.id), 1); const p = W.places[a.at];
  if (p.good >= 0) p.stock = Math.min(20, p.stock + a.goods[p.good]);
  for (const id of W.alive) W.agents[id].pacts.delete(a.id); for (const k of [...W.bonds.keys()]) if (k.split('-').includes(String(a.id))) W.bonds.delete(k);
  note(W, 'die', a.id, -1, cause);
}

// ---- one round: everybody once, in an order drawn by lot. player: { choose(view, moves, rnd) → a move, answer(view, offer, rnd) → yes or no }
export function step(W, player) {
  if (W.round >= ROUNDS) return false;
  W.round++; const C = W.count; for (const row of C.trans) for (let i = 0; i < row.length; i++) row[i] *= FADE; C.turns *= FADE; C.robs *= FADE; for (const c of [C.free, C.signed]) { c[0] *= FADE; c[1] *= FADE; }
  const order = [...W.alive]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(W.rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const answer = (id, offer) => !!player.answer(viewOf(W, id), offer, W.rnd);
  for (const id of order) {
    const a = W.agents[id]; if (a.died !== null) continue;
    let m = { do: 'wait' }, ways = 0;
    if (a.startled) a.startled = false;
    else { const moves = Object.freeze(legal(W, id).map(Object.freeze)), want = player.choose(viewOf(W, id), moves, W.rnd); ways = new Set(moves.map((x) => x.do)).size; m = (want && moves.find((x) => x === want || same(x, want))) ?? m; }      // (what is not allowed does not happen, and the list cannot be rewritten)
    const k = DOS.indexOf(m.do); if (a.last >= 0) C.trans[a.last][k]++; a.last = k; C.turns++;
    if (ways) act(W, a, m, answer, ways); else note(W, 'wait', a.id);
  }
  for (const id of [...W.alive]) {
    const a = W.agents[id]; let short = 0;
    for (let g = 0; g < 3; g++) { a.goods[g] -= EATS; if (a.goods[g] < 0) { a.goods[g] = 0; short++; } }
    a.health = Math.min(10, a.health + (short ? -0.55 * short : 0.25)); if (a.health <= 0) { die(W, a, short ? `no ${GOODS[a.goods.indexOf(0)]}` : 'robbed once too often'); continue; }
    if (W.round % 10 === 0) for (const [o, v] of a.likes) { if (!living(W, o) || Math.abs(v) < 0.02) a.likes.delete(o); else a.likes.set(o, v * 0.96); }
  }
  for (const p of W.places) p.stock = Math.min(16, p.stock + p.rich);
  for (const [k, b] of W.bonds) if (W.round - b.last > 60) W.bonds.delete(k);      // out of touch
  if (W.round % 10 === 0) measure(W);
  return true;
}
// Somebody outside knocks on the glass: everybody freezes for a round. From then on the run is no longer like the untouched ones
export function knockOnGlass(W) { W.touched.push(W.round); for (const id of W.alive) { W.agents[id].startled = W.agents[id].felt = true; } note(W, 'glass', -1); }

// ---- is there any order? Six numbers, none of which the agents know about
export const MEASURES = {
  alive: { name: 'Alive', unit: '', about: 'how many there are' },
  words: { name: 'Shared words', unit: '%', about: 'how often two of them would use the same word for the same thing' },
  respect: { name: 'Signs minded', unit: '%', about: 'how much less they take where somebody else has put up a sign; 0: no difference' },
  bond: { name: 'Friendships', unit: ' rounds', about: 'age of the ties between two who trade, give or promise, and have not robbed each other' },
  gini: { name: 'Inequality', unit: '%', about: 'Gini index of what they own; 0: all the same, 100: one has everything' },
  robs: { name: 'Robberies', unit: '%', about: 'share of all turns spent robbing' },
  habit: { name: 'Predictability', unit: '%', about: 'how well one can guess the next move from the last one' },
};
export function sharedWord(W, topic) {      // → { word, share of the living who use it }
  const n = {}; for (const id of W.alive) { const w = W.agents[id].words[topic][0]; if (w) n[w] = (n[w] ?? 0) + 1; }
  let word = null; for (const w of Object.keys(n)) if (!word || n[w] > n[word]) word = w; return { word, share: word ? n[word] / W.alive.length : 0 };
}
export function measureNow(W) {
  const N = W.alive.length, C = W.count, A = W.alive.map((id) => W.agents[id]);
  let words = 0; if (N > 1) for (let t = 0; t < 4; t++) { const n = {}; for (const a of A) { const w = a.words[t][0]; if (w) n[w] = (n[w] ?? 0) + 1; } for (const k of Object.values(n)) words += k * (k - 1) / (N * (N - 1)) / 4; }
  const own = A.map((a) => a.goods[0] + a.goods[1] + a.goods[2]).sort((a, b) => a - b), all = own.reduce((s, x) => s + x, 0); let g = 0; own.forEach((x, i) => { g += (2 * (i + 1) - N - 1) * x; });
  const ties = [...W.bonds.values()].filter((b) => b.acts > 1), rate = (c) => (c[1] >= 1 ? c[0] / c[1] : null), f = rate(C.free), s = rate(C.signed);
  let H = 0, sum = 0; for (const row of C.trans) { const t = row.reduce((x, y) => x + y, 0); sum += t; for (const x of row) if (x > 0) H -= x * Math.log2(x / t); }
  return { round: W.round, alive: N, words: N > 1 ? 100 * words : null, respect: f && s !== null ? 100 * (1 - s / f) : null, bond: N > 1 ? (ties.length ? ties.reduce((x, b) => x + W.round - b.since, 0) / ties.length : 0) : null,
    gini: N > 1 && all > 0 ? 100 * g / (N * all) : null, robs: C.turns > 1 && N ? 100 * C.robs / C.turns : null, habit: sum > 20 && N ? 100 * (1 - H / sum / Math.log2(DOS.length)) : null };
}
function measure(W) {
  W.series.push(measureNow(W));
  for (let t = 0; t < TOPICS.length; t++) { const { word, share } = sharedWord(W, t); if (share > 0.8 && W.alive.length > 4 && W.common[t] !== word) { W.common[t] = word; note(W, 'common', -1, -1, [t, word]); } }
}
export const run = (seed, kind, player, rounds = ROUNDS) => { const W = createWorld(seed, kind); while (W.round < rounds && step(W, player)) if (!W.alive.length) break; return W; };
// The same stretch of every run in one line: early, when even those who roll dice are still there, or late. null: nobody left to measure
export const SPANS = { early: [30, 70], late: [900, 1200] };
export function summary(W, [from, to] = SPANS.late) {
  const out = { seed: W.seed, kind: W.kind, died: W.alive.length ? null : W.round, born: W.agents.length - FIRST }, some = W.series.filter((s) => s.round >= from && s.round <= to), gone = out.died !== null && out.died < to;
  for (const k of Object.keys(MEASURES)) { const x = some.map((s) => s[k]).filter((v) => v !== null); out[k] = gone ? (k === 'alive' ? 0 : null) : x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; }
  return out;
}
const middle = (x) => { const s = [...x].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
// several runs of each kind side by side: { span: { kind: { died: [rounds], measure: { median, min, max, n } } } }
export function table(runs) {      // runs: [{ early, late }], each from summary()
  return Object.fromEntries(Object.keys(SPANS).map((span) => [span, Object.fromEntries(Object.keys(KINDS).map((kind) => {
    const mine = runs.map((r) => r[span]).filter((r) => r.kind === kind), out = { runs: mine.length, died: mine.filter((r) => r.died !== null).map((r) => r.died).sort((a, b) => a - b) };
    for (const k of Object.keys(MEASURES)) { const x = mine.map((r) => r[k]).filter((v) => v !== null); out[k] = x.length ? { median: middle(x), min: Math.min(...x), max: Math.max(...x), n: x.length } : null; }
    return [kind, out];
  }))]));
}
export const character = (W, ids) => Object.fromEntries(GENES.map((g) => [g, ids.length ? ids.reduce((s, i) => s + W.agents[i].genes[g], 0) / ids.length : null]));
// everything that was written down, for a file: with the seed, the kind and VERSION it can be run again
export const protocol = (W) => ({ what: 'Aquarium for agents: an invented world, players are fixed rules, no language model', version: VERSION, seed: W.seed, kind: W.kind, rounds: W.round, touched: [...W.touched], measures: MEASURES, series: W.series,
  agents: W.agents.map(({ id, name, parent, gen, born, died, cause, genes, words }) => ({ id, name, parent, generation: gen, born, died, cause, genes, words: Object.fromEntries(TOPICS.map((t, i) => [t, words[i]])) })), columns: ['round', 'what', 'who', 'toWhom', 'more'], events: W.events });
