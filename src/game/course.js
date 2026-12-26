// Courses for low flight: gates of light along a real canyon or a real river, against the clock. The ground is measured
// (as far as the maps go), the gates, the rules and the prize ceremony are invented. createTrack() finds the way by itself:
// it feels its way along the lowest ground, or along the water. Only sums here, tested in node; course-view.js draws it.
export const RING = 26;              // m, radius of a gate
const NEAR = 5;                      // m beside the ring that still count: nobody argues with a glider about paint
export const PENALTY = 5;            // s for a gate one has missed

// follow: 'valley' or 'water'; step: m from gate to gate; clear: m above the ground or the water; box: gate behind which a speed camera stands
export const COURSES = [
  { id: 'canyon', name: 'Canyon run', body: 'Mars', lat: -13.55, lon: -65.35, headingDeg: 97, follow: 'valley', gates: 14, step: 1300, clear: 52, heightM: 160, box: 6,
    hello: 'Canyon run: Coprates Chasma, Mars. Walls of up to six kilometres, fourteen gates, no oncoming traffic since the planet formed.' },
  { id: 'main', name: 'Main slalom', body: 'Earth', lat: 49.7640, lon: 9.9586, headingDeg: 297, follow: 'water', gates: 9, step: 560, clear: 30, heightM: 90, box: null,
    hello: 'Main slalom, Würzburg. Nine gates along the river. The barges have right of way and do not know it.' },
];
export const courseOf = (id) => COURSES.find((c) => c.id === String(id).toLowerCase()) ?? null;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, p, b, q) => a.map((v, k) => v * p + b[k] * q);
// along the globe: from direction U, looking to F (level), turned by `turn` to the left, d metres on → { U, F }
export function along({ U, F }, turn, d, R) { const f = mix(F, Math.cos(turn), cross(U, F), Math.sin(turn)), a = d / R; return { U: unit(mix(U, Math.cos(a), f, Math.sin(a))), F: unit(mix(f, Math.cos(a), U, -Math.sin(a))) }; }

// from: { U, F } where it starts; probe(U) → { h: m above the level the ship's height counts from, wet }. next() → { P, F, r }, P in metres round the centre
export function createTrack({ from, R, probe, course, base = (U) => U.map((v) => v * R) }) {
  let at = from, n = 0; const { step, clear, follow } = course, WIDE = 0.62, N = 15;
  function price(turn) {
    let sum = 0; for (const [k, w] of [[0.3, 1], [0.55, 1], [0.8, 1.3], [1, 1.6], [1.5, follow === 'water' ? 0.9 : 0.5]]) {
      const p = along(at, turn * Math.min(1, 0.6 + 0.4 * k), k * step, R), q = probe(p.U);
      if (follow === 'water') { sum += q.wet ? 0 : 60 * w; for (const s of [-1, 1]) if (!probe(along(p, s * Math.PI / 2, 30, R).U).wet) sum += 14 * w; } else sum += q.h * w / 5.4;
    }
    return sum + (follow === 'water' ? 9 : 0.05 * step) * (turn / WIDE) ** 2;
  }
  return {
    get left() { return course.gates - n; },
    next() {
      if (n >= course.gates) return null; let best = 0, least = Infinity; for (let i = 0; i < N; i++) { const t = WIDE * (2 * i / (N - 1) - 1), p = price(t); if (p < least - 1e-9 || (Math.abs(p - least) < 1e-9 && Math.abs(t) < Math.abs(best))) { least = p; best = t; } }
      at = along(at, n ? best : 0.5 * best, step, R); n++;
      let h = -Infinity; for (const d of [-60, 0, 60]) h = Math.max(h, probe(along(at, 0, d, R).U).h);
      return { P: base(at.U, h + clear), F: at.F, U: at.U, r: RING };
    },
  };
}

// The race: the clock starts at the first gate. update(P, dt) → null or { what: 'start' | 'pass' | 'miss' | 'end', gate, ... }
export function createRace({ total }) {
  const s = { gate: 0, t: 0, missed: 0, on: false, done: false, total }; let last = null;
  return {
    state: s, get time() { return s.t + PENALTY * s.missed; },
    update(P, gate, dt) {
      if (s.done || !gate) { last = P; return null; } const was = last; last = [...P]; if (s.on) s.t += dt; if (!was) return null;
      const side = (p) => dot(mix(p, 1, gate.P, -1), gate.F), a = side(was), b = side(P); if (!(a < 0 && b >= 0)) return null;
      const k = a / (a - b), off = Math.hypot(...mix(mix(was, 1 - k, P, k), 1, gate.P, -1)); if (off > 40 * gate.r) return null;      // (that was the other side of the planet, or nearly)
      const hit = off <= gate.r + NEAR, n = s.gate++; if (!hit) s.missed++; if (n === 0) { s.on = true; s.t = dt * (1 - k); } else if (s.gate >= total) s.t -= dt * (1 - k);      // (from line to line, not from picture to picture)
      if (s.gate >= total) { s.done = true; s.on = false; return { what: 'end', gate: n, hit, off, time: this.time, missed: s.missed }; }
      return { what: n === 0 ? 'start' : hit ? 'pass' : 'miss', gate: n, hit, off, time: this.time, missed: s.missed };
    },
  };
}
export const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
export function verdict({ time, missed, total, best }) {
  if (missed === total) return 'Every single gate missed. Statistically, that takes talent.';
  if (missed > total / 2) return 'Most of the gates are still in mint condition.';
  if (best === null || best === undefined) return missed ? 'A first time on the board. The gates send their regards.' : 'A first time on the board, and not one gate missed. Suspicious.';
  if (time < best) return `Faster than ever, by ${(best - time).toFixed(1)} s. The trophy is imaginary, but large.`;
  return `${(time - best).toFixed(1)} s behind your best. The canyon has not moved, so it must be you.`;
}
