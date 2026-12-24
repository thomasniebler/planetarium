// What is said about landings by hand. The numbers are measured, the insurance is not.
export const NO_ROOM = ['That is no place to land. The ship pushes itself off again.', 'Boing. The blue ring, please.', 'Something is standing there, or nothing is. The ship declines.'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SAID = {
  feather: ['A feather. Somewhere an egg has not broken.', 'So soft that the ship asked whether we were there yet.', 'The passengers would applaud, if there were any.'],
  good: ['A good landing: the ship can be used again.', 'Solid. The coffee stayed in the cup, mostly.', 'Down in one piece, and it is even the same piece.'],
  rough: ['Any landing you can walk away from is a good one. This was one you can limp away from.', 'The landing legs would like a word.', 'The ground says ouch. So does the ship.'],
  crash: ['That was not a landing, that was an arrival. The insurance (invented) sends a new ship, painted slightly burnt.', 'The good news: you have found the ground. The ship (now a second one) apologises for the first.', 'Rapid unscheduled disassembly. A spare ship was in the glove compartment.'],
};
export const NAMES = { feather: 'Feather-light', good: 'Good landing', rough: 'Rough landing', crash: 'Crash' };
// r: the marks (lander.js), kept: what progress.js says about them
export function verdict(r, { record, first, best }, body, worlds) {
  const head = r.grade === 'crash' ? `Crash at ${(r.sink * 3.6).toFixed(0)} km/h.` : `${NAMES[r.grade]}: ${r.points} of 100 points, ${r.sink.toFixed(1)} m/s, ${r.off.toFixed(1)} m from the middle.`;
  const tail = r.grade === 'crash' ? '' : first ? ` World number ${worlds} landed on by hand.` : record ? ` Your best on ${body} so far!` : best > r.points ? ` Your best on ${body} is ${best}.` : '';
  return `${head} ${pick(SAID[r.grade])}${tail}`;
}
// ---- expeditions
export const RUIN_LINES = ['Here stood the longest queue of the northern hemisphere.', 'Please return this stone ring by Tuesday. (No year given.)', 'We came in peace. We left because of the parking fees.', 'If you can read this, you are standing on the flower bed.', 'Mind the step. Mind the other step. We said mind it.',
  'To whom it may concern: it did not concern anybody.', 'The great machine will be switched on as soon as somebody finds the plug.', 'Closed for lunch. Back in 40,000 years.', 'This monument celebrates the inventor of the monument.', 'Terms and conditions apply. They are on the back. The back is missing.'];
export const FULL = ['The bag is full. Bring it to the ship, it does not get lighter by staring.', 'No room left. You could swallow one, but the suit has a visor.', 'Bag full. The rocks are willing to wait, they have practice.'];
export const AIR = { 60: 'One minute of air left. The ship is that way.', 30: 'Thirty seconds of air. Now would be a good time to run.', 10: 'Ten seconds. Think small breaths.' };
export const FAINT = ['You ran out of air and woke up at the ship. The suit has filed a complaint.', 'Everything went dark. The rescue drone says you talked about cheese all the way back.', 'Out of air. The ship reeled you in like a fish, and has photos.'];
export const STOWED = ['The hold smells of adventure.', 'The ship pretends to be impressed.', 'Label them later. You will not.'];
