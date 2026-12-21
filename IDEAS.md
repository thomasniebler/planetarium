# Idea list

Things that would be fun (or useful) to add later. Nothing here is implemented yet.

## Funny
- **Blinking micro black hole near Uranus** – stationary, pops in and out of existence at random
  intervals; while it exists it has real mass, so Uranus' moons get yanked around. Tiny lensing shader.
- **Planet slingshot** – grab any planet with the mouse and fling it; velocity = drag vector.
- **"Oops" button** – deletes the Sun. Everything leaves in a straight line, politely.
- **Pluto's revenge** – Pluto (with its heart) returns with Jupiter's mass and a grudge.
- **Death Star moon** around a gas giant; fires a green beam at whatever is focused.
- **Teapot** – Russell's teapot in orbit between Earth and Mars, too small to find unless you know.
- **Tesla Roadster / Starman** on its real heliocentric orbit.
- **Moon made of cheese** texture toggle; flat-Earth toggle (a disc, physics unchanged, turtle optional).
- **Planet billiards** – enable collisions: bodies merge (or shatter into debris) on impact.
- **Gravity sign flip** – G < 0, everything repels. Also: gravity that pulses to a beat.
- **Disco Sun** – cycles colours, planets get lit accordingly.
- **Honest scale mode with a "you are here" sign** – 1× sizes and a sad little arrow at Earth.

## Serious-ish
- Gravity exponent slider (1/r^n instead of 1/r²) – needs an adaptive integrator for the moons.
- Comets with tails.
- More moons (Miranda, Ariel, Mimas, Iapetus…), Saturn ring shadow on the planet.
- Earth night lights, eclipse shadows (moon shadows on planets).
- Spawn-a-body tool: click to place, drag to set velocity, pick mass.
- Jump to date, real ephemerides at start instead of mean elements.
- Camera that co-rotates with a planet / sits on a surface looking up.
- Energy & angular momentum readout to show integrator health; save/share a scenario via URL.

## Astronaut
- **Multiplayer**: several astronauts in one universe. The scripting API (`window.planetarium`) already speaks in plain JSON
  commands and events, so a small relay server could pass one player's events to the others (positions, shots, destroyed bodies).
  Open question: whose universe wins when two players blow up different things (a shared, authoritative clock and state).
- **Agents as fellow travellers**: an AI agent driving its own astronaut through the same API (fly to, land, walk, shoot, say).
- Fuel, a real rocket drive in-system (Hohmann transfers), aerobraking with heat glow.
- Real Earth terrain at the landing site (elevation tiles) instead of a generated one.

## Galaxies
- Live (self-gravitating) N-body disk with a Barnes–Hut tree or on the GPU, so bars and spirals form on their own.
- Planets of the Solar system in the Earth view and the ship from the same simulation (they still use Kepler ellipses there).
- Red supergiant sizes from bolometric luminosity, limb darkening and starspots on the star close-ups.
- Galaxy photographs with depth (a separate bulge, dust lanes as an absorbing layer), and the near side of each tilt from measured kinematics.
- Split the main bundle (the Solar system and the galaxy code load together, 620 kB).
- Still deeper real stars from Gaia (millions, level-of-detail tiles, streamed by region); the Moon and precession in the Earth view.
- Gravity assists for the spaceship (the Sun, Sgr A*), a rotating (Kerr) black hole, the sky of the Galactic centre behind it.
- An all-sky galaxy survey (2MRS) to fill the wedges the Sloan survey leaves empty; VR tested on real headsets, with names in 3D.
- Dwarf galaxies (M32, NGC 205, Sagittarius dSph, Fornax…) as small satellites in the simulation (they are only drawn today); the Magellanic Stream.
- Live halos (particles instead of rigid spheres) for a more realistic merger remnant.
- Run the Local Group backwards to its past (needs care: dynamical friction is not time-reversible).

## Satellite swarm
- Continuous time instead of snapshots, so passes and link durations are measured instead of assumed (10 min per pass).
- Multi-hop clusters and gateway satellites (excluded in the thesis), contact-graph routing (DTN/CGR) as a comparison.
- A realistic link budget (transmit power, antenna, data rate falling with distance) instead of a hard range.
- Current constellations from live TLEs (e.g. today's CubeSats or a Starlink shell) and federated-learning style workloads.

