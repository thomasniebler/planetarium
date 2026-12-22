// Names in exo.json can be a suffix, a component plus suffix or a full alternate designation.
export function planetName(host, suffix) {
  if (suffix.startsWith('.')) return host + suffix;
  return /^(?:[A-Z] )?[a-z]$/.test(suffix) ? host + ' ' + suffix : suffix;
}

export function destinations(sky) {
  const entries = [];
  for (const item of sky.items) {
    if (item.isSun || !['star', 'exo', 'dso', 'glob', 'gal', 'web'].includes(item.kind)) continue;
    const sys = item.system;
    entries.push({ name: item.name, aliases: [item.bayer, sys?.name].filter(Boolean), item });
    if (!sys || sys.real || sys.invented) continue;
    for (const p of sys.planets) {
      entries.push({ name: planetName(sys.name, p[0]), aliases: [planetName(item.name, p[0])], item, planet: p });
    }
  }
  return entries;
}

export function numberedStar(sky, query) {
  const match = /^(?:star\s*#?|#)(\d+)$/i.exec(query.trim());
  if (!match || !sky) return;
  const i = Number(match[1]);
  if (i >= sky.counts.withDistance) return;
  const known = sky.starItem(i);
  if (known) return known;
  const { local, absMag } = sky.starInfo(i);
  return { kind: 'star', index: i, name: 'Star #' + i, local, absMag, distPc: Math.hypot(...local), prio: 100 };
}

const key = s => s.toLowerCase().replace(/[\s'’‐‑–-]/g, '');

export function indexCommands(commands) {
  const indexed = commands.map(c => ({ c, keys: [c.name ?? c.label, ...(c.aliases ?? [])].map(key), text: c.label.toLowerCase() }));
  // secret: found only by typing its name in full
  return query => {
    const q = key(query), terms = query.toLowerCase().trim().split(/\s+/);
    const exact = [], prefix = [], other = [];
    for (const { c, keys, text } of indexed) {
      if (q && keys.includes(q)) exact.push(c);
      else if (c.secret) continue;
      else if (q && keys.some(k => k.startsWith(q))) prefix.push(c);
      else if (!q || keys.some(k => k.includes(q)) || terms.every(t => text.includes(t))) other.push(c);
    }
    return [...exact, ...prefix, ...other];
  };
}

export function distanceText(au) {
  if (!Number.isFinite(au)) return 'unknown';
  const rounded = value => value.toLocaleString('en', { maximumSignificantDigits: 4 });
  if (au < 0.01) return rounded(au * 149597870.7) + ' km';
  if (au < 1000) return rounded(au) + ' AU';
  return rounded(au / 63241.077) + ' ly';
}
