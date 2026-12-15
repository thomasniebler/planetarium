# Meteor showers

Open `meteors.html` through the Planetarium scene links. The browser-only view
uses Canvas 2D and the existing Vite multi-entry build, with no new dependency.

- **Solar system:** orbit tracks, nominal meteoroid stream and Earth.
- **Follow Earth:** camera follows Earth while the date moves through the stream.
- **Watch from Earth:** local horizontal coordinates, radiant and illustrative streaks;
  the default location is Würzburg. Set latitude, longitude and UTC for other views.
- A searchable index includes the 37 numbered showers in the IMO 2026 visual-list
  table (omitting the unnumbered Antihelion Source). IAU numbers outside that
  catalog link to the original viewer; they are not modeled locally.

Source: International Meteor Organization (IMO) – [www.imo.net](https://www.imo.net/).

The **IMO 2026 meteor shower calendar**, table 5, supplies nominal solar longitude,
equatorial radiant and entry speed. The model uses a circular Earth orbit and
a representative conic inferred at the encounter, not measured individual
orbits. Particle distribution and emission rate are illustrative; distances
are compressed on screen. Observer altitude/azimuth is geometric and excludes
twilight, weather, local terrain and refraction. Shower dates refer to the 2026
calendar. For CAMS observations, see [Ian Webster’s MeteorShowers.org](https://www.meteorshowers.org/).

Seven scene-specific WebP files are decorative AI-generated artwork, not sky
maps or images of the particular astronomical simulation.

Run the model checks from the repository root:

```sh
node --test tests/meteors.test.mjs
```
