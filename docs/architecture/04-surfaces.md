# 04 · C3 — Surface subsystem

[Architecture index](README.md) · [Browser overview](03-browser.md)

```mermaid
flowchart TB
  ORB["Scene orchestrator<br/>universe.js"]
  subgraph SURF["Browser · surface components"]
    ROOT["Component · Surface lifecycle<br/>surface.js · enter / leave / update / render"]
    SITE["Component · World specification<br/>landing · site · globemap · Earth data"]
    FRAME["Component · Local frame / travel<br/>frame · travel · descent"]
    TERRAIN["Component · Terrain/physics queries<br/>field · terrain · localground · clipmap"]
    GFX["Component · Surface render<br/>groundtex · walltex · KTX · atmosphere<br/>clouds · waves · post"]
    CITY["Component · City/environment<br/>city · boroughs · city-parks<br/>bridges · air and street traffic · Earth town/roads"]
    LIFE["Component · Life and memory<br/>creatures · peoples · pets · minds<br/>Earth fauna / traffic"]
    PLAY["Component · Player, rover, water<br/>car · car-physics · dive · ship · glove · fx"]
    OTHER["Component · Remote avatars<br/>others.js · proximity culling"]
    WORK["Worker contexts<br/>ground-worker · creature-worker · body-worker"]
    ROOT --> SITE & FRAME & TERRAIN & GFX & CITY & LIFE & PLAY & OTHER
    SITE --> TERRAIN
    FRAME --> TERRAIN
    TERRAIN --> WORK
    LIFE --> WORK
    CITY & PLAY & LIFE -->|Terrain and collision queries| TERRAIN
    TERRAIN & CITY & LIFE & PLAY & OTHER --> GFX
  end
  ORB --> ROOT
  SITE -->|Measured or procedural inputs| ASSETS["Packaged assets / world recipes"]
  OTHER -. "Optional local poses" .-> LIVE["Live client"]
```

## Streaming and frame rebase

```mermaid
sequenceDiagram
  participant U as Universe / surface mode
  participant F as Frame + terrain
  participant W as Ground worker
  participant R as Surface renderer
  U->>F: Enter at world coordinates / move
  F->>F: Rebase local tangent frame when needed
  F->>W: Request nearby patches
  W-->>F: Generated terrain data
  F->>R: Update nearby geometry / material
  U->>R: Render active local world
  U->>F: Leave world / cancel pending landing
```

The measured Würzburg–Karlstadt–Lohr–Marktheidenfeld–Wertheim region uses a shared map projection and streamed regional building/road data (#115); elsewhere finer details may be generated. Local planet-scale coordinates are not GPU world coordinates. Terrain, movement and rendering should agree after rebasing. This diagram groups collaborating modules and does not claim that every logical edge is a direct import.

Sources: [surface](../../src/surface/surface.js), [frame](../../src/surface/frame.js), [travel](../../src/surface/travel.js), [ground worker](../../src/surface/ground-worker.js), [rover physics](../../src/surface/car-physics.js), [Earth data](../../src/earth/data.js), [regional towns](../../src/earth/towns.js).
