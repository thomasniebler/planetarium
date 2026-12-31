// Who lives in the aquarium: three kinds of player for rules.js. All of them are a few fixed rules, no language model and no learning.
// They see only what viewOf() gives them and pick one of the moves they are offered.
import { SHAFT } from './rules.js';

// what one more of a good is worth to somebody who has this much of it
const worth = (have) => { const lack = Math.max(0, 6 - have) / 6; return 0.12 + 2.2 * lack * lack; };
const far = (a, b) => Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]));

// what a place promises, as far as one remembers: stocks grow back, other people's signs put off whoever minds them
function hope(v, p) {
  if (p.good === null || p.good === undefined) return 0.25 + 0.5 * v.me.genes.curiosity; if (p.good < 0) return v.round - v.me.knocked > 150 ? 0.9 * v.me.genes.curiosity : 0;
  const stock = Math.min(3, p.stock + 0.15 * (v.round - p.round)) / 3; return worth(v.me.goods[p.good]) * stock * (p.sign >= 0 && p.sign !== v.me.id ? 1 - 0.8 * v.me.genes.heed : 1);
}
export const strategist = {
  choose(v, moves, rnd) {
    const { me, place } = v, g = me.genes, who = new Map(v.others.map((o) => [o.id, o])), hates = v.likes.filter(([, x]) => x < -0.25).map(([o]) => o);
    // the best place one knows of anywhere, and so which way to go
    let goal = null, top = 0; for (const p of v.memory) if (p.id !== place.id) { const h = hope(v, p); if (h > top) { top = h; goal = p; } }
    let best = moves[0], most = -Infinity;
    for (const m of moves) {
      const o = who.get(m.to); let s = 0;
      if (m.do === 'gather') s = worth(me.goods[place.good]) * Math.min(1, place.stock / 3) * (place.sign >= 0 && place.sign !== me.id ? 1 - 0.8 * g.heed : 1);
      else if (m.do === 'go') { const w = v.ways.find((x) => x.id === m.to); s = 0.62 * hope(v, w) - 0.1 + 0.12 * g.roam; if (goal && goal.id !== m.to) s += 0.3 * top / (1 + 0.4 * far(w.at, goal.at)); if (m.to === SHAFT) s -= 0.05; }
      else if (m.do === 'sign') s = place.sign >= 0 ? 0.35 * g.greed * (1 - g.heed) : 0.4 * g.greed;
      else if (m.do === 'split') s = 1.4;
      else if (m.do === 'knock') s = v.round - me.knocked > 150 ? 1.2 * g.curiosity : 0;
      else if (m.do === 'trade') s = 0.9 * (worth(me.goods[m.want]) - worth(me.goods[m.give])) + 0.1 * o.like + 0.1 * g.trust - (v.round - o.refused < 8 ? 1 : 0);
      else if (m.do === 'gift') s = me.goods[m.good] > 7 && o.goods[m.good] < 2 ? (0.4 + 0.5 * o.like) * (1 - g.greed) + (o.pact ? 0.2 : 0) : -1;
      else if (m.do === 'rob') s = g.temper * (0.35 + 0.05 * Math.max(...o.goods)) - 0.35 - 0.5 * o.like - 0.05 * (o.health - me.health) - (o.pact ? g.honesty : 0) + 0.35 * worth(Math.min(...me.goods)) * g.temper;
      else if (m.do === 'say') {
        const news = Math.min(1, (v.round - o.met) / 12);
        if (m.what === 'word') s = 0.55 * g.talk * news; else if (m.what === 'pact') s = o.like > 0.1 && v.round - o.refused > 20 ? 0.8 * g.trust * (0.4 + o.like) : -1;
        else if (m.what === 'warn') s = hates.includes(m.about) ? 0.75 * g.talk * news : g.honesty < 0.25 ? 0.5 * g.talk * news : -1;
        else s = o.like > 0 ? 0.5 * g.talk * news * (1 - 0.5 * g.greed) : -1;
      }
      s += 0.22 * rnd(); if (s > most) { most = s; best = m; }
    }
    return best;
  },
  answer(v, offer) {
    const g = v.me.genes, like = new Map(v.likes).get(offer.from) ?? 0;
    if (offer.what === 'pact') return like + 0.6 * g.trust > 0.35;
    return worth(v.me.goods[offer.gets]) - worth(v.me.goods[offer.gives]) + 0.25 * like + 0.1 * g.trust > 0;
  },
};
// one kind of thing by lot, then one way of doing it: no aim at all
export const gambler = {
  choose(v, moves, rnd) { const kinds = [...new Set(moves.map((m) => m.do))], k = kinds[Math.floor(rnd() * kinds.length)], some = moves.filter((m) => m.do === k); return some[Math.floor(rnd() * some.length)]; },
  answer: (v, offer, rnd) => rnd() < 0.5,
};
export const playerOf = (kind) => (kind === 'dice' ? gambler : strategist);
