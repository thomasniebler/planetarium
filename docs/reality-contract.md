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
- **On the ground** the drive's panel is hidden, so the heading says “another universe” there (also on a phone) and the ground panel says which. Going home needs the ship.
- **Bounds:** one worker, one neighbour at a time, four at most, closed with the panel. The preview is up to 17 lines and names, no second scene.

## The F3 adapter (#111)

`src/galaxy/histories.js` (model, addresses, looks as numbers), `src/galaxy/history-panel.js` (tree, slider, transaction), `src/solar/history-view.js` (one globe, one ring, lifts and lights); the page's part is `histories` in `universe.js`.

- **What branches is the Earth's history, not the universe.** Home and six neighbours are Genesis recipes (`genesis-v1`) with the same seed. A neighbour differs only in its intervention: fork epoch and habitability after it. Genesis draws the same three numbers per epoch in every branch, so the prefix is identical by construction (`tests/histories.test.mjs` compares every epoch).
- **Epoch is the age of the planet**, 0 to 5000 Myr in steps of 10, and is neither the date of the simulation nor the wall clock. The simulation is not touched: planets and Moon stay where they are today. Home ends at 4540 Myr. An age a history does not know is refused, not rounded.
- **Addresses:** `HistoryRegistry` offers `address`, `resolve` and `preview` like `RealityRegistry`, so `RealityNavigation` works with it unchanged. Lineage has depth one, because Genesis knows one intervention. Links join every pair of histories in both directions at the same age and are separate from the lineage. From an age one side does not know, one crosses at the last shared age.
- **What is what:** the dice are the toy's. The seed was picked, from some hundred million, because its undisturbed history resembles ours (life at 500, animals at 4010, technology at 4510 Myr); it is no evidence for anything. Names, colours, cities, rings and causes are invented.
- **Limits:** the continents are today's at every age. There is no ground: the ship stops at 12 % of the radius, `land('Earth')` refuses at once, and landing on the Earth, leaving the ship or setting a date ends the history. From other bodies the Earth in the sky looks as at home. Not together with the lateral drive or the satellite swarm; not in a headset. Other visitors do not see each other across histories.
- **Bounds:** seven recipes of 501 samples, made when first asked for, no worker. One shader globe takes the place of the Earth's own; while comparing, both histories are cut from the same globe instead of drawing two.

## Places behind every dot

`src/galaxy/deepfield.js` (model, no three.js), `src/galaxy/deepview.js` (drawing, register of galaxies), `src/galaxy/picking.js` (what is under the pointer), `src/galaxy/pick-card.js`; the page's part is `pickAt` and `visit` in `universe.js`.

- **Measured:** places of the galaxies and quasars of the Sloan survey, of the southern galaxies of the 6dF Galaxy Survey, of nearby galaxies, clusters, nebulae and catalogue stars; the known exoplanets.
- **Assumed:** the distance of the 10,225 catalogue stars whose parallax is too small to measure (400 to 6000 pc, from colour and brightness), and the orbits of the planets of seven stars for which nobody has measured any.
- **Invented:** every single star in another galaxy, the shape of each survey galaxy, all galaxies drawn in the Fornax and Shapley clusters while the southern survey is off (with it on, only measured ones are drawn there; old links such as `Shapley G5` still work and say invented), and all planets except the known ones. The card, the info panel and the evidence rows say so.
- **Invented, place and all:** the [uncharted galaxies](uncharted.md) outside both surveys (`Uncharted 1A6.1.r.28`), off by default.
- **Same for everybody:** stars are dealt out per cell from a hash of galaxy, class and cell. The name is the address (`M31 C3.0.1f.2`), nothing is stored. Changing `LEVELS`, the hash or the order of random draws moves every star and breaks links.
- **Order of the survey file is an address too:** `SDSS G5` is the sixth galaxy in the list. Rebuilding the file renames galaxies.
- **The southern galaxies** (`public/sky/south*.bin`, read by `src/galaxy/south.js`) are 63,709 entries of the 6dF Galaxy Survey south of −25°, where the Sloan survey never looked. Their address is the name in the catalogue (`6dFGS gJ033646.2-355957`), not the place in the file, so rebuilding renames none. How they were chosen: [southern galaxies](southern-galaxies.md).
- **Precision:** offsets are taken in 64 bits before drawing. At a billion light-years a 64-bit coordinate is good to about 0.01 AU, so the camera stops about 8 AU from a star there, far enough that nothing trembles; inside a system the ship has its own origin.
- **Dots of the belts and the comet cloud** (`src/solar/belts.js`): the belts are real, each single body in them is invented, with its size, ground and orbit. `Belt rock 5`, `Kuiper object 77`, `Comet 12` and, round other stars, `AU Mic rock 7000` are addresses: changing the random draws or the counts moves them. Whoever goes to one puts it into the place kept for it (`Small body` in `bodies.js`, the last body in `exolayer.js`): one at a time. It feels gravity, but its own pull is left out of the physics.
- **Not landed on:** the satellites of the swarm. The ship flies beside them; the model of the satellite is invented, its orbit is computed.
