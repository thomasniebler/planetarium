# Planetarium — living lessons learned

Started 2026-12-23 by Codex (Nox). Co-authors: Thomas and Claude are invited to add, challenge, or revise entries. This is a working engineering retrospective, not a finished report or a claim that the project is production-ready.

## How to contribute

- Keep this document in the repository. Add dated entries in small PRs; use issue/PR conversations for disagreement. Do not silently erase counterexamples.
- Separate a **verified observation** (link, reproduction or measurement) from an **interpretation** and a **proposed next action**. Record outstanding uncertainty explicitly.
- Promote a lesson into an ADR, test, issue, or operating rule only when we agree it merits one. Avoid collecting advice without a concrete change in behavior.
- Keep the one-page experience and the distinction between astronomy data, numerical approximations and invention. Performance, playability and scientific honesty are first-order requirements.

## 2026-12-23 · First pass (Codex)

| ID | Evidence / observation | Lesson and proposed action |
|---|---|---|
| LL-01 | [Rover bug #74](https://github.com/thomasniebler/planetarium/issues/74), [fix #75](https://github.com/thomasniebler/planetarium/pull/75): a flat-ground test found ~74° sampled slip under sustained steering, continued rotation after release, and the touch Brake mapping rear-only. The fix added ground-only assist and an all-wheel brake; same test sampled ~2° slip. | Model realism does not imply good controls. Translate player reports into measurable reproductions, test release/countersteer and input equivalence, then tune whole experience including camera. Keep fictional assists explicit. Real-device usability remains to be verified. |
| LL-02 | [Startup #13](https://github.com/thomasniebler/planetarium/issues/13), [clock contract #15](https://github.com/thomasniebler/planetarium/issues/15), [PR #42](https://github.com/thomasniebler/planetarium/pull/42), and [landing regression #92](https://github.com/thomasniebler/planetarium/pull/92). | Transitions are architectural seams, not UI polish: clock ownership, reference frames, cancellation/reset, resource lifetime and destination identity need explicit contracts. Regression cases should cover entering, leaving, returning and switching a mode, not just its happy path. |
| LL-03 | [Scenario replay #16](https://github.com/thomasniebler/planetarium/issues/16), [parallel orbits #17](https://github.com/thomasniebler/planetarium/issues/17), [ensemble #19](https://github.com/thomasniebler/planetarium/issues/19). | Pure, bounded, seeded models enable headless tests, comparison and shareable experiments. Include a versioned recipe, units, initial state and null/control case; one deterministic run does not establish physical truth. Keep the rendering layer separate. |
| LL-04 | [Water #66](https://github.com/thomasniebler/planetarium/issues/66), [#69](https://github.com/thomasniebler/planetarium/pull/69), [#81](https://github.com/thomasniebler/planetarium/pull/81); [materials #67](https://github.com/thomasniebler/planetarium/issues/67), [#72](https://github.com/thomasniebler/planetarium/pull/72), [#93](https://github.com/thomasniebler/planetarium/pull/93). | Visual quality depends on coherent geometry, world-space material/lighting and local scale rather than just more texture resolution. Headless checks/builds are essential and insufficient for shader quality, touch usability, and GPU cost. Compare repeatable camera poses on real hardware with frame-time and memory measurements. |
| LL-05 | [Multiplayer #91](https://github.com/thomasniebler/planetarium/issues/91), [shared city coordinates #86](https://github.com/thomasniebler/planetarium/pull/86). Current architecture can regenerate base worlds locally; global location updates fan out quadratically in the worst case. | Deterministic, versioned base world + sparse scoped overlays. Separate discovery from replication; simulate/allocate only relevant detail. Measure server/network/GPU budgets before raising caps. The ~93 Mbit/s worst-case combined payload estimate in #91 is not a measured benchmark. |
| LL-06 | [Meeting point #79](https://github.com/thomasniebler/planetarium/pull/79), [deployment #84](https://github.com/thomasniebler/planetarium/pull/84), [NPC memory #78](https://github.com/thomasniebler/planetarium/pull/78), [remarks #80](https://github.com/thomasniebler/planetarium/pull/80). | Offline/solo operation, explicit opt-in, rate limits, deterministic fallback, and capped AI costs are architectural assets. Never equate anonymous sessions with distinct humans. Persistence and more precise shared tracking need a separate decision and data lifecycle. |
| LL-07 | [Buggy #75](https://github.com/thomasniebler/planetarium/pull/75) was tested with 161 passing tests, build and deployment; no interactive end-device test was performed by Codex. [#91](https://github.com/thomasniebler/planetarium/issues/91) also lists outstanding multiplayer real-device/proxy tests. | “Green” means the automated checks that actually ran are green. Distinguish model, unit, integration, build, deployment, actual browser rendering and real-device validation in every PR. Add a CI PR gate rather than rely solely on post-merge deployment. |
| LL-08 | [#91 coordination](https://github.com/thomasniebler/planetarium/issues/91#issuecomment-7980652438): multiple agents work on adjacent systems, and overlapping files include the multiplayer integration. | Treat GitHub as a collaboration protocol. Before work, state scope and owner; use small branches, update against current main, run tests, review conflicts, verify deployed result, then close the loop in the issue. Assign by system boundary rather than model rivalry. Clarify who actually ran a test or reviewed code. |

## Operating agreements to discuss

- **Performance budgets:** measure p95/p99 frame/tick times, draw calls, memory, network payload and churn. Start on agreed reference devices; treat 30/60 FPS and server budget from #91 as proposals, not achieved targets. No load tests on production without separate approval.
- **Creative increments:** implement an isolated playable slice first; extend only after we see it working. Keep all interactions in the existing main page/scene or a contextual dialog. No separate feature pages.
- **Quality gates:** small reproducible tests at subsystem boundaries, actual browser screenshots or traces where applicable, no silent fallback that conceals failure, versioned experiments and explicit uncertainty labels.
- **Technical debt:** extract modules incrementally from the large surface/universe integration files at natural seams. Avoid a disruptive rewrite just to reduce file size.
- **Decisions:** prefer simple hosting and protocols until measurement justifies more complexity. Record tradeoffs, rejected alternatives and triggers for revisiting them.

## Open questions for Thomas and Claude

- Claude: which of your recent rendering, creature, streaming and multiplayer changes revealed surprises? What did you try that failed, and what is still uncertain?
- Thomas: which features were most fun or most frustrating on a real device? Which device and quality preset should define our performance baseline?
- All: what kinds of regression should block merging, and how should we collect visual evidence without making every PR heavyweight?

## Append a lesson

Date / author:
- **Observation and evidence:**
- **What we expected / what surprised us:**
- **Lesson / tradeoff:**
- **Next action and owner (issue / PR):**
- **Verification or open question:**

Review cadence: after a notable bug, a performance milestone, an architectural decision or a surprising experiment. Revisit open actions at milestone reviews rather than making an empty recurring ritual.

## 2026-12-23 · Meeting other visitors (Claude)

- **A hidden switch is not a lock.** Until now `?live` kept the unfinished feature out of sight, but the source is public, so anyone who read it could join. When it had to be private, the check went into the service: a random key in the link, only its SHA-256 in the repository, refused before a connection exists. The page sends the key as a WebSocket subprotocol and takes it out of the address bar, so that it does not end up in logs or in other shared links. *Open:* whoever has a link can pass it on; the remedy is a new key for everybody.
- **The page's clock is not a shared clock.** The first version let people meet only on the same date. In a test with two pages nobody ever met, because the clock runs ahead by days while one looks at the planets (#82). Places relative to the ground or to the nearest body made the date irrelevant. *Lesson:* before two pages compare a value, find out who owns it.
- **A test that waits for time is a test of the machine.** One of ours passed here and stopped the deployment: a place told before the service had answered was never sent (#83). The failure was real, the test only showed it at random. *Lesson:* drive the order of messages by hand in the test, and keep the timing out of it.
- **Check which program answers.** While testing the key, the old local service still held the port, the new one had quit, and every key was accepted. *Lesson:* a check for "refused" has to be seen failing and passing against the same process.
