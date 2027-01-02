# 03 · C3 — Browser components

[Architecture index](README.md) · [Surface zoom](04-surfaces.md) · [Research zoom](05-research.md)

```mermaid
flowchart TB
  PERSON(["Visitor / script"])
  subgraph B["Container · Browser client"]
    INPUT["Component · UI and command API<br/>commands.js · galaxy/settings.js · manual.js · touch.js · gamepad.js · api.js"]
    START["Component · Startup<br/>galaxy/startup.js"]
    ROOT["Component · Scene orchestrator<br/>galaxy/universe.js<br/>Mode, frame loop, camera and transition ownership"]
    SKY["Component · Astronomical layers<br/>realsky · cosmos · blackhole · galaxyviews"]
    SOL["Component · Solar and exo layers<br/>solar/system.js · solar/exolayer.js<br/>Sim, orbit cameras, pilot"]
    FLIGHT["Component · Flight and time<br/>spaceship · journey · clocks · gravity"]
    WORLD["Component · Surface subsystem<br/>surface/surface.js · lazy import"]
    RESEARCH["Component · Experiments dialog<br/>solar/experiment-panel.js"]
    DATA["Component · Data & discovery<br/>catalogue-search · world-discovery<br/>realsky · earth/data · exoworlds"]
    NET["Component · Optional live client<br/>net/visitors.js · live.js · whereabouts"]
    GFX["Component · Shared rendering<br/>common/gfx.js · Three.js"]
    WORK["Execution contexts · Workers<br/>Galaxy, experiments, terrain, creatures"]
    INPUT --> ROOT
    START --> ROOT
    INPUT --> RESEARCH
    ROOT --> SKY & SOL & FLIGHT & WORLD & NET
    ROOT --> DATA
    SKY & SOL & WORLD --> GFX
    SKY & WORLD & RESEARCH --> WORK
  end
  PERSON --> INPUT
  DATA -->|Fetch bundles| STATIC["Static assets"]
  NET -. optional .-> LIVE["Live service"]
  GFX --> GPU["GPU"]
```

## Runtime ownership: zoom and landing

```mermaid
stateDiagram-v2
  [*] --> Space
  Space --> LocalOrbit: enter nearby planetary system
  LocalOrbit --> Space: zoom/flight beyond local system
  LocalOrbit --> Descent: land
  Space --> Descent: route to surface
  Descent --> Ground: prepared terrain and touchdown
  Descent --> Space: cancel / change mode
  Ground --> Descent: take off
  Ground --> Ground: rebase moving local frame
  Space --> EarthSky: Earth view
  EarthSky --> Space: leave Earth view
```

The state chart is a conceptual view of mode/transition ownership, not a literal state-machine API. The Solar layer uses its own precise coordinates/camera; the orchestrator shares the renderer and reconciles ownership. Ground preparation is asynchronous and mode transitions cancel pending landings.

Sources: [orchestrator](../../src/galaxy/universe.js), [Solar](../../src/solar/system.js), [clocks](../../src/galaxy/clocks.js), [startup](../../src/galaxy/startup.js), [API](../../src/api.js), [graphics](../../src/common/gfx.js).

## Controls

```mermaid
flowchart LR
  KEY["Keyboard"] --> H["Key handlers<br/>universe · surface · pilots"]
  TOUCH["touch.js<br/>buttons"] -->|"key events"| H
  PAD["gamepad.js<br/>buttons, polled per picture"] -->|"key events"| H
  PAD -->|"sticks, triggers"| M["universe.js · padMove"]
  M --> HELM["solar/helm.js"]
  M --> G["Ground · low flight · lander · camera"]
  H --> HELM
  API["api.js · steer"] --> HELM
  HELM --> P["solar/pilot.js<br/>among planets"] & S["galaxy/spaceship.js<br/>between stars"]
```

An action is written once, where its key is handled; fingers and controllers press that key. `whatNow()` in the orchestrator says what is possible at the moment, and both `buttonsFor()` tables turn that into buttons. The helm belongs to both pilots, so a stick keeps steering across the border of a star system.

## Settings follow the place

```mermaid
flowchart LR
  F["Frame loop<br/>universe.js"] -->|"state: ground, earth, ship, drive, far …"| S["settings.js<br/>one rule per control"]
  S -->|"show / hide on change"| G["Panel (lil-gui)"]
  A["Actions"] --> Q["Search · Ideas"]
```

A new control is added through `only(rule, control)`, with the rule in `SHOWN`. A button that starts something goes to the search (`extra` in `installCommands`), not to the panel. Meteor showers and the satellite swarm hide their own details while they are off.

## Frontier lifecycle

```mermaid
stateDiagram-v2
  [*] --> Main
  Main --> Loading: enter expedition
  Loading --> Ring: current worker returns buffers
  Ring --> Loading: change sector
  Loading --> Failed: spawn, send or receive fails
  Failed --> Main: Return or Escape
  Loading --> Main: cancel and exit
  Ring --> Main: exit
```

[Universe](../../src/galaxy/universe.js) keeps the renderer and ship. The [loader](../../src/galaxy/frontier-loader.js) detaches handlers and terminates the worker before delivering its result. Only the active job may commit. [Frontier](../../src/galaxy/frontier.js) replaces and disposes the previous star geometry on success. Exit cancels pending work, releases local scene resources and controls, then restores focus and frame timing.

## Uncharted galaxies: cells while flying

```mermaid
stateDiagram-v2
  [*] --> Off
  Off --> Streaming: setting, idea, API or a name
  Streaming --> Streaming: camera enters a new cell
  Streaming --> Failed: worker fails
  Streaming --> Off: switched off, worker ends
  Failed --> Off: switched off
```

[beyond-stream.js](../../src/galaxy/beyond-stream.js) keeps the cells round the camera and one worker with one job. [beyond-view.js](../../src/galaxy/beyond-view.js) draws them; [deepview.js](../../src/galaxy/deepview.js) takes the nearest one for the close view and keeps the last 120 met. All of it is invented and lies outside both catalogues: [uncharted galaxies](../uncharted.md).

## Catalogue data: from the archive to the page

```mermaid
flowchart LR
  H["External · HEASARC<br/>6dFGS table"] -->|"checksum pinned"| B["Offline tool<br/>tools/sky/build-south.mjs"]
  M["Offline tool<br/>tools/sky/match.mjs"] --> B
  B --> P["Static assets<br/>south.bin · south-ids.bin · south.json"]
  P --> R["Component · Reader<br/>galaxy/south.js"]
  R --> C["Component<br/>galaxy/cosmos.js"]
  C --> V["Components<br/>deepview · pick-card · api"]
  S["External · SDSS DR17"] -->|"build-cosmos.py"| A["Static asset<br/>cosmos.bin"] --> C
```

`cosmos.js` loads the southern places once the camera has left the Local Group, and the names and quality flags after them. If either fails, the Sloan sky stays as it was. The archive is only read when somebody rebuilds the files. The two surveys stay separate files, because a Sloan galaxy is addressed by its place in `cosmos.bin`. How entries are chosen and checked: [southern galaxies](../southern-galaxies.md).
