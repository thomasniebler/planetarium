// What one has achieved, kept in this browser only: the landings by hand, one entry for every world. Whatever game comes on
// top of it (goals, rewards) keeps its things here too, so that there is one place to save, to read and to forget.
// storage: () => localStorage, or anything like it. Where that is blocked or full, it lasts until the page is closed.
import { GEAR, SHELF } from './expedition.js';
import { soundEmpire } from './empire.js';

const KEY = 'planetarium.game';
const RANK = { crash: 0, rough: 1, good: 2, feather: 3 };
const names = (l, most) => (Array.isArray(l) ? [...new Set(l.filter((x) => typeof x === 'string').map((x) => x.slice(0, 80)))].slice(0, most) : []);
const whole = (v, most = 1e9) => (Number.isFinite(v) && v >= 0 ? Math.min(most, Math.floor(v)) : 0);

const place = (p) => (typeof p?.star === 'string' && typeof p.body === 'string' && [p.au, p.ly].every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) ? { star: p.star.slice(0, 80), body: p.body.slice(0, 80), au: p.au, ly: p.ly } : null);
const find = (f) => f && ['id', 'what', 'name', 'world', 'place', 'star'].every((k) => typeof f[k] === 'string') && ['points', 'tempK', 'g', 'ly'].every((k) => Number.isFinite(f[k]));
// expedition.js: the account, and the trip one is on. After the page has been closed that trip waits (rest)
function account(a) {
  const out = { points: whole(a?.points), total: whole(a?.total), trips: whole(a?.trips), gear: {}, tasks: names(a?.tasks, 50), species: names(a?.species, 2000), worlds: {}, shelf: [], trip: null }, t = a?.trip;
  for (const g of GEAR) out.gear[g.id] = whole(a?.gear?.[g.id], g.levels.length - 1);
  for (const [w, n] of Object.entries(a?.worlds ?? {}).slice(0, 2000)) out.worlds[w.slice(0, 120)] = whole(n);
  for (const f of Array.isArray(a?.shelf) ? a.shelf.slice(0, SHELF) : []) if (f && ['what', 'name', 'place'].every((k) => typeof f[k] === 'string')) out.shelf.push({ what: f.what.slice(0, 20), name: f.name.slice(0, 80), place: f.place.slice(0, 80), points: whole(f.points, 1e6), n: Math.max(1, whole(f.n, 1e6)) });
  if (t && Number.isFinite(t.fuel) && place(t.home) && place(t.from) && Array.isArray(t.hold)) out.trip = { fuel: Math.max(0, Math.min(1000, t.fuel)), home: place(t.home), from: place(t.from), hold: t.hold.filter(find).slice(0, 400), worlds: names(t.worlds, 200), rest: true };
  return out;
}

function read(text) {          // (whatever is in there, nobody may crash the page with it)
  const out = { v: 1, landings: {}, races: {}, expedition: account(null), empire: soundEmpire(null) };
  try {
    const got = JSON.parse(text);
    if (got?.v !== 1) return out; out.expedition = account(got.expedition); out.empire = soundEmpire(got.empire);
    for (const [world, l] of Object.entries(got.landings ?? {}).slice(0, 2000)) if (l && Object.hasOwn(RANK, l.grade)) out.landings[world.slice(0, 80)] = { n: whole(l.n), crashes: whole(l.crashes), best: whole(l.best, 100), grade: l.grade };
    for (const [id, s] of Object.entries(got.races ?? {}).slice(0, 50)) if (Number.isFinite(s) && s > 0) out.races[id.slice(0, 40)] = Math.min(s, 1e5);
  } catch { /* begin anew */ }
  return out;
}
export function createProgress({ storage = () => null } = {}) {
  let data; try { data = read(storage()?.getItem(KEY)); } catch { data = read(null); }
  const save = () => { try { storage()?.setItem(KEY, JSON.stringify(data)); } catch { /* then only until the page closes */ } };
  return {
    get expedition() { return data.expedition; }, get empire() { return data.empire; }, save,
    // world: 'Sun/Mars'. Returns { best, record: better than ever before here, first: the first time this world has been landed on by hand }
    landed(world, { grade, points }) {
      const l = Object.hasOwn(data.landings, world) ? data.landings[world] : (data.landings[world] = { n: 0, crashes: 0, best: 0, grade: 'crash' }), stood = l.n - l.crashes;
      const record = grade !== 'crash' && points > l.best && stood > 0, first = grade !== 'crash' && stood === 0;
      l.n++; if (grade === 'crash') l.crashes++; l.best = Math.max(l.best, points); if (RANK[grade] > RANK[l.grade]) l.grade = grade;
      save(); return { best: l.best, record, first };
    },
    // a course flown to its end in so many seconds. Returns { was: the best before, or null, record }
    raced(id, seconds) { const was = Object.hasOwn(data.races, id) ? data.races[id] : null, record = was === null || seconds < was; if (record) { data.races[id] = Math.round(100 * seconds) / 100; save(); } return { was, record }; },
    get races() { return { ...data.races }; },
    get summary() {
      const all = Object.entries(data.landings), stood = all.filter(([, l]) => l.n > l.crashes);
      return { worlds: stood.length, landings: all.reduce((n, [, l]) => n + l.n, 0), crashes: all.reduce((n, [, l]) => n + l.crashes, 0), best: Object.fromEntries(stood.map(([w, l]) => [w, { points: l.best, grade: l.grade }])) };
    },
    forget() { data = read(null); try { storage()?.removeItem(KEY); } catch { /* nothing was kept */ } },
  };
}
