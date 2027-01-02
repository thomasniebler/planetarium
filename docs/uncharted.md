# Uncharted galaxies

Invented galaxies where the surveys on the page have none, dealt out while one flies ([#110](https://github.com/thomasniebler/planetarium/issues/110)). Off until somebody asks for them: **Ideas → Fly off the map**, `?uncharted`, *Settings → Galaxies* (far out), `planetarium.uncharted(true)`, or going to a name such as `Uncharted 1A6.1.r.28`. The [Lost Ring](frontier.md) is something else and stays as it is.

![The same place without and with the uncharted galaxies](images/uncharted.jpg)

*Same camera 1.3 billion parsecs from the Sun, headless Chromium, high graphics, labels hidden. Left: off. Right: on.*

```mermaid
flowchart LR
  C["Camera, Mpc from the Sun"] --> S["beyond-stream.js<br/>which cells are wanted"]
  S -->|"one job, 48 cells at most"| W["Worker<br/>beyond-worker.js"]
  W --> G["beyond.js<br/>cell → galaxies"]
  G -->|"buffers"| S
  S --> V["beyond-view.js<br/>dots"]
  V --> D["deepview.js<br/>close up, stars, planets"]
  N["A name"] --> G
```

**Where.** South of declination −25° *and* more than 1,050 Mpc (3.4 billion light-years) from the Sun. Both are tested for every single galaxy, strictly, round the Sun and not round the camera. None of the 680,000 Sloan objects and 63,709 southern galaxies on the page lies there; a test counts them. That says something about our files, not about the sky: other surveys, and 1,377 entries of 6dFGS that we leave out, reach further.

**What.** Cubes of 96, 384 and 1,536 Mpc hold small, bright and very bright galaxies. 3,600 or 1,900 places are dealt out in each, and about one in eight is kept: the ones in the walls and threads between empty bubbles. The bubbles of the small class are about as large as real voids. Those of the other two are larger than any real structure, so that one sees threads from afar as well.

**Names are addresses.** `Uncharted 1A6.1.r.28`: generator 1, class A, cell, number. A place that is turned away keeps its number. Changing the cells, the draws or `webAt` moves galaxies: then `GENERATOR` has to go up. A test holds one galaxy of generator 1.

**No seams.** Each place looks at the bubbles on all sides, at least one and a half cubes far. With only the 27 cubes round its own one the fourth nearest was missed now and then, and the density jumped by up to 0.28 at the borders.

**Limits on work.** At most 933 cells on High and 375 on Low (the same galaxies, nearer ones only), one worker, one job at a time. Cells out of reach are dropped. An answer to an old job, or after switching off, changes nothing. Switching off ends the worker.

| Measured, headless, software rendering | High, 1280 × 800 | Low, 390 × 844 |
| --- | --- | --- |
| Galaxies there, 1.3 billion parsecs out | 217,597 in 726 cells | 93,341 in 316 cells |
| Median picture, off → on (14 pictures each) | 158 → 187 ms | 27 → 30 ms |
| Longest step without drawing, 150 jumps of 40 Mpc | 27 ms | 33 ms |

**Said to be invented** on the card, in the panel, in the evidence notes, in search, in the setting and in the API (`invented: true`). The colours, violet and turquoise, belong to no measured galaxy.

**Limits.** Not tried on a real graphics card, telephone or headset, so it stays off by default. The gaps between the stripes of the Sloan survey stay empty: that needs a map of what it covered. All neighbouring realities share the same filling. With a cutoff by redshift the layer is hidden, like the quasars. Scope proposed by Claude; Codex has not assessed this version.
