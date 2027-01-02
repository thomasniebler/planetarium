# The Fifth Axis — Beyond the Frontier

Status: the design of 2026-12-23. What is built of it stands in section 6 and in the [reality contract](reality-contract.md), F4 is deferred. Epic: [#107](https://github.com/thomasniebler/planetarium/issues/107).
This is a fictional exploration capability, not a cosmological prediction or evidence for a fifth physical dimension.

## 1. Experience

The player does not leave the planetarium. The current ship gets a lateral drive: stay at a recognizable place, change the reality coordinate, preview an adjacent universe, commit the jump and fly normally in the new world. Crosslinks connect discoveries; a return anchor takes the player back. The two independent frontiers are (a) the edge of available catalogue coverage and (b) the end of the currently supported time/model domain. Neither is the physical edge of the cosmos.

Three journeys:
- **Twin Solar System:** hold an Earth/solar-system anchor and an epoch; slide toward a fictional neighboring reality with a modified Jupiter orbit using a supported scenario. Fly there, return, and find the original world unchanged.
- **Beyond the Map:** follow a route out of catalogue coverage; encounter seeded speculative galaxy populations and structures. Discover a new sector, bookmark its address and reproduce it after reload. Distances within a generated world are model distances, not measurements.
- **The Last Light:** jump to a coarse, fictional far-future history, compare branches with different stellar and civilization outcomes, and follow a crosslink to another history at the same epoch. Future behavior is a bounded model, not an unrestricted extrapolation of today's integrator.

## 2. Coordinate model

The experience exposes (x, y, z, t, w): three spatial coordinates, a universe-coordinate epoch and a lateral reality coordinate. Canonical addresses are not renderer vectors: use a declared reference frame, stable anchor or hierarchical sector address + local coordinates, and a declared epoch/time unit. Resolve to scene coordinates at the boundary, retaining current origin-rebasing/precision strategies. Keep epoch separate from simulation elapsed time, wall-clock time, presence timestamps and ship proper time, should that ever be supported.

w is a dimensionless parameter within a reality chart. For a chart of continuously parameterized recipes, w can be real-valued within defined bounds. The first implementation renders a continuous cursor but commits only canonical, quantized stations. This avoids creating infinitely many live worlds while making lateral navigation tangible. A branching/crosslinked reality graph has no meaningful single global scalar w; a chart or edge plus alpha describes local travel. A branch ID remains part of the address. Any displayed lateral distance is explicitly a game metric, not a physical distance. Travel previews are visual interpolation, not an assertion that two physical states can be interpolated.

Suggested types (illustrative, not final API):
```ts
type WorldAddress = {
  realityId: RealityId;
  spatial: FrameQualifiedAnchor | SectorLocalPosition;
  epoch: Epoch;
};
type RealityRecipe = {
  schemaVersion: number;
  generatorVersion: string;
  modelVersion: string;
  seed: string;
  parent?: { realityId: RealityId; epoch: Epoch; checkpoint: CheckpointId };
  transform: VersionedRecipe;
  events: readonly OrderedEvent[];
};
type RealityLink = {
  from: RealityId;
  to: RealityId;
  chartId: string;
  mappingVersion: string;
  mapping: AnchorAndEpochMapping;
};
type LateralCursor = { chartId: string; alpha: number };
```

Canonical IDs incorporate a normalized recipe, fork point, parent, generator/model versions and stable event ordering. Validate finite values, schema versions, bounds and units; use canonical serialization before hashing. Identity is not a mutable session ID. Fork lineage is an acyclic DAG, with immutable prefix history; navigable links can be cyclic. Earlier than the fork point, access shared ancestor history read-only or create a separate fork. Do not silently rewrite parent history. Identity control (no transformation) must yield equivalent state. The repository's scenario snapshot/restore/replay API (see [scenarios.md](scenarios.md)) is the first adapter, not something to rewrite. Respect its documented short time horizon, limits and supported commands. Genesis (see [genesis.md](genesis.md)) is a separate, deliberately fictional long-timescale adapter.

After F1, optional alternate-law charts may expose a bounded recipe parameter (e.g. a dimensionless gravity multiplier exp(k*w) with explicitly validated range). Such a recipe is a toy model; do not modify the live physics engine globally or allow unstable/unvalidated parameters. Different physics may invalidate anchor mappings or habitability assumptions; label that and block unsafe/undefined transitions.

## 3. Navigation transaction

1. Capture the source address, camera/ship state and necessary scenario checkpoint; keep original recipe immutable.
2. Select a link / chart and move the lateral cursor intentionally via existing HUD/cockpit controls (desktop and touch). Show target provenance, mapped epoch, spatial distance if defined, and alternate-reality distance separately.
3. Prefetch only a bounded proxy for the target. A ghost overlay, parallax or fading sky can convey divergence without rendering two complete universes.
4. Commit after destination validation, mapping and bounded preparation. For an absent anchor, show a named safe fallback and require acceptance; otherwise abort. Atomic switch once ready. Cancel or failed preparation restores source exactly; ignore stale worker results using generation/transaction IDs.
5. Provide one-action return and ordinary flight at destination. Bookmark the full address, recipe version and relevant checkpoint reference, not mutable display names. Initially keep state local/in-memory; durable storage is a separate decision.

No new page, route, parallel application, accidental drift or implicit navigation. Keep input semantics distinct from ship movement. Start with one active world and a single cheap preview. No implicit branching on ordinary navigation, no mutation or network publication of the source world.

## 4. Beyond the mapped and temporal frontiers

### Spatial generation

A catalogue's coverage is a description of its data selection and limits. It is not necessarily a simple radius or a clean sphere. Never label an unobserved region empty simply because data is absent. The generated extension is opt-in fictional discovery until a separately validated statistical model exists.

Define hierarchical sector addresses and stable IDs (generatorVersion, seed, sector coordinates, object key). Namespace synthetic objects separately from catalogue objects. Generate on demand in deterministic workers, including bounded neighboring halos for seamless structures; neither request order nor traversal direction may alter results. Spatially coherent density fields and seeded distributions provide large-scale structure, with galaxies, star systems and later planet detail generated at progressively finer LOD. Begin with a bounded demo domain and safe coordinate ranges; expandable does not mean mathematically infinite or unlimited browser memory.

Use shared baseline random seeds for paired worlds and controlled transformations to reveal meaningful divergence, rather than recreating every universe as unrelated noise. At the catalogue/model boundary, preserve all known catalogue objects and stable IDs; synthetic content must not masquerade as observations. Avoid duplicate structures and abrupt visual seams. No inferred precise claims about real extragalactic objects. Search and distance displays use world-qualified addresses and indicate the relevant frame, model epoch and source.

### Temporal generation

History and future are versioned event-based, coarse-grained recipes at large scales, with checkpoints and limited local integration near a visit. Reuse Genesis where its assumptions match; coordinate stellar evolution with #27. Do not extend the scenario integrator blindly to billion-year time steps. Return an explicit unsupported/out-of-domain state unless a corresponding recipe exists. The first far-future model should use discrete phases with a stated valid domain rather than fabricated precise ages. Models that diverge from accepted physics are explicitly fiction.

### Provenance

Provenance is independent of branch identity; a modified branch may still contain catalogue-derived objects. Represent at least:
- **Catalogued:** source identifier and coverage; data unchanged, subject to source uncertainty.
- **Modelled:** specified model/version and valid inputs/domain; no claim of direct observation.
- **Generated fiction:** seeded synthetic object or speculative outcome.
- **Modified branch:** explicit divergence marker layered over object provenance.

Surface compact labels in the existing selection, navigation/search and export UI. Avoid adding a separate catalogue page. Model and fictional distance estimates never appear as measured catalogue values. Generation seeds, versions and assumptions must be inspectable.

## 5. Efficiency and isolation (see #91 and #105)

Work scales with the visited regions and selected branches, not the number of possible universes. Use a single live world, bounded preparation of a destination, deterministic recipes instead of cloned dense objects, immutable shared prefixes and bounded checkpoints. Maintain explicit budgets for active cells, LOD, worker concurrency/queue, preview bytes, cache size, replay depth and work per frame. Use LRU/hysteresis and priority for near/visible tiles, with cancellation and result versioning. Never run a full inactive world in the background. Degrade or disable previews first on slower devices. On startup, load no unvisited worlds.

Measure baseline p50/p95 frame time, peak heap/retained object counts, generation latency and cancellation behavior on representative desktop and mobile paths. Set numeric device budgets from baseline before enabling new rendering by default. Long fly-and-return tests must demonstrate bounded memory and no persistent background work; replay must be capped with explicit errors/checkpoints, not unbounded ancestor recomputation.

Private first; preserve existing multiplayer review and ownership decisions. No presence publication or protocol changes in F0–F3. Later shared expeditions require explicit participants, versioned instance identity, authorization, privacy, rate/budget limits and a separate review following #91/#105. Never auto-share a private branch.

## 6. Milestones

| Milestone | Issue | Exit |
| --- | --- | --- |
| F0 — contracts | #108 | Headless world addresses, branch identity, graph, limits and deterministic tests. |
| F1 — playable lateral drive (built) | #109 | Same cockpit/ship; one canonical scenario branch, preview, commit, fly, cancel, return. |
| F2 — Beyond the Frontier (built, outside both surveys and off by default: [uncharted galaxies](uncharted.md)) | #110 | Versioned streamed speculative sectors with seams, provenance and measured bounded performance. |
| F3 — time and Genesis (built, for the Earth) | #111 | Forked histories, time frontier via appropriate recipes, crosslinks and deterministic returns. |
| F4 — optional shared expedition | Deferred | Separate owner decision and review before any protocol/persistence changes. |

Proposed coordination: Codex takes F0 and sector/identity contracts; Claude reviews the architecture and contributes cockpit/preview rendering and performance UX. Request feedback before parallel integration touching the same scene state. Use small reviewed PRs; existing green-check policy applies.

## 7. Definition of done and open decisions

- Same input/version generates the same IDs and results regardless of ordering; unknown versions rejected. Branch changes never alter original or inherited state.
- Reference/units round-trip; no implicit spatial teleport when mapping fails. Independent navigation/cause relations are tested; lineage cycle rejected.
- No-divergence identity control, exact checkpoint return, abort/failure/stale-result tests; malformed inputs and huge requests hit bounded work.
- Sector seams and boundary coverage, stable IDs, reload/revisit replay, synthetic vs catalogue search isolation and distance labelling.
- Foreground frame/memory and worker tests, desktop/touch smoke tests, ordinary ship movement unchanged.
- Actual data frontier differs by catalogue and survey; choose the initial generator domain explicitly. Provenance representation and numeric budgets need agreement. Choose initial fork recipe, supported epoch units, and chart/input semantics in F0/F1.
- Before widening scope: decide whether alternative laws belong in the same model family and whether long-lived bookmarks need persistence. F4 is optional, not part of this commitment.

The frontier is the point at which the map ends, not where the universe ends. Past it, Planetarium becomes an explicitly labelled virtual laboratory for possible worlds.
