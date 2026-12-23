// The ground of a whole planet: a height for every place on the globe, always the same one, no matter from where or how
// one gets there. Large shapes come from the planet's own map (the one its globe is painted with, or on the Earth the
// measured one), in the form of tiles read off it (src/solar/globemap.js). Everything smaller is made up to suit, in the
// flat coordinates of the six faces of a cube round the planet; where two faces meet, both are blended.
//
// height(u, cell): u is a place (frame.js); cell the spacing (m) of the grid the answer is for. Shapes too small for the
// grid are left out, so the ground can be drawn from orbit down to one's boots without flickering.
// No three.js in here: it runs in a worker as well.
import { noise, hash, smooth } from './noise.js';
import { mountains, rangesOf, snowLine, SNOW } from './mountains.js';
import { FACES, faceOf, onFace } from './frame.js';
import { createBoroughs } from './boroughs.js';

const Q = Math.PI / 4;
const SKIRT = 150;          // m, how far a small island's slope reaches out under water
export const TILES = 8;                                                   // fine map tiles along a cube face
// height of one unit of the map's relief, m (chosen, not measured: gentle enough to walk, steep enough to see)
export const reliefM = (radiusM) => Math.min(20000, 0.012 * radiusM);

// how many of `oct` octaves are still larger than two cells; the first one is `size` metres wide
const octaves = (size, cell, oct) => (cell <= 0 ? oct : Math.max(0, Math.min(oct, Math.floor(Math.log2(size / (2 * cell))) + 1)));
function fbm(x, z, s, oct, size, cell) {
  const n = octaves(size, cell, oct); let sum = 0, amp = 0.5;
  for (let i = 0; i < n; i++) { sum += amp * noise(x, z, s + i * 101); amp *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; }
  return sum / (1 - 0.5 ** oct);
}
function ridged(x, z, s, oct, size, cell) {
  const n = octaves(size, cell, oct); let sum = 0, amp = 0.5;
  for (let i = 0; i < n; i++) { const v = 1 - Math.abs(noise(x, z, s + i * 131)); sum += amp * v * v; amp *= 0.5; x = x * 2.1 + 3.3; z = z * 2.1 + 5.9; }
  return (sum + (0.5 ** n - 0.5 ** oct) * 0.55) / (1 - 0.5 ** oct);       // (what is left out counts with its average)
}
// Mountains with the look of running water: finer octaves are damped wherever the coarser ones are already steep (after
// I. Quilez), which leaves smooth valley floors and sharp, branching crests. In [0, 1].
function eroded(x, z, s, oct, size, cell) {
  const n = octaves(size, cell, oct); let sum = 0, amp = 0.5, dx = 0, dz = 0;
  for (let i = 0; i < n; i++) {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, si = s + i * 73;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const du = 30 * fx * fx * (fx - 1) * (fx - 1), dv = 30 * fz * fz * (fz - 1) * (fz - 1);
    const a = hash(xi, zi, si), b = hash(xi + 1, zi, si) - a, c = hash(xi, zi + 1, si) - a, d = hash(xi + 1, zi + 1, si) - a - b - c;
    dx += du * (b + d * v); dz += dv * (c + d * u);
    sum += amp * (a + b * u + c * v + d * u * v) / (1 + dx * dx + dz * dz);
    amp *= 0.5;
    const nx = 1.6 * x - 1.2 * z + 5.3; z = 1.2 * x + 1.6 * z - 8.1; x = nx;      // turned by 37 degrees and doubled
  }
  const rest = (0.5 ** n - 0.5 ** oct) * 0.5 / (1 + dx * dx + dz * dz);
  return Math.min(1, (sum + (n ? rest * 0.6 : rest * 0.55)) * 1.45);
}
// bowls with raised rims, one in some of the squares of side S; deep: 1 = as a fresh small crater
function craters(x, z, s, S, dens, cell, deep = 1) {
  const seen = cell <= 0 ? 1 : smooth(0.09, 0.045, cell / S); if (seen <= 0) return 0;
  const cx = Math.floor(x / S), cz = Math.floor(z / S); let h = 0;
  for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
    if (hash(i, j, s) > dens) continue;
    const r = S * (0.12 + 0.33 * hash(i, j, s + 37) ** 1.5), dx = x - (i + hash(i, j, s + 11)) * S, dz = z - (j + hash(i, j, s + 23)) * S, q2 = (dx * dx + dz * dz) / (r * r);
    if (q2 > 4) continue;
    const q = Math.sqrt(q2);
    h += (q < 1 ? 0.22 * r * Math.max(q2 - 1, -0.86) : 0) + 0.06 * r * Math.exp(-(q - 1) * (q - 1) * 9);
  }
  return h * seen * deep;
}

// The small shapes of each kind of ground in flat metres. e: { cell, heat, rugged (0..1), inland (0 at the shore .. 1), scale }
const GROUND = {
  rock(x, z, s, e) {
    const c = e.cell, hills = smooth(0.02, 0.5, noise(x / 26000, z / 26000, s + 61));
    return 5 * fbm(x / 160, z / 160, s, 4, 160, c) + 30 * e.scale * fbm(x / 1500, z / 1500, s + 7, 3, 1500, c)
      + craters(x, z, s + 5, 34000, 0.5, c, 0.45 * e.scale) + craters(x, z, s + 8, 12000, 0.5, c, 0.6 * e.scale) + craters(x, z, s + 6, 5200, 0.5, c, 0.7 * e.scale)
      + craters(x, z, s + 9, 1900, 0.45, c, 0.8 * e.scale)
      + craters(x, z, s, 700, 0.4, c) + craters(x, z, s + 1, 170, 0.5, c) + craters(x, z, s + 2, 45, 0.55, c) + craters(x, z, s + 4, 14, 0.4, c)
      + (hills > 0 ? hills * 900 * e.scale * eroded(x / 5200, z / 5200, s + 3, 6, 5200, c) : 0);
  },
  desert(x, z, s, e) {
    const c = e.cell; let h = 10 * fbm(x / 500, z / 500, s, 4, 500, c) + 35 * fbm(x / 2500, z / 2500, s + 2, 3, 2500, c) + craters(x, z, s + 3, 650, 0.12, c) + craters(x, z, s + 4, 9000, 0.22, c, 0.5) + craters(x, z, s + 8, 31000, 0.3, c, 0.35) + craters(x, z, s + 6, 2700, 0.2, c, 0.6)
      + 900 * e.scale * (fbm(x / 60000, z / 60000, s + 21, 3, 60000, c) - 0.1);
    if (c < 16) {   // transverse dunes: gentle windward slope, steep slip face, crests meandering with noise
      const mask = smooth(-0.15, 0.35, fbm(x / 650, z / 650, s + 9, 3, 650, 0)) * smooth(16, 6, c);
      if (mask > 0) {
        const a = hash(1, 2, s) * Math.PI * 2, d = (x * Math.cos(a) + z * Math.sin(a)) / 48 + 1.4 * fbm(x / 260, z / 260, s + 5, 3, 260, 0), f = d - Math.floor(d);
        const saw = f < 0.72 ? f / 0.72 : (1 - f) / 0.28; h += 4.5 * mask * saw * saw * (3 - 2 * saw);
      }
    }
    // hills cut by old channels, and tablelands whose edges drop in steps
    const hills = smooth(-0.12, 0.4, noise(x / 17000, z / 17000, s + 61)) * (0.4 + 0.6 * e.inland), mesa = smooth(0.35, 0.5, fbm(x / 2600, z / 2600, s + 13, 3, 2600, c)) * hills;
    return h + (hills > 0 ? hills * (420 + 900 * e.rugged) * eroded(x / 3600, z / 3600, s + 17, 7, 3600, c) : 0) + mesa * (230 + (c < 8 ? 16 * Math.sin(260 * mesa / 14) : 0));
  },
  ice(x, z, s, e) {
    const c = e.cell, hills = smooth(-0.1, 0.4, noise(x / 15000, z / 15000, s + 61));
    let h = 1.2 * fbm(x / 110, z / 110, s, 3, 110, c) + 7 * fbm(x / 800, z / 800, s + 1, 3, 800, c);
    if (hills > 0) { const m = 0.55 * ridged(x / 1100, z / 1100, s + 3, 4, 1100, c) + 0.6 * eroded(x / 2300, z / 2300, s + 6, 6, 2300, c); h += hills * (e.sheet ? 90 : 520) * e.scale * m * m; }   // an ice cap is a sheet, not a mountain range
    return h;
  },
  lava(x, z, s, e) {
    const c = e.cell;
    return 3.5 * fbm(x / 55, z / 55, s, 4, 55, c) + 16 * fbm(x / 400, z / 400, s + 1, 3, 400, c) - (c < 20 ? 3 * channel(x, z, s, e.heat) : 0) + cone(x, z, s).h;
  },
  ocean(x, z, s, e) {   // the sea floor, and an island here and there
    const S = 9000, i = Math.floor(x / S), j = Math.floor(z / S); let far = 0;
    if (hash(i, j, s + 5) < 0.3) {
      const rad = 260 + 900 * hash(i, j, s + 6) ** 2, px = (i + 0.2 + 0.6 * hash(i, j, s + 7)) * S, pz = (j + 0.2 + 0.6 * hash(i, j, s + 8)) * S, d = Math.hypot(x - px, z - pz) * (1 + 0.35 * fbm(x / 420, z / 420, s + 8, 3, 420, e.cell));
      const t = Math.max(0, 1 - d / rad); far = 32 * smooth(0, 0.12, t) + rad * 0.16 * t * t * (1 + 0.5 * fbm(x / 90, z / 90, s + 9, 3, 90, e.cell));
    }
    return -30 + far;
  },
  terran(x, z, s, e) {
    const c = e.cell, small = 2.5 * fbm(x / 80, z / 80, s, 3, 80, c), hills = 20 * fbm(x / 450, z / 450, s + 2, 4, 450, c) + 55 * fbm(x / 2200, z / 2200, s + 4, 3, 2200, c);
    const up = smooth(-0.25, 0.45, noise(x / 21000, z / 21000, s + 61)), high = (60 + 420 * up + 500 * e.rugged) * e.inland;
    const m = high > 1 ? eroded(x / 5200, z / 5200, s + 3, 8, 5200, c) : 0;
    return small + hills * (0.12 + 0.88 * e.inland) + high * m * Math.sqrt(m);
  },
};
function channel(x, z, s, heat) {
  const wide = 0.5 + 2 * heat, w = 0.9 * fbm(x / 900, z / 900, s + 30, 2, 900, 0);          // more rivers where the map glows
  return 1 - smooth(0.015 * wide, 0.07 * wide, Math.abs(fbm(x / 420 + w, z / 420 - w, s + 21, 3, 420, 0)));
}
const CONE = 11000;
function cone(x, z, s) {   // volcanoes, with a lake of lava in the crater
  let h = 0, lake = 0; const i = Math.floor(x / CONE), j = Math.floor(z / CONE);
  if (hash(i, j, s + 51) < 0.6) {
    const r = 1800 + 1700 * hash(i, j, s + 52), d = Math.hypot(x - (i + 0.33 + 0.34 * hash(i, j, s + 53)) * CONE, z - (j + 0.33 + 0.34 * hash(i, j, s + 54)) * CONE);
    h = r * 0.32 * Math.max(0, 1 - d / r) ** 1.7;
    if (d < 260) { h -= (1 - d / 260) * 140; lake = smooth(240, 150, d); }
  }
  return { h, lake };
}

// ---- the map -----------------------------------------------------------------------------------------------------------
const CR = (t, w) => { w[0] = ((2 - t) * t - 1) * t / 2; w[1] = ((3 * t - 5) * t * t + 2) / 2; w[2] = ((4 - 3 * t) * t + 1) * t / 2; w[3] = ((t - 1) * t * t) / 2; };
const wu = [0, 0, 0, 0], wv = [0, 0, 0, 0];
// a grid of the map: n x n values, row 0 in the south, over (x0 .. x0 + w, y0 .. y0 + w) of the face
function gridHeight(g, a, x, y) {
  const n = g.n, fx = Math.min(n - 2.001, Math.max(1, (x - g.x0) / g.w * n - 0.5)), fy = Math.min(n - 2.001, Math.max(1, (y - g.y0) / g.w * n - 0.5)), i = fx | 0, j = fy | 0;
  CR(fx - i, wu); CR(fy - j, wv); let s = 0;
  for (let q = 0; q < 4; q++) { const r = n * (j + q - 1) + i - 1; s += wv[q] * (wu[0] * a[r] + wu[1] * a[r + 1] + wu[2] * a[r + 2] + wu[3] * a[r + 3]); }
  return s;
}
function gridGround(g, x, y, out) {
  const n = g.n, a = g.ground, fx = Math.min(n - 1.001, Math.max(0, (x - g.x0) / g.w * n - 0.5)), fy = Math.min(n - 1.001, Math.max(0, (y - g.y0) / g.w * n - 0.5)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, p = 5 * (n * j + i), q = p + 5 * n;
  for (let k = 0; k < 5; k++) out[k] = ((a[p + k] * (1 - u) + a[p + 5 + k] * u) * (1 - v) + (a[q + k] * (1 - u) + a[q + 5 + k] * u) * v) / 255;
}

// p: { kind, living, seed, R, real }: what the planet is like. shape: the kind of ground whose shape all the land has,
// whatever grows on it now; snowM: height of the snow line in the tropics. Map grids come in through add(). Without any, the
// whole planet is generic ground of its kind.
export function createField(p) {
  const s0 = Math.abs(Math.round(p.seed)) % 100000, R = p.R, scale = Math.min(1, R / 3e5), edge = Math.min(0.05, 3000 / R + 0.004), amp = reliefM(R);
  const base = [], tiles = new Map(), pads = [], boroughs = p.kind === 'city' ? createBoroughs(p.seed, R) : null;      // (a city world has no other ground than its city)
  let local = null;                       // measured ground somewhere: { height(u, cell), weight(u) }
  const st = [0, 0], G = [0, 0, 0, 0, 0], env = { cell: 0, heat: 0, rugged: 0, inland: 1, sheet: false, scale };

  const tileKey = (f, x, y) => { const i = Math.min(TILES - 1, Math.max(0, Math.floor((x + 1) / 2 * TILES))), j = Math.min(TILES - 1, Math.max(0, Math.floor((y + 1) / 2 * TILES))); return `${f}/${i}/${j}`; };
  function gridFor(f, x, y, cell) {
    const b = base[f]; if (!b) return null;
    if (cell < 0.12 * R * b.w / b.n && tiles.size) return tiles.get(tileKey(f, x, y)) ?? b;
    return b;
  }

  // High mountains (mountains.js) on one face, taking the place of the hills h that would be there. up: the middle height
  // of the land, which they rise above and cut into; line: where snow stays
  const wild = p.living && !p.shape;       // the land's shape follows from what the map says about its cover
  const ranges = rangesOf(p.shape ? { ...p, kind: p.shape } : p), peaks = { size: 0, high: 0, snow: null, old: 0 };
  function share(f, x, y, mapped) {
    return ranges ? ranges.share(Math.atan(x) * R, -Math.atan(y) * R, s0 + f * 1009, wild && mapped ? env.rugged * env.inland : null) : 0;
  }
  function small(f, x, y, sea, ice, dry, up, line) {
    const h = hills(f, x, y, sea, ice, dry); if (!ranges) return h;
    const m = share(f, x, y, !!base[f]) * (1 - sea) * (wild ? 1 - 0.6 * ice : 1); if (m <= 0) return h;
    peaks.size = ranges.size; peaks.high = ranges.high + (wild ? Math.min(1600, 0.25 * Math.max(0, up)) : 0); peaks.old = ranges.old;
    const cut = wild ? Math.min(0.28 * peaks.high, 0.6 * Math.max(0, up)) : 0;
    peaks.snow = p.living && !p.shape ? line - up + cut : p.kind === 'ice' ? 0.2 * peaks.high : null;
    return h * (1 - 0.8 * m) + m * (mountains(Math.atan(x) * R, -Math.atan(y) * R, s0 + f * 1009 + 7, env.cell, peaks) - cut);
  }

  // the rest of the made-up part on one face
  function hills(f, x, y, sea, ice, dry) {
    const X = Math.atan(x) * R, Z = -Math.atan(y) * R, s = s0 + f * 1009, k = GROUND[p.shape ?? p.kind] ? p.shape ?? p.kind : 'rock';
    if (!p.living || !base[f]) {
      if (ice > 0 && k !== 'ice') { env.sheet = true; const h = GROUND.ice(X, Z, s, env); env.sheet = false; return ice >= 1 ? h : h * ice + (1 - ice) * GROUND[k](X, Z, s, env); }
      return GROUND[k](X, Z, s, env);
    }
    let h = 0; const land = p.shape ?? (k === 'ocean' ? 'terran' : k);
    if (sea > 0) h += sea * GROUND.ocean(X, Z, s, env);
    if (ice > 0) { env.sheet = true; h += ice * GROUND.ice(X, Z, s, env); env.sheet = false; }
    if (dry > 0) h += dry * GROUND.desert(X, Z, s, env);
    const rest = 1 - sea - ice - dry; if (rest > 0) h += rest * GROUND[land](X, Z, s, env);
    return h;
  }

  // Lakes: one in some of the squares of green land, each with its own level, in a bowl it fills to a little below the
  // lowest point of its rim. (Asking for the rim needs the ground without lakes.)
  const LAKE = 7000; let dry_ = false;
  function lakeAt(g, f, x, y) {
    if (!p.living || p.kind === 'city' || !g || g.w > 1) return null;                 // (only where the fine map is there)
    const X = Math.atan(x) * R, Z = -Math.atan(y) * R, i = Math.floor(X / LAKE), j = Math.floor(Z / LAKE), s = s0 + f * 1009;
    if (hash(i, j, s + 71) > 0.45) return null;
    const key = i * 100003 + j; g.lakes ??= new Map();
    let l = g.lakes.get(key);
    if (l === undefined) {
      l = null;
      const r = 130 + 620 * hash(i, j, s + 72) ** 2, cx = (i + 0.3 + 0.4 * hash(i, j, s + 73)) * LAKE, cz = (j + 0.3 + 0.4 * hash(i, j, s + 74)) * LAKE, F = FACES[f], at = (a, b) => { const e = Math.tan(a / R), n = Math.tan(-b / R), v = F.c.map((q, k) => q + e * F.e[k] + n * F.n[k]), m = Math.hypot(...v); return v.map((q) => q / m); };
      dry_ = true; const c = at(cx, cz), rim = []; bare(c, 20); const green = G[0] < 0.1 && G[1] < 0.1 && G[2] < 0.3 && G[4] < 0.45;
      if (green && !(local && local.weight(c) > 0)) for (let a = 0; a < 6.2; a += 0.785) rim.push(bare(at(cx + Math.cos(a) * r, cz + Math.sin(a) * r), 20));
      dry_ = false;
      const lo = Math.min(...rim); if (rim.length && lo > 12 && Math.max(...rim) - lo < 0.5 * r) l = { x: cx, z: cz, r, level: lo - 1.5 };
      g.lakes.set(key, l);
    }
    if (!l) return null;
    const dx = X - l.x, dz = Z - l.z, t = Math.hypot(dx, dz) / l.r * (1 + 0.22 * noise(dx / l.r * 1.6 + 9, dz / l.r * 1.6, s + 75) + 0.06 * noise(dx / 45, dz / 45, s + 76));
    return t < 1.6 ? { t, level: l.level, r: l.r } : null;
  }

  function bare(u, cell) {
    if (boroughs) return boroughs.height(u, cell);
    const f = faceOf(u); onFace(f, u, st); const x = st[0], y = st[1], g = gridFor(f, x, y, cell);
    let F = 0, sea = 0, ice = 0, dry = 0;
    env.cell = cell; env.heat = 0.25; env.rugged = p.living && !g && !p.shape ? 0.3 : 0; env.inland = 1;
    if (g) {
      F = gridHeight(g, g.height, x, y); gridGround(g, x, y, G);
      ice = smooth(0.4, 0.6, G[1]);
      if (p.living) {
        const land = 1 - ice; sea = smooth(-4, -40, F) * land; dry = smooth(0.35, 0.65, G[2]) * (land - sea);
        if (ice > 0) F = F * (1 - ice) + Math.max(6, F) * ice;           // sea ice floats
        env.inland = smooth(0, 150, F);
      }
      env.heat = G[3]; env.rugged = p.shape ? 0 : G[4];
    }
    // near a cube's edge the neighbouring faces' ground is mixed in
    const m = Math.max(Math.abs(x), Math.abs(y)), line = p.living ? snowLine(u[1], p.snowM ?? (p.real ? SNOW.real : SNOW.made)) : 0; let h;
    if (m < 1 - edge) h = small(f, x, y, sea, ice, dry, F, line);
    else {
      let sum = 0, w = 0; const top = Math.max(Math.abs(u[0]), Math.abs(u[1]), Math.abs(u[2]));
      for (let a = 0; a < 3; a++) {
        const k = smooth(1 - edge, 1, Math.abs(u[a]) / top); if (k <= 0) continue;
        const o = 2 * a + (u[a] > 0 ? 0 : 1); onFace(o, u, st); sum += k * small(o, st[0], st[1], sea, ice, dry, F, line); w += k;
      }
      h = sum / w;
    }
    if (p.living && g) {
      // dunes and drifts die down towards the shore, or they would hold ponds of sea water; what the map calls land is dry
      if (sea < 1 && env.inland < 1) h *= 0.12 + 0.88 * env.inland;
      h += F * (1 - sea) + Math.min(F, -2) * sea * 0.2;
      if (F > 0 && ice <= 0) h = Math.max(h, Math.min(F, 1.5) * 0.8);
      if (!dry_ && cell < 400) {
        const l = lakeAt(g, f, x, y);
        if (l) h = l.t < 1 ? l.level - Math.min(18, l.r * 0.06) * (1 - l.t * l.t) : l.level + 0.4 * smooth(1, 1.06, l.t) + (h - l.level - 0.4) * smooth(1.03, 1.6, l.t);
      }
    } else h += F;
    return h;
  }

  function height(u, cell = 0) {
    let h;
    const w = local ? local.weight(u) : 0;
    if (w >= 1) h = local.height(u, cell); else { h = bare(u, cell); if (w > 0) h += (local.height(u, cell) - h) * w; }
    for (const q of pads) {
      const d = R * Math.hypot(u[0] - q.u[0], u[1] - q.u[1], u[2] - q.u[2]);
      const out = q.island ? q.r1 + SKIRT : q.r1;
      if (d >= out) continue;
      if (q.island) {      // a beach, and under water a slope down to the sea floor
        const e = d + 14 * noise(u[0] * R / 50, u[2] * R / 50 + u[1] * R / 50, s0), x = Math.max(0, e - q.r1);
        const isle = -3 - 0.4 * x * x / (x + 20) + (q.h + 3) * smooth(q.r1, q.r0, e) + (cell < 6 ? 0.5 * noise(u[0] * R / 9, u[1] * R / 9 + u[2] * R / 9, s0) * smooth(14, 40, d) : 0);
        if (isle > h) h += (isle - h) * smooth(out, out - 50, d);
      } else h = q.h + (h - q.h) * smooth(q.r0, q.r1, d);
    }
    return h;
  }

  return {
    p, R, height, edge, boroughs,
    // 0..1: molten rock
    glow(u) {
      if (p.kind !== 'lava') return 0;
      const f = faceOf(u); onFace(f, u, st); const X = Math.atan(st[0]) * R, Z = -Math.atan(st[1]) * R, g = gridFor(f, st[0], st[1], 0), s = s0 + f * 1009;
      if (g) gridGround(g, st[0], st[1], G);
      let k = 1; for (const q of pads) k *= smooth(q.r0, q.r1, R * Math.hypot(u[0] - q.u[0], u[1] - q.u[1], u[2] - q.u[2]));
      return k * Math.max(channel(X, Z, s, g ? G[3] : 0.25), cone(X, Z, s).lake);
    },
    // what the map says is there: shares of sea, ice and dry land, and how mountainous; null without a map
    cover(u, out = { sea: 0, ice: 0, dry: 0, rugged: 0, high: 0 }) {
      const f = faceOf(u); onFace(f, u, st); const x = st[0], y = st[1], g = gridFor(f, x, y, 0); if (!g) return null;
      out.high = gridHeight(g, g.height, x, y); gridGround(g, x, y, G);
      out.ice = smooth(0.4, 0.6, G[1]); const land = 1 - out.ice; out.sea = p.living ? smooth(-4, -40, out.high) * land : 0; out.dry = p.living ? smooth(0.35, 0.65, G[2]) * (land - out.sea) : 0; out.rugged = G[4]; return out;
    },
    // 0..1: whether a place lies in a range of high mountains
    range(u) {
      const f = faceOf(u); onFace(f, u, st); const x = st[0], y = st[1], g = gridFor(f, x, y, 0);
      env.rugged = 0; env.inland = 1; if (g && p.living) { env.inland = smooth(0, 150, gridHeight(g, g.height, x, y)); gridGround(g, x, y, G); env.rugged = G[4]; if (G[1] > 0.5) env.rugged *= 0.4; }
      return (local ? 1 - local.weight(u) : 1) * share(f, x, y, !!g);
    },
    // level of open water at a place, m, or null where there cannot be any
    water(u) {
      if (local && local.weight(u) > 0.5) return local.water;
      if (boroughs) return 0;               // the canals
      if (!p.living) return null;
      const f = faceOf(u); onFace(f, u, st); const x = st[0], y = st[1], l = lakeAt(gridFor(f, x, y, 0), f, x, y);
      return l && l.t < 1.3 ? l.level : 0;
    },
    get hasMap() { return base.length > 0; },
    add(key, g) { if (key.includes('/')) tiles.set(key, g); else base[+key] = g; },
    has: (key) => (key.includes('/') ? tiles.has(key) : !!base[+key]),
    drop: (key) => tiles.delete(key),
    get tiles() { return tiles; },
    tilesNear(u, reach) {   // the keys of the fine tiles within `reach` metres
      const out = new Set(), a = reach / R;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const v = [u[0] + i * a, u[1] + j * a, u[2] + k * a], f = faceOf(v); onFace(f, v, st); out.add(tileKey(f, st[0], st[1])); }
      return [...out];
    },
    // level ground to stand on, at a place: { u, h, r0, r1 } flat within r0, as it was beyond r1 (island: rises from the sea)
    pads, setPads(list) { pads.length = 0; pads.push(...list); },
    setLocal(l) { local = l; }, get local() { return local; },
    amp, Q,
  };
}

// The corner and size of a grid on a face, for reading it off the map: `pad` values more than its share on every side
export function gridSpan(key, n, pad = 3) {
  const [f, i, j] = key.split('/').map(Number), share = key.includes('/') ? 2 / TILES : 2, x = key.includes('/') ? -1 + i * share : -1, y = key.includes('/') ? -1 + j * share : -1, w = share * n / (n - 2 * pad), o = (w - share) / 2;
  return { f, n, x0: x - o, y0: y - o, w };
}
