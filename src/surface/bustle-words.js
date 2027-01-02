// What people on the streets of a city world say, and what their shops are called. All invented, most of it unhelpful.
export const SHOPS = ['BAKED AGAIN', 'Left Shoes Only', 'MOONS & SONS', 'Gravity, by the kilo', 'NOODLE SINGULARITY', 'The Second Hand (Clocks)', 'THIRD HAND (GLOVES)', 'Hats for most heads', 'ANTENNA SALON', 'Used Umbrellas', 'DARK MATTER (out of stock?)', 'Two Suns Tanning', 'EX-PLANETS', 'Warm Rocks', 'CAFÉ HORIZON', 'Parallel Parking School',
  'FISH, PROBABLY', 'Tea & Entropy', 'THE ODD SOCK', 'Comet Cleaners', 'SPARE TENTACLES', 'Yesterday’s Papers Tomorrow', 'ZERO-G FURNITURE', 'Quiet Drums', 'SOUP OF THE EON', 'Cloud Repair', 'BUTTONS', 'More Buttons', 'PIZZA (ROUND)', 'Pre-owned Wishes', 'LASERS & GIFTS', 'Nothing. Closing down.'];
export const SELLS = {
  fruit: ['“The red ones are sweet. The purple ones are in charge.”', '“Ripe? They were ripe this morning. Now they are opinions.”', '“Do not drop the yellow one. It remembers.”'],
  planets: ['“Pocket planets, two for one. Keep them away from cats.”', '“That one has rings. Rings cost extra. Ask Saturn.”', '“Inhabited? Only the blue one. They pay no rent.”'],
  jars: ['“In this jar: a Tuesday. Unopened.”', '“The glowing ones are honey. The ones that do not glow were honey.”', '“Bottled sunset. Shake well, then apologise.”'],
  carpets: ['“It flies. Not with you on it, but it flies.”', '“Hand-knotted, by somebody with nine hands. It took an afternoon.”', '“The pattern is a map. Nobody knows of what. You would be the first to get lost there.”'],
  soup: ['“Soup of the day. Which day, I cannot say.”', '“Hot, very hot, or plasma?”', '“There is a fly in it. It is the chef.”'],
  hats: ['“One head? We can order that.”', '“The triple is for a family, or for one very undecided person.”', '“It suits you. It would suit you more without the helmet.”'],
  plants: ['“Water it once a century. And talk to it. It likes gossip.”', '“It bites only on weekdays.”', '“This one grows towards compliments.”'],
};
export const PASSING = ['“Excuse me. You are standing on my shortcut.”', '“First time on two legs?”', '“The plaza is that way. It has been that way for 900 years.”', '“Nice suit. Does it come with a face?”', '“I am not lost. The street is.”', '“Sorry, late for work. It started in the last ice age.”', '“You smell of hydrogen. In a good way.”',
  '“Try the soup at the market. Then try to forget it.”', '“We do have cars. But then where would one complain about cars?”', '“Is that a laser? My cousin was a laser.”', '“The fountain grants wishes. It has a backlog of forty thousand.”', '“Mind the kerb. It was here first.”'];
export const PARENT = ['“Mine is the one that is upside down.”', '“Ten more minutes, I said. That was in spring.”'];
export const CHILD = ['“Are you a robot? Say something a robot would not say.”', '“Watch this! … You did not watch.”', '“I am nine hundred and a half.”'];
export const DOCKER = ['“What is in the containers? Smaller containers.”', '“The crane is on a break. It does not know how to stop.”'];
export const FLED = ['“There you are, and there I was.” A puff of light. They will be back on their round in a minute and a half.', 'Gone in a flash, and mildly offended. In this city that takes about ninety seconds to get over.'];
export const DODGE = ['Somebody jumps aside and says a word your translator refuses.', 'Pavements are for feet. This city has counted yours: none.'];
export const CUSTOMS = 'The stall has diplomatic immunity. The laser leaves a polite glow.';
export const marketName = (b) => `The ${['Crooked', 'Lantern', 'Nine-Moon', 'Upside-Down', 'Thursday', 'Patient', 'Humming', 'Left-Hand'][b.seed % 8]} Market`;
