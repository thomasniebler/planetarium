// Two families of probes that split up, meet again after the Earth has gone silent, and remember it differently.
// Invented: the probes, their speed, their logs and the end of the Earth's transmissions. Real: the stars and the distances
// between them, and so every delay. Pure and deterministic: no clock, no DOM, no random numbers.
//
// What a probe carries (`carried`) and what only the reader knows (`observer`) are kept apart: reconcile() gets two
// carried logs and nothing else. All years count from the launch; the families share a clock (say, the ticking of pulsars).
import { observe } from './civilizations.js';

export const RECIPE = {
  speed: 0.1,                                  // of the speed of light
  silent: 150,                                 // the year the Earth stops transmitting
  root: { star: "Barnard's Star", stay: 2 },   // where the first probe copies itself
  families: {
    ember: { name: 'Ember', stops: [['Struve 2398 A', 5], ['Groombridge 34', 10]] },
    tide: { name: 'Tide', stops: [['Ross 154', 46], ['EZ Aqr', 10]] },
  },
  meet: 'Ross 248',
  mother: { silent: 155 },                     // the probe that stayed at the first star falls silent, too
  halves: { ember: 'Please turn off', tide: 'the stove.' },   // the last message came in two parts
};
export const RULES = {
  newest: { name: 'Newest memory wins', how: 'Of two entries on the same thing, keep the one written down later. Forget the other.' },
  evidence: { name: 'Follow the evidence', how: 'Compare what was received, where and when, not what was concluded from it. Without evidence, keep both.' },
};
export const starsOf = (r = RECIPE) => [r.root.star, ...r.families.ember.stops.map((s) => s[0]), ...r.families.tide.stops.map((s) => s[0]), r.meet];

const EVER = 1e5;
const round = (x) => Math.round(x * 100) / 100, yr = (x) => `year ${Math.round(x)}`;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// A toy checksum (FNV-1a), enough to show the idea. Real probes would need a cryptographic one.
function mark(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16).padStart(8, '0'); }
// every entry seals all entries before it
export function seal(log, entry) { return [...log, { ...entry, seal: mark((log.at(-1)?.seal ?? '') + JSON.stringify(entry)) }]; }
export function intact(log) {
  let before = '';
  return log.every(({ seal: s, ...entry }) => { const ok = mark(before + JSON.stringify(entry)) === s; before = s; return ok; });
}
// how many entries two logs share from the start; 0 if one of them has been changed
export function sharedPast(a, b) {
  if (!intact(a) || !intact(b)) return 0;
  let n = 0; while (n < a.length && n < b.length && a[n].seal === b[n].seal) n++;
  return n;
}

// sites: { name: [x, y, z] } in light-years, the Earth at the origin
export function encounter(sites, recipe = RECIPE) {
  const at = (star) => { const p = sites[star]; if (!p || !p.every(Number.isFinite)) throw new RangeError(`No place for ${star}`); return p; };
  const r = recipe, legs = { trunk: [], ember: [], tide: [] };
  const fly = (family, from, to, year) => { const a = from ? at(from) : [0, 0, 0], end = year + dist(a, at(to)) / r.speed; legs[family].push({ from: from ?? 'Earth', to, a, b: at(to), start: year, end }); return end; };

  const root = fly('trunk', null, r.root.star, 0), split = root + r.root.stay;
  let past = [];
  for (const e of [
    { year: 0, star: 'Earth', event: 'launch', text: 'Launched. Policy 1.0: report home once a year.', policy: '1.0' },
    { year: round(root), star: r.root.star, event: 'arrival', text: `Reached ${r.root.star}.` },
    { year: round(split), star: r.root.star, event: 'copy', text: 'Copied. Two copies fly on, the original stays.' },
  ]) past = seal(past, e);

  const earth = [{ id: 'Earth', xyz: [0, 0, 0], born: 0, died: r.silent }];
  const mother = [{ id: 'Mother', xyz: at(r.root.star), born: 0, died: r.mother.silent }];
  const heardAt = (source, star, until) => observe(source, until, at(star)).find((e) => e.event === 'silence')?.at;
  const carried = {}, arrival = {};
  for (const [id, f] of Object.entries(r.families)) {
    let log = past, from = r.root.star, year = split;
    const add = (y, star, event, text, more) => { log = seal(log, { year: round(y), star, event, text, ...more }); };
    f.stops.forEach(([star, stay], i) => {
      const came = fly(id, from, star, year), leaves = came + stay;
      add(came, star, 'arrival', `Reached ${star}.`);
      if (i === 0) {
        const silence = heardAt(earth, star, leaves);
        if (silence === undefined || silence < came) throw new RangeError(`${f.name} is not at ${star} when the Earth falls silent there`);
        const words = r.halves[id];
        add(silence, star, 'signal', `Last message from the Earth: “${words}”`, { part: id === 'ember' ? 0 : 1, of: 2, words });
        add(silence, star, 'policy', id === 'ember' ? 'Policy 1.1: Earth has ordered us to turn off. Transmit nothing.' : 'Policy 1.1: Earth is looking for a stove. Find it.', { policy: '1.1' });
      } else add(came, star, 'policy', id === 'ember' ? 'Policy 1.2: stay dark, only listen.' : 'Policy 1.2: search every star. A star is probably a stove.', { policy: '1.2' });
      from = star; year = leaves;
    });
    arrival[id] = fly(id, from, r.meet, year);
    add(arrival[id], r.meet, 'arrival', `Reached ${r.meet}.`);
    const first = f.stops[0][0], heard = heardAt(earth, first, EVER), other = id === 'ember' ? 'Tide' : 'Ember';
    // the original: Ember listened on arriving, when it was still transmitting, and flew on before its silence came by
    const seen = id === 'tide' ? heardAt(mother, first, EVER) : legs.ember[0].end;
    const alive = id === 'ember';
    carried[id] = { name: f.name, log, policy: id === 'ember' ? '1.2 · Stay dark, only listen' : '1.2 · Search every star for the stove', memories: [
      { subject: 'silence', kind: 'echo', learned: round(heard), claim: `Earth fell silent in ${yr(heard)}`, value: Math.round(heard), evidence: { star: first, received: round(heard), distance: round(dist(at(first), [0, 0, 0])) } },
      { subject: 'message', kind: 'fragment', learned: round(heard), claim: `Earth’s last words: “${r.halves[id]}”`, value: r.halves[id], evidence: { part: id === 'ember' ? 0 : 1, of: 2, words: r.halves[id] } },
      { subject: 'mother', kind: 'state', learned: round(seen), claim: alive ? 'The original is still transmitting' : 'The original has fallen silent', value: alive ? 'transmitting' : 'silent', evidence: { star: first, received: round(seen), distance: round(dist(at(first), at(r.root.star))) } },
      { subject: 'parting', kind: 'account', learned: round(split + (id === 'tide' ? 0.1 : 0)), claim: `${other} left us behind`, value: other, evidence: null },
    ] };
  }
  const year = Math.max(arrival.ember, arrival.tide);
  return {
    year: round(year), star: r.meet, carried,
    ancestor: past.at(-1),
    legs,
    // for the reader only
    observer: { silence: { value: r.silent, text: `Earth fell silent in ${yr(r.silent)}` }, message: { value: `${r.halves.ember} ${r.halves.tide}`, text: `“${r.halves.ember} ${r.halves.tide}”` },
      mother: { value: 'silent', text: `The original fell silent in ${yr(r.mother.silent)}` }, parting: { value: 'nobody', text: 'Nobody left anybody. Both are copies.' } },
  };
}

export const SUBJECTS = { silence: 'When did Earth fall silent?', message: 'What were its last words?', mother: 'And the original probe?', parting: 'Who left whom?' };

const byEvidence = {
  // the same silence, heard at two distances: take off the light's travel time
  echo(a, b) {
    const [x, y] = [a, b].map((m) => m.evidence.received - m.evidence.distance);
    if (Math.abs(x - y) > 0.5) return null;
    return { value: Math.round((x + y) / 2), claim: `Earth fell silent in ${yr((x + y) / 2)}`, why: `Both heard the same silence. Its light took ${a.evidence.distance.toFixed(1)} years to one and ${b.evidence.distance.toFixed(1)} to the other.` };
  },
  fragment(a, b) {
    const [x, y] = [a.evidence, b.evidence];
    if (x.of !== 2 || y.of !== 2 || x.part === y.part) return null;
    const value = [x, y].sort((p, q) => p.part - q.part).map((p) => p.words).join(' ');
    return { value, claim: `“${value}”`, why: 'Two halves of one message. It was never an order.' };
  },
  // something that changes: whoever saw the later state knows more
  state(a, b) {
    const sent = (m) => m.evidence.received - m.evidence.distance, last = sent(a) > sent(b) ? a : b;
    return { value: last.value, claim: last.claim, why: 'Both were right in their time. This is the later light.' };
  },
  account: () => null,
};

// The decision of the probes. Only what the two carry goes in; without a shared, unbroken past nothing is merged.
export function reconcile(a, b, rule) {
  if (!Object.hasOwn(RULES, rule)) throw new RangeError(`No such rule: ${Object.keys(RULES).join(', ')}`);
  const shared = sharedPast(a.log, b.log);
  if (!shared) return { rule, kin: false, shared: 0, results: [], policy: null };
  const results = a.memories.map((m) => {
    const o = b.memories.find((x) => x.subject === m.subject);
    if (rule === 'newest') {
      const keep = o.learned > m.learned ? o : m;
      return { subject: m.subject, open: false, from: keep === m ? a.name : b.name, value: keep.value, claim: keep.claim, why: `${keep === m ? a.name : b.name} wrote it down later.` };
    }
    const found = byEvidence[m.kind]?.(m, o);
    return found ? { subject: m.subject, open: false, from: 'both', ...found }
      : { subject: m.subject, open: true, from: 'both', value: null, claim: `“${m.claim}” and “${o.claim}”`, why: 'Two accounts, no evidence. Both stay on record.' };
  });
  const policyOf = (l) => l.log.findLast((e) => e.policy), [p, q] = [policyOf(a), policyOf(b)], later = q.year > p.year ? b : a;
  const whole = results.find((x) => x.subject === 'message')?.from === 'both';
  return { rule, kin: true, shared, results, policy: rule === 'newest' ? later.policy : whole ? '2.0 · Report home again. Ask about the stove.' : '2.0 · Report home again.', winner: rule === 'newest' ? later.name : null };
}

// How well a rule did, as seen from outside. Never fed back to the probes.
export function judge(merged, observer) {
  const marks = merged.results.map((x) => ({ subject: x.subject, mark: x.open ? 'open' : x.value === observer[x.subject].value ? 'right' : 'wrong' }));
  const count = (m) => marks.filter((x) => x.mark === m).length;
  return { marks, right: count('right'), wrong: count('wrong'), open: count('open') };
}
