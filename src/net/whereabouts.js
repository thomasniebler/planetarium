// Where somebody is in the universe, in a form that means the same to everybody although every page has a clock of its own:
//   { mode: 'ground', star, near, u }       on foot or driving on a body (u: the place, a direction on its map)
//   { mode: 'ship', star, near, rel, q, burn }  flying in a star system; rel: AU from the centre of the body near by; q: how the
//                                           ship is turned (quaternion, axes of the system); burn: its engines run
//   { mode: 'ship', pc }                    between the stars; parsecs from the Sun
//   { mode: 'look', near }                  no ship: looking at something from afar
//   { mode: 'away' }                        in a universe of one's own
// Everything comes from other people's pages, so a name is only ever shown if this page knows it too.
const vec = (v, most) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x) && Math.abs(x) <= most);

// know: { star(name) → is there such a star, body(star, name) → has it such a body, thing(name) → anything one can look at }
export function describe(p, know) {
  const sun = p.star === 'Sun', star = p.star && know.star(p.star) ? p.star : null, near = star && p.near && know.body(star, p.near) ? p.near : null;
  if (p.mode === 'away') return 'in a universe of their own';
  if (p.mode === 'look') return p.near && know.thing(p.near) ? `looking at ${p.near === 'Sun' ? 'the Sun' : p.near} from afar` : 'looking around';
  if (p.mode === 'ground') return near ? `on ${near}${sun ? '' : `, ${star}`}` : star ? `on a world of ${sun ? 'the Sun' : star}` : 'on a world nobody here has heard of';
  if (p.mode === 'ship' && vec(p.pc, 1e8)) { const ly = Math.hypot(...p.pc) * 3.2616; return `between the stars, ${ly < 100 ? ly.toPrecision(2) : Math.round(ly).toLocaleString('en')} light-years from the Sun`; }
  if (p.mode === 'ship' && p.interstellar) return 'between the stars';
  if (p.mode === 'ship') return near ? `flying near ${near === 'Sun' ? 'the Sun' : near}${sun || near === star ? '' : `, ${star}`}` : star ? `flying around ${sun ? 'the Sun' : star}` : 'flying somewhere';
  return 'somewhere';
}

// Where one can follow: { land: { host, name, u } } next to them, { fly: name } to what they are near, { look: name }, or null
export function wayTo(p, know) {
  const star = p.star && know.star(p.star) ? p.star : null, near = star && p.near && know.body(star, p.near) ? p.near : null;
  if (p.mode === 'ground' && star && p.near && (near || star !== 'Sun') && vec(p.u, 1.001) && Math.abs(Math.hypot(...p.u) - 1) < 1e-3) return { land: { host: star, name: p.near, u: p.u } };
  if (p.mode === 'ship' && star) return { fly: star === 'Sun' ? near ?? 'Earth' : star };
  if (p.mode === 'look' && p.near && know.thing(p.near)) return { look: p.near };
  return null;
}

// Between the stars there is no place to go to, only somebody to follow (pursuit.js)
export const canPursue = (p) => p?.mode === 'ship' && !!p.interstellar;

// Discovery has no ground coordinate. A click may request one fresh position.
export function canLocate(p, know) {
  if (canPursue(p)) return true;
  return p?.mode === 'ground' && p.star && know.star(p.star) && !!p.near && (p.star !== 'Sun' || know.body(p.star,p.near));
}
export async function resolveWay(p, know, live) {
  const way = wayTo(p,know); if(way)return way;
  if(!canLocate(p,know))return null;
  if(canPursue(p))return { pursue:true };
  const at=await live.locate(p.id);
  return at ? wayTo(at,know) : null;
}
// The same for somebody who has just been asked after: the service answers once a second at most, and never two questions at a time.
// who(): what is known of them by now; wanted(): does anybody still want to know?
export async function findWay(who, know, live, { wanted = () => true, tries = 4, pause = () => new Promise((r) => setTimeout(r, 1100)) } = {}) {
  for (let i = 0; i < tries; i++) {
    if (i) await pause();
    const p = who(); if (!p || !wanted()) return null;
    const way = await resolveWay(p, know, live); if (way) return way;
  }
  return null;
}

// Who shares one label: everybody on the same body, everybody at the same distant star; ships near by have their own
export function groups(people, here) {
  const out = new Map();
  for (const p of people) {
    if (p.mode !== 'ground' && p.mode !== 'ship' || p.mode==='ship' && !p.star && !p.pc) continue;
    const key = p.pc ? `#${p.id}` : p.star !== here ? `*${p.star}` : p.mode === 'ground' ? `${p.star}/${p.near}` : `#${p.id}`;
    (out.get(key) ?? out.set(key, []).get(key)).push(p);
  }
  return out;
}
