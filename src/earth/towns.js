// Which town one is in, and which way the others lie. X, Z: metres east and south of the place's middle.
const REACH = [0, 500, 1200];             // how far from its middle one is in a village and in a town, m

// the town or village that (X, Z) is in, or null
export function townAt(place, X, Z) {
  let best = null, k = 1;
  for (const [name, x, y, size] of place?.wide?.towns ?? []) { const q = Math.hypot(X - x, Z + y) / REACH[size]; if (q < k) { k = q; best = name; } }
  return best;
}
// the towns one can drive to: { name, x, z (from here, east and south), distM: in a straight line }, nearest first, without the one one is in
export function signpost(place, X, Z) {
  const w = place?.wide, here = townAt(place, X, Z); if (!w?.towns) return [];
  const goals = [place.name, ...w.starts.map((s) => s.name)];
  return w.towns.filter((t) => goals.includes(t[0]) && t[0] !== here).map(([name, x, y]) => ({ name, x: x - X, z: -y - Z, distM: Math.round(Math.hypot(x - X, y + Z)) })).sort((a, b) => a.distM - b.distM);
}
