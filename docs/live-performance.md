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
