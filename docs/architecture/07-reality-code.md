# 07 · C4 — Fifth Axis code zoom

[Architecture index](README.md) · [Research](05-research.md) · [F0 contract](../reality-contract.md)

```mermaid
classDiagram
  class RealityRegistry {
    +root(input) Promise
    +fork(parentId, forkDay, commands) Promise
    +get(id)
    +resolve(id, epochDays)
    +address(input)
    +materialize(input)
    +link(input)
    +preview(address, chartId, alpha)
  }
  class RealityNavigation {
    +current
    +instanceId
    +begin(chartId, alpha)
    +cancel()
    +commit(token)
    +back()
  }
  class RealityRecipe {
    <<immutable record>>
    schemaVersion
    generatorVersion
    modelVersion
    seed
    parent
    events
  }
  class WorldAddress {
    <<immutable record>>
    realityId
    epochDays
    spatial
  }
  class ScenarioAPI {
    <<existing module>>
    validateScenario(input)
    replayScenario(input, untilDay)
    snapshot(sim)
  }
  RealityNavigation --> RealityRegistry : uses
  RealityNavigation --> WorldAddress : current and return
  RealityRegistry *-- RealityRecipe : bounded collection
  RealityRegistry --> ScenarioAPI : explicit replay
  RealityRecipe --> RealityRecipe : parent reference
  WorldAddress --> RealityRecipe : reality ID
```

```mermaid
flowchart LR
  A["Original (immutable)"] -->|Fork at t1| B["Branch B"]
  A -->|Fork at t0| C["Branch C"]
  B -->|Fork at t2| D["Branch D"]
  C -. "Navigation link" .-> B
  B -. "Navigation link (cycle allowed)" .-> C
  D -. "Return link" .-> A
```

Solid edges are causal lineage (acyclic); dashed edges are navigable links (can cycle). Record labels are conceptual shapes, not exported JS classes. F0 supports two canonical chart endpoints with a continuous preview parameter and whole-day Solar timestamps, not a physical 5D metric. F1 must prepare the actual scene before committing a still-current token.

Source: [reality.js](../../src/galaxy/reality.js) · [test](../../tests/reality.test.mjs) · [design](../fifth-axis.md).
