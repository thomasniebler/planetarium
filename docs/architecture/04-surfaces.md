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
    CITY["Component · City/environment<br/>city · boroughs · city-parks<br/>bridges · air and street traffic · street life · spaceport · Earth town/roads"]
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

## Street lamps after dark

Every material that goes through `patchMaterial` (`noise.js`) can be lit by up to 12 lamps. `life.js` picks the nearest ones, `lamps.js` turns their places into camera space once per picture, and the simple version (`?quality=low`) has none. Two beams for the visitor's own lights (`ownLights` in `surface.js`: ship and helmet) use the same shader part.

Telephones and tablets on Standard (`LEAN` in `src/common/gfx.js`) have neither: the shader part is left out there, as are the rooms behind windows (`facade.js`) and the widest belt of grass (`cover.js`). `bridges.js` builds 3 km instead of 5.5 km of bridges there, with fine railings only within 700 m. Computers and High keep everything. The same devices use smaller pictures (globes 2048 instead of 4096 wide, ground scans 1K instead of 2K), two samples per pixel instead of four, a detailed town up to 2.2 km instead of 4.5 km, and let go of their own copy of a picture once the graphics card has it (`handOver` in `gfx.js`); if the card then forgets everything, the page loads anew.

A telephone closes a page that takes too much memory, and the page cannot catch that. `mishap.js` therefore keeps a mark in the browser's storage while the ground is loaded or stood on:

```mermaid
flowchart LR
  G[Ground loads] --> M[Mark set]
  M -->|hidden or closed| L[Mark lifted]
  M -->|browser kills page| S[Next start: mark found]
  S --> Q[Simple version for 7 days, with a notice]
  Q -->|Full graphics again| G
```

Only touch devices do this, and an address with `?quality=` wins over it.

## Buildings with rooms: the spaceport

One floor plan feeds the model, the walls, the floors, the laser and the tests. A room is ordinary geometry in the same scene, so there is no second scene and no loading door.

```mermaid
flowchart LR
  PLAN["port-plan.js<br/>site · walls · floors · spots<br/>plain data, no graphics"]
  CITY["city.js<br/>deck · keep · headroom · free"]
  MODEL["port.js<br/>one full model · shells afar"]
  VISIT["port-visit.js<br/>what E does · which room"]
  SURF["surface.js<br/>walking · hints · laser"]
  CAR["car.js<br/>solids"]
  UNI["universe.js<br/>departures · take-off · visit"]
  PLAN --> CITY & MODEL & VISIT & CAR
  CITY --> SURF
  MODEL & VISIT --> SURF
  SURF -->|"event: spaceport"| UNI
  UNI -->|real stars, nearest first| MODEL
```

- **Where:** `portOf` finds the place from the borough alone, so everybody has the same port. Houses, lawns and landings keep off it (`city.blocked`, `city.free`).
- **One model.** The borough one is in has the full building; it moves along with the visitor. Up to 32 others are instanced shells.
- **Light:** the lamps are worked out per corner when the model is built. They cost nothing per frame and are the same on both graphics levels.

## How a city world builds

```mermaid
flowchart LR
  W["world<br/>gravity · temperature"] --> M["city-manner.js<br/>mannerOf"]
  SEED["seed of the planet,<br/>not of the landing place"] --> M
  M -->|"height"| CITY["city.js<br/>lots · parts"]
  M -->|"four paints, tint"| MAT["props.js<br/>towerMaterial"]
  M -->|"roof, colours"| ROOF["createRoofs<br/>one shape, many copies"]
  CITY -->|"roofOn"| ROOF
```

- **Measured and invented:** gravity and temperature are those of the catalogue; what people make of them is invented.
- **Six ways:** a test checks that the six city worlds of the catalogue get six styles and that all four roofs occur.
- **Near houses only:** roofs stand on the houses drawn in detail, at most 3,600 (900 on the simple version), in one draw call. Distant blocks have the height and the colours, but no roof.

## Street life of the city worlds

What stands on the empty blocks and where everybody walks is plain data that follows from the borough's seed. Where somebody is follows from the clock, as with the cars.

```mermaid
flowchart LR
  CITY["city.js<br/>lot · room · marketOf"]
  PLAN["bustle-plan.js<br/>lots · shops · ways<br/>plain data, no graphics"]
  KIT["bustle-kit.js<br/>stalls, fountains, shops<br/>one shape, many copies"]
  CROWD["folk-crowd.js<br/>movements baked once<br/>three levels of detail"]
  BODY["creature-motion.js<br/>the same Body as single creatures"]
  LIFE["bustle.js<br/>who is where · talk · solids"]
  SURF["surface.js<br/>E · laser · rover · walking"]
  LAMPS["lamps.js<br/>nearest 12 at night"]
  CITY --> PLAN --> LIFE
  BODY --> CROWD --> LIFE
  KIT --> LIFE
  LIFE --> SURF & LAMPS
```

- **A place for the market:** `marketOf` keeps one block of every borough free, near the plaza. No house and no lawn is put there.
- **Surveyed in small steps:** the lots within 260 m (150 m on the simple version and telephones) are worked out 1.2 ms per picture, again after 45 m or a change of frame.
- **Drawn only if seen:** copies outside the view are left out each picture, and things further than 75 m have a plainer shape without a shadow.
- **Crowds:** up to 110 of each of three peoples on computers, 40 of two on telephones, 28 of two on the simple version.
- **Shared and not shared:** everybody sees the same people at the same time. Stepping aside, stopping to talk and being shot happen only on one's own screen.

The measured Würzburg–Karlstadt–Lohr–Marktheidenfeld–Wertheim region uses a shared map projection and streamed regional building/road data (#115); elsewhere finer details may be generated. Local planet-scale coordinates are not GPU world coordinates. Terrain, movement and rendering should agree after rebasing. This diagram groups collaborating modules and does not claim that every logical edge is a direct import.

Sources: [surface](../../src/surface/surface.js), [frame](../../src/surface/frame.js), [travel](../../src/surface/travel.js), [ground worker](../../src/surface/ground-worker.js), [rover physics](../../src/surface/car-physics.js), [Earth data](../../src/earth/data.js), [regional towns](../../src/earth/towns.js).
