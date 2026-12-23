// "In 30 minutes or it's free" – by whose clock? A pizza run to Sagittarius A*. The pizza, the pizzeria and the customers
// are invented. The clocks are not: this file adds up the proper time along the way the ship has really flown, in the
// Schwarzschild metric around the hole. No drawing here, so all of it is tested in node (tests/pizza.test.mjs).
//
// Lengths in Schwarzschild radii r_s from the centre of the hole, t in r_s/c (42 s for Sgr A*), t being the time of a clock
// far away. The page's straight coordinates are read as Schwarzschild's r and angles, as everywhere near the hole.
import { SGR_A, hoverDilation } from './blackhole.js';

export const UNIT_S = SGR_A.rsLightSeconds;     // seconds per r_s/c
export const LAPSE = 60;                        // one second of watching is a minute far away
export const PICKUP = 30, PROMISE_MIN = 30;     // the pizzeria, in r_s; the promise, in minutes
export const CRUISE = 0.8, HURRY = 0.95;        // top speed as measured by somebody hovering at the spot, in c; the second one with boost
export const GENTLE = 0.2;                      // anything faster is not a delivery but an impact
const PIZZA_KG = 0.5, C = 299792458, KILOTON = 4.184e12;
const LONGEST = 0.1 * LAPSE / UNIT_S;           // the page's longest frame, in r_s/c

export const CUSTOMERS = [
  { name: 'Aunt Isco', r: 3, where: 'on the last stable orbit, at the inner edge of the disc' },
  { name: 'Phil Photon', r: 1.5, where: 'on the photon sphere, where he can see the back of his own head' },
  { name: 'The Brinks', r: 1.05, where: 'almost on the horizon; nice view, terrible phone reception' },
];
export const reach = (customer) => Math.max(0.04, 0.35 * (customer.r - 1));   // so close (r_s) counts as delivered

const DEEPEST = 1.0005;                         // the picture ends here as well (blackhole.js)

const len = (v) => Math.hypot(v[0], v[1], v[2]);
// One short piece of the way, from p to q within dt: how much time passes on board (r_s/c), and how fast that is for
// somebody hovering there (in c). dτ² = f dt² − dr²/f − r²dφ², f = 1 − 1/r.
export function along(p, q, dt) {
  const a = len(p), b = len(q), f = Math.max(1e-9, 1 - 2 / (a + b)), dr2 = (b - a) ** 2;
  const across2 = Math.max(0, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 - dr2);
  const beta2 = dt > 0 ? (dr2 / f + across2) / (f * dt * dt) : 0;
  return { tau: dt * Math.sqrt(f * Math.max(0, 1 - beta2)), beta: Math.sqrt(beta2) };
}
// How many r_s per r_s/c the ship may cover from p in the direction n (the way it moves, not where its nose points), so that nobody hovering near by sees it go faster than
// beta. Light itself slows down like this for a distant clock, and stops at the horizon: nobody can fall in while t runs.
export function limitAt(p, n, beta) {
  const r = len(p), c = (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / r; if (r < DEEPEST && c < 0) return 0;
  const c2 = Math.min(1, c * c);
  const at = (x) => { const f = Math.max(1e-6, 1 - 1 / x); return beta / Math.sqrt(c2 / (f * f) + (1 - c2) / f); };
  let v = at(r);
  for (let i = 0; i < 3; i++) v = Math.min(v, at(Math.max(DEEPEST - 1e-4, r - v * Math.sqrt(c2) * LONGEST)));    // it gets slower on the way down, within one frame too
  return v;
}

// In which direction the camera at p sees something at q: light bends, so it is not where the straight line points. The
// path nearest to straight, from u'' = 1.5 u² − u, as a unit vector in the directions of somebody hovering at p.
export function seenAt(p, q) {
  const r0 = len(p), r1 = len(q), e = p.map((x) => x / r0), dot = Math.max(-1, Math.min(1, (e[0] * q[0] + e[1] * q[1] + e[2] * q[2]) / r1)), phi = Math.acos(dot);
  let side = q.map((x, k) => x / r1 - dot * e[k]), l = len(side);
  if (l < 1e-6) { if (dot > 0) return e.map((x) => (r1 < r0 ? -x : x)); side = Math.abs(e[1]) < 0.9 ? [-e[1] * e[0], 1 - e[1] * e[1], -e[1] * e[2]] : [1 - e[0] * e[0], -e[0] * e[1], -e[0] * e[2]]; l = len(side); }
  side = side.map((x) => x / l);
  const N = 64, h = phi / N, goal = 1 / r1;
  const tooClose = (angle) => {                  // angle from straight down: does this ray pass below q?
    let u = 1 / r0, w = u / Math.tan(angle);
    for (let i = 0; i < N; i++) {
      w += 0.5 * h * (1.5 * u * u - u); u += h * w; w += 0.5 * h * (1.5 * u * u - u);
      if (u >= 1) return true; if (u <= 0) return false;
    }
    return u > goal;
  };
  let lo = 1e-6, hi = Math.PI - 1e-6;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (tooClose(m)) lo = m; else hi = m; }
  const down = Math.cos(hi) / Math.sqrt(Math.max(1e-6, 1 - 1 / r0)), across = Math.sin(hi), n = Math.hypot(down, across);     // (rulers standing upright are shorter there)
  return e.map((x, k) => (-x * down + side[k] * across) / n);
}

// The run itself: customer, their place at (r_s), and three clocks in seconds
export function createRun(customer, at) {
  const slow = 1 / hoverDilation(customer.r), run = { customer, at, far: 0, courier: 0, theirs: 0, beta: 0, rate: 1, theirRate: slow, flown: 0, deepest: Infinity, arrived: null };
  run.step = (p, q, seconds) => {
    if (run.arrived || !(seconds > 0)) return run;
    const dt = seconds / UNIT_S, { tau, beta } = along(p, q, dt);
    run.far += seconds; run.courier += tau * UNIT_S; run.theirs += seconds * slow; run.rate = tau / dt; run.beta = beta;
    run.flown += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); run.deepest = Math.min(run.deepest, len(q));
    // the nearest point of this piece to the customer
    const d = q.map((x, k) => x - p[k]), w = at.map((x, k) => x - p[k]), dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    const s = dd > 0 ? Math.max(0, Math.min(1, (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / dd)) : 0;
    if (Math.hypot(...w.map((x, k) => x - s * d[k])) <= reach(customer)) run.arrived = { beta };
    return run;
  };
  run.distance = (p) => Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
  return run;
}

export const mmss = (s) => { const n = Math.floor(s + 1e-6); return n < 3600 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : `${Math.floor(n / 3600)}:${String(Math.floor(n / 60) % 60).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
// What is left of the oven: it cools by the courier's clock (time constant 25 minutes in the box, invented)
export const pizzaC = (courierSeconds) => 20 + 65 * Math.exp(-courierSeconds / 1500);
export const impactKt = (beta) => (1 / Math.sqrt(1 - Math.min(beta, 0.999999) ** 2) - 1) * PIZZA_KG * C * C / KILOTON;
const energy = (kt) => (kt >= 1000 ? `${(kt / 1000).toPrecision(2)} megatons` : `${kt >= 10 ? Math.round(kt) : kt.toPrecision(2)} kilotons`);

// The reckoning. The customer picks the clock, and it is always the one that costs them least.
export function reckon({ customer, far, courier, theirs, arrived }) {
  const late = (s) => s > PROMISE_MIN * 60, free = late(far) || late(theirs) || late(courier), thrown = arrived.beta > GENTLE;
  const kt = thrown ? impactKt(arrived.beta) : 0, says = [];
  if (thrown) says.push(`You came in at ${Math.round(arrived.beta * 100)} % of the speed of light. That was ${energy(kt)} of Margherita. The doorbell works, you know.`);
  if (!free) says.push(thrown ? 'On time by every clock, I admit. I will pay for the pizza if you pay for the house.' : 'On time by every clock there is. I have looked for something to complain about, and I am still looking. The basil!');
  else if (late(theirs) && late(courier)) says.push('Late by every clock in the universe, yours included. Free, please.');
  else if (late(theirs)) says.push(`Your watch says ${mmss(courier)}? I do not eat by your watch. Free, please.`);
  else says.push(`On my clock you took ${mmss(theirs)}, which is fine. But the clock at the pizzeria says ${mmss(far)}, and I have always trusted the pizzeria. Free, please.`);
  return { customer: customer.name, free, thrown, kilotons: kt, pizzaC: pizzaC(courier), minutes: { pizzeria: far / 60, courier: courier / 60, customer: theirs / 60 }, complaint: says.join(' ') };
}
