# Measured galaxies of the southern sky

Decision: [#225](https://github.com/thomasniebler/planetarium/issues/225). Data: [#227](https://github.com/thomasniebler/planetarium/issues/227). View: [#228](https://github.com/thomasniebler/planetarium/issues/228).

```mermaid
flowchart LR
  A["6dFGS table<br/>124,647 entries"] -->|"quality 3 or 4<br/>redshift 0.003 to 0.25"| B["113,296"]
  B -->|"south of −25°"| C["64,805"]
  C -->|"plates or spectrum<br/>say galaxy"| D["63,709<br/>south.bin"]
  E["SDSS galaxies<br/>cosmos.bin"] -. "matched, never merged" .-> D
```

Rebuild with `node tools/sky/build-south.mjs`. It stops if the checksum of the input or one of the first three counts differs. Every entry left out is counted by its reason in `public/sky/south.json`.

**What counts as a galaxy.** The catalogue has two witnesses, and one of them must say so: the source is extended on the photographic plates (SuperCOSMOS class 1), or every spectrum of it was fitted best by a galaxy template (1 to 5 in the [description of the table](https://heasarc.gsfc.nasa.gov/W3Browse/all/sixdfgs.html)). 1,096 entries have neither and stay out. The other template numbers are not explained there, so they count neither way. A galaxy with a bright core can pass; a quasar beyond redshift 0.25 cannot.

**Checked where both surveys looked** (`tools/sky/calibrate-match.py`). Our SDSS file holds 68 % of the SDSS galaxies, so 0.68 is the most to expect:

| 6dFGS entry | found among the SDSS galaxies |
| --- | --- |
| extended on the plates | 2,252 of 3,425 (0.66) |
| only the spectrum says galaxy | 97 of 164 (0.59) |
| neither, left out | 1 of 12 (0.08) |

**Matching.** 4″ and 400 km/s, from the same comparison with the original SDSS DR7 positions: 99.2 % of the true pairs lie within 4″ (8 of about 3,600 by chance), 99 % of their velocities within 334 km/s. Another redshift at the same place is *discordant*, several that fit are *ambiguous*; both are reported and never merged. In the southern part no SDSS galaxy is near, and no two 6dFGS entries are within 4″ of each other.

**Velocity frame.** Heliocentric, not corrected for the Sun's motion against the microwave background, like SDSS. The [survey's paper](https://www.mso.anu.edu.au/6dfgs/Publications/REFEREED/6dFGS_DR3_fullres.pdf) (Table 6) calls its corrected redshift heliocentric. Measured: the median difference to SDSS is 13 km/s, and it does not follow the Sun's motion (slope −0.01, where 1 would mean different frames). Distances use the same cosmology as the SDSS points.

## On the page

![The same view with the Sloan survey alone, with the southern galaxies, and cut at redshift 0.05](images/southern-galaxies.jpg)

*Same camera, headless Chromium, brightness raised to 5, labels hidden, taken before the map was made brighter (below). The bright clumps on the left are the invented clusters.*

*Settings → Galaxies* (far out): a switch for the southern galaxies and a slider for the redshift. `await planetarium.survey({ south, maxZ, cone })` does the same and lists the southern galaxies of a direction.

- **The cutoff is exact in the south:** the file is sorted by redshift, and the front part is drawn. The Sloan file holds only places, rounded to 0.04 Mpc, so there the distance that belongs to the redshift decides. The quasars all lie beyond redshift 0.3 and go with any cutoff.
- **Brightness is a choice, not a measurement.** 6dFGS took only bright galaxies, a tenth as many, so each dot is drawn 4 times as bright as a Sloan one. As in the Sloan sky, a share of the faintest dots is left out of the picture; pointing, lists and counts always use all.
- **The whole map is brighter in the middle distance** (`lift` in `south.js`): Sloan, south and quasars alike get up to 7 times the light, most about 420 Mpc from the Sun, where the web of galaxies fills the view and used to be nearly black. Closer than 60 Mpc and beyond about 5,000 Mpc nothing changes: there the map was bright enough or already burnt white. The microwave background is untouched. More dots are drawn for it: in software, 33 ms per picture against 31 at phone size on low, 255 against 198 at 1280 × 720 on high; not measured on a graphics card.
- **No invented galaxies among them:** the ones made up for the Fornax and Shapley clusters disappear while the southern survey is on.
- **Cost:** 63,709 dots on every device. South adds 0.37 MB (places) and 0.69 MB (names) compressed; about 0.5 MB of graphics memory and 1.7 MB of ordinary memory, calculated.

![The galaxy map from two distances, before and after it was made brighter](images/galaxy-map-brightness.jpg)

*Same cameras, headless Chromium, standard graphics, brightness 0.7 (the default), labels hidden. The white dot is the Local Group with its neighbours.*

**Limits.** A redshift also contains the galaxy's own motion, so clusters are stretched along the line of sight. The survey skips the band of the Milky Way (10° to either side) and sees only bright galaxies: few dots far out means few were measured. An empty direction is unknown, not empty.
