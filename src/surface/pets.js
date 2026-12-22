// The young of the strange animals make excellent souvenirs. Whoever picks one up has it for good: it is carried in view, runs along
// when it is put down and is there again on the next world, also after the page has been closed (localStorage). Its mother minds.
// The animals themselves live in creatures.js (kidnap, adopt, hold); here is only who belongs to the visitor.
import * as THREE from 'three';

const KEY = 'planetarium.pets', MOST = 5;
const NICK = ['Kevin', 'Sir Bites-a-Lot', 'Pickle', 'Dr. Crumbs', 'Tax Return', 'Gerald', 'Nugget', 'Evidence', 'Brunhilde', 'Snack', 'Not My Fault', 'Schnitzel', 'Hans-Peter', 'Hazard', 'Wobbles'];
const TAKEN = ['You now have {n}. {n} has no idea what is going on, and neither has your insurance.', 'This is {n} now. You are officially wanted for eggnapping.', '{n} chews on your sleeve. That is a contract.', 'You put {n} under your arm. It is warm, and it is not house-trained.'];
const DOWN = ['{n} looks around, decides that you are its mother and follows you.', '{n} is free. {n} does not want to be free. {n} wants a snack.', 'You put {n} down. It takes your shoelace along.'];
const UP = ['{n} is back under your arm and pretends to be tall.', 'You pick {n} up. It has gained weight. So has your guilt.'];
const ALONG = ['{n} has come along. It ate the manual on the way.', '{n} hops out of the ship as if it had paid for the ticket.', '{n} sniffs the new planet. {n} has seen better.'];
const LOST = ['{n} is gone. You monster.', 'That was {n}. It trusted you. Everybody saw it.'];
const FULL = `Five is the limit. The ship has one seat, and it has been chewed on.`;

// what comes out of the storage may be anything
const sound = (p) => p && typeof p === 'object' && typeof p.nick === 'string' && p.nick.length < 40 && typeof p.name === 'string' && p.name.length < 60 && p.genome && typeof p.genome.plan === 'string' && p.genome.young === true && Number.isFinite(p.genome.h) && p.genome.h < 2;
export function readPets(store) { try { const all = JSON.parse(store.getItem(KEY)); return Array.isArray(all) ? all.filter(sound).slice(0, MOST) : []; } catch { return []; } }
export function writePets(store, all) { try { store.setItem(KEY, JSON.stringify(all.map(({ genome, name, nick, size, from }) => ({ genome, name, nick, size, from })))); return true; } catch { return false; } }

// (where the browser blocks storage, even looking at it throws; the pets then last until the page is closed)
const storage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export function createPets({ S, say, sayOnce, pick, floor, eye, free, driving, changed, store = storage() }) {
  let mine = store ? readPets(store) : [], bodies = new Map(), held = null, landed = true;
  const at = new THREE.Vector3(), text = (list, p) => pick(list).replaceAll('{n}', p.nick), save = () => { if (store) writePets(store, mine); changed(); };
  const cr = () => S.world?.creatures, ofPet = (p) => bodies.get(p);
  function near(r, test) { let best = null, d = r; for (const c of cr()?.list ?? []) { if (!c.alive || !c.obj || !test(c)) continue; const q = Math.hypot(c.obj.position.x - S.pos.x, c.obj.position.z - S.pos.z); if (q < d) { d = q; best = c; } } return best; }
  const reachable = () => driving() || held ? null : near(2.6, (c) => c.young);
  const downAt = () => { for (let k = 0; k < 9; k++) { const a = S.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.7, x = S.pos.x - Math.sin(a) * 1.4, z = S.pos.z - Math.cos(a) * 1.4; if (free(x, z)) return [x, z]; } return [S.pos.x, S.pos.z]; };

  // E at a young one: a wild one is taken along, one's own is picked up again
  function use() {
    const c = reachable(); if (!c) return false;
    if (c.pet) { held = c.pet; say(text(UP, held), 5); changed(); return true; }
    if (mine.length >= MOST) { say(FULL, 5); return true; }
    if (!cr().kidnap(c)) return false;
    const left = NICK.filter((n) => !mine.some((p) => p.nick === n)); c.pet.nick = pick(left); c.pet.from = S.spec.name ?? null; c.name = c.pet.nick;
    mine.push(c.pet); bodies.set(c.pet, c); held = c.pet; say(text(TAKEN, held), 6); S.events.push({ type: 'kidnap', name: held.nick, species: held.name }); save(); return true;
  }
  function drop() {
    if (!held) return false; const c = ofPet(held), p = held; held = null;
    if (c) { const [x, z] = downAt(); cr().hold(c, null, S.yaw + Math.PI, x, z); } say(text(DOWN, p), 5); changed(); return true;
  }
  return {
    get count() { return mine.length; }, use, drop, names: () => mine.map((p) => p.nick + (p === held ? ' (under your arm)' : '')).join(', '),
    list: () => mine.map((p) => ({ name: p.nick, species: p.name, from: p.from ?? null, held: p === held })),
    hint() { const c = reachable(); return held ? null : c ? c.pet ? `E: pick up ${c.pet.nick}` : 'E: kidnap the baby' : null; },
    // a new world: they get out once the visitor stands on it
    arrive() { bodies = new Map(); held = null; landed = false; },
    update(camera) {
      if (!cr() || !S.active) return;
      if (!landed && S.grounded && !S.glide && !S.incoming) {
        landed = true; mine.forEach((p, i) => { const a = S.yaw + 2.4 + i * 0.5; let x = S.pos.x - Math.sin(a) * 2.4, z = S.pos.z - Math.cos(a) * 2.4; if (!free(x, z)) [x, z] = [S.pos.x, S.pos.z]; const c = cr().adopt(p, x, z, i); c.name = p.nick; bodies.set(p, c); });
        if (mine.length) sayOnce('pets', text(ALONG, pick(mine)), 5, 60);
      }
      for (const p of [...mine]) {
        const c = ofPet(p); if (!c) continue;
        if (!c.alive) { mine = mine.filter((q) => q !== p); bodies.delete(p); if (held === p) held = null; say(text(LOST, p), 6); save(); continue; }
        const away = driving() || !!S.lift || S.dive > 0.05; c.obj.visible = c.sp.ready && !away;      // buckled in, or holding its breath inside the suit
        if (p === held) { at.set(-0.42, -0.5 - 0.3 * c.height, -0.95).applyQuaternion(camera.quaternion).add(camera.position); cr().hold(c, at, S.yaw + Math.PI - 0.9); }
      }
    },
  };
}
