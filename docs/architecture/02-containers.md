# 02 · C2 — Containers and state boundaries

[Architecture index](README.md) · [Next: browser components](03-browser.md)

```mermaid
flowchart TB
  V(["Visitor"])
  subgraph SYS["Planetarium system"]
    subgraph CLIENT["Visitor device"]
      WEB["Container · Browser client<br/>ES modules · Three.js · WebGL<br/>One main index.html"]
      LS[("Browser storage<br/>Preferences, visitor memory,<br/>optional consent/private key")]
      WEB <-->|Read / write, fallback| LS
    end
    subgraph HOST["Uberspace host · same public origin"]
      STATIC["Container · Static site<br/>Vite dist + packaged data/media"]
      LIVE["Container · Live service<br/>Node.js / ws · /live"]
      MEM[("In-process presence state<br/>Rooms, coarse discovery, rate limits<br/>No visitor DB")]
      COST[("Optional file<br/>LLM daily spend ledger")]
      LIVE <-->|RAM only| MEM
      LIVE <-->|Budget accounting| COST
    end
    WEB -->|"HTTPS · HTML, JS, JSON, binaries, textures"| STATIC
    WEB <-->|"WSS · private opt-in presence"| LIVE
    WEB -. "HTTPS POST /live/remark, separate opt-in" .-> LIVE
  end
  GPU["Device capability · GPU / WebGL"]
  AI["External · Anthropic API"]
  V --> WEB
  WEB -->|Render passes| GPU
  LIVE -. "Validated short prompt, if key configured" .-> AI
```

| State | Owner | Lifetime |
| --- | --- | --- |
| Physics, render, route/ship, experiments | Browser memory | Tab/session |
| Catalogue/media | Static artifacts + browser resource caches | Versioned build / cache |
| Citizen memory, consent and invite key | Browser storage when available | Local; no visitor DB |
| Presence and room poses | Live process | Connection/room lifetime |
| AI budget | Server-side file | Daily accounting |

The Node service is **not** an authoritative simulation server. The renderer and simulation are client-side. Existing legacy HTML entry points redirect; they are not new independent applications. Web Workers execute inside the browser container.

Sources: [entry](../../index.html), [Vite](../../vite.config.js), [minds](../../src/surface/minds.js), [live](../../server/index.js), [rooms](../../server/rooms.js), [remarks](../../server/remarks.js).
