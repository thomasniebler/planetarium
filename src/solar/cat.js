// A cat the size of a few planets sits down beside one, looks at you, and pushes it off the table. No drawing in here: what she
// does when, how her body moves, and what that means for the planet. The rest is the ordinary gravity of physics.js.
//
// In space there is no floor to fall to. What keeps a planet up is its speed round the Sun: take that away, and the Sun is
// "down". So the push leaves the planet a tenth of its speed, in the direction of the paw, and nothing else is arranged.
export const KEEPS = 0.1;                              // share of the orbital speed it leaves the table with
export const ORDER = ['Mars', 'Venus', 'Saturn', 'Mercury', 'Jupiter', 'Uranus', 'Neptune', 'Earth'];     // the Earth last: the Sun does not survive that
export const TIMES = { eyes: 3.4, sit: 2.6, reach: 1.5, tap: 3.6, stare: 2.6, push: 1.9, gone: 2.6, fall: 60, after: 3.2, purr: 4.2 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;

// days until something that stands still at distance a (AU) from a star of mass mu (AU³/day²) arrives there
export const fallDays = (a, mu) => (Math.PI / 2) * Math.sqrt(a ** 3 / (2 * mu));

// the way of the paw: how far the planet has been moved (in cats) at time t of a phase. It is slow, and it is meant.
const PUSH = 0.18, pushAt = (x) => PUSH * (0.35 * x + 0.65 * x * x);      // ends at 1.65 × its mean speed
export const pawSpeed = (quick = 1) => 1.65 * PUSH / TIMES.push * quick;       // cats per second, when it lets go
const nudge = (t) => 0.016 * smooth(0.55, 0.75, t % 1.8) * smooth(1.35, 1.0, t % 1.8);

// host: { next(): name of the next one or null, release(quick): the planet flies, clear(): is it gone from the table?, say(what) }
export function createCatPlay(host) {
  const S = { on: false, act: null, t: 0, age: 0, i: null, name: null, no: 0, quick: 1, pushed: 0, fallen: 0, pet: -9, auto: true, wants: null };
  const go = (act) => { S.act = act; S.t = 0; host.act?.(act); };
  const play = {
    state: S,
    begin(name) { Object.assign(S, { on: true, name, no: 0, quick: 1 }); go('eyes'); },
    end() { S.on = false; S.act = null; S.name = null; S.wants = null; },
    // "No!": she stops, looks at you for a while, and then does it faster. false: too late, or nothing to forbid
    no() {
      if (!S.on || !['sit', 'reach', 'tap', 'stare'].includes(S.act)) return false;
      S.no++; if (S.act !== 'stare') go('stare'); else S.t = Math.min(S.t, 0.6); return true;
    },
    stroke() { if (!S.on || ['fall', 'eyes'].includes(S.act)) return false; S.pet = S.age; return true; },
    // she may have that one next
    offer(name) { S.wants = name; if (S.act === 'after') S.t = Math.max(S.t, TIMES.after); },
    landed() { if (S.act === 'fall' || S.act === 'gone') { S.fallen++; go('after'); } },
    step(dt) {
      if (!S.on) return;
      S.t += dt; S.age += dt; const T = TIMES[S.act];
      if (S.act === 'after' && !S.auto && !S.wants) return;
      if (S.act !== 'fall' && S.age - S.pet < TIMES.purr && ['sit', 'reach', 'tap', 'stare'].includes(S.act)) { S.t -= dt; return; }        // being stroked comes first
      if (S.t < T / (S.act === 'push' ? S.quick : 1)) return;
      switch (S.act) {
        case 'eyes': go('sit'); break;
        case 'sit': go('reach'); break;
        case 'reach': go(S.no ? 'push' : 'tap'); break;
        case 'stare': S.quick = 1.5; go('push'); break;
        case 'tap': go('push'); break;
        case 'push': S.pushed++; host.release(S.quick); go('gone'); break;
        case 'gone': go('fall'); break;
        case 'fall': go('after'); break;
        case 'after': { const n = S.wants ?? host.next(); S.wants = null; if (n) { S.name = n; S.no = 0; S.quick = 1; go('eyes'); host.moved?.(n); } else { S.t = 0; host.done?.(); } }
      }
    },
    // how far the planet has been moved along the table (cats)
    slide() { const { act, t, quick } = S; return act === 'push' ? pushAt(Math.min(1, t * quick / TIMES.push)) : act === 'tap' ? nudge(t) : act === 'gone' || act === 'fall' || act === 'after' ? PUSH : 0; },
    // the body. at: { you, planet }: directions are worked out by cat-model.js; here only which of the two she looks at
    pose(out) {
      const { act, t, age, quick } = S, x = act === 'push' ? Math.min(1, t * quick / TIMES.push) : 0, slide = play.slide();
      const breath = Math.sin(age * 1.5), purr = age - S.pet < TIMES.purr ? smooth(0, 0.5, age - S.pet) * smooth(TIMES.purr, TIMES.purr - 0.8, age - S.pet) : 0;
      const paw = act === 'reach' ? smooth(0.1, 1.3, t) : act === 'tap' || act === 'push' ? 1 : act === 'stare' ? 1 : act === 'gone' ? smooth(1.3, 0.4, t) : 0, up = act === 'reach' ? Math.sin(Math.PI * smooth(0.1, 1.3, t)) : act === 'gone' ? Math.sin(Math.PI * paw) : 0;
      const held = act === 'stare' ? smooth(0, 0.5, t) * smooth(TIMES.stare, TIMES.stare - 0.35, t) : 0;      // the paw hangs in the air meanwhile
      out.k = paw; out.reach = slide - 0.05 * held; out.high = 0.085 * up + 0.05 * held + 0.004 * breath * paw; out.paw = 0.25 * up + 0.3 * held;
      out.lean = 0.02 + 0.10 * paw + 1.15 * Math.max(0, slide) * paw + (act === 'gone' ? 0.16 * smooth(0.1, 0.8, t) * smooth(2.6, 1.7, t) : 0) + 0.008 * breath; out.twist = 0.05 * paw;
      // where the eyes are: 1 = on you, 0 = on the planet
      out.you = act === 'eyes' ? 1 : act === 'sit' ? 1 - smooth(1.2, 1.5, t) : act === 'reach' ? smooth(0.7, 1.0, t) : act === 'tap' ? (t % 1.8 < 0.45 || t % 1.8 > 1.25 ? 1 : 0) : act === 'push' ? 1 : act === 'stare' ? 1 : act === 'gone' ? (t < 0.35 || t > 1.9 ? 1 : 0) : 1;
      out.roll = 0.07 * Math.sin(age * 0.23) + 0.16 * purr + (act === 'stare' ? 0.14 * smooth(0.6, 1.2, t) * smooth(TIMES.stare, TIMES.stare - 0.4, t) : 0) + (act === 'gone' ? 0.12 * smooth(0.4, 0.9, t) * smooth(TIMES.gone, TIMES.gone - 0.6, t) : 0);
      const blink = (p, o) => { const y = (age + o) % p; return y < 0.24 ? Math.sin(Math.PI * y / 0.24) : 0; }, slow = act === 'after' ? smooth(0.5, 1.1, t) * smooth(2.3, 1.6, t) : 0;
      const wide = act === 'gone' ? 0.92 : act === 'push' ? 0.60 : act === 'stare' ? 0.52 + 0.1 * Math.min(1, t) : act === 'tap' ? 0.72 : 0.76;
      out.lids = act === 'eyes' ? smooth(0.5, 1.0, t) * 0.8 * (1 - (t > 1.9 && t < 2.2 ? Math.sin(Math.PI * (t - 1.9) / 0.3) : 0)) : wide * (1 - Math.max(blink(5.3, 1), blink(8.9, 4), 0.9 * slow, 0.94 * purr));
      out.slit = act === 'gone' || act === 'tap' ? 0.26 : act === 'eyes' ? mix(0.62, 0.15, smooth(2, 3.4, t)) : 0.15;
      out.lit = act === 'eyes' ? smooth(1.9, 3.3, t) : act === 'after' && (S.auto || S.wants) ? smooth(TIMES.after, TIMES.after - 0.7, t) : 1; out.shine = act === 'eyes' ? smooth(0.5, 1.0, t) * mix(1, 0, smooth(1.9, 3.0, t)) : 0;
      const flick = (p, o) => { const y = (age + o) % p; return y < 0.3 ? Math.sin(Math.PI * y / 0.3) * Math.cos(y * 40) : 0; };
      const back = act === 'stare' ? 0.75 * smooth(0, 0.4, t) : 0; out.ears = [0.7 * flick(4.7, 0.5) + back, 0.7 * flick(6.1, 3) + back];
      const busy = act === 'stare' || act === 'push' || act === 'tap' ? 1 : 0.4; out.tail = [0, 0.05 * Math.sin(age * 0.9), 0.14 * busy * Math.sin(age * 1.7), 0.42 * busy * Math.sin(age * 1.7 - 0.9) + 0.3 * flick(3.1, 0)];
      out.breath = breath + 0.35 * purr * Math.sin(age * 60); out.purr = purr;
      return out;
    },
  };
  return play;
}
