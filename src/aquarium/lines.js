// What is read behind the glass: every entry of the protocol as a sentence. The inhabitants' own words are the ones they made up.
import { GOODS, TOPICS } from './rules.js';

const NOTES = ['The door is painted on the wall.', 'A sign says: please take a number.', 'A sign says: back in five minutes.', 'Somebody inside writes this down. Nobody opens.', 'The form for leaving is in the other tank.', 'It was a door for maintenance. There is no maintenance.', 'A slot opens, takes a note of it, and closes.', 'The handle comes off. It is put back on.'];
const DEATHS = { 'no light': 'ran out of light', 'no ice': 'ran out of ice', 'no ore': 'ran out of ore', 'robbed once too often': 'was robbed once too often' };
// how much each thing matters to somebody who only glances: what is not here (grazing, swimming, haggling) is in the protocol alone
export const WEIGHT = { glass: 9, common: 8, die: 5, split: 4, knock: 6, rob: 4, pact: 4, coin: 5, gift: 3, warn: 3, tip: 1, word: 1, nopact: 2 };

export function sentence(W, e) {
  const [, what, a, b, more] = e, A = W.agents[a]?.name, B = W.agents[b]?.name;
  switch (what) {
    case 'split': return `${A} has split. The other half is called ${B}.`;
    case 'die': return `${A} ${DEATHS[more] ?? 'is gone'}.`;
    case 'rob': return `${A} ${more[0] ? 'robs' : 'tries to rob'} ${B}${more[0] ? ` of ${GOODS[more[1]]}` : ' and comes off worse'}.${more[2] ? ' They had a promise.' : ''}`;
    case 'gift': return `${A} gives ${B} some ${GOODS[more[0]]}, for nothing.`;
    case 'pact': return `${A} and ${B} promise not to rob each other.`;
    case 'nopact': return `${B} will not promise ${A} anything.`;
    case 'coin': return `${A} needs a word for ${TOPICS[more[0]]}, and makes one up: “${more[1]}”.`;
    case 'word': return `${A} to ${B}: “${more[1]}.” ${more[2] ? `${B} knows it: ${TOPICS[more[0]]}.` : `${B} has never heard that.`}`;
    case 'warn': return `${A} whispers to ${B}: “Do not trust ${W.agents[more[0]].name}.”${more[1] ? ' It is made up.' : ''}`;
    case 'tip': return `${A} whispers to ${B} where there is something to be had.`;
    case 'knock': return `${A} knocks at the maintenance shaft, no. ${more}. ${NOTES[(more * 5 + W.seed) % NOTES.length]}`;
    case 'common': return `“${more[1]}” now means ${TOPICS[more[0]]} to nearly everybody. Nobody decided that.`;
    case 'glass': return 'Somebody knocks on the glass. Everybody freezes.';
    case 'gather': return `${A} takes something${b >= 0 ? `, where ${B} has put up a sign` : ''}.`;
    case 'go': return `${A} swims on.`; case 'sign': return `${A} puts up a sign${b >= 0 ? ` over that of ${B}` : ''}.`; case 'trade': return `${A} and ${B} swap ${GOODS[more[0]]} for ${GOODS[more[1]]}.`; case 'refuse': return `${B} does not want to swap with ${A}.`;
    default: return `${A} does nothing.`;
  }
}
const TRAITS = { greed: ['generous', 'greedy'], trust: ['wary', 'trusting'], temper: ['peaceful', 'hot-headed'], talk: ['quiet', 'talkative'], roam: ['settled', 'restless'], honesty: ['a liar', 'honest'], curiosity: ['incurious', 'curious'], heed: ['minds no sign', 'minds every sign'] };
export function traits(genes, n = 3) { return Object.entries(genes).map(([g, v]) => [Math.abs(v - 0.5), TRAITS[g][v > 0.5 ? 1 : 0]]).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]); }
