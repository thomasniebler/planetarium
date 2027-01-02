// Where the platforms float over a gas giant: one to each square of about a kilometre, always in its middle. So everybody who comes
// down near by stands on the same one, and its place follows from the planet alone. u: a direction on the planet's map, R: its radius, m
export const APART = 1000;      // m
export function raftAt(u, R) {
  const rows = Math.max(2, Math.round(Math.PI * R / APART)), row = Math.min(rows - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, u[1]))) / Math.PI + 0.5) * rows)), lat = ((row + 0.5) / rows - 0.5) * Math.PI;
  const c = Math.cos(lat), n = Math.max(3, Math.round(2 * Math.PI * R * c / APART)), lon = (Math.floor((Math.atan2(u[2], u[0]) / (2 * Math.PI) + 0.5) * n) % n + 0.5) / n * 2 * Math.PI - Math.PI;
  return [c * Math.cos(lon), Math.sin(lat), c * Math.sin(lon)];
}
// The ship's place on the deck: one of six round the middle, the one nearest to where it would look best (a: angle from x to z). Two ships
// are on the same place or well apart, and none stands in the gate
export const berth = (a) => (Math.round(a / (Math.PI / 3)) % 6) * (Math.PI / 3);
