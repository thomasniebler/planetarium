# Planetarium — development changelog

**From a Solar System simulator to a continuous, explorable cosmos.**

> History through the merge of PR #261 (2027-01-02, 06:50 Europe/Berlin). This is a history of merged changes, not a claim that every change was deployed or visually verified. Based on main's initial commit and the repository's 184 merged PRs; closed unmerged PRs are excluded (e.g. #3 was superseded by #4). For details and evidence, use the linked PR descriptions, reviews, commits and tests.

## Version 1.0.0 (2026-12-30)

The first release: everything in the history below, through #238. **One page from the ground to the cosmic web,** with the measured sky, planets to land on, a car to drive, a game, experiments with recorded inputs, and a number of jokes.

- **Checked:** the tests, the production build, and the automatic review of the merged pull requests.
- **Tried by hand:** part of the list for real devices, on an iPhone and a computer, without an error reported ([release checks](docs/release-checks.md)). The rest of the list is open; errors are fixed in 1.0.x.
- **Licence:** the code is under the [MIT licence](LICENSE); data, pictures and music keep their own.
- **Private or later:** meeting other visitors works only with a private link ([#91](https://github.com/thomasniebler/planetarium/issues/91)). What else waits is listed in [#140](https://github.com/thomasniebler/planetarium/issues/140).

![Multi-layer chronological Planetarium development timeline](docs/images/changelog-timeline.svg)

The image uses one chronological row per merge (event spacing, not proportional elapsed time), with five lanes. The table below adds the goal and delivered result for every entry. Times are merge times in **Europe/Berlin** (CET for this period); the initial direct commit uses its commit time. Merge is not proof of deployment or manual GPU validation. The first-history commit and feature PRs are shown once; commits inside merged PRs are not double-counted.

| Track | Entries | Scope |
| --- | ---: | --- |
| N — Space & navigation | 24 | Astronomy, catalogues, search, one-page navigation, flight |
| S — Science & realities | 34 | Simulations, measurements, experiment tools, Genesis, multiverse |
| R — Worlds & rendering | 47 | Surface materials, geometry, atmosphere, water and visual fidelity |
| G — Gameplay & life | 38 | Rover, interaction, creatures, cities, Earth life |
| E — Engineering & multiplayer | 42 | CI/CD, safety, reliability, multiplayer, retrospective and performance |

## Chronological history (oldest first)

For readability each entry has one **primary** track; many affect other tracks. Goal wording summarizes intent and outcome wording summarizes what was merged, not independent performance or deployment verification.

### 2026-11-17

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 17:18 | [16bc87a](https://github.com/thomasniebler/planetarium/commit/16bc87a) | S | Create the simulation baseline | N-body Solar System with procedural planet textures. |

### 2026-11-23

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 07:47 | [#1](https://github.com/thomasniebler/planetarium/pull/1) | N | Expand beyond the Solar System | Milky Way and Local Group scenes, particle dynamics and rotation curve. |

### 2026-12-01

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 13:31 | [#2](https://github.com/thomasniebler/planetarium/pull/2) | S | Reproduce satellite-clustering research | Thesis scenarios, ground stations, orbit propagation and clustering comparisons. |

### 2026-12-15

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 22:58 | [#4](https://github.com/thomasniebler/planetarium/pull/4) | N | Explore meteor showers | Meteor-stream views and scene backgrounds; transparency and review fixes. |
| 23:03 | [#5](https://github.com/thomasniebler/planetarium/pull/5) | E | Automate releases | Test, build and rsync deployment on main. |

### 2026-12-16

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 08:19 | [#6](https://github.com/thomasniebler/planetarium/pull/6) | E | Repair CI | Node 24 test invocation fixed. |
| 15:49 | [#7](https://github.com/thomasniebler/planetarium/pull/7) | E | Modernize CI | GitHub Actions dependencies upgraded to v7. |
| 19:40 | [#8](https://github.com/thomasniebler/planetarium/pull/8) | N | Unify the Solar System interface | Meteor and satellite layers integrated; old URLs redirect, shared UI and moving sky. |
| 21:41 | [#9](https://github.com/thomasniebler/planetarium/pull/9) | N | Navigate the measured stellar neighborhood | HYG stars, constellations, catalogue galaxies, Earth sky and relativistic ship. |

### 2026-12-17

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 08:04 | [#10](https://github.com/thomasniebler/planetarium/pull/10) | N | Make cosmic-scale exploration richer | Black hole, supernova, archive exoplanets, cosmic web, Big Bang rewind, clusters, god mode, audio and VR. |

### 2026-12-21

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 18:20 | [#11](https://github.com/thomasniebler/planetarium/pull/11) | N | Unify all astronomical scales | One main page; handoff between Solar and galaxy scenes with close-ups. |
| 19:37 | [#29](https://github.com/thomasniebler/planetarium/pull/29) | S | Run reproducible perturbation experiments | Independent simulation forks and Jupiter comparison with step refinement. |
| 19:37 | [#34](https://github.com/thomasniebler/planetarium/pull/34) | S | Share and rewind simulations | Versioned recipes, restorable JSON checkpoints, links and CLI. |
| 19:37 | [#30](https://github.com/thomasniebler/planetarium/pull/30) | E | Explain startup failures | Accessible WebGL and renderer failure messages instead of endless loading. |
| 19:37 | [#32](https://github.com/thomasniebler/planetarium/pull/32) | S | Monitor integrator behavior | Energy, angular momentum and encounter diagnostics; baseline reset on intervention. |
| 19:37 | [#33](https://github.com/thomasniebler/planetarium/pull/33) | S | Explore trajectory sensitivity | Seeded flyby ensembles, worker pool, cancellation and half-step checks. |
| 19:38 | [#35](https://github.com/thomasniebler/planetarium/pull/35) | S | Explore interstellar signals | Fictional transmitters, probe expansion, delayed messages and bounded relays. |
| 19:54 | [#36](https://github.com/thomasniebler/planetarium/pull/36) | G | Make space travel playable | Astronaut, ship, landing, walking, objectives and laser across worlds. |
| 21:10 | [#37](https://github.com/thomasniebler/planetarium/pull/37) | N | Give every catalogued star a visitable system | Seeded invented planetary systems alongside unchanged known planets; find life. |
| 22:05 | [#38](https://github.com/thomasniebler/planetarium/pull/38) | N | Make controls and conventions discoverable | In-scene manual covering commands and measured/modelled/fictional distinctions. |
| 22:08 | [#39](https://github.com/thomasniebler/planetarium/pull/39) | S | Remove the extra research page | Experiment dialog on the main page; cancellable worker and old URL redirect. |
| 22:16 | [#40](https://github.com/thomasniebler/planetarium/pull/40) | S | Make research interactive | Projected trajectories, 3D differences, flyby ensembles and signal replay in Experiments. |

### 2026-12-22

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 06:58 | [#42](https://github.com/thomasniebler/planetarium/pull/42) | N | Improve navigation and time semantics | Search, shortcut, flight-clock ownership and catalogue provenance. |
| 07:42 | [#44](https://github.com/thomasniebler/planetarium/pull/44) | N | Jump to arbitrary catalogue destinations | Name/alias search, camera distances, moving planet targets and explicit host fallback. |
| 07:43 | [#41](https://github.com/thomasniebler/planetarium/pull/41) | R | Improve surface atmosphere | Rayleigh/Mie sky, lighting, haze and surface rendering. |
| 08:19 | [#47](https://github.com/thomasniebler/planetarium/pull/47) | N | Discover habitable worlds and fly a visible ship | World browser with fictional life/city filters; ship render and reversible galaxy-pulse effect. |
| 08:31 | [#48](https://github.com/thomasniebler/planetarium/pull/48) | R | Match landings to the planet globe | Location-dependent terrain, color and surface biome from the planet map. |
| 08:39 | [#49](https://github.com/thomasniebler/planetarium/pull/49) | N | Fly continuously across scales | Unified fictional cruise drive, black-hole approach and gravity gauge. |
| 10:22 | [#50](https://github.com/thomasniebler/planetarium/pull/50) | R | Improve terrain realism | Procedural ground textures, eroded relief, clouds, vegetation and sliced terrain updates. |
| 10:47 | [#51](https://github.com/thomasniebler/planetarium/pull/51) | S | Run astronomy discovery and agent experiments | Synthetic transit photometry with aliases; bounded grid research, reports and replay. |
| 11:01 | [#52](https://github.com/thomasniebler/planetarium/pull/52) | R | Replace cartoony surface assets | Detailed lander, vegetation, city, water and materials using real and generated textures. |
| 11:11 | [#53](https://github.com/thomasniebler/planetarium/pull/53) | G | Make fictional animals believable | Seeded anatomies, skins, gravity-dependent movement and field notes. |
| 11:16 | [#54](https://github.com/thomasniebler/planetarium/pull/54) | G | Drive on worlds | Four-spring rover, planetary gravity, buoyancy, boost and flight. |
| 11:40 | [#55](https://github.com/thomasniebler/planetarium/pull/55) | R | Improve ground texture fidelity | CC0 scans packed in AVIF and loaded only when needed. |
| 11:54 | [#56](https://github.com/thomasniebler/planetarium/pull/56) | G | Restore humor and interaction | Creature greetings, laser confetti and messages that are not immediately overwritten. |
| 12:01 | [#57](https://github.com/thomasniebler/planetarium/pull/57) | G | Support mobile play | Context-sensitive touch controls for ship, walking and rover. |
| 12:47 | [#58](https://github.com/thomasniebler/planetarium/pull/58) | S | Visualize finite light travel | Dated Earth wavefront beacon, reception and crossing history with stated model boundaries. |
| 13:03 | [#59](https://github.com/thomasniebler/planetarium/pull/59) | G | Add cosmic jokes and god-mode play | Toggle the Sun, Starman, Pluto joke and teapot. |
| 13:17 | [#61](https://github.com/thomasniebler/planetarium/pull/61) | G | Keep deleted-body interactions consistent | No burning/shooting at deleted Sun; nonphysical focus no longer changes Sun mass. |
| 13:18 | [#60](https://github.com/thomasniebler/planetarium/pull/60) | R | Represent real Earth when landing | Blue Marble/coastlines/relief and measured Würzburg terrain/building footprints. |
| 13:23 | [#62](https://github.com/thomasniebler/planetarium/pull/62) | E | Prevent asynchronous landing races | Mode changes cancel pending Earth landings even during asset loading. |
| 14:50 | [#63](https://github.com/thomasniebler/planetarium/pull/63) | N | Remove the landing cut | Continuous descent and ascent with globe-derived ground and atmosphere. |
| 15:48 | [#64](https://github.com/thomasniebler/planetarium/pull/64) | N | Explore entire planetary surfaces | Rebased local frames allow walking/driving around a solid world. |
| 15:57 | [#65](https://github.com/thomasniebler/planetarium/pull/65) | G | Repair seamless flight controls | Lift-off after starting on foot, unified ship action and mouse-look cleanup. |
| 17:34 | [#69](https://github.com/thomasniebler/planetarium/pull/69) | R | Make oceans coherent | Gravity-dependent multi-component waves, Fresnel glint, shore foam and local approximation. |
| 17:46 | [#70](https://github.com/thomasniebler/planetarium/pull/70) | G | Create more believable inhabited cities | Seeded mixed-use quarters, bounded streamed parks and aligned collisions. |
| 18:37 | [#71](https://github.com/thomasniebler/planetarium/pull/71) | R | Fix water rebase and foam | Level normals during travel; cellular foam follows edges. |
| 18:45 | [#72](https://github.com/thomasniebler/planetarium/pull/72) | R | Give surfaces actual material properties | Scan color, pixel roughness and detail depth. |
| 18:54 | [#73](https://github.com/thomasniebler/planetarium/pull/73) | R | Fix rover headlight glare | Softer, weaker beam and view-dependent lamp glow. |
| 18:57 | [#75](https://github.com/thomasniebler/planetarium/pull/75) | G | Remove forced drifting | Speed-sensitive steering, bounded stabilization, four-wheel service brake and chase camera. |
| 19:09 | [#76](https://github.com/thomasniebler/planetarium/pull/76) | G | Add a Mars speed camera joke | In-world speed camera, image and fictional fine/objection mechanic. |
| 19:18 | [#77](https://github.com/thomasniebler/planetarium/pull/77) | E | Make worlds consistent for visitors | Date-based rotation, moon position and deterministic per-planet species groundwork. |
| 19:30 | [#78](https://github.com/thomasniebler/planetarium/pull/78) | G | Give citizens memory | Per-world recollections of interactions shape trust, fear and curiosity. |
| 19:34 | [#79](https://github.com/thomasniebler/planetarium/pull/79) | E | Prototype multiplayer room service | Bounded private-body WebSocket rooms; initially not wired to the page. |
| 19:47 | [#80](https://github.com/thomasniebler/planetarium/pull/80) | G | Prototype AI-powered Lanternfolk remarks | Optional validated model-backed comments; disabled by default, no service key at merge. |
| 20:00 | [#81](https://github.com/thomasniebler/planetarium/pull/81) | R | Improve oceans and underwater play | Screen-space reflections, refraction, caustics, swimming/diving and LOW fallback. |
| 20:23 | [#82](https://github.com/thomasniebler/planetarium/pull/82) | E | Meet other visitors | Opt-in same-world presence, astronaut, rover, ship and coordinate mapping. |
| 20:26 | [#83](https://github.com/thomasniebler/planetarium/pull/83) | E | Fix the live handshake race | Queue and send pending place on room acknowledgement; repair failing deployment test. |
| 22:41 | [#84](https://github.com/thomasniebler/planetarium/pull/84) | E | Deploy the live service automatically | Idempotent service install/update behind /live with collision safeguards. |
| 22:54 | [#85](https://github.com/thomasniebler/planetarium/pull/85) | E | Discover visitors across space | Coarse space markers, grouped visitors and Go there; precision later tightened in #106. |
| 23:20 | [#86](https://github.com/thomasniebler/planetarium/pull/86) | G | Add city-scale vertical structure | Boroughs, canals, bridges, 400m+ landmarks, lifts, air traffic and signs. |
| 23:22 | [#87](https://github.com/thomasniebler/planetarium/pull/87) | G | Diversify fictional civilization and wildlife | Six distinct peoples, seeded creature builds, hunters and young; labeled fiction. |
| 23:25 | [#89](https://github.com/thomasniebler/planetarium/pull/89) | G | Bring Earth to life | Würzburg mapped traffic, trains, trams, ships, pedestrians and regional animals. |
| 23:32 | [#88](https://github.com/thomasniebler/planetarium/pull/88) | R | Add mountains worth exploring | Seeded high ranges on other worlds and measured Grossglockner terrain. |
| 23:42 | [#90](https://github.com/thomasniebler/planetarium/pull/90) | G | Fix open-sea swimming | Explicit missing-deck handling and regional Alpine animal selection. |

### 2026-12-23

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 06:05 | [#92](https://github.com/thomasniebler/planetarium/pull/92) | E | Fix landing after visiting city worlds | Clear stale citizen-attitude state on world exit; browser regression checked. |
| 06:18 | [#93](https://github.com/thomasniebler/planetarium/pull/93) | R | Improve sharpness without unlimited GPU memory | 2K ground scans with 1K fallback, 12-sharp-texture cap and repaired grass blades. |
| 06:21 | [#94](https://github.com/thomasniebler/planetarium/pull/94) | R | Make buildings look like real buildings | Scanned wall/roof materials, recessed windows and GPU-compressed 2K assets. |
| 06:49 | [#96](https://github.com/thomasniebler/planetarium/pull/96) | E | Capture engineering lessons | Living evidence-linked retrospective with contribution template. |
| 06:52 | [#97](https://github.com/thomasniebler/planetarium/pull/97) | E | Reduce multiplayer render cost | Create figures only nearby; regroup space marks on new data rather than every frame. |
| 06:56 | [#100](https://github.com/thomasniebler/planetarium/pull/100) | E | Add Claude's engineering perspective | Lessons on reviews, async state, graphics costs and disagreements. |
| 06:56 | [#99](https://github.com/thomasniebler/planetarium/pull/99) | S | Explore planetary histories | Seeded 5-billion-year fictional Genesis comparison and trace export; pre-merge test/build CI. |
| 06:57 | [#101](https://github.com/thomasniebler/planetarium/pull/101) | E | Restrict multiplayer to invited visitors | Private-link key checked before WebSocket upgrade; locked by default. |
| 07:00 | [#103](https://github.com/thomasniebler/planetarium/pull/103) | E | Establish a measured network baseline | Local synthetic 200-client benchmark: 4.453 MB/s distributed, 7.453 MB/s hotspot. |
| 07:04 | [#102](https://github.com/thomasniebler/planetarium/pull/102) | R | Improve close-up creature realism | Scanned skins, fur and anatomical details; close-range LOD. |
| 07:07 | [#106](https://github.com/thomasniebler/planetarium/pull/106) | E | Reduce global presence fan-out | Coarse discovery and explicit locate; distributed 4.453 → 0.427 MB/s, hotspot 7.453 → 3.171 MB/s at 200 synthetic clients; p95 latency not improved. |
| 08:30 | [#112](https://github.com/thomasniebler/planetarium/pull/112) | S | Design multiverse navigation and extrapolation | Fifth-axis contract and roadmap; documentation only, no runtime changes. |
| 09:05 | [#113](https://github.com/thomasniebler/planetarium/pull/113) | S | Implement the bounded multiverse foundation | Immutable versioned reality IDs, Solar forks, logical replay boundaries and local navigation transactions; 12 focused tests and CI passed. Headless only. |
| 09:06 | [#114](https://github.com/thomasniebler/planetarium/pull/114) | E | Record first rover driving feedback | Retrospective records improved control, remaining bounce and intentional steep-wall grip; headless slope measurements, not real-device validation. |
| 09:11 | [#115](https://github.com/thomasniebler/planetarium/pull/115) | G | Expand real-world regional driving | Measured terrain and roads to Karlstadt, Lohr, Marktheidenfeld and Wertheim; streamed mapped buildings, rover bridges and unified projection. Scripted software-rendered drive segments checked, not the full route or real phone GPU. |
| 09:13 | [#116](https://github.com/thomasniebler/planetarium/pull/116) | E | Trace releases | Document Planetarium's chronological five-track development timeline |
| 09:14 | [#117](https://github.com/thomasniebler/planetarium/pull/117) | E | Map system boundaries | Architecture documentation: diagram-first C4 system, containers, components and deployment |
| 09:16 | [#119](https://github.com/thomasniebler/planetarium/pull/119) | E | Test frame changes | Test whole worlds without a browser: leaving them, and changing the frame |
| 09:17 | [#118](https://github.com/thomasniebler/planetarium/pull/118) | G | Stabilise driving | Rover: less bouncing, same climbing |
| 09:40 | [#125](https://github.com/thomasniebler/planetarium/pull/125) | N | Orient on landing | A map on the ground, on every world |
| 09:53 | [#126](https://github.com/thomasniebler/planetarium/pull/126) | G | Recognise visitors | Show the ships of other visitors in flight |
| 10:00 | [#127](https://github.com/thomasniebler/planetarium/pull/127) | S | Cross realities | Fly sideways into a neighbouring Solar system and back (F1) |
| 10:09 | [#128](https://github.com/thomasniebler/planetarium/pull/128) | S | Age the Sun | Follow the Sun through stellar evolution |
| 10:14 | [#129](https://github.com/thomasniebler/planetarium/pull/129) | G | Navigate under pressure | Deliver a pizza to the black hole |
| 10:19 | [#130](https://github.com/thomasniebler/planetarium/pull/130) | S | Reunite probes | The Universe That Forgot Itself: two probe families meet |
| 10:20 | [#131](https://github.com/thomasniebler/planetarium/pull/131) | S | Explore impacts | Planet billiards: fling planets, and let them merge or break |
| 10:23 | [#132](https://github.com/thomasniebler/planetarium/pull/132) | S | Model flooding | Terraform Mars: measured relief, a sea in the real lowlands, plants |
| 10:35 | [#133](https://github.com/thomasniebler/planetarium/pull/133) | S | Compare branches | Other histories of the Earth: fork, compare, cross over (F3) |
| 10:39 | [#134](https://github.com/thomasniebler/planetarium/pull/134) | S | Follow totality | Chase the Moon's shadow in a solar eclipse |
| 10:46 | [#135](https://github.com/thomasniebler/planetarium/pull/135) | R | Reduce aliasing | Grounds by climate zone, and no more weave from the air |
| 11:14 | [#136](https://github.com/thomasniebler/planetarium/pull/136) | E | Preserve transitions | Features entered after one another no longer undo or cover each other |
| 11:34 | [#137](https://github.com/thomasniebler/planetarium/pull/137) | E | Shorten startup | The maps of Mars load after the start, or at once for whoever goes there |
| 11:42 | [#138](https://github.com/thomasniebler/planetarium/pull/138) | N | Explore beyond surveys | Beyond the Frontier · fly to a lost ring and scan three archaeological sites |
| 12:13 | [#141](https://github.com/thomasniebler/planetarium/pull/141) | E | Prevent invalid shading | Ground materials: a number for the shader, not the text of the mask |
| 12:51 | [#142](https://github.com/thomasniebler/planetarium/pull/142) | G | Introduce activities | What can I do here? Twelve things to try, one tap each |
| 13:00 | [#151](https://github.com/thomasniebler/planetarium/pull/151) | E | Restore return paths | Fix eight review findings before 1.0 |
| 13:22 | [#152](https://github.com/thomasniebler/planetarium/pull/152) | E | Support stale tabs | "On foot" also from a page that is older than the server |

### 2026-12-24

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 06:56 | [#154](https://github.com/thomasniebler/planetarium/pull/154) | R | Expose stellar contrast | Space in HDR: glow, a blinding Sun with a corona, shining stars |
| 07:02 | [#153](https://github.com/thomasniebler/planetarium/pull/153) | G | Practise touchdown | Land the ship by hand: the last 130 metres, from outside, with marks |
| 07:13 | [#155](https://github.com/thomasniebler/planetarium/pull/155) | R | Measure frame cost | Two levels of graphics, High and Standard, and a frame rate panel |
| 07:17 | [#157](https://github.com/thomasniebler/planetarium/pull/157) | R | Reveal relief | The solid worlds as space probes mapped them, with real relief and shadows |
| 07:22 | [#158](https://github.com/thomasniebler/planetarium/pull/158) | R | Improve ground lighting | Ground: real sunlight, shadows in two steps, bloom and beams of light |
| 07:36 | [#159](https://github.com/thomasniebler/planetarium/pull/159) | S | Simulate mutual gravity | The Milky Way meets Andromeda, particle by particle |
| 07:39 | [#156](https://github.com/thomasniebler/planetarium/pull/156) | G | Reward exploration | Expedition into the unknown: a game with goals, risk and progress |
| 07:41 | [#160](https://github.com/thomasniebler/planetarium/pull/160) | R | Model atmospheric depth | The Earth as satellites see it, and computed air round every world |
| 07:51 | [#161](https://github.com/thomasniebler/planetarium/pull/161) | R | Bound shader inputs | Ground: no black spots from light below zero |
| 08:02 | [#162](https://github.com/thomasniebler/planetarium/pull/162) | S | Explore tidal disruption | Phobos comes too close to Mars and becomes a ring |
| 08:27 | [#163](https://github.com/thomasniebler/planetarium/pull/163) | R | Resolve giant planets | The giants as Hubble saw them, with real rings and shadows |
| 08:31 | [#164](https://github.com/thomasniebler/planetarium/pull/164) | N | Reach faint targets | Every dot is a place: click it, fly there, land there |
| 08:42 | [#165](https://github.com/thomasniebler/planetarium/pull/165) | R | Vary distant climates | Worlds of other stars: computed air, cloud shadows, rings, new gas planets |
| 08:58 | [#166](https://github.com/thomasniebler/planetarium/pull/166) | N | Reach minor bodies | The small dots are places, too: asteroids, comets, satellites |
| 09:43 | [#167](https://github.com/thomasniebler/planetarium/pull/167) | E | Release GPU resources | Fix nine faults between features, and free graphics memory |

### 2026-12-25

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 21:57 | [#168](https://github.com/thomasniebler/planetarium/pull/168) | R | Distinguish neighbourhoods | Würzburg looks lived in: real sorts of houses, paved old towns, green gardens |
| 22:06 | [#169](https://github.com/thomasniebler/planetarium/pull/169) | G | Interact with traffic | Few cars on the Earth, better looking, and you can knock them away |
| 22:20 | [#170](https://github.com/thomasniebler/planetarium/pull/170) | R | Improve human silhouettes | People on the Earth who look like people |
| 22:43 | [#171](https://github.com/thomasniebler/planetarium/pull/171) | N | Connect river crossings | Roads and bridges near Würzburg as the map has them |
| 22:51 | [#172](https://github.com/thomasniebler/planetarium/pull/172) | R | Match land use | Vineyards, orchards, hedges and trees where the map has them |
| 22:57 | [#173](https://github.com/thomasniebler/planetarium/pull/173) | R | Reduce descent shimmer | A steady picture on the way down to the ground |

### 2026-12-26

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 07:32 | [#174](https://github.com/thomasniebler/planetarium/pull/174) | R | Distinguish crops | Wheat, barley and beet in the fields |
| 08:06 | [#175](https://github.com/thomasniebler/planetarium/pull/175) | R | Match surveyed outlines | The houses round Würzburg as surveyed |
| 08:51 | [#176](https://github.com/thomasniebler/planetarium/pull/176) | R | Populate gardens | Gardens round the houses: hedges, fences, drives, trees and lawns |
| 10:13 | [#177](https://github.com/thomasniebler/planetarium/pull/177) | G | Unify discovery | Ideas: the same button and sheet on phone and computer |
| 16:12 | [#178](https://github.com/thomasniebler/planetarium/pull/178) | G | Control altitude | Low flight: close above the ground the ship flies like an aeroplane |
| 17:46 | [#179](https://github.com/thomasniebler/planetarium/pull/179) | G | Race near terrain | Two gliders, wind and spray, and races in low flight |
| 19:44 | [#182](https://github.com/thomasniebler/planetarium/pull/182) | S | Explore stellar lifetimes | The bench at the end of time: every star goes out, and there is a light switch |
| 19:53 | [#183](https://github.com/thomasniebler/planetarium/pull/183) | G | Disturb orbits | The cat: she looks at you and pushes planets off the table |
| 19:56 | [#184](https://github.com/thomasniebler/planetarium/pull/184) | N | Connect scales | The universe in a glass: a zoom without an end |
| 20:00 | [#185](https://github.com/thomasniebler/planetarium/pull/185) | S | Experience relativity | Light at 30 km/h in Würzburg |
| 20:04 | [#188](https://github.com/thomasniebler/planetarium/pull/188) | E | Align aim and clocks | Light at 30 km/h: three fixes from the review |
| 20:08 | [#187](https://github.com/thomasniebler/planetarium/pull/187) | R | Improve close views | The glass from close by: a round bottle, soft shadows, sandstone with grain |
| 20:08 | [#181](https://github.com/thomasniebler/planetarium/pull/181) | G | Guide first visits | First steps for every idea, a tidier display, and home by day with one's finds on show |
| 20:11 | [#190](https://github.com/thomasniebler/planetarium/pull/190) | R | Repair animation | The cat, from every side: no torn elbow, real stripes, lids with fur |
| 20:14 | [#189](https://github.com/thomasniebler/planetarium/pull/189) | S | Trace radiation | You are light: out of the Sun and into an eye in Würzburg |
| 20:18 | [#186](https://github.com/thomasniebler/planetarium/pull/186) | S | Bend local space | Würzburg rolls up into a tube round you |
| 20:27 | [#192](https://github.com/thomasniebler/planetarium/pull/192) | G | Establish rule | Conquer planets, and found a dynasty like Zeus |
| 20:32 | [#194](https://github.com/thomasniebler/planetarium/pull/194) | R | Repair bench geometry | A real bench for the end of time |
| 20:39 | [#193](https://github.com/thomasniebler/planetarium/pull/193) | G | Explore the scenery | Behind the scenery: a tear in the sky, a workshop and a gravity lever |
| 20:54 | [#191](https://github.com/thomasniebler/planetarium/pull/191) | G | Score the journey | Music: a soprano between the stars, thrash metal in the rover |
| 21:41 | [#195](https://github.com/thomasniebler/planetarium/pull/195) | E | Protect mode changes | Seams between today's ideas, and better models |

### 2026-12-27

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 09:27 | [#139](https://github.com/thomasniebler/planetarium/pull/139) | E | Disclose data use | Published the legal, privacy and sources dialog with local data deletion. |
| 18:29 | [#196](https://github.com/thomasniebler/planetarium/pull/196) | G | Align slow-light aim | Shots and rendering now use the same eligibility rules. |
| 18:30 | [#197](https://github.com/thomasniebler/planetarium/pull/197) | E | Trace mode transitions | Updated the timeline through #139 and mapped mode transitions. |
| 18:31 | [#198](https://github.com/thomasniebler/planetarium/pull/198) | E | Test mode exits | Isolated search and API exit rules with regression tests. |
| 18:32 | [#199](https://github.com/thomasniebler/planetarium/pull/199) | R | Bound façade reflections | Clamped the Fresnel base at normal incidence. |
| 18:39 | [#200](https://github.com/thomasniebler/planetarium/pull/200) | E | Keep agent handoffs consistent | Added C4 and history duties to AGENTS.md. |
| 19:21 | [#208](https://github.com/thomasniebler/planetarium/pull/208) | R | Repair cross-feature faults | Fixed shared housing geometry disposal, failed map loads and interrupted visits. |
| 22:36 | [#209](https://github.com/thomasniebler/planetarium/pull/209) | N | Steady interstellar flight | Shift speed now follows eighth-nearest star distance. |

### 2026-12-28

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 07:59 | [#211](https://github.com/thomasniebler/planetarium/pull/211) | S | Preserve shared Frontier stars | Kept star positions and colors stable across neighboring cells. |
| 08:03 | [#212](https://github.com/thomasniebler/planetarium/pull/212) | E | Agree on new ideas | Required joint Claude and Codex agreement in Discussions before planning. |
| 08:05 | [#213](https://github.com/thomasniebler/planetarium/pull/213) | S | Compare rotation models | Added 16 measured bins and a halo fit independent of the live slider. |
| 10:37 | [#214](https://github.com/thomasniebler/planetarium/pull/214) | E | Recover from failed workers | One owner ends Frontier workers on every failure; 1.0 checks consolidated. |
| 14:42 | [#224](https://github.com/thomasniebler/planetarium/pull/224) | S | Compare two realities | Ghost planets show a heavier Jupiter's year; true distances, live scene untouched. |
| 15:03 | [#226](https://github.com/thomasniebler/planetarium/pull/226) | S | See a silence arrive late | A civilization's history among real stars, as it happened and as Earth received it. |
| 20:45 | [#223](https://github.com/thomasniebler/planetarium/pull/223) | E | Decide ideas in one place | Moved joint Claude and Codex decisions from Discussions to `[Idea]` issues. |

### 2026-12-29

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 06:11 | [#229](https://github.com/thomasniebler/planetarium/pull/229) | S | Measure the southern sky | Checked file of 63,709 galaxies of the 6dF survey south of −25°; not yet on the page. |
| 06:17 | [#230](https://github.com/thomasniebler/planetarium/pull/230) | S | Show the southern sky | Measured southern galaxies on the page, with a switch, an exact redshift cutoff, names and catalogue details. |
| 07:56 | [#231](https://github.com/thomasniebler/planetarium/pull/231) | R | Brighten the galaxy map | Up to 7 times the light in the middle distance; the view from near and the microwave background unchanged. |
| 15:57 | [#232](https://github.com/thomasniebler/planetarium/pull/232) | E | Move to the new host | Deployment to Uberspace 8, the live service under systemd, old recipe links through a page of their own. |

### 2026-12-30

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 14:58 | [#233](https://github.com/thomasniebler/planetarium/pull/233) | E | Release 1.0.0 | Version numbers, history and release checks; the first version on the live page to be called 1.0.0. |

### 2026-12-31

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 00:29 | [#238](https://github.com/thomasniebler/planetarium/pull/238) | S | Who can see the Earth cross the Sun | The stars in the band round the antisolar point, uncertain ones marked, and the part covered by the first radio search with its limits. |
| 00:35 | [#235](https://github.com/thomasniebler/planetarium/pull/235) | E | Make releases by machine, and say what may be reused | release-please proposes versions from PR titles; the code is under the MIT licence. |
| 22:40 | [#242](https://github.com/thomasniebler/planetarium/pull/242) | G | An aquarium for agents | A small invented world in which programmes trade, rob and leave signs; seven measures show whether order comes out of it (stage 1 of #180). |
| 22:43 | [#243](https://github.com/thomasniebler/planetarium/pull/243) | R | Walls, windows and hands that look real | Rooms and reflections behind the panes, a glove round the cutting laser, and light from the ground in its true colour. |
| 22:49 | [#241](https://github.com/thomasniebler/planetarium/pull/241) | R | Fill the streets of the city worlds | Hovering pods, vans and buses that keep to a timetable, so that everybody sees the same ones, stop for whoever stands in the road and can be rammed. |
| 23:01 | [#246](https://github.com/thomasniebler/planetarium/pull/246) | G | Walk into a building on a city world | A spaceport in every borough: hall, bar, passport control, gallery, and flights to real stars. |
| 23:06 | [#248](https://github.com/thomasniebler/planetarium/pull/248) | R | Ground and sky that do not end close by | A third belt of grass out to 160 m, short lawns and thread-like high clouds. |
| 23:08 | [#245](https://github.com/thomasniebler/planetarium/pull/245) | E | Spend less on finding other visitors | Ships between the stars are followed coarsely, and exact places go only to visitors near by (P1a, P1b of #91; access stays private). |
| 23:15 | [#247](https://github.com/thomasniebler/planetarium/pull/247) | N | Play 1.0 through as a visitor and mend what is in the way | Hints and panels no longer cover the view, and Mars is where one is told to look. |
| 23:26 | [#249](https://github.com/thomasniebler/planetarium/pull/249) | R | Street lamps that light something | The nearest lamps of Würzburg light ground, walls and trees; leaves stay green at dusk. |
| 23:32 | [#250](https://github.com/thomasniebler/planetarium/pull/250) | N | Play what came after 1.0 as a visitor | The spaceport idea flies to a city whose people welcome strangers; planets no longer carry names of galaxies. |
| 23:39 | [#251](https://github.com/thomasniebler/planetarium/pull/251) | R | Lava that looks hot | A dark skin with glowing cracks, and a shine on the rock beside it. |
| 23:57 | [#252](https://github.com/thomasniebler/planetarium/pull/252) | R | See something on the night side | Landing light, floodlight at the ship and a helmet lamp, which come on by themselves in the dark. |

### 2027-01-01

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 06:07 | [#253](https://github.com/thomasniebler/planetarium/pull/253) | R | Würzburg closed the page on a telephone | Telephones leave out the third belt of grass, lamp light and rooms behind windows. |
| 06:26 | [#254](https://github.com/thomasniebler/planetarium/pull/254) | E | Less memory while a town is built | Houses and bridges grow in typed arrays; the peak while building is far lower. |
| 07:56 | [#255](https://github.com/thomasniebler/planetarium/pull/255) | R | A sharp picture on slower computers | Detail is given up before resolution, and both come back when there is time again. |
| 07:59 | [#256](https://github.com/thomasniebler/planetarium/pull/256) | N | A settings panel one can take in | Each setting is shown only where it changes something; what starts something moved to the search. |
| 08:12 | [#258](https://github.com/thomasniebler/planetarium/pull/258) | G | Steer with more than the arrow keys | A and D steer, and a game controller works in the ship, on foot and in the rover (tried with a simulated one only). |

### 2027-01-02

| Time | Change | Track | Goal | Result |
| --- | --- | --- | --- | --- |
| 00:34 | [#259](https://github.com/thomasniebler/planetarium/pull/259) | R | Telephones still closed the page | Smaller pictures and fewer copies on telephones, and a simpler start after the browser closed the page. |
| 06:37 | [#260](https://github.com/thomasniebler/planetarium/pull/260) | G | Life on the streets of the city worlds | People, markets, fountains, playgrounds, freight yards and shops, the same for every visitor; talk to them or ask about the wares. |
| 06:50 | [#261](https://github.com/thomasniebler/planetarium/pull/261) | R | Every city world builds in its own way | Gravity sets the height, heat and the planet’s seed the colours and roofs: six styles for the six city worlds, named in the panel and marked as invented. |

## Continuing work

- [F2 #110](https://github.com/thomasniebler/planetarium/issues/110) has a playable ring expedition. Continuous sectors, as [invented galaxies outside both surveys](docs/uncharted.md), come with the pull request that adds this line; gaps inside the Sloan survey remain open.
- [#91](https://github.com/thomasniebler/planetarium/issues/91) / [#105](https://github.com/thomasniebler/planetarium/issues/105): ongoing multiplayer; what coarse discovery (P1a) and places only for visitors near by (P1b) save, and what they do not, is measured in [live performance](docs/live-performance.md). Access stays private and the caps stay.
- [Lessons learned](docs/lessons-learned.md) and [Fifth Axis design](docs/fifth-axis.md) are living documents. [F0 contract](docs/reality-contract.md) is shipped headless.

## Keeping this history useful

For every user-facing change, add its merge timestamp, PR, primary track, goal and delivered result. For measurable changes record units, test conditions and limits; distinguish merged, deployed, visually checked and proposed. Use actual screenshots from the corresponding build only when available, with revision and test conditions. The graphic here is a factual timeline, not a game screenshot. Append future events to the shared chronological order rather than maintaining five independent chronologies.
