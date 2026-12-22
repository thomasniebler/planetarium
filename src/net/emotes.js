// Gestures: a fixed list (the same as in server/rooms.js), with what is written over someone's head. Keys 1 to 9.
export const EMOTES = [
  ['wave', 'waves', '(waves)'], ['hello', 'says hello', 'Hello there!'], ['follow', 'wants to be followed', 'Follow me!'], ['look', 'points at something', 'Look at that!'], ['tea', 'offers tea', 'Tea?'],
  ['thanks', 'says thanks', 'Thank you!'], ['sorry', 'is sorry', 'Sorry. That was my laser.'], ['oops', 'says oops', 'Oops.'], ['bye', 'says goodbye', 'Bye. Mind the gravity.'],
].map(([id, does, says]) => ({ id, does, says }));
export const emoteOf = (id) => EMOTES.find((e) => e.id === id) ?? null;
