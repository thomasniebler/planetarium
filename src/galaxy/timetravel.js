// Light takes time. Two things follow from that, and both live here as plain functions (tested in node):
//  - looking at something far away is looking into its past, and whoever looks back at Earth from there sees ours;
//  - a supernova is seen at each place only when its light gets there.

import { ageGyr, comovingMpc } from './cosmology.js';

const MPC_LY = 3.26156e6;
// What an observer `years` light-years away sees on Earth right now: [from this many years ago, what happens there].
// Each entry holds until the next one begins.
const EPOCHS = [
  [0, 'more or less the present'],
  [10, 'the first smartphones are spreading'],
  [25, 'the internet is new to most people'],
  [38, 'the Cold War; the first home computers'],
  [53, 'people walk on the Moon'],
  [58, 'the first satellites and the first people in space'],
  [70, 'the years after the Second World War'],
  [81, 'the Second World War'],
  [88, 'the years between the World Wars'],
  [108, 'the First World War'],
  [113, 'the first aeroplanes and motor cars'],
  [150, 'the age of steam and railways'],
  [250, 'the industrial revolution is beginning'],
  [330, 'Newton has just explained gravity'],
  [345, 'the first telescopes and microscopes'],
  [410, 'Galileo points a telescope at the sky'],
  [425, 'the Renaissance; Copernicus puts the Sun in the centre'],
  [530, 'Columbus is sailing west'],
  [540, 'the late Middle Ages; the printing press is new'],
  [700, 'the Middle Ages: cathedrals are being built'],
  [950, 'Vikings reach North America'],
  [1100, 'the early Middle Ages'],
  [1550, 'the Roman Empire is falling apart'],
  [1700, 'the Roman Empire'],
  [2050, 'the Roman Republic and the heirs of Alexander the Great'],
  [2350, 'classical Greece'],
  [2550, 'Babylon; the first Greek philosophers'],
  [3200, 'the Bronze Age'],
  [4500, 'the pyramids of Giza are being built'],
  [4700, 'the first cities and the first writing'],
  [5500, 'Stone Age farming villages'],
  [11500, 'the last ice age has just ended; the first farmers'],
  [13000, 'the last ice age; mammoths and hunters'],
  [35000, 'Neanderthals still live in Europe; the oldest cave paintings'],
  [45000, 'Homo sapiens lives in Africa and begins to spread'],
  [300000, 'the first Homo sapiens, in Africa'],
  [350000, 'early humans with fire and stone tools; no Homo sapiens yet'],
  [3e6, 'upright apes in Africa (“Lucy”)'],
  [7e6, 'the last common ancestors of humans and chimpanzees'],
  [1e7, 'the age of mammals; apes spread'],
  [6.5e7, 'an asteroid has just ended the age of the dinosaurs'],
  [6.7e7, 'the age of the dinosaurs'],
  [2.3e8, 'the first dinosaurs'],
  [2.5e8, 'one supercontinent, Pangaea, and the greatest mass extinction'],
  [2.6e8, 'reptiles and giant insects, before the dinosaurs'],
  [3.6e8, 'the first forests; animals leave the water'],
  [4.2e8, 'life is still almost only in the sea'],
  [5.4e8, 'the first complex animals in the sea'],
  [6e8, 'only microbes and simple sea life'],
  [2.4e9, 'oxygen is building up in the air for the first time'],
  [2.5e9, 'only microbes, in a world without oxygen'],
  [4.0e9, 'a young Earth under bombardment'],
  [4.5e9, 'the Earth is forming'],
  [4.6e9, 'there is no Sun and no Earth yet'],
];
// Across the universe the way light has come is shorter than the distance of today, because space has grown meanwhile:
// distance today in light-years → years the light was on its way; Infinity where none has arrived yet.
let far = null;
export function travelYears(distance) {
  if (distance < 1e8) return distance;                                                       // (less than half a percent apart)
  far ??= Array.from({ length: 121 }, (_, k) => { const z = 10 ** (-2.5 + k * 0.055), a = 1 / (1 + z); return [comovingMpc(z) * MPC_LY, (ageGyr(1) - ageGyr(a)) * 1e9]; });
  let k = far.findIndex(([d]) => d >= distance); if (k < 0) return Infinity; k = Math.max(1, k);
  const [a, ta] = far[k - 1], [b, tb] = far[k]; return ta + (tb - ta) * (distance - a) / (b - a);
}
export function lookback(years, nowYear = new Date().getUTCFullYear()) {
  if (years === Infinity) return { when: 'not at all', what: 'no light from there has had the time to get here' };
  let what = EPOCHS[0][1];
  for (const [y, text] of EPOCHS) if (years >= y) what = text;
  const yr = nowYear - years;
  const when = years < 0.5 ? 'today'
    : years < 12000 ? (yr >= 1 ? `the year ${Math.round(yr)}` : `${Math.round(1 - yr).toLocaleString('en')} BC`)
      : years < 1e6 ? `${Math.round(years / 1000).toLocaleString('en')} thousand years ago`
        : years < 1e9 ? `${Number((years / 1e6).toPrecision(3))} million years ago` : `${(years / 1e9).toFixed(2)} billion years ago`;
  return { when, what };
}

// Light curve of a core-collapse supernova of the common "plateau" kind (type II-P), absolute visual magnitude
// against days since the flash is seen. Rounded from observed curves: a rise within days to about −17.5, a plateau
// of 100 days while the shell's hydrogen recombines, a drop, then the slow glow of radioactive cobalt
// (0.0098 magnitudes per day). Returns Infinity before the flash.
export function supernovaMag(days) {
  if (days < 0) return Infinity;
  if (days < 8) return -17.5 + 9 * Math.exp(-days / 1.3);        // shock breakout and rise
  if (days < 100) return -17.5 + 0.9 * (days - 8) / 92;            // plateau, slowly fading
  if (days < 125) return -16.6 + 4.1 * (days - 100) / 25;          // the fall off the plateau
  return -12.5 + 0.0098 * (days - 125);                            // cobalt-56 decay
}
// Apparent brightness in words, for magnitudes brighter than any star.
export function brightnessWords(m) {
  if (m < -26) return 'brighter than the Sun in our sky';
  if (m < -12.7) return `${Math.pow(10, (-12.7 - m) / 2.5).toPrecision(2).replace(/\.0$/, '')} × the full Moon`;
  if (m < -4.6) return `${Math.pow(10, (-4.6 - m) / 2.5).toPrecision(2).replace(/\.0$/, '')} × Venus at its brightest: visible in daylight`;
  if (m < -1.46) return 'brighter than Sirius, the brightest star';
  if (m < 6.5) return 'visible to the naked eye';
  return 'too faint for the naked eye';
}
