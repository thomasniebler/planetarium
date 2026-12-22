// How close to a planet its ground is made ready (small moons: some kilometres), and how low a ship may come before it is there (in the unit of R).
// Apart from descent.js, so that the page need not load all of the surface for them.
export const from = (R, km) => Math.max(0.1 * R, 6 * km);
export const waitAt = (R) => 0.025 * R;
