# 09 · As-built boundaries and planned evolution

[Architecture index](README.md) · [Epic #107](https://github.com/thomasniebler/planetarium/issues/107)

```mermaid
flowchart LR
  subgraph NOW["As built · merged"]
    SCENE["Existing one-page scene<br/>Universe / Solar / surface"]
    SCENARIO["Bounded Solar scenarios"]
    GEN["Genesis model"]
    F0["F0 · Reality graph"]
    F1["F1 · Lateral drive<br/>Worker prepare + commit/return"]
    RING["F2 · Discrete ring expedition"] --> SCENE
    F0 --> SCENARIO
    F3["F3 · Histories of the Earth<br/>Genesis recipes, one seed"]
    F0 -->|addresses, tokens| F1
    F0 -->|tokens| F3
    GEN --> F3
    F3 -->|one globe instead of the Earth's| SCENE
    F1 -->|installs checkpoint| SCENE
  end
  subgraph FUTURE["Proposed · not implemented"]
    F2["F2 · Procedural cosmic sectors<br/>Seeded hierarchical LOD"]
    F4["F4 · Shared realities<br/>Separate consent and review gate"]
  end
  RING -. continuous travel .-> F2
  F1 -. active world .-> F2
  F2 & F3 -. optional later .-> F4
```

## Destination transaction (F1, as built)

```mermaid
sequenceDiagram
  actor P as Pilot
  participant C as Existing cockpit
  participant N as F0 navigation
  participant W as Bounded destination worker
  participant R as Active scene
  P->>C: Move w cursor
  C->>N: begin(chart, 1)
  N-->>C: Preview + token
  C->>W: Prepare one destination
  alt Valid and current token
    W-->>C: Destination checkpoint/anchor
    C->>R: Atomic scene/ship update
    C->>N: commit(token)
  else Cancel or stale result
    C->>N: cancel()
    Note over R: Preserve exact source scene
  end
  P->>C: Return
  C->>N: back()
  C->>R: Restore source anchor/checkpoint
```

F1 is #109, details in the [contract](../reality-contract.md); F2 is #110; F3 is #111, also in the contract. F4 deferred. Maintain one live world, bounded worker/preview/LOD resources and explicit catalogue/model/fiction provenance. Do not mix private branches into the live-service protocol without an explicit decision.

Existing architectural pressure points: orchestration concentrated in `universe.js`, surface lifecycle in `surface.js`, multiple worker contracts, and data/coordinate provenance. These are review topics, not a mandate for a rewrite.

Sources: [design](../fifth-axis.md), [F0](../reality-contract.md), [lessons learned](../lessons-learned.md), [live performance](../live-performance.md).

## Mode transitions after #195

```mermaid
flowchart TD
  Search["Search"] --> Stay{"stay flag?"}
  Stay -->|yes| Local["Keep current mode"]
  Stay -->|no| Out["outFirst"]
  API["API"] --> Leave["leavingFirst"]
  Out --> Exit["comeOut"]
  Leave --> Exit
  Exit --> Clear["Leave workshop, end photon, stop glass"]
  Clear --> Target["Start destination"]
  Ideas["Ideas"] --> Fresh["afresh"]
  Fresh --> Target
```

[Integration fixes](https://github.com/thomasniebler/planetarium/pull/195) and [LL-75](../lessons-learned.md) document these paths in [universe.js](../../src/galaxy/universe.js). Check cancellation during loading and after arrival. Verify that controls, gravity and the camera belong to the destination.

## Rendering and data boundaries

```mermaid
flowchart TD
  Survey["Survey positions"] --> Pick["Deep-field selection"]
  Cells["Generated stars in seeded cells"] --> Pick
  Pick --> Flight["Flight and landing"]
  Flight --> Ground["Surface frame"]
  Ground --> Town["Surveyed Earth tiles"]
  Ground --> City["Seeded boroughs"]
  Town --> View["Surface rendering"]
  City --> View
  View --> Post["Post-processing and temporal history"]
  View --> Direct["Direct rendering fallback"]
```

The [deep-field model](../../src/galaxy/deepfield.js) and [Frontier expedition](../frontier.md) have separate address spaces. [Uncharted galaxies](../uncharted.md) are a third one, for places outside both catalogues; what is in such a galaxy comes from the deep-field model. Keep survey provenance when connecting them. See [#164](https://github.com/thomasniebler/planetarium/pull/164) and [#173](https://github.com/thomasniebler/planetarium/pull/173).
