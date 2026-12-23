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
