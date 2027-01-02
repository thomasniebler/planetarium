# 06 · C3 — Optional live service

[Architecture index](README.md) · [Containers](02-containers.md) · [Performance](../live-performance.md)

```mermaid
flowchart LR
  subgraph B["Browser client"]
    UI["Visitors and consent<br/>net/visitors.js"]
    CLIENT["WebSocket client<br/>net/live.js"]
    MAP["Discovery and place mapping<br/>whereabouts · map · place"]
    AV["Nearby avatars<br/>surface/others.js<br/>Budget and simple shapes: others-far.js"]
    VOICE["Optional voice client<br/>surface/voice.js"]
    UI --> CLIENT
    CLIENT --> MAP & AV
    PURSUIT["Pursuit between stars<br/>net/pursuit.js"] --> CLIENT
  end
  subgraph N["Container · Node live service"]
    GATE["Component · HTTP / WS ingress<br/>index.js<br/>Origin, private key, limits, version"]
    PROTO["Component · Protocol contract<br/>protocol.js · shared"]
    ROOMS["Component · Presence and rooms<br/>rooms.js<br/>Validation, poses in view, coarse discovery, locate"]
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

## Discovery vs local movement (P1a, P1b)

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
  L-->>B: here / came / left: names in the same room
  L-->>B: at: poses, gestures only within view (out: gone from view)
  B->>L: locate(A, request), explicit and rate-limited
  L-->>B: located: one-shot answer or unavailable
  loop every 2.5 s, only while B follows a ship between the stars
    B->>L: locate(A, request)
    L-->>B: located: pc
  end
  A->>L: time: days, only when A offers it
  L-->>B: time, within view; B's clock changes only after a yes
  Note over L: No cached global exact ground/interstellar positions sent to clients
```

## A universe of one's own

```mermaid
flowchart LR
  A["Page A<br/>changed universe"] -->|"link: place, date,<br/>recipe, random number"| B["Page B<br/>makes the same changes"]
  A & B -->|"join: room + number"| L["Live service<br/>keeps number and room only"]
```

The recipe (`net/fork.js`) holds gravity, masses, missing bodies and the year of Mars; it goes by the link and never to the service. Changing anything again leaves the shared universe. The number is made by the page instead of the service, so that nothing has to be kept for universes nobody is in.

Current server bounds: 200 connections, 24 per room, 512-byte WS messages, 15 messages/s per connection, room batches at up to 10 Hz. Ground poses and gestures are scoped to view (P1b, #105): every pair in a room is compared by distance on the receiver's globe, with a wider limit for leaving than for entering. Each visitor's set of people in view lives in memory and is dropped on leaving the room; no spatial index, because a room holds 24. The service validates message shapes, not physical truth of client claims. Optional remarks endpoint uses separate configuration and consent; it is not the multiplayer WebSocket key gate.

Sources: [protocol](../../server/protocol.js), [server](../../server/index.js), [rooms](../../server/rooms.js), [client](../../src/net/live.js), [server README](../../server/README.md), [#91](https://github.com/thomasniebler/planetarium/issues/91), [#105](https://github.com/thomasniebler/planetarium/issues/105).
