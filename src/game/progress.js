// What one has achieved, kept in this browser only: the landings by hand, one entry for every world. Whatever game comes on
// top of it (goals, rewards) keeps its things here too, so that there is one place to save, to read and to forget.
// storage: () => localStorage, or anything like it. Where that is blocked or full, it lasts until the page is closed.
const KEY = 'planetarium.game';
const RANK = { crash: 0, rough: 1, good: 2, feather: 3 };
const whole = (v, most = 1e9) => (Number.isFinite(v) && v >= 0 ? Math.min(most, Math.floor(v)) : 0);

function read(text) {          // (whatever is in there, nobody may crash the page with it)
  const out = { v: 1, landings: {} };
  try {
    const got = JSON.parse(text);
    if (got?.v !== 1) return out;
    for (const [world, l] of Object.entries(got.landings ?? {}).slice(0, 2000)) if (l && Object.hasOwn(RANK, l.grade)) out.landings[world.slice(0, 80)] = { n: whole(l.n), crashes: whole(l.crashes), best: whole(l.best, 100), grade: l.grade };
  } catch { /* begin anew */ }
  return out;
}
export function createProgress({ storage = () => null } = {}) {
  let data; try { data = read(storage()?.getItem(KEY)); } catch { data = read(null); }
  const save = () => { try { storage()?.setItem(KEY, JSON.stringify(data)); } catch { /* then only until the page closes */ } };
  return {
    // world: 'Sun/Mars'. Returns { best, record: better than ever before here, first: the first time this world has been landed on by hand }
    landed(world, { grade, points }) {
      const l = Object.hasOwn(data.landings, world) ? data.landings[world] : (data.landings[world] = { n: 0, crashes: 0, best: 0, grade: 'crash' }), stood = l.n - l.crashes;
      const record = grade !== 'crash' && points > l.best && stood > 0, first = grade !== 'crash' && stood === 0;
      l.n++; if (grade === 'crash') l.crashes++; l.best = Math.max(l.best, points); if (RANK[grade] > RANK[l.grade]) l.grade = grade;
      save(); return { best: l.best, record, first };
    },
    get summary() {
      const all = Object.entries(data.landings), stood = all.filter(([, l]) => l.n > l.crashes);
      return { worlds: stood.length, landings: all.reduce((n, [, l]) => n + l.n, 0), crashes: all.reduce((n, [, l]) => n + l.crashes, 0), best: Object.fromEntries(stood.map(([w, l]) => [w, { points: l.best, grade: l.grade }])) };
    },
    forget() { data = read(null); try { storage()?.removeItem(KEY); } catch { /* nothing was kept */ } },
  };
}
