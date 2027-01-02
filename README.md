# Planetarium

Gravity and the real sky in the browser (three.js), on **one page** (`index.html`): it opens on the planets of the Solar
system and zooms out without a cut, past the Oort cloud and the nearest stars, through the Milky Way to the Local Group
and the cosmic web. Zoom back in and you land between the planets again.

```sh
npm install
npm run dev
```

**New here?** *Ideas*, the yellow button on the page (or `?ideas` in the address), shows things to try, one tap each, and a small card then leads through the first steps ([src/guide.js](src/guide.js)): billiards with planets,
pizza to the black hole, a walk through Würzburg. It opens by itself on the first visit; its list is in [src/ideas.js](src/ideas.js).

**Settings** show only what does something where you are (`src/galaxy/settings.js`); whatever starts something is under *Ideas* and *Search*.

**Manual:** the *Manual* button on the page (or the ? key, or `?manual` in the address) explains every mode, key and panel,
and what is measured, simulated or invented.

**Developer documentation:** [C4 architecture](docs/architecture/README.md) · [Chronological changelog](CHANGELOG.md) · [Lessons learned](docs/lessons-learned.md).

## What if Jupiter were 1% heavier?

Choose **Experiments → Earth orbits** on the main toolbar. Compare two histories, replay an earlier day or share a [recipe](docs/scenarios.md). The dashed trail magnifies the difference for visibility. The readout shows the actual separation in kilometres.

**Experiments → [Life of the Sun](docs/sun-life.md)** (`/#sun`) ages the Sun in the scene, after a published stellar model, until it is a red giant and the Earth is molten.

**Experiments → [Two realities](docs/scenarios.md#two-realities-in-one-sky)** asks what if Jupiter had 3 times its mass (invented). Your Solar system waits while you drag a slider through 365 days: the planets as they are, and purple ghosts where gravity would have put them. Only the displacement is drawn larger (×1 to ×1,000, always shown), the distance in km is the true one. Arrow keys go day by day, Escape puts everything back as it was. Scripts: `await planetarium.realities({ day: 30, magnify: 100 })`, `planetarium.realities(false)`.

**Experiments → Civilizations → [Watch it among the stars](docs/civilizations.md#watching-it-among-the-stars)** (`/?silence`): an invented civilization at Wolf 359 falls silent before Earth has heard its first signal. Turn the years, and switch between what has happened and what Earth has received. Scripts: `await planetarium.silence({ year: 15.2, view: 'earth' })`, `planetarium.silence(false)`.

**Experiments → Civilizations → [Show the band and its stars](docs/antisolar-point.md)** (`/?antisolar`): the measured stars from which the Earth can be seen crossing the Sun, the day on which the point opposite the Sun passes each, and a real radio search there that found nothing. Click a star, or let the year run. Scripts: `await planetarium.antisolar({ star: 'Wolf 359' })`, `planetarium.antisolar(false)`.

**Ideas → [Watch an aquarium of agents](docs/aquarium.md)** (`/?aquarium`, `/?aquarium=7`): two dozen invented strangers in a glass tank, too little of everything, no goal and no winner. They swap, rob, promise, gossip and make up words. Watch, follow one, or run 24 tanks to compare those who talk, those who cannot, and dice. Every move is written down. No language model lives in it yet. Scripts: `await planetarium.aquarium({ seed: 7, kind: 'mute', round: 600 })`, `planetarium.aquarium('log')`, `planetarium.aquarium(false)`.

The same dialog runs [stellar flybys](docs/ensemble.md) and [civilization signals](docs/civilizations.md). **Civilizations → Watch them meet** plays [The Universe That Forgot Itself](docs/lineages.md), also at `/?encounter`. Open the panels directly with `/#scenario`, `/#flybys` or `/#signals`.

Run `npm run --silent experiment -- 30 1.01` to print daily JSON samples for 30 days from J2000.
The arguments are whole days (1–365) and a Jupiter mass multiplier (0.9–1.1). Use 1 for a null experiment.
The CLI runs without a browser. Run the test suite with `npm test` after installing dependencies.

All four runs start with identical positions and velocities. The changed branches switch Jupiter's mass
instantaneously, leaving the initial orbits untouched. Each sample contains the reference and perturbed
heliocentric Earth positions in ecliptic kilometres and their separation. The control repeats both paths
with 512 instead of 256 steps per day. `stepSensitivityKm` measures how much the displacement vector
changes under this refinement. It diagnoses numerical sensitivity only. It cannot certify physical
accuracy or establish chaos.

See [the experiment roadmap](https://github.com/thomasniebler/planetarium/issues/12) for the visual comparison and replay work.

## Lateral drive: the universes next door

On board among the planets, press **K** (or **Universes**; More → Other universes on touch devices; also under Search). Slide along the
axis *w* to one of four neighbours in which Jupiter has had another mass for the past 365 days (÷100, ×3, ×10 or ×100). Purple shows how
it looks there, the panel says what is different, **Jump** takes the ship across, **Back home** restores ship and planets exactly as they
were. The changed mass is invented. Its consequences are computed with the page's ordinary gravity: the running system is integrated back
a year, changed, and integrated forward to the same moment (`src/solar/parallel.js`). The way between two neighbours is a picture, not
physics. Jupiter gets the new mass at once and keeps its size; which moon hits which can depend on tiny details.
Scripts: `await planetarium.parallel(3)`, `planetarium.goHome()`.

## The Milky Way meets Andromeda, particle by particle

**Search → Milky Way × Andromeda**, `?collision`, or the second picture under *Ideas*. `src/nbody/` calculates
the collision with a self-consistent N-body model, in place of the page's rigid haloes (see [The simulation](#the-simulation-the-future)).

- **What pulls:** 36,000 particles (100,000 with a graphics card of its own, 8,000 without any graphics chip): dark halo, bulge and disc of both
  galaxies, every one pulling on all others through a Barnes–Hut tree (θ 0.9, softening 0.4 kpc) and a leapfrog of one million years, in web workers, with
  a WebAssembly SIMD kernel. Nobody tells the galaxies to brake or to merge: orbital energy goes into the haloes by itself.
- **What one sees:** 98,000 stars without mass (393,000 with such a card) that follow the same tree on the graphics card. Each is drawn as up to three points. New stars, glowing
  gas and dust are drawn stronger where it is crowded, by a rule of thumb: there is no gas pressure and no starburst in the calculation.
- **How it starts:** haloes and bulges from Eddington's formula (Hernquist profiles), discs with their measured tilt, masses and paths of the page's
  model until the centres are 200 kpc apart. Triangulum and the Magellanic Clouds are left out. With them, a collision within ten billion years is only about as likely as a coin toss
  ([Sawala et al. 2025](https://www.nature.com/articles/s41550-025-02563-1)); the page says so.
- **Checked by tests** (`tests/nbody.test.mjs`): force against direct summation, energy and momentum, a lone galaxy that stays as it is, the rotation curve at the Sun,
  and that the two merge. The panel shows the energy error while it runs.
- **To play with:** *Who is who* colours the stars by origin, *Show dark matter*, *Delete dark matter* (the stars keep their speed and nothing holds them),
  two invented ways to begin.
- Scripts: `await planetarium.collision()`, `('headon')`, `('fast')`, `('origin')`, `('show')`, `('dark')`, `(false)`; without arguments it tells how things stand.

### Phobos becomes a ring

**Search → Phobos · torn into a ring around Mars**, `?phobos`, or `planetarium.phobos(true)`; `(false)` puts it back, without arguments it tells how things stand.

- *Real:* Phobos comes about 2 cm closer to Mars every year, and in 20 to 40 million years it falls apart or down ([Black & Mittal 2015](https://doi.org/10.1038/ngeo2583)).
- *Computed* (`src/nbody/rubble.js`, in a worker): 900, 1,800 or 3,500 boulders, depending on the graphics, with gravity among them, soft contacts, friction and bonds that can break, in the field of Mars.
  Left alone, or on today's orbit, the heap holds; at about 5,600 km it is torn apart. Afterwards each piece follows its own Kepler orbit, and the differences close the ring.
- *A guess:* the strength of the bonds, chosen so that Phobos gives way near 1.7 radii of Mars. *Made up:* the last fall takes hours, not ages; how the ring flattens and spreads, its bands and colour; the speed at which the pieces are seen to turn.
  `?particles=60000&stars=262144` sets the amounts by hand.

### The cat

**Ideas → Let the cat in**, the button below a planet's facts, Search → Cat, `?cat` or `?cat=Saturn`, or `planetarium.cat(true)`. A cat the size of the problem sits down beside a planet, looks at you, and pushes it off the table. Then the next one. The Earth comes last.

- *Computed:* what follows. In space "down" is the Sun, and what keeps a planet up is its speed. The paw takes nine tenths of it, and the planet falls for about 0.18 of its year (Mars: some 135 days), under the gravity of all the bodies (`billiards.shove`).
  `tests/cat.test.mjs` lets each of the eight fall and compares the time with the one the page states.
- *Invented:* the cat, the table, their light (it comes from higher up than the Sun stands), and how large she is: as large as the planet, as it is drawn, needs her to be. She has no mass in the calculation.
- *Made of:* a body modelled as a distance field by a program (`tools/cat/`, `python3 tools/cat/build.py`, needs numpy, scipy, scikit-image, Pillow and bpy), fur as shells over it, twelve bones (`src/solar/cat-model.js`), and a plain sequence of acts without any drawing (`src/solar/cat.js`).
- Scripts: `planetarium.cat(true)`, `('Saturn')`, `('no')`, `('stroke')`, `(false)`; without arguments it tells how things stand. Events: `cat`.

## Other histories of the Earth

On board the ship among the planets, **H** opens a tree of seven histories: ours, which ends today, and six invented ones that fork from it. The Earth in front of the ship shows two of them side by side, and one can jump, cross over and go home. When things happen is decided by [Genesis](docs/genesis.md) with one shared seed, so up to its fork every branch is our own past. From scripts: `await planetarium.history('saur', 4700)`, `planetarium.goHome()`. Details and limits: [reality contract](docs/reality-contract.md#the-f3-adapter-111).

## Earth light beacon

Use **Beacon** (U, or More → Beacon on touch devices) while aboard the ship, or search for **Launch Earth light beacon**.
The dated emission originates at Earth's modelled position when launched. The cyan spherical
front expands at c in a local inertial frame anchored to the Sun. The HUD reports the radius,
distance, retarded Earth date and reception/overtaking events. It uses the same coordinate
time as the sublight and constant-acceleration flight modes; cruise, warp and camera movement
are fictional paths with their own playback rate under Light and time. On a surface playback
is suspended. Relaunch or clear via the same control.

The calculation is local to 1,000 light-years and 2,000 elapsed years. It ignores moving emitters,
gravitational delay and expansion. Between animation frames the observer follows a straight
segment; both crossings can be recorded when a fictional superluminal path enters and exits the front.
The latest 64 crossing events are kept by the model, with the most recent event and total count in the HUD.

## Space Detective and a bounded research agent

Open **Experiments → Space Detective** to infer a planet's period from simulated stellar photometry.
Change the period and epoch and phase-fold the data to align transits. The missing-observations
challenge has several equally plausible periods: the gaps hide additional possible transits.
All observations are seeded and synthetic; the reveal uses a discrete residual scan of the same model.

**Experiments → Research agent** runs a deterministic grid search over Jupiter's mass.
It records each recipe, checks an explicit no-change control, and repeats the best experiment at 512
steps/day versus 256. Reports contain the input, endpoint vectors, step sensitivity and verdict, and can
be saved as JSON. No external model or provider key is needed. The research worker is independent
of the live universe.

```js
const lab = window.planetariumResearch;
const base = lab.fork(30);
const single = await lab.compare(lab.perturb(base, 1.01));
const report = await lab.sweep({days: 30, trials: 5, thresholdKm: 1});
```

The same methods are available at `planetarium.research` when the 3D scene is running.
The baseline is limited to 90 days, 12 trials, one Jupiter mass multiplier between 0.9 and 1.1,
and a single active worker job. Both async methods accept an optional second argument
`{signal, onProgress}`. The effect must exceed the chosen threshold and ten times the
step-halving sensitivity with no collisions and a passing null control. This is a reproducible
candidate, not a proof of numerical convergence or a real-world prediction.

## Finding things and reading the clocks

Open **Search** with Ctrl/Cmd + K or the toolbar. Try Saturn, View from Earth or Jupiter experiment.
A destination switches to free flight. Opening an experiment preserves edits to its recipe.
Under **Settings → Stars and sky** toggle the provenance notes for model assumptions, cluster depths and survey limits.

- Free flight advances the Solar integrator near the Sun and the galaxy model farther out. Leaving the Solar
  camera automatically pauses a running model. Returning resumes only that automatic pause. A manual pause
  survives the handoff. Earth view holds the orbit models still.
- Interstellar flight freezes those models. The cruise drive runs in real time everywhere. On the other drives each entry starts a new Earth-frame clock including stops.
  Journey clocks accumulate only moving time, in Earth and ship frames respectively, including partial braking steps.
  Local cruise uses real seconds. On foot the surface has its own update loop.
- Supernova age uses the flight clock rate aboard ship, except on the cruise drive between the stars. There and elsewhere playback has its own speed and can hurry
  while waiting for the flash, even with orbits paused. With light travel enabled the observed age is the
  source age minus the current light delay. Satellite swarm playback keeps its separate January 2011 epoch.

## Discover worlds and fly your ship

Use **Worlds** next to Search. Browse the entire exoplanet catalogue for planets of 0.5–1.6 Earth radii
(measured or estimated from mass) in the modelled habitable zone, or broaden the filter to all planets
in that zone. The inhabited and city filters show the seeded fictional surface model. Earth is confirmed;
the extraterrestrial life displayed here is invented. Include generated planets within 100 or 500 light-years
of the camera, or across the HYG catalogue. The nearby scopes also include loaded Gaia stars.
Results are sorted by distance to the host and paginated; choose one to fly to it.

On board, **V** toggles the rocket model and **Y** selects the laser or Galaxy pulse (Space to fire).
The pulse disperses named galaxies into a glowing dust cloud which reforms over 12 real seconds.
This arcade effect does not alter masses, catalogue positions or gravitational integration.
The ship is drawn at a stable camera-relative scale and does not change the flight controls.

## One zoom from the planets to the galaxies

- **Near the Sun** (closer than 2,000 AU) the Solar-system simulation has the camera: planets, moons, orbits, meteor
  streams and the satellite swarm. Zooming out, the orbits fade between 800 and 20,000 AU, the names below 300 AU.
  Beyond 3,000 AU the camera is handed to the galaxy scene; on the way in it is handed back at 2,000 AU.
  "Up" turns from ecliptic north to galactic north on the way out to one light-year.
- **One clock.** Near the planets the slider runs in days per second, out among the galaxies in millions of years per
  second. Zooming out past the planets pauses the clock (so the planets don't run off by millions of years); zooming
  back in resumes it.
- **Click any planet** from far away (or find it with *Search*) and the camera flies home to it.
- **Galaxies up close**: the 84 brightest nearby galaxies carry survey photographs (DSS2, Pan-STARRS, Legacy Surveys,
  foreground stars removed). Discs are de-projected from their axis ratio into a tilted disc, so they look right from
  the Sun and plausible from the side; ellipticals are glowing billboards. Dwarf galaxies without a photograph are
  generated as clouds of stars from their measured size, flattening, position angle and gas content.
- **Stars up close**: fly to a star and the three nearest are drawn as balls of their real size and colour
  (from luminosity and temperature), with granulation and a corona.
- **Sagittarius A\***: zoom into the Galactic centre and the black hole is drawn by ray tracing right in the galaxy view.
  Below about 0.3 pc the S-stars appear on their measured orbits (S2 every 16 years), running at a year per second.
- **The Milky Way in detail**: the particle model of the Milky Way (~100k stars in a barred spiral potential) replaces the
  coarse one when you look at the galaxy from outside, with its own panel (*Milky Way*: dark matter, bar, spiral arms,
  the Sun's path, rotation curve).

`galaxy.html`, `localgroup.html` and `swarm.html` redirect to the matching place on the one page.

## Astronaut: fly, land, walk

Start on foot in Würzburg (the *On foot* button, or `?walk`), next to your ship and a crate for Mars, then fly to any planet, moon
or dwarf planet – and on to other stars and land on their planets too.

- **Bucket list**: bring the crate from Earth to Mars, take a dump on Jupiter (from a floating platform – gas giants have no
  ground), have a drink on Pluto. Progress is in the HUD.
- **From orbit to the stars, without a cut.** Click a name (a moon, a star, the black hole, a galaxy) and hold W, or press J and the ship flies there
  by itself: Earth to Proxima Centauri in about 40 seconds, to Sagittarius A* in about a minute. The *cruise drive* (not physics) has one
  rule at every scale: each second it can cover the distance to the nearest thing, or on course to whichever is closer, where it set
  out or its target (`src/galaxy/journey.js`). Steered by hand between the stars, the pace is set by how close together they stand there, not by
  the nearest one, and only a star the nose points at slows the ship down; with Shift it has to be dead ahead (`src/galaxy/pace.js`). Around a star things appear as they get large enough in the sky: comet cloud, outer belt, orbits and
  planets, and near a planet its moons. Speed, throttle, course and view are handed over at the edge of a system. G still switches to the drives below that keep to the speed of light.
- **Every star and galaxy shown as a dot is a place.** Click or tap one: a card says what it is and what about it is measured, and offers *Fly there* and *Land there*.
  Stars inside other galaxies, single galaxies of the Sloan survey, the Fornax and Shapley clusters and stars without a measured distance get invented stars and planets, always the same ones
  (`src/galaxy/deepfield.js`). A star's name is its address: `?land=SDSS G5` goes down in a galaxy 1.15 billion light-years away.
- **Gravity here**: a gauge with the gravity acting on you, summed over planets, moons, the nearest stars, Sagittarius A* and the galaxies
  as wholes (`src/galaxy/gravity.js`), with its sources and direction. Newton, except at the black hole: there it is the acceleration needed to
  hover in the Schwarzschild metric, GM/r² / √(1 − r_s/r). Most stars' masses are estimated from their brightness and colour.
- **Belts and moons of other stars** are invented, seeded by the star, and labelled so. Measured (ALMA) are the outer belts of
  [Fomalhaut](https://arxiv.org/abs/1705.05867), [ε Eridani](https://arxiv.org/abs/2610.00462), [τ Ceti](https://arxiv.org/abs/1607.02513), [HR 8799](https://arxiv.org/abs/1603.04853),
  [Vega](https://arxiv.org/abs/2006.16257), [β Pictoris](https://arxiv.org/abs/1902.04081), [AU Microscopii](https://arxiv.org/abs/1904.00027), [61 Virginis](https://arxiv.org/abs/1705.01944), [HD 10647](https://arxiv.org/abs/2106.05975), [HD 206893](https://arxiv.org/abs/2101.08849) and [HD 95086](https://arxiv.org/abs/1709.10129); their tilt follows the planets here, not the measurement.
- **Ship inside a star system** (F near the planets, or T next to the ship on a surface): W/S or the wheel is the throttle, A/D, the arrows or dragging steer, Q/E roll,
  clicking a name turns the nose towards it, L lands on the nearest body, X stops, Space fires the laser, Esc leaves the ship.
  The drive is a *cruise drive, not physics*: its top speed is your height above the nearest surface per second (×8 with Shift), so
  Earth to Mars takes about 20 seconds and every approach slows down by itself. Sizes are true (magnification 1) while you fly,
  and the planets move in real time.
- **Landing, without a cut**: fly down (or press L) from orbit through air and clouds to the ground, on every world, and lift off again with T.
  Below a tenth of the radius the planet's own ground takes over from its globe (`src/surface/descent.js`): one height for every place on the
  planet (`field.js`), drawn as nested grids from the horizon down to half a metre (`clipmap.js`, worked out in a worker), the same ground one then walks on.
  Clouds are marched through in the round, from above as from below (`cloudvolume.js`); on Venus and Titan one sinks through closed cloud or haze. On the last
  kilometre the ship rights itself and sets down; steer, or throttle back, to go somewhere else.
- **Round the whole planet**: walk or drive as far as you like; the ground goes on, up to where you started. Every few kilometres (every 44 m on
  Phobos) everything near by is described anew from the place where you are, with a small turn of the scene that is not seen (`src/surface/travel.js`). Up is up
  everywhere, and the Sun stands where it stands at that place. Boulders, trees and herds are dealt out in fixed squares over the
  planet, so they are there again when you come back (`boulders.js`, `trees.js`). On worlds with a living map (the Earth, Earth-like planets) the country changes on the way as the map says:
  forest thins out into steppe and desert, green gives way to snow, over a kilometre or two.
- **City worlds** (invented, `src/surface/boroughs.js`, `city*.js`): the whole planet is one city, cut by canals into boroughs about 2.5 km across. Each lies at a
  height of its own, 80 to 200 m above the water, has its own street grid and a plaza with a landmark 400 m and more high. Boulevards lead from the plazas over
  cable-stayed bridges, on foot or with the rover; canal walls are rows of houses down to the quay. Air traffic keeps to lanes above the canals and boulevards.
  On the streets hover pods, delivery vans and buses (`city-streets.js`, invented): they circle a few blocks turning only right, or run from plaza to plaza over the bridge, follow the clock, so that
  everybody sees the same cars at the same time, and stop for whoever stands in the road. The rover can ram them (`planetarium.act('ram')`), as around Würzburg.
  Every city world **builds in its own way** (`city-manner.js`, invented): its real gravity sets the height, slender towers where things are light, broad and low houses where they are heavy. Heat makes
  walls pale and roofs domes, and the planet's seed picks one of five styles with colours of its own, with pitched roofs, domes, pointed roofs or gardens on top. The panel says which, and so does `where().architecture`.
  **People** of several kinds are out on the pavements, the boulevards and the plaza, and step aside for you and the rover (`bustle*.js`, `folk-crowd.js`, invented). The blocks without a house hold markets, fountains, playgrounds
  and freight yards, and many walls have shops at street level. Every borough has one market close to its plaza, a star on the map. **E** (Talk on a phone) at a stall looks at the wares, and stops a passer-by for a word.
  After dark strings of lights and shop windows light the street. In the API: `where().nearby` lists `market`, `seller` and `passer-by`, `walkTo('market')` goes there, `act('use')` talks, and the event `talk` says to whom.
  **E** at the glass tube beside a landmark takes the lift to a platform at 300 m (`planetarium.act('lift')`), and whoever falls into a canal can call the rescue there.
  Every borough has a **spaceport** beside its plaza (`src/surface/port*.js`), a star on the map: walk in through the front door, no loading in between. A hall with a departure
  board, passport control, a bar, and a gallery up the ramp with a view of the parked ships. **E** (or the button on a phone) orders, reads and talks. The stars on the board and their
  distances are real, and picking one takes your ship there; the port and its flights are invented. `planetarium.spaceport()` tells what is there, `spaceport(true)` goes to one.
  Everything follows from the planet's seed, so all visitors see the same city; ships come down on the plaza of the borough they fly to, invited visitors too.
  The facts panel shows how far and in which direction the ship is, and where you are; **B** calls the ship and it lands close by (invented, like its opinion of its parking).
- **On the ground**: real gravity (from mass and radius), temperature and air
  pressure of that body, the Sun and the other bodies in the sky at their real size and phase. The ground itself is generated, and
  follows the globe's map (`src/solar/globemap.js`, `site.js`): ice on a polar cap, an island in the sea, desert,
  green land or mountains, the map's colours, and coasts and slopes in the right direction. The map only holds large shapes (down to
  about 30 km on an Earth-sized planet); everything smaller is made up to suit. Exceptions: Venus and Titan (their maps show clouds
  and haze) and the city worlds.
  On living worlds the close-up ground, the grass and the trees go with the climate zone (`src/surface/zones.js`): rain forest,
  savanna, steppe, northern forest, tundra, sand sea. On the Earth it follows from what grows there (ESA WorldCover, one value per
  0.35 degrees, `tools/earth/build-cover.py`) and from the map's colour, elsewhere from latitude and temperature. The borders are
  rules of thumb of ours, not a climate map. `planetarium.where().site.zone` names it.
  At normal quality the ground has close-up textures (stones, sand, turf, bedrock) painted by the graphics card on the first landing
  (`src/surface/groundtex.js`), worlds with air have clouds that drift and cast shadows (`clouds.js`), and grass, stones and trees
  are drawn by the ten thousand (`cover.js`, `trees.js`; twigs and bark are photographs, the trees themselves invented). Grass reaches out to about 160 m and is short on the mown lawns of Würzburg. After dark the nearest street lamps there light the ground, walls, trees and people around them (`lamps.js`). On the dark side of any world the ship's landing light, its floodlight and a helmet lamp come on by themselves (invented). Telephones and tablets on Standard leave out the far grass, the light of lamps on their surroundings, the visitor's own lights and the rooms behind windows, and build fewer bridges at a time; High (`?graphics=high`) has them there too. The lander,
  the laser and the cargo case are in `ship.js`. The weather, like the plants, is made up; which kinds of cloud there can be follows from the
  air. When a computer falls below about 42 frames per second the page thins out grass and stones and leaves out the far grass; only below 28 does it lower the resolution of the scene, in two more steps. Once it runs close to 60 again, the detail comes back.
  `?quality=low` (automatic without a graphics card) keeps the simple version.
  Phones and tablets on Standard use smaller pictures; `?graphics=high` has the full ones. If the browser closed the page on the ground, the next start uses the simple version for a week and offers *Full graphics again*.
- **Water** (`src/surface/waves.js`, `terrain.js`): a shared crest-shaped wave spectrum drives geometry and reflections at the local
  gravity, with calm lakes, stronger open-ocean swell, shore foam, capillary ripples and depth-dependent light attenuation.
  The surface reflects the analytic sky and clouds, not the actual surrounding geometry. The approximation is local; it does not simulate
  currents, underwater caustics or fluid dynamics. Low quality uses three swell components instead of six.
- **The real Earth** (`src/earth/`): the globe shows NASA's Blue Marble with measured relief and coastlines, turned to where it is at the
  simulated date and time (faster than about one turn in 12 seconds it only keeps turning). Made up are the clouds and the edge of the Arctic sea ice.
  Wherever you land, continents, coasts and the height of the land are true down to about 20 km; everything smaller is invented, as on the other planets.
  A ship that comes down within 60 km of Würzburg steers to the vineyards above the town. There you land on measured ground: heights every 25 m (150 m further out, to 42 km), the Main, woods, fields and
  the houses as surveyed: outlines, eaves, ridges and roof shapes of 162,500 of them, from here to Lohr and Marktheidenfeld, come from Bavaria's official 3D buildings (`src/earth/survey.js`; far away, and on low quality, boxes
  with the same heights stand for them). Around Wertheim, which is not in Bavaria, footprints are OpenStreetMap's, and most heights and roofs are estimated. Windows, doors, colours, chimneys and small dormers are invented everywhere. So are the rooms and shops one sees through the panes (drawn by the wall's shader alone), and the row of houses the panes mirror; the sky in them is the one above. Vineyards, orchards, meadows, hedges, rows of trees and some 18,000 single trees stand where OpenStreetMap has them (`src/earth/land.js`, `vines.js`). In the fields stand wheat, barley and beet (`crops.js`): which strip has which is guessed from its colour in the satellite's picture of June; which way the
  rows of vines run is worked out from the slope, and trees in woods and gardens are made up.
  Round the houses lie gardens (`src/earth/gardens.js`, `tools/earth/build-gardens.py`): some 4,700 walls, fences and hedges are OpenStreetMap's, but which ground belongs to which house, and its
  other hedges, fences, drives, paths, trees and shrubs, are made up from where the houses and streets are. On foot one climbs over them with a jump; the rover drives through hedges and fences. What sort of house stands there (`src/earth/facade.js`) follows from
  its use in the official register, its size, its height and how densely the ground around is built on, and so does what lies between the houses (`src/earth/yards.js`): paving in the old centres, asphalt round halls, gardens elsewhere. The page draws water at one level, so the landscape is shifted smoothly, by up to 44 m
  far away and 2 m near the town, to make up for the fall of the river. More places: `tools/earth/build-place.py` and `PLACES` in `src/earth/data.js`.
  From there the real roads lead to **Karlstadt, Lohr, Marktheidenfeld and Wertheim** (25, 43, 30 and 42 km), through 31 × 34 km of country with heights every 25 m, 87,000 more pieces of buildings, streets, railways,
  river and bridges; the buildings load on the way. The corner of the screen says which town you are in and which way the others lie. A ship coming down near one of them lands there; or search for the town, or
  `planetarium.standAt('Lohr')`.
  **Streets look like what they are on the map** (`src/earth/roadpaint.js`, `roadside.js`): motorways with lanes, hard shoulder, steel barriers and blue signs, federal roads with their yellow number, country roads with
  edge lines and white posts, town streets with kerb and pavement, cobbles, field tracks, paths and railway tracks. Course, kind, number, surface and which way passes above which come from the map. **Estimated or invented:**
  how many lanes there are, where a line, a post or a sign stands, how a bridge is built, and every height of a road: the map has none. Bridges, ramps, embankments and cuttings are worked out so that everything below has
  headroom and everything above can be reached (`tools/earth/build-grades.mjs`). Short underpasses lie in open cuttings; longer tunnels are missing (the road goes over the top).
  Built by `tools/earth/build-place.py`, `build-west.py`, `build-houses.py`, `build-ways.py`, `build-grades.mjs`, `build-land.py`, `build-gardens.py`, in this order.
  The second measured place is the **Grossglockner** (3,798 m; `?alps`, N on foot, or fly there: one lands where one likes): heights every 12.5 m in a square of 16 km and every 131 m to 42 km,
  the Pasterze glacier and the snow of 10 September 2023 from a satellite's picture, and the course of the Grossglockner High Alpine Road and its neighbours. How the asphalt looks, crags smaller than the
  measured grid and single trees are invented; tunnels are missing (the road goes over the top), and so are the houses. One starts on the Kaiser-Franz-Josefs-Höhe. `tools/earth/build-mountains.py`, `src/earth/road.js`.
- **High mountains** (`src/surface/mountains.js`): worlds with solid ground have ranges up to about 3,000 m above their valleys, with ridges, side valleys and, where it is cold enough, glaciers; none on city
  worlds and on bodies under 60 km radius. Each point is computed on its own (gullies are stripes along the slope, large ones first), so a mountain is the same for every visitor and from every side.
  They are invented; on the Earth they only stand where the real map is rugged, and on the real airless worlds they are worn round. The highest point of each range square has a name (invented, and not
  serious), an iron cross and a summit book (`src/surface/summits.js`). The line on the screen shows your height and the way to the next summit. N, or *Search → High mountains*, takes you to the foot of the highest one near by.
- **Life on Earth** (`src/earth/life.js` and its neighbours): in Würzburg cars, trams, trains, ships, walkers and cyclists move on the real network of
  39,000 pieces of street, path, track and river from the map; street lamps, benches and bridges stand where they really stand (heights and looks of bridges are
  estimated). Who drives or walks where, parked cars, timetables and everything anyone says are invented. Elsewhere there are herds of animals that live in
  the region (17 species with real sizes and facts, rough ranges, invented individuals). They graze, walk, and run when you come too close. E talks to people
  and reads field notes. The laser hurts nobody here. You can walk and drive over the bridges. The people
  are twelve dressed bodies from young to old, each with its own mix of skin, hair and dyed clothes (`src/earth/people.js`); nobody is a picture of a real person. Map data: `tools/earth/fetch-ways.py`, `build-ways.py`, `build-grades.mjs`.
- **Map on the ground** (`src/surface/minimap.js`): a round one on every world, turned the way you look; K or a tap changes the scale (200 m to 10 km). It samples the ground's own height function and the measured
  streets, railways and houses round Würzburg, so it is as real or invented as the ground itself. Beings that might attack and the speed camera on Mars are not marked. Gas giants have only the platform on it.
- **Cars around Würzburg**: a few on the streets, and they can be rammed with the rover or shoved by running into them (`src/earth/wrecks.js`): a rigid body with real
  gravity, momentum and friction, dents where it was hit, chain reactions, a short swim in the Main. Invented: nobody is hurt, and in a crash the rover counts four times its weight.
- **Rover**: a buggy waits next to the ship wherever there is solid ground (not on gas giants). E gets in and out, WASD or the arrow keys drive,
  Shift fires the booster, Space brakes all four wheels (held in the air, with WASD: flips and rolls; S alone dives), C changes the view (behind, cockpit,
  wheel), L the lights, R puts it back on its wheels, V calls it to you. Speed is limited by the real air (about 60 km/h in the soup of
  Venus, over 300 on the Moon), jumps by the real gravity, grip by the ground; it floats. The rover is invented, and so are the thrusters that
  press it down where gravity is too weak for tyres (on the Moon no wheel could push harder than 1.6 m/s²). There is no limit
  to how far you can drive. Ground-only fictional stability assistance damps lateral slip and yaw, and reduces speed in sharp turns.
  Ordinary braking still follows grip; `planetarium.drive({handbrake:true})` deliberately disables stability assistance.
  The physics is in `src/surface/car-physics.js`, without any graphics, and tested on its own.
  On Mars there is a speed camera (`src/surface/speedtrap.js`, invented): faster than 100 km/h it flashes, takes a real picture of the
  scene from where it stands and sends a fine by the rates of the German catalogue for cars outside towns (as of 2026). O objects;
  the answer needs the light's real time to Earth and back.
- **Light at 30 km/h** (`src/surface/slowlight.js` the formulas, `slowview.js` the picture, `slowtown.js` the rest; *Ideas → Slow light down*,
  `planetarium.slowLight()`): in Würzburg on foot. The town is drawn as it is, in one to six pictures, and each pixel is then bent (aberration) and
  recoloured (Doppler). Clocks, the flash and the speed camera's chase are computed. The limit is invented; colours outside the visible are a guess,
  the tint is 1.5 times as strong as computed, and the glare ahead is damped. People and cars are drawn where they are, not where their light set out.
- **Water** (`src/surface/waves.js`, `dive.js`, `post.js`): in normal quality the water mirrors the shore and the ship, as far as they are in
  the picture, and shows the bottom through as much water as there is. In water C dives and Space comes up. Light loses red first, and
  total reflection leaves a round window to the sky (the real 48.6°). The net of light on the bottom is a drawn pattern, not computed from the waves.
- **On foot**: WASD walks, Shift runs, Space jumps (as high as the real gravity allows – a jump on Phobos lasts minutes, so
  courtesy thrusters help), click the view for mouse look. F or a click fires the laser pistol, E picks up or talks, G drops,
  P takes a dump, H drinks, T takes off when you stand next to the ship. Gas giants get a floating platform over the clouds
  (mind the gap). Invented animals live on the living worlds (see *Creatures* below).
- **Würzburg in a tube** (invented, on the measured map): **U** on foot or in the rover, *Roll up Würzburg* among the ideas, `?tube`, or `planetarium.rollUp(true)`.
  4.6 by 6 km of the town roll up round you in 15 seconds, until the fortress hangs overhead and the Main flows in a circle. The piece of the map was chosen so that the river meets itself at the seam;
  the hills there are off by 25 m on average, which is left as a cliff with a strip that says where to put the glue. Only the picture is bent (`src/surface/tube.js`): walking, houses, light and shadows stay flat.
- **Creatures** (`src/surface/creature*.js`): every living world has up to three species of its own from six builds (grazers, runners, crawlers,
  long-legged giants, colossi, hoppers), about seven in ten also have something that hunts (stalker, spider or serpent), plus gliders where the air is thick
  enough; gas giants have drifting bells. A species is a set of dice rolls turned into bones and muscles; the skin is the surface of
  the muscles' common distance field, sculpted in a worker so that a landing does not stutter. Nothing is a recorded animation: feet stay
  where they were put down and the joints follow (inverse kinematics). Real rules behind invented animals: legs get thicker with gravity
  (square-cube law), walking, running and stride length follow the Froude number v²/(gL) (Alexander 1976), and the weight in the
  field notes (E) is the volume of the body times the density of water. Herds graze, look up, get used to a slow visitor and bolt from shots.
  Hunters creep up, charge and give up when out of breath; nobody is attacked at the ship, in the rover or right after landing, and whoever is caught
  wakes up at the ship (event `caught`). Colossi defend their space and herds their young: a baby can be kidnapped (E, `act('kidnap')`), follows from then on
  and is kept in `localStorage` (`src/surface/pets.js`).
  `world.creatures.startle(pos, radius, seconds)` makes them run, `collide(p)` keeps a walker out of their bodies.
- **Other stars**: the same drive goes on to the stars (see *From orbit to the stars* below); within 2,000 AU of one its system takes
  over – its planets on their measured orbits, at their true sizes. Their surfaces are invented from what is known
  (mass, radius, temperature): gas giants, lava worlds, deserts, ice, ocean and Earth-like worlds with plants coloured by their
  star's light. Six habitable-zone worlds are planet-wide cities (GJ 1061 d, Kepler-442 b, Wolf 1069 b, TOI-715 b,
  TRAPPIST-1 e, Kepler-296 e), each home of another invented people (`src/surface/peoples.js`): the robed Order of the Slow Lantern on TRAPPIST-1 e, the
  Murrak (clerks on four legs), the Ikkar (hunters, who attack whoever does not say hello), the Ool (eight arms), the Myco (mushrooms) and the Pip (small, large ears).
  They remember a visitor (`src/surface/minds.js`): tea, talks, shots, felled towers and people pushed aside by the rover add up to trust, fear and
  curiosity, which decide whether they come over, keep away or turn their backs, and to beliefs ("Whoever comes by rover does not brake") that hold
  until someone shows them otherwise. The same people live at the same places on every visit. All of it is invented, stays in the
  visitor's browser (`localStorage`), fades within 90 days and is deleted by *Forget me*; `planetarium.minds()` shows it.
  Their cities have seeded commercial cores, residential blocks, industrial halls, civic pavilions and garden districts.
  Neighbourhood parks have terrain-following lawns, open paths and trees with walker/rover collision. The layout is fictional and
  persists while travelling around the surface. The original plaza remains clear. Transport and interiors are future work.
- **Every star has planets.** The ~6,000 stars with known planets keep their real ones. Every other star in the
  catalogue (109,400 with distances, plus Gaia's stars within 50 pc) gets an *invented* system, made from its brightness
  and colour and seeded by the star, so it is the same on every visit: about 1.8 planets per star, small ones most
  common, neighbouring orbits apart as in Kepler's multi-planet systems, and a rocky planet in the habitable zone for
  about 3 in 10 stars (published estimates: 1 to 5 in 10). Pick a star (*Go to* or a click) to see its system, or fly
  the ship within 2,000 AU of any star to fly among its planets and land. The facts panel and the arrival message say
  "invented" for these. About one star in five has a world with aliens (or, rarely, a city world):
  *Search → Fly to the nearest life* (or `planetarium.findLife()`) takes you to the nearest one – from Earth that is
  Toliman (α Centauri B), 4.3 light-years away.
- **The laser hits everything.** Creatures, buildings, rocks; from orbit or from the ground, moons, planets and stars – the Sun
  included. A destroyed body is gone from the simulation: its moons fly on with their own speed and real gravity decides where
  they go. Shoot a star from the interstellar ship (the brightest within a degree of the nose) and it goes supernova.
  *Back to today* (R) brings everything back.
- **Dwarf planets and belts**: Ceres, Pluto with Charon, Haumea, Makemake and Eris on their real orbits; the main asteroid belt
  with its Kirkwood gaps, Jupiter's Trojans, the plutinos in 3:2 resonance with Neptune, the cold and hot classical Kuiper belt,
  the scattered disc and the inner Oort cloud (GPU particles on Kepler orbits; *Settings → Stars and sky → Asteroid & comet belts*).

### Phones and tablets

`src/touch.js`: a thumb stick, a free area to look around, and buttons that press the same keys as a keyboard, so each action is written once.
Only buttons that do something at this place are shown. A mouse takes them away again; `?touch=1` or `?touch=0` settles it. On small screens
the viewpoints and the settings wait behind *Menu*, and surfaces use smaller cloud and ground textures.

**Game controller.** `src/gamepad.js`: an Xbox controller, or any other that the browser reports in its "standard" layout, for the ship, low flight, landing by hand, on foot, the rover
and the camera in space. Press a button to wake it; Menu lists what every button does. Its buttons press the keyboard's keys, sticks and triggers are analogue.
In scripts, `planetarium.steer({ x, y, turn, seconds })` turns the ship in free flight, too.

### Meeting others (private for now)

Only with a private link (`?live=` and a key, which the page then remembers), visitors on foot on the same world see each other: an astronaut or a rover, their ship, a rolled name, and gestures
(keys 1 to 9). The page asks first; without a yes there is no connection. It then sends where one is in the universe, on a world also the heading, the
ship's place and gestures, to a small service that keeps none of it; places and gestures on a world reach only visitors within a few kilometres ([server/README.md](server/README.md)). There is no free text.

- `src/net/place.js`: a place is a direction on the globe's map plus the height over the ground there, so it means the same in every visitor's own
  frame. `live.js` is the connection: ten places a second at most, others shown 0.2 s late so that they move evenly. `src/surface/others.js` draws them.
  In each picture at most five people within 70 m are whole figures (or whole rovers), six ships within 400 m whole ships, and twelve have their name over their head;
  everybody else is a simple shape of few triangles, all of one kind in one draw call (`src/surface/others-far.js`).
- **Where the others are**: everyone who has it switched on is marked in space with their rolled name, on worlds, in ships and between the stars;
  several on one world or at one distant star share a mark. A click flies there. *Who is where* (also in the search, `planetarium.players().everyone`
  and `planetarium.follow(name)`) lists everybody. `src/net/whereabouts.js`: places in a form that does not depend on the page's own date (AU from
  the body near by, parsecs from the Sun between the stars), and only names that this page knows itself. `src/net/map.js`: marks and list.
- *Invite someone here* copies a link that leads a few steps away from you and to your date, on other stars after the flight there.
- **The same time**: every page has a clock of its own, so two people can stand side by side at noon and at midnight. Whoever meets somebody can offer them their date
  (a card, key Y); it is sent only then, and nothing changes for the other before they say yes. They are then set down again at the same place. On the ground the clock stands still, in flight it runs on for each by themselves.
- **A universe of one's own** (`src/net/fork.js`): with other gravity or masses, without some of the planets, or with a habitable Mars, one is out of sight of the others, and the heading says so.
  An invitation from there leads into that universe: the link holds what is different and a random number. The service learns the number only, so guests meet each other and nobody else. Their planets start from
  where they really are at that date, not from where the changed gravity has taken them since. Whoever changes something again is in a new one; *Back to everybody's universe* leads out. Ships in flight do not see each other there.
  A universe without its Sun, or one in the middle of billiards, cannot be shared.
- **Gas giants**: the platforms float one to each square kilometre, always in its middle (`src/surface/raft.js`), so an invitation leads to the same deck. It has six berths for ships.
- **Their ships**: within 30 km another visitor's ship in flight is drawn at its true size, turned the way it flies, with its engines and in the right
  light (`src/galaxy/mates.js`). *Go there* flies up to it and stops 60 m away. Places in space count from the body a ship moves along with, so
  they fit on pages with different dates.
- **Following between the stars** (`src/net/pursuit.js`): *Follow* asks the service every 2.5 s where that ship is and flies after it, in between on as it was going, until it is
  500 AU ahead. When it arrives at a star, the flight goes on to its side; if somebody leaves for the stars while one is still on the way to them, the flight turns after them. The service tells nobody else where a ship between the stars is.
- Not yet: bumping into each other, seeing each other's laser.

### Scripting API (for agents, and later multiplayer)

The page exposes `window.planetarium`. Everything in and out is plain JSON, so the same calls and events can later travel over
a network (another player's events become your commands).

```js
planetarium.where()           // { mode, system, near, altKm, speedKmS, onSurface, site: { what, lat, lon }, carrying, tally, missions, … }
planetarium.goTo('Vega')      // camera to a star, galaxy or body
planetarium.ship(true)        // board the ship
await planetarium.land('Mars')// aim, full throttle, resolves on touchdown
planetarium.aim('Io'); planetarium.throttle(0.5); planetarium.stop(); planetarium.fire()
planetarium.walk({ forward: 1, turn: 20, seconds: 3 })   // on a surface ({ dive: 1 } goes down in water, -1 up)
planetarium.walkTo('ship')    // walk to something listed in where().nearby (an id or a kind: ship, crate, sage, alien, person, animal; in a city world also market, seller, passer-by)
planetarium.act('shoot' | 'use' | 'takeoff')
planetarium.act('callship')             // on the ground: the ship comes to you; where().at: your place, and the way to the ship
planetarium.act('board' | 'getout' | 'callrover' | 'view' | 'lights' | 'upright')   // the rover; its state: where().rover
planetarium.drive({ throttle: 1, steer: 0.3, boost: true, seconds: 3 })   // in the rover; also brake, handbrake
planetarium.drive({ x: 400, z: -250 })   // it drives there by itself: metres east and south of the ship
planetarium.standAt(28, 86.9) // on foot anywhere on the Earth (degrees north, east); or 'Lohr', 'Marktheidenfeld', 'Wertheim'
planetarium.findLife()        // camera to the nearest star with aliens or a city world
await planetarium.mountains() // on foot below the highest mountain near by, else the Grossglockner; where().at.summit: the way up
planetarium.travel('Proxima Centauri') // from anywhere to anywhere; resolves on arrival, rejects if you steer away or set another target
planetarium.visit('Comet 12')           // … or to a dot of the belts: 'Belt rock 5', 'Kuiper object 77', 'AU Mic rock 7000'
planetarium.visit('Sloan Great Wall')   // … and all the way down to a planet: of any star, nebula, cluster or galaxy (invented where none is known)
planetarium.pick(400, 300)    // what is the dot at that place of the window? Its name works in travel and visit
planetarium.gravity()         // { ms2, g, sources: [{ name, ms2, share }], tidalMs2 }
planetarium.goTo('Starman')   // the Tesla Roadster; travel, aim and fire work on it too
planetarium.pizza()           // a pizza for the black hole; then throttle(1), and throttle(0) in time; where().pizza has the clocks
planetarium.backstage(true)   // to the tear in the sky; planetarium.lever(-1 … 5) sets gravity, walk() and act() work in there; false: out
planetarium.photon()          // you are light; then 'push', 'skip', 'back', 'real', 'again', 'stay' (on the bridge), 'end'; where().photon has the clocks
planetarium.glass(true)       // into a glass of wine and out among the galaxies; 'hold', 'go', a number (powers of ten so far), false; without anything: where
planetarium.eclipse('Luxor')  // chase the Moon's shadow; then 'stand', 'glass', 'fast', 'space', false; or a date; without anything: how it stands
planetarium.oops()            // deletes the Sun; again (or oops(false)) puts it back
planetarium.revenge()         // Pluto's revenge
planetarium.terraform(1000)   // Mars, made habitable (invented): on the way to that year, 0 is today
planetarium.standAt(18.4, 77.5, 'Mars') // on foot at a place on Mars (here: Jezero crater)
planetarium.standAt(-43.3, -11.2, 'Moon') // the same on every world with real maps (here: Tycho)
planetarium.say('hello')
planetarium.on('land', (ev) => …) // land, takeoff, jump, arrive, interrupted, destroyed, supernova, mission, system, say ('*' for all)
planetarium.events()          // the last 200 events
```

## Solar system

- Real gravity between the Sun, 8 planets and 12 moons, starting from today's planet positions
- Every globe is turned by the date, so a place has the same time of day for everyone; moons keep their near side towards their
  planet. Only the Earth's rotation is measured, the starting angle of the others is chosen
- Tweak the physics live: Sun gravity, gravitational constant, mass of any body, time speed and direction
- Bodies that touch merge (momentum is conserved). Push the Sun's gravity "over 9000" and the inner planets fall in;
  when the Earth arrives, the Sun explodes. That last part is not physics.
- **Throw in a second Sun** (*Search*): a star of one solar mass comes in from 40 AU at 30 km/s and passes
  the Sun a few AU away. The planets are flung onto new orbits or out of the system. (A real star comes that close
  perhaps once in the Sun's lifetime.)
- **Oops** (button below the Sun's facts, or *Search*): deletes the Sun, or puts it back. Everything leaves in a
  straight line and in the dark. (Gravity acts at once here; in reality the Earth would notice after 8 minutes.)
- **Starman**: the Tesla Roadster on its real orbit (JPL Horizons elements, see `src/solar/oddities.js`), falling along with the
  planets as a massless particle. Focus on it, or fly there with the ship.
- **Pluto's revenge** (*Search*): Pluto returns with Jupiter's mass and flies at the Earth. Pluto's steering is
  invented, the damage on the way is not.
- **Terraform Mars** (button at Mars, from space and on foot): a thousand invented years in half a minute, with thicker air, a
  sea and plants. The relief it happens on is measured (MOLA), so Hellas and the northern lowlands fill up. All known ice gives
  a sea at −4,630 m; the end of the story, an old shoreline at −3,792 m, takes nearly four times that. The carbon dioxide within reach
  would give about 20 mbar (Jakosky & Edwards 2018), so the dense air is invented, like the years and the plants.
- **Behind the scenery** (*Ideas → Look behind the sky*, `?workshop`, `?workshop=in`; `src/workshop`, all of it invented): 1.3e7 kpc out, just in
  front of the afterglow of the Big Bang, the sky is a painted canvas with a tear. The workshop behind it is drawn into the tear, so one sees it from
  outside and flies in without a cut. Its gravity lever is the real `gMult`: the Solar system on the table there is the computed one.
- **The universe in a glass** (*Ideas*, `?glass`): one zoom without an end. From the clouds over Würzburg to a glass of Silvaner on the old bridge,
  through bubbles, tartar crystals, yeast, molecules and an oxygen atom into a proton, out among the galaxies, and home to the same glass, which
  is a little emptier every time. Wheel or pinch: faster, slower, backwards. To scale: everything in the wine (12 % alcohol: one molecule in 25), the
  orbitals of oxygen (Slater's charges) and the nucleus. Invented: the glass, the colours down there, and the shortcut from a quark to the
  cosmos. Below 1 µm motion is slowed down enormously (`src/glass`; the numbers are in `dive.js` and `field.js`).
- **Pizza express** (*Pizza* or P on board, `?pizza`): deliver a pizza to somebody hovering 3, 1.5 or 1.05 Schwarzschild radii from Sagittarius A*,
  in 30 minutes or it is free – by whose clock? Invented: pizza, pizzeria, customers. Computed: the clocks of the pizzeria (far away), the
  courier and the customer, added up in the Schwarzschild metric along the way really flown (`src/galaxy/pizza.js`, tested against hovering,
  free orbits, free fall and special relativity). The drive stays below the speed of light for once: 80 %, with boost 95 %, as measured on the spot.
  Left out: spin, the time an order takes to travel, and what the engine would weigh.
- **You are light** (*Ideas* or *Search → You are light*, `?photon`): from the Sun's core out through the gas, eight minutes to the Earth, over the
  old bridge in Würzburg and into the eye of a tourist, who blinks. Real: the way from the Sun, the places and sizes of the planets, light's time for
  it (490 s on average; it follows the date), and what the Sun is like inside (a standard solar model). Computed: every trip's own random walk, on average 170,000 years
  (Mitalas & Sills 1992, quoted from memory). Invented: that it is the same particle all the way (each collision swallows one and sends out another), the colours
  in the Sun, the view, and the tourist. *Push outwards* does what it does for real light: nothing. See `src/galaxy/photon.js`.
- **Chase the Moon's shadow** (*Search → Solar eclipse*): umbra and penumbra on the globe, worked out from where Sun, Moon and Earth stand; the
  camera goes along, or one stands in its way – or tries to stay in it with the rover. Six real eclipses from 1973 to 2081, any other by its date.
  Against NASA's predictions: greatest eclipse within 13 s, durations within 1.5 s, central line within about 20 km (46 km near the end of
  the path of 2026), see `tests/eclipse.test.mjs`. The Moon follows Meeus' series at a jump to a date; after a month of simulated time it has
  drifted some 350 km. Invented: the corona's shape, the weather, the marks on the globe.
- **Russell's teapot**: between the Earth and Mars, invented, and in no list. Search for it by name.
- **Meteor showers** (*Solar system → Meteor showers*): the 37 showers of the IMO 2026 visual list as streams through
  the point of Earth's orbit where they peak – one at a time or all at once – plus a sky chart of the radiants for an
  observer on Earth. Details and sources: [src/meteors/README.md](src/meteors/README.md).
- **Satellite swarm** (*Solar system → Satellite swarm*): see below.
- Planet textures are generated procedurally on startup, except the Earth and Mars, which use measured maps
- Works without a GPU: detects CPU rendering and lowers texture size and resolution automatically
- Sizes are magnified by default ("Body size ×"); set it to 1 for true scale.

URL options: `?walk` (start on foot in Würzburg; `?walk=28,86.9`: anywhere on the Earth, degrees north and east), `?alps` (start below the Grossglockner), `?tube` (Würzburg, rolled up), `?focus=Saturn`, `?tex=0.5` (texture scale), `?quality=low|high`, `?graphics=high|standard` (level of graphics; by default High with a graphics card of its own, Standard on phones and laptops, also a switch in the panel that is remembered in `localStorage`), `?fps` (frame rate panel with a text to copy), `?picture=0` (space without the HDR pass), `?steady=0` (flight to the ground without the smoothing over several pictures), `?speed=1` (log10 days/s), `?paused`,
`?sun2` (second Sun), `?oops`, `?revenge`, `?eclipse=Spain`, `?terraform` (or `?terraform=400`), `?pizza`, `?glass`, `?workshop`, `?photon` (or `?photon=7`, always the same walk), `?focus=Starman`, `?meteors=one|all`, `?iau=7`, `?sky`, `?lat=…&lon=…`, `?swarm` (with `?scenario=1…4`, `?period=long`, `?algo=NH`, `?metric=…`).

## Milky Way

- Stars are test particles moving in a fixed gravitational potential: a bulge, a thin and a thick disk, and a dark-matter halo
  (loosely after McMillan 2017), plus a rotating bar (40 km/s/kpc) and a rotating two-armed spiral pattern (20 km/s/kpc).
  The stars don't attract each other, which is what makes ~100k of them affordable on a CPU.
- The spiral arms are a density wave. Young blue stars, glowing hydrogen (HII) clouds and dust are born on the arms. They then
  drift off as they orbit, fade and are reborn on an arm. Old stars only respond weakly to the arms.
- The Sun is integrated alongside, starting from its real position and velocity, so you can follow its ~240-million-year orbit.
- Tweak dark matter, bar and spiral strength live (*Settings → Galaxies → Milky Way*, far out). The rotation curve shows how much of the orbital
  speed comes from stars and how much from dark matter. Set dark matter to 0 and watch the outer disk fly apart.
- **Compare the curve with measurements:** tick *Compare with Eilers et al., Table 1* below the rotation curve. White squares are
  16 of the 38 measured speeds ([Eilers et al. 2019](https://arxiv.org/abs/1810.09466): every second one from 5.3 to 20.3 kpc), orange is the visible matter
  alone, mint is visible matter plus a halo whose mass is fitted. The one free number is the halo's mass, as a multiple of the model's own; its shape and the visible
  matter are kept as they are, and the errors of the measurements are not weighted. The fit belongs to the chart: it changes nothing in the simulation, and
  *Dark matter ×* does not change the fit.
- The simulation runs in Web Workers. It settles for 250 Myr before "today" so the bar and arms are already in place.
  It runs on the galaxy clock, together with the Local Group simulation.

## Galaxies and the real sky

Out here two things live together: a **simulation** of the five large galaxies over billions of years, and the **real sky
as measured today**, from catalogues and photographs. The clock stands still when you arrive from the planets. Press
space to let the future run. Start out here directly with `?lg` (or any of the URL options at the end of this section).

### The real sky (today)

Zoom from the whole Local Group down to a single star without a cut, or pick a destination with *Search*
(Alpha Centauri, the Pillars of Creation, Orion Nebula, Sagittarius A*, Omega Centauri …). Every name in the scene can be
clicked.

- **119,625 real stars** from the HYG catalogue (Hipparcos, Yale Bright Star, Gliese). The 109,400 with a measured
  parallax sit at their true 3D positions; each star's size on screen follows the brightness it would really have from
  wherever the camera is. Fly to Alpha Centauri and the Sun becomes a first-magnitude star in Cassiopeia.
- **All 88 constellations**, drawn as lines between the real stars, with their Latin (IAU) names. From Earth they look
  familiar. Fly a few dozen light-years away and they fall apart, because their stars are at very different distances
  (the lines fade out beyond about 500 light-years, where they only form a tangle).
- **View from Earth** (button at the top, or `E`): look around the whole celestial sphere and zoom in to a twentieth of
  a degree. *Horizon: place and time* adds the horizon and compass for a place (default Würzburg) and time, the Sun
  and the planets, and lets the sky turn.
- **32 nebulae and star clusters** at their measured distances, 15 of them with **photographs** from ESO and Hubble,
  placed at their true position, size and orientation. From afar they are small glowing markers.
- **155 globular clusters and 405 galaxies** out to 5 Mpc from the Local Volume Database: the dwarf galaxies around
  the Milky Way and Andromeda, the rest of the Local Group, and the neighbouring groups (M81, Centaurus A, Sculptor,
  IC 342/Maffei).
- The **Milky Way band** seen from the Sun is NASA's Deep Star Maps 2020 (built from Gaia data).
- **Gaia stars**: the 29,034 stars within 50 parsecs (163 light-years) that the naked-eye catalogue lacks, mostly red
  dwarfs, and the members of 17 star clusters (Pleiades, Hyades, Beehive, Alpha Persei, Coma, IC 2602, M7, the Orion
  Nebula Cluster, the Double Cluster, Jewel Box, Wild Duck, Omega Centauri, 47 Tucanae, M4, M13, M22): about 26,000
  stars picked by their shared motion across the sky. Fly to Omega Centauri and it is a ball of single stars.
- **6,477 exoplanets around 4,840 stars** (NASA Exoplanet Archive). Stars with planets carry a green marker. Fly to
  one (TRAPPIST-1, Kepler-90 …) and its planets orbit to scale, with the habitable zone as a green ring and a table of
  sizes, orbits and years. The Sun's planets are the Solar-system simulation itself.
- **The sky from any star** (L, or *Sky from the selected star*): stand at Sirius or TRAPPIST-1 and look around. The
  constellations are bent out of shape, and the Sun is one more star.

### Light and time

- **Light travel time** (HUD, on by default): for whatever is selected, when the light you see left it, and what the
  Earth looked like when the light that reaches the camera left home ("the year 1189: cathedrals are being built").
- **Supernova on demand** (B, or *Blow up the selected star*): the star explodes as a type II supernova. The flash
  spreads as a sphere at the speed of light, so a camera 50 light-years away sees nothing for 50 years. Then the
  light curve of a real supernova plays (peak, three-month plateau, radioactive tail), followed by the growing shell
  of the remnant. The HUD counts down until the flash reaches the camera and the Earth. The supernova clock runs fast
  while you wait. Any star can be blown up; in reality only those above eight solar masses do this.

### The black hole

Zoom into the Galactic centre (*Search → Sagittarius A\**), or *Search → Fly the ship to the black hole* (the ship flies all the way; `?hole` starts there), to Sagittarius A*, 4.3 million solar masses. Every pixel is a
light ray traced through the Schwarzschild metric: the shadow is 2.6 Schwarzschild radii wide, the sky behind it is
bent into an Einstein ring, and the gas disc shows its far side folded over the top. The side of the disc turning
towards you is brighter and bluer (Doppler), the inner edge redder (gravity). The HUD shows how much slower your
clock runs. Cross the horizon and the screen goes black for good; the ship is handed back after a moment.
The S-stars use orbital elements after Gillessen et al. 2017, rounded; S2 is checked against its 16-year period.
What is not real: the bright thin disc (the real Sgr A* is surrounded by faint, hot, puffy gas), and the background,
which is the Milky Way panorama as seen from the Sun, not from the Galactic centre. The hole does not rotate here.

### Music

With the sound on (M), a soprano sings between the stars, and the rover has a radio (Q: next station; thrash metal first). Who is
heard, how loud and through what: `src/music/player.js`; the recordings and their stations: `src/music/tracks.js`. Without air the
radio is heard inside the rover only. The stations are invented; the recordings are real and free to use, also commercially, if they
are named (`public/music/LICENSE.txt`, a test keeps list, files and licences together). Nothing is loaded before the sound is on.

### The universe

- **The cosmic web** (*Zoom out: the cosmic web*): 600,000 galaxies and 80,000 quasars of the 1.6 million with a
  redshift from the Sloan Digital Sky Survey, at the distances where they are today. Clusters, walls and voids are
  named. In the far south, where that survey never looked, 63,709 galaxies of the 6dF Galaxy Survey join in; under
  *The universe* they can be switched off, and a slider shows galaxies only up to a redshift. A click on one shows its
  catalogue number, redshift and quality ([how they were chosen](docs/southern-galaxies.md)). The dark wedges are unsurveyed, not empty, and the spikes pointing at
  us are an artefact of measuring distance by speed. How bright the dots are drawn is a
  choice for the eye, most where the web fills the view.
- **All we can see** (*Zoom out: all we can see*): the cosmic microwave background (WMAP) as the wall around the
  observable universe, 46 billion light-years away.
- **Rewind to the Big Bang** (*Turn back time*): the galaxies crowd together, the first of them have not formed
  before about 500 million years, then come the dark ages, and from 3,000 K on the whole sky glows. The HUD gives
  age, redshift and temperature from a flat ΛCDM model (H0 = 67.7, Ωm = 0.31). The rewind ends 200,000 years after
  the Big Bang, behind the wall no light gets through. The picture rides along with the expansion; galaxies are
  drawn where they are today, moved together, not where they really were.

### Sound and VR

- **Sound** (M, off by default). Space is silent, so this is a translation: the ship's engine, rising with the
  rapidity, and five pulsars (Crab, Vela, Geminga, J0437−4715, B1919+21) ticking at their true rates, as a radio
  telescope plays them. Select one or fly within about 100 light-years. Flying towards one makes it tick faster.
- **VR** (*Settings → Enter VR*, shown when a headset is found; experimental and untested on real hardware). The headset
  looks around from the page's camera; the thing in focus floats 1.5 m away, with the stars in depth around it.
  The right thumbstick turns and zooms. Names, menus and the black hole are not shown in the headset.

What is *not* real: the five large galaxies (Milky Way, Andromeda, Triangulum, the two Magellanic Clouds) are particle
models, shown with their photographs while the simulation is at today. Near the Sun, where real stars are known, the simulated particles are hidden. Limits of the real data:
- For cluster stars beyond a few hundred light-years no single star's depth can be measured: the error is larger
  than the cluster. Each gets the most probable distance from its own parallax and the cluster's size; for the
  globular clusters that is a random draw. The bright Pleiades in the naked-eye catalogue are moved to the cluster too.
- Exoplanet orbits: sizes, periods and eccentricities are measured, the orientation in space and the planet's place
  on its orbit today mostly are not, and are assumed.
- The star catalogue is complete only to about magnitude 7–9, and parallaxes get unreliable beyond roughly 1,500
  light-years. From outside, the catalogue looks like a ball of stars around the Sun. That is the edge of the data,
  not a star cluster. Around the Pillars of Creation (5,700 light-years away) there are no catalogue stars at all.
- The Milky Way band is a view from the Sun; it fades out when the camera is more than ~1,000 light-years away.
- A nebula photograph is a flat picture facing the Sun. It is right when seen from our side and has no depth.
- A galaxy photograph becomes a tilted disc. Which side of the tilt is near us is a guess, and so are some galaxy types.
- Star sizes come from visual brightness and temperature, which underestimates red supergiants (Betelgeuse comes out
  at about 270 solar radii, the measured value is about 760).
- Everything real is valid for today. Stars move, so when the simulation runs, the real sky fades out within the
  first 250,000 years (dwarf galaxies and globular clusters within 120 million years). *Restart from today* brings it back.
- Planets and the Sun in the Earth view come from Kepler ellipses (good to about a degree). The Moon, precession
  since 2000, refraction and the brightness of the daytime sky are left out.

Mars: heights from MOLA (NASA/GSFC), colours from the Viking orbiters (NASA/JPL/USGS), both public domain, made by
`tools/mars/build-globe.py`; see `public/mars/LICENSE.txt`.

The Earth from space (`public/earth/`, made by `tools/earth/build-space.py`): land from ESA WorldCover's Sentinel-2 composite 2021
(CC BY 4.0) on NASA's Blue Marble, the clouds of 20 March 2026 from NOAA's GMGSI (public domain), lights at night from
VIIRS, Light Every Night (CC BY 4.0). The air is computed, scattering step by step (`src/solar/air.js`), and drawn twice as thick as it is.

Moon, Mercury, Phobos, Ceres, the large moons, Pluto and Charon: mosaics and heights of the space probes that went there
(NASA, published by USGS Astrogeology, public domain), made by `tools/worlds/build.py`. `public/worlds/LICENSE.txt` names the
missions and says what is made up: the colours of grey mosaics, the parts nobody has seen, everything below a few kilometres.

Jupiter, Saturn, Uranus, Neptune and Saturn's rings: exposures of the Hubble Space Telescope (NASA, ESA, STScI, OPAL programme,
A. Simon, public domain), turned into maps by `tools/worlds/build-giants.py`. How clouds and rings throw light and shadows:
`src/solar/giants.js` and `src/solar/rings.js`.

The assets in `public/sky/` are built by `node tools/sky/build.mjs` (needs curl, ImageMagick and ffmpeg),
`node tools/sky/build-exo.mjs` (planets), `python3 tools/sky/build-gaia.py` (Gaia stars; needs numpy) and
`python3 tools/sky/build-cosmos.py` (galaxy survey and microwave background; needs numpy, Pillow, healpy) and
`node tools/sky/build-south.mjs` (galaxies of the southern sky).
`tools/sky/register.py` checks every photograph's position against the Digitized Sky Survey; the archive's own
coordinates were right to 4 arcseconds for the Hubble frames, but off by 22 to 581 arcseconds for all eight ESO frames, which now carry measured centres.

Data and image credits:
- Stars: [HYG database 4.1](https://www.astronexus.com/projects/hyg) by David Nash, CC BY-SA 4.0.
- Constellation figures: [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, BSD 3-Clause.
- Globular clusters and galaxies: [Local Volume Database](https://github.com/apace7/local_volume_database)
  (Pace 2025, Open Journal of Astrophysics 8), CC0. Large neighbouring galaxies: Karachentsev et al. 2013.
- Milky Way: NASA/Goddard Space Flight Center Scientific Visualization Studio, [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851).
- Photographs, all CC BY 4.0: ESO (Eagle, Omega, Trifid and Helix nebulae, Omega Centauri), ESO/Igor Chekalin (Orion
  Nebula), ESO/VPHAS+ (Lagoon and Carina nebulae), NASA, ESA/Hubble and the Hubble Heritage Team (Pillars of
  Creation, Horsehead, Bubble), NASA, ESA and Allison Loll/Jeff Hester (Crab), NASA, ESA and C. R. O'Dell (Ring),
  NASA, ESA and the Hubble SM4 ERO Team (Butterfly), NASA, ESA, Hubble Heritage Team, A. Nota and the Westerlund 2
  Science Team (Westerlund 2). Sources and distances are listed in `tools/sky/objects.mjs`.
- Faint stars and cluster members: ESA [Gaia](https://www.cosmos.esa.int/gaia) Data Release 3, via NASA/IPAC IRSA.
- Planets: [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) (Caltech/IPAC).
- Galaxies and quasars: [Sloan Digital Sky Survey](https://www.sdss.org/) Data Release 17; south of −25°: 6dF Galaxy
  Survey, final release (Jones et al. 2009 and 2004), via [HEASARC](https://heasarc.gsfc.nasa.gov/W3Browse/all/sixdfgs.html). Microwave background:
  NASA / WMAP Science Team, nine-year map. Pulsar periods: ATNF Pulsar Catalogue.
- Galaxy photographs: Digitized Sky Survey 2 (STScI/NASA), Pan-STARRS1 and the DESI Legacy Imaging Surveys, via
  CDS hips2fits; built by `python3 tools/sky/build-galaxies.py` (needs numpy, scipy, Pillow). Sources per galaxy in
  `public/sky/galaxies.json`.
- Twigs and bark on the trees of the surface worlds: photographs from [EZ-Tree](https://github.com/dgreenheck/ez-tree)
  by Daniel Greenheck, MIT (bark originally from Poly Haven, CC0, and TextureCan); built by `python3 tools/surface/build-foliage.py`
  (needs numpy, scipy, Pillow). Licence: `public/surface/LICENSE.txt`.
- The Earth: [Blue Marble: Next Generation](https://visibleearth.nasa.gov/collection/1484/blue-marble) (NASA Earth Observatory, public domain; the copy in the npm package
  three-globe) and the relief map from the same source; heights from the [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS (Mapzen; ETOPO1 and GMTED: NOAA, USGS;
  SRTM: NASA; EU-DEM: produced using Copernicus data and information funded by the European Union); coastlines: Natural Earth (`world-atlas`).
  Würzburg: contains modified Copernicus Sentinel data 2025 (Sentinel-2, 12 June 2025); land cover © ESA WorldCover project 2021 / contains modified Copernicus Sentinel
  data (2021) processed by ESA WorldCover consortium, CC BY 4.0; buildings © OpenStreetMap contributors, [Overture Maps Foundation](https://overturemaps.org), ODbL,
  and their measured shapes: Bayerische Vermessungsverwaltung – [www.geodaten.bayern.de](https://www.geodaten.bayern.de), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed
  (`buildings.bin`, `ways.bin`, `grades.bin`, `land.bin`, `plants.bin` and most of `wide/` in `public/earth/wuerzburg/` are derived databases under the ODbL).
  Grossglockner: heights from the Terrain Tiles on AWS (Austria: © offene Daten Österreichs, Digitales Geländemodell, CC BY 3.0 AT; around it EU-DEM); contains modified Copernicus Sentinel data 2023
  (Sentinel-2, 10 September 2023); land cover as above; roads © OpenStreetMap contributors, Overture Maps Foundation, ODbL (`public/earth/glockner/roads.bin` is a derived database under the ODbL). Made by `tools/earth/`; licences: `public/earth/LICENSE.txt`.
- Ground and rock of the surface worlds: scans of real ground from [Poly Haven](https://polyhaven.com) (CC0), at 1K first and then at 2K:
  forrest_ground_01, dry_ground_rocks, gravelly_sand, moon_01, rock_face_03, cliff_side, snow_03, dark_rock_02, rocks_ground_02,
  rock_boulder_dry, forrest_ground_03, forest_leaves_03, withered_grass, mossy_rock and dry_ground_01. Their relief, shading, roughness and play of colours are real places on Earth; the colour of each world
  as a whole and its landscape are not from them (`tools/surface/build-ground.py`)
- Walls and roofs of the buildings: scans by Poly Haven, CC0, in `public/surface/walls/`. They are KTX2 (Basis) files, which stay compressed on the graphics card,
  so that phones get the full size too (`src/surface/walltex.js`, `ktx.js`); built by `python3 tools/surface/build-walls.py` (needs `ktx` from KTX-Software 4.3+)
- The cat's table: wood_table_worn by Poly Haven, CC0 (`public/cat/table.webp`). The cat herself is our own work, no scan and no model of anybody's.
- People on the Earth: bodies, skins, clothes and hair from [MakeHuman](http://www.makehumancommunity.org) and its community packs, CC0, by way of the npm package
  ara3d-data 1.4.0; put together by `tools/earth/people/build-maps.py` (needs numpy, Pillow) and `build-meshes.mjs`. Licence: `public/earth/LICENSE.txt`.
- Sky survey used for checking positions: Digitized Sky Survey (STScI/NASA), served by CDS Strasbourg.

### Spaceship

Press F (or the "Spaceship" button) to take the controls where the camera is. W/S or the mouse wheel is the throttle, A/D, the
arrow keys or dragging steer, Q/E roll, clicking a name turns the nose towards it, Space or X is a full stop, Esc leaves the ship.

- **Sublight drive (physics).** The throttle sets the rapidity, so the speed `tanh(φ)` creeps towards the speed of light and stops
  at 0.9999 c (Lorentz factor 70.7). The HUD shows speed, Lorentz factor and two journey clocks: Earth's, and the ship's, which
  runs slower by the Lorentz factor. Even at 0.9999 c, Alpha Centauri takes 4.3 Earth years, so the **time-lapse** (`,` / `.`,
  0.01 to 10 million years per second) decides how long you actually wait. It changes how fast you watch, not the physics.
- **Relativistic view** (R, on by default): aberration `cos θ' = (cos θ + β)/(1 + β cos θ)` crowds the sky towards the direction of
  flight, the Doppler factor `D = γ(1 + β cos θ)` shifts each star's black-body temperature to `D·T`, and its visual brightness
  changes by `B_V(D·T)/B_V(T)/D²`. Ahead, cool stars brighten and turn blue-white while hot ones drift into the ultraviolet;
  behind, everything goes infrared and dark. Labels follow the aberrated positions.
- **Engine with constant thrust (G).** W pushes, S brakes, with the thrust set under *Engine thrust (g)*. The ship
  follows the relativistic rocket equation: at 1 g it is close to the speed of light after a year, and reaches
  Andromeda in 28 years of ship time (pushing half the way, braking the other half) while 2.5 million years pass at home.
- **Warp drive (G again, not physics).** Up to a billion times the speed of light, both clocks run alike, no relativistic optics.
  Labelled as fiction in the HUD.
- Simplifications: the engine is as strong as needed (no g-limit, no fuel), the ship flies where its nose points, the world stays
  at today (the galaxies do not move while you fly, and stars are drawn where they are now, not where their old light shows them), photographs and the Milky Way map are treated
  as 5,200 K surfaces for the colour shift (brightening capped at 4×), and there is no interstellar gas hitting the hull at Lorentz factor 70.

### The simulation (the future)

- Each galaxy is a rigid, spherical mass distribution (bulge + disk + dark halo). The galaxy centres attract each other, and
  Chandrasekhar dynamical friction makes them lose orbital energy, so they can merge. Stars are test particles feeling every galaxy
  ("restricted N-body", as in Toomre & Toomre 1972). Tidal tails, bridges and the final elliptical remnant all emerge from that.
- Starting positions and velocities come from van der Marel et al. 2012 (M31, M33) and Kallivayalil et al. 2013 (Magellanic Clouds).
  Disk orientations are derived from each galaxy's inclination and position angle on the sky.
- With the default values, the Large Magellanic Cloud is swallowed after ~3.8 Gyr. The Milky Way and Andromeda first pass each
  other after ~4.7 Gyr and merge after ~5.8 Gyr (published estimates: first passage ~3.9–4.5 Gyr, merger ~6 Gyr).
- Andromeda's sideways (tangential) velocity is poorly known (17 km/s in 2012, ~57 km/s with Gaia). Change it under "Starting
  conditions" to see whether the collision still happens.
- **God mode** (*Settings → Galaxies → Gravity and masses*, far out): *Gravity ×* turns gravity up or down for everything while it runs (at 0 the
  galaxies fly apart), and *Throw Andromeda at the Milky Way* restarts with Andromeda coming head-on at 500 km/s,
  five times its real speed.
- Caveats: the halos stay rigid (in reality they are deformed and stripped), the dynamical-friction rate is capped once two centres
  have sunk together, and the disk orientations of M33 and the LMC are approximate.

URL options: `?focus=Pillars of Creation` (any name in the scene, or a galaxy), `?earth`, `?look=Orion` (Earth view turned to it),
`?fov=20`, `?horizon`, `?lat=…&lon=…`, `?time=2026-12-24T20:00Z`, `?run` (start with time running), `?speed=2` (log10 Myr/s),
`?lg` (start out among the galaxies), `?ship` (start in the spaceship), `?trip=Proxima Centauri` (the flight there from the planets), `?boom` (blow up the focused star), `?light=0`, `?hole` or `?hole=6` (at the black hole, distance in
Schwarzschild radii), `?disk=0`, `?from=Sirius` (the sky from that star), `?web` (cosmic web), `?rewind=0.8`, `?throw`, `?t=4500` (jump ahead, Myr), `?vt=57` (Andromeda's sideways speed), `?dist=400`, `?n=0.5`, `?paused`.

## Satellite swarm

A layer of the Solar system: open *Solar system → Satellite swarm* in the control panel and tick *Show the swarm* (or load
`index.html?swarm`). The Earth then becomes a schematic globe with real coastlines, and the date runs through the
thesis' test period in January 2011. `swarm.html` redirects there.

A re-implementation of the experiments in T. Niebler, *Clusteralgorithmen für Multisatellitensysteme*, diploma thesis,
Universität Würzburg (Lehrstuhl für Robotik und Telematik), 2011
([publications](https://www.informatik.uni-wuerzburg.de/datascience/staff/former-staff/niebler/publications/)).
The thesis asked how a swarm of small satellites can organise itself into clusters, so that only cluster heads talk to
expensive ground stations and everything else goes over cheap inter-satellite links. The original used AGI STK and a Java
framework. This version runs in the browser.

**Taken from the thesis**
- Four scenarios:
  1. 13 real CubeSats on three similar orbits (UWE-1, UWE-2, SwissCube, BEESAT…).
  2. 7 satellites from one launch.
  3. 50 QB50-like satellites right after deployment.
  4. The same 50 strung out along the orbit.

  The TLEs are taken from the appendix, the random orbits follow tables 4.1/4.2.
- 12 ground stations in Europe, the USA and East Asia.
- Two test periods: 1 day every 8 minutes, and 2 months every 8 hours.
- Orbits: SGP4 for the TLEs, Kepler elements with J2 perturbation for the random ones (the two propagators the thesis used in STK).
- Algorithms with the thesis' adaptations:
  - WCA (weighted)
  - BC (randomised heads with a dynamic cluster size)
  - PMW (power/mobility weights, tolerant maintenance, energy model)
  - NH, the thesis' own "nearest heuristic" with a cap on cluster size
- Comparison criteria from section 4.4:
  - cluster size and its spread
  - gap to the ideal number of cluster heads over each ground-station group
  - reclusterings and reassignments
  - throughput estimate, eq. 4.7–4.11

**New**
- *KP*, a contact-plan aware algorithm. Orbits are predictable, so heads are chosen by their ground passes in the next 96 minutes,
  and members by how long their link to the head will last. This is the idea from the thesis' outlook.
- A no-clustering baseline.
- Two link models. The thesis does not state a range: STK chains with default settings only need line of sight, which
  allows links of several thousand kilometres. The page shows that model next to a limited range (default 1000 km).
- A store-and-forward data model. Every satellite produces data and members hand it to their head whenever the link exists.
  Heads downlink at 1200 bit/s, up to 10 minutes per snapshot. The page counts the data delivered and the ground sessions used.
  This model is only meaningful for the 1-day period: with one snapshot every 8 hours most passes are not sampled.

**Results with the default settings (seed 2011)**
- The thesis' findings hold up:
  - In scenario 3, WCA and PMW form a single cluster.
  - PMW often leaves many satellites without a cluster: its head of 49 members runs out of energy after about four rounds.
  - WCA reclusters most often in the long runs.
  - NH gives the highest thesis throughput right after deployment.
- The ground-contact question: in scenario 3 (1 day, line of sight) NH, KP, BC and the baseline deliver 97–98 % of the
  generated data, WCA 92 %, PMW 20 %.
  - Without clustering this takes 1,740 ground sessions; NH needs 244, the new KP 176, BC 71 and WCA 35.
  - Few large clusters need the fewest sessions, but then one head serves up to 49 members: exactly the overload the
    thesis tried to avoid. No single number captures both, so the page shows sessions next to the cluster sizes.
  - In scenario 4 with a 1000 km range, KP needs the fewest sessions of all algorithms that deliver nearly all data
    (572, against 676 for NH and 742 for WCA).
- With a realistic range, the real 2011 satellites of scenarios 1 and 2 are almost never close enough to link. Clustering then
  collapses to "every satellite on its own". The line-of-sight assumption mattered a lot for those scenarios.
- The thesis' throughput estimate rewards many parallel downlinks, so "no clustering" scores highest on it. It measures
  snapshot capacity, not the cost of ground contact.

**Interpretations where the thesis is ambiguous**
- WCA distances are measured in units of 1000 km. Read literally ("kilometres"), the penalty of 100 for "no ground
  station" would be smaller than any real station distance, contradicting the stated intent.
- BC's P = max(8, N/2) uses N = number of satellites in the network.
- NH's target cluster count n is a parameter (default 5). This reproduces the cluster counts reported in the thesis.

URL options (together with `?swarm`): `?scenario=1..4`, `?period=long`, `?range=1000` (start with the limited-range model), `?algo=NH|BC|WCA|PMW|KP|NONE`,
`?metric=sessions|delivered|tpCum|recl|…`, `?k=40` (snapshot), `?tab=table`, `?paused`.

See [IDEAS.md](IDEAS.md) for what might come next.

## Licence

The code and the documentation are under the [MIT licence](LICENSE). **Data, pictures, music and models are not:** each keeps the licence of its authors, listed in
[src/sources.js](src/sources.js) (on the page under *Sources*) and in the `LICENSE.txt` files in `public/`. Some allow no commercial use, among them the Gaia stars and 46 pictures of galaxies.
Whoever wants to sell something built on this has to replace those first.

Dev pages (not part of the build): `surface-test.html?kind=mars|moon|pluto|jupiter|city|…` shows one surface on its own, `&low=0|1` picks the quality
(`&tex=earth&tseed=4.1&lat=20&lon=50`: as it is at that spot of a painted globe),
`textures-test.html?items=type:seed:r,g,b` the generated planet maps.
