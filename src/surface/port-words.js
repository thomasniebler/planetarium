// What is said and written in the spaceport. The stars on the departure board are real, their distances too; that one waits
// for them in the hall, the officer, the bar and everybody in it are invented.
import { rng } from './noise.js';

const SYL = ['Lu', 'mo', 'ra', 've', 'ta', 'ki', 'no', 'sha', 'bel', 'qui', 'os', 'pim', 'dra', 'ul', 'zee', 'fa'];
export function portName(b) { const r = rng(b.seed + 1207), n = 2 + Math.floor(r() * 2); let s = ''; for (let k = 0; k < n; k++) s += SYL[Math.floor(r() * SYL.length)]; return `Port ${s[0].toUpperCase()}${s.slice(1).toLowerCase()}`; }

export const WORDS = {
  hall: ['Bing bong. Welcome to {port}. Please do not leave your planet unattended.', 'Bing bong. {port}. Passenger Schrödinger, please come to the desk. Or do not. We will not know until you do.', 'Bing bong. {port}. The flight to yesterday was on time.'],
  gallery: ['The gallery. From here you see every ship that is not yours.'],
  luggage: ['Lost property, from this week: one left shoe (of six), a towel, a black hole in a hat box. Nobody dares to look for the hat.', 'The orange suitcase has been going round since the big bang. The airline says it is on its way.', 'Your luggage has arrived. It is in Andromeda. It left before you did.', 'A cat’s travel box. It says “alive” on one side and “not alive” on the other.'],
  passport: ['“Purpose of your existence?” You think about it. The queue behind you ages visibly.', '“Anything to declare?” One rover, one laser, a certain tiredness. “The tiredness is duty-free.”', '“This photo does not look like you.” It was taken 40 light-years ago.', '“Your visa is valid until the heat death of the universe. After that, please see desk B.”', 'A stamp the size of a dinner plate lands on your helmet. You are now a resident of nothing in particular.', '“You could also have walked round the building.” They all say it. Nobody ever does.'],
  vending: ['The machine takes your coin and shows: GRAVITY SOLD OUT. A crisp packet floats behind the glass.', 'You choose B4. You get what came before it.', 'It offers dark matter bars: five times the weight, and nobody can find them afterwards.'],
  exhibit: ['World no. 1: habitable, but only for the very small. Rent: 3 crumbs.', 'World no. 2: seen up close it is a marble. That goes for most things.', 'World no. 3: please do not water it. The last visitor did. There are whales now.'],
  drinks: [['Event Horizon', 'It goes down very easily. It does not come up again.', 0.5], ['Supernova', 'Bright for a moment, then the head collapses.', 0.8], ['Long Island Ice Giant', 'Minus 200 degrees, with an umbrella. The umbrella is load-bearing.', 0.35], ['Neutron Star, neat', 'One teaspoon, five billion tonnes. The barkeeper pushes it over with a crane.', 0.65], ['Schrödinger’s Shot', 'You have drunk it, and you have not. You are both the worse for it.', 0.9], ['Tap water', 'From a comet. 4.6 billion years old, slightly past its best.', 0]],
  guests: {
    keeper: ['“We do not serve time travellers here.” A time traveller walks in. (The barkeeper waits. You will get it.)', '“Last orders were 13.8 billion years ago. I make exceptions.”', '“You look like you could use a planet with less gravity.”'],
    pip: ['“I am waiting for my flight. Since three generations.”', '“I packed light. It arrived before me.”', '“Is that seat taken? It is? By what?”'],
    myco: ['“We are one organism. We are still charged for four seats.”', '“We took the window seat. And the window.”'],
    murrak: ['“Two hours early, as the rules say. The rules do not say which two hours.”', '“I have a form for that. I have a form for the form.”'],
    officer: null,
  },
};
export const HINTS = { board: 'E: read the departures', luggage: 'E: read the lost property', passport: 'E: talk to passport control', vending: 'E: order something', drink: 'E: order a drink', telescope: 'E: read the telescope', exhibit: 'E: read the label', guest: 'E: talk' };

// light-years, and what they mean for somebody who waits for light from there
export const lightYears = (ly) => (ly < 100 ? ly.toFixed(1) : Math.round(ly).toLocaleString('en'));
export const delay = (ly) => (ly < 1e-3 ? 'ON TIME' : ly < 1 ? `DELAYED ${Math.max(1, Math.round(ly * 12))} MONTHS` : `DELAYED ${ly < 1e6 ? `${lightYears(ly)} YEARS` : `${(ly / 1e6).toFixed(1)} MILLION YEARS`}`);
// flights: [{ name, ly }], nearest first → what the telescope shows
export const seen = (f, year) => (f ? `You look at ${f.name}, ${lightYears(f.ly)} light-years from here. ${f.ly < 1 ? 'Practically next door.' : f.ly < year ? `The light you see left there about the year ${Math.round(year - f.ly)}. Whatever happens there now, you will hear of it later.` : 'The light you see is older than the calendar.'}` : 'Fog. Or a lens cap. It is the lens cap.');
