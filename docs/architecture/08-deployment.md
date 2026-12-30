# 08 · Deployment view

[Architecture index](README.md) · [Containers](02-containers.md)

```mermaid
flowchart TB
  subgraph DEV["Development"]
    D["Maintainer / agent"]
    REPO["GitHub repository<br/>PRs → main"]
    D --> REPO
  end
  subgraph CI["GitHub Actions · Ubuntu runner / Node 24"]
    CHECK["PR Check<br/>npm ci · node tests · Vite build"]
    DEPLOY["Deploy on main<br/>Tests + build repeated"]
    DIST["dist static artifacts"]
    SRC["server source + lockfile + install.sh"]
    DEPLOY --> DIST & SRC
  end
  REPO -->|pull_request| CHECK
  REPO -->|push main| DEPLOY
  subgraph HOST["Uberspace 8"]
    HTTP["HTTPS frontend<br/>planetarium.thomas-niebler.de"]
    STATIC["Static site directory"]
    PROXY["/live backend mapping"]
    SUP["systemd user service<br/>Node server"]
    FILE["Optional spend ledger & machine-only config"]
    HTTP --> STATIC & PROXY
    PROXY --> SUP
    SUP --> FILE
  end
  DIST -->|"SSH / rsync --delete"| STATIC
  SRC -->|"SSH / rsync then idempotent install"| SUP
  DEPLOY -->|"GET /live/health"| HTTP
  DEVICE["Visitor browser<br/>CPU / Web Workers / GPU"] <-->|"HTTPS + optional WSS"| HTTP
  SUP -. optional .-> AI["Anthropic API"]
```

```mermaid
flowchart LR
  PR["Pull request"] --> T["Test + build"]
  T -->|green + review gate| M["Merge into main"]
  M --> B["Re-test + build"]
  B --> S["Upload static site"]
  S --> I["Install/update service"]
  I --> H["Health check"]
  M --> RP["release-please<br/>updates the release PR"]
  RP -->|merged when wanted| TAG["Tag + GitHub release"]
```

Every merge into `main` goes live; a release only names a state. The version numbers come from the types in the PR titles ([rules](../../AGENTS.md#releases)).

Source-defined deployment topology; not a live operational inspection. Static upload is first: a later live-service deployment failure does not undo the already-uploaded static files. The browser and service exchange version fields and refuse incompatible live sessions. Solo remains available.

Sources: [check workflow](../../.github/workflows/check.yml), [deploy workflow](../../.github/workflows/deploy.yml), [release workflow](../../.github/workflows/release.yml), [installer](../../server/install.sh), [server README](../../server/README.md), [Vite local proxy](../../vite.config.js).
