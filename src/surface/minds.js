// What the Lanternfolk remember of a visitor (they are invented, and so is what they think). No graphics in here: deeds go
// in, and out come an attitude, a few beliefs and the sentences that go with them. "Learning" is just this: what someone did
// changes what they expect, and what they expect changes how they behave, until someone shows them otherwise.
// It is kept in this browser only and fades within 90 days.
export const FORGET_DAYS = 90;
const DAY = 864e5, KEY = 'planetarium.minds', MOST = 80;

// what one fresh deed does to them. Repeating it counts for less and less (see total)
const DEEDS = {
  greeted: { trust: 0.08, fear: -0.04, curiosity: 0.1 },
  tea: { trust: 0.2, fear: -0.1, curiosity: 0.1 },
  gentle: { trust: 0.1, fear: -0.12, curiosity: 0.05 },     // drove past someone at walking pace
  rover: { trust: -0.15, fear: 0.25, curiosity: 0 },         // pushed someone aside with the rover
  tower: { trust: -0.3, fear: 0.3, curiosity: 0.1 },
  shot: { trust: -0.4, fear: 0.45, curiosity: 0 },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fresh = (deed, now) => clamp(1 - (now - deed.t) / (FORGET_DAYS * DAY), 0, 1);

// how often each deed was done, older ones counting less
function counts(world, now) {
  const n = Object.fromEntries(Object.keys(DEEDS).map((k) => [k, 0]));
  for (const d of world?.deeds ?? []) n[d.what] += fresh(d, now);
  return n;
}

const BELIEFS = [
  { id: 'rovers', text: 'Whoever comes by rover does not brake.', held: (n) => n.rover - 0.75 * n.gentle >= 1.4 },
  { id: 'lasers', text: 'A visitor with a laser asks questions that are better answered from behind something.', held: (n) => n.shot + 0.5 * n.tower >= 1.4 },
  { id: 'tea', text: 'This visitor stays for tea.', held: (n) => n.tea >= 1.4 && n.shot < 1 },
];

// world: what is remembered of one world, or null. The same deeds at the same moment always give the same attitude
export function attitude(world, now) {
  const n = counts(world, now), sum = { trust: 0, fear: 0, curiosity: 0.3 + 0.05 * Math.min(4, Math.max(0, (world?.visits ?? 1) - 1)) };
  for (const [what, by] of Object.entries(DEEDS)) { const total = (1 - 0.6 ** n[what]) / 0.4; for (const k in sum) sum[k] += by[k] * total; }
  const fear = clamp(sum.fear, 0, 1), trust = clamp(sum.trust, -1, 1), curiosity = clamp(sum.curiosity - 0.5 * fear, 0, 1);
  // come: walk up to the visitor, apart: keep a distance, away: turn their backs
  const stance = fear >= 0.5 ? 'apart' : trust <= -0.25 ? 'away' : fear < 0.3 && (trust >= 0.2 || curiosity >= 0.6) ? 'come' : 'calm';
  return { trust, fear, curiosity, stance, beliefs: BELIEFS.filter((b) => b.held(n)).map(({ id, text }) => ({ id, text })) };
}

// ---- what they say about it. {when}: how long the visitor was away, {who}: who was shot, {tower}: what was shot down, {n}: visits
export const REMARKS = {
  me: ['{when} You may remember me. I was a brief flash of light. The tea afterwards was very good.', '{when} I said I would be back after tea. I am a slow drinker.'],
  shot: ['{when} {who} sends greetings, from a little further back than usual.', '{when} We talked about your laser. The vote was to forgive you, and to stand behind something.'],
  tower: ['{when} The {tower} is standing again. We named it after you.', '{when} We rebuilt the {tower}. The new one has wheels, in case you ask it something again.'],
  rover: ['{when} We now hear your rover before we see you. An improvement for everyone.', '{when} The pavement sends its regards. It would like to keep some distance.'],
  tea: ['{when} The kettle has been asking about you.', '{when} Your cup is where you left it. We dusted around it.'],
  visit: ['{when} You came back. Most people only say that they will.', '{when} This is visit number {n}. We have started to keep a chair free.'],
};
export const LESSONS = {
  rovers: 'We have learnt that whoever comes by rover does not brake. We would love to be wrong about this.',
  lasers: 'We have learnt to stand where your laser has no questions.',
  tea: 'We have learnt how you take your tea. Slowly, and twice.',
  unlearnt: 'We used to say that rovers do not brake. Then yours did. We have crossed out the sentence.',
};
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
export const away = (days) => (days < 1 ? 'Back so soon.' : `${WORDS[days] ?? days} day${days === 1 ? '' : 's'}.`);

// The first words to someone who has been here before; null for a stranger. before: what visit() returned, name: who is speaking
// lines: the sentences of their people (peoples.js), if they are not the Lanternfolk
export function recall(before, { now, name = '', pick, lines = null }) {
  if (!before) return null;
  const last = (what) => before.deeds.findLast((d) => d.what === what && fresh(d, now) > 0), shot = last('shot');
  const topic = before.deeds.some((d) => d.what === 'shot' && d.who === name && fresh(d, now) > 0) ? 'me' : shot ? 'shot' : ['tower', 'rover', 'tea'].find(last) ?? 'visit';
  return (lines ? lines[topic] : pick(REMARKS[topic])).replace('{when}', away(Math.floor(Math.max(0, now - before.last) / DAY)))
    .replace('{who}', shot?.who ?? 'Someone').replace('{tower}', last('tower')?.who ?? 'tower').replaceAll('{n}', String(before.visits + 1));
}
// what they have learnt from all this, in their own words
export function lessons(world, now, lines = LESSONS) {
  const { beliefs } = attitude(world, now), n = counts(world, now), out = beliefs.map((b) => lines[b.id]);
  if (n.rover >= 1.4 && !beliefs.some((b) => b.id === 'rovers')) out.push(lines.unlearnt);
  return out;
}

// ---- the memory itself. storage: () => localStorage, or anything like it. If that is blocked or full they remember until the page closes
function tidy(raw, now) {
  const worlds = {}, time = (v) => (Number.isFinite(v) ? Math.min(v, now) : null);       // (a clock that was wrong once must not freeze a memory)
  for (const [key, w] of Object.entries(raw?.worlds ?? {})) {
    const last = time(w?.last); if (last === null || now - last >= FORGET_DAYS * DAY) continue;
    const deeds = (Array.isArray(w.deeds) ? w.deeds : []).filter((d) => d && Object.hasOwn(DEEDS, d.what) && time(d.t) !== null)
      .map((d) => ({ what: d.what, t: time(d.t), ...(typeof d.who === 'string' ? { who: d.who } : {}) })).filter((d) => fresh(d, now) > 0).slice(-MOST);
    worlds[key] = { visits: Math.max(1, Math.floor(w.visits) || 1), first: time(w.first) ?? last, last, deeds };
  }
  return worlds;
}
export function createMinds({ storage = () => null, now = Date.now } = {}) {
  let ram = {}, kept = true;
  function load() {
    if (kept) try { const s = storage(); if (s) { ram = tidy(JSON.parse(s.getItem(KEY) ?? '{}'), now()); return ram; } kept = false; } catch (e) { if (!(e instanceof SyntaxError)) kept = false; else ram = {}; }
    return ram = tidy({ worlds: ram }, now());
  }
  function save() { if (kept) try { storage().setItem(KEY, JSON.stringify({ v: 1, worlds: ram })); } catch { kept = false; } }
  const open = (key) => ram[key] ??= { visits: 1, first: now(), last: now(), deeds: [] };
  load();
  return {
    // someone lands: what was remembered until now (null: a stranger)
    visit(key) {
      load(); const before = ram[key] ? structuredClone(ram[key]) : null, w = open(key);
      if (before) w.visits++; w.last = now(); save(); return before;
    },
    // who: whom (or which tower) it was done to
    deed(key, what, who) {
      if (!Object.hasOwn(DEEDS, what)) return false;
      load(); const w = open(key); w.deeds.push({ what, t: now(), ...(who ? { who: String(who) } : {}) }); w.deeds = w.deeds.slice(-MOST); w.last = now(); save(); return true;
    },
    mood: (key) => attitude(ram[key], now()),
    lessons: (key, lines) => lessons(ram[key], now(), lines),
    // everything, as plain JSON
    list() {
      load(); const r = (v) => Math.round(v * 100) / 100;
      return Object.entries(ram).map(([world, w]) => {
        const a = attitude(w, now()), deeds = {}; for (const d of w.deeds) deeds[d.what] = (deeds[d.what] ?? 0) + 1;
        return { world, visits: w.visits, first: new Date(w.first).toISOString(), last: new Date(w.last).toISOString(), deeds, trust: r(a.trust), fear: r(a.fear), curiosity: r(a.curiosity), stance: a.stance, beliefs: a.beliefs.map((b) => b.text) };
      });
    },
    forget() { ram = {}; try { storage()?.removeItem(KEY); return true; } catch { return false; } },
    get kept() { return kept; },
  };
}
