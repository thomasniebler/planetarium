# 01 · C1 — System context

[Architecture index](README.md) · [Next: containers](02-containers.md)

```mermaid
flowchart LR
  P(["Person · Visitor<br/>Explore, fly, land, experiment"])
  P2(["Person · Other visitor<br/>Optional shared presence"])
  M(["Person · Maintainer<br/>Build and operate"])
  subgraph S["System under design"]
    PL["Software system · Planetarium<br/>Interactive astronomy, fictional exploration<br/>and local experiments"]
  end
  DATA["External data sources<br/>HYG, Gaia, NASA Exoplanet Archive,<br/>Earth mapping and measured terrain, art scans"]
  AI["External software system<br/>Anthropic API<br/>Optional character remarks"]
  GH["External software system<br/>GitHub · repository and Actions"]
  P -->|HTTPS · browser interaction| PL
  P2 -->|HTTPS + optional live session| PL
  M -->|Code, review, operate| GH
  GH -->|Build and deploy| PL
  DATA -. "Collected and packaged offline; not per-frame calls" .-> PL
  PL -. "Optional bounded server-side request" .-> AI
```

- Solo exploration and research do not require a live account, presence service or LLM.
- Multiplayer is open to every visitor and opt-in; provider remarks have their own opt-in and server configuration.
- Catalogue observations, simulations and fictional content have different provenance.

Sources: [README](../../README.md), [server contract](../../server/README.md), [asset loader](../../src/galaxy/realsky.js), [Earth data](../../src/earth/data.js).
