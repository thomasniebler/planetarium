// The air of an invented world of another star, for air.js: how deep and how high it is follows from the pressure, the
// temperature and the gravity the page gives that world (exoworlds.js); its colour from what it is made of. Light: the star's colour.
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function airOf(w, light = [1, 1, 1]) {
  if (!w.pressureBar) return null;
  const gas = w.kind === 'gas', p = Math.min(w.pressureBar, 4), mol = gas ? 2.3 : w.kind === 'terran' || w.kind === 'ocean' || w.kind === 'city' ? 29 : 44;
  // the height over which the air thins out to a third, in radii; drawn twice as high, like the Earth's
  const height = clamp(2 * (8.314 * w.tempK / (mol * 1e-3 * w.g)) / (w.radiusEarth * 6.371e6), 0.0012, gas ? 0.008 : 0.014), under = (c) => c.map((x, i) => x * light[i]);
  if (gas) {
    const hot = clamp((w.tempK - 900) / 900, 0, 1);
    return { color: under(mix([0.5, 0.72, 1], w.tint, 0.3 + 0.4 * hot)), dense: 0.05 + 0.1 * (1 - hot), height, haze: [...under(mix(w.tint, [1, 1, 1], 0.4)), 0.04 + 0.05 * hot], forward: 0.6 };
  }
  if (mol === 29) return { color: under([0.35, 0.6, 1]), dense: 0.21 * p ** 0.6, height, haze: [...under([1, 0.95, 0.88]), 0.035 * p ** 0.5], ozone: 0.8 };
  const dust = w.kind === 'desert' ? 0.12 : w.kind === 'lava' ? 0.6 : 0.05;
  return { color: under(w.colors.sky ?? [0.5, 0.6, 0.8]), dense: 0.16 * p ** 0.7, height, haze: [...under(w.colors.haze), dust * p ** 0.35], forward: 0.7 };
}
