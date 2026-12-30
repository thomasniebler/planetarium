# Who can see the Earth cross the Sun?

**Ideas → Find out who is watching**, **Experiments → Civilizations → Show the band and its stars**, `/?antisolar`, or search for *antisolar*. Measured stars and a published search, nothing invented. Scope and decision: [#234](https://github.com/thomasniebler/planetarium/issues/234).

![The band from outside: gold stars inside, violet rings near the edge, turquoise outline where the pilot listened (headless Chromium, 1280×720, low settings)](images/antisolar-point.jpg)

```mermaid
flowchart LR
  C["stars.bin · gaia.bin"] --> B["bandStars()<br/>inside · near edge"]
  D[Day] --> A["antisolarPoint()<br/>opposite the page's Sun"]
  B & A --> P[Panel, names, dots] & S["planetarium.antisolar()"]
  R["PILOT<br/>published numbers"] --> P & S
```

**The band.** Only from a narrow strip along the ecliptic does the Earth pass in front of the Sun. [Heller & Pudritz 2016](https://arxiv.org/abs/1603.00776) give its full width as 0.520° to 0.537°, by the Earth's distance from the Sun. Halved, these are our limits:

| Ecliptic latitude, either side | Class | Within 135 ly | At any distance |
| --- | --- | ---: | ---: |
| below 0.2600° | inside | 101 | 661 |
| 0.2600° to 0.2685° | near edge, uncertain | 9 | 31 |
| above 0.2685° | outside | not shown | not shown |

The margin that comes with it is 0.264° minus the latitude, negative beyond the nominal edge.

**The stars** stay where the catalogues have them: HYG at epoch 2000, Gaia DR3 at 2016.0. How they have moved since is not in our files, so even "inside" is a statement about the catalogue position. Members of distant Gaia clusters are left out, for their depth is estimated.

**The date** is the closest passage of the antisolar point, worked out from the page's own path of the Earth. It does not promise a transit.

**The search** is the pilot of [Sheikh et al. 2026, AJ 172, 288](https://doi.org/10.3847/1538-3881/aeaa59) with the Allen Telescope Array: 3 nights, about 17 hours, 1064 to 2378 MHz, right ascension about 20.266 to 21.312 h, no narrow-band signal from the sky. It would have noticed a transmitter of about 20 TW out to 44 to 124 light-years, depending on the frequency. The page draws outlines only, because the telescope's beam covered a small part of the band's height. The article calls the pilot a summer 2023 one and, once, a summer 2024 one, so no year is given.

**Scripts:** `await planetarium.antisolar({ star: 'Wolf 359' })`, `({ date: '2026-07-30' })`, `({ playing: true })`; `antisolar(false)` leaves, and date, camera and ship are as they were.

Run `node --test tests/antisolar.test.mjs`.
