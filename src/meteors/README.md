# Meteor showers

A layer of the solar-system scene (`index.html`, control panel → Meteor showers). `meteors.html` only redirects there.

- **One shower or all at once:** each stream is drawn in the 3D scene as a conic through the point of Earth's orbit
  where the shower peaks, with particles drifting along it. Showers that are active on the simulated date are
  highlighted. Click a label, pick from the list or type an IAU number to select one.
- **Jump to the next peak** moves the simulation date; focus the Earth to follow it through the stream.
- **Sky chart from Earth:** altitude and azimuth of the radiants for an observer (default: Würzburg) at the simulated
  time, with the Sun's altitude so you can tell day from night.
- The catalog holds the 37 numbered showers of the IMO 2026 visual-list table (omitting the unnumbered Antihelion
  Source). Other IAU numbers are not modelled.

Source: International Meteor Organization (IMO) – [www.imo.net](https://www.imo.net/).

The **IMO 2026 meteor shower calendar**, table 5, supplies nominal solar longitude, equatorial radiant and entry speed.
The model infers one representative conic per shower at the encounter (assuming a circular Earth orbit, then scaled
to Earth's real distance at that longitude) – not measured individual orbits. Streams are clipped at 32 AU. Particle
distribution, speed along the stream and the streaks in the sky chart are illustrative and predict no rates.
Observer altitude/azimuth is geometric and ignores weather, terrain and refraction. Shower dates refer to the 2026
calendar. For CAMS observations, see [Ian Webster’s MeteorShowers.org](https://www.meteorshowers.org/).

Run the model checks from the repository root:

```sh
node --test "tests/*.test.mjs"
```
