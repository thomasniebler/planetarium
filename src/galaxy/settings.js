// What the settings panel offers where one is. A control that would do nothing here is not shown; it comes back
// where it works. What only starts something is no setting: that is in the search and under Ideas.
// s: { ground, earth, home, horizon, planets, ship, local, drive, far, collision, diagnostics, beacon, nova }
//   earth: the sky as seen from the Earth (home: or from another star) · local: on board among planets
const lapse = (s) => s.ship && !s.local && s.drive !== 'cruise';      // only these drives have a time-lapse
const runs = (s) => !s.ground && !s.earth && !s.ship;                 // on board and on the ground time runs by itself
// whose clock counts: on board the ship's own (updateBeacon in universe.js: only with the physical drives; novaYears in clocks.js)
const beacon = (s) => s.beacon && !s.ground, nova = (s) => s.nova && !s.ground;
export const SHOWN = {
  labels: (s) => !s.ground, map: (s) => s.ground,
  time: (s) => runs(s) || beacon(s) || nova(s), clock: runs, backwards: (s) => runs(s) && s.planets,
  beacon, beaconClock: (s) => beacon(s) && !(lapse(s) && s.drive !== 'warp'), nova, novaClock: (s) => nova(s) && !(s.ship && (s.local || s.drive !== 'cruise')),
  solar: (s) => s.planets && !s.ground && !s.earth, size: (s) => !s.ship, drift: (s) => s.diagnostics,
  sky: (s) => !s.ground, belts: (s) => s.planets || s.local,
  earth: (s) => s.earth, horizon: (s) => !s.home, place: (s) => !s.home && s.horizon,
  ship: (s) => s.ship && !s.ground, drive: (s) => !s.local, thrust: (s) => !s.local && s.drive === 'engine', lapse,
  far: (s) => s.far && !s.ground && !s.earth, masses: (s) => !s.collision,
};

// c: a control or a folder of lil-gui
export function createSettings(rules = SHOWN) {
  const placed = [];
  return {
    only(rule, c) { if (!rules[rule]) throw new Error(`No rule “${rule}” for the settings`); placed.push({ c, when: rules[rule], on: null }); return c; },
    update(s) { for (const p of placed) { const on = !!p.when(s); if (on !== p.on) { p.on = on; p.c.show(on); } } },
  };
}
