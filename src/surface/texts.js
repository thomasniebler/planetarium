// Flavour texts with honest-ish physics: temperatures, pressures, boiling points, fall times, terminal velocities.
import { peopleOf } from './peoples.js';

export const C = (k) => Math.round(k - 273.15);
const r1 = (x) => (Math.abs(x) >= 100 ? Math.round(x) : Math.abs(x) >= 10 ? x.toFixed(1) : Math.abs(x) >= 1 ? x.toFixed(2) : x.toPrecision(2));
export const num = r1;

export function fmtP(bar) {
  if (!bar) return 'vacuum';
  if (bar >= 1) return `${r1(bar)} bar`;
  if (bar >= 1e-3) return `${r1(bar * 1000)} mbar`;
  if (bar >= 1e-6) return `${r1(bar * 1e6)} µbar`;
  return `${r1(bar * 1e9)} nbar`;
}

// Boiling point of water from the Clausius-Clapeyron relation (L/R ~ 4890 K), anchored at 373 K / 1.013 bar.
export function boilK(bar) { return 1 / (1 / 373.15 - Math.log(bar / 1.01325) / 4890); }
const TRIPLE = 0.00612;     // bar: below this, liquid water cannot exist at any temperature

export function welcome(spec) {
  const g = spec.g, v = 2.5, h = v * v / (2 * g), hang = 2 * v / g;
  const where = spec.kind === 'gas' ? `the floating platform high in ${spec.name}'s clouds` : spec.name;
  const site = { 'ice cap': ' You stand on the ice cap.', sea: ' You came down over the sea, on a small island.', 'cold sea': ' You came down over an icy sea, on a small windswept island.',
    mountains: ' You are up in the mountains.', snow: ' You stand in deep snow.', place: ` You stand near ${spec.site?.name}: ${spec.place?.place.houses?.length ? 'hills, river, woods and buildings' : 'peaks, glaciers and roads'} are where they really are.` }[spec.site?.what] ?? '';
  return `Welcome to ${where}.${spec.kind === 'gas' ? '' : site} g = ${r1(g)} m/s² (${r1(g / 9.81)}× Earth), ${C(spec.tempK)} °C, ${fmtP(spec.pressureBar)}. ${spec.terra ? `This is year ${spec.terra.year.toLocaleString('en')} of the terraforming, which is invented. ` : ''}`
    + `A jump here: ${r1(h)} m high, ${r1(Math.min(hang, 999))} s of hang time.`;
}

export function jumpText(spec, capped, vEsc) {
  const g = spec.g, v = 2.5;
  if (v >= vEsc) return `That jump beats ${spec.name}'s escape velocity (${r1(vEsc)} m/s)! Your boots' emergency magnets reel you back. Nice try, astronaut.`;
  if (capped) {
    const h = v * v / (2 * g), t = 2 * v / g;
    return `At g = ${r1(g)} m/s² that hop would take you ${r1(h)} m up for ${t > 120 ? r1(t / 60) + ' minutes' : r1(t) + ' s'}. `
      + 'Your suit\'s courtesy thrusters bring you back sooner. You\'re welcome.';
  }
  if (g < 2) return `Wheee! ${r1(v * v / (2 * g))} m up, ${r1(2 * v / g)} s in the air. Same legs as on Earth, ${r1(9.81 / g)}× the hang time.`;
  if (g > 15) return `You jump with all your might: ${Math.round(100 * v * v / (2 * g))} cm. At ${r1(g / 9.81)} g your knees file a complaint.`;
  return null;
}

export function dropText(spec, item, h) {
  const t = Math.sqrt(2 * h / spec.g);
  const what = item === 'crate' ? 'the crate' : item;
  if (spec.kind === 'gas') return `You set down ${what}. It weighs ${r1(spec.g / 9.81)}× what it did on Earth; the deck creaks politely.`;
  if (t > 4) return `You let go of ${what}. At g = ${r1(spec.g)} m/s² it takes ${r1(t)} s to fall ${r1(h)} m. Patience is a colonial virtue.`;
  return `You drop ${what}: ${r1(h)} m in ${r1(t)} s (g = ${r1(spec.g)} m/s²).`;
}

export function deliverText(spec, item) {
  return `Delivered: ${item === 'crate' ? 'one crate of Very Important Cargo' : item} to ${spec.name}. `
    + 'Signature: an illegible squiggle in the dust. The colonial office will be thrilled.';
}

// Terminal velocity of a ~0.2 kg lump (Cd 0.5, 30 cm^2) in an H2/He atmosphere (M ~ 2.3 g/mol) at the 1-bar level.
function terminalV(spec, molar = 0.0023) {
  const rho = (spec.pressureBar || 1) * 1e5 * molar / (8.314 * (spec.tempK || 150));
  return Math.sqrt(2 * 0.2 * spec.g / (rho * 0.5 * 0.003));
}

export function poopText(spec, ctx) {
  const T = spec.tempK, p = spec.pressureBar || 0;
  if (spec.kind === 'gas') {
    const vt = terminalV(spec);
    return `You squat over the floor grate. Your contribution drops into ${spec.name}'s clouds, accelerating at ${r1(spec.g)} m/s² `
      + `until drag caps it at ~${Math.round(vt)} m/s. Thousands of km down, at thousands of kelvin and crushing pressure, it is `
      + 'vaporised into its atoms. You have, technically, enriched a gas giant.';
  }
  if (ctx.swimming) return 'Not in the ocean, please. The fish of this world have suffered enough already.';
  if (spec.kind === 'city') {
    return `${peopleOf(spec).one} next to you smiles, and` + ' hands you a little ticket: "Public facilities, three levels down." '
      + 'You go there instead. Civilisation!';
  }
  if (p < TRIPLE) {
    return `In ${p ? 'this near-' : ''}vacuum (${fmtP(p)}) it boils and freeze-dries at the same time at ${C(T)} °C: a crunchy souvenir. `
      + 'With no wind and no bacteria it will sit here, perfectly preserved, for a billion years. Future archaeologists say thanks.';
  }
  if (T >= boilK(p)) return `At ${C(T)} °C it sizzles, boils dry and is sterilised in seconds. Leave no trace? Physics did it for you.`;
  if (T < 255) return `At ${C(T)} °C it freezes solid in minutes. You bury it in ${spec.name}'s ${spec.kind === 'ice' ? 'ice' : 'dust'} like a responsible explorer.`;
  return 'You dig a little hole and bury it. A good colonist leaves no trace. (A good colonist also doesn\'t zap the locals, but here we are.)';
}

export function drinkText(spec) {
  const T = spec.tempK, p = spec.pressureBar || 0, g = spec.g;
  if (p === 0) {
    return `You pop your visor (don't) and sip. In a vacuum there is no pressure to keep water liquid: it boils instantly, the evaporation steals `
      + 'the heat from the rest, and that freezes. You are now holding a small glittering cloud of ice crystals. Cheers!';
  }
  if (p > 0.004 && p < 0.0075) {
    return `At ${fmtP(p)} you're right at water's triple point (6.1 mbar): your drink can't decide whether to boil or freeze, `
      + `so it does both. A fizzing slush at ${C(T)} °C. Delicious-ish.`;
  }
  if (p < TRIPLE) {
    return `At ${fmtP(p)} water boils at ${C(boilK(p))} °C — and it's ${C(T)} °C here. Your drink boils and freezes at the same time `
      + `into a cloud of ice crystals that sparkles in the sunlight and settles at ${r1(g)} m/s². The most refreshing thing you never drank.`;
  }
  const Tb = boilK(p);
  if (T >= Tb) {
    return `It's ${C(T)} °C; at ${fmtP(p)} water boils at ${C(Tb)} °C. Your drink flashes to steam before it reaches your lips. `
      + 'Very hydrating — for the atmosphere.';
  }
  if (T < 258) return `At ${C(T)} °C your drink turns into a slushie mid-sip and then a popsicle. Brain freeze: achieved.`;
  if (spec.name === 'Earth') return 'Refreshing.';
  if (T > 320) return `At ${C(T)} °C the drink arrives at roughly tea temperature. Refreshing-ish.`;
  return `Refreshing, with a faint aftertaste of ${spec.name}.`;
}

export const SHIP_ZAP = [
  'You scorched your own ride home. Insurance won\'t cover this.', 'The ship\'s computer: "I saw that."',
  'Another scorch mark. It adds character. Apparently.', 'The paint job was "Factory Pristine". It is now "Lived In".',
  'Please stop shooting the only way off this rock.',
];
export const ROCK_ZAP = ['That rock had it coming. Probably.', 'Geology: 0, you: 1.', 'Pulverised. A geologist somewhere weeps.', 'Rock: removed. Gravel: created.'];
export const TREE_ZAP = ['Timber!', 'The tree poofs into a cloud of leaves. Treehuggers of this world unite.', 'Photosynthesis: cancelled.'];
export const TOWER_ZAP = ['folds like a cheap cake.', 'collapses with a polite cartoon "fwump".', 'leans, thinks about it, and crumbles.',
  'sinks into its own foundations. Everyone inside had already left for tea.'];
export const LANDMARK_ZAP = ['The {name} is listed, insured and older than your species. The beam apologises and goes round it.',
  'Nothing. The {name} was built by the lowest bidder’s much more careful sister.', 'The {name} does not even flicker. Somewhere inside, a form is filled in about you.'];
export const LIFT_UP = ['Going up. Floors 2 to 99: philosophy, haberdashery, mild regret.', 'Going up. The music in here has been the same song for 4,000 years. It is still in the intro.',
  'Going up. In case of fire, please use the view.'];
export const LIFT_DOWN = ['Going down. Please take your sense of scale with you.', 'Going down. There is a faster way through the gap in the railing. The Order advises against it, in writing.'];
