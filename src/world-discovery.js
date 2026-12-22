import { habitableZone } from './galaxy/planetmath.js';
import { cityWorlds, radiusFromMass, worldOf } from './galaxy/exoworlds.js';
import { inventSystem } from './galaxy/starsystems.js';
import { planetName } from './catalogue-search.js';

export function candidateFacts(sys, p) {
  const hz = habitableZone(sys.lum);
  const radius = p[4] > 0 ? p[4] : p[5] > 0 ? radiusFromMass(p[5]) : null;
  const inZone = !!(hz && p[1] > 0 && p[1] >= hz[0] && p[1] <= hz[1]);
  return { radius, estimated: !(p[4] > 0) && radius !== null, inZone,
    earthLike: inZone && radius !== null && radius >= 0.5 && radius <= 1.6 };
}

// The same seed, host name and city selection used by the flight and landing model.
// Temporary generated hosts are kept outside the scene until the user picks one.
export function discoverWorlds({ filter, hosts, nearby = [], origin }) {
  const entries = [];
  const known = new Map(hosts.filter(h => h.system && !h.system.invented)
    .filter(h => (h.index ?? h.system.star) !== undefined).map(h => [h.index ?? h.system.star, h]));
  const cities = cityWorlds(hosts.filter(h => !h.system.invented).map(h => h.system));
  const simulated = filter === 'inhabited' || filter === 'cities';
  function scan(item, star) {
    const sys = item.system;
    if (!sys || sys.real) return;
    const distPc = Math.hypot(...item.local.map((x, i) => x - origin[i]));
    for (const planet of sys.planets) {
      const facts = candidateFacts(sys, planet);
      let description;
      if (simulated) {
        if (!planet[1]) continue;
        const w = worldOf(sys, planet, cities);
        if (filter === 'cities' ? w.kind !== 'city' : !(w.kind === 'city' || w.life.aliens > 0)) continue;
        description = 'Simulated ' + (w.kind === 'city' ? 'city world · ' + w.life.wise + ' sages' :
          w.kind + ' world · ' + w.life.aliens + ' alien species') + (sys.invented ? ' · fictional planet' : ' · catalogued planet');
      } else {
        if (!(filter === 'earthlike' ? facts.earthLike : facts.inZone)) continue;
        description = (sys.invented ? 'Fictional candidate' : 'Catalogue candidate') + ' · habitable zone' +
          (facts.radius === null ? ' · size unknown' : ' · ' + (facts.estimated ? '≈ ' : '') + facts.radius.toFixed(2) + ' R⊕');
      }
      entries.push({ name: planetName(sys.name, planet[0]), aliases: [planetName(item.name, planet[0])],
        item, planet, star, description, distPc });
    }
  }
  for (const host of hosts) scan(host);
  for (const s of nearby) {
    if (known.has(s.index)) continue;
    const name = s.named?.name ?? (s.index !== undefined ? 'Star ' + s.index : 'Gaia star ' + s.deep);
    const system = s.named?.system ?? inventSystem({ key: s.key, name, absMag: s.absMag, T: s.T });
    // If a catalogue host with unknown planets becomes known elsewhere, prefer the existing entry.
    if (!system.invented) continue;
    scan({ kind: 'star', name, index: s.index, local: s.local, absMag: s.absMag, teff: s.T,
      distPc: Math.hypot(...s.local), system }, s);
  }
  entries.sort((a, b) => a.distPc - b.distPc || a.name.localeCompare(b.name));
  return entries;
}
