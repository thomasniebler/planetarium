// Clustering algorithms, implemented as described in chapter 5.3 of the thesis (with its adaptations to satellite
// networks), plus two references that were not in the thesis:
//   WCA  – Weighted Clustering Algorithm (Chatterjee et al.), adapted: ground-station distance instead of mobility
//   BC   – Bandyopadhyay & Coyle energy-efficient hierarchical clustering, with dynamic cluster-size parameter P
//   PMW  – robust clustering with power/mobility weights and a tolerant maintenance phase
//   NH   – the thesis' own "Nearest Heuristic": nearest N/n satellites per cluster head, cluster size capped
//   KP   – (new) contact-plan aware: orbits are predictable, so pick heads with upcoming ground passes and members
//          whose links to the head will last; cluster size capped like NH
//   NONE – (new baseline) no clustering, every satellite talks to the ground itself
//
// Every algorithm keeps head[i] = index of i's cluster head (i itself for heads, -1 = not in any cluster).
// step(ctx) gets ctx = { snap, adj, n, k (step index), rand, predict? } and returns { reclustered?: bool }.

const DEF_WEIGHTS = { c1: 0.3, c2: 0.05, c3: 0.2, c4: 0.45 };

const nbrs = (adj, n, i) => { const out = []; for (let j = 0; j < n; j++) if (j !== i && adj[i * n + j]) out.push(j); return out; };
const sees = (snap, i) => snap.gs[i].length > 0;

class Base {
  constructor(n) { this.n = n; this.head = new Int32Array(n).fill(-1); }
  isHead(i) { return this.head[i] === i; }
  heads() { const h = []; for (let i = 0; i < this.n; i++) if (this.head[i] === i) h.push(i); return h; }
  members(h) { const m = []; for (let i = 0; i < this.n; i++) if (this.head[i] === h && i !== h) m.push(i); return m; }
  size(h) { let s = 0; for (let i = 0; i < this.n; i++) if (this.head[i] === h) s++; return s; }
}

// ---------------------------------------------------------------------------------------------------------
export class WCA extends Base {
  static label = 'WCA';
  constructor(n) { super(n); this.timeAsHead = new Float64Array(n); this.w = new Float64Array(n); }

  weights({ snap, adj, n }) {
    for (let v = 0; v < n; v++) {
      const nb = nbrs(adj, n, v), deg = nb.length, k = snap.gs[v].length;
      const delta = k > 0 ? Math.floor(deg / k) : Math.floor(deg / 3);
      const dd = Math.abs(deg - delta), dNew = dd * dd * Math.exp(dd - 2);
      // Distances in units of 1000 km (the thesis says "kilometres"; taken literally, the 100-penalty for
      // "no ground station" would be smaller than any real station distance, which contradicts its stated intent)
      let D = 0; for (const j of nb) D += snap.dist[v * n + j] / 1000;
      const F = k > 0 ? Math.min(...snap.gs[v].map((g) => g.range)) / 1000 : 100;
      this.w[v] = DEF_WEIGHTS.c1 * dNew + DEF_WEIGHTS.c2 * D + DEF_WEIGHTS.c3 * F + DEF_WEIGHTS.c4 * this.timeAsHead[v];
    }
  }

  setup(ctx) {
    const { adj, n } = ctx;
    this.head.fill(-1);
    const order = [...Array(n).keys()].sort((a, b) => this.w[a] - this.w[b]);
    for (const v of order) {
      if (this.head[v] !== -1) continue;
      this.head[v] = v;
      for (const j of nbrs(adj, n, v)) if (this.head[j] === -1) this.head[j] = v;
    }
  }

  step(ctx) {
    this.weights(ctx);
    const { adj, n } = ctx;
    let re = ctx.k === 0;
    if (!re) {
      // maintenance: a member that lost its head joins another neighbouring head, otherwise recluster
      for (let i = 0; i < n && !re; i++) {
        const h = this.head[i];
        if (h === i || adj[i * n + h]) continue;
        const cand = nbrs(adj, n, i).filter((j) => this.isHead(j)).sort((a, b) => this.w[a] - this.w[b]);
        if (cand.length) this.head[i] = cand[0]; else re = true;
      }
    }
    if (re) this.setup(ctx);
    for (const h of this.heads()) this.timeAsHead[h] += 1;
    return {};
  }
}

// ---------------------------------------------------------------------------------------------------------
export class BC extends Base {
  static label = 'BC';

  probability(ctx, v) {
    const { snap, n } = ctx;
    if (!sees(snap, v)) return 1 / Math.max(8, n / 2);
    // P = (satellites over this ground-station group) / (stations in the group)
    const groups = new Set(snap.gs[v].map((g) => GS_GROUP[g.s]));
    let best = Infinity;
    for (const g of groups) {
      let over = 0;
      for (let i = 0; i < n; i++) if (snap.gs[i].some((x) => GS_GROUP[x.s] === g)) over++;
      best = Math.min(best, over / GROUP_SIZE[g]);
    }
    return 1 / Math.max(1, best);
  }

  setup(ctx) {
    const { adj, n, snap, rand } = ctx;
    this.head.fill(-1);
    for (let v = 0; v < n; v++) if (rand() < this.probability(ctx, v)) this.head[v] = v; // volunteers
    // second pass: join the nearest neighbouring head, or become a "forced" head
    for (let v = 0; v < n; v++) {
      if (this.head[v] === v) continue;
      let best = -1, bd = Infinity;
      for (const j of nbrs(adj, n, v)) if (this.head[j] === j && snap.dist[v * n + j] < bd) { bd = snap.dist[v * n + j]; best = j; }
      this.head[v] = best >= 0 ? best : v;
    }
  }

  step(ctx) {
    const { adj, n, snap } = ctx;
    let re = ctx.k === 0;
    if (!re) {
      const lost = [];
      for (let i = 0; i < n; i++) { const h = this.head[i]; if (h !== i && !adj[i * n + h]) lost.push(i); }
      for (const i of lost) {
        let best = -1, bd = Infinity;
        for (const j of nbrs(adj, n, i)) if (this.head[j] === j && snap.dist[i * n + j] < bd) { bd = snap.dist[i * n + j]; best = j; }
        if (best >= 0) this.head[i] = best; else { re = true; break; }
      }
    }
    if (re) this.setup(ctx);
    return {};
  }
}

// ---------------------------------------------------------------------------------------------------------
// Energy model (hypothetical, from the thesis): 10 units at start, member 0.05/round, head 0.15 + 0.05 k,
// reclustering 0.1 for everybody, no head below 1.5 units, dead at 0.
export class PMW extends Base {
  static label = 'PMW';
  constructor(n) {
    super(n);
    this.E = new Float64Array(n).fill(10); this.Eprev = new Float64Array(n).fill(10);
    this.W = new Float64Array(n); this.wait = new Int32Array(n); this.prevDist = null;
    this.conflict = new Map(); // "a,b" -> rounds two heads have been neighbours
  }
  alive(i) { return this.E[i] > 0; }
  canLead(i) { return this.E[i] >= 1.5; }

  weights({ snap, adj, n }) {
    for (let j = 0; j < n; j++) {
      const RP = this.E[j] / 10, PDR = Math.max(0, (this.Eprev[j] - this.E[j]) / 10);
      let s = 0, c = 0;
      if (this.prevDist) for (const i of nbrs(adj, n, j)) {
        const d0 = this.prevDist[i * n + j];
        if (d0 > 0) { const rm = snap.dist[i * n + j] / d0; s += (rm - 1) ** 2; c++; }
      }
      const MP = c ? Math.sqrt(s / c) : 0;
      this.W[j] = 0.3 * Math.exp(-MP) + 0.4 * RP + 0.3 * Math.exp(-PDR);
    }
  }

  bestHeadNear(adj, n, i) {
    let best = -1;
    for (const j of nbrs(adj, n, i)) if (this.head[j] === j && this.alive(j) && (best < 0 || this.W[j] > this.W[best])) best = j;
    return best;
  }

  setup({ adj, n }) {
    this.head.fill(-1); this.wait.fill(0); this.conflict.clear();
    const order = [...Array(n).keys()].filter((i) => this.alive(i)).sort((a, b) => this.W[b] - this.W[a]);
    for (const v of order) {
      if (!this.canLead(v)) continue;
      if (nbrs(adj, n, v).some((j) => this.head[j] === j)) continue;
      this.head[v] = v;
    }
    for (const v of order) if (this.head[v] !== v) this.head[v] = this.bestHeadNear(adj, n, v);
    for (let i = 0; i < n; i++) if (this.alive(i)) this.E[i] -= 0.1;
  }

  step(ctx) {
    const { adj, n, snap } = ctx;
    this.weights(ctx);
    let re = false;
    if (ctx.k === 0) this.setup(ctx);
    else {
      // heads that ran out of energy step down
      for (let h = 0; h < n; h++) if (this.head[h] === h && !this.canLead(h)) this.head[h] = -1;
      // members that lost their head: look for another one right away, otherwise wait up to 3 rounds
      for (let i = 0; i < n && !re; i++) {
        if (!this.alive(i)) { this.head[i] = -1; continue; }
        const h = this.head[i];
        if (h === i) continue;
        if (h >= 0 && this.head[h] === h && adj[i * n + h]) { this.wait[i] = 0; continue; }
        const b = this.bestHeadNear(adj, n, i);
        if (b >= 0) { this.head[i] = b; this.wait[i] = 0; continue; }
        this.head[i] = -1;
        if (++this.wait[i] > 3) {
          if (this.canLead(i)) { this.head[i] = i; this.wait[i] = 0; } else re = true;
        }
      }
      // two heads in contact for more than 3 rounds: the weaker one joins the stronger
      if (!re) {
        const hs = this.heads(), seen = new Set();
        for (let a = 0; a < hs.length; a++) for (let b = a + 1; b < hs.length; b++) {
          const x = hs[a], y = hs[b];
          if (!adj[x * n + y]) continue;
          const key = `${x},${y}`; seen.add(key);
          const c = (this.conflict.get(key) || 0) + 1;
          this.conflict.set(key, c);
          if (c > 3 && this.head[x] === x && this.head[y] === y) {
            const [lo, hi] = this.W[x] < this.W[y] ? [x, y] : [y, x];
            const orphans = this.members(lo);
            this.head[lo] = hi;
            for (const m of orphans) {
              const b2 = this.bestHeadNear(adj, n, m);
              if (b2 >= 0) this.head[m] = b2;
              else if (this.canLead(m)) this.head[m] = m;
              else this.head[m] = -1;
            }
            if (orphans.some((m) => this.head[m] === -1)) re = true;
          }
        }
        for (const key of [...this.conflict.keys()]) if (!seen.has(key)) this.conflict.delete(key);
      }
      if (re) this.setup(ctx);
    }
    // energy bookkeeping for this round
    this.Eprev.set(this.E);
    const cost = Array.from({ length: n }, (_, i) => (this.head[i] === i ? 0.15 + 0.05 * this.members(i).length : 0.05));
    for (let i = 0; i < n; i++) {
      if (!this.alive(i)) continue;
      this.E[i] -= cost[i];
      if (this.E[i] <= 0) { this.E[i] = 0; this.head[i] = -1; }
    }
    // members of a head that just died are without a cluster from now on (they look for a new head next round)
    for (let i = 0; i < n; i++) { const h = this.head[i]; if (h >= 0 && this.head[h] !== h) this.head[i] = -1; }
    this.prevDist = snap.dist.slice();
    return { reclustered: ctx.k > 0 && re, ownRecluster: true };
  }
}

// ---------------------------------------------------------------------------------------------------------
// Capacity-limited assignment shared by NH and KP: members are added to heads in order of preference, a full
// head (cap satellites including itself) refuses further members; if every reachable head is full, the
// satellite is added to its first choice anyway ("override").
function assignCapped(self, order, choices, cap) {
  const load = new Map(self.heads().map((h) => [h, self.size(h)]));
  for (const i of order) {
    const c = choices(i);
    if (!c.length) continue;
    const pick = c.find((h) => load.get(h) < cap) ?? c[0];
    self.head[i] = pick; load.set(pick, load.get(pick) + 1);
  }
}

export class NH extends Base {
  static label = 'NH';
  constructor(n, { clusters = 5 } = {}) { super(n); this.nClusters = clusters; this.cap = Math.max(1, Math.ceil(n / clusters)); }

  setup({ adj, n, snap, rand }) {
    this.head.fill(-1);
    const fc = new Uint8Array(n);
    const per = this.cap - 1; // nearest satellites marked "first choice" per head
    for (;;) {
      const free = [];
      for (let i = 0; i < n; i++) if (this.head[i] !== i && !fc[i]) free.push(i);
      if (!free.length) break;
      const withGs = free.filter((i) => sees(snap, i));
      const pool = withGs.length ? withGs : free;
      const h = pool[Math.floor(rand() * pool.length)];
      this.head[h] = h;
      const nb = nbrs(adj, n, h).filter((j) => this.head[j] !== j).sort((a, b) => snap.dist[h * n + a] - snap.dist[h * n + b]);
      for (const j of nb.slice(0, per)) fc[j] = 1;
    }
    const near = (i) => nbrs(adj, n, i).filter((j) => this.head[j] === j).sort((a, b) => snap.dist[i * n + a] - snap.dist[i * n + b]);
    const rest = [];
    for (let i = 0; i < n; i++) if (this.head[i] !== i) rest.push(i);
    rest.sort((a, b) => (snap.dist[a * n + (near(a)[0] ?? a)] || 0) - (snap.dist[b * n + (near(b)[0] ?? b)] || 0));
    assignCapped(this, rest, near, this.cap);
    for (const i of rest) if (this.head[i] === -1) this.head[i] = i; // isolated: own cluster
  }

  step(ctx) {
    const { adj, n, snap } = ctx;
    let re = ctx.k === 0;
    if (!re) {
      const lost = [];
      for (let i = 0; i < n; i++) { const h = this.head[i]; if (h !== i && !adj[i * n + h]) { lost.push(i); this.head[i] = -1; } }
      const near = (i) => nbrs(adj, n, i).filter((j) => this.head[j] === j).sort((a, b) => snap.dist[i * n + a] - snap.dist[i * n + b]);
      if (lost.some((i) => !near(i).length)) re = true;
      else assignCapped(this, lost, near, this.cap);
    }
    if (re) this.setup(ctx);
    return {};
  }
}

// ---------------------------------------------------------------------------------------------------------
// Contact-plan aware clustering (new). ctx.predict(k) returns, for the next H samples, per-satellite ground
// visibility and pairwise adjacency, computed from the (deterministic) orbits – the idea the thesis' outlook
// describes with a ground-station network that lets satellites "know whom they will meet soon".
export class KP extends Base {
  static label = 'KP';
  constructor(n, { clusters = 5 } = {}) { super(n); this.cap = Math.max(1, Math.ceil(n / clusters)); }

  setup(ctx, plan) {
    const { adj, n } = ctx;
    const { gsSoon, life, H } = plan;
    this.head.fill(-1);
    const free = new Set([...Array(n).keys()]);
    while (free.size) {
      let best = -1, bs = -Infinity;
      for (const c of free) {
        const nb = nbrs(adj, n, c).filter((j) => free.has(j));
        const stable = nb.filter((j) => life[c * n + j] >= H / 2).length;
        const s = gsSoon[c] / H + 0.6 * Math.min(stable, this.cap - 1) / Math.max(1, this.cap - 1);
        if (s > bs) { bs = s; best = c; }
      }
      this.head[best] = best; free.delete(best);
      const take = nbrs(adj, n, best).filter((j) => free.has(j))
        .sort((a, b) => life[best * n + b] - life[best * n + a] || ctx.snap.dist[best * n + a] - ctx.snap.dist[best * n + b])
        .slice(0, this.cap - 1);
      for (const j of take) { this.head[j] = best; free.delete(j); }
    }
    // merge small clusters into neighbouring heads with room and longer-lasting links
    for (const h of this.heads()) {
      if (this.size(h) > 1) continue;
      const cand = nbrs(adj, n, h).filter((j) => this.isHead(j) && this.size(j) < this.cap).sort((a, b) => life[h * n + b] - life[h * n + a]);
      if (cand.length && life[h * n + cand[0]] >= 2 && plan.gsSoon[h] <= plan.gsSoon[cand[0]]) this.head[h] = cand[0];
    }
  }

  step(ctx) {
    const { adj, n } = ctx;
    const plan = ctx.predict(ctx.k);
    let re = ctx.k === 0;
    if (!re) {
      const lost = [];
      for (let i = 0; i < n; i++) { const h = this.head[i]; if (h !== i && !adj[i * n + h]) { lost.push(i); this.head[i] = -1; } }
      const near = (i) => nbrs(adj, n, i).filter((j) => this.head[j] === j).sort((a, b) => plan.life[i * n + b] - plan.life[i * n + a]);
      if (lost.some((i) => !near(i).length)) re = true;
      else assignCapped(this, lost, near, this.cap);
    }
    if (re) this.setup(ctx, plan);
    return {};
  }
}

// ---------------------------------------------------------------------------------------------------------
export class NONE extends Base {
  static label = 'No clustering';
  step() { for (let i = 0; i < this.n; i++) this.head[i] = i; return {}; }
}

export const ALGORITHMS = { NH, BC, WCA, PMW, KP, NONE };

// ground-station group lookup (set by the simulation module)
let GS_GROUP = [], GROUP_SIZE = [];
export function setStationGroups(groups, sizes) { GS_GROUP = groups; GROUP_SIZE = sizes; }
