// Orbit propagation and network snapshots.
//  - TLE satellites: SGP4 (satellite.js), as STK did in 2011.
//  - Random scenarios: Kepler elements with secular J2 perturbation (STK's "J2 Perturbation" propagator).
// Positions are ECI/TEME in km. Ground-station visibility uses elevation >= minElev (STK default: 0°, line of sight).
import { twoline2satrec, propagate, gstime, eciToEcf, geodeticToEcf, degreesToRadians } from 'satellite.js';
import { GROUND_STATIONS, START } from './scenarios.js';

export const RE = 6378.137;           // km, Earth equatorial radius (line-of-sight test)
const MU = 398600.4418, J2 = 1.08262668e-3;
const D = Math.PI / 180;

function keplerPropagator({ a, e, i, argp, raan, M }) {
  const inc = i * D, n0 = Math.sqrt(MU / (a * a * a)), p = a * (1 - e * e);
  const k = 1.5 * J2 * (RE / p) ** 2 * n0, ci = Math.cos(inc);
  const dRaan = -k * ci, dArgp = (k / 2) * (5 * ci * ci - 1), dM = n0 + (k / 2) * Math.sqrt(1 - e * e) * (3 * ci * ci - 1);
  return (tMs, out, o) => {
    const dt = (tMs - START) / 1000;
    const W = raan * D + dRaan * dt, w = argp * D + dArgp * dt;
    let Ma = (M * D + dM * dt) % (2 * Math.PI);
    let E = Ma;
    for (let it = 0; it < 8; it++) E -= (E - e * Math.sin(E) - Ma) / (1 - e * Math.cos(E));
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cW = Math.cos(W), sW = Math.sin(W), cw = Math.cos(w), sw = Math.sin(w), si = Math.sin(inc);
    out[o] = (cW * cw - sW * sw * ci) * xp + (-cW * sw - sW * cw * ci) * yp;
    out[o + 1] = (sW * cw + cW * sw * ci) * xp + (-sW * sw + cW * cw * ci) * yp;
    out[o + 2] = sw * si * xp + cw * si * yp;
  };
}

function tlePropagator(tle) {
  const rec = twoline2satrec(tle[0], tle[1]);
  return (tMs, out, o) => {
    const pv = propagate(rec, new Date(tMs));
    const p = pv && pv.position;
    if (!p) { out[o] = out[o + 1] = out[o + 2] = NaN; return; }
    out[o] = p.x; out[o + 1] = p.y; out[o + 2] = p.z;
  };
}

// Ground stations in ECF (km) with their local "up" unit vector
const GS_ECF = GROUND_STATIONS.map((s) => {
  const g = { latitude: degreesToRadians(s.lat), longitude: degreesToRadians(s.lon), height: 0 };
  const p = geodeticToEcf(g);
  const cl = Math.cos(g.latitude);
  return { ...s, x: p.x, y: p.y, z: p.z, up: [cl * Math.cos(g.longitude), cl * Math.sin(g.longitude), Math.sin(g.latitude)] };
});
export const groundStationsEcf = GS_ECF;

export class Constellation {
  constructor(scenario) {
    this.sats = scenario.sats;
    this.n = this.sats.length;
    this.prop = this.sats.map((s) => (s.tle ? tlePropagator(s.tle) : keplerPropagator(s.kepler)));
  }

  // ECI positions at time t (ms) into out (Float64Array 3n)
  positions(t, out = new Float64Array(3 * this.n)) {
    this.prop.forEach((f, i) => f(t, out, 3 * i));
    return out;
  }

  // ECI -> ECF for all satellites
  static toEcf(t, eci, out = new Float64Array(eci.length)) {
    const g = gstime(new Date(t)), c = Math.cos(g), s = Math.sin(g);
    for (let k = 0; k < eci.length; k += 3) {
      const x = eci[k], y = eci[k + 1];
      out[k] = c * x + s * y; out[k + 1] = -s * x + c * y; out[k + 2] = eci[k + 2];
    }
    return out;
  }

  // Full network snapshot at time t. minElev in degrees.
  snapshot(t, minElev = 0) {
    const n = this.n, eci = this.positions(t), ecf = Constellation.toEcf(t, eci);
    const dist = new Float64Array(n * n), los = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = Math.hypot(eci[3 * j] - eci[3 * i], eci[3 * j + 1] - eci[3 * i + 1], eci[3 * j + 2] - eci[3 * i + 2]);
        dist[i * n + j] = dist[j * n + i] = d;
        los[i * n + j] = los[j * n + i] = lineOfSight(eci, i, j) ? 1 : 0;
      }
    }
    const sinMin = Math.sin(minElev * D);
    // gs[i] = list of { s: station index, range: km } visible from satellite i
    const gs = Array.from({ length: n }, (_, i) => visibleStations(ecf, i, sinMin));
    return { t, n, eci, ecf, dist, los, gs };
  }
}

export function visibleStations(ecf, i, sinMin = 0) {
  const out = [];
  const x = ecf[3 * i], y = ecf[3 * i + 1], z = ecf[3 * i + 2];
  for (let s = 0; s < GS_ECF.length; s++) {
    const g = GS_ECF[s], dx = x - g.x, dy = y - g.y, dz = z - g.z, r = Math.hypot(dx, dy, dz);
    if ((dx * g.up[0] + dy * g.up[1] + dz * g.up[2]) / r >= sinMin) out.push({ s, range: r });
  }
  return out;
}

// Is the straight line between satellites i and j clear of the Earth?
export function lineOfSight(p, i, j) {
  const ax = p[3 * i], ay = p[3 * i + 1], az = p[3 * i + 2];
  const dx = p[3 * j] - ax, dy = p[3 * j + 1] - ay, dz = p[3 * j + 2] - az;
  const dd = dx * dx + dy * dy + dz * dz;
  if (dd === 0) return true;
  let u = -(ax * dx + ay * dy + az * dz) / dd;
  u = Math.max(0, Math.min(1, u));
  const cx = ax + u * dx, cy = ay + u * dy, cz = az + u * dz;
  return cx * cx + cy * cy + cz * cz > RE * RE;
}

// Adjacency for a link model: line of sight plus optional maximum range (km; null = unlimited, as in 2011)
export function adjacency(snap, maxRange) {
  const { n, dist, los } = snap, adj = new Uint8Array(n * n);
  for (let k = 0; k < n * n; k++) adj[k] = los[k] && (maxRange == null || dist[k] <= maxRange) ? 1 : 0;
  return adj;
}
