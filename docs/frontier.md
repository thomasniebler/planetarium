# Beyond the Frontier · Lost Ring

Open **Search → Frontier** or [start the expedition](https://planetarium.thomas-niebler.de/?frontier). This fictional expedition uses the existing renderer and ship. The main frame loop resumes on Return or Escape.

Pick Dock, Relay or Archive to approach. Drag to orbit and pinch, scroll or use W/S to move closer or farther. Scan each site to recover a record. The three scans light the missing arc. Use the arrows to visit another sector. A new visit resets the scans. If a sector fails to load, choose Return or press Escape and reopen Frontier.

```mermaid
flowchart LR
  UI[Search or deep link] --> F[Expedition]
  F --> L[Sector loader]
  L --> W[One worker per sector change]
  W --> H[27 seeded cell descriptors]
  H --> P[9k or 28k points]
  P --> F
  F --> R[Shared renderer and ship]
  F -->|Return| U[Resume main view]
```

This first #110 slice covers a finite route of fictional v1 cells and three possible log sequences. Adjacent stops share 18 of 27 cells. Each shared cell retains 66 background stars on LOW or 206 on high detail, with positions shifted by 368 local scene units per step. The spiral and story remain local to each stop. Each stop has a local view with a decorative galaxy, wreck and a planet. Sector changes are discrete. No continuous cosmological coordinate mapping, survey boundary inference, catalogue replacement, real distances or persistence. One worker at a time, fixed mesh budgets, no extra WebGL context. Revisit and LOW prefix tests live in tests/frontier.test.mjs.
