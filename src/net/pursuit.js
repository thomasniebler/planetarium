// Following somebody who flies between the stars. The service tells nobody where such a ship is, only that it is out there; whoever follows it
// asks for its place (live.locate) every few seconds, and only for as long as they follow. In between it is taken to fly on as it did.
// No graphics in here; places are parsecs from the Sun, as in whereabouts.js.
const ASK = 2500, PATIENCE = 4, BLEND = 1000;        // ms; answers in a row that may be missing; ms
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export function createPursuit({ live, id, now = () => performance.now() }) {
  let fix = null, from = null, speed = [0, 0, 0], asked = -Infinity, waiting = null, missed = 0, place = null;
  // where it should be by now: never further ahead than to when the next answer is due
  const guess = (t) => fix.pc.map((v, i) => v + speed[i] * Math.min(t - fix.t, ASK));
  function heard(at) {
    waiting = null; const t = now(); if (!at) { missed++; return at; } missed = 0; place = at; if (!at.pc) return at;
    const was = fix && guess(t); if (fix) speed = at.pc.map((v, i) => (v - fix.pc[i]) / Math.max(1, t - fix.t));
    from = was; fix = { pc: at.pc, t }; return at;
  }
  const ask = () => { asked = now(); return (waiting = live.locate(id).then(heard, () => heard(null))); };
  return {
    // the first answer; without a place (→ .at null) there is nobody to follow
    start: ask,
    // every picture
    tick() { if (!waiting && now() - asked >= ASK) ask(); },
    // where it is right now, pc; null: never heard
    get at() { if (!fix) return null; const t = now(), k = from ? Math.min(1, (t - fix.t) / BLEND) : 1; return k < 1 ? mix(from, guess(t), k) : guess(t); },
    // the last whole answer: once it is among the planets of a star, that is no longer a place in between
    get place() { return place; }, get lost() { return missed >= PATIENCE; },
  };
}

// A flight that has to ask first where to go. ask() returns a question: does the pilot still want it? Not after drop()
// (X, or another plan), nor once somebody has steered: `hands`, the seconds since then, grows from frame to frame until a hand sets it back.
export function createAsking() {
  let open = null;
  return {
    ask() { const mine = open = { by: null, hands: 0 }; return () => open === mine; },
    drop() { open = null; },
    steered(by) {
      if (!open) return;
      if (open.by === by && (by.hands < open.hands || by.hands === 0)) { open = null; return; }
      open.by = by; open.hands = by.hands;
    },
  };
}
