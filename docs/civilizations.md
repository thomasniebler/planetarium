# The Great Silence

Run `node tools/civilizations.mjs 2026` from the repository root. The optional argument
is a nonzero unsigned 32-bit seed. The JSON contains two independent experiments.
Run `node --test tests/civilizations.test.mjs` to check the model including the bundled catalogue demo.

## Whose clock?

The CLI reads named stars with measured distances within 12 light-years from the bundled sky
catalogue. It treats each entry as a fixed site, including components of multiple stars.
All positions are heliocentric light-years. Earth sits at the origin. Time is in years from a
fictional common epoch. The catalogue supplies positions only. Every population parameter is
a toy assumption. The sample is incomplete and carries no evidence of actual civilizations.

`civilizations(sites, options)` returns the complete history, including future settlements.
Each site has a 25% chance of independent emergence uniformly within the first 20 years.
The first arrival occupies the site permanently, even after its two-year radio lifetime ends.
At birth each settlement has a 50% chance of launching a single probe at 0.1 c to a random
other site within 10 light-years. An occupied destination ends that attempt. To replay a run,
preserve the seed, site order, coordinates and options.

`observe(history, until, observer)` returns only signal edges that have arrived by the cutoff.
The CLI's `earth` log ends at year 50. For seed 2026, Wolf 359 goes silent in year 9.31,
Earth first hears it in year 15.10, and its probe reaches Lalande 21185 in year 47.92.
The model assumes perfect detection with no noise, attenuation or pointing constraints.

## Watching it among the stars

**Experiments → Civilizations → Watch it among the stars**, `/?silence`, or search for *silence*. The history of seed 2026
is drawn on the real stars: a glow per settlement, a line per probe, a sphere per signal (full rim: the first signal, dashed
rim: the last). The panel always says that the history is invented. It has its own clock, from year 0 to 60, and opens paused
at year 12: Wolf 359 is already silent, and here nobody has heard of it. That is what the switch is for:

| View | What is drawn, named and told |
|---|---|
| What has happened | The history up to this year. Where a probe is bound for stays untold until it arrives |
| What Earth has received | Only what `observe()` returns for this year. Never a probe, because a probe sends nothing |

Both come from `pictureAt()` in `src/galaxy/silence.js`; figures, names, sentences, the list and the script answer have no
other source. ← → move by half a year (Shift: five), Space plays, Escape leaves with date, camera and ship as they were.
It opens from space or on board, not from the ground, the view from Earth or among the planets of another star.

`await planetarium.silence({ year: 15.2, view: 'earth' })` answers with the same events as the CLI; `silence(false)` leaves.
Glows and lines have a size on the screen, not in space. Places and radii are to scale; the stars stand still.
Run `node --test tests/silence.test.mjs`.

## When does a relay help?

The second experiment runs the same hand-written contact plan twice. Stationary autonomous
probes can remain operational independently of settlements. Each directed slot allows one
instantaneous transmission. Light propagation takes one year per light-year. The direct policy
holds a packet for the destination. The relay policy sends the oldest queued packet to the
destination if present, otherwise to all current peers. Both remove it after sending. Neither
can see future contacts. A poor relay choice can strand the only copy.

In the demo, a relay via Alpha Centauri delivers the beacon in year 7.32. Waiting for the
direct contact from Proxima Centauri delays delivery to year 24.23. The relay saves waiting
time despite its longer path. Change the contact list to test a disconnected relay.

`routeMessages(network, relay)` counts peak occupancy per node, dropped arrivals, duplicates,
queued copies and the age of delivered messages since creation. At a timestamp, arrivals
precede contact slots, with ties in insertion order. Each node has a bounded FIFO buffer
and remembers accepted message IDs for the run. The latter requires memory proportional
to the number of distinct messages. The sorted event queue targets small experiments.
Open **Experiments → Civilizations** or `/#signals`. Drag the year slider, then reveal source events to compare emission and reception. Expand the relay experiment for the fixed contact comparison. Only overflow and missed contacts model packet loss.
