# F0 reality contract

The first slice of [The Fifth Axis](fifth-axis.md) is deliberately headless. No controls, automatic persistence, network protocol or new page. The only adapter in F0 is the existing [Solar scenario v1](scenarios.md); Genesis and procedural sectors remain separate work.

```js
import { RealityRegistry, RealityNavigation } from '../src/galaxy/reality.js';
const registry = new RealityRegistry();
const original = await registry.root({
  schemaVersion: 1, generatorVersion: 'solar-catalogue-v1',
  modelVersion: 'solar-scenario-v1', seed: 'twin-solar',
  scenario: { version: 1, epochDays: 0, days: 30, commands: [] }
});
const twin = await registry.fork(original.id, 0,
  [{ day: 0, body: 'Jupiter', op: 'mass', factor: 1.01 }]);
registry.link({ chartId: 'twin', from: original.id, to: twin.id, mappingVersion: 1 });
const nav = new RealityNavigation(registry, {
  realityId: original.id, epochDays: 0,
  spatial: { frame: 'solar-body-au', body: 'Earth', offsetAU: [0, 0, 0] }
});
const pending = nav.begin('twin', 1);
// F1 should prepare a destination on a bounded worker and ensure the anchor
// survives, then atomically switch the scene and commit the same token.
const checkpoint = registry.materialize(pending.target);
nav.commit(pending.token);
nav.back();
```

## Invariants and limits

- IDs are SHA-256 of canonical immutable validated recipes; object key order is irrelevant, event array order is significant. The registry does not import untrusted graph records. Only an existing node can be a new parent (acyclic by construction). Navigation links are separate and directed, allowing cycles.
- Epochs are whole J2000-relative days, within the scenario's own 1–365-day domain. Frames are ecliptic XYZ in AU or body-relative ecliptic offsets in AU; +/- 1 million AU per component is an F0 input bound, not a cosmological horizon. Sector coordinates and broader epochs wait for F2/F3.
- Fork epoch denotes a completed day: inherit all parent's commands through that day, append new same-day events afterward; discard the parent's later commands. Before the fork the original history is used. Forking before an existing fork creates a child of the appropriate ancestor. A no-op fork is equivalent when the parent has no future events (otherwise explicitly replay the parent's future commands). No parent mutates.
- Checkpoint IDs reference logical replay boundaries, not snapshot byte hashes. The effective recipe is flattened when registered (maximum 64 events); materialize explicitly calls the existing bounded replay/snapshot API. No background integration, no ancestor replay or cached live Sims; calling materialize synchronously may still be expensive and F1 should use bounded worker preparation. No claim of numerical equivalence across engine versions/runtimes.
- Limits: 128 registered recipes, depth 16, 256 directed charts, inherited + local events <= 64. No eviction or durable recipe import in F0; exceed a limit and fail closed. Only known versions and valid scenario commands are accepted.
- Each chart has continuous alpha [0,1] and two canonical endpoint stations. Selecting the first half is a no-op; the second half selects the target. An address always holds a reality ID, not a global w scalar. Same-anchor/time mapping is validated structurally; explicit materialization checks whether a body has merged. No automatic fallback.
- Navigation holds an independent transient instance ID and one return address, not a second universe. Begin supersedes prior tokens, cancel clears pending state, commit rejects stale tokens, back restores the original address. The headless commit only switches an address and intentionally does not install physics/render state; F1 must finish preparation and check the token before atomic scene/ship update, including restoring actual camera/checkpoint on abort/return.

## The F1 adapter (#109)

`src/solar/parallel.js` (model, also in a worker), `src/galaxy/lateral.js` (panel and transaction), `src/solar/ghost.js` (preview); the page's part is `lateral` in `universe.js` and `install` in `system.js`.

- **One address per neighbour:** a root recipe that starts 365 whole days before today, and a branch from its first day with one `mass` command for Jupiter. Links lead from home only. In a neighbour the only way is back.
- **The state is not `materialize()`.** The live view places moons by the date (`datedMoons`), the replay does not, so moons would jump. The worker takes a checkpoint of the running simulation instead, integrates it back to the branch's day, applies the branch's mass and integrates forward to the same moment. The address names the recipe; it does not promise the bytes of `materialize()`.
- **Control:** with factor 1 every body returns to within 1 km (in practice to rounding).
- **Preconditions:** nothing blown up, merged, summoned or made heavier. Merged bodies cannot be separated by integrating backwards.
- **Order:** prepare, check the token's station, install simulation and ship, commit. A missing anchor is named, and the button then names the body one arrives at instead.
- **Home** is the checkpoint taken at the jump: simulation, car and teapot, ship, course and throttle. No time passes there. Setting a date ("Back to today") also ends the branch.
- **Bounds:** one worker, one neighbour at a time, four at most, closed with the panel. The preview is up to 17 lines and names, no second scene.

