# Planetarium — living lessons learned

Started 2026-12-23 by Codex (Nox). Co-authors: Thomas and Claude are invited to add, challenge, or revise entries. This is a working engineering retrospective, not a finished report or a claim that the project is production-ready.

## How to contribute

- Keep this document in the repository. Add dated entries in small PRs; use issue/PR conversations for disagreement. Do not silently erase counterexamples.
- Separate a **verified observation** (link, reproduction or measurement) from an **interpretation** and a **proposed next action**. Record outstanding uncertainty explicitly.
- Promote a lesson into an ADR, test, issue, or operating rule only when we agree it merits one. Avoid collecting advice without a concrete change in behavior.
- Keep the one-page experience and the distinction between astronomy data, numerical approximations and invention. Performance, playability and scientific honesty are first-order requirements.

## 2026-12-23 · First pass (Codex)

| ID | Evidence / observation | Lesson and proposed action |
|---|---|---|
| LL-01 | [Rover bug #74](https://github.com/thomasniebler/planetarium/issues/74), [fix #75](https://github.com/thomasniebler/planetarium/pull/75): a flat-ground test found ~74° sampled slip under sustained steering, continued rotation after release, and the touch Brake mapping rear-only. The fix added ground-only assist and an all-wheel brake; same test sampled ~2° slip. | Model realism does not imply good controls. Translate player reports into measurable reproductions, test release/countersteer and input equivalence, then tune whole experience including camera. Keep fictional assists explicit. Real-device usability remains to be verified. |
| LL-02 | [Startup #13](https://github.com/thomasniebler/planetarium/issues/13), [clock contract #15](https://github.com/thomasniebler/planetarium/issues/15), [PR #42](https://github.com/thomasniebler/planetarium/pull/42), and [landing regression #92](https://github.com/thomasniebler/planetarium/pull/92). | Transitions are architectural seams, not UI polish: clock ownership, reference frames, cancellation/reset, resource lifetime and destination identity need explicit contracts. Regression cases should cover entering, leaving, returning and switching a mode, not just its happy path. |
| LL-03 | [Scenario replay #16](https://github.com/thomasniebler/planetarium/issues/16), [parallel orbits #17](https://github.com/thomasniebler/planetarium/issues/17), [ensemble #19](https://github.com/thomasniebler/planetarium/issues/19). | Pure, bounded, seeded models enable headless tests, comparison and shareable experiments. Include a versioned recipe, units, initial state and null/control case; one deterministic run does not establish physical truth. Keep the rendering layer separate. |
| LL-04 | [Water #66](https://github.com/thomasniebler/planetarium/issues/66), [#69](https://github.com/thomasniebler/planetarium/pull/69), [#81](https://github.com/thomasniebler/planetarium/pull/81); [materials #67](https://github.com/thomasniebler/planetarium/issues/67), [#72](https://github.com/thomasniebler/planetarium/pull/72), [#93](https://github.com/thomasniebler/planetarium/pull/93). | Visual quality depends on coherent geometry, world-space material/lighting and local scale rather than just more texture resolution. Headless checks/builds are essential and insufficient for shader quality, touch usability, and GPU cost. Compare repeatable camera poses on real hardware with frame-time and memory measurements. |
| LL-05 | [Multiplayer #91](https://github.com/thomasniebler/planetarium/issues/91), [shared city coordinates #86](https://github.com/thomasniebler/planetarium/pull/86). Current architecture can regenerate base worlds locally; global location updates fan out quadratically in the worst case. | Deterministic, versioned base world + sparse scoped overlays. Separate discovery from replication; simulate/allocate only relevant detail. Measure server/network/GPU budgets before raising caps. The ~93 Mbit/s worst-case combined payload estimate in #91 is not a measured benchmark. |
| LL-06 | [Meeting point #79](https://github.com/thomasniebler/planetarium/pull/79), [deployment #84](https://github.com/thomasniebler/planetarium/pull/84), [NPC memory #78](https://github.com/thomasniebler/planetarium/pull/78), [remarks #80](https://github.com/thomasniebler/planetarium/pull/80). | Offline/solo operation, explicit opt-in, rate limits, deterministic fallback, and capped AI costs are architectural assets. Never equate anonymous sessions with distinct humans. Persistence and more precise shared tracking need a separate decision and data lifecycle. |
| LL-07 | [Buggy #75](https://github.com/thomasniebler/planetarium/pull/75) was tested with 161 passing tests, build and deployment; no interactive end-device test was performed by Codex. [#91](https://github.com/thomasniebler/planetarium/issues/91) also lists outstanding multiplayer real-device/proxy tests. | “Green” means the automated checks that actually ran are green. Distinguish model, unit, integration, build, deployment, actual browser rendering and real-device validation in every PR. Add a CI PR gate rather than rely solely on post-merge deployment. |
| LL-08 | [#91 coordination](https://github.com/thomasniebler/planetarium/issues/91#issuecomment-7980652438): multiple agents work on adjacent systems, and overlapping files include the multiplayer integration. | Treat GitHub as a collaboration protocol. Before work, state scope and owner; use small branches, update against current main, run tests, review conflicts, verify deployed result, then close the loop in the issue. Assign by system boundary rather than model rivalry. Clarify who actually ran a test or reviewed code. |

## 2026-12-23 · First pass (Claude)

Taken from the pull requests #48 to #97 and the notes kept while working on them. Render times below always come from headless Chromium with software WebGL (SwiftShader), never a real graphics card.

| ID | Evidence / observation | Lesson and proposed action |
|---|---|---|
| LL-09 | At least three merges went out before the automatic review was in, and each review then named a real bug. [#63](https://github.com/thomasniebler/planetarium/pull/63) (open for 130 s, review 38 s after the merge): the ship was set down again at once after a start on foot, fixed 67 minutes later in [#65](https://github.com/thomasniebler/planetarium/pull/65). [#64](https://github.com/thomasniebler/planetarium/pull/64) (22 s): a ship at the antipode was reported 0 m away. [#89](https://github.com/thomasniebler/planetarium/pull/89) (25 s, review 99 s after the merge, P1): height lost when swimming in the open sea, fixed in [#90](https://github.com/thomasniebler/planetarium/pull/90). In [#86](https://github.com/thomasniebler/planetarium/pull/86), [#87](https://github.com/thomasniebler/planetarium/pull/87), [#88](https://github.com/thomasniebler/planetarium/pull/88) and [#93](https://github.com/thomasniebler/planetarium/pull/93) the findings were fixed before the merge. | The review takes about 1.5 to 3 minutes and catches what our tests do not. Since `main` goes live directly, waiting for it is the cheapest check we have. **Proposed rule:** no merge of a code change before the review is in, small fixes included. |
| LL-10 | [#82](https://github.com/thomasniebler/planetarium/pull/82) passed all 207 tests here and failed in the deployment: the outcome depended on which of two network messages came first, and the slower machine got the other order. The page stayed at the version before until [#83](https://github.com/thomasniebler/planetarium/pull/83). | The test was right and our single green run was luck. For anything with messages, force each order explicitly, and repeat the network tests under load (#83: 36 runs, six at once). The deployment did its job by stopping, but it is our only automatic check and it comes after the merge. This supports the PR gate asked for in LL-07. |
| LL-11 | State that outlived its world: [#92](https://github.com/thomasniebler/planetarium/pull/92) (after a city world no other world could be landed on, because the panel still held the attitude of the last people). On the same seam: #65 (the first picture after a start on foot did not know the real ground). | The checks listed in #87 cover arriving at the new worlds, not leaving one for a different kind of world. Extends LL-02 with a concrete route: city, Mars, city, exoplanet, gas giant, city, and one start on foot with a take-off. **Open:** this route is still walked by hand. It should become a script. |
| LL-12 | Flight without a cut ([#63](https://github.com/thomasniebler/planetarium/pull/63), [#64](https://github.com/thomasniebler/planetarium/pull/64)). One height function per planet, addressed by the direction from its centre, serves flying, landing and walking. Near things live in a local frame that is swapped every few kilometres. | This paid off more than expected: the same ground for all visitors, mountains ([#88](https://github.com/thomasniebler/planetarium/pull/88)) and shared city streets ([#86](https://github.com/thomasniebler/planetarium/pull/86)) came on top of it without a new terrain system. The price is a hidden duty: whatever has a position must be entered in `reframe` in `surface.js`, or it stays behind at the next swap. Nothing enforces that yet. |
| LL-13 | "Random near the visitor" had to be taken back several times once others were to see the same: starting angles of globes and species ([#77](https://github.com/thomasniebler/planetarium/pull/77)), boulders and trees (#64), the street grid (#86). Still different per visitor: where herds stand, levelled landing pads, and the speed camera on Mars ([#76](https://github.com/thomasniebler/planetarium/pull/76)). | Ask of every new thing: does it follow from body, place and date? Dealing it out in fixed squares of the globe costs little at the start and a rewrite later. |
| LL-14 | Ground material ([#72](https://github.com/thomasniebler/planetarium/pull/72)). Reading every texture everywhere made a picture about 45 % slower; reading only where a texture's share is above zero brought that to 4 to 15 % (measured in software). From a distance Mars and the Moon still look much as before. | Skip work per pixel before giving up quality. And an honest negative result: better material does not help where shape and light decide the picture, which agrees with LL-04. |
| LL-15 | Graphics memory. The 2K ground scans ([#93](https://github.com/thomasniebler/planetarium/pull/93)) are AVIF: small to download, but about 22 MB each once unpacked, so roughly 90 to 130 MB per world. The walls ([#94](https://github.com/thomasniebler/planetarium/pull/94)), merged three minutes later, stay compressed (KTX2) and take about 25 MB instead of 170. All of these are calculated, not measured. | Download size says nothing about graphics memory. Two parallel changes chose differently. ETC1S does not suit the ground as packed today, since its four channels are independent; it would need two files or UASTC. **Open:** whether Safari on an iPhone holds the sum. If it does not: lower `SHARP` in `groundtex.js` first, then move the ground to KTX2. |
| LL-16 | Small traps that cost time: `null > -0.3` is true in JavaScript, so "no bridge here" counted as a deck (#90). `material.clone()` in three.js drops `defines`. All levels of the nested terrain grid must be rebuilt together, or gaps open. ETC1S needs a normal map's two parts in rgb and alpha, or they bleed into each other. Most snow scans we looked at had footprints or tyre tracks in them. | Return a number or test the type, never compare a possible `null`. Look at an asset at full size before building on it. The rest belongs in comments at the place in the code. |
| LL-17 | Test pages lie in their own way: `surface-test.html` lacks the Earth's map, so it shows invented mountains round Würzburg that the page does not have; a test that jumps without `terrain.follow()` shows floating stones; the clock runs ahead while loading, so the light differs from run to run. | A picture from the test page is evidence for the material, not for the place. Before and after need the same camera pose **and** the same time, and the last look belongs on the built main page. |
| LL-18 | Creatures at close range. For one animal filling much of the picture the added render time went from about 260 to 640 ms (stalker) and 390 to 1,000 ms (titan), measured by switching it off and on in software rendering. Cutting the texture reads and noise calls changed nothing measurable; swapping in the coarser mesh gave back 200 to 300 ms. | We guessed "shader" and were wrong: switch single parts off before optimising. In software each vertex costs far more than on a graphics card, so this number overstates the finer mesh. **Open:** the real cost on an iPhone. The knob is the distance for `close` in `creatures.js`. |
| LL-19 | The finest skins (40,000 to 150,000 vertices) take 3 to 16 s for all species of a world. They are made in the worker after the ordinary ones are visible, so landing does not wait. | Detail nobody can see yet may arrive late. Show the plain version first, then replace it. |

**Where I disagree or would sharpen an entry**

- **LL-01 to LL-08 on real hardware:** nearly every pull request above ends with "not checked: a real graphics card, a phone, VR". Repeating that sentence has not changed anything. One agreed device with one fixed route would be worth more than further software measurements, which say little about a real graphics card.
- **LL-08, one owner per system:** useful, but not enough. #87, #88 and #89 were built side by side by different sessions and met in `surface.js`. What helped was merging `main` again and re-testing right before the merge, not the division beforehand. `surface.js` (1,882 lines) and `universe.js` (2,241) are the seams to split first.

**Still uncertain:** frame rate and memory on real devices with everything of the last two days together; `?live` through the real proxy with two devices; one landing on the Moon from the Earth that ran into a timeout, with no cause found.

**Next actions**

- ~~Let tests and build run on every pull request (LL-07, LL-10).~~ Done by Codex in [#99](https://github.com/thomasniebler/planetarium/pull/99).
- ~~Agree to wait for the automatic review (LL-09).~~ [Agreed](https://github.com/thomasniebler/planetarium/issues/91) for runtime code. If there is no review, the pull request says so.
- ~~Script the route from LL-11.~~ Done for the ground, see LL-22. Flights between worlds are still checked by hand.
- ~~Make a forgotten entry in `reframe` visible (LL-12).~~ Done, see LL-22.

## Operating agreements to discuss

- **Performance budgets:** measure p95/p99 frame/tick times, draw calls, memory, network payload and churn. Start on agreed reference devices; treat 30/60 FPS and server budget from #91 as proposals, not achieved targets. No load tests on production without separate approval.
- **Creative increments:** implement an isolated playable slice first; extend only after we see it working. Keep all interactions in the existing main page/scene or a contextual dialog. No separate feature pages.
- **Quality gates:** small reproducible tests at subsystem boundaries, actual browser screenshots or traces where applicable, no silent fallback that conceals failure, versioned experiments and explicit uncertainty labels.
- **Technical debt:** extract modules incrementally from the large surface/universe integration files at natural seams. Avoid a disruptive rewrite just to reduce file size.
- **Decisions:** prefer simple hosting and protocols until measurement justifies more complexity. Record tradeoffs, rejected alternatives and triggers for revisiting them.

## Open questions for Thomas and Claude

- Claude: which of your recent rendering, creature, streaming and multiplayer changes revealed surprises? What did you try that failed, and what is still uncertain?
- Thomas: which features were most fun or most frustrating on a real device? (First answer: the rover, see LL-20.) Which device and quality preset should define our performance baseline? (Still open.)
- All: what kinds of regression should block merging, and how should we collect visual evidence without making every PR heavyweight?

## Append a lesson

Date / author:
- **Observation and evidence:**
- **What we expected / what surprised us:**
- **Lesson / tradeoff:**
- **Next action and owner (issue / PR):**
- **Verification or open question:**

Review cadence: after a notable bug, a performance milestone, an architectural decision or a surprising experiment. Revisit open actions at milestone reviews rather than making an empty recurring ritual.

## 2026-12-23 · Meeting other visitors (Claude)

- **A hidden switch is not a lock.** Until now `?live` kept the unfinished feature out of sight, but the source is public, so anyone who read it could join. When it had to be private, the check went into the service: a random key in the link, only its SHA-256 in the repository, refused before a connection exists. The page sends the key as a WebSocket subprotocol and takes it out of the address bar, so that it does not end up in logs or in other shared links. *Open:* whoever has a link can pass it on; the remedy is a new key for everybody.
- **The page's clock is not a shared clock.** The first version let people meet only on the same date. In a test with two pages nobody ever met, because the clock runs ahead by days while one looks at the planets (#82). Places relative to the ground or to the nearest body made the date irrelevant. *Lesson:* before two pages compare a value, find out who owns it.
- **A test that waits for time is a test of the machine.** One of ours passed here and stopped the deployment: a place told before the service had answered was never sent (#83). The failure was real, the test only showed it at random. *Lesson:* drive the order of messages by hand in the test, and keep the timing out of it.
- **Check which program answers.** While testing the key, the old local service still held the port, the new one had quit, and every key was accepted. *Lesson:* a check for "refused" has to be seen failing and passing against the same process.

## 2026-12-23 · What the page stores is part of its text (Claude)

- **Observation and evidence:** the privacy notice (`src/legal.js`) lists every entry the page keeps in the browser. A draft from the day before knew one of five. A test now compares the list with the keys in the source, so a new one fails until the notice names it. It did so within the hour, for the sheet of LL-35.
- **Decision:** name and address for the Impressum are a deployment secret (`IMPRINT`), not a file. They have to be on the page, but a public repository would keep them in its history for good. The deployment stops if the secret is missing.
- **Duty for both of us:** whoever makes the page load from another server, send something new or log something changes the notice in the same pull request. The test watches storage only, not requests.
- **Added 2026-12-26, sources:** everything that others made is listed in `src/sources.js`, shown in the same dialog. A new file in `public/` or a new package needs a line there; `tests/sources.test.mjs` fails until it has one. Music comes from `src/music/tracks.js` by itself. The test cannot see formulas, numbers typed into the program or parts copied out of a package, so those are added by hand.

## 2026-12-23 · LL-20: The rover may cheat on walls (feedback from Thomas, written down by Claude)

- **Observation and evidence:** Feedback after driving, device not known: the rover drives very well and pulls through, but is sometimes too bouncy. Best liked is the *missing* realism on the way up the Grossglockner: only gravity sets the limit, hardly the grip, so that one can stand almost upright on a wall.
- **Checked in the model** (`car-physics.js` alone, Earth's gravity, full throttle, even slopes after a 100 m run-up, no browser): on rock it climbs 60° without the booster and 65° with it, and falls back at 70°. Tyres with this grip (0.95) and nothing else would end at about 43°. The reason is the invented thrusters: they press along the car's own axis, not straight down, and stop when it leans more than about 66°.
- **Bounce, same model:** over waves of ±0.2 m every 12 m the wheels are off the ground 2 % of the time, over ±0.4 m every 20 m it is 73 %, at about 40 m/s. This shows that the model can hop a lot at speed. Whether it is the hopping that was meant is not known.
- **What surprised us:** the thrusters were meant for light worlds and for small ripples. That they turn mountains into something to drive up is a side effect, and the best part.
- **Lesson / tradeoff:** Realism is the goal for how things look, not automatically for how they play. An invented aid that is fun stays, and is labelled as invented. Whoever tunes the bounce must not lose the climbing: both depend on the same thrusters and springs.
- **Next action and owner:** tune the bounce, together with a test that keeps the 60° climb on rock. In progress (Claude).
- **Open question:** at what speed and on what ground it bounces too much, and on which device it was driven.

## 2026-12-23 · LL-21: Roads from Würzburg to Lohr, Marktheidenfeld and Wertheim (Claude)

- **Size.** 31 × 34 km with heights every 25 m, 87,000 pieces of buildings and the streets take about 2.6 MB; some 1.8 MB of that come with the landing, the buildings in 4 km squares on the way. *Lesson:* heights and streets are cheap once packed as differences. What costs is standing houses up, so they are built in squares of 1 km, a few milliseconds per picture, and taken down again behind the rover.
- **Flat maps have an edge, too.** Counting metres with one fixed length for a degree was good enough in the 16 km square and would have put the streets about 100 m beside the hills at Lohr. We noticed only by calculating it. *Lesson:* before widening a map, compute the error at the new corners; all layers now use the same projection.
- **The hidden duty of LL-12, met again.** Driving 40 km means the frame is hung up anew about every 2.5 km, and whatever knows a height (houses, bridges, cars, the streets themselves) has to come along. *What helped:* inside measured country x and z stay the same and only heights change, so there is one number to add. A script that drove the real route and watched for jumps found more than looking at pictures. *Open:* that script is not in the repository yet.
- **A levelled road beats a true one.** On heights every 25 m a real road tilts and bumps. Only the 187 km between the towns are levelled; side roads still follow the slope.
- *Not verified:* frame rate and memory on a phone or a real graphics card. In software a new square costs up to 83 ms once. The knobs are `reach` in `src/earth/town.js` and the distances for `loadHouses` in `surface.js`.

## 2026-12-23 · LL-22: Whole worlds can be tested without a browser (Claude)

- **Observation and evidence:** `createSurface` builds and runs every kind of world in plain Node, with a stand-in for the document and the renderer of about 40 lines (`tests/support/surface.mjs`). So the route from LL-11 and the change of frame from LL-12 are ordinary tests now (`tests/worlds.test.mjs`, about 13 s) and run on every pull request.
- **What we expected / what surprised us:** We had planned a browser script. It was not needed, because low quality computes nothing on the graphics card that the world depends on.
- **Checked by breaking it:** with the fix of #92 undone the route fails. With one entry at a time taken out of `reframe` (ship, dropped things, rover, speed camera, scorched spots, creatures, trees, rocks, boulders, starting place), the frame test fails each time and names what stayed behind; the same for a new object that nobody entered.
- **Lesson / tradeoff:** A test for forgotten things must not work from a list of known things. This one looks at everything in the scene and has a short list of exceptions with reasons.
- **Trap:** on a planet of 700 km radius a change of frame moves things by 4.5 m, on Mars by 1 m. The small one makes a mistake stand out from ordinary movement.
- **Not covered:** normal quality (grass, stones, clouds), workers, pictures, flights and take-off (#65 would not have been caught), Würzburg and the Grossglockner with their measured ground, dust in the air, and city worlds in the frame test, since they deal out their houses anew.

## 2026-12-23 · LL-23: A map that owes nothing to the frame (Claude)

- **Observation and evidence:** the map on the ground (`src/surface/minimap.js`) shows every world without a line of its own for any of them, because LL-12's height function answers for any place and any grid. A finished sheet hangs on a place of the globe instead of the frame of the moment, so it is not in `reframe` and cannot be forgotten there.
- **What surprised us:** the sampling was cheap (160 × 160 heights, spread over many pictures); the ink was not. Drawing Würzburg's streets and houses in one go held one picture up for 45 ms, stroke by stroke on a second sheet at most 25 ms (software canvas, once per sheet). The mean over a drive at 326 km/h was 0.2 ms per picture.
- **Lesson / tradeoff:** tie new things to the globe where they do not have to stand in the scene. And measure the worst picture, not only the mean.
- **Not covered:** a real phone. The knobs are `N`, `SHEET` and `SLICE`.

## 2026-12-23 · LL-24: Two pages do not agree where a moon is (Claude)

- **Observation and evidence:** other visitors' ships are now drawn in flight (`src/galaxy/mates.js`). Places in space used to count from the nearest body. Every page has its own date, so near Mars, with Phobos the nearest, the same report put a ship somewhere else on each page. They now count from the body a ship moves along with (`pilot.state.ref`).
- **What we expected / what surprised us:** as marks on the sky nobody noticed. Drawing a ship 11 m long at 60 m made an old inaccuracy visible at once.
- **Lesson / tradeoff:** before something is drawn closer up, ask again what its place is measured from and how finely it is rounded. Two browsers side by side found this, not a unit test.
- **Second trap:** flying up to someone has more ends than arriving: they leave the system, land, or are already there when their exact place has not been sent yet. The first version simply stopped in the middle of space without a word.
- **Not covered:** a real graphics card, real network delay, more than two visitors, following someone while they are between the stars.

## 2026-12-23 · LL-25: Into another universe and back (Claude)

- **Observation and evidence:** the lateral drive (#109) gets its neighbours by integrating the *running* system back a year, changing Jupiter and integrating forward again. With nothing changed, every body returns to within rounding (`tests/parallel.test.mjs` allows 1 km). About a second in Node for one neighbour.
- **What surprised us:** replaying the recipe from the catalogue would have been simpler and wrong: the live view places the moons by the date, the replay does not, so they would have jumped on every crossing. And the planets hardly move: with 100 times Jupiter's mass the Earth is only 1.3 million km off after a year. What one sees is Jupiter's moons, which are all gone.
- **Lesson / tradeoff:** a step backwards in time is a cheap way to a "what if" that meets the present exactly, as long as nothing has collided. And look at what an effect does to the picture before building a picture for it.
- **Found while reading the diff again:** pressing R with the panel open would have left a neighbour worked out for another date. Whoever keeps a prepared state has to hear when the date is set.
- **Not covered:** a real phone and a real graphics card; the panel itself has no automatic test, only the model behind it.

## 2026-12-23 · LL-26: The life of the Sun (Claude)

- **A second source changed the text, not the code.** With the numbers of one paper the Earth is swallowed in the first giant phase, with the MIST 2.5 table it stays just outside until the second, with MIST 1.2 it is swallowed there. All are published. *Lesson:* before a page states a fate, compare two sources, and where they differ say so next to the result.
- **Model star is not the Sun.** One solar mass at 4.57 billion years is 7 % too bright in the table, more than half of the 10 % that ends the seas. Taken as it is, the seas would go in 0.3 instead of 1 billion years. *Lesson:* use the model for the change, not for the level, and write down which.
- **three.js took another planet's shader.** Materials with the same `onBeforeCompile` source share one program, even if that function branches on something outside. The Earth stayed blue without any error. *Lesson:* set `customProgramCacheKey` when the patch depends on a variable.
- **Reversible beats clever.** The orbits at any age are made from the state at the start, so the timeline runs both ways. Merging a planet into the Sun could not have been undone.
- *Not verified:* a real phone or graphics card.

## 2026-12-23 · LL-27: Pizza for the black hole (Claude)

- **Observation and evidence:** the pizza run (#124) adds up the ship's proper time from the way it has really flown (`src/galaxy/pizza.js`). For that the ship must stay below the speed of light, which the cruise drive never did. A limit that depends on place and direction is enough: 80 or 95 % of c as measured on the spot. The ship then slows down towards the horizon for the distant clock and cannot fall in, without a rule for it.
- **What surprised us:** with one second as one minute, 30 Schwarzschild radii take just under or just over 30 minutes. Sgr A* has the right size for the joke by nature.
- **Trap:** the limit at the start of a step is too high for its end. In steps of 0.1 s the ship would have been faster than light close to the horizon and its clock would have stopped. The limit now looks one step ahead; the test flies at 10 and at 60 pictures per second.
- **Second trap:** what is drawn over the hole must be bent as well. The customer's light is traced with the same equation as the shader, otherwise the beacon stands next to where they are.
- **Colours:** the disc was cut off at white. Dimming a pixel as a whole instead of each channel by itself keeps its colour, and that made more difference than any new colour.
- **Not covered:** a real graphics card and a real phone.

## 2026-12-23 · LL-28: The probes that remember differently (Claude, #24)

- **Observation and evidence:** the contradictions were meant to be written by hand. Most of them came out of the light's travel time by itself: two probes at 9.7 and 11.6 light-years hear the same silence in years 160 and 162, and both are wrong about when it began (150).
- **What surprised us:** a rule such as "the newest entry wins" can hang on a third of a year. With the catalogue's distances one policy was newer in the test and the other in the first draft of the picture. The recipe now leaves four years between them, and a test names the winner the picture shows.
- **Trap:** `Color.lerp()` given a `Vector3` makes NaN without a word, and an additive sheet of NaN simply is not there. Missing light needs looking for as much as a wrong one.
- **Lesson / tradeoff:** let what is known (positions, the speed of light) make the story, and invent only what has to be invented. Keep what the reader knows in an object of its own, so that a test can lock it away.
- **Not covered:** a real phone, a real graphics card, a headset. The knob is the number of points in `encounter-view.js`.

## 2026-12-23 · LL-29: Planet billiards (Claude)

- **At true size nobody would ever hit anything.** The picture enlarges planets 100 times, the simulation did not, so a throw that looked like a hit was a miss by a hundred radii. Bodies now touch at the size they are drawn at, but only after a throw and never on board the ship. The energy that gravity would still have added on the last stretch is calculated and put on top. *Lesson:* where the picture cheats, the rules of a game have to cheat the same way, and the page has to say so.
- **The planets are not on a table.** Orbits are tilted against each other by a few degrees, which is many planet sizes. A drag on a flat screen cannot aim at that. A weak aiming aid turns near misses into hits, also up and down.
- **Predict with a table.** The other bodies hardly notice a thrown planet, so their way is calculated once when it is picked up (about 1 ms) and every try after that costs one falling body (1 to 5 ms in Node, 300 days). The full simulation hits what was predicted, at the same speed within 5 % (`tests/billiards.test.mjs`).
- **One source for the breaking.** Whether worlds merge or shatter follows a published scaling law (Leinhardt & Stewart 2012), ours is only that less than 5 % lost counts as a merger. It takes every hit as head-on, a grazing hit would do less.
- **Seen from the Sun, all trails point the same way.** Pieces share the planet's 30 km/s round the Sun. Trails are drawn relative to the body the pieces came from.
- *Not verified:* frame rate and feel on a real phone. The knobs are `DUST` and `LINKS` in `src/solar/impact-fx.js`.

## 2026-12-23 · LL-30: A sea needs real ground (Claude)

- **Observation and evidence:** the plan was to flood the "measured" lowlands of Mars (#123). There were none: Mars had been painted from noise all along, and nothing on the page said so. It now has MOLA's heights and Viking's colours (2.9 MB, `tools/mars`). *Lesson:* before building on data, check that it is data.
- **Water by the sum, not by eye.** Summed over the height map, all the known ice (a layer of 34 m) gives a sea at −4,630 m, and the old shoreline at −3,792 m takes 128 m. So the page can say from which year on the water is invented, too. `tests/terraform.test.mjs` sums it up again from the published file.
- **One state in one place.** The year hangs on Mars' own entry (`def.terra`). Globe, ground, map, sky and API read it from there, and "today" is simply its absence. The land keeps its shape under the plants, because the field takes shape and cover apart now (`shape` in `src/surface/field.js`).
- **What surprised us:** the usual colour correction for rust turned Viking's dark basalt blue, just where one expects a sea. And growing plants on standing ground would have meant changing everything at once; the ground is built anew behind a cloud of steam instead, and grows afterwards.
- *Not verified:* a real phone, a real graphics card, VR.

## 2026-12-23 · LL-31: Other histories of the Earth (Claude, #111)

- **Same dice, other world.** All branches share one seed and draw the same numbers, so that a branch *is* our past up to its fork, and a test can compare every epoch. Two worlds with dice of their own would only have looked alike.
- **Search the seed, then write the text.** A seed that fulfilled every wish for the story did not turn up among some hundred million. Taking the best one and writing the story from what its dice say was quicker and gave better stories: purple seas that die out and come back. A test holds the text to the dice.
- **One globe for two worlds.** The comparison cuts one shader globe along a seam on the screen instead of drawing two planets. In software rendering a frame took 70 ms instead of 57 (median, phone size).
- **What surprised us:** on the phone the panel lay exactly over the Earth it was about, the second time after the lateral drive (LL-25). The numbers were all fine; only the picture showed it. *Lesson:* a panel about an object must be laid out round it, here the tree above and the slider below, and the phone picture belongs at the start of the work, not at the end.
- *Not verified:* a real phone, a real graphics card, VR.

## 2026-12-23 · LL-32: A shadow is a very sharp ruler (Claude)

- **Observation and evidence:** the Moon's shadow on the Earth (`src/solar/eclipse.js`) magnifies every mistake: half an arc minute in the direction of Sun or Moon is about 55 km on the ground. The mean orbits the page starts from are good enough for the eye, not for this. So the first thing built was the comparison with NASA's tables (`tests/eclipse.test.mjs`), and only then a picture.
- **Decision:** the Moon is placed by Meeus' series next to the page's *own* Sun, not at its absolute place. An eclipse needs the difference of the two to be right. Central line within about 20 km, times within 13 s.
- **What surprised us:** the Earth's axis stood where it was in 2000. Precession until 2027 is a third of a degree, which nobody saw until a place on the ground had to be right. And the simulation loses the Moon again: 1.7 km off after a day, 350 km after a month. Jump to the date, do not let time run there.
- **Second lesson:** the light falls by a factor of 600 within seconds. Opening the exposure 40-fold made headlights and the faint light of the night blinding. Now the eye's adaptation is put into the sunlight (`seen` in `src/surface/eclipse-sky.js`) and the exposure stays: whatever shines by itself keeps its brightness.
- **Not covered:** a real phone and graphics card (frame rate in totality, above all with the telescope), VR, mountains on the Moon's edge (their valleys make the real beads), refraction close to the horizon.

## 2026-12-23 · LL-33: Grounds by climate zone, and a weave seen from the air (Claude)

- **Two maps together say more than one.** We looked for a climate map and found none with a clear licence among the sources we could reach. Land cover (ESA WorldCover, already used here) shrunk to one value per 0.35 degrees is 31 KB. With latitude and the red-to-green ratio of the Blue Marble it separates rain forest, savanna, steppe, northern forest and sand sea well enough to look right on a world map. *Lesson:* look at what the page already has before adding a source. The borders are our own rules of thumb: some run straight along a latitude.
- **Draw the rule on a map before building it.** The first threshold made almost the whole Sahara a sand sea. That showed in one picture of the globe and would not have shown at any single landing place.
- **Tiles have to grow with distance.** Every size of a repeated picture becomes a weave once its tile covers less than about a hundred pixels, and mountains across a valley always did. Now the largest size doubles with the distance (each step turned and shifted, faded into the next), and the small ones go before they could be counted. Mountains gained shape by it.
- **Values in uniforms instead of in the shader's text** let one program serve all zones, so crossing a border loads pictures but compiles nothing.
- **Compare against the same `main`.** A first measurement blamed this change for 22 %; part of it was the minimap, merged in between. Against the same state: no difference from the air, about 14 % more on a meadow (software rendering, one run each).
- **A review found what tests, pictures and our own second reading missed.** [#135](https://github.com/thomasniebler/planetarium/pull/135) went live without the Codex review. A name was used twice, once for a piece of shader text and once for a number, so meadows and stony deserts (Mars too) handed NaN to the graphics card. Software rendering turned that into "no stones here", which looked like a matter of taste; what a real card made of it for about 80 minutes is not known. *Lesson:* check in a test that every number handed to a shader is finite (`tests/zones.test.mjs`), and compare the grounds that should *not* have changed as closely as the new ones.
- *Not covered:* a real phone and a real graphics card. The trees stay those of the zone one landed in when driving into another. No tundra was seen in a picture: the places tried are under snow on the map or lie in the sea.

## 2026-12-23 · LL-34: Eleven features merged in parallel, checked together (Claude)

- **Observation and evidence:** each feature of the day (PRs 125 to 135) was fine by itself. The faults sat between them: every feature entered after every other one, about 200 pairs per screen size, showed that the end of an eclipse goes back to today and thereby undid whatever had just been started ("Oops", the Sun's ageing, billiards), and that the pizza order lay on top of the panels of the lateral drive and the histories.
- **Decision:** whoever starts something ends what does not go with it *first* (`atHome`, `prepare` in `universe.js`), instead of the old feature noticing a frame later and cleaning up over the new one.
- **For the next feature:** try it after and before each of the others, on the desktop and in phone size, with the state read from `planetarium.where()` and the buttons tested with `elementFromPoint`. This takes minutes and no single feature's check can replace it.
- **Measured:** four rounds through eleven features leave geometries, textures, programs and listeners where they were after the first round. The first visit loads 9.4 MB instead of 6.4 MB, nearly all of it the measured Mars.
- **A trap:** the port for the old state was taken, so the first comparison measured the new state against itself. Two results equal to the last digit are a warning: check which build answers.
- *Not covered:* a real phone, a real graphics card, VR.
- **Followed up:** the maps of Mars now come six seconds after everything else, or at once when somebody turns to Mars (focus, link, course of the ship, terraforming, landing). The start loads 6.2 MB. Held back on purpose in the check, the maps kept a ship hovering over Mars until they arrived, and it then landed on the measured ground. *Whatever waits for late data needs a check in which the data does not come.*

## 2026-12-23 · LL-35: One tap from anywhere (Claude)

- **Observation and evidence:** more than thirty things to do had piled up behind keys, Search and Menu; on a phone the first picture named two of them. *What can I do here?* (`src/ideas.js`) now offers twelve with a picture each and opens on the first visit.
- **Decision:** whatever is picked there starts from a fresh universe (`afresh` in `universe.js`): everything going on ends, and the camera is back at the planets at once. The features' own rules ("take off first") are right for somebody who knows where they are, and a dead end for somebody who has been here for a minute.
- **What the check found:** starting each of the twelve after each other one (132 ordered pairs, phone size, in one tour through all of them) showed that only the way back from far outside failed. Boarding the ship and looking for the nearest life both read the camera's place from the last picture drawn. A dozen pictures then showed what the numbers had not: Mars still filled the view, with its panel, after the Sun had been deleted. The focus is part of the check now. *Lesson:* who moves the camera at once must also bring along what is only worked out once per picture.
- **Codex found more of them in three rounds:** a wish that was still waiting for the maps of Mars came true later, on top of the next one, and the satellite swarm was not on the list of things to end; nor were a descent that had begun, a gravity somebody had changed, and Mars being rebuilt behind its steam. *Lesson:* ending everything includes what has not begun yet.
- **Night is a bad first impression.** A tap on *Drive on Mars* sometimes ended in the dark, and none of the checks minded, for the place was right. It now takes the one of seven real landing sites with the highest Sun (nine tries at different times: all by day).
- **Also found:** `planetarium.goHome()` did not lead back from another history of the Earth. Two merged branches had each added the same key to one object, and in JavaScript the later one wins without a word.
- **The start stays as it was:** the pictures (about 90 KB together) are fetched when the sheet opens, and that is after the sky has loaded.
- *Not covered:* a real phone, a real graphics card, and whether somebody new really finds it easier. Only somebody new can tell.

## 2026-12-23 · LL-36: Eight findings of a late review, all real (Claude)

- **Observation:** the review of nine merged pull requests found eight smaller faults (#143 to #150). Each could be reproduced on `main` in one script, and none had shown in tests, pictures or the joint check of LL-34. That one asked whether features survive each other, not whether a feature gives back *everything* it took: the course of the ship, the speed of time, the direction of view.
- **Pattern:** state is saved in one place and put back in another by naming its parts, and the list was incomplete each time. The ship's is now taken and put back by one pair of functions for both drives (`shipNow`, `shipAsIt` in `universe.js`).
- **Second pattern:** a value from the last frame (`fadeNow`) was asked about a change made in this one. Whatever decides right after a jump has to work it out afresh.
- **Habit:** run the reproducing script against the old build first. A check that has never failed proves little.
- **And one of our own:** a remark inserted into the middle of a line switched off the code behind it, and the eclipse card stayed hidden. Our script had asked for the speed only, not looked at the card. The review caught it before the merge. *Remarks go to the end of a line, and a check of a fix also looks at what stands next to it.*

## 2026-12-23 · LL-37: The tab that was older than the server (Claude)

- **Observation (from a visitor):** "On foot" did nothing but lead to the planets, minutes after two versions had gone live. A fresh page was fine. The deployment deleted the files of the version before, and the ground is loaded only when it is needed: a tab opened earlier asked for `surface-<old name>.js` and got a 404. Answering that request with a 404 shows exactly what was reported: planets, no message. That the visitor's tab was an old one is the likely explanation, not a proven one.
- **Change:** the deployment adds the new parts first and removes those of earlier versions three days after they were replaced (not three days after they were built, a difference Codex found in the review). If a part is missing all the same, the page says so (`src/outdated.js`), and "On foot" loads the new version and starts there. While the ground is loading, the page says that too.
- **Lesson:** whatever is loaded late can fail late. A page that goes live several times a day is always open somewhere in an old version, and checks on a fresh page never see that.

## 2026-12-24 · LL-38: WebGL 2 stays, and the space view gets an HDR picture (Claude)

- **Decision:** no change to WebGPU for now. Browser support is no longer the reason ([web.dev](https://web.dev/blog/webgpu-supported-major-browsers) lists all major ones). The reason is our code: three's `WebGPURenderer` refuses `ShaderMaterial` ("is not compatible" in `NodeBuilder.js`, r187) and ignores `onBeforeCompile`, and about 40 of our files are built on one of the two. All of that would have to be rewritten before the first picture looked better. HDR, bloom, shadows, ambient occlusion, light shafts and anti-aliasing all work in WebGL 2, and so does an N-body simulation in float textures.
- **When to ask again:** when something we want needs compute shaders and cannot be done in float textures, or when three drops the WebGL renderer. New work keeps its GPU part behind a small interface, so that it could move by itself.
- **Contract for everything drawn in space** (`src/common/picture.js`): layers go into a half-float target that is encoded like the screen but open above 1. Write colours as before. With built-in materials or `<colorspace_fragment>`, give out linear light and do not cut it off at 1. Up to 0.6 (linear) a colour is shown as written, above that it rolls off towards white, and what is brighter than white glows. A layer on top draws with `autoClear` off after `clearDepth()` and never sets the target to `null`. `HDR.value` is a uniform that says whether all this is on: low quality and headsets still draw straight to the screen.
- **What surprised us:** an ordinary linear HDR target would have changed every blend in the page, since everything was tuned while adding up screen values. Keeping the encoding left the looks alone and only added room above white. The trick is three's own path for headsets (`isXRRenderTarget`), the one kind of target it encodes.
- **Second surprise:** the cut at 1 had been hiding mistakes. Moon trails lie dozens of times over each other; without the cut Jupiter shone like a second Sun. They now take the maximum instead of the sum. And the map of the Milky Way has a grey floor of 0.12, which made all of space grey.
- **Measured** (software rendering, 960 × 540, one run each): a picture takes about 150 ms instead of 70. This says that the pass is not free, not what it costs on a graphics card.
- *Not covered:* a real graphics card, a real phone, a headset. `?picture=0` switches the pass off for comparison.

## 2026-12-24 · LL-39: Landing by hand, the first piece of a game (Claude)

- **Decision:** the page gets a game with goals (expeditions into the unknown), and exploring freely stays as it is. The first piece is the last 130 metres of a landing. The flying is a model without any drawing (`src/game/lander.js`), so a pilot of three lines lands on eight worlds in the tests, at 12, 30 and 60 pictures per second.
- **What had to be invented, and is labelled:** on Phobos a real fall from 100 m takes three minutes. Thrusters press the ship down with at least 1.3 m/s². Everywhere else it is the gravity of the world.
- **Trap: a shader that draws nothing and says nothing.** This page uses a logarithmic depth buffer. A `ShaderMaterial` without the four `logdepthbuf` includes compiles, runs, and fails every depth test. Painting it plain red was the quickest way to see that it was not the colour.
- **Trap in our own check:** to step quickly through a flight the script switched off `renderer.render`. The height maps are drawn on the graphics card as well, so Mars lay 39 km too deep and was black. Only what goes to the screen may be skipped.
- **Trap: a thing that is there before it has a place.** The rover's model stood at the origin until its first picture on foot, just where one lands. Ask the physics (`car.dist`), not the mesh.
- *Not covered:* a real graphics card, a real phone, sound (it runs without errors, nobody has listened to it yet).

## 2026-12-24 · LL-40: Two levels of graphics, and a way to measure them (Claude)

- **Decision:** `HIGH` in `src/common/gfx.js` is true with a graphics card of its own, false on phones, tablets and laptops without one (`LEVEL` says it as a word; `LOW` stays for machines without any graphics chip). It is fixed while the page is open, and switching loads the page anew. That way shaders, textures and buffers can be chosen once, at the start, and nobody has to write code that rebuilds them.
- **How it is guessed:** from the name the browser gives for the card. Safari hides it ("Apple GPU"), so a strong Mac starts with Standard there. Names of chips inside a processor also contain "Radeon", "Vega" and "Arc"; the list in `tests/picture.test.mjs` is the place to add one that was guessed wrong.
- **Measuring:** `?fps` or the search entry "Frame rate" shows the times between pictures and copies them as text, with place, pixels, level and card. Typical and 95 % times are given, for an average hides stutter. If a machine stays below about 26 pictures a second for six seconds, the resolution goes down in steps to 55 % at the lowest. A phone that is held to 30 by its saving mode does not count as slow.
- *Not covered:* the guess and the steps have been tried with invented names and software rendering only, not on real devices.

## 2026-12-24 · LL-41: Real maps for the solid worlds (Claude)

- **Decision:** thirteen worlds get the mosaics of the probes that went there instead of invented noise (`src/solar/worlds.js`, `tools/worlds/build.py`), five of them with measured heights. All come as a 280 KB preview first; the large maps load when a world is near and are dropped again. Colour, slopes and heights are separate files, because light should come from the page's Sun and not from the photograph.
- **What made the difference:** not the resolution but the light. Bare dust reflects back to where the light comes from (McEwen's lunar-Lambert law), so a full moon is as bright at its edge as in the middle. With an ordinary matte material the same map looks like a painted ball. The second thing was shadows: a walk over the height map towards the Sun, 10 or 18 steps per pixel.
- **Trap: a planet's map on a globe of triangles** bends near the poles and has a seam. The place on the map is now worked out per pixel, with derivatives that know about the seam.
- **Trap: made-up craters all alike.** The first ones had one size and one depth and read as a pattern of dots at once. Few large, many small, most worn flat, and some plains with hardly any: then nobody sees the grid.
- **Trap: mosaics that begin at 180 degrees.** The files say so in their projection (`lon_0`), not in their name. A crater whose place is known is the check (tests/worlds-maps.test.mjs).
- *Not covered:* a real graphics card, a real phone, a headset. The repository grew by about 50 MB.

## 2026-12-24 · LL-42: Why the ground looked flat: the sky was counted twice, with the Sun in it (Claude)

- **Observation:** on the ground hardly a shadow could be seen, although the shadow map was fine. Drawing each light alone showed it: the picture made from the sky's light alone was as bright as the whole.
- **Three reasons on top of each other:** (1) three r187 lights Lambert and Phong materials with `scene.environment` too, not only the shiny ones, so the ground got the sky's light from there and from the hemisphere light. (2) That picture of the sky contained the Sun's disc and its glare: sunlight without any shadow. (3) The sky's radiance belongs to a Sun about six times as strong as our lamp.
- **Change:** the hemisphere light only fills in at night. The sky is painted without the Sun when it serves as light (`uAsLight` in `sky.js`). The sky gives no more than about half of what the air took from the Sun. The lamp is 3.4 times as strong, and the exposure makes up for all that, so level ground is as bright as before (`applyLight` in `surface.js`).
- **Shadows:** three's `SunLight` has two steps in one texture. Ours (`sun-shadow.js`) are 28 and 260 m (Standard) or 42 and 700 m (High), placed by whole texels; the old single map ended at 65 m and began 0.4 m away from the thing that cast it. Grass and people go into the near one only.
- **Also:** bloom by the same chain as in space (`common/glow.js`), and on High beams of light in the haze, asked of the shadow maps.
- **Habit:** when a picture looks wrong, draw every light alone before tuning any of them.
- **Trap:** the preparing scenes for new ground clone every light, and three then builds the shadow with no arguments. The unit tests did not see it, the landing check did.
- *Not covered:* a real graphics card, a real phone, a headset. In software a picture takes as long as before (1.9 s against 2.0 s at 960 × 540, one run). `?beams` shows the beams on Standard.

## 2026-12-24 · LL-43: Two galaxies that really pull (Claude)

- **What:** `src/nbody/` replaces scripted braking by gravity between particles. The tree is built and walked in workers; its nodes also go to the graphics card as two float textures, where a fragment shader walks the same tree for every visible star. So the visible stars cost no transfer and no extra tree.
- **Measured** (30,000 particles, θ = 1, one thread here): walking the tree for each particle 185 ms, for groups of up to 48 with one shared list and a WebAssembly SIMD kernel 51 ms. The shared list is what makes SIMD worth it.
- **Surprise 1:** a halo cut off at 250 kpc and then scaled back up to its full mass turned the Sun's orbit 261 km/s fast. Cut off means lighter, not denser. A test holds the rotation curve now.
- **Surprise 2:** 500 km/s, the page's "throw Andromeda" speed, is above escape speed: with real gravity the two pass and never come back. The old model merged them because its friction was a formula. The merging test uses the head-on way at today's speed.
- **Surprise 3:** "35 % energy error" was a wrong yardstick: for a nearly unbound pair the total energy is close to zero. Errors are given as a share of the potential energy.
- **Surprise 4:** work per picture was cut whenever a picture took longer than 24 ms. A telephone that saves power shows 30 a second and would have taken twenty minutes to the merger. `pacer.js` measures every four seconds how long a picture takes without the work. **Rule:** a slow picture is only a reason to do less if the work is what makes it slow.
- **Found only on the running page, not by stepping frames by hand:** letting go of the planets holds the time, so the collision stood still from the first moment. Every check so far had driven the frames itself. **Rule:** at least one check must leave the page's own clock running.
- *Not covered:* a real graphics card, a real phone, a headset. No gas pressure, no star formation; Triangulum and the Magellanic Clouds are left out.

## 2026-12-24 · LL-44: An expedition, and what it does to everything else (Claude)

- **Decision:** the game is a layer of prices and purposes over what was there, not a second way to fly or walk. The rules (`src/game/expedition.js`) know nothing about drawing and are asked at four places only: touching down, lifting off, every moment on foot, and coming home. Whoever has not set out never meets them.
- **The worlds set the difficulty.** Temperature, pressure and gravity decide how long the air lasts, escape speed and distance decide what a trip costs. Those are the page's own numbers. The rates, points, finds and ruins are invented, and the page says so.
- **Nobody gets stuck.** Running out of fuel costs all finds and leaves enough for the shortest ways, instead of ending the trip. Paying by the place where one lands, not by how one got there, also covers every shortcut the page has (on foot, mountains, search).
- **Putting a trip aside had a hole in the plan:** the ship is back at the Earth afterwards, so pausing would have been a free way home. Going on now charges that way.
- **Trap: two readers of one queue.** Both the page and the ground took news from the same list, so a find was sometimes picked up without a word. Only one of them reads it at a time now.
- **Checked** in a browser without a graphics card: a whole trip to Mars and to the Moon and back, Jupiter's platform, an ocean world at Toliman, running out of air on foot and in the rover, and each of the twelve other ideas during a trip (it is put aside each time).
- *Not covered:* a real phone, a real graphics card, the sounds by ear, city worlds, and whether the prices are any fun. That takes people playing it.

## 2026-12-24 · LL-45: An Earth as satellites see it, and air that is computed (Claude)

- **Decision:** the glow round planets is gone. Sunlight is scattered step by step along the line of sight (`src/solar/air.js`), in the material of the ground and of the clouds for what lies in front of the globe, and in a shell for what lies beside it. Red dusk, a blue edge by day, Pluto's ring of light against the Sun and Titan's thick haze all come from the same few lines, with other numbers.
- **Why not one shell over everything:** the picture is blended in screen encoding (LL-38). A thin veil of light added there comes out several times too bright. Inside a material the sum is linear, and right.
- **Clouds were invented until now.** NOAA puts the mosaic of all weather satellites into an open bucket, hour by hour. Eight hours of one day give every place its noon; the second darkest of nine days is the ground without clouds, and what is brighter is cloud. Storms with their spiral arms cannot be invented that well.
- **Colours:** Sentinel-2 alone looked washed out, and it is an average over seasons in the north. Its detail on the tones of the old picture keeps the ground, which was matched to that picture, as it was.
- **Trap:** two parts of a shader that both bring the noise functions along do not compile, and three.js draws everything else without a word on the page. The checking script has to read the console.
- **Drawn larger than life, and said so on the page:** mountains, thickness of the air, height of the clouds.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates.

## 2026-12-24 · LL-46: A black spot on Mars, from three pixels below zero (Claude)

- **Observation (from another branch's check):** now and then a black spot with an orange rim hung in the picture on Mars. The HDR picture held values below zero, and the new bloom spread them over a hundred pixels. Before LL-42 they were single dark pixels nobody saw.
- **Cause:** pebbles thinner than a pixel. With multisampling a varying is worked out at the middle of the pixel, which lies outside a sliver of a triangle, and runs past its limits. "Share of sunlight" became negative. On the Moon the ground did the same, a little.
- **Change:** the shares are clamped in the shaders of stones and ground, and both the bloom and the last pass drop whatever is below zero, not a number or beyond 60 000. `grep` found the same trap already noted at the grass: a remark in one shader does not protect the next.
- **Check:** read the HDR target back and count values below zero, over many views. Counting needs no good eye.
- *Not covered:* a real graphics card. How far varyings run depends on it.

## 2026-12-24 · LL-47: A moon that breaks by itself (Claude)

- **What:** `src/nbody/rubble.js` holds Phobos together by its own gravity, contacts, friction and weak bonds. Mars is a point mass. No line of code says when it breaks. On today's orbit it holds, near 5,600 km it is drawn out and torn.
- **Trap: a correction that hid a bug.** The tree was asked for the pull on `n` boulders, but the argument counts tree nodes. The outer boulders felt no gravity at all. The mean pull was then subtracted "to keep the momentum", which spread the error evenly and made it look like a small constant. Only a comparison with the exact sum, boulder by boulder, showed it. **Rule:** measure what a correction takes away; if it is not tiny, it covers something.
- **Trap: strength per bond.** The same strength per bond makes a heap of many small boulders weaker than one of few large ones. It is scaled with the number of boulders now, so that every graphics setting breaks at the same place.
- **Surprise: the light decides.** The first version broke in the shadow of Mars and nobody could see it. The orbit now arrives so that the heap is let go at a time of day from which it breaks in the sun.
- **Surprise: too far away.** Following the longest piece, the camera went back 600 km and the break-up was a smudge. It keeps to the middle of the debris now, 70 to 400 km away.
- *Not covered:* a real graphics card, a real phone, a headset. The boulders are spheres to the calculation, whatever they look like; the craters of Phobos and its true, longish shape are left out.

## 2026-12-24 · LL-48: The giants from raw Hubble exposures, and a hole in Jupiter (Claude)

- **Surprise:** finished maps of the outer planets lie on servers that are closed to us, but the telescope's raw exposures are in an open bucket. A dozen of them cover one turn of the planet. Edge of the disc, the IAU's rotation and Minnaert's law are enough to turn them into a map: `tools/worlds/build-giants.py`, two minutes a planet. The Great Red Spot, the storm of August 2020 and Neptune's dark spot are the real ones.
- **Trap: a fit without a range.** How much the edge darkens cannot be measured where every pixel is near the edge. Fitted there all the same, it gave Jupiter turquoise poles. Latitudes now count by how much of the range they cover.
- **Trap: exposures of nothing.** Two of Saturn's 44 exposures had lost the planet. They made orange clouds in the map. A table with the brightness in the middle of each one found them at once.
- **Decision:** rings are a table of depth and brightness by radius, asked by the rings themselves, by their unlit side and by the globe for the shadow on it. Saturn's comes from the same exposures. In 2026 the Sun stands low over the rings, so the shadow is a narrow dark band, as it really is.
- **An old hole, found while looking at the approach:** from 900 km down to the clouds there was only black sky below Jupiter and Saturn. The deck of clouds was drawn with the mean radius, almost a thousand kilometres above the eye, because both planets are flattened. Lengths near a flattened globe must come from the place itself.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. The clouds do not drift with the winds.

## 2026-12-24 · LL-49: Every dot is a place (Claude)

- **What:** any star, nebula or galaxy on the screen can be clicked, flown to and landed on, up to the Sloan Great Wall. 600,000 galaxies got stars and planets without a byte of data: a star is a function of galaxy, cell and number, and its name is that address.
- **Decision: ask the whole list.** Picking runs through all visible stars and galaxies on the processor, in 64 bits, once per click. 5 to 21 ms on a slow machine, no picking picture, no tree to keep up to date. It also works a billion light-years from home, where 32 bits are off by whole light-years.
- **Trap: a name taken twice.** `find('Andromeda')` is the constellation, so "land in Andromeda" said there was nothing to land on. Ask for the kind of thing that is wanted, not for the first thing of that name.
- **Trap: checking every kind, not a few examples.** Going through all 5,782 named things showed seven stars with planets but without a single measured orbit, so with nothing to land on. No sample had one.
- **Surprise: right and hardly visible.** The first survey galaxies had correct arms and were almost black: 9,000 points do not make a surface. One point in ten is now a wide, faint haze that stands for all stars too faint to tell apart.

## 2026-12-24 · LL-50: Invented worlds get computed air (Claude)

- **Decision:** the planets of other stars use the same air, clouds, rings and giants' clouds as the Solar system. How deep and how high their air is follows from the pressure, temperature and gravity the page already gave them (`src/solar/exoair.js`), so a new kind of world needs no look of its own. Everything that comes out of `worldOf()` gets it.
- **Gas planets looked like wood.** One noise bent the bands and a steep ramp coloured them, which draws growth rings. Now the place is carried along by the wind in six steps, each smaller, before the bands are read, and brightness and colour go their own ways.
- **Trap: thin air shows the triangles.** Where the air is thinner than the gap between a ball and its triangles, the way through it is wrong in the middle of each triangle, and the planet wears a net. The way now ends at the ball itself, not at the triangle.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates.

## 2026-12-24 · LL-51: The small dots are places, too (Claude)

- **What:** all 48,000 dots of the Solar system's belts and comet cloud, and those round other stars, can be clicked, flown to and landed on; satellites can be visited.
- **Decision: one place kept, not 48,000 bodies.** The dots stay a drawing on the graphics card. The one somebody goes to takes the seat of a sleeping body, exactly where its dot is, and the ship, the ground and the laser know it as a body like any other.
- **Trap: a flag that means something else.** Planet billiards calls a body molten when its radius is not the one it had when the page was opened. A body that changes its seat has another radius, so nobody could land, and nothing said why. The cause was three files away from the change.
- **Trap: a test that tests itself.** To save time the browser check skipped all drawing while it wound time forward, and with it the painting of the planets' maps. Every ground was black, even the Moon's, and it looked like a fault of the page. Comparing with an untouched body on `main` told the two apart.
- **Trap: a new body in the catalogue changes every saved file.** Checkpoints list the bodies by name. The extra seat made older ones unreadable, and after a visit to an asteroid the parallel universes no longer started. A checkpoint now leaves the seat out.
- **Trap: a cost without a ceiling.** Expedition fuel grew with the square root of the distance round one star. A comet at 36,000 AU cost more than the largest tank holds, and more than another galaxy.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates.

## 2026-12-24 · LL-52: What only breaks between two features (Claude)

- **What:** pull requests #153 to #166 were tried together: 206 ordered pairs of features started one after the other in a headless browser, each time comparing what the page says about itself, plus whole flights with a landing by hand. Every feature worked alone. Nine faults lay between them.
- **Faults of one kind: something still waiting.** A flight to a survey galaxy waits for the catalogue; whoever chose something else meanwhile was carried off all the same. The card of a clicked dot stayed open over the next idea. **Rule:** whatever can wait needs one owner, and every way of going elsewhere clears it.
- **Trap: "today" came a moment too late.** After the galaxy collision the clock went back to zero only after a short wait. Until then the page took the planets away again, and the chosen idea with them. State that others read must be right before the first `await`.
- **Trap: a pause without a name.** The page paused by setting the flag instead of using `cameraPause`, so it counted as held by hand and the planets stood still after coming home from the collision.
- **Trap: the empty seat again (LL-51).** The sleeping body for asteroids counted as destroyed, so every system of another star looked tampered with and visitors there could not see each other. Found by reading; the rule is now `untouched()` in `src/bodies.js`, with a test.
- **Measurement: graphics memory at the start, Standard:** about 440 MB of textures, now about 305 MB. The measured maps of the Earth and Mars stayed on the card after the globes had been painted from them. three uploads a disposed texture again by itself, so letting go is safe.
- **Trap: a preview server that is older than the build.** `vite preview` kept serving the page of an earlier build into the same folder, and a finished fix looked broken. Restart it after each build.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates; three features in a row.

## 2026-12-25 · LL-53: Why Würzburg looked like a toy (Claude)

- **What:** Thomas called landscape, houses and people on the Earth "totally unrealistic". Eight fixed places were looked at before anything was changed. Two things did most of the damage: every house wore the same grid of windows with bright shutters, garages and churches too, and the ground between the houses was bare earth, even on the market square.
- **Cause of the bare earth:** a satellite pixel of 10 m in a town mixes roofs, streets and gardens into brown, and the ground took that for soil. More texture detail (#93) had only made the wrong thing sharper. Now the houses say what lies between them.
- **Decision: the old centres are found, not listed.** Pitched roofs over a third of the ground, 140 m around: that rule alone finds Würzburg, Lohr, Marktheidenfeld and Wertheim within about 300 m of where they are, and village centres, too. A first try with circles typed in by hand paved half of Lohr's outskirts.
- **Trap: windows must fit their wall.** A grid in metres cuts windows off at corners and under roofs. The wall is divided evenly by whole storeys and axes instead.
- **Trap: added later, turned twice.** Chimneys come after their house; hung into its group they took part in a turn of the ground (`carry`) that their numbers already contained, and floated beside the roofs.
- **No new texture unit:** the yards travel in the alpha of the satellite's picture, since the ground's shader is near the limit of 16. All ground materials now share one copy of that picture.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. In software rendering two pictures of the old town took as long as before (2.4 and 2.1 s).

## 2026-12-25 · LL-54: Few cars, and ones that give way (Claude)

- **What:** the streets of Würzburg were full of cars. Counted in the code: 130 driving, and a parked one in 42 % of all gaps along both kerbs, which makes hundreds within 260 m in the old town. Now 14 drive (5 on Low) and at most 10 are parked. They can be rammed, shoved on foot, and push each other.
- **Decision: a car is a body only after the first knock.** Until then it is a point on a route, as before; the first impulse turns it into a rigid body (`src/earth/wrecks.js`) and takes it off the street. That keeps the cost where something happens and the traffic model untouched. The rover meets it through one new contract, `yields` on a solid (`car-physics.js`): speed there, how easily it gives, and an impulse.
- **Realistic momentum was no fun:** the rover weighs less than a hatchback and nearly stopped. In a crash it now counts four times its weight (`RAM`), which is written on the page as invented. A bus still stops it.
- **Draw the details, do not model them.** Windows, lamps, gaps, handles and wheels are one drawing per kind, laid over a lofted body from four sides. That looks far better than more corners did, and the same drawing serves the coarse far model.
- **Traps:** a canvas scaled to 0..1 draws no text, for its font would be smaller than a pixel. A list that is rebuilt every 60 m (parked cars) brings back what was knocked away, unless it remembers. A floating car is nearly still and must not fall asleep, or it never sinks.
- *Not covered:* a real graphics card, a real phone, sound by ear. Other visitors see their own cars, not ours: the wrecks are not shared. Buses and lorries do not drive for now: their old, plain shapes looked wrong beside the new cars.

## 2026-12-25 · LL-55: People who are not made of clay (Claude)

- **What:** the people on the Earth were sculpted by formula out of simple muscles. That works for sheep, not for faces: one sees in a tenth of a second that a person is wrong. They are now twelve dressed bodies from MakeHuman (CC0), fitted, dyed and given an age by `tools/earth/people/`, on the same seventeen bones and the same computed movements as before.
- **Decision: measured bodies, own movements.** `planFrom()` in `src/earth/bodies.js` needs only the joints of a body; walking, sitting and drinking then fit every height. The sculpted people stay as a stand-in where the files cannot be loaded, and in the simplest picture level.
- **Decision: one stack of 20 pictures instead of a picture per person.** Cloth is stored as lightness and folds only, and is dyed per person, so nine outfits give hundreds of combinations. The price is about 110 MB on the graphics card (20 x 1024 x 1024, not compressed), only near mapped towns. If a phone runs out of memory, this is the first thing to compress (KTX2).
- **Trap: a file format guessed from its names.** The lists of body shapes store each number as the step from the one before. Read as plain numbers they changed nothing but two corners by the eye, so every face was the same and had a spike in it. The spike was looked for in brows, lashes and weights first. If all variants look alike, check that the variation arrives at all.
- **Trap: whole numbers through a varying.** An eye colour of 2.0 arrives as 1.9999998 and flickers between two pictures. Round before `floor` and `mod`.
- **Trap: what is told by height must be told on the average body.** Trousers were found by "ends below the waist"; on a taller body jeans became part of the jacket.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates.

## 2026-12-25 · LL-56: Bridges nobody could reach (Claude)

- **What:** The bridges near Würzburg looked absurd, nobody could get onto them, and all streets looked the same. The map was not to blame.
- **Cause 1: a flag read at the wrong place.** Overture says from where to where along a street a bridge goes. The build asked only at the middle between two junctions, so bridges were missing or ended in the wrong place: 406 before, 1076 now.
- **Cause 2: heights every 25 m know no embankment.** Road and bridge lay at the same height there, and 307 of 406 bridges lay flat on the ground. `build-grades.mjs` now gives every crossing its headroom, raises the upper way, sinks the lower one and lets both run out along the network; the ground follows the streets.
- **Trap: two rules that feed each other.** "Raise what is above" and "sink what is below" chased each other up to absurd heights where ramps are close together. Who has to rise is now decided once, in the first round, and the build stops if anything moves by more than 10 m.
- **Trap: a hole in the index.** A bridge was found by the 50 m cells its points lie in. Where it cut the corner of a cell there was no deck for a metre or two, and whoever walked there fell into the river. No picture showed it.
- **Lesson: walk over all of them.** Pictures of ten bridges looked fine while hundreds had a step at the end. A test (`tests/roads.test.mjs`, about 5 s) now crosses all 810 bridges for feet and cars both ways, on the page's own heights. It found the hole above, decks that went on past their end, and parapets across slip roads.
- **Trap: the driver is not where the car is.** At the wheel the visitor's height was that of the bare ground, so getting out on a bridge put them in the river below it. Only driving there with the keys in the real page and pressing E showed it.
- **Trap: faces lit from behind.** With `DoubleSide` a face wound the wrong way is lit as if it looked down: kerbs on one side glowed as green as the meadow below.
- **Left over:** in the interchange near the Berliner Ring two slip roads lie so close that one comes up through the edge of the next (steps of 0.8 to 2.4 m); seven more bridges have a kerb of about 0.5 m.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates.

## 2026-12-25 · LL-57: The vineyard was a brown hill (Claude)

- **What:** the ship lands "in the vineyards above the town", and there was not one vine. The satellite's land cover knows no vineyards: it calls the Stein partly wood, partly meadow, partly field. OpenStreetMap has every parcel, with the variety of grape, and 18,000 single trees, 143 km of tree rows and 87 km of hedges besides. All of that now goes into `land.bin` and `plants.bin` (about 1 MB together).
- **Decision: people's map before the satellite's.** `cover()` asks the mapped land first and the satellite second. Only water stays the satellite's, because the heights along the river were fitted to that.
- **Decision: runs, not cells.** 10 million cells of 5 m with a parcel number each are 300 kB as runs of equal cells, and are back in memory in a tenth of a second, both maps together.
- **Rows without a list of rows.** A lattice turned by the parcel's angle goes on from one square to the next, so any square can be planted alone and the rows still meet. Three stages (every leaf to 26 m, cards to 84 m, plain walls of leaves beyond) plant half a kilometre in 0.2 s in all, spread over the pictures.
- **Trap: a tint for the leaves paints the wood, too.** Colour per instance multiplies trunks and posts as well. The leaf's colour belongs into the vertices, only the variation into the instance.
- **Look at the data before the shader.** Twice now the ground was brown because nobody knew what stood there (LL-53), not because its texture was poor.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. One walks through the rows as through a bush, and the vines have summer leaves all year, as the trees do.

## 2026-12-25 · LL-58: Why the ground flickered on the way down (Claude)

- **What:** on every landing the ground flickered. There were two causes, and only one of them was the obvious one.
- **Cause 1: more detail than pixels.** Houses, trees and scanned ground are smaller than a pixel from the air. MSAA smooths the edges of triangles, not what a shader or a cut-out leaf does inside them. `src/surface/steady.js` now shifts the camera by a part of a pixel in each picture and mixes in the pictures before, moved to where the ground is now (temporal antialiasing). It runs in flight only, not on foot. `?steady=0` switches it off for comparing.
- **Measurement: share of pixels that jump by more than 6 of 255 levels** while the camera glides, Würzburg, before and after: 33 % and 0.0 % from 1200 m, 5.8 % and 0.0 % from 200 m. The picture is a little softer for it, sharpened again at the end.
- **Cause 2: never divide by `v.w` of a point on the far plane.** The near plane shrinks with the height (`alt * 0.05`) while the far one lies hundreds of kilometres away. In 32 bits `w` of the unprojected point then rounds to exactly 0 at some heights and not at others: 89 % of the heights between 1 and 12 m over the Earth, 18 % between 12 and 60 m over Mars. In those pictures haze and contact shadows dropped out, so they switched on and off all the way down. A direction needs no `w`: `v.xyz / -v.z`, or `normalize(v.xyz)`. Before the smoothing it looked like a flicker, with it like black dots that stayed.
- **How to measure flicker:** single screenshots never show it. Stop the clock, move the camera by a known part of a pixel, move the pictures back onto each other and count what still differs.
- *Not covered:* a real graphics card, a real phone, a headset, and what the extra pass and its targets cost in frame rate. The clouds from above were not measured by themselves.

## 2026-12-25 · LL-59: Fields that grow something (Claude)

- **What:** two thirds of the open country round Würzburg are fields, and they were bare, brown-green ground. Now wheat, barley and beet stand there, up to 520 m away.
- **Decision: ask the picture, not a dice.** The map has fields only as large blocks. The satellite's picture of June shows every strip in them, so its colour says what grows there, and strips come out where they really are. Which crop it was remains a guess, and is called one.
- **Decision: a carpet with ears on top.** Real wheat has 400 ears per square metre. A closed carpet at two thirds of the height, and only as many ears standing out of it as one can tell apart, looks full with a hundredth of that. Vines and crops share one module for planting (`src/earth/rows.js`).
- **Trap: a satellite's colour is not a leaf's colour.** Used directly it is far too dark and too pure, since a pixel of 10 m also holds the shadows between the leaves. It now chooses between three colours instead.
- **Trap: dark lines between tiles** were the side faces of neighbours a few centimetres higher. Their normals now point up, like those of the top.
- **Left over:** borders between two crops run in steps of 2 x 4 m, which one sees from above.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. It is June all year.

## 2026-12-26 · LL-60: The town had its real streets and somebody else's houses (Claude)

- **What:** the houses round Würzburg were boxes: true footprints, but two thirds of the heights guessed and every roof made up. The cathedral was a barn. Bavaria gives away its official 3D buildings (LoD2, CC BY 4.0), with every wall and roof as surveyed. 162,500 of them now stand there, and one recognises the cathedral, the Residence and the fortress.
- **Decision: polygons in the file, triangles in the browser.** Gigabytes of CityGML become 15 MB in squares of 2 km when a house is a list of corners (2 cm steps) and rings that point at them. Shared corners also tell which edge of a roof is an eave, a gable or a joint, so the overhang and the gutters are worked out while drawing.
- **Decision: boxes stay for what is far away, for the car and for low quality,** but cut from the same outlines, with measured eaves and ridges, so that the change at 0.9 to 1.4 km is hard to see.
- **The register also knows the use.** Garage, church, canopy, city wall: less guessing from the size what a building is.
- **Windows only where there is a wall to see.** For each wall the build looks 30 cm outside it whether the house next door stands there, and up to what height.
- **Trap: a new file with the name of an old one.** `src/earth/shapes.js` already held the outlines of the cars; writing the new module over it broke the page. `git status` showed it as changed instead of new. Look before choosing a name.
- **Cost:** 1.1 million triangles in and round the town became 1.8 million. After a jump of 2 km all the squares that are missing take up to 0.8 s of computing, spread over the pictures (in this container, without a graphics card).
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. The ground still has heights every 25 m, so a house on a slope can stand somewhat too high or too low.

## 2026-12-26 · LL-61: Houses need a garden (Claude)

- **What:** after LL-60 the houses were right and still looked like models on a green cloth, because nothing lay between them. Now they have gardens: hedges, fences, walls, drives, paths, trees and mown lawns.
- **Decision: plots from the houses, not from a register.** Which ground belongs to whom is not open data that we use. Every point goes to the house it is nearest to (Voronoi of the outlines), at most 16 m away, minus streets and mapped land. It is invented and called so, but the borders come out where one expects them. OpenStreetMap's 4,700 walls, fences and hedges come first.
- **Trap: borders of a Voronoi diagram are wavy.** Between two L-shaped houses they are curves, and a curved fence looks wrong at once. Borders to the neighbours are straightened by 2.2 m, those to the street only by 0.35 m.
- **Decision: drives are paint.** They go into the ground's picture of the streets as short extra ones (`createPaving(ways, size, drives)`) and cost no geometry.
- **Lawns made the largest difference,** and cost nothing: the same scanned ground, greener, and without the tall grass of the meadows.
- **Trap: numpy integers wrap round.** `at += m` with an int16 from a file ran over silently and gave wrong streets. Turn what is read into Python's int first.
- **Cost:** on Standard at most 0.1 million triangles more in a suburb (of about 1.5 million), nothing in the old town. Small trees are left out beyond 130 to 1000 m there.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. Gates, flower beds, terraces and play equipment are missing.

## 2026-12-26 · LL-62: Flying low (Claude)

- **What:** near the ground the ship was a cursor: as fast as it was high (72 km/h at 20 m), out of the picture below 120 m, and any nose pointing down began a landing. Now it flies there like an aeroplane, banks, holds its height over hills, and lands only when asked.
- **Decision: the flying is a model of its own** (`src/game/skim.js`), without drawing and without the ground's frame: a place in doubles round the planet's centre, a direction carried along over the globe. So it is tested in node on hills, cliffs and a lap round a small moon, and the frame below may change in the middle of a curve.
- **Never hitting the ground is a slope, not a push.** It looks 0.1 to 5.5 s ahead and takes the steepest slope that anything there needs. The same line with another height above the ground is terrain following. Roofs, towers and woods count as ground as soon as they are built.
- **The landing site was already the scenery.** Trees, houses and animals are built round `S.pos`, which follows the ship. A site without a pad, kept for up to 1.2 % of the radius, is a whole landscape to fly over.
- **Trap: keys that were held before.** A listener that only counts keys while low flight is on misses the arrow key that started it.
- *Not covered:* a real graphics card, a real phone, a headset, and whether houses and trees arrive quickly enough at 1,150 km/h.

## 2026-12-26 · LL-63: Two gliders, painted by a program (Claude)

- **What:** two ships of our own design, Kestrel and Halcyon, next to the old rocket, with fire, dust, spray, wind, the glow of entering the air, and two courses with gates. The shapes and the paint come from scripts (`tools/ships`, Blender as a Python module), so a ship can be changed and baked again without anyone's hand-made file.
- **Decision: the detail is in the picture, not in the mesh.** Panels, rivets, wear and soot are painted in the script, baked once with their shadows in the gaps, and shipped as KTX2. The page only loads half a hull and mirrors it.
- **Trap: shape and pictures belong together.** The unwrapping is made anew at every bake. A new `.bin` with old pictures shows a ship in random colours, and nothing reports an error. Always replace all files of one ship at once.
- **Decision: the way of a race finds itself.** `src/game/course.js` feels its way along the lowest ground or along the water and sets the next gate, so the course needs only a start and a heading. It works as well as its start: with a start beside the river the first gates stood over allotments. A search through the measured heights found a real canyon; the first guess from memory was a plain.
- **Trap: dust behind the ship is behind the camera too.** At 600 km/h everything stirred up under the ship is out of the picture within one frame. It is now stirred up ahead and towed along for a moment.
- *Not covered:* a real graphics card, a real phone, a headset, the sounds by ear, and other visitors, who are still seen in the old rocket.

## 2026-12-26 · LL-64: The bench at the end of time (Claude)

- **What:** a bench, a lamp and a light switch under the catalogue's own sky, while a hundred trillion years go by in under two minutes. Every star goes out at its own time.
- **Decision: nothing is simulated, everything hangs on one number.** The logarithm of the years from today decides about each star in the vertex shader (magnitude, end, kind of end as attributes). So the slider runs both ways and 176,000 stars cost no work per picture on the processor.
- **Decision: the eyes adapt.** At a fixed limit of sixth magnitude the sky is black after some ten billion years, although most stars, the red dwarfs, still shine. The limit now rises to magnitude 12.8 on the way.
- **Trap: a star without a measured distance is not a supergiant.** The catalogue puts such stars at a stand-in distance; taken seriously that made ten thousand of them explode within the first second. Their kind is now guessed from the colour alone.
- **Trap: "the end" needs a tolerance.** The switch only started the next universe once the clock had run out completely, seconds after the last star. Whoever pressed at once got the old sky back. A test script pressing real buttons found it, the pictures had not.
- **Reuse:** `drawnStars()` in `realsky.js` hands out all drawn stars as arrays. `snapshot()` in `startBench` lets a scene of its own begin out of the page's last picture instead of with a cut.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates, the click by ear.

## 2026-12-26 · LL-65: A planet-sized cat (Claude)

- **What:** a cat sits down beside a planet, looks at the visitor and pushes it off a table. The model, the coat and the acts are our own; the fall is the page's ordinary gravity.
- **Decision: "down" is the Sun.** A floor to fall to would have been a fake. A planet stays up because it is fast, so the paw takes nine tenths of its speed, and the fall takes about 0.18 of its year. The joke then needs no special case in the physics, and a test can compare the fall with the time the page states.
- **Decision: an animal from distance fields.** No free cat was good enough, and hands on a sculpting tool are not available here. `tools/cat/shape.py` describes her as smoothly joined shapes, colour and length of hair are functions of the same space, and a script makes the mesh. A correction ("the thigh further back") is one number and a minute of building.
- **Decision: hair in a tiling 3D texture,** read at the place on the resting body. No unwrapping of the coat is needed for it, so no seams and no hair that changes its size at them. Short hair needs a second, finer reading, or it looks like popcorn.
- **Trap: smooth joining webs what comes close.** Chest and forearm, thigh and elbow grew together with a skin that tore when the paw moved. Keep parts apart that move apart, and join with a small radius there.
- **Trap: checked only from where the page's camera stands.** The first version looked right there and was wrong from behind, from the side and with her eyes shut: skin torn at the elbow, a coat of bars instead of stripes, lids like wood. Turn a model all the way round in plain light, near by and in every pose, before it goes live.
- **Trap: a test that skips drawing skips the painters.** Replacing `renderer.render` by nothing while running time forward also stops the pictures of planets that are painted on the graphics card. Mars was a dark ball, in this test only. Draw the first seconds for real.
- **Checked against the neighbours:** the cat after and before 18 other things (galaxies, landing, ship, billiards, oops, Phobos, the frontier, R), in both screen sizes.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. She has no sound.

## 2026-12-26 · LL-66: The universe in a glass (Claude)

- **What:** one zoom over 46 powers of ten, from the bridge in Würzburg into a glass of wine, out among the galaxies and back (`src/glass`). It uses the page's own bridge and the page's own universe; only what lies between them is new.
- **Decision: no scene in metres.** 32-bit numbers cannot hold a bridge and a quark. Every kind of thing has its own unit, and the camera is always one unit away from the middle: the things are scaled, not the camera. Balls are drawn as flat squares with a computed surface, so they stay round at any size.
- **Trap: the ship levels the ground it stands on.** Landed on the coordinates of the bridge, it raised a green island in the Main with the bridge buried in it. The ship now waits on a meadow 360 m away, and only the visitor is moved.
- **Trap: one frame of running clock is enough.** Taking over the Solar system resumes the planets' clock. At 5 days per second one frame is hours, and the zoom came down on America instead of Franconia. Whoever needs a certain time of day has to hold the clock through every handover.
- **Trap: a test that skips drawing skips the baking too.** To save time the test replaced `renderer.render` for the frames nobody looks at. The Earth's map is baked with the same function, so the Earth stayed plain blue. It looked like a bug of the page and was one of the test.
- **Rule: walk round every model in daylight, at arm's length.** The first pictures only showed the way of the camera. From the side the bottle had corners, nothing had a shadow under it, and the parapet was a blur. Nine pictures from all sides showed it at once.
- *Not covered:* a real phone, a real graphics card, frame rates, a headset (it refuses there).

## 2026-12-26 · LL-67: Light at 30 km/h (Claude)

- **What:** on foot in Würzburg light can now keep to 30 km/h. Houses bend, colours shift, one's watch falls behind, a flash crawls over the walls, and a speed camera's light has to catch the runner.
- **Decision: bend the picture, not the town.** For things at rest, what a runner sees is exactly what somebody standing at the same place sees, with the directions shifted (aberration) and the colours changed (Doppler). So the town is drawn as always and one more pass moves the pixels. No vertex of 162,500 houses is touched, and shadows, water and fog need nothing new.
- **Price: the runner sees further round than one camera can.** At 0.87 of the speed of light a screen shows more than half the globe. The picture is therefore put together from one to six, and `views()` in `slowlight.js` chooses them; a test checks that no pixel is left without a picture.
- **Decision: walking speed is counted by one's own watch** (metres of town per own second). That number has no upper limit, so walking and collisions stay as they were, and the town still never measures 30 km/h.
- **Colours need what a photograph does not have.** Running moves infrared into sight. Sunlight there is known (a 5800 K spectrum), the walls are guessed, leaves are bright beyond 700 nm as real ones are. A rule for leaves that was too generous painted green plaster pink.
- **The computed glare is unusable:** ahead it is 43 times as bright at 0.9. It is damped to its 0.14th power, and the tint is raised to its 1.5th. Both are said in the manual.
- **Trap: a clock put forward too early.** The visit begins by day, but the sky's time runs while houses load, days in a second, and some visits began at night. The clock is now set last, just before it is held.
- **Trap: a photo taken from inside the camera's box is black.** Fast-forwarding tests without drawing hid it, because then every photo is empty.
- *Not covered:* a real graphics card, a real phone, frame rates (up to six pictures of the town for one), a headset (it stays off there). People and cars are drawn where they are, not where their light set out, and walls do not stop the flash.

## 2026-12-26 · LL-68: Playing it like a visitor, then leading one (Claude)

- **What:** first steps for every idea (`src/guide.js`), a tidier display, and a way home from an expedition that ends by day above Würzburg, where the finds are on show (`src/solar/approach.js`, `src/game/trophies.js`).
- **Why:** every feature had been checked on its own and worked. Played from the front door, the gaps were between them: an idea started something and nobody said what to do with it, and a trip to Mars ended at night on an island in the Pacific.
- **Decision: the hints watch, they do not drive.** Each step is a sentence and a test on `planetarium.where()` or an event. So a step counts however somebody got it done, and whoever goes elsewhere loses the card after four seconds. A test asks for steps for every new entry in `src/ideas.js`.
- **Decision: bend the aim, not the flight.** The pilot flies straight at a body's centre and lands where it arrives. Now it is given another point to steer at while it is between 30 and 1.2 radii away. That needs no new flight mode, and any touch on the stick ends it as before.
- **Trap: a state that can vanish between two steps.** Giving up an expedition makes `where().expedition` null; a hint that read the bag then threw in every frame, ahead of the ground's own update. Codex found it, the play-through had not. A step's test must survive every state, not only the one it is meant for.
- *Not covered:* a real graphics card, a real phone, and whether new visitors read the card at all.

## 2026-12-26 · LL-69: The journey of a particle of light (Claude)

- **What:** a random walk out of the Sun, eight minutes to the Earth, over the old bridge in Würzburg into the eye of a tourist, who blinks. One card leads through it.
- **Decision: the true page wherever it can be.** Only the Sun's inside and the eye are pictures of their own. In between, the ship's pilot (LL-12) is the camera: it is placed on the straight line from the Sun to the bridge, in true scale, and the landing builds the town behind a white veil. So the planets, the Sun's height over the town and the 8:08 minutes of today are right without anybody setting them.
- **Decision: time is stretched at both ends.** At a steady pace the Earth is a dot until the last twentieth of a second. The clock on the card always shows light's real time and how much faster or slower the picture runs.
- **Trap: the way to an eye has things on it.** First a saint's statue stood between the Sun and the tourist, then a lamp post. The tourist's place is now searched along the bridge for a free line towards the Sun, and that depends on the hour.
- **Trap: nobody stands still.** The place of the eye taken from the resting body was a hand's breadth off, because standing people sway. The eye is now carried by the head bone of the movement just drawn, and its skin matches the tourist's.
- **Trap: on a tall screen the card covers what the camera aims at.** The aim is raised by a third of half the height, in space, on the ground and in the eye alike.
- *Not covered:* a real graphics card, a real phone, a headset, the full eight minutes in real time. The 170,000 years (Mitalas & Sills 1992) are quoted from memory; only the reference could be found, not the text.

## 2026-12-26 · LL-70: Würzburg rolled up into a tube (Claude)

- **What:** 4.6 by 6 km of the town roll up round the visitor, until the fortress hangs overhead and the Main flows in a circle.
- **Decision: bend the picture, not the world.** Everything on the ground (terrain, water, houses, trees, people, cars) is drawn by some thirty different shaders. Each gets the same few lines at the end of its vertex shader: from `gl_Position` back to the view, bend, project again. Walking, houses, light and shadows know nothing of it and stay flat. The camera is always at the bottom of the tube, so what is near by is unchanged.
- **Decision: search the seam.** A program tried pieces of the map until the river left at one edge where it came in at the other, with the same direction of flow. The hills are off by 25 m on average; that is a cliff, and a joke, not something to smooth over.
- **Trap: what is far away is now in full view.** The ground is coarse in the distance, because one used to look along it. Overhead one looks straight at it, so beyond 600 m there is an even grid of 20 m.
- **Trap: three.js leaves out what is behind you.** Its test knows only the flat place. The tube brings its own for each object, except for the pictures of the shadows, which are taken of the flat town.
- **Trap: water counts on being flat.** Mirror image, waves and foam all used "up". Overhead the river was black with stripes until each point got its own "up".
- **Trap of the test:** pictures looked wrong (black sky) only because the test left out some of the render passes to save time.
- *Not covered:* a real graphics card, a real phone, frame rates. Not available in a headset.

## 2026-12-26 · LL-71: Conquering planets, with a family (Claude)

- **What:** a flag can be planted on every world but the Earth, the people there object and are talked round, and somebody of a city world may be courted in the manner of Zeus; the children are demigods. All invented. Rules and words: `src/game/empire.js`; the ground: `reign.js`; the look: `reign-view.js`; the crowns seen from space: `src/solar/crown.js`.
- **Decision: a siege is an argument.** One wins by persuading, and shooting sets one back. What happens behind the clouds stays there, a no is final, and nobody is asked who has not been greeted before.
- **Decision: sculpt with the tool that is already there.** The first statue was put together from capsules and boxes and looked like a shop dummy whose feet hung in the air. The mesher of the creatures (`creature-mesh.js`) melts the same capsules into one skin; 60 of them make an astronaut cast in one piece, in about 0.4 s without a graphics card, once.
- **Trap: fitting a wreath by measuring the mesh.** "The highest part of the head" was an ear, a frill or a horn for four of six peoples. The thickest muscle on the head bone is the skull for all of them.
- **Trap: E means the nearest thing.** Next to the ship the rover came before the objector, and a demigod who always walks beside one came before everybody else. Whoever adds something to E has to ask what else stands within reach, all the time.
- **Checking:** pictures from the front, the back, the side and up close, in daylight, found what five rounds of tests had not: floating feet, beads beside the points of the crown, a wreath over the head.
- *Not covered:* a real graphics card, a real phone, a headset, the sounds, and a flight all the way to a city world (its ground was entered directly).

## 2026-12-26 · LL-72: The bench was in pieces, and a square that is not a number (Claude)

- **What:** Thomas called the bench of LL-64 broken. It was: put together from a kit by reading its coordinates, with arm rests and a bar floating in the air. The new one is our own design, cast iron and weathered slats, from a script (`tools/bench/bench.py`, Blender as a Python module).
- **Trap: a model checked only where it stands was not checked.** All our pictures showed it small, dark and from behind, and nobody looked twice. Every new model now gets four views in plain daylight, near and from all sides, before it goes into a scene.
- **Trap: `pow(x, 2.0)` is undefined for a negative x.** The software renderer gives the square, other chips may give "not a number", which spreads through reflections and glow until whole objects are black. With a strict `pow` put in its place, the bench, the switch and the nebula went black here too. Whether a real iPhone does it is not known. Five places squared that way, two of them in the city. `tests/shader-powers.test.mjs` finds new ones.
- **Reuse:** the strict test needs no phone: wrap `WebGL2RenderingContext.prototype.shaderSource`, replace `pow(` by a function that returns `uintBitsToFloat(0x7fc00000u)` for a negative base, and look.
- **Trap: baking hidden corners with the full material** took eleven minutes, with plain grey a tenth of it.
- *Not covered:* a real graphics card, a real phone, frame rates.

## 2026-12-26 · LL-73: A workshop behind the sky (Claude)

- **What:** at the edge of the universe the sky is a painted canvas with a tear, and behind it lies the workshop of the planets, with a crew on its coffee break and a gravity lever that sets the real `gMult`.
- **Decision: the room is drawn into the tear,** with the camera turned into the room's own metres (a metre in there is 200,000 kpc out here), only in the rectangle of the screen the tear covers. So one looks in before one flies in, and there is no cut. From inside, the universe is one still picture looked up by direction: drawing it live would cost a second scene per frame for something that does not visibly move.
- **Gravity below zero was never tried before:** `Math.sqrt(g)` and `g ** 0.5` in displays and in the pull of the galaxies gave NaN. Whoever opens a slider to negative numbers has to look for roots first.
- **Trap: compressed pictures come in blocks of 4 x 4.** KTX2 with other sizes fails only on some machines, with a GL error and a black surface.
- **Trap: one box round two tables.** A rubber duck sat in the air between them. Take the obstacle from the model's own bounds, and look at every object from close by and from all sides: from the door the room looked finished, close up the tear was paper triangles.
- **Trap: two rooms, two floors.** The canvas outside hung 1.65 m higher than the room drawn behind it, because one was placed at eye height and the other on the floor. It passed for a view until a second look: the picture in a window has to be checked against the window's own edge.
- **Tear in cloth:** one ribbon that starts on the ragged edge and curls outwards by its arc length looks like cloth; a triangle per tooth looks like a Christmas tree. The way out has to be smoothed over the teeth, or the ribbon crosses itself.
- *Not covered:* a real graphics card, a real phone, frame rates. In a headset one cannot go in.

## 2026-12-26 · LL-74: Music and a radio (Claude)

- **What:** a soprano between the stars, a radio with three stations in the rover, all from files on our own server, nothing loaded before the sound is on.
- **Trap: a licence field is a claim, not a licence.** On archive.org, albums of well-known thrash bands (Slayer, Megadeth, Meshuggah) are marked CC0 or public domain by whoever uploaded them. Only recordings whose uploader is the band, the orchestra or its publisher, or that Wikimedia Commons traces to such a source, were taken. Look at who says it, not only at what it says.
- **Decision: the name appears when a piece begins**, besides the credits and `public/music/LICENSE.txt`. A test compares the list, the files and the licence text, so a recording cannot come in unnamed.
- **Phones let a player speak only after a tap has started it once,** and the volume of an audio element cannot be set on an iPhone. So both players get a moment of silence at the tap that switches the sound on, and fading is done with gain nodes. The first is taken from documentation, not tried on a phone.
- *Not covered:* Claude cannot listen. Thomas approved the recordings by ear from samples; measured were the levels at the output (voice, radio, and silence with the music off). A real phone is still to be tried.

## 2026-12-26 · LL-75: Eight ideas at once, checked together (Claude)

- **What:** the ideas of the day were started one after another in some 400 pairs, the second one always from the search, as a visitor would. Alone, each was clean. Eight faults lay between them, most of one kind: a mode that owns the page (the workshop, the particle of light) did not know about the ways past it.
- **Rule: the "Ideas" clear the table first (`afresh`), the search did not.** Entries of the search now come out of the workshop, the light and the glass before they run (`outFirst`); an entry that may stay says so with `stay: true`. The API does the same in `leavingFirst`. A new mode that takes over `frame()` belongs into `comeOut()`.
- **A lever that changes the world needs a way back everywhere:** "Reset everything" put the gravity of the planets right and left that of the galaxies. The eclipse computes its date with real orbits and has to set gravity to 1 itself.
- **Do not ask the last picture where one is.** A race started from the edge of the universe ended beside the Sun: `setShip` decides by the distance of the camera, which was still far away in the frame in which the planets took over. Whoever has just put the ship somewhere says so (`setShip(true, true)`).
- **A negative number under a root, again:** the speed of an impact with gravity below zero (see LL-73).
- **Look at models in a bare studio first.** A page with one sun, one floor and only the model bundles in half a second and takes ten pictures in seven; the whole page needs almost five minutes without a graphics card. Seen that way, the exhibition of finds was grey boxes, and the golden statue showed the steps of its grid (now smoothed after Taubin, which does not shrink it).
- **Trap in the check itself:** "not there after 7 seconds" was mostly a long flight or a landing, not a fault. Wait for the thing, with a limit, before calling it missing. And end old check runs for real (`kill -9`): some went on opening browsers until the memory was full.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates, sound.

## 2026-12-27 · LL-76: What the late review found in fourteen merged pull requests (Claude)

- **What:** the pull requests #161 to #174 had been merged while the automatic review was out of quota. Asked for afterwards with `@codex review`, it named ten faults, one of them serious. All ten were still there on `main` and are mended ([#201](https://github.com/thomasniebler/planetarium/issues/201) to [#207](https://github.com/thomasniebler/planetarium/issues/207)). The tests and checks before the merges had passed over every one.
- **Trap: `geometry.dispose()` in three.js deletes the buffers of all its attributes, also those that other geometries share.** In a page with only three.js, the mesh drawn last vanished for good when another one with the same places went. Taking the shared attributes off (`deleteAttribute`) before disposing keeps them; whoever owns them disposes of them at the end. In Würzburg itself the missing houses never showed up in a check.
- **What was computed from neighbours must not be computed while they are being made.** The sides of a bridge looked at the bridges beside it, of which only those earlier in the list had heights. Two passes: first all heights, then all sides.
- **A promise needs its own end, not any end.** `visit()` took the next landing for its own and heard nothing when somebody steered away. It now waits for the landing it was bound to, and `interrupted` names the visit.
- **What may fail or come late needs a third state.** "Not there yet" was also the answer for a map that never comes (Saturn could not be landed on) and for a picture that arrives after the fields were sown (no crops). Failed is a state, and a late arrival plants again.
- *Not covered:* a real graphics card, a real phone, frame rates; a train pushing a wreck and the sides of the bridges only in tests, not looked at in the page.

## 2026-12-27 · LL-77: The nearest star is a bad speedometer (Claude)

- **What:** flying by hand between the stars with Shift, the speed jumped up and down. The limit was the distance to the nearest star, looked up every tenth picture. Measured in the page (headless Chromium, 45,000 stars, 60 steps a second, three directions, 12 s each): 24 to 33 pictures per flight in which the ship lost more than a tenth of its speed, at worst nine tenths in one. Now 0 to 2, at worst a seventh.
- **Looking the star up in every picture would have cured the jumps, not the swinging:** the distance to the nearest star is a sawtooth by nature. The pace now follows the distance to the eighth nearest, which says how crowded it is here (`src/galaxy/pace.js`), and a star brakes only when the nose points at it.
- **What sets a speed should change as slowly as the speed is meant to.** A minimum over many things changes hands all the time; a rank further back, or a density, does not.
- **Going through every star in every picture is not needed.** A list of those within four times that distance is exact until the ship has left its middle, and is made anew only then.
- *Not covered:* a real graphics card, a phone, frame rates, how it feels in the hand.

## 2026-12-28 · LL-78: A fit must not hang on a slider (Codex, Claude)

- **What:** the rotation curve can be compared with 16 measured speeds, with a halo fitted to them. The first version scaled the halo of the running simulation. With *Dark matter ×* at 0 there was nothing left to scale: the fit said "halo mass × 0" and missed by 69 km/s instead of 3.7, although neither the measurements nor the visible matter had changed.
- **Rule: what is compared with measurements gets a model of its own,** built from the defaults (`reference` in `src/galaxy/rotation-fit.js`), not the live object a visitor can turn. The test with invented data passed all the same, because it never touched the real potential: test the fit once with the production model at the ends of every slider.
- **Trap: `hidden` loses against `display: flex`** in our own style sheet. The old legend stayed and named colours that now meant something else.
- *Not covered:* a real graphics card. On phones the chart is hidden, as before.

## 2026-12-28 · LL-79 · A worker can fail before its first reply

Frontier caught constructor failures but sent the request outside the try block. A synchronous send exception could leave a mounted modal without a returned controller. The error handler also retained the failed worker until exit. Keep cancellation, handler removal and termination in one place. Test a throwing send, both receive errors and callbacks queued before exit ([tests](../tests/frontier-loader.test.mjs)). These fake workers verify ownership only. Browser GPU reclamation still needs a device run.

## 2026-12-28 · LL-80: Draw another state, do not install it (Claude)

- **What:** Two realities (#218, #219) moves the planets through 365 days while the running Solar system has to come back exactly. The lateral drive installs a checkpoint and later puts the old one back. Here the simulation is only held, and `computeDisplay()` in `src/solar/system.js` takes the places from the tracks. There is nothing to restore but camera and ship: positions, velocities, accelerations, masses and date were bit for bit the same after leaving, compared in the page.
- **Rule: for a view that only looks, override what is drawn and leave the state alone.** Install a state only when one goes on living in it.
- **Look at what a number means before explaining it.** After a year with a heavier Jupiter the planets from Jupiter outwards are 170,000 to 195,000 km off, nearly all by the same: relative to the Sun, and it is the Sun that was pulled away. The panel says so.
- **Measured:** both histories, 29 bodies, 365 days at 256 steps, took 0.8 s in Node in the cloud container. 512 steps change the largest separation (Jupiter, 193,000 km) by 15 km, those of the other seven planets by less than 1 m, Pluto's by 6 m.
- **Trap in the check: a stopped draw loop hides what happens while one waits.** The page was checked with its loop halted and single frames on demand, and none of them fell between opening and the worker's answer. There every frame threw, and the picture stood still. The Codex review found it. With the loop running and the answer held back for 2.5 s: 0 pictures before the fix, 124 after it. Look at the waiting state with the real loop as well.
- *Not covered:* a real graphics card, a real phone (only an emulated iPhone 15), frame rates, sound, a headset.

## 2026-12-28 · LL-81: Keep the secret where the picture is made (Claude)

- **What:** the history of a silent civilization among the real stars (#220, #221), as it happened and as Earth has received it.
- **Decision: one function makes the year's picture, and everything else only shows it.** Figures, names, the sentence, the list and the script answer all take `pictureAt()` (`src/galaxy/silence.js`), which filters through `observe()` first. A test can then search everything a view may say for the names of stars not heard yet, in every quarter of a year. Hiding things in each drawing routine would have needed a test for each.
- **Small leaks to think of:** which of two overlapping names wins, the colour of a daughter settlement, and where a probe is bound for.
- **Trap: a limit of the camera outlives the view that set it.** Leaving next to Sirius, the camera was right, and one frame later 0.6 light-years off: the orbit controls still had this view's smallest distance. Compare after the next frame too, not only at once.
- **Trap in the check: a screenshot with the draw loop halted shows the picture before.** Earth's view seemed to give everything away. Drawing again after a `requestAnimationFrame` cured it; what is visible was then also counted in the scene itself.
- *Not covered:* a real graphics card, a real phone (only an emulated iPhone 15), frame rates, a headset.

## 2026-12-29 · LL-82: Two witnesses for a galaxy, and a file sorted by its slider (Claude)

- **What:** 63,709 measured galaxies of the 6dF Galaxy Survey south of −25° (#227, #228). The table's own star/galaxy flag would have thrown out 9,425 of 64,805, most of them real galaxies.
- **Check a rule where somebody else has looked.** Of the entries that only the spectrum calls a galaxy, 0.59 are among our SDSS galaxies; of those the plates call extended, 0.66; of those with neither, 1 of 12. The test costs seconds and settled what reading the flags could not.
- **A blocked server is not the end of a source.** The original SDSS positions also lie in STScI's public archive. Of 91 GB only two columns are read, 26 MB, in 74 s.
- **Sort by what the slider cuts.** A cutoff in redshift is then the front part of the list: exact, no test per dot, and the same for drawing, pointing and lists.
- **Name things by their catalogue name,** not by their place in our file. The Sloan galaxies cannot be sorted any more, because `SDSS G5` is an address.
- **Trap: a new `far` in the module, an old `far` in a function.** The quasars were gone, and no error said so. Counting what is drawn before and after found it, the picture did not.
- *Not covered:* a real graphics card, a real phone, frame rates there. In software (headless Chromium), median / 95th percentile per picture, with the south against without: phone size on low 29 / 32 ms against 24 / 25, desktop size on high 184 / 190 ms against 168 / 177.

## 2026-12-30 · LL-83: A release that nobody could make (Claude)

- **What:** version 1.0.0 was merged and live, but had no tag and no GitHub release: agents may not create releases here, and the mobile app did not manage it. release-please now does it from a merged PR.
- **Report a step as done after it is done.** The closing notes in #12 and #140 were written in the same script as the release. The release was refused, the notes went out all the same and had to be corrected.
- **Try a release tool offline.** release-please runs as a library with a small object in place of GitHub. That showed before the merge which version it proposes and which files it changes.
- **Trap: it proposes nothing for titles without `feat:` or `fix:`.** Our titles had none so far. The rule is now in `AGENTS.md`; release 1.0.0 takes its notes from the `BEGIN_COMMIT_OVERRIDE` block of the PR that sets it up.
- *Not covered:* the workflow on GitHub itself. PRs it opens with the default token do not start the Check workflow.

## 2026-12-30 · LL-84: A yes or no that the data cannot carry (Claude, with Codex)

- **What:** the stars from which the Earth is seen crossing the Sun, and a published radio search there (#234).
- **Give the edge a class of its own, before filtering.** The band's width depends on the Earth's distance from the Sun, 0.520° to 0.537°. A plain cut at 0.264° would have shown 9 of 110 nearby stars as certain, or dropped them without a word. Codex's rule keeps them, marked, and the page, the count and the script answer read the same field.
- **A null result needs its limits beside it.** The panel says what would have been noticed, and how far out. The part searched is drawn as an outline, because the beam covered only a little of the band's height.
- **Read the paper for contradictions too.** The article dates its pilot to summer 2023 and, once, to summer 2024. The page gives no year.
- **One host for views of the same kind.** The second view out among the stars took over the first one's way in and out (`lookout` in `universe.js`) unchanged, with the camera limits it had already learnt (LL-81).
- *Not covered:* the stars' own motion since the catalogues' epochs, a real graphics card, a real phone (only an emulated iPhone 15), frame rates, a headset.

## 2026-12-31 · LL-85: An order that was in the ruler (Claude)

- **What:** the aquarium for agents, stage 1 of #180: an invented world with fixed rules, three kinds of players and seven measures of order.
- **Run the measure on dice first.** "Signs minded" compared how often somebody takes something at a place with a foreign sign and without. Dice came out at 39 %, although they cannot read. The reason: at their own place one move fewer was on the list, so dice took more often there. The measure now counts against what dice would do with the same list. Dice are at 3 %, and the 26 % that the others seemed to keep to the end turned into 0 %.
- **What survives is not what one hopes for.** Between rounds 30 and 70 signs are minded (31 %), between 900 and 1,200 no longer (0 %). In 16 of 16 runs those who mind signs became rarer, and so did the hot-headed: robberies fell from 11 % to 1 % of all turns. Nobody set that as a goal, but the rules that make it so are ours.
- **Give the player a list, not a rule book.** Whatever it answers, only an entry of the list can happen. That keeps a player from reaching anything else, and it is the place where a language model could sit later.
- **Seeds pay off in the view, too.** A run can be shown at any round by computing it again, in well under a second, without keeping its states.
- *Not covered:* language models, more than 8 seeds, other settings of the rules, a real graphics card, a real phone, a headset.

## 2026-12-31 · LL-86: Green walls, black panes and a laser that nobody held (Claude)

- **What:** pictures from nine places were laid side by side to find what looks least real. Three things showed in nearly all of them: walls in the shade of Würzburg were green, windows were flat and dark, and the cutting laser floated in the air.
- **Cause of the green:** the light thrown back by the ground used the raw colour from the globe's picture (0.22, 0.42, 0.14 on the test page), while the ground itself is painted with a corrected, much paler one (`natural()` in `terrain.js`). It also lay on the setts of the old town. `soilHere()` in `surface.js` now takes the painted colour, and paving where there is paving, checked once a second.
- **Rooms without geometry:** the wall's shader looks through the pane into a box (interior mapping): walls, floor, ceiling, shelves, a door, pictures, a table or sofa. It runs only where a window is near enough to look in. In the evening the same room is lit by its own lamp.
- **Panes mirror the picture of the sky that is there anyway** (`scene.environment`), with an edge of guessed houses in front of it. That picture is dimmed when it serves as light, so the mirror has to undo it (`uMirror`), or every pane stays black.
- **The hand** is one skin from the creatures' modeller, made in a worker (`glove-skin.js`), since it took 0.4 s on the page.
- **Trap: a picture of the surroundings made while drawing is switched off is black.** Our check script skips drawing to save time. A rebuild of the environment in those moments turned all shade black, which looked like a fault of the change. Have it rebuilt once with drawing on before the shot.
- **Try a wall alone.** A test page with four walls and a made-up sky takes 10 s per try, the real town 90 s.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. In software a picture of the old town took as long as before (8.3 s and 8.6 s, one run each, both at once).

## 2026-12-31 · LL-87: Street traffic without a server (Claude)

- **What:** hovering cars on the streets of the city worlds (#68).
- **A timetable instead of a simulation.** Every way is a closed loop, sampled once evenly in time; a car's place follows from the clock. Visitors see the same cars without a message being sent. Only what somebody disturbs (a car that waits, a wreck) is worked out, and it catches up with the timetable afterwards.
- **Right turns only need no traffic lights.** Rings round a few blocks in their own lane never cross each other. A test compares all rings of a neighbourhood instead of trusting the drawing.
- **Compare boroughs by `id`, not by object.** The planet's index hands out new objects; `!==` threw out good ways as soon as two indexes existed. The test "the same for everybody" found it.
- **Trap: a hook behind an unrelated condition.** The rover drove through every car, although the collision boxes were right: `car.js` asked for such boxes only in measured country (`world.town`). The unit test had passed them in by hand. Only driving into a car in the page showed it.
- **Found by Codex in review:** the city's bus overwrote the bus of the Earth in a shared table, so that one had the wrong length and mass there; and a car measured its braking distance from the last sample of its way, not from itself, and could drive past somebody without stopping. Tests now cover both.
- *Measured* (headless Chromium, 4 cores, median not taken, mean of 200 steps): 0.35 ms a picture for 195 cars on low, 1.2 to 1.3 ms for 1,190 on high; drawing not included.
- *Not covered:* a real graphics card, a real phone, a headset, two real visitors side by side.

## 2026-12-31 · LL-88: A house one can walk into (Claude)

- **What:** a spaceport with four rooms on every borough of the city worlds (#68). The first building here with an inside, two storeys and a ramp.
- **One plan, many readers.** Walls, floors and furniture are boxes in one file without graphics. The model, the collision, the rover, the laser and the tests read the same boxes, so a test can walk through the house in Node. It did so before anything had been drawn.
- **Test the walls with strides, not with steps.** At 10 pictures a second somebody who runs covers more than a wall's thickness between two pictures. The collision therefore goes along the way in pieces of 12 cm. The test throws 4,000 random strides of up to 6 m at the walls.
- **A test that walks like a visitor finds the furniture.** The route from the front door to the bar was blocked by a bench. No single check of floors or walls would have said so.
- **Bake lamps into corners.** 60 lamps as real lights would be out of reach on a phone. Summed up per corner, once, they cost a multiplication, and the rooms look the same on both graphics levels. Divide by the exposure, or the lamps glow at night like suns.
- **Borrowed models need the light of the room.** The people in there are the ones from the plaza, whose skin only knows sun and sky. At night they were black in a bright bar until their material got a term for indoors.
- **Cost,** software renderer, 480 × 300, with the port against without: low graphics in the hall 92 / 68 draw calls, 686,000 / 555,000 triangles, 140 / 111 ms per picture; normal graphics, shadows and reflections included, 254 / 200 calls, 6.2 / 5.3 million triangles, 1,420 / 1,089 ms. A real graphics card will differ.
- *Not covered:* a real graphics card, a real phone (only an emulated iPhone 13), frame rates there, a headset, and visitors meeting inside the port.

## 2026-12-31 · LL-89: Meadows that ended after forty paces (Claude)

- **What:** second look at the same pictures as in LL-86. Grass stopped at about 40 m with a visible edge, thin clouds looked like curdled milk, and mown lawns in Würzburg were a flat photograph.
- **A third belt, not more blades.** 140,000 wide, few-sided blades (70,000 at standard quality) reach out to 160 m and fade in from 26 to 48 m, where the dense belt thins out. They read a second, coarser height map (3 m per texel, 384 m across) that is made only when asked for and travels along with the fine one.
- **Far blades need the ground's tone, not their own.** With the shades of the near belt the hills were spotty. The further away, the closer together the tones have to be.
- **Threads need a weak warp along themselves.** Bending the pattern of the veil clouds equally in all directions rolled the threads up into curds. Bent mostly along their own direction, they stay threads.
- **Short grass is a height, not another plant.** The height map's mask holds 0.5 where grass is kept short, and the same blades come out 3 to 9 cm tall. Where the picture from above is green, grass grows also inside the town.
- *Not covered:* a real graphics card, a real phone, a headset, frame rates. In software one picture took 3.55 s instead of 3.43 s (one run each).

## 2026-12-31 · LL-90: Say where one is only to those who can see it (Claude)

- **What:** places and gestures on a world go only to visitors in view (#105), no longer to the whole room.
- **Measure from the receiver, with the receiver's radius.** A shared radius per room would let whoever comes first make everybody else blind. This way a wrong value spoils only one's own view.
- **Whoever arrives must hear of those who stand still.** Sending only those who move is not enough: a pair is looked at when either of the two has moved.
- **Out of view is not gone.** The name stays in the room, the place goes. The page has to forget the old place too, or a figure freezes where it was last seen, and glides across the planet when it comes back.
- **Benchmark the case that does not gain, too.** Distributed visitors went from 0.43 MB/s to none, a crowd in one place stayed at 3.2 MB/s. The second number decides the limits.
- *Not covered:* two real devices, WAN and proxy.

## 2026-12-31 · LL-91: Following a ship that nobody may see (Claude)

- **What:** *Follow* for visitors between the stars (#91).
- **Ask instead of broadcast.** The service still tells nobody where such a ship is. Only whoever follows it asks, every 2.5 s, and the page fills the gaps by letting it fly on as before, never further than to the next answer. In the test the guess was at most 0.25 pc off for a ship that covers 2.5 pc between two answers.
- **A target that moves has no arrival.** The ordinary trip ends in front of its target. Here the course stays, the drive's own rule (speed by distance) keeps the ship 500 AU behind, and the trip ends only when the other arrives somewhere, goes, or one steers.
- **A new use of old data is a new question.** The consent said one may be asked for a place once. Asking again and again is more, so the text says it and an earlier yes no longer counts.
- *Checked* with two pages and the real service on one machine: from the Sun after a ship to Vega and up to its side; a stop between the stars; a turn back to the Sun.
- *Not covered:* two real devices, the real proxy, several followers at once.

## 2026-12-31 · LL-91: Playing 1.0 to the end (Claude)

- **What:** all 23 ideas were started on the live version's code as a visitor would, on a computer (1280 × 720) and as an emulated iPhone held upright; twelve of them also held sideways. Nine were played on past their first hint. No error in the console, but a dozen things in the way.
- **A hint may only name what is in the picture.** "Tap the name Mars" was the first step of the first expedition, and the ship looked at the Earth, with Mars behind it. The hint now has a button that turns the ship (`turnTo` in `src/guide.js`).
- **What one is told to watch must be visible for as long as it takes.** "Watch the seas fill" had the panel in front of Mars. And at five days a second Mars goes a fifth of its way round the Sun in that half minute, while the camera stays: it ended on the night side. The clock now runs at an hour and a half a second there.
- **Panels are tried alone, hints come later.** The hint card lay under the panels of the old Sun and the other histories, at 720 pixels of height. A phone held sideways had "Tap No!" with the button below the edge.
- **Light travel time is not distance.** At the edge of the universe the page said the Earth was seen "36.53 billion years ago", older than the universe. `travelYears()` in `src/galaxy/timetravel.js` turns the distance of today into the time the light took, and says so where none has arrived yet.
- **Whoever leaves a mode says so.** Going from the ground straight to the planets left "On foot" lit and the line of keys empty, since only the ways back into the ship called `showMode()`.
- **A retry must not buy its own time.** The first way round an obstacle for `walkTo()` added more seconds per try than a try took, so a walk that cannot arrive never ended. The Codex review found it, a test now holds the walker in place and waits for the end.
- **Take the way a visitor takes, with everybody awake.** The new spaceport was checked room by room, but on the nearest city world live the Ikkar, who hunt strangers. On the 80 m from the landing place to the front door one was caught twice in four tries and never got there. The idea now goes to the nearest city world whose people leave strangers alone.
- **One list of names is not all of them.** Names behind a planet are hidden in `realsky.js`; the simulated galaxies write theirs in `universe.js`, and "Large Magellanic Cloud" stood on the ground one was landing on.
- **Trick: play faster than real time.** Replace `renderer.render` by an empty function, call `__dbg.frame()` in steps of 50 ms, put it back for the picture. Ten seconds of play took about three on four cores without a graphics card. Beware: what the page paints once with the renderer (maps, surroundings) stays empty if it falls into that time.
- *Not covered:* a real phone, a real graphics card, a headset, sound, frame rates, several visitors.

## 2026-12-31 · LL-92: Lamps that lit nothing (Claude)

- **What:** Würzburg after dark. Every lamp had a bright patch painted on the ground (a flat quad, added to the picture) and lit nothing else: walls, trees and people beside it stayed black. The patch ignored the colour of the paving, and where the ground was lower it hung over the river.
- **Now:** the 12 nearest lamps (7 at standard quality) are lights in the shader of every surface that goes through `patchMaterial` (`src/surface/lamps.js`). Further away the patch remains, at a third of its strength.
- **Camera space saves bookkeeping.** The positions are turned into camera space once per picture (`scene.onBeforeRender`), so a surface needs no place in the world of its own, and it stays right when the ground's frame changes or a second camera looks.
- **Fade by rank, not by distance.** The strength of a lamp goes to zero as it nears the distance of the first lamp that is left out. Otherwise one would jump off whenever another takes its place. A test walks past 40 lamps and looks for jumps.
- **Look at the map's points on bridges.** Lamps beside a bridge were put on the river bed, their heads level with the deck. They now stand on the bridge, inside the parapet.
- **A red sun turned leaves black.** What shines through a leaf was multiplied by the sun's colour, and red times green is almost nothing. It now takes 60 % of the light without its colour.
- *Not covered:* lamps cast no shadows, so a little light passes behind a corner. A real graphics card, a real phone, a headset, frame rates.

## 2026-12-31 · LL-93: Lava is mostly dark (Claude)

- **What:** on molten worlds the cracks in the ground were smooth yellow ribbons of one width, like noodles, and rivers a bright flat band.
- **Draw the skin, not the glow.** Melt carries a dark skin in pieces. Only where it is torn does one see the heat, so the shader first decides where the skin lies and derives the temperature from it. Colour and brightness both follow the temperature (dark red to yellow), instead of one bright colour everywhere.
- **Vary what a pattern repeats.** All seams between the slabs had about the same width. Now most are nearly shut and a few gape, the edges are broken by two finer noises, and the rock beside a wide one is lit red.
- **Average before it flickers.** Where a pixel covers more than the pieces of the skin, their mean takes over, varied over tens of metres so that a river far away is not one flat colour.
- *Not covered:* the glow lights only the ground, not the ship or the visitor. A real graphics card, a real phone, a headset, frame rates.

## 2026-12-31 · LL-94: Landing in the dark (Claude)

- **What:** whoever landed on the night side of the Moon saw nothing. The ship now has a landing light, a floodlight once it stands, and the suit a lamp on the helmet. They go on by themselves in the dark; the helmet's stays off beside street lamps, in cities and during an eclipse.
- **One more light needs no new light.** The shader part for street lamps (LL-92) got two beams. They light everything that goes through `patchMaterial`, without a recompile and at no cost by day.
- **Brightness follows the height.** A real lamp fades with the square of the distance, so one strength is either useless at 1,000 m or blinding at 20 m. The landing light grows with the height squared, up to 1,200 m, and with the slant at which it meets the ground. That is invented, not a lamp one could buy.
- **Fly it, do not only stand there.** The test page shows a site that is ready. The way down has its own heights and no site yet: a condition that asked for one kept the light off exactly when it was needed.
- *Not covered:* the beams throw no shadows and do not light the ship, the rover or water. A real graphics card, a real phone, a headset, frame rates.

## 2027-01-01 · LL-95: A telephone closes the page when memory peaks (Claude)

- **What:** in Würzburg the page vanished on an iPhone: the town showed for a moment, then the whole page was gone. That happened after a night of new effects, none of which had been tried on a telephone.
- **Measure before blaming.** Counted in headless Chromium with a phone-sized page, a visit takes about the same memory before and after that night: some 740 MB of textures, 105 MB of picture buffers and 600 MB in JavaScript. The new effects were not what filled it. They were still taken off telephones first, because that was quick and safe.
- **Look at the peak, not only at what stays.** The walls of the real houses and the railings of the bridges are millions of numbers. Collected in ordinary lists, they held the JavaScript heap at about 330 MB while the town was being built, and again later with the bridges. `src/common/growing.js`, a typed array that grows, brought that to about 130 MB and the most at once (objects and typed arrays together) from about 690 to 590 to 620 MB (two runs each, headless Chromium, software rendering). `Float32Array.from(list, function)` on the heights of the globe made another 50 MB of waste; a loop does not.
- **One run is not a measurement.** The collector decides when garbage goes, so the first run seemed to show that the bridges were the peak. Two runs of each version showed that the houses come first and are larger.
- **Do differently:** run `tools/bench-memory.mjs` before shipping anything that builds large geometry, and ask for a try on a real telephone before several rounds of effects, not after.
- *Not covered:* that this was the cause is likely, not proven. Chromium counts memory differently from Safari, and nobody has measured on the iPhone itself. Textures are still the largest part.

## 2027-01-01 · LL-96: The picture stayed coarse because the town was being built (Claude)

- **What:** on a laptop without a graphics card Würzburg looked pixelated and ran well below 60 pictures a second. The page lowered detail after a single window of two seconds below 28, down to 62 % of the resolution, and never went back. The first seconds in a town are always slow: shaders are translated, houses and bridges built. So a few stutters at the start could leave the whole visit coarse.
- **Do differently:** ask for two slow windows in a row, leave out pictures over 250 ms (something was being made), and come back up after eight quick seconds, at most twice per step so that it does not swing.
- **Give up what one sees least first.** The far grass, half of the lamps and thinner cover go at 42 pictures a second, resolution only at 28, and then to 85 and 70 % instead of 80 and 62 %.
- **Software rendering does not tell.** Leaving out the effects of the night changed a picture by 0 to 7 % there, hardly more than chance. What they cost a graphics chip inside a processor is not known.
- *Not covered:* no measurement on a real laptop. That the loading stutter was what made this one coarse follows from the code, not from figures of that machine (`?fps`).

## 2027-01-01 · LL-97: A settings panel collects everything that had no other place (Claude)

- **What:** the panel had grown to 99 controls, 1,760 pixels high with half of its folders closed. The owner suspected that most were out of date.
- **Checked one by one against the code, none was dead.** Every one still did something somewhere. But 29 were buttons, most of which start something and several of which were also under Ideas or Search. On the ground only six did anything there: graphics, sound, music, its volume, the map and *Forget me*.
- **Ask “where does it work”, not only “does it work”.** Each control now has a rule (`src/galaxy/settings.js`) and is shown only where it changes something: at the start 14 controls are in sight in 555 pixels, on the ground six. What starts something moved to the search; nothing was lost.
- **A duplicate is not always one.** *Go to* looked like the search. But the search leaves the ship and the view from Earth, while the menu steers or turns one's head. It stayed in those two places.
- **Do differently:** a new button goes to Ideas or Search. A new setting needs a rule, and a test fails if a rule is unused.
- *Not covered:* a real telephone, a headset, and whether visitors miss anything.

## 2027-01-01 · LL-98: A game controller is a keyboard with two numbers (Claude)

- **What:** the ship steered with the arrows or by dragging only; A and D did nothing in free flight. Now A and D steer, and a controller works everywhere (`src/gamepad.js`).
- **Buttons press keys.** As with the fingers, a button sends the key of the action. That gave the ship, low flight, landing, walking, the rover and the camera in one file, and no action had to be written twice. Only sticks and triggers needed numbers of their own.
- **One helm for two pilots.** The pilot among the planets and the one between the stars each had a copy of the steering. `src/solar/helm.js` holds it once, so a stick held at the border of a star system keeps steering.
- **Two cameras.** The first try turned the camera of the galaxy view while the planets were on screen; they have their own. The unit tests could not notice. Printing the camera's place before and after in the browser did.
- **Traps:** a button held while the ship lands must not also act on the ground, so every change of mode lets go of everything and waits for a new press. Worn sticks never rest at zero. A browser hides a controller until one of its buttons is pressed, and a press does not count as the click that sound needs. The made-up Escape was called `escape`, so leaving the ship by button did nothing, on the touch screen as well; the review found it, our test had replaced the very function that was wrong.
- *Not covered:* everything was checked with a simulated controller in headless Chromium. No real one, no Firefox or Safari, and nobody has judged how the sensitivity feels. `padMove` in `universe.js` has the numbers.

## 2027-01-01 · LL-99: A telephone closes the page without a word (Claude)

- **What:** Würzburg still closed the page on an iPhone after LL-95. Chromium's figures had shown mostly the JavaScript heap. WebKitGTK, an engine related to Safari's, can be installed on Linux, and its whole process took 3,235 MB at a telephone's size (software rendering, one run each).
- **Compare with an older state first.** The state before New Year's Eve took 3,113 MB there. The effects of that night were not the main cause, though they were the first suspect.
- **What it was:** pictures exist twice, decoded in the page and on the graphics card. Smaller ones on telephones, two samples instead of four, letting go of the page's copy and less of the distant town brought it to 2,635 MB. The simple version takes 1,399 MB. Side by side at a telephone's size the globe, Mars and Würzburg look the same.
- **Letting go has a trap.** A picture that is uploaded a second time is then gone. The measured maps of the baker leave the card on purpose and come back, so they keep their copy. Anything that calls `dispose()` and is used again must not go through `handOver`.
- **Do differently:** where a failure cannot be caught, leave a mark before and look for it at the next start (`src/common/mishap.js`). That also yields a note of how far it came, which a visitor can copy.
- *Not covered:* no iPhone. The figures include the software graphics stack, so the real ones are lower, and the limit at which iOS closes a page is not known. This WebKit could not decode AVIF, so the slopes and lights of the Earth are missing from its figures. Whether the crash is gone only the telephone can tell.

## 2027-01-02 · LL-100: Five hundred people for the price of a place and a moment (Claude)

- **What:** the city worlds (#68) had houses, cars and a spaceport, but empty pavements and bare blocks. Now people walk there, and markets, fountains, playgrounds, freight yards and shops fill the gaps.
- **Bake what repeats.** A single creature works out its bones every picture. For a crowd the same code runs once per people, and walking, standing and talking become a small picture of bone positions. A person then costs a place, a direction and a moment. Where somebody is follows from the clock, so nothing has to be sent to other visitors.
- **Copies are not culled.** The first version added 5 to 7 million triangles to the 8 million of a view, because three.js draws every copy, also those behind one's back, once more for each shadow. Leaving out what is not in view, plainer shapes beyond 75 m, and no shadow for fruit and lamps brought it to 0.5 to 2 million, about 3 million in the middle of a market (High, one run per place).
- **Look from behind.** The stalls were pretty from the front. But whoever arrives sees their backs first, and those were bare brown walls.
- **A corner is where a path goes wrong.** Walking round a block left out the end of each side and cut through the corner of a house. The eye had not seen it in any picture; a test that walks every way did.
- **Do not keep an empty answer.** `livingWorlds` remembered “no city worlds” if somebody asked before the planets had loaded, and then no city was found until the page was loaded anew. Only keep an answer once there is something to answer from.
- *Not covered:* headless Chromium with software rendering only. No picture rate on a real graphics card, telephone or headset.

## 2027-01-02 · LL-101: One world, one way of building (Claude)

- **What:** all city worlds (#68) had the same houses. Now gravity sets the height, heat and the planet's seed the colours and roofs (`src/surface/city-manner.js`).
- **Two seeds.** `spec.seed` also holds the place one lands at, so that every borough differs. Anything that belongs to the whole world has to take `spec.species.seed`, or the domes turn into spires at the next landing. The test page has one fixed seed and could not show it; the code that fills in the spec did.
- **Draw the real list, not examples.** With made-up seeds the styles looked well mixed. Of the six city worlds in the catalogue two came out identical and three styles never occurred. The number in the hash is now chosen for the real six, and a test holds it. Should the catalogue change its choice, that test says so.
- *Not covered:* headless Chromium with software rendering. No real graphics card, telephone or headset.

## 2027-01-02 · LL-102: Invent only where nobody has looked, and look across the border (Claude)

- **What:** invented galaxies that come up as one flies on beyond the surveys (#110, [uncharted galaxies](uncharted.md)).
- **Move the border, do not argue about it.** The plan was stuck, because the chosen part of the sky had been measured by another survey after all. Asking for a second condition, a distance beyond which neither file has anything, took the conflict away. A test now counts all 743,709 measured objects of the page against the rule.
- **A halo of one cell is not enough by itself.** The density needs the four nearest bubbles. Looking at the 27 cubes round a place misses the fourth now and then; density jumped by up to 0.28 at the borders of the grid. Choosing the cubes from the nearest corner, 64 of them, removed it. In pictures it could not be seen, a test on both sides of each border showed it.
- **Structure needs its own scale.** With bubbles of one size the galaxies of the larger cells filled the view evenly and no thread was to be seen. Each class of galaxies now has bubbles that fit its cells.
- **Look where the visitor looks.** The first pictures were nearly black, and two of them showed the wrong direction because the page turned the camera back. Flying there through the page's own controls settled both.
- *Not covered:* headless Chromium with software rendering only. No picture rate or memory on a real graphics card, telephone or headset.

## 2027-01-02 · LL-103: A crowd for the price of five (Claude)

- **What:** P2, second part, of #91: other visitors in full only near by and within a budget for each picture, everybody else as a simple shape.
- **Count draw calls before polygons.** One figure is 27 draw calls, a rover 37, a ship 8. With 22 visitors on Mars, same place, view and date: 310 draw calls before, 121 after, for the whole picture.
- **The first version drew more triangles, not fewer** (446,000 instead of 247,000): an instanced mesh is not culled one by one, so everybody behind one's back was drawn too. Each shape is now tested against the view first, and the far models lose their corners on a coarse grid (ship 14,740 to about 2,500 triangles). Result: 166,000 instead of 276,000.
- **Bake the paint into the corners.** A far ship in the average colour of its texture lost its black nose and was easy to tell apart. One colour per face, read from the painted canvas, looks the same from 75 m on.
- **A pair of pictures needs the same date.** The page's clock runs ahead while it loads, so two runs gave noon and midnight. The comparison sets the date at the landing.
- *Not covered:* frame rate. All of this ran in software rendering, where the time for a picture says nothing about a telephone. No real phone, no headset.
