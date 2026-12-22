// Small facts about planets and their orbits, as plain functions (used by exoplanets.js, tested in node).

// What kind of world: by radius (in Earths) where it was measured, else by mass.
export function planetClass(radius, mass) {
  const r = radius ?? (mass === null || mass === undefined ? null : mass < 2 ? 1 : mass < 10 ? 2.2 : mass < 60 ? 4.5 : 11);
  if (r === null) return { label: 'planet of unknown size', color: '#c8c8c8', px: 5 };
  if (r < 1.6) return { label: 'rocky planet', color: '#d9b08c', px: 4.5 };
  if (r < 4) return { label: 'mini-Neptune', color: '#8fd3e8', px: 6 };
  if (r < 9) return { label: 'ice giant', color: '#7aa6ff', px: 7.5 };
  return { label: 'gas giant', color: '#e8c38f', px: 9.5 };
}
// Where water could stay liquid on a planet with air like Earth's (Kasting et al. 1993): distances in AU.
export const habitableZone = (lum) => (lum > 0 ? [Math.sqrt(lum / 1.1), Math.sqrt(lum / 0.53)] : null);
// A point on a Kepler ellipse (a, e) at mean anomaly M, in the orbit's own plane with the star in the focus.
export function ellipsePoint(a, e, M) {
  let E = M;
  for (let k = 0; k < 10; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E)];
}

// Both the camera and the point sprite must sample the same orbital phase.
export function orbitXYZ(o, time) {
  if (o.fixed) return o.fixed;
  const [x, y] = ellipsePoint(o.a, o.e, o.phase + 2 * Math.PI * time / o.days);
  const c = Math.cos(o.turn), s = Math.sin(o.turn);
  return [x * c - y * s, x * s + y * c, 0];
}
