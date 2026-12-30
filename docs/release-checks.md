# Planetarium 1.0 readiness

[Release criteria #140](https://github.com/thomasniebler/planetarium/issues/140) · [Deployment](architecture/08-deployment.md) · [History](../CHANGELOG.md)

**Released as 1.0.0 on 2026-12-30 without the device verification.** No result from a real phone or graphics card was recorded before the release. The two device rows below stay pending, and what they find is fixed in 1.0.x. Review baseline [#232](https://github.com/thomasniebler/planetarium/pull/232).

| Check | Evidence or action |
| --- | --- |
| Recent review threads | #208–214, #223, #224, #226 and #229–232 checked, no thread open. Superseded #210 has three unresolved threads. #213 documents Compare, hides the flex legend and fixes the halo basis. See [production-model regression](../tests/rotation-fit.test.mjs). |
| Frontier | [Loader tests](../tests/frontier-loader.test.mjs) exercise stale callbacks, cancellation and send/receive failures. [Field tests](../tests/frontier.test.mjs) check deterministic overlap and point counts. |
| Desktop GPU | Pending. Verify the chart at dark matter ×0, ×1 and ×3. The fit must stay fixed and the original legend must disappear in Compare. |
| iPhone Safari | Pending. Chart hidden on phones. Check touch controls in both orientations, memory pressure and unexpected reloads. |

## Repeat on both devices

1. Record SHA, device, OS, browser, GPU if known, viewport and quality. Start on foot, try slow light while aiming and moving, enter the workshop, search for photon, cancel a landing, resume flight and return to town.
2. Open Frontier, exit during loading, reopen and switch sectors. Repeat ten times after warm-up. Check Return, Escape where available, restored focus, camera, sound and input. Record any crash, blocked control or persistent memory growth with a reproduction linked to #140.
3. At the same viewpoint before and after the loop, restart the frame measurement. Record sample count, median, p95, worst frame in ms and resolution. Use browser tooling for memory and long stalls. Record unavailable metrics as unknown.

## What the counters cover

- [Performance](../src/common/performance.js) retains at most 600 positive frame intervals below 2,000 ms. Longer stalls are absent from this report. The space guard steps through 100%, 85%, 70%, 55% after three consecutive two-second windows averaging over 38 ms each. It ignores intervals over 500 ms. Surface and Frontier frames reset that guard while still contributing samples.
- The [sector generator](../src/galaxy/frontier-sector.js) transfers two RGB/XYZ float32 arrays. At 9,000 or 28,000 points that is 216,000 or 672,000 bytes per result, excluding other allocations, the previous geometry and GPU copies. These are payload sizes, not peak memory measurements.

## Release decision

Resolve serious findings, verify the first-visit guide and legal links, then update version, lockfile and history for 1.0.0. Run the [Check workflow](../.github/workflows/check.yml) on the final main SHA and confirm tests and production build before tagging that SHA as `v1.0.0`. Verify deployment and live health separately.
