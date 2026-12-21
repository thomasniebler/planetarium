# A passing star

Run four seeded encounters, export all inputs and outcomes as JSON, or change the uniform sampling intervals.

```sh
node tools/ensemble.mjs > flybys.json
node tools/ensemble.mjs '{"seed":7,"count":20,"days":250,"speedKmS":[75,100],"offsetAU":[-2,2],"solarMass":[1,1]}'
node --test tests/ensemble.test.mjs
```

The CLI runs serially. The browser API schedules trials on two module workers by default. Import it from a Vite module, then call `controller.abort()` to cancel and terminate the pool. The promise rejects on cancellation. Completed batches retain input order. Choose **Experiments → Flybys** in the viewer or use `/#flybys`. The dialog runs up to 128 trials of up to 256 days. Switch panels or press Cancel to terminate running workers. Save JSON exports both resolutions.

```js
import { runEnsemble } from '/src/solar/ensemble-pool.js';

const controller = new AbortController();
const batch = runEnsemble({ seed: 42, count: 8 }, {
  signal: controller.signal, workers: 2,
  onProgress: (completed, total) => console.log(completed, total),
});
const results = await batch;
```

Use `runFlyby(results[0].input)` from `src/solar/ensemble.js` to replay an individual trial. Keep the code revision with the JSON. An unsigned 32-bit seed controls a linear congruential generator. Each trial draws speed, offset and mass in that order. The limits are 1–8 workers, 1–1024 trials, 1–1000 whole days per trial and 32,768 trial-days per batch.

## Reading the results

The Sun and eight planets start at J2000 without moons. A visitor starts at (−3, offset, 0) AU relative to the Sun and moves along positive x. The initial offset (−5 to 5 AU) differs from the eventual closest approach. Speed ranges from 10 to 300 km/s and mass from 0.1 to 5 solar masses. The visitor retains a solar radius. This planar model deliberately samples close encounters. Outcome frequencies depend on the chosen intervals.

- **collision** stops the run on the first step containing any merger. The collision log identifies the bodies.
- **escape** is a candidate at the chosen horizon. Earth is moving away from both stars, at least 3 AU from each, with squared speed more than 1.01 times the local squared two-body escape speed relative to each.
- **bound** requires Earth's squared speed relative to the Sun below 0.99 times squared escape speed and a visitor more than three times farther from Earth than the Sun.
- **unresolved** covers other cases, including disagreement between integration resolutions. Both orbital labels require the visitor to be outgoing at least 3 AU from the Sun and above the same 1.01 threshold. A later interaction can change the label.

Each trial also displaces Earth by 10⁻⁷ AU along x in a companion run. The six-component displacement compares heliocentric positions in AU and velocities in units of the circular speed at 1 AU. The reported directional growth rate is log(final displacement norm / initial displacement norm) divided by elapsed days. Even regular orbital shear can produce a positive finite-time rate. It does not establish chaos.

Both trajectories run at 256 and 512 steps per day. Relative drift is the norm of the change in displacement vector divided by the finer norm. The headline rate is null for collisions, zero final separation, inconsistent outcome labels or drift at least 10%. This heuristic screens for numerical sensitivity. The raw integrations remain in the output for inspection.
