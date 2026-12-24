// How much of a step the graphics card gets per picture. A picture may take long for reasons of its own (a telephone that
// saves power shows 30 a second, a slow laptop fewer), so the time of a picture alone says nothing: every few seconds this
// one looks how long a picture takes without the work, and gives as much work as makes it a third longer, not more.
const FREE = 0.022;                      // s: up to here nobody notices
const LOOK = 6, EVERY = 240;             // pictures: how long it looks, how often

export function createPacer(rows) {
  const least = Math.max(1, Math.ceil(rows / 16)); let now = least, base = 0, k = 0, seen = [];
  return {
    get rows() { return now; }, get base() { return base; },
    // dt: how long the last picture took, s. Returns the rows for this one
    next(dt) {
      const at = k++ % EVERY;
      if (at < LOOK) { if (at > 1) seen.push(dt); return 1; }          // (the first ones still pay for the work before)
      if (at === LOOK) { seen.sort((a, b) => a - b); base = seen[seen.length >> 1]; seen = []; return now; }
      if (at === LOOK + 1) return now;
      if (dt > Math.max(FREE, 1.35 * base)) now = Math.max(least, Math.floor(now * 0.85)); else now = Math.min(4 * rows, now + Math.max(1, now >> 3));
      return now;
    },
  };
}
