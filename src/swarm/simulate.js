// Runs every algorithm over a scenario and test period and computes the thesis' comparison criteria (section 4.4)
// plus two new ones: ground links used and a store-and-forward data model.
import { makeScenario, PERIODS, START, GROUND_STATIONS, GROUP_SIZE } from './scenarios.js';
import { Constellation, adjacency, lineOfSight, visibleStations } from './orbits.js';
import { ALGORITHMS, setStationGroups } from './algorithms.js';
import { rng } from '../galaxy/units.js';

setStationGroups(GROUND_STATIONS.map((s) => s.group), GROUP_SIZE);

const CONTACT_S = 600;     // assumed contact per pass and snapshot (thesis: 10 min)
const DOWNLINK = 1200;     // bit/s (UWE-1 FSK)
const PRED_SAMPLES = 24, PRED_STEP_MIN = 4; // contact-plan horizon for KP: 96 minutes

// Bandwidth a member gets inside a cluster of size s (eq. 4.7) and the snapshot throughput of a cluster (eq. 4.8)
export const memberBw = (s) => (s <= 2 ? 400 : s <= 8 ? 1200 / s : 150);
export const clusterTp = (s) => CONTACT_S * Math.min(DOWNLINK, s * memberBw(s)); // bit

export class SwarmSim {
  constructor({ scenario = 1, period = 'short', seed = 2011 } = {}) {
    this.scenario = makeScenario(scenario, seed);
    this.period = PERIODS[period];
    this.con = new Constellation(this.scenario);
    this.n = this.con.n;
    this.times = Array.from({ length: this.period.steps }, (_, k) => START + k * this.period.stepMin * 60000);
    this.snaps = this.times.map((t) => this.con.snapshot(t));
    this.predCache = new Map();
  }

  // Positions over the next 96 minutes after snapshot k (shared by both link models)
  predictedPositions(k) {
    if (!this.predCache.has(k)) {
      const t0 = this.times[k], list = [];
      for (let s = 0; s < PRED_SAMPLES; s++) {
        const t = t0 + s * PRED_STEP_MIN * 60000, eci = this.con.positions(t);
        list.push({ eci, ecf: Constellation.toEcf(t, eci) });
      }
      this.predCache.set(k, list);
    }
    return this.predCache.get(k);
  }

  plan(k, maxRange) {
    const n = this.n, P = this.predictedPositions(k), H = P.length;
    const gsSoon = new Float64Array(n), life = new Int32Array(n * n), alive = new Uint8Array(n * n).fill(1);
    for (let s = 0; s < H; s++) {
      const { eci, ecf } = P[s];
      for (let i = 0; i < n; i++) if (visibleStations(ecf, i).length) gsSoon[i] += 1;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        if (!alive[i * n + j]) continue;
        const d = Math.hypot(eci[3 * j] - eci[3 * i], eci[3 * j + 1] - eci[3 * i + 1], eci[3 * j + 2] - eci[3 * i + 2]);
        if (lineOfSight(eci, i, j) && (maxRange == null || d <= maxRange)) { life[i * n + j]++; life[j * n + i]++; }
        else alive[i * n + j] = 0;
      }
    }
    return { gsSoon, life, H };
  }

  // Run all algorithms for one link model. maxRange: km or null (line of sight only, as in 2011).
  run({ maxRange = null, nhClusters = 5, genRate = 5, seed = 7 } = {}) {
    const n = this.n, steps = this.times.length, dt = this.period.stepMin * 60;
    const adjs = this.snaps.map((s) => adjacency(s, maxRange));
    const results = {};
    for (const [key, Algo] of Object.entries(ALGORITHMS)) {
      const algo = new Algo(n, { clusters: nhClusters });
      const rand = rng(seed);
      const m = emptyMetrics(steps);
      const heads = [];
      let prevHeads = null, recl = 0, reass = 0, tpCum = 0;
      const lastHead = new Int32Array(n).fill(-1);
      const buf = new Float64Array(n);
      let delivered = 0, sessions = 0;
      for (let k = 0; k < steps; k++) {
        const snap = this.snaps[k], adj = adjs[k];
        const out = algo.step({ snap, adj, n, k, rand, predict: (kk) => this.plan(kk, maxRange) }) || {};
        const head = algo.head.slice();
        heads.push(head);

        // reclustering: explicit (PMW) or "the set of heads changed" (all others, section 4.4.3)
        const hs = [];
        for (let i = 0; i < n; i++) if (head[i] === i) hs.push(i);
        let re = false;
        if (k > 0) re = out.ownRecluster ? !!out.reclustered : !sameSet(hs, prevHeads);
        if (re) recl++;
        for (let i = 0; i < n; i++) {
          if (head[i] < 0) continue;
          if (!re && k > 0 && lastHead[i] >= 0 && head[i] !== lastHead[i]) reass++;
          lastHead[i] = head[i];
        }
        prevHeads = hs;

        // cluster sizes
        const size = new Map();
        for (let i = 0; i < n; i++) if (head[i] >= 0) size.set(head[i], (size.get(head[i]) || 0) + 1);
        const sizes = [...size.values()];
        const mu = sizes.length ? sizes.reduce((a, b) => a + b, 0) / sizes.length : 0;
        const sd = sizes.length ? Math.sqrt(Math.max(0, sizes.reduce((a, b) => a + b * b, 0) / sizes.length - mu * mu)) : 0;

        // heads over each ground-station group, throughput (eq. 4.4–4.11), ground links
        const over = [0, 0, 0];
        let tp = 0, links = 0;
        for (const [h, s] of size) {
          const vis = snap.gs[h];
          if (!vis.length) continue;
          links++;
          tp += clusterTp(s);
          const groups = new Set(vis.map((g) => GROUND_STATIONS[g.s].group));
          for (const g of groups) over[g]++;
        }
        tpCum += tp;

        // store-and-forward (new): every satellite produces genRate bit/s; members pass their buffer to the head
        // whenever the link exists (inter-satellite links are cheap); a head with a ground station in view
        // downlinks up to 1200 bit/s for at most 10 minutes per snapshot
        for (let i = 0; i < n; i++) buf[i] += genRate * dt;
        for (let i = 0; i < n; i++) {
          const h = head[i];
          if (h >= 0 && h !== i && adj[i * n + h]) {
            const move = Math.min(buf[i], memberBw(size.get(h)) * dt);
            buf[i] -= move; buf[h] += move;
          }
        }
        for (const h of size.keys()) {
          if (!snap.gs[h].length || buf[h] <= 0) continue;
          const down = Math.min(buf[h], DOWNLINK * Math.min(dt, CONTACT_S));
          buf[h] -= down; delivered += down; sessions++;
        }

        m.clusters[k] = sizes.length;
        m.unassigned[k] = n - sizes.reduce((a, b) => a + b, 0);
        m.meanSize[k] = mu; m.sdSize[k] = sd;
        for (let g = 0; g < 3; g++) m.facs[g][k] = Math.abs(GROUP_SIZE[g] - over[g]);
        m.recl[k] = recl; m.reass[k] = reass;
        m.tp[k] = tp / 1000; m.tpCum[k] = tpCum / 1000; m.tpMean[k] = tpCum / 1000 / (k + 1);
        m.links[k] = links;
        m.delivered[k] = delivered / 1000; m.sessions[k] = sessions;
        m.backlog[k] = buf.reduce((a, b) => a + b, 0) / 1000;
      }
      results[key] = { label: Algo.label, heads, metrics: m };
    }
    return results;
  }
}

function emptyMetrics(steps) {
  const f = () => new Float64Array(steps);
  return {
    clusters: f(), unassigned: f(), meanSize: f(), sdSize: f(), facs: [f(), f(), f()], recl: f(), reass: f(),
    tp: f(), tpCum: f(), tpMean: f(), links: f(), delivered: f(), sessions: f(), backlog: f(),
  };
}

function sameSet(a, b) {
  if (!b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// One-line summary per algorithm (end of the period)
export function summarize(results) {
  return Object.entries(results).map(([key, r]) => {
    const m = r.metrics, last = m.tp.length - 1;
    const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
    return {
      key, label: r.label,
      clusters: mean(m.clusters), meanSize: mean(m.meanSize), sdSize: mean(m.sdSize),
      facs: mean(m.facs[0]) + mean(m.facs[1]) + mean(m.facs[2]),
      recl: m.recl[last], reass: m.reass[last],
      tpMean: m.tpMean[last], tpCum: m.tpCum[last],
      links: mean(m.links), delivered: m.delivered[last], sessions: m.sessions[last],
      perSession: m.sessions[last] ? m.delivered[last] / m.sessions[last] : 0,
      unassigned: mean(m.unassigned),
    };
  });
}
