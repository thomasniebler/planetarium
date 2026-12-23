// Bodies that are not animals on legs: the peoples of the city worlds (peoples.js says who they are) and the great serpent.
// Every people has a build of its own: clerks on four legs, hunters with spears, walking mushrooms, soft ones on
// eight arms, small ones with large ears. All invented, all from the same bones and muscles as the animals.
import { Rig, KIND, V, clamp, lerp, smooth, mixC, biteWeights, hang, lumps } from './creature-kit.js';

const along = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const ringOf = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n * Math.PI * 2));

// two legs, bent like a heron's or straight; L: height of the hip
function twoLegs(r, pelvis, { L, w, thigh, shin, foot, bent = 0.1, toes = 3 }) {
  for (const s of [1, -1]) {
    const J = [[s * w, L, 0], [s * w * 1.15, L * 0.55, L * (0.05 + bent)], [s * w * 1.1, L * 0.2, -L * bent * 1.3], [s * w * 1.15, 0.028, L * 0.06]];
    const b0 = r.bone('hip', pelvis, ...J[0]), b1 = r.bone('knee', b0, ...J[1]), b2 = r.bone('ankle', b1, ...J[2]), b3 = r.bone('ball', b2, ...J[3]);
    r.add(b0, J[0], J[1], thigh, thigh * 0.62, { k: thigh * 0.7 }); r.add(b1, J[1], J[2], thigh * 0.62, shin, { k: shin * 0.7 }); r.add(b2, J[2], J[3], shin, shin * 0.95, { k: shin * 0.6 });
    for (let t = 0; t < toes; t++) { const a = (t / (toes - 1) - 0.5) * 1.1; r.add(b3, J[3], [J[3][0] + Math.sin(a) * foot, 0.02, J[3][2] + Math.cos(a) * foot], shin * 0.8, shin * 0.5, { k: shin * 0.5, w: [1, 0.8, 1] }); }
    r.legs.push({ hip: b0, knee: b1, ankle: b2, ball: b3, side: s, front: false, order: 0 });
  }
}
// an arm along the points A (shoulder, elbow, wrist, palm) with a few fingers
function arm(r, on, A, ra, { fingers = 3, len = 0.09, side = 1, kind = KIND.skin }) {
  const u = r.bone('arm', on, ...A[0]), f = r.bone('fore', u, ...A[1]), m = r.bone('hand', f, ...A[2]);
  r.add(u, A[0], A[1], ra, ra * 0.72, { k: ra }); r.add(f, A[1], A[2], ra * 0.74, ra * 0.5, { k: ra * 0.4 }); r.add(m, A[2], A[3], ra * 0.5, ra * 0.62, { k: ra * 0.4, w: [0.7, 1, 1.1] });
  const d = V(...A[3]).sub(V(...A[2])).normalize(), o = V(0, 1, 0).cross(d); if (o.length() < 0.2) o.set(1, 0, 0); o.normalize();
  for (let t = 0; t < fingers; t++) {
    const q = (t - (fingers - 1) / 2) * ra * 0.55, p = (l, b) => [A[3][0] + o.x * q * (1 + l * 6) + d.x * l, A[3][1] + o.y * q + d.y * l - b, A[3][2] + o.z * q * (1 + l * 6) + d.z * l];
    r.tube(m, [p(0, 0), p(len * 0.4, 0.004), p(len * 0.75, len * 0.12), p(len, len * 0.3)], [ra * 0.3, ra * 0.27, ra * 0.2, ra * 0.03], kind, { segs: 7 });
  }
  r.arms.push({ upper: u, fore: f, hand: m, side }); return m;
}

// ---- the Murrak: clerks. Four legs, a broad chest where the neck of a horse would be, spectacles ---------------------------
export function murrak(r, g) {
  const h = g.h, top = r.neck.at(-2), [, sy, sz] = r.at(top), c = r.cloth = new Rig(), X = r.X, yb = r.yb, br = g.girth;
  r.late = r.folk = true;
  // shoulders and arms
  r.pair(top, [0.04 * h, sy, sz], [0.24 * h, sy - 0.02 * h, sz], 0.13 * h, 0.105 * h, { k: 0.08 * h });
  let hand; for (const s of [1, -1]) {
    const A = [[s * 0.27 * h, sy - 0.02 * h, sz], [s * 0.36 * h, sy - 0.36 * h, sz + 0.02 * h], [s * 0.2 * h, sy - 0.4 * h, sz + 0.3 * h], [s * 0.15 * h, sy - 0.39 * h, sz + 0.37 * h]];
    const m = arm(r, top, A, 0.088 * h, { fingers: 4, len: 0.13 * h, side: s }); if (s > 0) hand = [m, A[3]];
  }
  // the form (there is always a form) on its board
  const [m, at] = hand, C = [at[0] - 0.1 * h, at[1] + 0.07 * h, at[2] + 0.07 * h], turn = [-0.95, 0, 0];
  r.box(m, C, [0.17 * h, 0.012 * h, 0.22 * h], KIND.horn, { turn, color: [0.16, 0.09, 0.045] }); r.box(m, [C[0], C[1] + 0.012 * h, C[2] - 0.01 * h], [0.145 * h, 0.006 * h, 0.19 * h], KIND.horn, { turn, color: [0.75, 0.72, 0.62] });
  // spectacles
  for (const e of r.eyes) {
    const p = r.at(e.eye), d = e.dir, u = V(0, 1, 0).cross(d).normalize(), w = d.clone().cross(u), R = 0.115 * r.hs;
    r.tube(r.head, ringOf(20, (a) => [0, 1, 2].map((i) => p[i] + d.getComponent(i) * 0.075 * r.hs + (u.getComponent(i) * Math.cos(a) + w.getComponent(i) * Math.sin(a)) * R)), Array(21).fill(0.011 * r.hs), KIND.metal, { segs: 6 });
  }
  // a blanket over the back and a coat over the chest
  c.add(r.spine[1], X(0, yb - 0.02, g.zp + 0.06), X(0, yb, g.zc - 0.1), br * 1.16 * h, br * 1.14 * h, { k: 0.06 * h, w: [0.92 * g.wide, 1.02, 1] });
  c.add(r.spine[1], X(0, yb - 1.42, 0), X(0, yb - 1.4, 0), 1.18 * h, 1.18 * h, { carve: true, k: 0.01 * h, w: [2, 1, 2] });
  c.add(r.spine[0], X(0, yb, g.zp - 0.36), X(0, yb + 0.01, g.zp - 0.36), 0.4 * h, 0.4 * h, { carve: true, k: 0.01 * h, w: [3, 3, 1] });
  const N = r.neck.map((b) => r.at(b)), end = r.at(r.head);
  for (let i = 1; i < N.length; i++) c.add(r.neck[i], N[i], i + 1 < N.length ? N[i + 1] : along(N[i], end, 0.25), [0.25, 0.245, 0.2, 0.13][i] * h, [0.245, 0.225, 0.14, 0.12][i] * h, { k: 0.05 * h, w: [1.12, 1, 0.98] });
  for (const a of r.arms) { c.add(a.upper, r.at(a.upper), r.at(a.fore), 0.125 * h, 0.115 * h, { k: 0.11 * h }); }
  c.shape = (x, y, z) => 0.008 * h * Math.sin(z * 26 / h + x * 5) * smooth(0.2, 0.6, Math.abs(x) / h);
  c.drape = (x, y, z) => { const back = z < g.zc - 0.05 * h && y < yb * h * 1.35, elbow = Math.abs(x) > 0.24 * h && y > yb * h; return (back ? -0.03 : -0.014) * h + (back ? hang(x, y * 1.4, z, 0.16 * h, 0.022 * h * (0.3 + 0.7 * smooth(yb + 0.3, yb - 0.15, y / h))) : elbow ? hang(y, x * 0.6, z, 0.085 * h, 0.013 * h) : hang(x, y, z, 0.11 * h, 0.012 * h)); };
  r.height = Math.max(r.height, sy + 0.5 * h);
  return r;
}

// ---- the Ikkar: hunters on two long legs, a crest that rises, a spear ------------------------------------------------------
export function ikkar(r, g) {
  const h = g.h, X = r.X, yb = r.yb, br = g.girth, c = r.cloth = new Rig(); r.folk = true; r.armed = true;
  const a = r.arms.find((q) => q.side > 0), p = r.at(a.hand), grip = [p[0], p[1] - 0.06 * h, p[2] + 0.05 * h], d = V(0.02, 0.5, 1).normalize();
  const on = (t) => [grip[0] + d.x * t, grip[1] + d.y * t, grip[2] + d.z * t];
  r.tube(a.hand, [on(-0.95), on(-0.3), on(0.4), on(1.05)], [0.012, 0.016, 0.016, 0.013], KIND.horn, { segs: 8, color: [0.13, 0.075, 0.04] });
  r.tube(a.hand, [on(1.0), on(1.06), on(1.16), on(1.3), on(1.42)], [0.014, 0.02, 0.034, 0.02, 0.001], KIND.metal, { segs: 4, color: [0.5, 0.52, 0.55] });
  for (const t of [0.93, 0.96, 0.99]) r.tube(a.hand, [on(t), on(t + 0.012)], [0.021, 0.021], KIND.fin, { segs: 8, color: g.colours.show });
  // a harness round the breast
  c.add(r.spine[2], X(0, yb - 0.05, g.zc - 0.2), X(0, yb - 0.01, g.zc + 0.06), br * 1.34 * h, br * 1.3 * h, { k: 0.05 * h, w: [0.92, 1.06, 1] });
  for (const [z, w] of [[g.zc - 0.52, 0.36], [g.zc + 0.42, 0.36]]) c.add(r.spine[2], X(0, yb, z), X(0, yb + 0.01, z), w * h, w * h, { carve: true, k: 0.01 * h, w: [3, 3, 1] });
  c.drape = (x, y, z) => -0.02 * h + hang(x + z * 0.5, y * 1.5, z, 0.09 * h, 0.014 * h) + 0.004 * h * smooth(0.012, 0.004, Math.abs(((z / h) % 0.13 + 0.13) % 0.13 - 0.065));      // creased leather, sewn from strips
  return r;
}

// ---- the Myco: walking mushrooms, many of whom are one -------------------------------------------------------------------
export function myco(g) {
  const r = new Rig(), c = g.colours; r.folk = true;
  const pelvis = r.bone('pelvis', -1, 0, 0.42, 0), mid = r.bone('mid', pelvis, 0, 0.58, 0), chest = r.bone('chest', mid, 0, 0.76, 0), neck = r.bone('neck0', chest, 0, 0.92, 0), head = r.bone('head', neck, 0, 1.02, 0);
  r.spine.push(pelvis, mid, chest); r.neck.push(neck); r.head = head;
  r.add(pelvis, [0, 0.4, 0], [0, 0.56, 0], 0.2, 0.21, { k: 0.08 }); r.add(mid, [0, 0.56, 0], [0, 0.74, 0], 0.205, 0.17, { k: 0.08 }); r.add(chest, [0, 0.74, 0], [0, 0.92, 0], 0.165, 0.135, { k: 0.06 });
  r.add(neck, [0, 0.9, 0], [0, 1.02, 0], 0.135, 0.135, { k: 0.05 }); r.add(head, [0, 1.02, 0], [0, 1.26, 0], 0.137, 0.12, { k: 0.05 });
  // the cap, hollow below
  r.add(head, [0, 1.3, -0.02], [0, 1.33, -0.02], 0.47, 0.45, { k: 0.05, w: [1, 0.52, 1] });
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, b = a + Math.PI / 6; r.add(head, [Math.sin(a) * 0.29, 1.12, Math.cos(a) * 0.29 - 0.02], [Math.sin(b) * 0.29, 1.12, Math.cos(b) * 0.29 - 0.02], 0.125, 0.125, { carve: true, k: 0.03, w: [1, 1.1, 1] }); }
  r.add(head, [0, 1.02, 0], [0, 1.3, 0], 0.132, 0.12, { k: 0.05 });
  r.pair(head, [0.055, 1.135, 0.105], [0.03, 1.13, 0.12], 0.02, 0.016, { k: 0.03 }); r.add(head, [0, 1.07, 0.12], [0, 1.05, 0.13], 0.018, 0.02, { k: 0.03 });      // brow, a button of a nose
  const jaw = r.jaw = r.bone('jaw', head, 0, 1.0, 0.03); r.add(jaw, [0, 0.965, 0.09], [0, 0.965, 0.1], 0.05, 0.045, { k: 0.02, w: [1.2, 0.6, 1] });
  r.add(head, [-0.045, 1.0, 0.14], [0.045, 1.0, 0.14], 0.02, 0.02, { carve: true, k: 0.006, w: [1, 0.3, 1.4] });
  for (const s of [1, -1]) r.eye(head, [s * 0.045, 1.09, 0], [s * 0.3, 0, 1], 0.034, { k: 0.4, sink: 0.75 });
  twoLegs(r, pelvis, { L: 0.36, w: 0.11, thigh: 0.085, shin: 0.055, foot: 0.075, bent: 0.03 });
  for (const s of [1, -1]) arm(r, chest, [[s * 0.15, 0.84, 0], [s * 0.27, 0.66, 0.0], [s * 0.25, 0.5, 0.1], [s * 0.245, 0.45, 0.13]], 0.042, { len: 0.07, side: s });
  // smaller ones that have not moved out yet
  for (const [x, y, z, q] of [[-0.17, 0.72, -0.08, 0.075], [-0.12, 0.82, -0.12, 0.05], [0.19, 0.56, -0.1, 0.06]]) { const o = V(x, 0.05, z).normalize(); r.add(mid, [x, y - 0.02, z], [x + o.x * q, y + q * 0.8, z + o.z * q], q * 0.3, q * 0.26, { k: 0.015 }); r.add(mid, [x + o.x * q, y + q * 0.9, z + o.z * q], [x + o.x * q, y + q, z + o.z * q], q, q * 0.9, { k: 0.008, w: [1, 0.5, 1] }); }
  // the ring that every decent mushroom wears, and a satchel
  const rows = [], bs = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, L = 1 + 0.1 * Math.sin(a * 7); rows.push([0, 0.35, 0.7, 1].map((q) => [Math.sin(a) * (0.125 + 0.115 * q), 0.93 - 0.13 * q * q * L, Math.cos(a) * (0.125 + 0.115 * q)])); bs.push(chest); }
  r.web(rows, bs, c.belly);
  r.tube(chest, ringOf(24, (a) => [Math.sin(a) * 0.2 * (1 + 0.12 * Math.cos(a)), 0.66 + 0.15 * Math.sin(a + 0.4), Math.cos(a) * 0.205]), Array(25).fill(0.009), KIND.horn, { segs: 6, color: [0.12, 0.07, 0.04] }); r.box(mid, [-0.23, 0.5, 0.05], [0.035, 0.07, 0.09], KIND.horn, { color: [0.17, 0.1, 0.055] });
  r.hipH = 0.36; r.cell = 0.0165; r.fineCell = 0.0085; r.width = 0.24; r.height = 1.56; r.length = 0.9; r.headLen = 0.42; r.mouth = [0, 1.0, 0.15]; r.headBox = { lo: [-0.17, 0.92, -0.02], hi: [0.17, 1.2, 0.2] };
  r.shape = (x, y, z) => { const q = Math.hypot(x, z); return y > 1.05 && y < 1.32 && q > 0.17 && q < 0.42 ? 0.006 * Math.cos(Math.atan2(x, z) * 30) * smooth(0.17, 0.24, q) * (1 - smooth(0.36, 0.42, q)) : 0; };
  r.life = (x, y, z) => { const q = Math.hypot(x, z); return y > 1.12 && q > 0.16 ? -0.006 * lumps(x * 14, y * 14, z * 14) : -0.007 * lumps(x * 26, y * 5, z * 26) + 0.0035 * Math.cos(Math.atan2(x, z) * 16 + 2 * lumps(x * 6, y * 6, z * 6)); };      // stringy stalk
  r.paint = (x, y, z, nx, ny) => {
    const q = Math.hypot(x, z), cap = y > 1.12 && (q > 0.16 || y > 1.3), above = cap ? smooth(-0.15, 0.25, ny) : 0;
    if (cap) return { col: mixC(c.belly.map((v) => v * 0.7), mixC(c.back, c.side, smooth(0.3, 0.46, q)), above), mask: above, scale: 0.6 };
    return { col: mixC(c.belly, c.side, 0.35 * smooth(0.45, 0.1, y)), mask: 0.12, scale: 0.35 };
  };
  return r;
}

// ---- the Ool: soft, on eight arms, with a mantle that hangs behind and lights up when they think -----------------------------
export function ool(g) {
  const r = new Rig(), c = g.colours; r.folk = true;
  const pelvis = r.bone('pelvis', -1, 0, 0.86, -0.06), mid = r.bone('mid', pelvis, 0, 0.92, 0), chest = r.bone('chest', mid, 0, 1.0, 0.06), neck = r.bone('neck0', chest, 0, 1.12, 0.06), head = r.bone('head', neck, 0, 1.26, 0.06);
  r.spine.push(pelvis, mid, chest); r.neck.push(neck); r.head = head;
  r.add(pelvis, [0, 0.86, -0.06], [0, 0.9, 0.04], 0.19, 0.19, { k: 0.1, w: [1.1, 0.8, 1] }); r.add(chest, [0, 0.94, 0.02], [0, 1.1, 0.06], 0.18, 0.17, { k: 0.1 });
  r.add(neck, [0, 1.08, 0.06], [0, 1.24, 0.06], 0.165, 0.175, { k: 0.08 }); r.add(head, [0, 1.26, 0.04], [0, 1.34, 0.03], 0.19, 0.2, { k: 0.08, w: [1.08, 1, 1] });
  r.pair(head, [0.13, 1.3, 0.1], [0.15, 1.32, 0.08], 0.085, 0.08, { k: 0.06 });
  let p = [0, 1.42, -0.02], on = head; const rad = [0.2, 0.25, 0.27, 0.24, 0.17, 0.05], step = [[0.13, -0.12], [0.08, -0.17], [0.0, -0.19], [-0.08, -0.18], [-0.13, -0.15]];
  step.forEach(([y, z], i) => { const b = r.bone('tail' + i, on, ...p), q = [0, p[1] + y, p[2] + z]; r.tail.push(b); r.add(b, p, q, rad[i], rad[i + 1], { k: 0.1, w: [0.92, 0.9, 1] }); p = q; on = b; });
  for (const s of [1, -1]) { r.eye(head, [s * 0.1, 1.31, 0.08], [s, 0.12, 0.55], 0.062, { k: 0.4, sink: 0.35 });
    const rows = [], bs = []; for (let i = 0; i <= 12; i++) { const q = 1 + i / 12 * 2.6, k = Math.floor(q), b = r.at(r.tail[k]), n = r.at(r.tail[Math.min(4, k + 1)]), m = along(b, n, q - k), w = lerp(rad[k], rad[k + 1], q - k) * 0.88, L = 0.17 * Math.sin(Math.PI * (i + 0.6) / 13) * (1 + 0.12 * Math.sin(i * 2.1)); bs.push(r.tail[k]); rows.push([0, 0.35, 0.7, 1].map((u) => [s * (w + L * u), m[1] + 0.05 * Math.sin(i * 1.3) * u, m[2] - 0.05 * u])); } r.web(rows, bs, c.show); }
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) {
    const a = lerp(2.65, 0.42, i / 3), o = (d, y) => [s * d * Math.sin(a), y, d * Math.cos(a)], J = [o(0.1, 0.86), o(0.42, 0.98), o(0.74, 0.32), o(0.98, 0.04)];
    const b0 = r.bone('hip', i < 2 ? pelvis : chest, ...J[0]), b1 = r.bone('knee', b0, ...J[1]), b2 = r.bone('ankle', b1, ...J[2]), b3 = r.bone('ball', b2, ...J[3]), up = along(J[0], J[1], 0.55); up[1] += 0.05;
    r.add(b0, J[0], up, 0.115, 0.095, { k: 0.08 }); r.add(b0, up, J[1], 0.095, 0.082, { k: 0.06 }); r.add(b1, J[1], along(J[1], J[2], 0.5), 0.082, 0.066, { k: 0.05 }); r.add(b1, along(J[1], J[2], 0.5), J[2], 0.066, 0.05, { k: 0.04 }); r.add(b2, J[2], J[3], 0.05, 0.032, { k: 0.035 });
    const tip = [0, 1, 2, 3, 4, 5].map((q) => { const e = q * 0.62, R = 0.09 * (1 - q * 0.1), d = 0.98 + R * Math.sin(e); return [s * d * Math.sin(a), 0.035 + R * (1 - Math.cos(e)), d * Math.cos(a)]; }); r.tube(b3, tip, [0.032, 0.028, 0.023, 0.018, 0.012, 0.002], KIND.skin, { segs: 8 });
    if ((i + (s > 0 ? 1 : 0)) % 2) for (const q of [0.35, 0.43]) { const m = along(J[1], J[2], q), d = V(...J[2]).sub(V(...J[1])).normalize(), u = V(0, 0, 1).cross(d).normalize(), w = d.clone().cross(u); r.tube(b1, ringOf(16, (t) => [0, 1, 2].map((k) => m[k] + (u.getComponent(k) * Math.cos(t) + w.getComponent(k) * Math.sin(t)) * 0.079)), Array(17).fill(0.009), KIND.metal, { segs: 6 }); }
    r.legs.push({ hip: b0, knee: b1, ankle: b2, ball: b3, side: s, front: i > 1, order: i, sprawl: true });
  }
  r.hipH = 0.86; r.cell = 0.0225; r.fineCell = 0.013; r.width = 0.3; r.height = 1.75; r.length = 1.7; r.headLen = 0.42; r.mouth = [0, 1.15, 0.22]; r.headBox = { lo: [-0.27, 1.14, -0.05], hi: [0.27, 1.5, 0.27] };
  r.life = (x, y, z) => -0.009 * lumps(x * 9, y * 9, z * 9) + 0.006 * Math.pow(1 - Math.abs(2 * lumps(x * 3.5 + 4, y * 11, z * 3.5) * 0.5), 6) * smooth(1.25, 0.9, y);
  r.paint = (x, y, z, nx, ny) => { const under = smooth(0.1, -0.7, ny), leg = smooth(0.75, 0.2, y); return { col: mixC(mixC(c.side, c.back, smooth(1.2, 1.6, y)), c.belly, 0.8 * under), mask: (1 - 0.7 * leg) * (1 - under), scale: 0.3 }; };
  return r;
}

// ---- the Pip: knee-high, all ears, with more luggage than person ----------------------------------------------------------------
export function pip(g) {
  const r = new Rig(), c = g.colours, k = r.cloth = new Rig(); r.folk = true;
  const pelvis = r.bone('pelvis', -1, 0, 0.35, -0.01), mid = r.bone('mid', pelvis, 0, 0.42, 0), chest = r.bone('chest', mid, 0, 0.5, 0.01), neck = r.bone('neck0', chest, 0, 0.585, 0.02), head = r.bone('head', neck, 0, 0.66, 0.03);
  r.spine.push(pelvis, mid, chest); r.neck.push(neck); r.head = head;
  r.add(pelvis, [0, 0.33, -0.01], [0, 0.42, 0], 0.095, 0.092, { k: 0.04 }); r.add(chest, [0, 0.42, 0], [0, 0.54, 0.01], 0.092, 0.07, { k: 0.04 }); r.add(neck, [0, 0.56, 0.015], [0, 0.66, 0.03], 0.042, 0.045, { k: 0.03 });
  r.add(head, [0, 0.71, 0.01], [0, 0.7, 0.07], 0.105, 0.092, { k: 0.03, w: [1.12, 0.95, 1] }); r.add(head, [0, 0.675, 0.1], [0, 0.668, 0.165], 0.052, 0.026, { k: 0.05, w: [1.05, 0.85, 1] }); r.add(head, [0, 0.682, 0.186], [0, 0.683, 0.19], 0.013, 0.013, { k: 0.006, w: [1.3, 1, 1] });
  r.pair(head, [0.05, 0.655, 0.07], [0.04, 0.65, 0.1], 0.042, 0.032, { k: 0.03 });
  const jaw = r.jaw = r.bone('jaw', head, 0, 0.65, 0.05); r.add(jaw, [0, 0.638, 0.08], [0, 0.643, 0.145], 0.03, 0.017, { k: 0.01, w: [1.2, 0.7, 1] }); r.add(head, [0, 0.655, 0.12], [0, 0.655, 0.18], 0.032, 0.026, { carve: true, k: 0.005, w: [1.3, 0.12, 1] });
  for (const s of [1, -1]) {
    r.eye(head, [s * 0.045, 0.72, 0.05], [s * 0.62, 0.1, 1], 0.037, { k: 0.35, sink: 0.3 });
    const rows = [], bs = []; for (let i = 0; i <= 12; i++) { const a = -0.62 + i / 12 * 1.5, L = 0.3 * Math.pow(Math.sin(Math.PI * (i + 0.7) / 13.4), 0.75); bs.push(head); rows.push([0, 0.3, 0.65, 1].map((q) => [s * (0.085 + L * q * Math.cos(a)), 0.745 + 0.05 * (i / 12 - 0.5) + L * q * Math.sin(a) + 0.05 * q * q, -0.005 - 0.09 * q + 0.05 * Math.sin(Math.PI * i / 12) * (q - 1)])); }
    r.web(rows, bs, mixC(c.side, c.show, 0.5));
    r.tube(head, [0, 0.3, 0.65, 1].map((q) => [s * (0.08 + 0.27 * q), 0.735 + 0.12 * q + 0.05 * q * q, -0.01 - 0.09 * q]), [0.024, 0.015, 0.009, 0.002], KIND.skin, { segs: 8 });
    for (let w = 0; w < 3; w++) r.tube(head, [0, 0.5, 1].map((q) => [s * (0.03 + 0.1 * q), 0.668 + (w - 1) * 0.022 * q - 0.012 * q * q, 0.16 - 0.03 * q]), [0.0014, 0.001, 0.0003], KIND.horn, { segs: 4, color: [0.5, 0.48, 0.44] });
    const m = arm(r, chest, [[s * 0.075, 0.53, 0.01], [s * 0.125, 0.43, -0.005], [s * 0.1, 0.4, 0.09], [s * 0.09, 0.4, 0.115]], 0.025, { len: 0.045, side: s });
    if (s > 0) { r.tube(m, [[0.09, 0.02, 0.13], [0.09, 0.4, 0.125], [0.09, 0.98, 0.115], [0.09, 1.02, 0.08]], [0.007, 0.008, 0.007, 0.006], KIND.horn, { segs: 7, color: [0.2, 0.12, 0.06] }); }
  }
  let p = [0, 0.33, -0.09], on = pelvis; for (let i = 0; i < 6; i++) { const b = r.bone('tail' + i, on, ...p), q = [0, p[1] + [-0.03, -0.01, 0.02, 0.05, 0.07, 0.07][i], p[2] - [0.07, 0.08, 0.08, 0.06, 0.04, 0.02][i]]; r.tail.push(b); r.add(b, p, q, i > 3 ? 0.03 : 0.016, i > 2 && i < 5 ? 0.034 : i === 5 ? 0.006 : 0.015, { k: 0.02 }); p = q; on = b; }
  twoLegs(r, pelvis, { L: 0.32, w: 0.06, thigh: 0.052, shin: 0.021, foot: 0.085, bent: 0.16 });
  // everything they own, and some things that others owned
  const brown = [0.2, 0.115, 0.055], roll = [0.33, 0.13, 0.07];
  r.box(chest, [0, 0.55, -0.17], [0.13, 0.17, 0.075], KIND.horn, { color: brown }); r.box(chest, [0, 0.72, -0.17], [0.137, 0.018, 0.083], KIND.horn, { color: [0.13, 0.075, 0.04] }); r.box(chest, [0.155, 0.5, -0.16], [0.028, 0.07, 0.05], KIND.horn, { color: brown });
  r.tube(chest, [[-0.17, 0.79, -0.17], [-0.165, 0.79, -0.17], [0.165, 0.79, -0.17], [0.17, 0.79, -0.17]], [0.001, 0.052, 0.052, 0.001], KIND.horn, { segs: 14, color: roll }); for (const x of [-0.09, 0.09]) r.tube(chest, ringOf(14, (a) => [x, 0.79 + 0.055 * Math.sin(a), -0.17 + 0.055 * Math.cos(a)]), Array(15).fill(0.006), KIND.horn, { segs: 5, color: [0.08, 0.05, 0.03] });
  r.tube(chest, [[-0.17, 0.5, -0.17], [-0.19, 0.47, -0.17], [-0.19, 0.42, -0.17], [-0.17, 0.4, -0.17]], [0.012, 0.045, 0.05, 0.03], KIND.metal, { segs: 12, color: [0.4, 0.4, 0.42] });       // a kettle. It is not theirs
  k.add(chest, [0, 0.4, 0], [0, 0.545, 0.01], 0.112, 0.084, { k: 0.03 }); k.add(chest, [0, 0.25, 0], [0, 0.26, 0], 0.13, 0.13, { carve: true, k: 0.006, w: [2, 1, 2] }); k.add(chest, [0, 0.66, 0.03], [0, 0.665, 0.03], 0.075, 0.075, { carve: true, k: 0.006, w: [1.5, 1, 1.5] });
  k.add(chest, [0, 0.35, 0.16], [0, 0.6, 0.12], 0.05, 0.065, { carve: true, k: 0.008, w: [0.55, 1, 1.4] });
  k.drape = (x, y, z) => hang(x, y, z, 0.05, 0.007);
  r.hipH = 0.32; r.cell = 0.0098; r.fineCell = 0.0052; r.width = 0.13; r.height = 0.93; r.length = 0.6; r.headLen = 0.24; r.mouth = [0, 0.655, 0.18]; r.headBox = { lo: [-0.15, 0.59, -0.07], hi: [0.15, 0.83, 0.22] };
  r.paint = (x, y, z, nx, ny, nz) => { const front = smooth(0.0, 0.7, nz) * smooth(0.3, 0.45, y); let col = mixC(mixC(c.side, c.back, smooth(-0.2, 0.6, ny)), c.belly, 0.75 * front); if (y > 0.67 && z > 0.17) col = [0.05, 0.03, 0.03]; if (y < 0.12) col = mixC(col, c.back, 0.7); return { col, mask: 0.8 * (1 - front), scale: 0.25 }; };
  return r;
}

// ---- the great serpent: no legs, all of it follows where the head has been (creature-motion.js) -------------------------------
export function serpent(g) {
  const r = new Rig(), h = g.h, n = 18, seg = 0.42 * h, c = g.colours, R = 0.235 * h * g.girth, rad = (t) => R * (t < 0.12 ? lerp(0.62, 0.7, t / 0.12) : t < 0.45 ? lerp(0.7, 1, smooth(0.12, 0.45, t)) : lerp(1, 0.07, Math.pow((t - 0.45) / 0.55, 1.5)));
  let on = -1; const B = [];
  for (let i = 0; i < n; i++) { const b = r.bone('seg' + i, on, 0, 0, -i * seg); B.push(b); on = b; }
  for (let i = 0; i < n; i++) r.add(B[i], [0, 0, -i * seg], [0, 0, -(i + 1) * seg], rad(i / n), rad((i + 1) / n), { k: 0.12 * h, w: [1.08, 0.94, 1] });
  const hs = 0.62 * h, H = (x, y, z) => [x * hs, y * hs, z * hs], head = r.bone('head', B[0], 0, 0, 0.02 * h); r.head = head; r.hs = hs;
  r.add(head, H(0, 0.02, 0.0), H(0, 0.03, 0.42), 0.25 * hs, 0.24 * hs, { k: 0.1 * hs, w: [1.15, 0.72, 1] }); r.add(head, H(0, 0.02, 0.4), H(0, -0.01, 0.88), 0.21 * hs, 0.12 * hs, { k: 0.1 * hs, w: [1.1, 0.7, 1] });
  r.pair(head, H(0.17, -0.02, 0.16), H(0.15, -0.03, 0.42), 0.13 * hs, 0.1 * hs, { k: 0.08 * hs }); r.pair(head, H(0.13, 0.14, 0.3), H(0.11, 0.1, 0.62), 0.05 * hs, 0.03 * hs, { k: 0.05 * hs });
  const jaw = r.jaw = r.bone('jaw', head, ...H(0, -0.08, 0.08)); r.add(jaw, H(0, -0.14, 0.14), H(0, -0.135, 0.82), 0.16 * hs, 0.085 * hs, { k: 0.02 * hs, w: [1.25, 0.5, 1] }); r.add(head, H(0, -0.09, 0.3), H(0, -0.09, 1.02), 0.2 * hs, 0.15 * hs, { carve: true, k: 0.012 * hs, w: [1.4, 0.1, 1] });
  r.weigh = biteWeights(head, jaw, [0, 0, 0], hs, -0.09, 0.26); r.maw = { at: [0, 0, 0], hs, y0: -0.09, z0: 0.26 };
  for (const s of [1, -1]) r.eye(head, H(0, 0.09, 0.5), [s, 0.28, 0.4], 0.052 * hs, { k: 0.5 });
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const L = i === 5 ? 0.17 : 0.07; for (const [b, y, d, o] of [[head, -0.07, -1, 0], [jaw, -0.115, 0.75, 0.5]]) { const z = 0.4 + 0.08 * (i + o), x = s * (0.2 - 0.02 * (i + o)); r.tube(b, [0, 0.3, 0.6, 0.85, 1].map((q) => H(x * (1 - 0.1 * q), y + d * L * q, z - 0.05 * q * q)), [0.0145, 0.013, 0.009, 0.0045, 0.0005].map((v) => v * hs), KIND.horn, { segs: 7, color: [0.5, 0.42, 0.27] }); } }
  for (let i = 0; i < 26; i++) { const t = i / 26 * 0.8, k = Math.min(n - 1, Math.floor(t * n)), z = -t * n * seg, y = rad(t) * 0.86, L = h * 0.17 * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 2.2 + 0.15))); r.tube(B[k], [0, 0.4, 0.75, 1].map((q) => [0, y + L * q, z - L * 0.9 * q * q]), [0.03, 0.022, 0.012, 0.001].map((v) => v * h), KIND.horn, { segs: 6 }); }
  if (g.frill) for (const s of [1, -1]) { const rows = [], bs = []; for (let i = 0; i <= 12; i++) { const a = -0.9 + i / 12 * 2.1, L = g.frill * (0.75 + 0.25 * Math.sin(Math.PI * i / 12)) * (i % 2 ? 0.9 : 1); bs.push(head); rows.push([0, 0.33, 0.66, 1].map((q) => H(s * (0.2 + L * q * Math.cos(a)), 0.02 + (0.12 + L * q) * Math.sin(a), 0.02 - 0.45 * q * L))); } r.web(rows, bs); }
  r.snake = { bones: B, seg, rad: B.map((_, i) => rad((i + 0.5) / n)) }; r.spine.push(B[2], B[5], B[8]);
  r.hipH = 0.75 * h; r.cell = 0.034 * h; r.width = R; r.length = n * seg; r.height = 0.9 * h; r.headLen = 0.9 * hs; r.mouth = H(0, -0.1, 0.9); r.headBox = { lo: H(-0.42, -0.3, -0.05), hi: H(0.42, 0.36, 1.05) };
  r.life = (x, y, z) => -0.007 * h * lumps(x * 6 / h, y * 6 / h, z * 6 / h) + (z > 0 ? -0.004 * hs * lumps(x * 16 / hs, y * 16 / hs, z * 16 / hs) : 0);
  r.shape = (x, y, z) => (z < -0.1 * h && y < -0.4 * R ? 0.012 * h * ((z / (0.075 * h)) % 1 + 1) * smooth(-0.4, -0.75, y / R) : 0);
  r.paint = (x, y, z, nx, ny) => ({ col: ny > -0.15 ? mixC(c.side, c.back, smooth(0, 0.75, ny)) : mixC(c.side, c.belly, smooth(-0.15, -0.6, ny)), mask: smooth(-0.5, 0.1, ny), scale: 0.8 });
  return r;
}
