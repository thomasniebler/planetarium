# Planetarium — development changelog

**From a Solar System simulator to a continuous, explorable cosmos.**

> History through PR #115 (merged 2026-12-23, 09:11 Europe/Berlin). This is a history of merged changes, not a claim that every change was deployed or visually verified. Based on main's initial commit and the repository's 79 merged PRs; closed unmerged PRs are excluded (e.g. #3 was superseded by #4). For details and evidence, use the linked PR descriptions, reviews, commits and tests.

![Multi-layer chronological Planetarium development timeline](docs/images/changelog-timeline.svg)

The image uses one chronological row per merge (event spacing, not proportional elapsed time), with five lanes. The table below adds the goal and delivered result for every entry. Times are merge times in **Europe/Berlin** (CET for this period); the initial direct commit uses its commit time. Merge is not proof of deployment or manual GPU validation. The first-history commit and feature PRs are shown once; commits inside merged PRs are not double-counted.

| Track | Entries | Scope |
| --- | ---: | --- |
| N — Space & navigation | 14 | Astronomy, catalogues, search, one-page navigation, flight |
| S — Science & realities | 14 | Simulations, measurements, experiment tools, Genesis, multiverse |
| R — Worlds & rendering | 15 | Surface materials, geometry, atmosphere, water and visual fidelity |
| G — Gameplay & life | 18 | Rover, interaction, creatures, cities, Earth life |
| E — Engineering & multiplayer | 19 | CI/CD, safety, reliability, multiplayer, retrospective and performance |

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

## Where we are going — not yet shipped

- [F1 #109](https://github.com/thomasniebler/planetarium/issues/109): playable lateral drive in the **existing** cockpit, bounded preview, scene preparation/cancel/return.
- [F2 #110](https://github.com/thomasniebler/planetarium/issues/110): stream speculative sectors beyond catalogue coverage, with provenance and bounded resources.
- [F3 #111](https://github.com/thomasniebler/planetarium/issues/111): branch histories and extend time via appropriate models.
- [#91](https://github.com/thomasniebler/planetarium/issues/91) / [#105](https://github.com/thomasniebler/planetarium/issues/105): ongoing multiplayer efficiency and trade-offs; the P1a measured network improvements are merged, not evidence that the whole effort is finished.
- [Lessons learned](docs/lessons-learned.md) and [Fifth Axis design](docs/fifth-axis.md) are living documents. [F0 contract](docs/reality-contract.md) is shipped headless.

## Keeping this history useful

For every user-facing change, add its merge timestamp, PR, primary track, goal and delivered result. For measurable changes record units, test conditions and limits; distinguish merged, deployed, visually checked and proposed. Use actual screenshots from the corresponding build only when available, with revision and test conditions. The graphic here is a factual timeline, not a game screenshot. Append future events to the shared chronological order rather than maintaining five independent chronologies.
