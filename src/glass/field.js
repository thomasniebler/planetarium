// What floats in the wine, and where: molecules, cells, crystals, the parts of an atom. Only numbers, always the same ones.
// The camera comes along a spiral towards the origin (gaze, path); whatever would stand in its way is left out.
export function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// the turn of everything at a distance of 10^e m, as rows; it turns on as one goes deeper
export function gaze(e, yaw = 0, pitch = 0) {
  const a = 0.42 * e + yaw, b = 0.2 * Math.sin(0.9 * e) + pitch, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return [[ca, 0, sa], [sa * sb, cb, -ca * sb], [-sa * cb, sb, ca * cb]];
}
export const path = (e) => gaze(e)[2].map((v) => v * 10 ** e);               // where the camera is, m
// is a ball at p (in units of `unit` metres) clear of the camera's way between 10^from and 10^to metres?
export function clear(p, r, unit, from, to, room = 0.16) {
  for (let e = from; e >= to; e -= 0.04) { const c = path(e), d = 10 ** e / unit; if (Math.hypot(p[0] - c[0] / unit, p[1] - c[1] / unit, p[2] - c[2] / unit) < r + room * d) return false; }
  return true;
}
const dir = (R) => { const z = 2 * R() - 1, a = 6.28318 * R(), s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
function turn(R) {      // any orientation, as rows
  const a = dir(R); let b = dir(R); const k = a.reduce((s, v, i) => s + v * b[i], 0); b = b.map((v, i) => v - k * a[i]); const l = Math.hypot(...b); b = b.map((v) => v / l);
  return [a, b, [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]];
}
const put = (M, v, at) => [0, 1, 2].map((k) => at[k] + M[0][k] * v[0] + M[1][k] * v[1] + M[2][k] * v[2]);

// ---- molecules, nanometres. An atom: [element, x, y, z]
export const RADIUS = { O: 0.152, H: 0.11, C: 0.17 };
export const WATER = [['O', 0, 0, 0], ['H', 0.0757, 0.0586, 0], ['H', -0.0757, 0.0586, 0]];
export const ETHANOL = [['C', -0.121, -0.026, 0], ['C', 0.007, 0.056, 0], ['O', 0.118, -0.031, 0], ['H', -0.208, 0.039, 0], ['H', -0.125, -0.089, 0.089], ['H', -0.125, -0.089, -0.089], ['H', 0.01, 0.12, 0.089], ['H', 0.01, 0.12, -0.089], ['H', 0.196, 0.024, 0]];
const PER_NM3 = 30, SHARE = 25;               // molecules in a cubic nanometre of wine at 12 % by volume; one in 25 is ethanol
// all molecules within `radius` nm: { kind, at, atoms: [{ el, p }] }. The first is the water molecule one goes into
export function molecules(radius = 2.3, seed = 5) {
  const R = dice(seed), cell = 0.3, grid = new Map(), key = (a) => a.map((v) => Math.floor(v / cell)).join(), list = [];
  const free = (p, r) => { const c = p.map((v) => Math.floor(v / cell)); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) for (const q of grid.get([c[0] + i, c[1] + j, c[2] + k].join()) ?? []) if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < r + q[3]) return false; return true; };
  const hold = (p, r) => { const k = key(p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([...p, r]); };
  const add = (kind, shape, at, M) => list.push({ kind, at, atoms: shape.map(([el, ...v]) => ({ el, p: put(M, v, at) })) });
  // its hydrogens to the sides and away from the camera, so that one looks at the oxygen
  const G = gaze(-9.6); add('water', WATER, [0, 0, 0], [G[0], G[2].map((v, k) => -0.8 * v + 0.6 * G[1][k]), G[1]]); hold([0, 0, 0], 0.135);
  const total = Math.round(4.18879 * radius ** 3 * PER_NM3), tails = Math.round(total / SHARE);
  for (let i = 0, tries = 0; i < total && tries < total * 60; tries++) {
    const tail = i < tails, p = dir(R).map((v) => v), l = radius * Math.cbrt(R()), at = p.map((v) => v * l), M = turn(R);
    if (tail) { const heads = [-0.121, 0.007, 0.118].map((v, k) => put(M, [v, [-0.026, 0.056, -0.031][k], 0], at)); if (!heads.every((q) => free(q, 0.16))) continue; heads.forEach((q) => hold(q, 0.16)); } else { if (!free(at, 0.135)) continue; hold(at, 0.135); }
    i++; if (clear(at, tail ? 0.3 : 0.2, 1e-9, -8.4, -9.9, 0.1)) add(tail ? 'ethanol' : 'water', tail ? ETHANOL : WATER, at, M);
  }
  return list;
}

// ---- the electrons of oxygen, ångströms: places drawn from hydrogen-like orbitals with Slater's effective charges
const BOHR = 0.529177, SHELLS = [['1s', 1, 7.66, 2], ['2s', 2, 4.49, 2], ['2p', 2, 4.45, 4]];
export function electrons(count, seed = 9) {
  const R = dice(seed), out = [], gamma = (n) => { let p = 1; for (let i = 0; i < n; i++) p *= 1 - R(); return -Math.log(p); };
  for (let i = 0; i < count; i++) {
    let k = R() * 8, s = 0; while (k >= SHELLS[s][3]) k -= SHELLS[s++][3];
    const [name, n, Z] = SHELLS[s]; let r, d = dir(R);
    if (name === '1s') r = gamma(3) / (2 * Z) * BOHR;                                   // r² exp(-2Zr)
    else if (name === '2p') { r = gamma(5) / Z * BOHR; const axis = Math.floor(R() * 3); while (d[axis] ** 2 < R()) d = dir(R); }      // r⁴ exp(-Zr), cos²
    else { let u; do u = R() < 0.25 ? gamma(3) : gamma(5); while (((2 - u) ** 2) / (4 + u * u) < R()); r = u / Z * BOHR; }      // r² (2 - Zr)² exp(-Zr): with its empty shell
    out.push({ shell: s, n, p: d.map((v) => v * r) });
  }
  return out;
}

// ---- the nucleus of oxygen-16, femtometres. The first is the proton one goes into, at the origin
export const NUCLEON = 0.84;
export function nucleus(seed = 3) {
  const R = dice(seed), at = Array.from({ length: 16 }, () => dir(R).map((v) => v * 2.6 * Math.cbrt(R())));
  for (let n = 0; n < 400; n++) {
    for (const a of at) for (let k = 0; k < 3; k++) a[k] *= 0.985;
    for (let i = 0; i < 16; i++) for (let j = 0; j < i; j++) { const d = at[i].map((v, k) => v - at[j][k]), l = Math.hypot(...d) || 1, push = (1.62 - l) / 2; if (push > 0) for (let k = 0; k < 3; k++) { at[i][k] += d[k] / l * push; at[j][k] -= d[k] / l * push; } }
  }
  const G = gaze(-14)[2], front = at.reduce((b, a, i) => (a.reduce((s, v, k) => s + v * G[k], 0) > at[b].reduce((s, v, k) => s + v * G[k], 0) ? i : b), 0), o = [...at[front]];
  const rest = at.filter((_, i) => i !== front).map((a) => a.map((v, k) => v - o[k]));
  return [{ proton: true, p: [0, 0, 0] }, ...rest.map((p, i) => ({ proton: i % 2 === 0 && i < 14, p }))];
}

// ---- larger things. Each in a unit of its own: µm for cells, crystals and bubbles, nm for the tangles
export function scatter(count, { unit, near, far, size, from, to, seed, room = 0.2 }) {
  const R = dice(seed), out = [];
  for (let tries = 0; out.length < count && tries < 4000; tries++) {
    const r = size[0] + (size[1] - size[0]) * R() ** 1.6, l = near + (far - near) * R(), p = dir(R).map((v) => v * l);
    if (l < r * 1.3 || out.some((o) => Math.hypot(...o.p.map((v, k) => v - p[k])) < (o.r + r) * 1.15) || !clear(p, r, unit, from, to, room)) continue;
    out.push({ p, r, turn: turn(R), roll: R() });
  }
  return out;
}
// chains of beads, wound up: { p, coil }
export function tangles(coils = 7, beads = 210, seed = 21) {
  const R = dice(seed), out = [];
  for (const [coil, c] of scatter(coils, { unit: 1e-9, near: 45, far: 190, size: [24, 38], from: -6.2, to: -8.2, seed: seed + 1, room: 0.12 }).entries()) {
    let p = [...c.p], v = dir(R);
    for (let i = 0; i < beads; i++) {
      const w = dir(R); v = v.map((q, k) => q * 0.8 + w[k] * 0.62 + (c.p[k] - p[k]) / c.r * 0.3); const l = Math.hypot(...v); v = v.map((q) => q / l); p = p.map((q, k) => q + v[k] * 3.1);
      if (clear(p, 2.4, 1e-9, -6.2, -8.3, 0.08)) out.push({ p, coil, i });
    }
  }
  return out;
}
