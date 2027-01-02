// A universe of one's own that one can invite others into. Most of it is the same for everybody anyway; what differs is a short recipe:
// gravity, masses, which bodies are gone, and how far Mars has been made habitable. The recipe travels in the invitation, never to the
// service. That only gets the number of the universe, so that whoever has the invitation meets those who have it too, and nobody else.
const NAME = /^[\p{L}\p{N} .+\-*'’()\[\]]{1,40}$/u, ID = /^[a-z0-9]{20}$/, MOST = 60, FAR = 4e6;      // days (about 11,000 years): no date beyond that
export const PLAIN = { g: 1, mass: {}, gone: [], mars: 0 };
export const isPlain = (r) => r.g === 1 && !Object.keys(r.mass).length && !r.gone.length && !r.mars;
export const goodDays = (d) => Number.isFinite(d) && Math.abs(d) <= FAR;
export const newId = (random = (n) => crypto.getRandomValues(new Uint8Array(n))) => [...random(20)].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

// into the address of an invitation, and out of it again. It comes from someone else, so everything in it is checked; null: nonsense
export function write(query, { id, recipe }) {
  query.set('fork', id); if (recipe.g !== 1) query.set('g', String(+recipe.g.toPrecision(6))); if (recipe.mars) query.set('mars', String(recipe.mars));
  const mass = Object.entries(recipe.mass); if (mass.length) query.set('mass', mass.map(([n, f]) => `${n}:${+f.toPrecision(6)}`).join(',')); if (recipe.gone.length) query.set('gone', recipe.gone.join(','));
}
export function read(query) {
  const id = query.get('fork'); if (!ID.test(id ?? '')) return null; const number = (v, low, high) => (v.trim() && Number(v) >= low && Number(v) <= high ? Number(v) : null);
  const g = number(query.get('g') ?? '1', -1, 1000), mars = number(query.get('mars') ?? '0', 0, 1000), gone = (query.get('gone') ?? '').split(',').filter(Boolean), pairs = (query.get('mass') ?? '').split(',').filter(Boolean).map((s) => s.split(':'));
  if (g === null || mars === null || gone.length > MOST || pairs.length > MOST || !gone.every((n) => NAME.test(n))) return null; const mass = {};
  for (const p of pairs) { const f = p.length === 2 && NAME.test(p[0]) ? number(p[1], 1e-6, 1e6) : null; if (f === null) return null; mass[p[0]] = f; }
  const recipe = { g, mass, gone, mars: Math.round(mars) }; return isPlain(recipe) ? null : { id, recipe };
}

// what is different there, in a few words
export function tell({ g, mass, gone, mars }) {
  const out = [], few = (l) => (l.length > 3 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
  if (gone.length) out.push(`without ${few(gone)}`); if (g !== 1) out.push(`with ${+g.toPrecision(3)} times the gravity`);
  const m = Object.entries(mass).map(([n, f]) => `${n} at ${+f.toPrecision(3)} times its mass`); if (m.length) out.push(`with ${few(m)}`); if (mars) out.push(`with a Mars made habitable for ${mars} years`);
  return out.join(', ');
}
