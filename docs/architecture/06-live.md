# 06 · C3 — Optional live service

[Architecture index](README.md) · [Containers](02-containers.md) · [Performance](../live-performance.md)

```mermaid
flowchart LR
  subgraph B["Browser client"]
    UI["Visitors and consent<br/>net/visitors.js"]
    CLIENT["WebSocket client<br/>net/live.js"]
    MAP["Discovery and place mapping<br/>whereabouts · map · place"]
    AV["Nearby avatars<br/>surface/others.js"]
    VOICE["Optional voice client<br/>surface/voice.js"]
    UI --> CLIENT
    CLIENT --> MAP & AV
  end
  subgraph N["Container · Node live service"]
    GATE["Component · HTTP / WS ingress<br/>index.js<br/>Origin, private key, limits, version"]
    PROTO["Component · Protocol contract<br/>protocol.js · shared"]
    ROOMS["Component · Presence and rooms<br/>rooms.js<br/>Validation, room poses, coarse discovery, locate"]
    STATE[("In-memory state<br/>No visitor database")]
    REMARK["Component · Optional remarks<br/>remarks.js<br/>Validated prompts, budget, timeout"]
    COST[("Daily spend file")]
    GATE --> PROTO & ROOMS & REMARK
    ROOMS <--> STATE
    REMARK <--> COST
  end
  CLIENT <-->|"WSS JSON · consented session"| GATE
  VOICE -. "HTTPS POST /live/remark" .-> GATE
  CLIENT --> PROTO
  REMARK -. optional .-> AI["Anthropic API"]
```

## Discovery vs local movement (P1a)

```mermaid
sequenceDiagram
  participant A as Visitor A
  participant L as Live service
  participant B as Visitor B
  A->>L: Private key + compatible protocol/world at upgrade
  L-->>A: hi + generated identity
  A->>L: where: coarse mode, star/body + claimed place
  L-->>B: sky: coarse change (precise offsets only same system)
  A->>L: join / at: local room pose
  L-->>B: at: room poses if same room
  B->>L: locate(A, request), explicit and rate-limited
  L-->>B: located: one-shot answer or unavailable
  Note over L: No cached global exact ground/interstellar positions sent to clients
```

Current server bounds: 200 connections, 24 per room, 512-byte WS messages, 15 messages/s per connection, room batches at up to 10 Hz. P1b (spatially scoped room replication) remains open; current ground pose distribution is room-wide. The service validates message shapes, not physical truth of client claims. Optional remarks endpoint uses separate configuration and consent; it is not the multiplayer WebSocket key gate.

Sources: [protocol](../../server/protocol.js), [server](../../server/index.js), [rooms](../../server/rooms.js), [client](../../src/net/live.js), [server README](../../server/README.md), [#91](https://github.com/thomasniebler/planetarium/issues/91), [#105](https://github.com/thomasniebler/planetarium/issues/105).
