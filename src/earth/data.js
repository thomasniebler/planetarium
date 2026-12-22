// The real Earth: NASA's picture of the continents, the relief and coastlines for the globe, and places measured
// finely enough to stand in. The files in public/earth are made by tools/earth. Nothing here needs WebGL, so that a
// seamless globe can use the same maps later.
const BASE = `${import.meta.env?.BASE_URL ?? '/'}earth/`;
const get = async (file) => { const r = await fetch(BASE + file); if (!r.ok) throw new Error(`${file}: ${r.status}`); return r; };

export async function inflate(bytes) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}
// The inverse of pack() in tools/earth/sources.py, after inflating: whole numbers, one Uint16Array per layer.
// (Not a PNG: browsers that blur what a page reads from a canvas would turn plains into peaks.)
export function unpack(bytes, width, layers) {
  const size = bytes.length / 2 / layers, out = [];
  for (let l = 0; l < layers; l++) {
    const a = new Uint16Array(size), at = 2 * size * l;
    for (let i = 0, v = 0; i < size; i++) {
      if (i % width === 0) v = 0;
      const d = bytes[at + i] | (bytes[at + size + i] << 8);
      v += d & 1 ? -((d + 1) >> 1) : d >> 1;
      a[i] = v;
    }
    out.push(a);
  }
  return out;
}
const numbers = async (file, width, layers = 1) => unpack(await inflate(await (await get(file)).arrayBuffer()), width, layers);
const picture = async (file) => createImageBitmap(await (await get(file)).blob(), { colorSpaceConversion: 'none', imageOrientation: 'flipY' });

// ---- the globe: equirectangular, rows from north to south, columns from 180 degrees west ------------------------------
export const GLOBE_W = 2048, GLOBE_H = 1024;
export async function loadGlobe() {
  const [[h, land], colour] = await Promise.all([numbers('height.bin', GLOBE_W, 2), picture('colour.jpg')]);
  return { width: GLOBE_W, height: GLOBE_H, metres: Float32Array.from(h, (v) => v - 12000), land: Uint8Array.from(land), colour };
}

// ---- places ------------------------------------------------------------------------------------------------------------
// Flat squares centred on a point, x east and z south in metres, rows from north to south.
// room: how far from its edge the fine map is good for landing, m; open: one lands where one likes, not at its start
export const PLACES = [{ dir: 'wuerzburg', lat: 49.79, lon: 9.93, room: 4000 }, { dir: 'glockner', lat: 47.08, lon: 12.77, room: 700, open: true }];
const R = 6371000, rad = Math.PI / 180;

// metres east and south of a place's centre
export function offsetFrom(place, lat, lon) {
  const a = place.lat * rad, b = lat * rad, d = (((lon - place.lon + 540) % 360) - 180) * rad;
  const c = Math.acos(Math.min(1, Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(d)));
  const az = Math.atan2(Math.sin(d) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d));
  return { x: R * c * Math.sin(az), z: -R * c * Math.cos(az) };
}
// the point (x, z) metres from a place's centre
export function pointAt(place, x, z) {
  const d = Math.hypot(x, z) / R, az = Math.atan2(x, -z), a = place.lat * rad;
  const lat = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(az));
  return { lat: lat / rad, lon: place.lon + Math.atan2(Math.sin(az) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(lat)) / rad };
}
// the place whose fine map covers (lat, lon) with some room around it, or null
export function placeNear(lat, lon) {
  return PLACES.find((p) => { const o = offsetFrom(p, lat, lon); return Math.max(Math.abs(o.x), Math.abs(o.z)) < 8000 - p.room; }) ?? null;
}
// the place that a ship coming down at (lat, lon) can still steer to, or null
export const placeInReach = (lat, lon, m = 60000) => PLACES.map((p) => { const o = offsetFrom(p, lat, lon); return { p, d: Math.hypot(o.x, o.z) }; }).filter((q) => q.d < m).sort((a, b) => a.d - b.d)[0]?.p ?? null;
// where to land in a place, and where to look first
export function placeStart(place) {
  const s = place.start, [x, y] = s.lookAt;
  return { ...pointAt(place, s.x, -s.y), view: { yaw: Math.atan2(s.x - x, y - s.y), pitch: -0.06 } };
}

const loaded = new Map();
export function loadPlace(dir = PLACES[0].dir) {
  if (!loaded.has(dir)) loaded.set(dir, readPlace(dir).catch((e) => { loaded.delete(dir); throw e; }));
  return loaded.get(dir);
}
async function readPlace(dir) {
  const info = await (await get(`${dir}/place.json`)).json(), f = `${dir}/`;
  const [[near], [far], [cover], photoNear, photoFar, buildings, roads] = await Promise.all([
    numbers(f + 'height-near.bin', info.near.n), numbers(f + 'height-far.bin', info.far.n), numbers(f + 'cover.bin', info.coverN),
    picture(f + 'photo-near.jpg'), picture(f + 'photo-far.jpg'), info.houses === false ? null : get(f + 'buildings.bin').then((r) => r.arrayBuffer()).then(inflate), info.roads ? numbers(f + 'roads.bin', info.roads.n, 2) : null]);
  return makePlace({ ...info, dir }, { near, far, cover, photoNear, photoFar, buildings, roads });
}

export const COVER = { other: 0, trees: 1, meadow: 2, field: 3, town: 4, water: 5, shrubs: 6, ice: 7 };
export function makePlace(info, { near, far, cover, buildings = null, roads = null, photoNear = null, photoFar = null }) {
  const grid = (g, a) => ({ half: g.halfM, n: g.n, a: Float32Array.from(a, (v) => v * g.stepM) });
  const place = { ...info, water: info.waterM, near: grid(info.near, near), far: grid(info.far, far), cover, photoNear, photoFar, houses: buildings ? readHouses(buildings) : [] };
  place.roads = roads ? readRoads(info.roads, roads, place) : null;
  const N = info.coverN, cell = 2 * info.near.halfM / N;
  // which squares of the cover map have a building on them
  const built = place.built = new Uint8Array(N * N);
  for (const b of place.houses) {
    const c = Math.cos(b.a), s = Math.sin(b.a);
    for (let u = -b.l / 2; u <= b.l / 2 + 0.1; u += Math.min(b.l, 5)) for (let v = -b.w / 2; v <= b.w / 2 + 0.1; v += Math.min(b.w, 5)) {
      const i = Math.floor((b.x + u * c + v * s + info.near.halfM) / cell), j = Math.floor((b.z + u * s - v * c + info.near.halfM) / cell);
      if (i >= 0 && j >= 0 && i < N && j < N) built[j * N + i] = 1;
    }
  }
  return place;
}

// Oriented boxes: l, w, h in metres (h to the ridge), a: angle of the long side, from east towards south
// kind: 0 pitched roof, 1 flat roof, 2 church
function readHouses(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = [];
  for (let o = 0; o + 10 <= bytes.byteLength; o += 10) {
    out.push({ x: v.getInt16(o, true) / 4, z: -v.getInt16(o + 2, true) / 4, l: v.getUint8(o + 4) / 2, w: v.getUint8(o + 5) / 2, h: v.getUint8(o + 6) / 2,
      a: -v.getUint8(o + 7) / 256 * Math.PI, kind: v.getUint8(o + 8) });
  }
  return out;
}

// Roads as points about 8 m apart: [{ x, z, h }], h: the height of the ground along the road, evened out so that one can
// drive there. info.lines: how many points each of them has; x, z: half metres from the map's corner
export const ROAD = { half: 3.4, bank: 13 };     // m: half the width, and how far the ground around is brought to its height
function readRoads(info, [xs, zs], place) {
  const at = placeAt(place, 0, 0), out = []; let o = 0;
  for (const n of info.lines) {
    const line = []; for (let i = 0; i < n; i++, o++) line.push({ x: xs[o] / 2 - 8192, z: zs[o] / 2 - 8192, h: 0 });
    const raw = line.map((p) => at.height(p.x, p.z));
    line.forEach((p, i) => { let s = 0, w = 0; for (let k = -6; k <= 6; k++) if (i + k >= 0 && i + k < n) { const q = 7 - Math.abs(k); s += q * raw[i + k]; w += q; } p.h = s / w; });
    line[0].h = raw[0]; line[n - 1].h = raw[n - 1];                    // (where the next one goes on)
    out.push(line);
  }
  return out;
}
// The nearest road to a point: (x, z) -> { d: metres to its middle, h } or null further away than its bank
export function roadFinder(roads) {
  if (!roads) return null;
  const C = 32, grid = new Map(), key = (i, j) => i * 4096 + j, hit = { d: 0, h: 0 };
  for (const l of roads) for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], r = ROAD.bank;
    for (let p = Math.floor((Math.min(a.x, b.x) - r) / C); p <= (Math.max(a.x, b.x) + r) / C; p++) for (let q = Math.floor((Math.min(a.z, b.z) - r) / C); q <= (Math.max(a.z, b.z) + r) / C; q++) { const k = key(p, q); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([a, b]); }
  }
  return (x, z) => {
    const near = grid.get(key(Math.floor(x / C), Math.floor(z / C))); if (!near) return null;
    let best = ROAD.bank;
    for (const [a, b] of near) {
      const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
      if (d < best) { best = d; hit.h = a.h + t * (b.h - a.h); }
    }
    hit.d = best; return best < ROAD.bank ? hit : null;
  };
}

// Smooth (Catmull-Rom) lookup in one of the height grids; at the edge the last value goes on
function height(g, x, z) {
  const n = g.n, lim = n - 1.001;
  const u = Math.min(lim, Math.max(0, (x / g.half + 1) / 2 * n - 0.5)), v = Math.min(lim, Math.max(0, (z / g.half + 1) / 2 * n - 0.5));
  const i = u | 0, j = v | 0, s = u - i, t = v - j;
  const a0 = ((2 - s) * s - 1) * s / 2, a1 = ((3 * s - 5) * s * s + 2) / 2, a2 = ((4 - 3 * s) * s + 1) * s / 2, a3 = (s - 1) * s * s / 2;
  const b0 = ((2 - t) * t - 1) * t / 2, b1 = ((3 * t - 5) * t * t + 2) / 2, b2 = ((4 - 3 * t) * t + 1) * t / 2, b3 = (t - 1) * t * t / 2;
  const i0 = i > 0 ? i - 1 : 0, i2 = i + 1, i3 = i + 2 < n ? i + 2 : n - 1;
  const row = (q) => { const r = n * (q < 0 ? 0 : q < n ? q : n - 1); return a0 * g.a[r + i0] + a1 * g.a[r + i] + a2 * g.a[r + i2] + a3 * g.a[r + i3]; };
  return b0 * row(j - 1) + b1 * row(j) + b2 * row(j + 1) + b3 * row(j + 2);
}

// A place seen from a landing site (ox, oz) metres from its centre: everything in the site's own metres
export function placeAt(place, ox, oz) {
  const { near, far, cover, built, coverN: N } = place, half = near.half, cell = 2 * half / N;
  const index = (x, z) => { const i = Math.floor((x + ox + half) / cell), j = Math.floor((z + oz + half) / cell); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  return {
    place, ox, oz, water: place.water,
    height(x, z) {
      const X = x + ox, Z = z + oz, m = Math.max(Math.abs(X), Math.abs(Z)) / half;
      if (m >= 0.98) return height(far, X, Z);
      const h = height(near, X, Z);
      if (m <= 0.85) return h;
      const t = (m - 0.85) / 0.13, k = t * t * (3 - 2 * t);
      return h * (1 - k) + height(far, X, Z) * k;
    },
    cover(x, z) { const i = index(x, z); return i < 0 ? COVER.field : cover[i]; },
    built(x, z) { const i = index(x, z); return i >= 0 && built[i] === 1; },
  };
}
