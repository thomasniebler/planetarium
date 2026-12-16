# Planetarium

Interactive gravity simulations in the browser (three.js), in three scenes you can switch between at the top left:

- **Solar system** (`index.html`): an N-body simulation of the Sun, planets and moons, with two optional layers:
  meteor showers, and a satellite swarm around the Earth.
- **Milky Way** (`galaxy.html`): ~100k stars orbiting in a barred spiral galaxy.
- **Local Group** (`localgroup.html`): the real sky from catalogues and photographs – 120,000 stars, all constellations, nebulae,
  clusters and 400 galaxies, from Alpha Centauri out to the neighbouring galaxy groups, also as seen from Earth – and a simulation of the
  Milky Way, Andromeda, Triangulum and the Magellanic Clouds over billions of years, including the Milky Way–Andromeda collision.

## Solar system

- Real gravity between the Sun, 8 planets and 12 moons, starting from today's planet positions
- Tweak the physics live: Sun gravity, gravitational constant, mass of any body, time speed and direction
- Bodies that touch merge (momentum is conserved). Push the Sun's gravity "over 9000" and the inner planets fall in;
  when the Earth arrives, the Sun explodes. That last part is not physics.
- **Throw in a second Sun** (control panel → Physics): a star of one solar mass comes in from 40 AU at 30 km/s and passes
  the Sun a few AU away. The planets are flung onto new orbits or out of the system. (A real star comes that close
  perhaps once in the Sun's lifetime.)
- **Meteor showers** (control panel → Meteor showers): the 37 showers of the IMO 2026 visual list as streams through
  the point of Earth's orbit where they peak – one at a time or all at once – plus a sky chart of the radiants for an
  observer on Earth. Details and sources: [src/meteors/README.md](src/meteors/README.md).
- **Satellite swarm** (control panel → Satellite swarm): see below.
- Fly to any body, zoom from the whole system down to a single moon
- Planet textures are generated procedurally on startup (no image assets)
- Works without a GPU: detects CPU rendering and lowers texture size and resolution automatically

```sh
npm install
npm run dev
```

URL options: `?focus=Saturn`, `?tex=0.5` (texture scale), `?quality=low|high`, `?speed=1` (log10 days/s), `?paused`,
`?sun2` (second Sun), `?meteors=one|all`, `?iau=7`, `?sky`, `?lat=…&lon=…`, `?swarm` (with `?scenario=1…4`, `?period=long`, `?algo=NH`, `?metric=…`).

Sizes are magnified by default ("Body size ×"); set it to 1 for true scale.

## Milky Way

- Stars are test particles moving in a fixed gravitational potential: a bulge, a thin and a thick disk, and a dark-matter halo
  (loosely after McMillan 2017), plus a rotating bar (40 km/s/kpc) and a rotating two-armed spiral pattern (20 km/s/kpc).
  The stars don't attract each other, which is what makes ~100k of them affordable on a CPU.
- The spiral arms are a density wave. Young blue stars, glowing hydrogen (HII) clouds and dust are born on the arms. They then
  drift off as they orbit, fade and are reborn on an arm. Old stars only respond weakly to the arms.
- The Sun is integrated alongside, starting from its real position and velocity, so you can follow its ~240-million-year orbit.
- Tweak dark matter, bar and spiral strength and pattern speeds live. The rotation curve shows how much of the orbital speed comes from
  stars and how much from dark matter. Set dark matter to 0 and watch the outer disk fly apart.
- The simulation runs in Web Workers (one per core, up to 6). It settles for 250 Myr before "today" so the bar and arms are already in place.

URL options: `?speed=1` (log10 Myr/s), `?focus=sun`, `?view=top|edge`, `?n=0.5` (particle count scale), `?quality=low|high`, `?paused`.

## Local Group

Two things live in this scene: a **simulation** of the five large galaxies over billions of years, and the **real sky
as measured today**, from catalogues and photographs. The page opens on today with time standing still. Press space to
let the future run.

### The real sky (today)

Zoom from the whole Local Group down to a single star without a cut, or pick a destination under *Real sky → Go to*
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
  sizes, orbits and years. The Sun has its own eight planets where they are today.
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

*Fly there in the spaceship* (or `?hole`) takes the ship to Sagittarius A*, 4.3 million solar masses. Every pixel is a
light ray traced through the Schwarzschild metric: the shadow is 2.6 Schwarzschild radii wide, the sky behind it is
bent into an Einstein ring, and the gas disc shows its far side folded over the top. The side of the disc turning
towards you is brighter and bluer (Doppler), the inner edge redder (gravity). The HUD shows how much slower your
clock runs. Cross the horizon and the screen goes black for good; the ship is handed back after a moment.
What is not real: the bright thin disc (the real Sgr A* is surrounded by faint, hot, puffy gas), and the background,
which is the Milky Way panorama as seen from the Sun, not from the Galactic centre. The hole does not rotate here.

### The universe

- **The cosmic web** (*Zoom out: the cosmic web*): 600,000 galaxies and 80,000 quasars of the 1.6 million with a
  redshift from the Sloan Digital Sky Survey, at the distances where they are today. Clusters, walls and voids are
  named. The survey covers a third of the sky: the dark wedges are unsurveyed, not empty, and the spikes pointing at
  us are an artefact of measuring distance by speed.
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
- **VR** (*View → Enter VR*, shown when a headset is found; experimental and untested on real hardware). The headset
  looks around from the page's camera; the thing in focus floats 1.5 m away, with the stars in depth around it.
  The right thumbstick turns and zooms. Names, menus and the black hole are not shown in the headset.

What is *not* real: the five large galaxies (Milky Way, Andromeda, Triangulum, the two Magellanic Clouds) are particle
models. Near the Sun, where real stars are known, the simulated particles are hidden. Limits of the real data:
- For cluster stars beyond a few hundred light-years no single star's depth can be measured: the error is larger
  than the cluster. Each gets the most probable distance from its own parallax and the cluster's size; for the
  globular clusters that is a random draw. The bright Pleiades in the naked-eye catalogue are moved to the cluster too.
- Exoplanet orbits: sizes, periods and eccentricities are measured, the orientation in space and the planet's place
  on its orbit today mostly are not, and are assumed.
- The star catalogue is complete only to about magnitude 7–9, and parallaxes get unreliable beyond roughly 1,500
  light-years. From outside, the catalogue looks like a ball of stars around the Sun. That is the edge of the data,
  not a star cluster. Around the Pillars of Creation (5,700 light-years away) there are no catalogue stars at all.
- The Milky Way band is a view from the Sun; it fades out when the camera is more than ~1,000 light-years away.
- A photograph is a flat picture facing the Sun. It is right when seen from our side and has no depth.
- Everything real is valid for today. Stars move, so when the simulation runs, the real sky fades out within the
  first 250,000 years (dwarf galaxies and globular clusters within 120 million years). *Restart from today* brings it back.
- Planets and the Sun in the Earth view come from Kepler ellipses (good to about a degree). The Moon, precession
  since 2000, refraction and the brightness of the daytime sky are left out.

The assets in `public/sky/` are built by `node tools/sky/build.mjs` (needs curl, ImageMagick and ffmpeg),
`node tools/sky/build-exo.mjs` (planets), `python3 tools/sky/build-gaia.py` (Gaia stars; needs numpy) and
`python3 tools/sky/build-cosmos.py` (galaxy survey and microwave background; needs numpy, Pillow, healpy).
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
- Galaxies and quasars: [Sloan Digital Sky Survey](https://www.sdss.org/) Data Release 17. Microwave background:
  NASA / WMAP Science Team, nine-year map. Pulsar periods: ATNF Pulsar Catalogue.
- Sky survey used for checking positions: Digitized Sky Survey (STScI/NASA), served by CDS Strasbourg.

### Spaceship

Press F (or the "Spaceship" button) to take the controls where the camera is. W/S or the mouse wheel is the throttle, drag or the
arrow keys steer, Q/E roll, clicking a name turns the nose towards it, Space or X is a full stop, Esc leaves the ship.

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
- **God mode** (control panel → Physics): *Gravity ×* turns gravity up or down for everything while it runs (at 0 the
  galaxies fly apart), and *Throw Andromeda at the Milky Way* restarts with Andromeda coming head-on at 500 km/s,
  five times its real speed.
- Caveats: the halos stay rigid (in reality they are deformed and stripped), the dynamical-friction rate is capped once two centres
  have sunk together, and the disk orientations of M33 and the LMC are approximate.

URL options: `?focus=Pillars of Creation` (any name in the scene, or a galaxy), `?earth`, `?look=Orion` (Earth view turned to it),
`?fov=20`, `?horizon`, `?lat=…&lon=…`, `?time=2026-12-24T20:00Z`, `?run` (start with time running), `?speed=2` (log10 Myr/s),
`?ship` (start in the spaceship), `?boom` (blow up the focused star), `?light=0`, `?hole` or `?hole=6` (at the black hole, distance in
Schwarzschild radii), `?disk=0`, `?from=Sirius` (the sky from that star), `?web` (cosmic web), `?rewind=0.8`, `?throw`, `?t=4500` (jump ahead, Myr), `?vt=57` (Andromeda's sideways speed), `?dist=400`, `?n=0.5`, `?paused`.

## Satellite swarm

A layer of the solar-system scene: open *Satellite swarm* in the control panel and tick *Show the swarm* (or load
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
