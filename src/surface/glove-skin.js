// The visitor's own right hand round the grip of the cutting laser, in the glove and sleeve of the suit: one modelled skin
// (creature-mesh.js), so that fingers, palm and wrist flow into one another. In the pistol's space: metres, -z ahead, y up.
// No three.js in here: it is worked out in a worker (glove-worker.js).
import { buildSkin, muscle } from './creature-mesh.js';

export const HAND = 0, TIP = 1;      // cloth, and what is coated with rubber
// The fingers from the knuckle to the tip: index on the trigger, the others round the grip
const FINGERS = [
  [[0.036, -0.05, 0.076], [0.036, -0.047, 0.034], [0.018, -0.05, 0.004], [-0.004, -0.052, 0.004]],
  ...[0, 1, 2].map((i) => { const y = -0.071 - 0.0225 * i, z = 0.005 * (i + 1), s = i === 2 ? 0.004 : 0; return [[0.039, y, 0.082 + z], [0.035, y - 0.002, 0.034 + z + s], [-0.004, y - 0.004, 0.021 + z + s], [-0.0285, y - 0.002, 0.044 + z]]; }),
];
const THUMB = [[0.012, -0.066, 0.118], [-0.02, -0.046, 0.098], [-0.0315, -0.033, 0.064], [-0.0315, -0.029, 0.031]];

export function gloveMuscles() {
  const m = []; const chain = (p, r, k) => { for (let i = 0; i < p.length - 1; i++) m.push(muscle(i === p.length - 2 ? TIP : HAND, p[i], p[i + 1], r[i], r[i + 1], { k })); };
  FINGERS.forEach((p, i) => chain(p, i === 3 ? [0.0118, 0.0106, 0.01, 0.0092] : [0.0132, 0.0118, 0.0112, 0.0102], 0.004));
  FINGERS.forEach((p, i) => m.push(muscle(TIP, [p[0][0] + 0.0055, p[0][1], p[0][2] + 0.004], [p[0][0] + 0.0055, p[0][1], p[0][2] - 0.007], 0.0098, 0.009, { k: 0.002 })));      // a cap on each knuckle
  chain(THUMB, [0.0185, 0.0152, 0.0132, 0.0112], 0.006);
  m.push(muscle(HAND, [0.034, -0.054, 0.092], [0.031, -0.114, 0.106], 0.0195, 0.0185, { k: 0.012 }), muscle(HAND, [0.014, -0.058, 0.112], [0.014, -0.116, 0.126], 0.0185, 0.0205, { k: 0.014 }),      // the palm and its heel
    muscle(HAND, [0.018, -0.045, 0.103], [0.03, -0.05, 0.088], 0.013, 0.014, { k: 0.01 }),
    muscle(HAND, [0.022, -0.094, 0.122], [0.036, -0.128, 0.172], 0.027, 0.0285, { k: 0.018 }));
  return m;
}
// creases across the joints, a pad on each knuckle
const JOINTS = [...FINGERS.flatMap((p) => [p[1], p[2]]), THUMB[1], THUMB[2]];
const gloveShape = (x, y, z) => { let d = 0; for (const j of JOINTS) { const r = Math.hypot(x - j[0], y - j[1], z - j[2]); if (r < 0.019) d += 0.00045 * Math.sin(r * 2100) * (1 - r / 0.019); } return d; };

// The sleeve: a cuff over the glove, a ring that locks the two, cloth in folds that bunch up behind it
const WRIST = [0.0335, -0.122, 0.163], ELBOW = [0.128, -0.33, 0.62], AXIS = ELBOW.map((v, c) => v - WRIST[c]), LONG = Math.hypot(...AXIS);
export const DIR = AXIS.map((v) => v / LONG), along = (x, y, z) => (x - WRIST[0]) * DIR[0] + (y - WRIST[1]) * DIR[1] + (z - WRIST[2]) * DIR[2];
export const place = (t) => WRIST.map((v, c) => v + DIR[c] * t);
const sleeveShape = (x, y, z) => {
  const t = along(x, y, z), p = place(t), a = Math.atan2(y - p[1], x - p[0]), k = Math.min(1, Math.max(0, (t - 0.03) / 0.03));
  const wave = Math.sin(t * 88 + 1.9 * Math.sin(a + 0.6) + 1.1 * Math.sin(2 * a - t * 17)), cross = Math.sin(t * 61 - 2.4 * Math.sin(a - 1.1) + 2), fine = Math.sin(t * 210 + 2.3 * Math.sin(a * 2 + 1) + 3 * a);
  const bunch = 1 - 0.55 * Math.min(1, t / 0.35);
  return k * bunch * (0.0075 * (1 - Math.sqrt(Math.abs(wave))) * (0.6 + 0.4 * Math.sin(a + t * 34)) + 0.004 * (1 - Math.sqrt(Math.abs(cross))) + 0.0007 * fine) - k * 0.003;
};

// { hand, sleeve }: skins with info: shade in the folds, share of rubber. low: coarser
export function gloveSkins(low) {
  const cell = low ? 0.0045 : 0.0025, arm = [muscle(0, place(0.012), place(0.09), 0.036, 0.043, { k: 0.02 }), muscle(0, place(0.09), place(0.5), 0.045, 0.062, { k: 0.02 })];
  const pack = ({ position, normal, index, ao, skinIndex, skinWeight }) => {
    const n = ao.length, info = new Float32Array(n * 2);
    for (let v = 0; v < n; v++) { info[2 * v] = ao[v]; for (let b = 0; b < 4; b++) if (skinIndex[v * 4 + b] === TIP) info[2 * v + 1] += skinWeight[v * 4 + b]; }
    return { position, normal, info, index: Uint32Array.from(index) };
  };
  return { hand: pack(buildSkin({ muscles: gloveMuscles(), nBones: 2, cell, shape: low ? null : gloveShape, soft: 0.2 })), sleeve: pack(buildSkin({ muscles: arm, nBones: 2, cell: cell * 1.7, shape: sleeveShape, soft: 0.1 })) };
}
