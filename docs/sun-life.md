# The life of the Sun

**Experiments → Life of the Sun**, search for *Life of the Sun*, or open `/#sun`. A timeline appears over the scene: drag it, press play, or tap the Hertzsprung–Russell diagram. The Sun, the planets' orbits, the habitable zone and the Earth follow. Closing it returns to today. Flying, landing, the view from Earth and leaving the Solar system close it too: nobody lands in that future yet.

From a script: `planetarium.sunLife(7.5)` (age in billion years, 4.57 is today; `null` outside the table), `sunLife(true)` opens it, `sunLife(false)` closes it, `sunLife()` tells the state. Events: `sunlife`, `engulfed`.

## Where the Sun comes from

[MIST](https://mist.science/) version 2.5, one solar mass, solar composition, no rotation (Dotter et al. 2026, [doi:10.3847/1538-4365/ae48f3](https://doi.org/10.3847/1538-4365/ae48f3); Dotter 2016; Choi et al. 2016). `src/solar/sun-track.js` holds 0.04 to 11.67 billion years: from the start of hydrogen burning to the end of the pulses of the second giant phase. The planetary nebula and the white dwarf are not included. `tools/sun/build-track.mjs` makes the file from the published table (`MIST_v2.5_feh_p000_afe_p0_vvcrit0.0_EEPS.txz`, `00100M.track.eep`). It only drops rows that a straight line in age already gives, to 0.002 in log L, 0.001 in log R and 0.0004 in log T. Outside the table there is no answer (`RangeError`), no extrapolation.

The model star is not tuned to be our Sun. At 4.57 billion years it is about 7 % too bright, 1 % too large and 60 K too hot. Brightness and radius are therefore given relative to the model's own today, and sunlight and the habitable zone follow from that. What the giant reaches (AU), its temperature and its mass are taken from the table as they are.

## The planets: an approximation

- A planet's orbit widens as the Sun loses mass, a ∝ 1/M, with the same eccentricity. In the scene the planets go round by the usual simulated gravity at the usual time-lapse; only the size of their orbits is set.
- **Left out: tides.** A planet raises a bulge on the giant, which pulls it inwards. Drag in the outer gas, collisions between planets and changes of eccentricity are left out as well.
- A planet is **hidden** from the age at which the Sun reaches the nearest point of its orbit, and stays hidden. That is what the model itself says.
- A planet is **flagged** “probably gone”, and still drawn, where the model keeps it outside but an estimate of the tides (Zahn 1977, with the numbers of [Schröder & Smith 2008](https://arxiv.org/abs/0801.4031)) has pulled it in. The estimate decides only the flag, never an orbit.

In this table Mercury ends in the first giant phase, Venus in the second (by the estimate already in the first), and the Earth stays just outside but is flagged in the second. **Models disagree here:** Schröder & Smith let the Sun lose a third of its mass and swell to 256 radii in the first giant phase, against 4 % and 152 here, and find the Earth swallowed then. The older MIST 1.2 reaches 352 solar radii in the second phase. Do not read the Earth's fate off this page as settled.

## The Earth

- Habitable zone: 1.1 to 0.53 times today's sunlight (Kasting et al. 1993), scaled with the Sun's brightness only, not its colour.
- *Seas evaporate* at 1.1, *dry* at 1.4 times today's sunlight. Clouds and the carbon cycle may shift this by hundreds of millions of years.
- *Rock melts*: 1,400 K where the Sun stands overhead, without air to carry heat away.
- What the dry and the molten Earth look like is made up, and today's continents are shown at every age. The stars and meteor showers around are today's as well.

Tests: `node --test tests/sun-life.test.mjs` (published rows, L = 4πR²σT⁴, the second model, the ends of the table, orbits and tides).
