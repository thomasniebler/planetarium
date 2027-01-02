# Planetarium — architecture

C4 views of the **as-built** system, originally checked at `7bb1aaf1e4d3`. Frontier and rotation comparison reviewed against `ebee756a85e5` and this change. No new application pages. This is a navigable documentation set; diagrams are the primary artifact. Dashed edges mean optional, deferred or not wired, as labelled.

| Level | View | Question |
| --- | --- | --- |
| C1 | [01 · System context](01-context.md) | Who uses it, and which systems does it depend on? |
| C2 | [02 · Containers](02-containers.md) | Where does software run and state live? |
| C3 | [03 · Browser components](03-browser.md) | Who owns scene, inputs, time and rendering? |
| C3 | [04 · Surface components](04-surfaces.md) | Where do terrain, cities, life and rover meet? |
| C3 | [05 · Research components](05-research.md) | How are experiments and the headless reality graph isolated? |
| C3 | [06 · Live service components](06-live.md) | How do visitors discover and meet, with bounded traffic? |
| C4 | [07 · Reality code zoom](07-reality-code.md) | How do identities, forks and navigation transactions work? |
| Runtime | [08 · Deployment](08-deployment.md) | How do main, browser and host run together? |
| Evolution | [09 · Boundaries and target](09-evolution.md) | What exists versus what is still proposed? |

[Release checks and device runs](../release-checks.md) · [Frontier lifecycle](03-browser.md#frontier-lifecycle) · [Uncharted galaxies](03-browser.md#uncharted-galaxies-cells-while-flying) · [Rotation comparison](05-research.md#rotation-comparison)

Related: [Changelog](../../CHANGELOG.md) · [Lessons learned](../lessons-learned.md) · [Fifth Axis](../fifth-axis.md) · [Performance](../live-performance.md).

```mermaid
flowchart TD
  C1["C1 · System context"] --> C2["C2 · Containers"]
  C2 --> B["C3 · Browser"] & L["C3 · Live service"]
  B --> W["C3 · Surface world"] & R["C3 · Research"]
  R --> F["C4 · Reality contract"]
  C2 --> D["Deployment"]
  F -. planned product integration .-> T["Evolution view"]
```

Conventions: C4 containers are runtime/deployment boundaries, not filenames. Workers are execution contexts within the browser client. Component groups are logical boundaries within the current code, not independently deployed services. Code references anchor the views; update diagrams when those boundaries change. No claim that the deployed site is at this exact commit.
