# 09 · As-built boundaries and planned evolution

[Architecture index](README.md) · [Epic #107](https://github.com/thomasniebler/planetarium/issues/107)

```mermaid
flowchart LR
  subgraph NOW["As built · merged"]
    SCENE["Existing one-page scene<br/>Universe / Solar / surface"]
    SCENARIO["Bounded Solar scenarios"]
    GEN["Genesis model"]
    F0["F0 · Headless reality graph"]
    F0 --> SCENARIO
  end
  subgraph FUTURE["Proposed · not implemented"]
    F1["F1 · Lateral drive<br/>Worker prepare + commit/return"]
    F2["F2 · Procedural cosmic sectors<br/>Seeded hierarchical LOD"]
    F3["F3 · Temporal divergence<br/>Appropriate coarse event recipes"]
    F4["F4 · Shared realities<br/>Separate consent and review gate"]
  end
  F0 -. contract .-> F1
  SCENE -. cockpit integration .-> F1
  F1 -. active world .-> F2 & F3
  GEN -. adapter .-> F3
  F2 & F3 -. optional later .-> F4
```

## Intended destination transaction (F1, proposed)

```mermaid
sequenceDiagram
  actor P as Pilot
  participant C as Existing cockpit
  participant N as F0 navigation
  participant W as Bounded destination worker
  participant R as Active scene
  P->>C: Move w cursor
  C->>N: begin(chart, alpha)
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

F1 is #109; F2 is #110; F3 is #111. F4 deferred. Maintain one live world, bounded worker/preview/LOD resources and explicit catalogue/model/fiction provenance. Do not mix private branches into the live-service protocol without an explicit decision.

Existing architectural pressure points: orchestration concentrated in `universe.js`, surface lifecycle in `surface.js`, multiple worker contracts, and data/coordinate provenance. These are review topics, not a mandate for a rewrite.

Sources: [design](../fifth-axis.md), [F0](../reality-contract.md), [lessons learned](../lessons-learned.md), [live performance](../live-performance.md).
