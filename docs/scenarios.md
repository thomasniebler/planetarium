# Replay a Solar experiment

Choose **Experiments** in the main Planetarium toolbar or open `/#scenario`. Close the dialog with Escape or **Close**. The live scene stays loaded. Compare the default recipe, then change the factor to 1 for a null experiment. Drag the day slider to rewind. The diagram projects trajectories onto the ecliptic and optionally magnifies only their difference. The numbers always use the full 3D displacement. Expand **Edit recipe and duration** for JSON and the stop day. The share field copies the complete recipe into a URL fragment. Opening a link displays the recipe for review. Press **Compare** to run it. Existing Planetarium URLs work as before.

Save this as `example.json` to run the same experiment in Node.

```json
{
  "version": 1,
  "epochDays": 0,
  "days": 30,
  "commands": [
    { "day": 0, "body": "Jupiter", "op": "mass", "factor": 1.01 }
  ]
}
```

```sh
node tools/scenario.mjs example.json --day 10 > day10.json
link=$(node tools/scenario.mjs example.json --link http://localhost:5173/)
node tools/scenario.mjs "$link" > final.json
```

The CLI accepts a file, a quoted link or `-` for standard input. It reads links locally. The base URL should point to the deployed app root including its trailing slash. Use a file if the encoded fragment exceeds 8192 characters.

## Recipe v1

The epoch is a whole number of days relative to J2000 within ±36525. Duration is 1–365 whole days. Up to 64 commands run in array order on nondecreasing days from 0 through the final day. A day's sample includes all its commands. The integrator advances 256 equal steps per day. The viewer repeats both histories at 512 steps per day for a sensitivity check. Each body name must match an active catalogue entry. A command targeting a merged body stops the run.

- `mass` sets the current base mass multiplier to `factor` (0–100), retaining positions and velocities.
- `{"day":2,"body":"Earth","op":"kick","deltaKmS":[0,1,0]}` adds ecliptic XYZ velocity in km/s, limited to ±100 per axis.

The browser compares each result against an unchanged system at the same epoch. For the default recipe, compare with the final sample of `node tools/jupiter.mjs 30 1.01` (within 0.00001 km for matching runtimes). The CLI Jupiter experiment also checks sensitivity to timestep. Long or extreme perturbations may require finer integration.

## Two realities in one sky

**Experiments → Two realities** plays one recipe in the scene itself: Jupiter at 3 times its mass for 365 days, from the whole day on which it is opened. A single worker ([realities-worker.js](../src/solar/realities-worker.js)) replays the recipe and an unchanged copy with 256 steps per day and returns where the Sun, the planets and the dwarf planets are on each day ([realities.js](../src/solar/realities.js)). Moons take part in the gravity but not in the picture.

- Distances are three-dimensional, relative to the Sun and never magnified. They are the ones `tools/scenario.mjs recipe.json --day N` gives; `(await planetarium.realities(true)).recipe` is the recipe to feed it. The far planets all shift by nearly the same distance, because it is mostly the Sun that has moved.
- Only the way from a planet to its ghost can be drawn larger: ×1, ×10, ×100 or ×1,000. `planetarium.realities({ factor: 1 })` is the null experiment, with no difference at all.
- Both tracks together have a fixed size of 246 KB. A second request or leaving ends the worker.
- The running simulation is held and never written to. Leaving gives back camera and ship.
- It opens among the planets, from the free view or on board, with the Solar system as it is. It does not open on foot, in a headset, or while something else has changed the system.

## Checkpoints

The CLI emits a checkpoint. To resume, restore the parsed JSON as an independent Sim. A checkpoint records the live Solar physics state at a step boundary, including pending collisions and active guests. It excludes rendering, controls and future commands. Use the same catalogue and physics revision for repeatability.

```js
import { snapshot, restoreSnapshot, replayScenario } from './src/solar/scenario.js';

const original = replayScenario(recipe, 10);
const saved = JSON.stringify(snapshot(original));
const branch = restoreSnapshot(JSON.parse(saved)).fork();
branch.advance(1 / 256);
```

Rewind by replaying the recipe up to an earlier day, or restore a saved checkpoint from before an irreversible merger. The version and catalogue order must match, and malformed numeric arrays and cyclic merger chains are rejected.
