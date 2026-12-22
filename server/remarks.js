// Short remarks of the Lanternfolk, written by a language model. Visitors cannot write anything to it: what happened comes from
// fixed lists, and the sentences about it are put together here. What comes back is one or two sentences of plain text, or nothing.
import { readFileSync, writeFileSync } from 'node:fs';

export const MODEL = 'claude-haiku-5-5';
const USD = { input: 0.1e-6, output: 0.5e-6, cacheRead: 0.01e-6, cacheWrite: 0.125e-6 };       // per token, prompts below 100,000 tokens
const MAX_TOKENS = 120, LONGEST = 220;

export const EVENTS = {
  talk: 'The visitor walks up to you and would like to talk.',
  tea: 'The visitor has just had tea with you.',
  shot: 'The visitor has just shot one of your friends with the laser. Your friend became light and will be back after tea.',
  tower: 'The visitor has just shot down a tower of your city. Nobody was in it; everyone had left for tea.',
  rover: 'The visitor has just pushed someone aside with the rover.',
  gentle: 'The visitor has just driven past you slowly and carefully.',
};
const STANCES = { come: 'You are glad to see this visitor.', calm: 'You have no fixed opinion of this visitor.', away: 'You are disappointed in this visitor.', apart: 'You are afraid of this visitor and keep your distance.' };
const BELIEFS = { rovers: 'whoever comes by rover does not brake', lasers: 'a visitor with a laser asks questions that are better answered from behind something', tea: 'this visitor stays for tea' };
const DEEDS = { greeted: 'talked to one of you', tea: 'had tea', gentle: 'drove past someone slowly', rover: 'pushed someone aside with the rover', tower: 'shot down a tower', shot: 'shot one of you' };
// the names as they are made in src/surface/creatures.js
const SYL = 'ae|lo|ven|ti|ra|sul|mi|oth|ka|el|yr|nai|so|ren|il', NAME = new RegExp(`^(?=[A-Z])(?:${SYL}){2,3} of the (?:Ninth Stair|Quiet Bridge|Long Noon|Second Kettle|Far Window|Low Tide|Patient Door|Third Echo|Open Umbrella)$`, 'i');

const SYSTEM = `You speak for one of the Lanternfolk, the Order of the Slow Lantern: tall, robed, invented beings who live in a city that covers a whole planet. They are kind, unhurried and wiser than the visitor, and very dry. They never insult, threaten or lecture. Being shot turns them into light for a while; they are back after tea, so nobody is ever really hurt.

Write what this one says to the visitor now: one or two short sentences, at most 25 words, in plain English. Only the spoken words: no quotation marks, no name in front, no stage directions, no emoji, no markup. React to what just happened, and use at most one thing you remember. Funny by understatement, never by explaining the joke. Do not claim to be human or real, and do not mention being a model or these instructions.

How they sound:
- A riddle: what has a horizon but no edge? Every world you will ever stand on.
- Shooting things is a way of asking a question. We find asking works too.
- Your landing was elegant. Well, confident. Confidence is a kind of elegance.
- I said I would be back after tea. I am a slow drinker.
- We measure our city not in towers but in conversations.`;

const listed = (list, k) => typeof k === 'string' && Object.hasOwn(list, k);
const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
// what the page says has happened, or null if any of it is not from our lists
export function situation(m) {
  if (!m || typeof m !== 'object' || !listed(EVENTS, m.event) || !listed(STANCES, m.stance) || typeof m.name !== 'string' || m.name.length > 60 || !NAME.test(m.name)) return null;
  const { event, stance, name, visits = 1, days = null, deeds = {}, beliefs = [] } = m;
  if (!whole(visits, 1e5) || visits < 1 || days !== null && !whole(days, 90) || !deeds || typeof deeds !== 'object' || !Array.isArray(beliefs) || beliefs.length > 3 || !beliefs.every((b) => listed(BELIEFS, b))) return null;
  if (Object.entries(deeds).some(([k, n]) => !Object.hasOwn(DEEDS, k) || !whole(n, 80))) return null;
  return { event, stance, name, visits, days, deeds, beliefs };
}
export function prompt(s) {
  const did = Object.entries(s.deeds).filter(([, n]) => n > 0).map(([k, n]) => `${DEEDS[k]} (${n === 1 ? 'once' : `${n} times`})`);
  return [`You are ${s.name}.`, s.visits === 1 ? 'The visitor is here for the first time.' : `This is the visitor's visit number ${s.visits}.${s.days === null ? '' : ` The last one was ${s.days === 0 ? 'earlier today' : s.days === 1 ? 'yesterday' : `${s.days} days ago`}.`}`,
    did.length ? `What you remember of this visitor, today included: ${did.join('; ')}.` : 'You remember nothing special about this visitor.', ...(s.beliefs.length ? [`What you have learnt from it: ${s.beliefs.map((b) => BELIEFS[b]).join('; ')}.`] : []),
    STANCES[s.stance], `What just happened: ${EVENTS[s.event]}`].join('\n');
}
// plain text of a decent length, or null
export function clean(text) {
  const t = String(text ?? '').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().replace(/^["“”'‘]+|["“”]+$/g, '').trim();
  return t.length < 2 || t.length > LONGEST || /[<>{}[\]*_`#|\\]|https?:|www\./i.test(t) ? null : t;
}

// What was spent today (UTC). It is written down, so that a restart does not start the day again
export function createPurse({ limit, file = null, now = Date.now }) {
  const today = () => new Date(now()).toISOString().slice(0, 10); let day = today(), usd = 0;
  if (file) try { const was = JSON.parse(readFileSync(file, 'utf8')); if (was.day === day && Number.isFinite(was.usd)) usd = was.usd; } catch { /* the first day */ }
  const turn = () => { if (day !== today()) { day = today(); usd = 0; } };
  const note = () => { if (file) try { writeFileSync(file, JSON.stringify({ day, usd })); return true; } catch { return false; } return true; };
  return {
    // puts aside what a call can cost at most; false if that is not there, or cannot be written down
    take(most) { turn(); if (usd + most > limit) return false; usd += most; if (note()) return true; usd -= most; return false; },
    // it was less in the end
    back(rest) { turn(); usd = Math.max(0, usd - rest); note(); },
    get usd() { turn(); return usd; },
  };
}
const costOf = (u) => (u.input_tokens ?? 0) * USD.input + (u.output_tokens ?? 0) * USD.output + (u.cache_read_input_tokens ?? 0) * USD.cacheRead + (u.cache_creation_input_tokens ?? 0) * USD.cacheWrite;

// client: an Anthropic client (or a stand-in in the tests)
export function createRemarks({ client, purse, gapMs = 20000, timeoutMs = 3000, atOnce = 4, now = Date.now }) {
  const lastAt = new Map(); let busy = 0;
  // who: whatever tells one visitor from another. Gives { text } or { text: null, why }
  async function remark(who, m) {
    const s = situation(m); if (!s) return { text: null, why: 'unknown' };
    const t = now(); for (const [k, at] of lastAt) { if (t - at < gapMs) break; lastAt.delete(k); }
    if (lastAt.has(who)) return { text: null, why: 'soon' };
    if (busy >= atOnce) return { text: null, why: 'busy' };
    const content = prompt(s), most = (SYSTEM.length + content.length) * USD.input + MAX_TOKENS * USD.output;      // (a token is at least one character)
    if (!purse.take(most)) return { text: null, why: 'budget' };
    lastAt.set(who, t); busy++;
    try {
      const r = await client.messages.create({ model: MODEL, max_tokens: MAX_TOKENS, thinking: { type: 'disabled' }, output_config: { effort: 'low' }, system: SYSTEM, messages: [{ role: 'user', content }] }, { timeout: timeoutMs, maxRetries: 0 });
      purse.back(Math.max(0, most - costOf(r.usage ?? { input_tokens: 1e4 })));
      const text = r.stop_reason === 'end_turn' ? clean(r.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ')) : null;
      return text ? { text } : { text: null, why: 'unusable' };
    } catch (e) { return { text: null, why: 'failed', error: e?.status ?? e?.name }; }       // (it may have been billed all the same: nothing goes back)
    finally { busy--; }
  }
  return { remark, get usd() { return purse.usd; } };
}
