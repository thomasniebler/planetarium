// How the land of a real place is used, and what is planted there: vineyards, orchards, fields, meadows, woods; single trees, rows
// of trees and hedges. From OpenStreetMap by way of Overture Maps (tools/earth/build-land.py). Which way the rows run is worked out,
// not mapped: down the slope in a vineyard. All in metres east (x) and south (z) of the place's middle. No three.js.
export const LAND = { none: 0, wood: 1, meadow: 2, field: 3, vines: 4, orchard: 5, scrub: 6, lawn: 7, plots: 8, bare: 9 };
export const PLANT = { leafy: 0, needles: 1, fruit: 2, hedge: 3 };
// one number for each cell: the kind, the angle of the rows (from east towards south) and a number of the parcel's own, 0..1
export const kindOf = (v) => v & 15, turnOf = (v) => ((v >> 4) & 31) / 32 * Math.PI, diceOf = (v) => (v >> 9) / 128;

// runs of equal cells → the cells: four planes of bytes, how many (low, high) and what (low, high)
export function unrun(bytes, size) {
  const n = bytes.length / 4, out = new Uint16Array(size); let o = 0;
  for (let i = 0; i < n; i++) { const k = bytes[i] | (bytes[n + i] << 8), v = bytes[2 * n + i] | (bytes[3 * n + i] << 8); if (v) out.fill(v, o, o + k); o += k; }
  if (o !== size) throw new Error(`land: ${o} cells instead of ${size}`);
  return out;
}

const T = 250;           // m: the plants are kept by squares of this size
// place: as place.json has it; near, wide: the files, inflated; plants: [x, z, kind + 8 * height in m]
export function createLand(place, { near, wide, plants }) {
  const { land: i, near: { halfM: half }, wide: w } = place, a = unrun(near, i.nx * i.nx), b = wide && w && unrun(wide, i.wideNx * Math.round(w.nz * w.cellM / i.wideM)), bins = new Map(), X1 = w?.x0 + w?.nx * w?.cellM, Z1 = w?.z0 + w?.nz * w?.cellM;
  const [px, pz, pk] = plants, key = (x, z) => Math.floor(x / T) * 4096 + Math.floor(z / T);
  for (let k = 0; k < px.length; k++) { const g = key(px[k] * i.stepM + i.corner[0], pz[k] * i.stepM + i.corner[1]); if (!bins.has(g)) bins.set(g, []); bins.get(g).push(k); }
  const at = (x, z) => {
    if (Math.abs(x) < half && Math.abs(z) < half) return a[Math.floor((z + half) / i.cellM) * i.nx + Math.floor((x + half) / i.cellM)];
    return b && x >= w.x0 && x < X1 && z >= w.z0 && z < Z1 ? b[Math.floor((z - w.z0) / i.wideM) * i.wideNx + Math.floor((x - w.x0) / i.wideM)] : 0;
  };
  return {
    at,
    // the mapped trees and hedge plants of a rectangle: [{ x, z, kind, high: m or 0 }]
    plants(x0, z0, x1, z1) {
      const out = [];
      for (let p = Math.floor(x0 / T); p <= Math.floor(x1 / T); p++) for (let q = Math.floor(z0 / T); q <= Math.floor(z1 / T); q++) for (const k of bins.get(p * 4096 + q) ?? []) {
        const x = px[k] * i.stepM + i.corner[0], z = pz[k] * i.stepM + i.corner[1]; if (x >= x0 && x < x1 && z >= z0 && z < z1) out.push({ x, z, kind: pk[k] & 7, high: pk[k] >> 3 });
      }
      return out;
    },
    // Rows in the parcels of one kind: f(x, z, cos, sin, row, number in the row, the parcel's dice) for every point of its lattice in a
    // rectangle. The lattice goes on from one rectangle to the next. gap: metres between rows, step: along them
    rows(kind, x0, z0, x1, z1, gap, step, f) {
      const seen = new Set(); for (let x = x0 + 2; x < x1 + 5; x += 5) for (let z = z0 + 2; z < z1 + 5; z += 5) { const v = at(Math.min(x, x1 - 0.01), Math.min(z, z1 - 0.01)); if (kindOf(v) === kind) seen.add(v); }
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, r = Math.hypot(x1 - x0, z1 - z0) / 2;
      for (const v of seen) {
        const t = turnOf(v), c = Math.cos(t), s = Math.sin(t), u = mx * c + mz * s, w_ = -mx * s + mz * c;
        for (let m = Math.ceil((w_ - r) / gap); m * gap <= w_ + r; m++) for (let n = Math.ceil((u - r) / step); n * step <= u + r; n++) {
          const x = n * step * c - m * gap * s, z = n * step * s + m * gap * c; if (x >= x0 && x < x1 && z >= z0 && z < z1 && at(x, z) === v) f(x, z, c, s, m, n, diceOf(v), v);
        }
      }
    },
  };
}
