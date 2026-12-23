import test from 'node:test';
import assert from 'node:assert/strict';
import { hoverDilation } from '../src/galaxy/blackhole.js';
import { along, limitAt, seenAt, createRun, reckon, impactKt, mmss, CUSTOMERS, CRUISE, HURRY, UNIT_S, LAPSE, reach } from '../src/galaxy/pizza.js';

const near = (a, b, rel, what) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${what ?? ''} ${a} instead of ${b}`);

test('hovering: the clock of the known formula', () => {
  for (const r of [1.05, 1.5, 3, 30]) near(along([r, 0, 0], [r, 0, 0], 1).tau, 1 / hoverDilation(r), 1e-12);
  near(1 / hoverDilation(1.5), 0.57735, 1e-5);
});

test('a free circular orbit: sqrt(1 - 3/(2r)) for a whole turn', () => {
  for (const r of [3, 6, 20]) {
    const T = 2 * Math.PI * Math.sqrt(2 * r ** 3), n = 20000; let tau = 0;       // Kepler's law, r_s = 1
    const at = (i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n), 0];
    for (let i = 0; i < n; i++) tau += along(at(i), at(i + 1), T / n).tau;
    near(tau, T * Math.sqrt(1 - 1.5 / r), 1e-5, `r ${r}`);
  }
});

test('free fall from rest far away: proper time 2/3 (r1^1.5 - r2^1.5)', () => {
  let r = 30, tau = 0; const dt = 1e-3, v = (x) => (1 - 1 / x) / Math.sqrt(x);
  while (r > 1.5) { const m = r - v(r) * dt / 2, q = r - v(m) * dt; tau += along([r, 0, 0], [q, 0, 0], dt).tau; r = q; }
  near(tau, (2 / 3) * (30 ** 1.5 - r ** 1.5), 1e-4);
});

test('far from the hole it is special relativity', () => {
  const s = along([0, 1e7, 0], [0.8, 1e7, 0], 1); near(s.tau, 0.6, 1e-6); near(s.beta, 0.8, 1e-6);
});

test('the drive never beats light, in or out, at any frame rate, and never crosses the horizon', () => {
  for (const fps of [10, 60]) for (const n of [[-1, 0, 0], [-0.6, 0.8, 0], [0, 1, 0], [1, 0, 0]]) {
    let p = [n[0] > 0 ? 1.001 : 8, 0, 0];
    for (let i = 0; i < 120 * fps; i++) {
      const dt = LAPSE / fps / UNIT_S, v = limitAt(p, n, HURRY) * dt, q = p.map((x, k) => x + n[k] * v), s = along(p, q, dt);
      if (Math.hypot(...p) > 1.0001) assert.ok(s.beta < 0.99, `${fps} fps, ${n}: ${s.beta} at ${Math.hypot(...p)}`);
      assert.ok(Math.hypot(...q) > 1); p = q;
      if (Math.hypot(...p) > 60) break;
    }
  }
});

// straight to the customer, full speed
function fly(customer, beta, fps = 60) {
  const run = createRun(customer, [customer.r, 0, 0]); let p = [30, 0, 0];
  for (let i = 0; i < 300 * fps && !run.arrived; i++) { const v = limitAt(p, [-1, 0, 0], beta) * LAPSE / fps / UNIT_S, q = [p[0] - v, 0, 0]; run.step(p, q, LAPSE / fps); p = q; }
  return run;
}
test('the whole way: far clock against the integral, all three in order, 30 minutes possible', () => {
  for (const c of CUSTOMERS) {
    const run = fly(c, CRUISE), end = c.r + reach(c);
    assert.ok(run.arrived);
    near(run.far, UNIT_S * (30 - end + Math.log(29 / (end - 1))) / CRUISE, 0.02, c.name);
    near(run.theirs, run.far / hoverDilation(c.r), 1e-9);
    assert.ok(run.courier < run.far);
    assert.ok(fly(c, HURRY).far < 30 * 60, `${c.name} can be served in time`);
  }
  assert.ok(fly(CUSTOMERS[2], CRUISE).far > 30 * 60);                // for the last one without boost: late at the pizzeria, early at the door
  near(fly(CUSTOMERS[1], CRUISE, 15).courier, fly(CUSTOMERS[1], CRUISE, 120).courier, 0.02);
});

test('the clocks stop at the door', () => { const run = fly(CUSTOMERS[0], CRUISE), t = run.far; run.step([3, 0, 0], [3, 0, 0], 60); assert.equal(run.far, t); });

test('where one sees the customer: straight ahead far away, bent like the shader near the hole', () => {
  const flat = seenAt([1e6, 0, 0], [1e6, 1e5, 0]); near(flat[1], 1, 1e-3);
  const s = seenAt([30, 0, 0], [3, 0, 0]); near(s[0], -1, 1e-9);
  // follow a ray the way the shader does, from far away past the hole: whoever stands at its end is seen where it set out to
  for (const b of [4, 12]) {
    const x = [-3000, b], v = [1, 0];
    for (let i = 0; i < 1e6 && x[0] < 40 && x[1] > 1; i++) { const r = Math.hypot(...x), dt = Math.min(1, 0.01 * r), k = -1.5 * b * b / r ** 5 * dt; v[0] += k * x[0]; v[1] += k * x[1]; x[0] += v[0] * dt; x[1] += v[1] * dt; }
    const d = seenAt([-3000, b, 0], [...x, 0]), line = Math.atan2(x[1] - b, x[0] + 3000);
    assert.ok(Math.abs(Math.atan2(d[1], d[0])) < 0.02 * Math.abs(line), `b ${b}: ${Math.atan2(d[1], d[0])}, straight line ${line}`);
  }
  for (const p of [[2, 0, 0], [1.2, 0, 0]]) for (const t of [[0, 3, 0], [-1.5, 0, 0], [-1.5, 0.1, 0.1]]) { const v = seenAt(p, t); near(Math.hypot(...v), 1, 1e-9); }
});

test('the reckoning', () => {
  const c = CUSTOMERS[2], at = (far, courier, theirs, beta = 0.05) => reckon({ customer: c, far: far * 60, courier: courier * 60, theirs: theirs * 60, arrived: { beta } });
  assert.equal(at(28, 15, 6).free, false);
  const r = at(37, 20, 8); assert.equal(r.free, true); assert.match(r.complaint, /pizzeria says 37:00/); assert.match(r.complaint, /my clock you took 8:00/);
  assert.match(at(50, 40, 35).complaint, /every clock in the universe/);
  assert.match(at(50, 20, 35).complaint, /Your watch says 20:00/);
  assert.match(at(28, 15, 6, 0.8).complaint, /80 % of the speed of light.*7\.2 megatons/);
  near(impactKt(0.6), 0.25 * 0.5 * 299792458 ** 2 / 4.184e12, 1e-9);
  assert.equal(mmss(61.9), '1:01'); assert.equal(mmss(3725), '1:02:05');
});
