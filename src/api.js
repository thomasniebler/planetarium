import { research } from './solar/research-client.js';

// window.planetarium: a small control API for scripts, tests and (later) agents or other players.
// Everything going in and out is plain JSON – names, numbers, strings – so the same calls and the
// same events can later travel over a network unchanged (multiplayer: one player's events are
// another player's commands).
//
//   planetarium.where()            → { mode, system, near, altKm, speedKmS, onSurface, nearby, carrying, tally, missions, can }
//                                    on a city world also architecture: { style, roof, tall (height against a world of Earth's gravity), words }, invented
//   planetarium.goTo('Vega')       → the camera flies to a star, galaxy or body (as the "Go to" list)
//   planetarium.ship(true)         → board the ship (in a star system: its local drive)
//   planetarium.aim('Mars')        → in a star system: turn the nose towards a body
//   planetarium.flyTo('Mars')      → aim and full throttle; the drive slows down near the ground
//   planetarium.land('Mars')       → the same, and the promise resolves on landing ({ body })
//   planetarium.travel('Proxima Centauri') → from anywhere to anywhere, without a cut; resolves on arrival ({ name })
//   planetarium.visit('Sloan Great Wall') → all the way down: to a planet of that star, or of a star in that nebula, cluster or galaxy (invented where none is known),
//                                    or to one of the small bodies: 'Belt rock 5', 'Kuiper object 77', 'Comet 12', 'AU Mic rock 7000';
//                                    resolves on its own landing ({ body, system }), fails when somebody steers away or lands elsewhere. Stars inside other galaxies have names that are addresses: 'M31 C3.0.1f.2'
//   planetarium.pick(x, y)         → what the dot at that place of the window is (CSS pixels): { name, kind, distLy, about } or null; the name works in travel and visit
//   planetarium.byHand(true)       → land the ship yourself: possible once the ship heads for a landing site (some kilometres up); from about 130 m on it is yours. false: back to the autopilot
//   planetarium.steer({ x, y, thrust, turn, seconds }) → then: lean right / forwards (-1..1), engine (0..1); { auto: true, seconds: 60 } lets a few lines of code do it.
//                                    where().lander has { heightM, sinkMs, driftMs, fuel (0..1), offM, thrust, bumps } meanwhile, where().landings the best so far on every world
//                                    In the free flight of the ship: x to the right, y nose up, turn 1 or -1 rolls (throttle(v) sets the speed).
//   planetarium.lowFlight(true, { holdM: 60 }) → fly close above the ground like an aeroplane (below about 1400 m, or as soon as the ship gets there), here 60 m above every hill;
//                                    lowFlight(true, { body: 'Mars', lat: -9, lon: -70, headingDeg: 90, heightM: 300 }) starts there at once (Earth, Mars and the other mapped worlds; day: true puts the clock forward to daylight);
//                                    lowFlight(false) ends it, lowFlight() tells { heightM, speedMs, topMs, followM, climb, bank, pullUp, metres } (also in where().lowFlight), or null.
//                                    throttle(1) and steer({ x, y, turn, seconds }) fly: x right, y up (-1..1), turn 1 or -1 a roll. land('Mars') goes down. Events: lowflight { on, body }
//   planetarium.expedition(true)   → sets out into the unknown from an orbit round the Earth (or goes on with a trip that was put aside); then fly and land as always,
//                                    act('scan') looks for finds, which are in where().nearby from then on ('find', 'ruin'): walkTo('find'), act('use'). Near the ship they are
//                                    stowed and the air is refilled; land on the Earth to cash in: land('Earth') then goes to Würzburg, where the finds are on show ('exhibit' in where().nearby, act('use') reads the plate). expedition(false) gives up, expedition('tank' | 'fuel' | 'bag' | 'scanner') buys equipment at home
//   planetarium.expedition()       → { on, paused, points, total, rank, trips, tasks, gear }, on a trip also { fuel, fuelMax, homeCost, aboard, worlds }, on foot { oxygenS, bag, world }
//   planetarium.act('conquer')     → on foot, on any world but the Earth: plants a flag (invented). Stay within 14 m of it until the ring is full; where somebody lives they
//                                    come and object: walkTo('sage'), act('use') twice each. On a world of one's own: a decree, the same as act('decree')
//   planetarium.act('court')       → next to somebody of a city world one has greeted: flirts, once more asks. A yes may lead to a demigod (where().nearby: 'demigod'),
//                                    who comes along, or rules a world of one's own after act('use') there
//   planetarium.empire()           → { rank, worlds: [{ key, star, name, since, tribute, statue, ruler }], demigods: [{ name, parent, gift, does, rules }], expecting } (also in where().empire);
//                                    empire(true) opens its sheet, false closes it. Events: conquest (what: start, won, lost, revolt), decree, court (what: a disguise, yes, no), demigod (what: born, rule, follow)
//   planetarium.spaceport()        → on a city world: { name, room, distM, bearingDeg, departures: [{ name, ly }], can } of the spaceport of this borough (also in where().spaceport), else null.
//                                    room: 'hall', 'bar', 'passports', 'gallery' or null; walkTo('spaceport') goes to its door, act('use') does what "can" says. The stars are real, the port is invented
//   planetarium.spaceport(true)    → to its door; from elsewhere in space the ship flies to the nearest city world whose people do not hunt strangers, and lands there
//   planetarium.spaceport('Sirius') → inside it, or on its paved ground: the ship takes off for that star and lands there. Events: spaceport { what: room, drink, board, passport, depart, …, name, room, to }
//   planetarium.gravity()          → { ms2, g, sources: [{ name, ms2, share }], tidalMs2 }: the gravity acting here
//   planetarium.stop()             → engines off
//   planetarium.fire()             → the laser, straight ahead
//                                    where().guide: the hint on the page for the idea or first expedition under way { idea, step, of, text, distM }, or null
//   planetarium.walk({ forward, right, turn, dive, jump, seconds }) → on a surface: walk for a while (dive: 1 down in water, -1 up)
//   planetarium.walkTo('ship')     → on a surface: walk to a thing from where().nearby (an id or a kind: ship, crate, sage, alien, person, animal; in a city world also market, seller, passer-by).
//                                    act('use') next to a seller or a passer-by talks to them: event talk { who: 'seller' | 'passer-by', name: what they sell }
//   planetarium.act('shoot' | 'use' | 'takeoff') → on a surface: the same as the keys
//   planetarium.act('board' | 'getout' | 'callrover' | 'view' | 'lights' | 'upright') → the rover: get in (stand next to it), get out, call it, …
//   planetarium.act('ram')        → in the rover, around Würzburg and in city worlds: full throttle at the nearest car (where().nearby lists them as 'car'); it flies, nobody is hurt.
//                                    Every hit comes as an event { type: 'rammed', car, speedKmh }
//   planetarium.act('object')     → object to the last speeding fine from Mars while its letter is open; fines so far: where().rover.fines
//   planetarium.craft('halcyon')  → which ship one flies and lands with: 'kestrel', 'halcyon' (both invented) or 'rocket'; craft() tells { kind, all }
//   planetarium.race('canyon')    → a course through gates of light, against the clock: 'canyon' (Mars) or 'main' (Würzburg); false ends it, race() tells { now (gate, total, aheadM, left and rise: radians to the next gate), best, all }.
//                                    Events: race { what: start, pass, miss, flash, end, result; course, gate, timeS, missed }
//   planetarium.act('callship')   → on the ground, far from the ship: it comes and lands close by; where().at has your place (lat, lon) and the way to the ship
//   planetarium.act('lift')       → on a city world: the lift beside a landmark, up or down; down by a canal: the rescue that brings you up again
//   planetarium.drive({ throttle, steer, brake, handbrake, boost, seconds }) → in the rover: pedals and wheel for a while (steer 1 = right)
//   planetarium.drive({ x, z })    → in the rover: it drives there by itself (metres east and south of the ship); its state is in where().rover
//   planetarium.standAt(28, 86.9) → on foot anywhere on the Earth (degrees north and east); false if that is no such place
//                                    standAt(18.4, 77.5, 'Mars') → the same on Mars (here Jezero crater, on measured heights)
//                                    standAt(0.67, 23.47, 'Moon') → on any world with real maps (see src/solar/worlds.js); its shape between the measured points is made up
//                                    standAt('Lohr'), 'Marktheidenfeld' or 'Wertheim': above that town. Between them and Würzburg where().at has the town you are in and
//                                    towns: [{ name, distM, bearingDeg, x, z }], in a straight line (drive({ x, z }) goes there, but knows no roads)
//   await planetarium.rollUp(true) → Würzburg rolls up into a tube round you (invented, on the measured town), 4.6 km once round, with the river closed into a ring;
//                                    from anywhere: goes there first. true once it has begun, about 15 s later it is closed; rollUp(false) lays it flat again, without an
//                                    argument: the other of the two. where().tube has { on, closed, share (0..1), possible }, or null when not on the ground
//   planetarium.map(3000)         → the map in the corner on the ground: metres from its middle to the rim (nearest of 200, 800, 3000, 10000); map() is the next scale,
//                                    map(false) and map(true) hide and show it; where().map has { radiusM }, or null without a map
//   planetarium.findLife()         → the camera flies to the nearest star with aliens or a city world: { star, distLy, worlds }
//   planetarium.eclipse('Luxor 2027') → chase the Moon's shadow from space: a name from the list, a date ('2045-08-12': the eclipse next to it) or 'next'
//   planetarium.eclipse('stand' | 'space' | 'glass' | 'fast' | false) → stand in its way, back to space, telescope, 20 times faster, end
//   planetarium.eclipse()          → { name, date, greatest, total, shadow: { lat, lon, widthKm, kmh, headingDeg }, here: { covered, totality, inS, seconds, standingStill } } or null
//   await planetarium.mountains() → on foot below the highest mountain near by, on the world you are on or close to (else the Grossglockner); true if there is one.
//                                    where().at then has heightM and the nearest summit: { name, invented, heightM, distM, bearingDeg, x, z } (drive({ x, z }) goes there)
//   planetarium.goTo('Starman')    → the Tesla Roadster on its real orbit (travel, aim and fire work too); there is also a teapot
//   planetarium.music(true)        → sound and music on (a browser lets it be heard only after the visitor has tapped or pressed something); music(false): only the music off;
//                                    music('next') the next piece, music({ volume: 0.5 }); music() tells { on, volume, station, stations, playing: { where: space or radio, title, by, licence } }
//   planetarium.radio('next')      → the station of the rover's radio (or its id from music().stations); radio() tells the id, null: no such station. Events: music (title, by, station)
//   planetarium.oops()             → deletes the Sun; oops(false) puts it back, without an argument: the other of the two
//   planetarium.sunLife(7.5)       → the Sun 7.5 billion years old (4.57 is today), after a published table: { age, mass, radius, radiusAU, luminosity, tempK, hz, phase, earth };
//                                    null outside the table. sunLife(true) opens the timeline, sunLife(false) goes back to today, sunLife() only tells
//   planetarium.revenge()          → Pluto comes back with Jupiter's mass and flies at the Earth (invented)
//   planetarium.glass(true)        → zoom into a glass of wine on the old bridge in Würzburg, through molecules and atoms, until the galaxies come out at the other end and lead back
//                                    to the same glass (the sizes are true, the shortcut is invented). glass() tells { depth, of, round, held, stage, sight, scale }, null: not on; glass('hold'),
//                                    glass('go'); glass(12): to that depth, within the part one is in; glass(false) gets out. Events: glass (on, sight)
//   planetarium.pizza()            → take a pizza to somebody hovering at the black hole (invented; the three clocks are computed). From anywhere: the ship flies to the
//                                    pizzeria first. Then throttle(1), and throttle(0) in time; where().pizza has { phase, customer, radii, distance (in Schwarzschild
//                                    radii), speedC, minutes: { pizzeria, courier, customer }, bill }. pizza(false) cancels
//   planetarium.photon(true)       → you are a particle of light: a random walk out of the Sun, straight to the Earth, into an eye on the old bridge in Würzburg (or a number: always the same walk).
//                                    photon('push' | 'skip' | 'back' | 'real' | 'again' | 'stay'): push outwards, skip ahead, look back or ahead, real time on or off, once more, get off in Würzburg; photon(false) ends it.
//                                    photon() tells { act: sun, space, air, ground, eye or end, seed, pushes, radius, years, seconds, ofSeconds, kmToGo, realTime } (also in where().photon), or null
//   await planetarium.parallel(2)  → on board, among the planets: into a neighbouring Solar system where Jupiter has weighed something else for a year
//                                    (invented; w = -1, 1, 2 or 3); resolves to where().universe: { w, name, massFactor, since, fell, left }. Rejects if the body the ship
//                                    is at does not exist there, unless { elsewhere: true } is given
//   await planetarium.slowLight(true) → light at 30 km/h in Würzburg, on foot (the limit is invented, aberration, Doppler colours and clocks are computed); false ends it.
//                                    slowLight() tells { speedKmh, beta, gamma, ownS, townS, flashBehindM, caught } or null (also in where().slowLight). walk({ forward: 1, run: true,
//                                    seconds: 12 }) gets close to the speed of light, act('flash') sends out a flash. Events: slowlight { on }, slowflash, slowlight-camera, slowlight-caught { ownS, townS, kmh }
//   planetarium.terraform(1000)    → Mars, made habitable (invented, on the measured heights): on the way to that year (0: today, up to 1000) within
//                                    { seconds } (0: at once). It shows from orbit and on foot; where().mars has { year, pressureBar, tempK, seaM, waterM, green, wet,
//                                    invented } or null for Mars as it is. Only in this browser. false if the map of Mars has not loaded
//   await planetarium.bench()      → what it is like on the bench at the end of time, or null if nobody sits there: { years, T (their logarithm), phase: run, over, dark or bang, lit, playing, seated, shining, stars, says }
//                                    (also in where().bench). bench(true) goes there from anywhere, bench(4.3e12) to that many years from now, bench('switch') presses the light switch,
//                                    'sit' / 'stand', 'hold' / 'go' (time), bench(false) goes home; where one was, everything has waited. Events: bench (what: sit, star with name, off, on, last, bang, again, leave)
//   await planetarium.aquarium()   → the aquarium for agents (invented; its inhabitants follow fixed rules, no language model), or null if nobody stands in front of it: { seed, kind: talk, mute or dice, round, rounds, playing,
//                                    speed, alive, everBorn, knocksAtTheShaft, touched, measures: { alive, words, respect, bond, gini, robs, habit }, words, following, says } (also in where().aquarium). aquarium(true) goes there,
//                                    aquarium({ seed: 7, kind: 'mute', round: 600, speed: 1.5 | 6 | 30 }) shows that run at that round (same seed and kind: always the same), 'hold' / 'go' (time), 'knock' on the glass, 'log': the
//                                    whole protocol, 'compare': three kinds with eight seeds each, worked out in a worker; aquarium(false) goes home. Events: aquarium (what: open, new, common with topic and word, glass, empty, end, compared, leave)
//   planetarium.rotationCurve('compare') → the chart of the Milky Way's orbital speeds with 16 measured ones (Eilers et al. 2019) and a halo fitted to them; true: the chart alone, false: hidden.
//                                    Always tells { shown, fit }; fit (null without the comparison): { bins, haloMass (times the model's own), rmsKmS: { visible, withHalo }, residualsKmS }. Changes nothing in the simulation
//   await planetarium.survey()     → the galaxies with measured redshifts: { south, maxZ, loaded, southern: waiting, ready or failed, sdss, sixdf: { all, shown } }.
//                                    survey({ south: false }): the Sloan survey alone, true: with the 6dF Galaxy Survey south of −25°; survey({ maxZ: 0.05 }): only up to that redshift (0.25: everything, with the quasars).
//                                    survey({ cone: { ra: 202, dec: -31, deg: 2 } }) adds galaxies: the southern ones shown within deg of that direction, nearest first, each with name, targetId, ra, dec, czKmS,
//                                    errKmS, redshift, quality, redshiftBy, image, template, frame, comovingMpc. Measured entries only. visit('6dFGS gJ033646.2-355957') or its number, '6dFGS 57653', goes there (its stars are invented)
//   planetarium.uncharted(true)    → invented galaxies where the surveys on this page have none (south of −25° and beyond 1,050 Mpc), false: without them (the default). Always tells { on, invented: true, start: the name of one to fly to,
//                                    galaxies, cells: how many are there now, most: cells at most, waiting: cells still to come, failed, bubble: the invented name of the void one is in }, while on also in where().uncharted.
//                                    Cells come as one flies. visit('Uncharted 1A…') lands in that galaxy and switches them on: a name is an address and always leads to the same one
//   planetarium.performance()      → how smoothly it runs here: { fps, medianMs, p95Ms, worstMs, pixels, graphics, … }; performance(true) shows it, (false) hides it
//   await planetarium.realities(true) → two realities in one sky: the planets as they are and, as ghosts, where they would be if Jupiter had 3 times its mass (invented).
//                                    Resolves when both years are worked out, on day 365: { day, days, date, magnify, body, separationKm, separationsKm, recipe, fell }. The running Solar system waits, untouched
//   await planetarium.realities({ day: 30, magnify: 100 }) → that day; only the displacement is drawn larger (1, 10, 100 or 1000), the km are always true. { factor: 1 } is the check: no difference.
//                                    realities() tells the same (also in where().realities), or null; realities(false) leaves, everything is as it was. Events: realities { on, day, magnify, body, separationKm }
//   await planetarium.silence(true) → a civilization falls silent (invented history, seed 2026, on the real stars within 12 light-years): opens paused at year 12 of its own clock.
//                                    { seed, year, view, playing, text, events, settlements, probes, hearing }, also in where().silence. The world waits; silence(false) leaves, date, camera and ship are as they were
//   await planetarium.silence({ year: 15.2, view: 'earth' }) → year 0 to 60; view 'source': what has happened, 'earth': only what Earth has received by then, in the answer as well; playing: true lets it run.
//                                    Same events as tools/civilizations.mjs 2026. Events: silence { on, year, view, playing, heard: the latest event of that view }
//   await planetarium.antisolar(true) → who can see the Earth cross the Sun: the measured stars in the band the point opposite the Sun runs through. Opens paused on the page's date.
//                                    { date, playing, antisolar: { ra, dec }, passing: stars near the point, star, counts: { all, shown }, pilot }, also in where().antisolar. A star: { id, name, ly, lon, lat, class: 'inside' or 'edge'
//                                    (uncertain), marginDeg, positions: the catalogue's epoch, closest: day of the closest passage in that year }. pilot: a real radio search, its limits, and here: is the point in its range
//   await planetarium.antisolar({ star: 'Wolf 359' }) → that star and its day; { date: '2026-07-30' }: that day, 1950 to 2100; { playing: true } lets the year run. antisolar(false) leaves. Events: antisolar { on, date, playing, star, passing }
//   planetarium.goHome()           → back, ship and planets exactly as they were; where().universe is null at home
//   planetarium.act('kidnap')      → next to a young animal: it is yours (where().pets), comes along to other worlds, and its herd is furious; 'putdown' sets it on its feet.
//                                    Whoever may attack has dangerous: true in where().nearby; 'interact' within 20 m of the Ikkar is a greeting and saves your skin
//   await planetarium.history('saur', 4700) → on board, among the planets: the Earth of another history (invented), at that age in millions of years (4540: today; without an age as close to today as there is something to see).
//                                    elder, purple, snow, saur, garden, last or home; resolves to where().history: { id, name, myr, forkMyr, stage, shared }. goHome() leads back
//   await planetarium.encounter('evidence') → two families of probes meet at Ross 248 and compare their memories (invented; or 'newest': the other rule for making one
//                                    memory of two); resolves to where().encounter: { year, step, seconds, rule, ancestor, policy, memories, fromOutside }.
//                                    encounter('newest', { seconds: 41 }) starts at that second of 53; encounter(false) closes it
//   await planetarium.collision('measured') → the Milky Way and Andromeda collide, and every particle pulls on every other one; true once both stand there (false: not on this
//                                    graphics card). 'headon': straight at us, 'fast': at 500 km/s (both invented). collision() tells { way, myr, apartLy, kmS, passes, mergedMyr, darkMatter, particles, stars,
//                                    energyError } (also in where().collision), collision('origin' | 'show', true or false) paints the stars by where they come from, shows the
//                                    dark matter; collision('dark', true) deletes it, false brings it back; collision(false) ends it, back to today
//   planetarium.billiards(true)    → planet billiards: the camera goes above the inner planets, and they can be dragged; billiards(false) ends it (what was thrown stays thrown)
//   planetarium.fling('Mars', { at: 'Earth', speed: 60 }) → while the Solar system is in view: throws a planet (with its moons) at another one, km/s, at most 250. null if it is too far for that speed (300 days).
//                                    Or { velocity: [x, y, z] }: km/s relative to the Sun, ecliptic axes. → { body, kmS, hits, inDays } (hits: what it will meet, or null), or null.
//                                    Bodies then touch at the size they are drawn at, and whoever throws is in a universe of their own until "Back to today"
//   planetarium.cat(true)          → a cat the size of a few planets (invented) sits down beside one and pushes it off the table: it loses nine tenths of its speed, and the Sun is "down"
//                                    (computed). cat('Saturn'): that one, or that one next; cat('no') forbids it, for what that is worth; cat('stroke'); cat(false) shoos her away.
//                                    cat() tells { act, seconds, body, no, fallen, takenKmS, leftKmS, fallDays, purring } or null; events: cat { what, body }
//   planetarium.minds()            → what the peoples of the city worlds (invented) remember of you, for every city world you have visited:
//                                    [{ world, visits, first, last, deeds, trust, fear, curiosity, stance, beliefs }]; kept in this browser, fades in 90 days
//   planetarium.forgetMe()         → they forget all of it
//   planetarium.join()             → be seen by, and see, others on the same world (asks the visitor first; so far only with a private link, ?live=…)
//   planetarium.leave()            → alone again
//   planetarium.players()          → { on, me, room, online, players: [{ name, doing, distM }], everyone: [{ name, mode, where: 'flying near Mars' }] }; players: on the same world, everyone: in the universe; near ones are in where().nearby too, so walkTo('visitor') works
//   planetarium.follow('Dusty Otter') → to somebody from that list: next to them on the ground, or to what they fly around or look at; between the stars: after them, until one steers
//   planetarium.invite()           → a link that leads to where you stand; null if others cannot come there
//   planetarium.emote('wave')      → a gesture: wave, hello, follow, look, tea, thanks, sorry, oops, bye (keys 1 to 9)
//   planetarium.say('hello')       → a line on the screen
//   planetarium.ideas()            → what the sheet "What can I do here?" offers: [{ id, title, text, kind }]
//   planetarium.ideas('pizza')     → starts one of them; whatever was going on ends, and the Solar system is as it stands today. false if there is no such idea
//   planetarium.backstage(true)    → behind the scenery (invented): through the tear in the painted sky at the edge of the universe into the workshop, on foot. false: out again;
//                                    backstage() tells { x, y, z (metres; the tear is at z = 0), headingDeg (0: into the hall), gravity, near, says }, or null (also in where().backstage). In there walk() and act('use') work.
//                                    travel('The Tear in the Sky') flies to the front of it. Events: backstage { what: enter, leave, gravity (g) }
//   planetarium.lever(0)           → in the workshop: the gravity lever, -1 to 3 times normal. It holds in there, for the real planets and for the galaxies, also after leaving; false elsewhere
//   planetarium.phobos(true)       → Phobos comes too close to Mars, is torn apart by its pull and becomes a ring; false puts it back. phobos() tells { act: in, heap or ring,
//                                    seconds, distanceKm, loose, bondsLeft, boulders }, or null (also in where().phobos). Events: phobos (what: start, heap, breaks with km, ring, done, failed)
//   planetarium.on('land', cb)     → events: phobos (as above), talk (body, who, name), tube (what: rolling, closed, flat, round: over the seam, shot with distM), collision (what: start, pass, merged, dark-matter-deleted, dark-matter-back, end), land (body, system; by hand also byHand: { grade: feather, good, rough or crash, points, sinkMs, driftMs, offM, fuel, bumps, record, first }), takeoff, jump, arrive, destroyed, supernova, mission, system, say, encounter (step, rule; step null: closed), oops, revenge, fling (as above), impact (body, into, kmS, left: share of the mass in the largest piece, pieces), photon (what: born, out, air, ground, eye, absorbed with years and pushes, closed), pizza (what: 'pickup' or 'delivered'; then customer, free, thrown, kilotons, pizzaC, minutes, complaint), universe (w, name; w 0: home), history (id, name, myr; id home: back), sunlife (age, or on: false), engulfed (body: a planet ends in the old Sun), fine, objection, summit (name, heightM, invented), lift (to: platform, plaza or rim), caught (by), expedition (what: start, site, find, stowed, air, faint, leak, tow, home, over; home has points, pay, finds, tasks, rank), kidnap (name, species), remark (a Lanterner said something: name, text, about, stance, ai: true if a language model wrote it),
//                                    visitors (online, name), room, came, left, emote (name, what)
export function createApi(adapter) {
  const listeners = new Map();
  const log = [];
  const emit = (type, data = {}) => {
    const ev = { type, t: Date.now(), ...data };
    log.push(ev); if (log.length > 200) log.shift();
    for (const cb of listeners.get(type) ?? []) try { cb(ev); } catch (e) { console.error(e); }
    for (const cb of listeners.get('*') ?? []) try { cb(ev); } catch (e) { console.error(e); }
  };
  const once = (type, test = () => true, timeoutMs = 120000, signal) => new Promise((resolve, reject) => {
    const cb = (ev) => { if (!test(ev)) return; off(); resolve(ev); };
    const timer = setTimeout(() => { off(); reject(new Error(`no ${type} within ${timeoutMs / 1000} s`)); }, timeoutMs);
    const off = () => { clearTimeout(timer); listeners.get(type)?.delete(cb); };
    signal?.addEventListener('abort', off, { once: true }); // no longer wanted: forget it, without an answer
    (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(cb);
  });
  const api = {
    version: 1,
    research,
    where: () => adapter.where(),
    goTo: (name) => adapter.goTo(String(name)),
    ship: (on = true) => adapter.ship(!!on),
    aim: (name) => adapter.aim(String(name)),
    flyTo(name) { const ok = adapter.aim(String(name)); if (ok) adapter.throttle(1); return ok; },
    async land(name, timeoutMs = 180000) {
      const no = adapter.noGround?.(String(name)); if (no) throw new Error(no);
      if (!api.flyTo(name)) throw new Error(`${name}: not a body in this star system (or not on board)`);
      return once('land', (ev) => ev.body === adapter.resolve(String(name)), timeoutMs);
    },
    async travel(name, timeoutMs = 600000) {
      const trip = adapter.travel(String(name)); // the journey's number: a later one must not answer for it
      if (!trip) throw new Error(`${name}: nothing to fly to`);
      let off;
      const interrupted = new Promise((_, reject) => { off = api.on('interrupted', (ev) => { if (ev.trip === trip) reject(new Error(`the journey to ${name} was interrupted`)); }); });
      const arrival = new AbortController();
      try { return await Promise.race([once('arrive', (ev) => ev.trip === trip, timeoutMs, arrival.signal), interrupted]); } finally { off(); arrival.abort(); }
    },
    async visit(name, timeoutMs = 600000) {
      const going = await adapter.visit(String(name));
      if (!going) throw new Error(going === null ? `no journey to ${name}: something else came first, or one still stands on the ground` : `${name}: nothing to land on`);
      // answered by its own landing only: another one, or whatever ends the journey, is a failure (as in travel)
      let off; const done = new AbortController(), ours = (ev) => (going.body ? ev.type === 'land' && ev.body === going.body && ev.system === going.system : ev.type === 'arrive' && ev.trip === going.trip);
      const lost = new Promise((_, reject) => { off = api.on('*', (ev) => {
        if (ev.type === 'interrupted' && ev.visit === going.id) reject(new Error(`the journey to ${name} was interrupted`));
        else if (ev.type === 'land' && !ours(ev)) reject(new Error(`the journey to ${name} ended on ${ev.body}`));
      }); });
      try { return await Promise.race([once(going.body ? 'land' : 'arrive', ours, timeoutMs, done.signal), lost]); } finally { off(); done.abort(); }
    },
    pick: (x, y) => adapter.pick(Number(x), Number(y)),
    byHand: (on = true) => adapter.byHand(!!on),
    steer: (how = {}) => adapter.steer({ ...(how?.auto && { auto: true }), ...Object.fromEntries(['x', 'y', 'thrust', 'turn', 'seconds'].filter((k) => Number.isFinite(how?.[k])).map((k) => [k, how[k]])) }),
    lowFlight: (on, how = {}) => adapter.lowFlight(on === undefined ? undefined : !!on, { holdM: how?.holdM > 0 ? Number(how.holdM) : null, day: !!how?.day, ...(how?.body && { body: String(how.body) }),
      ...Object.fromEntries(['lat', 'lon', 'headingDeg', 'heightM', 'throttle'].filter((k) => Number.isFinite(how?.[k])).map((k) => [k, how[k]])) }),
    spaceport: (what) => adapter.spaceport(what === true || (typeof what === 'string' && what) ? what : undefined),
    empire: (show) => adapter.empire(typeof show === 'boolean' ? show : undefined),
    expedition: (what) => adapter.expedition(typeof what === 'boolean' ? what : what === undefined ? undefined : String(what)),
    gravity: () => adapter.gravity(),
    throttle: (v) => adapter.throttle(Number(v)),
    stop: () => adapter.throttle(0),
    fire: () => adapter.fire(),
    walk: (move = {}) => adapter.walk(move),
    act: (what) => adapter.act(String(what)),
    craft: (kind) => adapter.craft(kind),
    race: (id) => adapter.race(typeof id === 'boolean' || id === undefined ? id : String(id)),
    walkTo: (what) => adapter.walkTo(String(what)),
    drive: (how = {}) => adapter.drive(how),
    standAt: (lat, lon, body) => adapter.standAt(lat, lon, body),
    map: (how) => adapter.map(typeof how === 'boolean' ? how : how > 0 ? Number(how) : null),
    findLife: () => adapter.findLife(),
    eclipse: (what) => adapter.eclipse(what),
    mountains: () => adapter.mountains(),
    rollUp: async (on) => adapter.rollUp(on === undefined ? undefined : !!on),
    performance: (on) => adapter.performance(on),
    music: (how) => adapter.music(how),
    radio: (id) => adapter.radio(id === undefined ? undefined : String(id)),
    oops: (on) => adapter.oops(on === undefined ? undefined : !!on),
    revenge: () => adapter.revenge(),
    slowLight: (on) => adapter.slowLight(on === undefined ? undefined : !!on),
    terraform: (year = 1000, how = {}) => adapter.terraform(Number(year), { seconds: how?.seconds >= 0 ? Number(how.seconds) : null }),
    bench: (what) => adapter.bench(what === undefined || typeof what === 'boolean' || typeof what === 'number' ? what : String(what)),
    aquarium: (what) => adapter.aquarium(what === undefined || typeof what === 'boolean' ? what : what && typeof what === 'object' ? { ...(what.seed !== undefined && { seed: Number(what.seed) }), ...(what.round !== undefined && { round: Number(what.round) }), ...(what.kind !== undefined && { kind: String(what.kind) }), ...(what.speed !== undefined && { speed: Number(what.speed) }) } : String(what)),
    pizza: (on = true) => adapter.pizza(!!on),
    photon: (what) => adapter.photon(['boolean', 'number', 'undefined'].includes(typeof what) ? what : String(what)),
    sunLife: (age) => adapter.sunLife(age),
    rotationCurve: (how) => adapter.rotationCurve(how === undefined || how === 'compare' ? how : !!how),
    backstage: (on) => adapter.backstage(on === undefined ? undefined : !!on),
    lever: (g) => adapter.lever(Number(g)),
    glass: (how) => adapter.glass(how),
    phobos: (on) => adapter.phobos(on === undefined ? undefined : !!on),
    collision: (way, on) => adapter.collision(way === undefined || way === false ? way : String(way), on === undefined ? undefined : !!on),
    cat: (what) => adapter.cat(what === undefined || typeof what === 'boolean' ? what : String(what)),
    billiards: (on) => adapter.billiards(on === undefined ? undefined : !!on),
    fling: (name, how) => adapter.fling(String(name), { ...(how?.at !== undefined && { at: String(how.at) }), ...(how?.speed !== undefined && { speed: Number(how.speed) }), ...(how?.velocity && { velocity: Array.from(how.velocity, Number) }) }),
    parallel: (w, how = {}) => adapter.parallel(Number(w), { elsewhere: !!how?.elsewhere }),
    survey: (how = {}) => adapter.survey({ ...(typeof how?.south === 'boolean' && { south: how.south }), ...(Number.isFinite(how?.maxZ) && { maxZ: how.maxZ }),
      ...(how?.cone && ['ra', 'dec', 'deg'].every((k) => Number.isFinite(how.cone[k])) && { cone: { ra: how.cone.ra, dec: how.cone.dec, deg: how.cone.deg } }) }),
    uncharted: (on) => adapter.uncharted(on === undefined ? undefined : !!on),
    realities: (what) => adapter.realities(what === undefined || typeof what === 'boolean' ? what : Object.fromEntries(['factor', 'days', 'day', 'magnify'].filter((k) => what?.[k] !== undefined).map((k) => [k, Number(what[k])]))),
    silence: (what) => adapter.silence(what === undefined || typeof what === 'boolean' ? what : { ...(what?.year !== undefined && { year: Number(what.year) }), ...(what?.view !== undefined && { view: String(what.view) }), ...(what?.playing !== undefined && { playing: !!what.playing }) }),
    antisolar: (what) => adapter.antisolar(what === undefined || typeof what === 'boolean' ? what : { ...(what?.date !== undefined && { date: what.date instanceof Date ? what.date : String(what.date) }), ...(what?.star !== undefined && { star: what.star === null ? null : String(what.star) }), ...(what?.playing !== undefined && { playing: !!what.playing }) }),
    goHome: () => adapter.goHome(),
    history: (id, myr) => adapter.history(String(id), myr === undefined ? undefined : Number(myr)),
    encounter: (rule, how = {}) => adapter.encounter(rule, how?.seconds === undefined ? undefined : Number(how.seconds)),
    minds: () => adapter.minds(),
    forgetMe: () => adapter.forgetMe(),
    join: () => adapter.join(),
    leave: () => adapter.leave(),
    players: () => adapter.players(),
    follow: (name) => adapter.follow(String(name)),
    invite: () => adapter.invite(),
    emote: (what) => adapter.emote(String(what)),
    ideas: (id) => adapter.ideas(id === undefined ? undefined : String(id)),
    say(text) { adapter.say(String(text)); emit('say', { text: String(text) }); },
    on(type, cb) { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(cb); return () => listeners.get(type)?.delete(cb); },
    once,
    events: () => log.slice(),
  };
  return { api, emit };
}
