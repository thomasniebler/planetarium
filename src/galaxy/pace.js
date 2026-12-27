// How fast the cruise drive goes between the stars when it is steered by hand: by how close together the stars stand round
// here (the distance to the CROWD-th nearest, which changes gently), not by the nearest one. That one changes all the
// time, and the speed would jump with it. A star brakes the ship only when the nose points at it, so that one can still
// fly up to a star and stop; those one flies past do not.
//
// Pure: parsecs in any one frame. sources(): [[positions (x, y, z, x, …), how many], …], every star that counts.
export const CROWD = 8;
// A star at right angles to the nose counts as this many times further away. With Shift only one within about a degree of
// the nose still brakes: at that speed there would otherwise be another one ahead every second.
export const ASIDE = 200, ASIDE_BOOST = 6000;

// the distance d to a star (dx, dy, dz away) as the drive counts it; dir: the unit vector the nose points along
export const aheadDistance = (d, dx, dy, dz, dir, boost) => (d > 0 ? d + (boost ? ASIDE_BOOST : ASIDE) * Math.max(0, d - (dx * dir[0] + dy * dir[1] + dz * dir[2])) : 0);

export function createPace(sources) {
  // Going through every star takes too long for every picture: only those within `reach` of `centre` are kept. The list
  // is right as long as the CROWD-th nearest is certainly on it.
  let list = new Float64Array(0), n = 0, total = -1, reach = 0;
  const centre = [0, 0, 0], best = new Float64Array(CROWD);
  const out = { spacing: Infinity, ahead: Infinity, nearest: Infinity, star: [0, 0, 0] };
  let scans = 0;

  function crowd(pos, count, at) { // squared distances of the nearest ones, sorted, into `best`
    for (let i = 0; i < 3 * count; i += 3) {
      const dx = pos[i] - at[0], dy = pos[i + 1] - at[1], dz = pos[i + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= best[CROWD - 1]) continue;
      let k = CROWD - 1; while (k > 0 && best[k - 1] > d2) { best[k] = best[k - 1]; k--; }
      best[k] = d2;
    }
  }
  function collect(all, sum, at) {
    scans++; total = sum; n = 0; for (let k = 0; k < 3; k++) centre[k] = at[k];
    best.fill(Infinity); for (const [pos, count] of all) crowd(pos, count, at);
    reach = 4 * Math.sqrt(best[CROWD - 1]);
    const r2 = reach * reach;
    if (list.length < 3 * sum) list = new Float64Array(3 * sum);
    for (const [pos, count] of all) for (let i = 0; i < 3 * count; i += 3) {
      const dx = pos[i] - at[0], dy = pos[i + 1] - at[1], dz = pos[i + 2] - at[2];
      if (dx * dx + dy * dy + dz * dz <= r2) { list[n++] = pos[i]; list[n++] = pos[i + 1]; list[n++] = pos[i + 2]; }
    }
  }
  const complete = (at) => Math.sqrt(best[CROWD - 1]) + Math.hypot(at[0] - centre[0], at[1] - centre[1], at[2] - centre[2]) <= reach;

  return {
    get scans() { return scans; },
    // spacing: how far apart the stars stand here; ahead: the distance that brakes, to `star`; nearest: the real one.
    // The same object every time.
    look(at, dir, boost = false) {
      const all = sources(); let sum = 0; for (const s of all) sum += s[1];
      best.fill(Infinity); crowd(list, n / 3, at);
      if (sum !== total || !complete(at)) collect(all, sum, at);
      out.spacing = Math.sqrt(best[CROWD - 1]); out.nearest = Math.sqrt(best[0]); out.ahead = Infinity;
      for (let i = 0; i < n; i += 3) {
        const dx = list[i] - at[0], dy = list[i + 1] - at[1], dz = list[i + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= out.ahead * out.ahead) continue;
        const e = aheadDistance(Math.sqrt(d2), dx, dy, dz, dir, boost);
        if (e < out.ahead) { out.ahead = e; for (let k = 0; k < 3; k++) out.star[k] = list[i + k]; }
      }
      return out;
    },
  };
}
