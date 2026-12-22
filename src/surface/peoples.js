// Who lives on the city worlds. Every one of them has a people of its own (all invented): a body (creature-folk.js), manners,
// and things to say. Five are kind in their own way. The Ikkar are correct, which is worse.
// The first line of talk is what they offer a guest: it counts as "tea" in what they remember (minds.js).
const PEOPLES = [
  {
    id: 'lantern', plan: 'person', folk: 'The Lanternfolk', name: 'the Order of the Slow Lantern', one: 'The Lanterner',
    note: 'tall, robed, patient. Carries a light, in case someone needs to be found.',
    syl: ['ae', 'lo', 'ven', 'ti', 'ra', 'sul', 'mi', 'oth', 'ka', 'el', 'yr', 'nai', 'so', 'ren', 'il'], of: ' of the ', last: ['Ninth Stair', 'Quiet Bridge', 'Long Noon', 'Second Kettle', 'Far Window', 'Low Tide', 'Patient Door', 'Third Echo', 'Open Umbrella'],
    hello: ['Welcome, traveller. We heard your ship land three districts away. It sounded brave.', 'Ah, a visitor. Sit, if you like. The bench is warm; we asked it nicely.',
      'Hello. You look like someone who has come a long way to stand exactly here.', 'Greetings. Your boots carry dust from {n} worlds. That is a good number.'],
    talk: ['Would you like tea? It steeps at exactly the temperature of patience. (You sip it. It is perfect.)', 'A riddle: what has a horizon but no edge? — Every world you will ever stand on.',
      'A riddle: what grows lighter the more of it you give away? — Kindness. Also, oddly, cargo.', 'Your landing was elegant. Well — confident. Confidence is a kind of elegance.',
      'Here: a lantern-seed. Plant it nowhere; carry it everywhere. (It weighs nothing. Literally: we checked.)', 'We measure our city not in towers but in conversations. You are now in {m} of them.',
      'The light you see from your home star left it eight minutes ago. Mine left me this morning. Same thing, really.', 'Shooting things is a way of asking a question. We find asking works too.', 'May your orbits be stable and your snacks un-squashed.'],
    gone: ['Ah. A lesson in impermanence. I will be back after tea.', 'I forgive you. Please check your safety catch.', 'A brief flash, as all things are. Be kind to the next one.', 'I become light. You become someone who did that. Think on it.',
      'Oh! That tickled. Farewell, small one.', 'Every ending is a door. This one was a laser. Still a door.', 'No hard feelings. I have no feelings that are hard.'],
    miss: ['The Lanterner watches the scorch mark with interest. "Aim is a kind of attention," they say.', '"You are practising," a Lanterner observes kindly. "Practise on the rock. It has volunteered."'],
  },
  {
    id: 'murrak', plan: 'murrak', folk: 'The Murrak', name: 'the Murrak Office of Arrivals', one: 'The Murrak',
    note: 'four legs, two arms, one form. Their civilisation has not had a war in 9,000 years, because nobody could agree on the application.',
    syl: ['bru', 'mog', 'dar', 'um', 'gol', 'rek', 'hum', 'bor', 'ta', 'muk'], of: ', ', last: ['Counter 4', 'Counter 9 (closed)', 'Window C', 'Forms', 'Complaints', 'Lost Property', 'Stamps', 'Deputy Stamps', 'Archive, Lower Basement'],
    hello: ['Name, planet, reason for gravity. Please use block letters.', 'You have landed without form 27-B. That is fine. You will need form 27-C, "Landing without form 27-B".',
      'Welcome. Your number is 48,113. We are now serving number {n}.', 'Halt. Sorry. I always wanted to say that. Welcome.'],
    talk: ['Refreshments are provided under paragraph 12. (It is broth. It is excellent. You sign for it three times.)', 'This stone is from the founder\'s desk. That stone is from the desk of the person who catalogued the first stone.',
      'We do have an army. It is on lunch.', 'Anything to declare? "A laser" is not a feeling, sir or madam or cloud.', 'I have worked here for 212 years. My supervisor says I may get a window.',
      'You have now had {m} conversations. The limit is posted on the sign. The sign is being approved.', 'Four legs, so that we can stand in line properly.', 'I like you. I have noted it. In triplicate.'],
    gone: ['Incident recorded. Please wait for your receipt.', 'I shall be back in five to seven working days.', 'You have not filled in the form for THAT.', 'Finally. A day off.', 'Tell Counter 9 they can have my stapler.'],
    miss: ['The Murrak examines the scorch mark and glues a small numbered label next to it.', '"Discharging a laser within the queue," the Murrak murmurs, writing. "Two points. One more and you get a leaflet."'],
    remarks: { me: '{when} I am the one you shot. I have brought the paperwork. All of it.', shot: '{when} The matter of {who} is still pending. So are you.', tower: '{when} The {tower} has been rebuilt, exactly as before, including the leak.', rover: '{when} Your parking fines are ready. We had to extend the building.', tea: '{when} Your usual broth. We opened a file for it.', visit: '{when} Visit number {n}. One more and you qualify for the loyalty stamp.' },
    lessons: { rovers: 'The file says you do not brake. The file is never wrong, only lonely.', lasers: 'Persons with lasers are served at the other counter. It is on the other continent.', tea: 'You are our best customer. The others are still in the queue.', unlearnt: 'We have corrected your file: "brakes". It took eleven signatures.' },
  },
  {
    id: 'ikkar', plan: 'ikkar', folk: 'The Ikkar', name: 'the Ikkar, who were here first', one: 'The Ikkar', hostile: true,
    note: 'hunters with a spear and very good manners. Whoever does not introduce themselves is considered to be lunch.',
    syl: ['kra', 'ik', 'sha', 'rrek', 'tza', 'ki', 'var', 'ax', 'ssi', 'dek'], of: ' ', last: ['Threefeather', 'the Punctual', 'Who Waits', 'Breaks-Doors-Politely', 'the Second-Loudest', 'Bites-Once', 'of the Good Chairs', 'Never-Late'],
    hello: ['STATE YOUR NAME. You have as long as I have patience. I brought very little.', 'You stand on my square. I like my square.', 'Something without a tail has come. How does it steer?', 'Speak, stranger. The last one did not. He was delicious. That is a joke. Mostly.'],
    talk: ['You have introduced yourself. You are a guest. Guests are fed, not eaten. (It is grilled something. It is very good. You do not ask.)', 'We have no word for "sorry". We have nineteen for "ambush".', 'My spear is called Diplomacy. I use it last. It is a long day, though.',
      'Your weapon makes a noise like a small bird. We were all very moved.', 'I have hunted everything here. Then I hunted it again, to be sure.', 'You have spoken to {m} of us and still have both arms. This is going well.', 'You run badly. Come back on a Tuesday, we give lessons.', 'The rover is fast. We respect the rover. We do not respect the honking.'],
    gone: ['A WORTHY SHOT. I will tell everyone, once I have legs.', 'Ha! Finally someone with manners.', 'I shall haunt you. Punctually.', 'Not the feathers, they are rented!', 'You may keep the square.'],
    miss: ['The Ikkar looks at the scorch mark, then at you, then steps half a pace to the left. "Here. Try here."', '"It is a warning shot," one Ikkar explains to another. "No," says the other. "It is just bad."'],
    warn: ['The Ikkar lowers the spear. You have not introduced yourself. (E, quickly, or run)', 'Crest up, spear down. Someone here expects a greeting. (E, quickly, or run)'],
    truce: ['You bow, say your name, and compliment the spear. The crest goes down. "Finally. Someone with a mother."', 'You introduce yourself. Everyone relaxes. "Why did you not SAY so? We had already set the table."'],
    caught: ['The Ikkar were very correct about it: they carried you back to your ship, folded your arms and left a note. "Next time, say hello."', 'You wake up next to your ship with a small flag stuck in your helmet. It says "2 out of 10, did not run".', 'You were caught, weighed, found "too much packaging" and returned to sender.'],
    remarks: { me: '{when} You! I died very well that day. Everyone says so.', shot: '{when} {who} asks for a rematch. With a longer spear.', tower: '{when} The {tower} stands again. We made it angrier.', rover: '{when} The thing with wheels is back. The children have been practising.', tea: '{when} The guest returns! Something is already on the grill. It volunteered.', visit: '{when} Visit number {n}. You are either brave or bad at maps.' },
    lessons: { rovers: 'You do not brake. We admire this. We also moved the children.', lasers: 'We have learnt to zigzag. Watch. Zig. You see?', tea: 'You eat like one of us. With less screaming.', unlearnt: 'You braked. We were almost disappointed.' },
  },
  {
    id: 'myco', plan: 'myco', folk: 'The Myco', name: 'the Myco, all of it', one: 'The Myco',
    note: 'a walking mushroom, and a small part of a very large one below the pavement. It says "we" and means it.',
    syl: ['mo', 'shu', 'lum', 'po', 'bo', 'fu', 'ri', 'nu', 'mel', 'pu'], of: ', ', last: ['Left Side', 'Mostly Cap', 'the Damp One', 'Third Ring', 'Slightly Older', 'North of the Drain', 'Also Pumo', 'Freshly Up'],
    hello: ['Hello. We have met. That was another one of us, but it was us.', 'You are standing on our cousin. Do not worry. Everyone is.', 'Oh, a loose one! Where is the rest of you?', 'We smelled you {n} minutes ago. Then we walked over. It is four metres.'],
    talk: ['Have some soup. Do not ask who is in it. (They are kidding. It is leek.)', 'We had a thought last spring. It is nearly here.', 'You keep your thoughts in ONE head? What if it rains?', 'Three of us are moving out this year. They are on my left shoulder. Say hello.',
      'We tried having a king once. He grew on a log. We forgot which log.', 'We have spoken {m} times now. All of us remember it. All of us.', 'Sunshine is an acquired taste. We did not acquire it.', 'What is the meaning of life? Damp. Next question.'],
    gone: ['We are not hurt. There are four billion of us. One of us is a bit surprised.', 'Pff. Now there will be eight.', 'We will just come up over there.', 'That was our best hat.', 'Spores away!'],
    miss: ['The Myco sniffs at the scorch mark. "Toast," they say, delighted.', '"It is dry now," the Myco says sadly to the scorch mark, and waters it a little.'],
    remarks: { me: '{when} You shot us. It grew back. Look, two!', shot: '{when} {who} has come up again, near the drain. Taller.', tower: '{when} The {tower} is back. We live in the walls. We always did.', rover: '{when} You drove over us. We are flat in places. It suits us.', tea: '{when} The soup is still warm. We mean the same soup.', visit: '{when} Visit number {n}. You are growing on us.' },
    lessons: { rovers: 'Wheels do not stop for us. We stop for wheels. We stop for most things.', lasers: 'We now think of you in the rain. It is safer.', tea: 'You like our soup. The soup likes you, too. We asked.', unlearnt: 'You slowed down for us! Nobody has ever been slow at our speed.' },
  },
  {
    id: 'ool', plan: 'ool', folk: 'The Ool', name: 'the Ool of the Eight Opinions', one: 'The Ool',
    note: 'soft, on eight arms, each with a mind and usually an opinion of its own. The mantle glows while they argue.',
    syl: ['oo', 'lu', 'ola', 'woo', 'lee', 'ulu', 'mlo', 'oa', 'bloo'], of: ' ', last: ['(five in favour)', '(undecided)', '(left arms only)', '(four against)', '(unanimous, for once)', '(third arm dissenting)', '(speaking for most)', '(one arm asleep)'],
    hello: ['Welcome! say five of us. The others would like it noted that you are dry.', 'Only two arms? How do you ever disagree with yourself?', 'We shook your hand already. That was arm six. Arm six is like that.', 'Hello, says the front. The back is still voting. {n} to one so far.'],
    talk: ['Have a salt drop. Arm three made them. Arm four says arm three did not. (It is very salty. Arm three beams.)', 'My heart is in the right place. The other two are at work.', 'I had a plan, but it was outvoted.', 'Do not mind arm seven. It collects buttons. How many did you arrive with?',
      'We glow when we think. You do not glow. We say nothing.', 'That makes {m} conversations. Arm two counted. Arm five counted differently.', 'Bones! How exciting. Do they come out?', 'Our city has stairs only for decoration. We go up the outside.'],
    gone: ['Motion carried!', 'Ink! I mean: ouch!', 'Arm six told me to duck. I never listen to arm six.', 'We are eight to nothing against this.', 'Bury me at sea. Or near it. It is damp enough here.'],
    miss: ['All eight arms applaud. It is not clear whom.', 'The Ool prods the scorch mark. One arm keeps a piece of it as a souvenir.'],
    remarks: { me: '{when} You shot me. Arm two still brings it up at dinner.', shot: '{when} {who} is fine again, by a majority of seven to one.', tower: '{when} The {tower} is up again. We held it. All of us. For a week.', rover: '{when} We recognise the wheels. Arm four kept the print.', tea: '{when} More salt drops! Arm three has made far too many.', visit: '{when} Visit number {n}. Arm two says {n}, arm five says more.' },
    lessons: { rovers: 'We voted: you do not brake. It was unanimous. It is never unanimous.', lasers: 'We keep one arm behind the corner now. In case.', tea: 'You eat the salt drops. Nobody eats the salt drops. We love you.', unlearnt: 'You braked! Four arms owe the other four a button.' },
  },
  {
    id: 'pip', plan: 'pip', folk: 'The Pip', name: 'the Pip Lost & Found', one: 'The Pip',
    note: 'knee-high traders, all ears. Everything in the rucksack is for sale. Some of it is yours.',
    syl: ['pi', 'ti', 'kik', 'bix', 'ni', 'zip', 'fi', 'tok', 'mim', 'ri'], of: ' ', last: ['Nearly-Honest', 'Two-Pockets', 'Found-It', 'Not-Me', 'Finders', 'Half-Price', 'Was-Like-That', 'Big-Bag', 'Only-Looking'],
    hello: ['Hello tall! You lost this? No? Now you did.', 'Special price for you. {n} shinies. For my friend: {n} shinies.', 'We were NOT going through your ship. It was open. It is open NOW.', 'Ooh! Is that a real laser? Is it heavy? Do you ever put it down? When?'],
    talk: ['Have a biscuit! It is from your ship. You have good biscuits.', 'This kettle? Family kettle. Family of someone.', 'We sell maps! This one is of here. This one is of a different here.', 'Everything has an owner. Ownership has also an owner. We sold it on Monday.',
      'I hear everything. Your left knee clicks. Your ship hums in B flat. Someone three streets down dropped a coin, excuse me.', 'We have talked {m} times. First two were free.', 'Big ears, big bag, short legs, long story.', 'You have something behind your ear. Not any more.'],
    gone: ['REFUND!', 'My bag! Think of the bag!', 'It was like that when I found it!', 'You break it, you buy it!', 'I am worth at least forty!'],
    miss: ['The Pip is already selling the scorch mark.', '"Warm!" says the Pip, and puts a sausage on the scorch mark.'],
    remarks: { me: '{when} You owe me one life. With interest: two lives and a biscuit.', shot: '{when} {who} has opened a stall: "As shot by". It does very well.', tower: '{when} The {tower} is new. The old one? Never saw it. Want a brick?', rover: '{when} We found some rover parts. Funny. Is yours complete?', tea: '{when} Biscuits! You brought more! We checked already.', visit: '{when} Visit number {n}! Regular customer. Prices went up.' },
    lessons: { rovers: 'You do not brake, so we sell helmets now. Thank you.', lasers: 'We have learnt to stand behind the customers.', tea: 'You are the good one with the biscuits. We told everyone. Sorry.', unlearnt: 'You braked! Helmets are half price.' },
  },
];
export const people = Object.fromEntries(PEOPLES.map((p) => [p.id, p]));
// the six city worlds among the catalogued planets (exoworlds.js), one people each
const HOMES = { 'TRAPPIST-1 e': 'lantern', 'Kepler-442 b': 'murrak', 'GJ 1061 d': 'ikkar', 'Wolf 1069 b': 'ool', 'TOI-715 b': 'myco', 'Kepler-296 e': 'pip' };
const spread = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 8) % PEOPLES.length; };
// who lives on a world: always the same ones. A world without a name gets the Lanternfolk
export const peopleOf = (spec) => people[spec?.people] ?? people[HOMES[spec?.name]] ?? (spec?.name ? PEOPLES[spread(spec.name)] : people.lantern);
export const PEOPLE_IDS = PEOPLES.map((p) => p.id);
// a name in the manner of their people; R: random numbers
export function nameIn(p, R) {
  let s = ''; for (let i = 0, k = 2 + Math.floor(R() * 2); i < k; i++) s += p.syl[Math.floor(R() * p.syl.length)];
  return s[0].toUpperCase() + s.slice(1) + p.of + p.last[Math.floor(R() * p.last.length)];
}
