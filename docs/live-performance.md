# Live capacity baseline (P0, #98 / #91)

**Reproduce on a development machine, never the public endpoint.** From the repository root with Node 24 and `npm ci`:

```sh
node tools/bench-live.mjs 10 5 distributed
node tools/bench-live.mjs 50 5 distributed
node tools/bench-live.mjs 100 5 distributed
node tools/bench-live.mjs 200 15 distributed
node tools/bench-live.mjs 200 15 hotspot
node tools/bench-live.mjs 200 5 idle
node tools/bench-live.mjs 60 5 churn
node tools/bench-live.mjs 60 5 slow-reader
```

The process creates a separate child server on **127.0.0.1 and an ephemeral port**, with private-link gating disabled only on that loopback instance, and generated clients. It has no production URL argument or model calls. Clients join synthetic rooms, use valid unit directions, report moving poses at 10 Hz and whereabouts at 1 Hz. Distributed has at most four players per room at distant longitudes; hotspot fills rooms to 24 and moves players close together. Idle sends nothing after setup. Churn replaces one client every 500 ms; slow-reader temporarily pauses one socket. A 1.5 s warmup precedes samples, and the server shuts down afterwards. Repeat one scenario at a time; the harness caps clients and sample duration.

The optional server observer counts payload bytes/messages, pose/global records, connections/rejections/disconnects, queued bytes sampled before writes, and tick/sky execution time. It is off by default; no new endpoint, location/identity log or persistence. The harness also reports server-only process CPU (percent of one core), RSS before/after, event-loop delay (10 ms sampling resolution), and sampled room delivery latency (first record per arriving batch, using the synthetic clients' shared monotonic clock). Payload bytes exclude WebSocket/TLS/network overhead. This latency is local, not WAN latency. Child and clients compete for resources on the same host; CPU/RSS belong only to the server.

## Initial run · 2026-12-23

Linux x86_64, Node 24.24.0, ephemeral development machine. Protocol before P1: full planet-room updates and global individual whereabouts. The baseline was captured before the private-link gate merged, which changes initial connection authorization, not steady-state fan-out. These are individual runs, not production capacity or hardware-independent claims.

| Clients | Scenario | Seconds | Out MB/s | Room tick p95 ms | Sky tick p95 ms | CPU % of 1 core | Delivery p95 ms |
|---:|---|---:|---:|---:|---:|---:|---:|
| 10 | distributed | 5 | 0.027 | 2.00 | 1.43 | 3.82 | 49.55 |
| 50 | distributed | 5 | 0.344 | 4.00 | 26.67 | 7.27 | 84.53 |
| 100 | distributed | 5 | 1.206 | 5.31 | 14.58 | 10.44 | 29.24 |
| 200 | distributed | 15 | 4.453 | 5.93 | 64.94 | 12.19 | 43.72 |
| 200 | hotspot | 15 | 7.453 | 13.65 | 117.46 | 21.47 | 104.14 |
| 200 | idle | 5 | 0 | 0.27 | 0.28 | 2.54 | — |
| 60 | churn | 5 | 0.491 | 1.93 | 4.19 | 5.14 | 105.91 |
| 60 | slow-reader | 5 | 1.189 | 3.57 | 5.46 | 5.87 | 104.44 |

The two 15 s runs each sent 597,000 global records (39,800/s), while local pose records were 90,000 for distributed and 661,511 for full rooms. No unexpected disconnects in these runs; churn recorded ten intentional disconnects. The short paused-reader run did not fill an application send buffer; it does not demonstrate slow-reader eviction. RSS at 200 active clients rose by roughly 11 MB during each 15 s run; no leak conclusion is justified. Sky has one sample per second, so the short-run p95/p99 are effectively maxima and noisy; use 60 s and repetitions for a stronger comparison. Actual mobile GPU, proxy/TLS, host bandwidth and server headroom still need validation; do not increase the live cap from these numbers.

## P1 acceptance

Repeat exactly the same scenarios and compare outbound bytes, global/pose records, room/sky tick times, delivery latency and churn. Separate coarse discovery (only on meaningful changes) from precise locations; room proximity at the existing 24-player cap can use simple distance comparisons and hysteresis rather than spatial buckets. Keep the existing caps, opt-in and solo fallback. The largest gain should come from eliminating repeated precise global records; target >=80% reduction there on the distributed workload, not a particular workstation clock time. Add correctness tests for version negotiation, reconnect, proximity entry/exit, coarse discovery and explicit locate. Do not mix P1 results into the baseline table.

## P1a · Coarse discovery and versioned, one-shot locate (#104)

Same host and commands, 200 clients, 15 seconds each. Only protocol/discovery changes; room pose fan-out is unchanged until P1b. After the initial warmup snapshot, ground movement causes no global discovery records unless a visitor's coarse destination changes.

| Scenario | P0 out MB/s | P1a out MB/s | Reduction | P0 sky records/s | P1a sky records/s | P1a room tick p95 ms | P1a sky tick p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Distributed | 4.453 | 0.427 | 90.4% | 39,800 | 0 | 4.53 | 0.37 |
| Hotspot | 7.453 | 3.171 | 57.5% | 39,800 | 0 | 7.86 | 0.41 |

Server CPU percent of one core: distributed 12.19 → 8.90; hotspot 21.47 → 10.82. Room delivery p95 was 63.93/109.41 ms after P1a versus 43.72/104.14 ms before; independent short runs have different tick phases, so this is not evidence that local latency improved. Neither run disconnected clients. These are homogeneous moving-ground workloads, not a bound for travel across systems, reconnect bursts or local ship replication. They exclude the initial snapshot and do not test WAN/proxy or real devices. Repeat longer runs for capacity decisions.

P1a's design keeps the names and **Go there** action, sends an on-demand exact position once when requested, and versions connection/coordinate compatibility. Stale browser versions must reload; old protocol clients can no longer join. P1b (#105) will reduce the remaining room fan-out for players beyond visual range and must account for body radius, re-entry and hysteresis. No cap increase yet.

## P1b · Places only for those in view (#105)

2026-12-31, 200 clients, 15 seconds, one run each, before and after on the same 4-core cloud machine (Node 22.24.0). The clients now name a radius of 6,371 km.

| Scenario | Before out MB/s | After | Before pose records | After | Before room tick p95 ms | After | Before CPU % | After |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Distributed | 0.427 | 0 | 90,000 | 0 | 2.17 | 0.12 | 5.3 | 3.3 |
| Hotspot | 3.207 | 3.207 | 670,800 | 670,800 | 4.42 | 5.63 | 7.2 | 8.2 |

Distributed visitors stand thousands of kilometres apart, so nobody needs to hear of anybody and nothing is sent. The hotspot is the opposite case: all 24 of a room stand within about 400 m, everybody sees everybody, and scoping saves nothing by design; comparing the pairs costs a little time. Real use lies between the two. The hotspot is therefore still the figure that limits capacity, and the caps (200 connections, 24 per world) stay. Differences of a few percent in CPU and of some ms in delivery time are within the noise of single runs. Not tested: WAN, proxy, real devices.
