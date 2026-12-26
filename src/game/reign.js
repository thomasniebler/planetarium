// Conquest and courtship on the ground: brings the rules and the words (empire.js) together with what one sees (reign-view.js)
// and with the people of the world one stands on. surface.js asks it what E would do, tells it who was shot and that time passes.
import { createSiege, HOLD_R, WORDS, FOLK, SHAPES, COURT, GOD, GIFTS } from './empire.js';
import { createReignView } from './reign-view.js';
import { genome } from '../surface/creature-plans.js';
import { PEOPLE_IDS } from '../surface/peoples.js';

const any = (a) => a[Math.floor(Math.random() * a.length)], fill = (t, o) => t.replace(/\{(\w)\}/g, (m, k) => o[k] ?? m);
const NEAR = 4.5, CLOSE = 9, CURTAIN = 6.5;
const planOf = (id) => ({ lantern: 'person' })[id] ?? (PEOPLE_IDS.includes(id) ? id : 'person');

// what a demigod is made of: one of their parent's people, larger, and dressed for the occasion
export function godGenome(g) {
  const q = genome({ seed: g.seed % 100000, kind: 'terran', g: 9.81, pressureBar: 1, colors: { ground: [0.3, 0.4, 0.2], ground2: [0.4, 0.35, 0.3] } }, 0, planOf(g.folk));
  return { ...q, colours: { ...q.colours, cloth: [0.72, 0.66, 0.52], show: [0.9, 0.5, 0.06], iris: [0.95, 0.65, 0.05] } };
}

// empire: empire.js. host: S, scene, low, shadows, H(x, z), free(x, z), ship, say(text, s), quiet(): has the last text been read, puff, bolted(p), event, changed(),
// driving(), met(name): have they been talked to, people(), curtain(on, text), gauge(what or null), sfx
export function createReign({ empire, host }) {
  const { S, say } = host, view = createReignView(host); let siege = null, tryst = null, suit = null, gods = new Map(), nth = 0, landed = false, news = [], decree = 0, wait = 0;
  const key = () => `${S.spec.host || 'Sun'}/${S.spec.name}`, name = () => S.spec.name, list = () => S.world?.creatures?.list ?? [], mine = () => empire.own(key()), wise = () => list().filter((c) => c.kind === 'wise' && c.alive);
  const dist = (c, p = S.pos) => Math.hypot(c.obj.position.x - p.x, c.obj.position.z - p.z), nearest = (l, r) => l.filter((c) => dist(c) < r).sort((a, b) => dist(a) - dist(b))[0] ?? null;
  const godNear = (r = NEAR) => nearest([...gods.values()].filter((c) => c.obj.visible), r), words = (id) => FOLK[id] ?? FOLK.lantern, folk = () => host.people(), event = (type, o) => host.event({ type, ...o });
  // a free spot at d metres from p, beginning in the direction a
  function spot(p, d, a) { for (let k = 0; k < 16; k++) { const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4, x = p.x + Math.sin(b) * d, z = p.z + Math.cos(b) * d; if (host.free(x, z)) return [x, z]; } return null; }
  const facing = (x, z) => Math.atan2(S.pos.x - x, S.pos.z - z);
  function standard(grown) { const a = Math.atan2(S.pos.x - host.ship.position.x, S.pos.z - host.ship.position.z), at = spot(host.ship.position, 11, a + 0.7); if (at) view.plant(...at, facing(...at) + 0.6, grown); }
  function statue(grown) { const at = grown ? spot(host.ship.position, 21, Math.atan2(S.pos.x - host.ship.position.x, S.pos.z - host.ship.position.z) + Math.PI - 0.6) : spot(S.pos, 12, S.yaw + Math.PI); if (at) view.raise(...at, facing(...at), grown); return !!at; }

  function enter(g, x, z, post = false) {
    const c = S.world.creatures.adopt({ genome: godGenome(g), name: 'Demigod', size: g.folk === 'pip' ? 1.8 : 1.28 }, x, z, 10 + nth++); c.sp.mat.emissive.setHex(0x2e1c06); c.god = g; c.name = g.name; c.talk = g.seed % 9; c.speak = 0; c.kind = 'god'; c.young = false; c.nth = gods.size; c.post = post;
    c.obj.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = !!host.shadows; }); view.crown(c); gods.set(g, c); return c;
  }
  function win() {
    const at = view.flag.clone(), people = siege.people ? folk()?.id ?? null : null; siege = null; view.circle(null); host.gauge(null); for (const c of wise()) { c.cause = null; c.won = false; }
    if (!empire.take(key(), people)) return; for (let k = 0; k < 3; k++) { at.y += 1.6; host.puff(at, [0xffd23f, 0xff4fa3, 0x45c8ff, 0x9b5cff, 0xffffff], host.low ? 40 : 130, 7 - k, 5, 1.3); } host.sfx.found(true);
    say(`${fill(people ? words(people).treaty : any(WORDS.wonEmpty), { w: name() })} Rank: ${empire.rank}.`, 9); event('conquest', { what: 'won', people, worlds: empire.count, rank: empire.rank }); host.changed();
  }
  function lose(text) { if (!siege) return; siege = null; view.strike(); view.circle(null); host.gauge(null); for (const c of wise()) { c.cause = null; c.won = false; } if (text) say(text, 6); event('conquest', { what: 'lost' }); host.changed(); }

  // ---- U: plant the flag; on a world of one's own: rule
  function conquer() {
    if (!S.active || tryst || S.glide || S.lift || S.woken || S.fall > 0) return false; if (host.driving()) { say('An emperor gets out of the car for this.', 3); return false; }
    if (empire.away) { say(WORDS.elsewhere, 6); return false; } if (key() === 'Sun/Earth') { say(any(WORDS.earth), 8); return false; }
    if (siege) { say(siege.people ? 'The flag is up. Talk to whoever objects (E), and stay inside the ring.' : 'The flag is up. Stay inside the ring.', 4); return false; } if (S.swimming) { say('The flag floats away. You swim after it. Not your best invasion.', 4); return false; }
    if (mine()) return rule();
    const at = spot(S.pos, 5, S.yaw + Math.PI + 0.3) ?? spot(S.pos, 2.4, S.yaw + Math.PI); if (!at) { say('No room for a flag here.', 3); return false; }
    empire.raiding = false; view.plant(...at, S.yaw + 1.1); const near = wise().filter((c) => dist(c) < 75).sort((a, b) => dist(a) - dist(b)).slice(0, 5); siege = createSiege(near.length > 0);
    near.forEach((c, i) => { const a = i / near.length * 6.28 + 0.4; c.cause = { x: at[0] + Math.sin(a) * 3.2, z: at[1] + Math.cos(a) * 3.2 }; c.won = false; c.pleas = 0; });
    say(any(siege.people ? WORDS.begin : WORDS.empty), 6); event('conquest', { what: 'start', people: siege.people ? folk()?.id ?? null : null }); host.changed(); return true;
  }
  function rule() {
    if (wait > 0) return false; wait = 1.5; if (!empire.world(key()).statue) { if (!statue(false)) { say('No room for a statue here. A few steps further on, perhaps.', 4); return false; } empire.statue(key()); say(any(WORDS.statue), 7); event('decree', { what: 'statue' }); host.sfx.bump(); return true; }
    say(WORDS.decrees[decree++ % WORDS.decrees.length], 7); event('decree', { what: 'word' }); for (const c of wise()) if (dist(c) < 20) c.speak = 3; return true;
  }
  // E during the siege: whoever objects is talked round, the second time
  const objector = () => siege && nearest(wise().filter((c) => c.cause && !c.won), NEAR);
  function sway(c, by = null) {
    if (!by && wait > 0) return true; wait = 1.1; c.speak = 4; const w = words(folk().id); c.pleas = (c.pleas ?? 0) + 1;
    if (c.pleas < 2 && !by) { say(`${c.name}: ${any(w.against)}`, 5); return true; } c.won = true; host.puff(c.obj.position.clone().setY(c.obj.position.y + 1.8), [0xffd23f, 0xffffff], 30, 1.6, 2, 0.8); say(`${by ? `${by.name} smiles. ` : ''}${c.name}: ${any(w.yields)}`, 5); return true;
  }

  // ---- L: like Zeus, except that one asks
  const suitor = () => (suit && S.t - suit.at < 60 && suit.c.alive && dist(suit.c) < NEAR + 1.5 ? suit.c : nearest(wise(), NEAR));      // (in a crowd one goes on with the same person)
  function court() {
    if (!S.active || tryst || siege || S.woken || S.glide || S.lift || host.driving()) return false; const c = suitor(); if (!c) { say('Nobody is near enough for that. Olympus was built on short distances.', 4); return false; } if (wait > 0) return false; wait = 1.2;
    const t = (l) => fill(any(l), { n: c.name }); c.speak = 5; if (empire.refused(key(), c.name)) { say(t(COURT.again), 5); return false; } if (S.mind?.stance === 'apart' || S.world.creatures.wild) { say(t(COURT.afraid), 5); return false; }
    if (!host.met(c.name)) { say(t(COURT.early), 6); return false; } if (empire.expecting) { say(COURT.expecting, 4); return false; } if (!empire.room()) { say(COURT.full, 6); return false; }
    if (suit?.c !== c || S.t - suit.at > 60) { const s = any(SHAPES); suit = { c, at: S.t }; host.puff(S.pos.clone().setY(S.pos.y + 2.4), s.colours, host.low ? 50 : 160, 2.6, 4, 0.7); say(`${s.line} ${t(COURT.react)}`, 9); event('court', { what: s.as, name: c.name }); return true; }
    suit = null; if (Math.random() < 0.28) { empire.refuse(key(), c.name); say(t(COURT.no), 8); event('court', { what: 'no', name: c.name }); return true; }
    say(t(COURT.yes) + (mine() ? COURT.ruler : ''), 4); event('court', { what: 'yes', name: c.name }); tryst = { c, t: -2.6 }; S.keys.clear(); S.goal = S.ctrl = null; return true;
  }
  function weather(dt) {
    const y = tryst, was = y.t; y.t += dt; S.keys.clear(); S.goal = S.ctrl = null; S.vel.x = S.vel.z = 0;
    if (was < -0.4 && y.t >= -0.4) { view.bolt(y.c.obj.position.clone().lerp(S.pos, 0.5)); host.sfx.bump(); } if (was < 0 && y.t >= 0) host.curtain(true, any(COURT.curtain));
    if (y.t < CURTAIN) return; tryst = null; host.curtain(false); empire.expect(folk()?.id ?? 'lantern', y.c.name, key()); news.push([fill(any(COURT.after), { n: y.c.name }), 6], [any(COURT.ache), 6]); host.changed();
  }
  function born(g) {
    const at = spot(S.pos, 3, S.yaw + Math.PI) ?? [S.pos.x, S.pos.z], c = enter(g, ...at); view.bolt(c.obj.position); host.puff(c.obj.position.clone().setY(c.obj.position.y + 1.2), [0xffd23f, 0xbfe0ff, 0xffffff, 0xff7ad9], host.low ? 60 : 200, 5, 4, 1); host.sfx.found(true); c.speak = 6;
    say(fill(COURT.born, { g: g.name, p: g.parent, f: GIFTS[g.gift].name, d: GIFTS[g.gift].does }), 11); event('demigod', { what: 'born', name: g.name, parent: g.parent, gift: g.gift }); host.changed();
  }
  // E at a demigod: on a world of one's own they take it over, or come along again; elsewhere they chat
  function talk(c) {
    const g = c.god, w = name(); c.speak = 5;
    if (g.rules) { if (empire.recall(g)) { c.post = false; say(fill(any(GOD.back), { g: g.name, w }), 6); event('demigod', { what: 'follow', name: g.name }); } else say(fill(GOD.cabin, { g: g.name }), 5); }
    else if (empire.appoint(g, key())) { c.post = true; c.home.set(c.obj.position.x, c.obj.position.z); c.goal = null; say(fill(any(GOD.rules), { g: g.name, w }), 7); event('demigod', { what: 'rule', name: g.name }); } else say(`${g.name}: ${any(GOD.talk)}`, 6);
    host.changed(); return true;
  }
  const spoken = () => { const g = godNear(3.4), o = g && nearest(wise(), 4.5); return g && !(o && dist(o) < dist(g)) ? g : null; };      // (they are always about: whoever else is nearer comes first)
  let struck = 0;
  function protect(dt) {        // the thunderers look after their parent
    if ((struck -= dt) > 0) return; const c = [...gods.values()].find((q) => q.god.gift === 'thunder' && q.obj.visible && dist(q) < 40); if (!c) return; const foe = nearest(list().filter((q) => q.rage > 0 && q.alive), 26); if (!foe) return;
    struck = 7; S.world.creatures.soothe(foe, 22); c.speak = 3; view.bolt(foe.obj.position); host.bolted(foe.obj.position); say(fill(any(GOD.bolt), { g: c.god.name, c: foe.name ?? foe.sp.name }), 5);
  }

  const api = {
    view, conquer, court, solids: view.solids, get busy() { return !!tryst; }, get siege() { return siege; }, get gods() { return [...gods.values()]; }, mine, leap: () => (godNear(12) && [...gods.values()].some((c) => c.god.gift === 'wings' && dist(c) < 25) ? Math.SQRT2 : 1),
    // out of the ship: the standard stands beside it (nobody admits to having moved it), and the family is there
    arrive() {
      api.clear(); if (!mine()) return; standard(true); if (empire.world(key()).statue) statue(true); const n = empire.tribute(key()), id = empire.world(key()).folk;
      if (n) news.push([fill(WORDS.tribute, { t: id ? fill(words(id).tribute, { n }) : `${n} pebbles, unasked and unwrapped` }), 7]);
    },
    clear() { siege = tryst = suit = null; news = []; gods = new Map(); nth = 0; landed = false; host.gauge(null); host.curtain(false); view.clear(); },
    // carried back to the ship, by whoever hunts here or for want of air: that was it, however near the flag stands
    caught() { if (!siege) return; lose(null); news.push([WORDS.caught, 6]); },
    // up and away: an unfinished conquest is none
    leave() { if (siege) lose(null); api.clear(); },
    get pleading() { return !!siege && !S.world.creatures.wild && !host.driving() && !!objector(); }, plead: () => api.pleading && sway(objector()),
    use() { const g = spoken(); return g ? talk(g) : false; },
    hint() { const g = spoken(); if (g) return g.god.rules ? `E: take ${g.god.name} along` : mine() && !empire.ruler(key()).length ? `E: let ${g.god.name} rule` : `E: talk to ${g.god.name}`; return null; },
    // which buttons make sense: { conquer: 'Conquer' | 'Decree' | null, court }
    get can() { const eager = empire.raiding, c = !siege && !tryst && !host.driving() && suitor(); return { eager, conquer: siege || tryst || host.driving() || key() === 'Sun/Earth' ? null : mine() ? 'Decree' : 'Conquer', court: !c ? null : suit?.c === c && S.t - suit.at < 60 ? 'Ask' : 'Flirt' }; },
    get panel() { const w = mine() && empire.world(key()), g = w && empire.ruler(key())[0]; return w ? `Yours: ${empire.rank}${g ? `, ruled by ${g.name}` : ''}` : null; },
    shot(c) { if (siege) { siege.martyr(); news.push([WORDS.martyr, 5]); } const how = empire.shot(key()); if (!how) return; if (how === 'revolt') { view.clear(); for (const g of gods.values()) view.crown(g); news.push([fill(any(WORDS.revolt), { w: name() }), 8]); event('conquest', { what: 'revolt' }); host.changed(); } else news.push([how === 'held' ? fill(WORDS.held, { g: empire.ruler(key())[0].name }) : any(WORDS.anger), 5]); if (suit?.c === c) suit = null; },
    carry(M, Q) { view.carry(M, Q); }, struck: (p) => view.bolt(p),
    update(dt, t) {
      wait = Math.max(0, wait - dt); view.update(dt, t, S.spec.pressureBar); if (!S.world?.creatures) return; const still = S.glide || S.lift || S.woken || S.incoming || S.fall > 0;
      if (!landed && !still && S.grounded) { landed = true; const l = empire.along(); l.forEach((g, i) => { const at = spot(S.pos, 3.5, S.yaw + 1.9 + i * 0.6) ?? [S.pos.x, S.pos.z]; enter(g, ...at); }); if (l.length) news.push([fill(any(GOD.along), { g: any(l).name }), 5]); if (mine()) for (const g of empire.ruler(key())) { const at = spot(host.ship.position, 15, S.yaw + 0.4); if (at) enter(g, ...at, true); } }
      const out = host.driving() || !!S.lift || S.dive > 0.05; for (const c of gods.values()) if (!c.post) c.obj.visible = c.sp.ready && !out;
      if (tryst) { weather(dt); return; } if (landed) protect(dt);
      if (landed && !still && !host.driving() && !siege && !news.length && host.quiet()) { const g = empire.wait(dt); if (g) born(g); }
      if (siege) {
        const f = view.flag, stands = wise().filter((c) => c.cause && !c.won && Math.hypot(c.obj.position.x - f.x, c.obj.position.z - f.z) < CLOSE), inside = !S.woken && Math.hypot(S.pos.x - f.x, S.pos.z - f.z) < HOLD_R && !host.driving(), charm = [...gods.values()].find((c) => c.god.gift === 'charm' && c.obj.visible) ?? [...gods.values()].find((c) => c.obj.visible);
        if (charm && stands.length && (siege.charm = (siege.charm ?? 0) + dt) > (charm.god.gift === 'charm' ? 4 : 11)) { siege.charm = 0; sway(stands[0], charm); }
        const end = siege.step(dt, { inside, objectors: stands.length }); view.circle(siege.progress); host.gauge({ share: siege.progress, text: siege.leaving !== null ? `Back to the flag: ${Math.ceil(siege.leaving)} s` : stands.length ? `${stands.length} object${stands.length === 1 ? 's' : ''}. Talk to them` : siege.people ? 'Nobody objects. Hold the ring' : 'Nobody lives here. Hold the ring' });
        if (siege.leaving !== null && !siege.told) { siege.told = true; say(WORDS.leaving, 4); } if (siege.leaving === null) siege.told = false; if (end === 'won') win(); else if (end === 'lost') lose(any(WORDS.lost));
      }
      if (news.length && host.quiet()) say(...news.shift());
    },
  };
  return api;
}
