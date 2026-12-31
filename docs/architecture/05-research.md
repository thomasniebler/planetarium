# 05 · C3 — Research and simulation

[Architecture index](README.md) · [Reality code zoom](07-reality-code.md)

```mermaid
flowchart TB
  U["Visitor / script"]
  subgraph B["Browser client · research components"]
    D["Component · Experiments dialog<br/>experiment-panel · lab-panels<br/>research/transit/genesis panels"]
    E["Component · Solar scenarios<br/>scenario.js · experiment.js<br/>replay, snapshots, compare"]
    FW["Component · Flyby ensembles<br/>ensemble.js · ensemble-pool"]
    RC["Component · Research agent<br/>research-client · research.js"]
    SIGNAL["Component · Signals<br/>civilizations · local-signals"]
    GEN["Component · Genesis<br/>genesis.js · seeded history"]
    SUN["Component · Life of the Sun<br/>evolution.js · sun-track.js (MIST table)<br/>sun-panel.js"]
    TRANS["Component · Transit data<br/>transits.js"]
    REAL["Component · F0 Reality registry<br/>reality.js"]
    LAT["Component · F1 Lateral drive<br/>lateral.js · parallel.js + worker · ghost.js"]
    TWO["Component · Two realities<br/>realities.js + worker · realities-panel.js · ghost.js"]
    SIL["Component · A civilization falls silent<br/>silence.js · silence-view.js · silence-panel.js"]
    ANTI["Component · Antisolar point<br/>antisolar.js · antisolar-view.js · antisolar-panel.js"]
    HIS["Component · F3 Histories of the Earth<br/>histories.js · history-panel.js · history-view.js"]
    MODELS["Component · Shared physics<br/>physics.js · bodies.js"]
    WRK["Execution contexts · Worker jobs<br/>experiment / ensemble / research"]
    U --> D
    D --> E & FW & RC & SIGNAL & GEN & TRANS
    E & FW & RC --> WRK
    E --> MODELS
    REAL -->|Explicit materialize calls| E
    HIS --> GEN
    HIS -->|navigation tokens, digest| REAL
  end
  LIVE["Active Solar scene · independent Sim"]
  LIVE --> MODELS
  U --> SUN
  SUN -->|"sets the Sun and the size of the orbits (setAge)"| LIVE
  LAT -->|addresses, tokens| REAL
  LAT -->|checkpoint, install, restore| LIVE
  LAT --> MODELS
  D -->|opens| TWO
  TWO -->|one recipe, twice| E
  TWO -->|"holds it, draws from the tracks"| LIVE
  D -->|opens| SIL
  SIL -->|one history| SIGNAL
  SIL -->|"holds it, borrows the camera"| LIVE
  CLI["Node CLI tools / tests"] --> E & FW & SIGNAL
```

## Independent experiment path

```mermaid
sequenceDiagram
  participant P as Experiments panel
  participant W as Experiment worker
  participant M as Scenario/Sim
  participant S as Live scene
  P->>W: Validated recipe + comparison request
  W->>M: Independent scenario replay
  M-->>W: Samples / checkpoint
  W-->>P: Result or error
  Note over S: Original active scene is not changed
  P->>W: Cancel / supersede
```

## Two realities in the live scene

```mermaid
sequenceDiagram
  participant P as Two realities panel
  participant W as One worker
  participant S as Live scene
  P->>S: Hold the Sim, keep camera and ship
  P->>W: Recipe
  W->>W: Replay unchanged, then changed
  W-->>P: Tracks, one place per body and day
  loop Day slider
    P->>S: Draw planets and ghosts of that day
  end
  P->>S: Leave: camera and ship back, Sim goes on
  Note over S: The Sim is never written to
```

Whatever else starts (search, API, ship, date) ends the view first, through `comeOut()` or the function that takes over ([mode exits](../../src/galaxy/mode-exits.js)). A guard ends it as well if the held system has been changed.

## One history, two views

```mermaid
flowchart LR
  H["civilizations()<br/>one history, seed 2026"] --> P["pictureAt(year, view)"]
  H --> O["observe()<br/>what has arrived"] --> P
  P --> F[Figures] & N[Names] & T[Sentence and list] & A["planetarium.silence()"]
```

In the Earth's view only the output of `observe()` gets into the picture, so nothing downstream can show a signal early. While it is open the world is paused; leaving gives back date, camera and ship. The [antisolar point](../antisolar-point.md) looks out from the same place and uses the same host (`lookout` in `universe.js`), with measured stars only.

## The aquarium: players behind a list of moves

```mermaid
flowchart LR
  R["rules.js<br/>world, clock, protocol"] -->|"viewOf(): copies"| P["players.js<br/>talk · mute · dice"]
  R -->|"legal(): allowed moves"| P
  P -->|one move| R
  R --> V["tank-view.js"] & T["aquarium.js<br/>panel, feed, API"]
  R --> C["compare-worker.js<br/>24 runs"] --> T
```

A move that is not on the list becomes *wait*. Rules and players import nothing from the page, and a [test](../../tests/aquarium.test.mjs) keeps it so. A language model would later be one more player at the same place; that is not built. Like the bench, the open aquarium has the frame to itself and the page's world waits. [Rules, results, limits](../aquarium.md).

Research runs in bounded model domains. The window API and CLI reuse model functions; a worker is an execution context, not a separate service. Genesis and synthetic transits are distinct from the real catalogue. The Life of the Sun is the exception: it changes the live scene on purpose, from a reset to today and back to one ([details](../sun-life.md)). F0 stores the graph. [F1 and F3](09-evolution.md) use it for playable destinations.

Sources: [scenarios](../scenarios.md), [ensemble](../ensemble.md), [Genesis](../genesis.md), [civilizations](../civilizations.md), [reality contract](../reality-contract.md), [experiment panel](../../src/solar/experiment-panel.js).

## Rotation comparison

```mermaid
flowchart TD
  Model[Current mass parameters] --> Ref[Copy with halo multiplier 1]
  Ref --> Fit[Fit one nonnegative halo scale]
  Data[16 measured bins] --> Fit
  Fit --> Chart[Plot and residuals]
  Fit --> API[Numeric API result]
```

[Fit](../../src/galaxy/rotation-fit.js) minimizes unweighted squared errors in velocity squared. [Plot](../../src/galaxy/rotcurve.js) and `planetarium.rotationCurve('compare')` report residuals in km/s. The fitted scale stays local to the comparison.
