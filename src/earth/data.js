// The real Earth: NASA's picture of the continents, the relief and coastlines for the globe, and places measured
// finely enough to stand in. The files in public/earth are made by tools/earth. Nothing here needs WebGL, so that a
// seamless globe can use the same maps later.
import { COVER_KINDS } from '../surface/zones.js';
import { createLand, kindOf, LAND } from './land.js';
import { readShapes } from './survey.js';
import { readGardens } from './gardens.js';
import { LEAN } from '../common/gfx.js';
const BASE = `${import.meta.env?.BASE_URL ?? '/'}earth/`;
const get = async (file, base = BASE) => { const r = await fetch(base + file); if (!r.ok) throw new Error(`${file}: ${r.status}`); return r; };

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
const numbers = async (file, width, layers = 1, base = BASE) => unpack(await inflate(await (await get(file, base)).arrayBuffer()), width, layers);
const picture = async (file, base = BASE) => createImageBitmap(await (await get(file, base)).blob(), { colorSpaceConversion: 'none', imageOrientation: 'flipY' });

// ---- the globe: equirectangular, rows from north to south, columns from 180 degrees west ------------------------------
export const GLOBE_W = 2048, GLOBE_H = 1024;
// what grows there (tools/earth/build-cover.py), 1024 x 512; lon: -180..180
const COVER_W = 1024;
export const coverIndex = (cover, lat, lon) => cover[Math.min(COVER_W / 2 - 1, Math.floor((90 - lat) / 180 * COVER_W / 2)) * COVER_W + (((Math.floor((lon + 180) / 360 * COVER_W)) % COVER_W) + COVER_W) % COVER_W];
// pictures of the whole globe for the view from space (tools/earth/build-space.py), upside down as the graphics card wants them
export async function spaceImage(file, wide = 0, base = BASE) {
  const r = await fetch(base + file); if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', imageOrientation: 'flipY', ...(wide && { resizeWidth: wide, resizeHeight: wide / 2, resizeQuality: 'high' }) });
}
// (a loop: Float32Array.from with a function makes millions of objects on the way)
const lowered = (h, by) => { const m = new Float32Array(h.length); for (let i = 0; i < m.length; i++) m[i] = h[i] - by; return m; };
// sharp: the picture twice as wide
export async function loadGlobe({ sharp = false } = {}) {
  const [[h, land], colour, [cover], clouds] = await Promise.all([numbers('height.bin', GLOBE_W, 2), sharp ? spaceImage('colour-8k.avif').catch(() => picture('colour.jpg')) : spaceImage('colour.jpg', LEAN ? 2048 : 0), numbers('cover.bin', COVER_W).catch(() => [null]), spaceImage('clouds.avif', LEAN ? 2048 : 0).catch(() => null)]);
  return { width: GLOBE_W, height: GLOBE_H, metres: lowered(h, 12000), land: Uint8Array.from(land), colour, clouds, coverAt: (lat, lon) => (cover ? COVER_KINDS[coverIndex(cover, lat, lon)] || null : null) };
}

// Mars, the same way: Viking's colours and the heights of the laser altimeter MOLA, m above the areoid (tools/mars)
export async function loadMars() {
  const base = BASE.replace(/earth\/$/, 'mars/'), [[h], colour] = await Promise.all([numbers('height.bin', GLOBE_W, 1, base), spaceImage('colour.jpg', LEAN ? 2048 : 0, base)]);
  return { width: GLOBE_W, height: GLOBE_H, metres: lowered(h, 10000), colour };
}

// ---- places ------------------------------------------------------------------------------------------------------------
// Flat squares centred on a point, x east and z south in metres, rows from north to south.
// room: how far from its edge the fine map is good for landing, m; open: one lands where one likes, not at its start
// wide: a rectangle of measured country beyond the square, from west to east and north to south, m
export const PLACES = [{ dir: 'wuerzburg', lat: 49.79, lon: 9.93, room: 1500, wide: [-34000, -3000, -27000, 7000] }, { dir: 'glockner', lat: 47.08, lon: 12.77, room: 700, open: true }];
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
  return PLACES.find((p) => { const o = offsetFrom(p, lat, lon); return Math.max(Math.abs(o.x), Math.abs(o.z)) < 8000 - p.room || inside(p.wide, o.x, o.z) > 1000; }) ?? null;
}
// how far (x, z) is from the nearest edge of a rectangle, m; outside: less than 0
const inside = (w, x, z) => (w ? Math.min(x - w[0], w[1] - x, z - w[2], w[3] - z) : -Infinity);
// the place that a ship coming down at (lat, lon) can still steer to, or null
export const placeInReach = (lat, lon, m = 60000) => PLACES.map((p) => { const o = offsetFrom(p, lat, lon); return { p, d: Math.hypot(o.x, o.z) }; }).filter((q) => q.d < m).sort((a, b) => a.d - b.d)[0]?.p ?? null;
// where to land in a place, and where to look first: at its start, or at the one of its towns that is nearest to (lat, lon)
export function placeStart(place, lat = null, lon = null) {
  const all = [place.start, ...(place.wide?.starts ?? [])], o = lat === null ? null : offsetFrom(place, lat, lon), far = (q) => Math.hypot(q.x - o.x, q.y + o.z);
  const s = o ? all.reduce((a, b) => (far(b) < far(a) ? b : a)) : place.start, [x, y] = s.lookAt;
  return { ...pointAt(place, s.x, -s.y), name: s.name ?? place.name, view: { yaw: Math.atan2(s.x - x, y - s.y), pitch: -0.06 } };
}

const loaded = new Map();
export function loadPlace(dir = PLACES[0].dir) {
  if (!loaded.has(dir)) loaded.set(dir, readPlace(dir).catch((e) => { loaded.delete(dir); throw e; }));
  return loaded.get(dir);
}
async function readPlace(dir) {
  const info = await (await get(`${dir}/place.json`)).json(), f = `${dir}/`, w = info.wide;
  const raw = (name) => get(f + name).then((r) => r.arrayBuffer()).then(inflate);
  const [[near], [far], [cover], photoNear, photoFar, buildings, roads, wide, level, land] = await Promise.all([
    numbers(f + 'height-near.bin', info.near.n), numbers(f + 'height-far.bin', info.far.n), numbers(f + 'cover.bin', info.coverN),
    picture(f + 'photo-near.jpg'), picture(f + 'photo-far.jpg'), info.houses === false ? null : get(f + 'buildings.bin').then((r) => r.arrayBuffer()).then(inflate), info.roads ? numbers(f + 'roads.bin', info.roads.n, 2) : null,
    w ? Promise.all([numbers(f + 'wide/height.bin', w.nx), numbers(f + 'wide/cover.bin', w.nx * w.cellM / w.coverM), numbers(f + 'wide/routes.bin', w.routes.n, 2)]) : null,
    w ? loadGrades(dir).then((g) => g.level).catch((e) => { console.warn('Heights of the streets not available:', e); return null; }) : null,
    info.land ? Promise.all([raw('land.bin'), raw('wide/land.bin'), raw('plants.bin').then((b) => unpack(b, info.land.plants, 3))]).catch((e) => { console.warn('Map of the land not available:', e); return null; }) : null]);
  const place = makePlace({ ...info, dir }, { near, far, cover, photoNear, photoFar, buildings, roads, level, wide: wide && { height: wide[0][0], cover: wide[1][0], routes: wide[2] }, land: land && { near: land[0], wide: land[1], plants: land[2] } });
  // (nobody waits for the wide picture: until it is there the coarse one shows)
  if (w) place.wide.photo = picture(f + 'wide/photo.jpg').catch((e) => { console.warn('Satellite picture not available:', e); return null; });
  return place;
}

export const COVER = { other: 0, trees: 1, meadow: 2, field: 3, town: 4, water: 5, shrubs: 6, ice: 7, vines: 8, orchard: 9 };
const COVERED = { [LAND.wood]: COVER.trees, [LAND.meadow]: COVER.meadow, [LAND.field]: COVER.field, [LAND.vines]: COVER.vines, [LAND.orchard]: COVER.orchard, [LAND.scrub]: COVER.shrubs, [LAND.lawn]: COVER.meadow, [LAND.plots]: COVER.shrubs, [LAND.bare]: COVER.other };
export function makePlace(info, { near, far, cover, buildings = null, roads = null, level = null, wide = null, photoNear = null, photoFar = null, land = null }) {
  const grid = (g, a) => ({ half: g.halfM, x0: -g.halfM, z0: -g.halfM, cell: 2 * g.halfM / g.n, nx: g.n, nz: g.n, k: g.stepM, a: Uint16Array.from(a) });
  const place = { ...info, water: info.waterM, near: grid(info.near, near), far: grid(info.far, far), cover, photoNear, photoFar, houses: buildings ? readHouses(buildings) : [] };
  place.land = land && info.land ? createLand(info, land) : null;
  place.roads = roads ? readRoads(info.roads, roads, place) : null;
  place.level = level; const N = info.coverN; place.wide = null; place.tiles = new Map(); place.surveyed = info.shapes ?? null; place.shapes = new Map(); place.plots = info.gardens ?? null; place.gardens = new Map();
  // which squares of the cover map have a building on them
  place.built = { x0: -info.near.halfM, z0: -info.near.halfM, cell: 2 * info.near.halfM / N, nx: N, a: new Uint8Array(N * N) };
  mark(place.built, place.houses);
  if (wide) {
    const w = info.wide, nx = Math.round(w.nx * w.cellM / w.coverM), all = { x0: w.x0, z0: w.z0, cell: w.coverM, nx };
    place.wide = { ...w, x1: w.x0 + w.nx * w.cellM, z1: w.z0 + w.nz * w.cellM, height: { x0: w.x0, z0: w.z0, cell: w.cellM, nx: w.nx, nz: w.nz, k: w.stepM, a: Uint16Array.from(wide.height) }, cover: { ...all, a: Uint8Array.from(wide.cover) }, built: { ...all, a: new Uint8Array(wide.cover.length) }, photo: null };
    place.routes = readRoads(w.routes, wide.routes, place);
  }
  return place;
}
function mark(map, houses) {
  const nz = map.a.length / map.nx;
  for (const b of houses) {
    const c = Math.cos(b.a), s = Math.sin(b.a);
    for (let u = -b.l / 2; u <= b.l / 2 + 0.1; u += Math.min(b.l, 5)) for (let v = -b.w / 2; v <= b.w / 2 + 0.1; v += Math.min(b.w, 5)) {
      const i = Math.floor((b.x + u * c + v * s - map.x0) / map.cell), j = Math.floor((b.z + u * s - v * c - map.z0) / map.cell);
      if (i >= 0 && j >= 0 && i < map.nx && j < nz) map.a[j * map.nx + i] = 1;
    }
  }
}

// The buildings of the wide country come in squares, on the way: place.tiles holds what has arrived, by "i,j".
// → when all the squares within reach of (x, z), metres from the place's middle, are there
export function loadHouses(place, x, z, reach) {
  const w = place.wide, wait = []; if (!w) return Promise.resolve();
  const T = w.tileM, cell = (v) => Math.floor(v / T); w.asked ??= new Map();
  for (let i = cell(x - reach); i <= cell(x + reach); i++) for (let j = cell(z - reach); j <= cell(z + reach); j++) {
    const k = `${i},${j}`; if (!w.tiles[k]) continue;
    if (!w.asked.has(k)) w.asked.set(k, get(`${place.dir}/wide/${i}_${j}.bin`).then((r) => r.arrayBuffer()).then(inflate).then((b) => addHouses(place, k, b)).catch((e) => { console.warn('Buildings not available:', e); setTimeout(() => w.asked.delete(k), 15000); }));
    if (!place.tiles.has(k)) wait.push(w.asked.get(k));
  }
  return Promise.all(wait);
}
// The same for the surveyed walls and roofs (survey.js): place.shapes
export const loadShapes = (place, x, z, reach) => loadSquares(place, x, z, reach, 'shapes', place.surveyed, place.shapes, readShapes);
// ... and for the gardens round them (gardens.js): place.gardens
export const loadGardens = (place, x, z, reach) => loadSquares(place, x, z, reach, 'gardens', place.plots, place.gardens, readGardens);
function loadSquares(place, x, z, reach, name, w, here, read) {
  const wait = []; if (!w) return Promise.resolve(); const cell = (v) => Math.floor(v / w.tileM), asked = (place.askedSquares ??= {})[name] ??= new Map();
  for (let i = cell(x - reach); i <= cell(x + reach); i++) for (let j = cell(z - reach); j <= cell(z + reach); j++) {
    const k = `${i},${j}`, T = w.tileM; if (!(k in w.tiles) || here.has(k)) continue;      // (0: no fences, but plants)
    if (!asked.has(k)) asked.set(k, get(`${place.dir}/${name}/${i}_${j}.bin`).then((r) => r.arrayBuffer()).then(inflate).then((b) => here.set(k, read(b, (i + 0.5) * T, (j + 0.5) * T))).catch((e) => { console.warn(`Not available: ${name}`, e); setTimeout(() => asked.delete(k), 15000); }));
    wait.push(asked.get(k));
  }
  return Promise.all(wait);
}
export function addHouses(place, k, bytes) {
  const [i, j] = k.split(',').map(Number), T = place.wide.tileM, list = readHouses(bytes, (i + 0.5) * T, (j + 0.5) * T);
  mark(place.wide.built, list); place.tiles.set(k, list); return list;
}

// Oriented boxes: l, w, h in metres (h to the ridge), a: angle of the long side, from east towards south
// kind: 0 pitched roof, 1 flat roof, 2 church. From the official survey also use (USE in survey.js), eaves (m above the ground) and
// hip: does the roof slope on all four sides?; alone: there is no surveyed shape of it (tools/earth/build-houses.py)
function readHouses(bytes, x0 = 0, z0 = 0) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = [];
  for (let o = 0; o + 10 <= bytes.byteLength; o += 10) {
    out.push({ x: x0 + v.getInt16(o, true) / 4, z: z0 - v.getInt16(o + 2, true) / 4, l: v.getUint8(o + 4) / 2, w: v.getUint8(o + 5) / 2, h: v.getUint8(o + 6) / 2,
      a: -v.getUint8(o + 7) / 256 * Math.PI, kind: v.getUint8(o + 8) & 3 });
    const k = v.getUint8(o + 8), e = v.getUint8(o + 9); if (k & 4) out.at(-1).alone = true; else if (e) Object.assign(out.at(-1), { eaves: Math.min(e / 4, out.at(-1).h), use: k >> 3 & 15, hip: k > 127 });
  }
  return out;
}

// Roads as points about 8 m apart: [{ x, z, h }], h: the height of the ground along the road, evened out so that one can
// drive there. info.lines: how many points each of them has; info.halves: half the width of each; x, z: half metres from
// the map's corner, or as info says
export const ROAD = { half: 3.4, bank: 13 };     // m: half the width, and how far the ground around is brought to its height
const BANK = ROAD.bank - ROAD.half;
function readRoads(info, [xs, zs], place) {
  const at = placeAt(place, 0, 0), out = [], step = info.stepM ?? 0.5, corner = info.corner ?? -8192, dry = place.water === null ? -1e9 : place.water + 1; let o = 0;
  info.lines.forEach((n, k) => {
    const line = []; for (let i = 0; i < n; i++, o++) line.push({ x: xs[o] * step + corner, z: zs[o] * step + corner, h: 0 });
    line.half = info.halves?.[k] ?? ROAD.half;
    const raw = line.map((p) => Math.max(dry, at.height(p.x, p.z)));
    line.forEach((p, i) => { let s = 0, w = 0; for (let k = -6; k <= 6; k++) if (i + k >= 0 && i + k < n) { const q = 7 - Math.abs(k); s += q * raw[i + k]; w += q; } p.h = s / w; });
    line[0].h = raw[0]; line[n - 1].h = raw[n - 1];                    // (where the next one goes on)
    out.push(line);
  });
  return out;
}
// The nearest road to a point: (x, z) -> { d: metres to its middle, h, half: half its width } or null further away than its bank
export function roadFinder(roads) {
  if (!roads) return null;
  const C = 32, grid = new Map(), key = (i, j) => i * 4096 + j, hit = { d: 0, h: 0, half: 0 };
  for (const l of roads) for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], half = l.half ?? ROAD.half, r = half + BANK;
    for (let p = Math.floor((Math.min(a.x, b.x) - r) / C); p <= (Math.max(a.x, b.x) + r) / C; p++) for (let q = Math.floor((Math.min(a.z, b.z) - r) / C); q <= (Math.max(a.z, b.z) + r) / C; q++) { const k = key(p, q); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([a, b, half]); }
  }
  return (x, z) => {
    const near = grid.get(key(Math.floor(x / C), Math.floor(z / C))); if (!near) return null;
    let best = BANK;                       // (from the road's edge)
    for (const [a, b, half] of near) {
      const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - a.x - t * dx, z - a.z - t * dz) - half;
      if (d < best) { best = d; hit.h = a.h + t * (b.h - a.h); hit.half = half; }
    }
    hit.d = best + hit.half; return best < BANK ? hit : null;
  };
}

// ---- streets, bridges and the ground (tools/earth/build-grades.mjs) ----
export const CAP = 1;
const grades = new Map();
export function loadGrades(dir) {
  if (!grades.has(dir)) grades.set(dir, get(`${dir}/grades.bin`).then((r) => r.arrayBuffer()).then(inflate).then(readGrades).catch((e) => { grades.delete(dir); throw e; }));
  return grades.get(dir);
}
// → { edges: of how many streets, first, steps: heights of the bridges in cm (ways.js, raise), town: is a street in one,
//     level: { n, half, kind, from, p: x, z, height, one after the other }: the lines the ground follows }
export function readGrades(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), [edges, nL, nP, nS] = [0, 4, 8, 12].map((o) => v.getUint32(o, true)); let o = 16;
  const i32 = (n) => Int32Array.from({ length: n }, () => { o += 4; return v.getInt32(o - 4, true); }), i16 = (n) => Int16Array.from({ length: n }, () => { o += 2; return v.getInt16(o - 2, true); }), u8 = (n) => b.slice(o, (o += n));
  const start = i32(3 * nL), first = i32(nS), count = i16(nL), [dx, dz, dh] = [i16(nP), i16(nP), i16(nP)], steps = i16((b.byteLength - o - 2 * nL - edges) / 2), half = Float32Array.from(u8(nL), (q) => q / 10), kind = u8(nL), town = u8(edges);
  const p = new Float32Array(3 * nP), from = new Uint32Array(nL + 1); let k = 0;
  for (let l = 0; l < nL; l++) { let [x, z, h] = start.subarray(3 * l, 3 * l + 3); from[l] = k; for (let i = 0; i < count[l]; i++, k++) { p[3 * k] = (x += dx[k]) / 4; p[3 * k + 1] = (z += dz[k]) / 4; p[3 * k + 2] = (h += dh[k]) / 100; } }
  from[nL] = k; return { edges, first, steps, town, level: { n: nL, half, kind, from, p } };
}
// The ground with streets in it: (x, z, y: how high it would be) → how high it is. Level on the street itself; beside it an
// embankment or a cutting runs out at 1 : 1.6 until it meets the ground. Where several streets are near, the nearer counts more.
const MARGIN = 16, SLOPE = 1 / 1.6, SEAT = 1.5;
export function leveller(level) {
  const { n, half, kind, from, p } = level, C = 32, grid = new Map(), key = (i, j) => i * 8192 + j;
  for (let l = 0; l < n; l++) for (let i = from[l]; i + 1 < from[l + 1]; i++) {
    const r = half[l] + MARGIN, [ax, az, , bx, bz] = p.subarray(3 * i, 3 * i + 5), L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / C)); let last = null;
    for (let s = 0; s < m; s++) {      // (piece by piece, or a long slanting street would fill a whole square of cells)
      const x0 = ax + (bx - ax) * s / m, x1 = ax + (bx - ax) * (s + 1) / m, z0 = az + (bz - az) * s / m, z1 = az + (bz - az) * (s + 1) / m;
      for (let a = Math.floor((Math.min(x0, x1) - r) / C); a <= (Math.max(x0, x1) + r) / C; a++) for (let b = Math.floor((Math.min(z0, z1) - r) / C); b <= (Math.max(z0, z1) + r) / C; b++) { const k = key(a, b); let g = grid.get(k); if (!g) grid.set(k, g = []); if (g.at(-2) !== l || g.at(-1) !== i) g.push(l, i); }
    }
  }
  return (x, z, y) => {
    const g = grid.get(key(Math.floor(x / C), Math.floor(z / C))); if (!g) return y; let sum = 0, all = 0, close = MARGIN, line = -1, best = MARGIN, to = 0, lid = Infinity, side = Infinity, on = 0;
    const put = () => { if (best < MARGIN) { const w = (1 / (best + 0.06) - 1 / (MARGIN + 0.06)) ** 2 + 1e-9; sum += w * to; all += w; if (best < close) { close = best; on = to; } } };
    // first what must stay free below the bridges: the hill is cut away there (but not where the bridge lies on its bank) ...
    for (let k = 0; k < g.length; k += 2) {
      const l = g[k], m = kind[l]; if (!(m & CAP)) continue; const i = g[k + 1], o = 3 * i, ax = p[o], az = p[o + 1], ux = p[o + 3] - ax, uz = p[o + 4] - az, L = ux * ux + uz * uz || 1e-6, t = ((x - ax) * ux + (z - az) * uz) / L, q = Math.sqrt(L), a = i === from[l], b = i + 2 === from[l + 1], bank = a && b ? Math.min(SEAT, q / 4) : SEAT, lo = m & 2 && a ? bank / q : 0, hi = m & 4 && b ? 1 - bank / q : 1;
      if (lo > hi) continue; const s = t < lo ? lo : t > hi ? hi : t, wide = half[l] + 0.5, end = t < lo ? a : t > hi && b; let d = end ? Math.hypot(Math.abs(t - s) * q, Math.max(0, Math.abs((x - ax) * uz - (z - az) * ux) / q - wide)) : Math.max(0, Math.hypot(x - ax - s * ux, z - az - s * uz) - wide); const h = p[o + 2] + (p[o + 5] - p[o + 2]) * s;
      // (nor may the round corner of a wide deck's next piece reach back over the bank)
      if (d < 3) for (const [f, u, v] of [[m & 2, from[l], from[l] + 1], [m & 4, from[l + 1] - 1, from[l + 1] - 2]]) { if (!f) continue; const X = x - p[3 * u], Z = z - p[3 * u + 1], dx = p[3 * v] - p[3 * u], dz = p[3 * v + 1] - p[3 * u + 1]; if (Math.hypot(X, Z) < wide * 1.5) d = Math.max(d, bank - (X * dx + Z * dz) / (Math.hypot(dx, dz) || 1)); }
      const cut = y - h - d; if (cut > 0 && d < MARGIN) { const f = Math.max(0, d / 8 - 1); y -= cut * (1 - f * f * (3 - 2 * f)); } if (d > 0) side = Math.min(side, h + 4 * d); else lid = Math.min(lid, h);
    }
    // ... then the streets, which lie in it
    for (let k = 0; k < g.length; k += 2) {
      const l = g[k], m = kind[l]; if (m & CAP) continue; const i = g[k + 1], o = 3 * i, ax = p[o], az = p[o + 1], ux = p[o + 3] - ax, uz = p[o + 4] - az, L = ux * ux + uz * uz || 1e-6, t = ((x - ax) * ux + (z - az) * uz) / L, s = t < 0 ? 0 : t > 1 ? 1 : t, h = p[o + 2] + (p[o + 5] - p[o + 2]) * s, wide = half[l] + 0.5; let d, mid = 1;
      if (l !== line) { put(); line = l; best = MARGIN; }                 // (of one street only its nearest piece counts)
      const past = t < 0 ? i === from[l] && m & 2 : t > 1 && i + 2 === from[l + 1] && m & 4;
      if (past) { const q = Math.sqrt(L), a = Math.abs((x - ax) * uz - (z - az) * ux) / q; d = Math.hypot((t < 0 ? -t : t - 1) * q, Math.max(0, a - wide)); mid = Math.min(1, a / wide); }
      else { const q = Math.hypot(x - ax - s * ux, z - az - s * uz); d = Math.max(0, q - wide); mid = Math.min(1, q / wide); }      // (mid: two that overlap: the one in whose middle one is)
      if (d + 0.35 * mid < best) { best = d + 0.35 * mid; to = Math.min(h + d * SLOPE, Math.max(h - d * SLOPE, y)); }
    }
    put(); if (!all) return y; const e = Math.min(1, (MARGIN - close) / 5); return Math.min(close > 0.36 ? Math.min(lid, side) : on > lid + 0.6 ? Infinity : lid, y + (sum / all - y) * e * e * (3 - 2 * e));
  };
}

// Smooth (Catmull-Rom) lookup in one of the height grids; at the edge the last value goes on
function height(g, x, z) {
  const { nx, nz, a, k } = g;
  const u = Math.min(nx - 1.001, Math.max(0, (x - g.x0) / g.cell - 0.5)), v = Math.min(nz - 1.001, Math.max(0, (z - g.z0) / g.cell - 0.5));
  const i = u | 0, j = v | 0, s = u - i, t = v - j;
  const a0 = ((2 - s) * s - 1) * s / 2, a1 = ((3 * s - 5) * s * s + 2) / 2, a2 = ((4 - 3 * s) * s + 1) * s / 2, a3 = (s - 1) * s * s / 2;
  const b0 = ((2 - t) * t - 1) * t / 2, b1 = ((3 * t - 5) * t * t + 2) / 2, b2 = ((4 - 3 * t) * t + 1) * t / 2, b3 = (t - 1) * t * t / 2;
  const i0 = i > 0 ? i - 1 : 0, i2 = i + 1, i3 = i + 2 < nx ? i + 2 : nx - 1;
  const row = (q) => { const r = nx * (q < 0 ? 0 : q < nz ? q : nz - 1); return a0 * a[r + i0] + a1 * a[r + i] + a2 * a[r + i2] + a3 * a[r + i3]; };
  return k * (b0 * row(j - 1) + b1 * row(j) + b2 * row(j + 1) + b3 * row(j + 2));
}

// A place seen from a landing site (ox, oz) metres from its centre: everything in the site's own metres
export function placeAt(place, ox, oz) {
  const { near, far, cover, built, wide, coverN: N } = place, half = near.half, box = wide && [wide.x0, wide.x1, wide.z0, wide.z1], fine = { x0: -half, z0: -half, cell: 2 * half / N, nx: N, a: cover };
  const look = (g, X, Z) => { const i = Math.floor((X - g.x0) / g.cell), j = Math.floor((Z - g.z0) / g.cell); return i < 0 || i >= g.nx || j < 0 ? undefined : g.a[j * g.nx + i]; };
  const within = (X, Z) => Math.max(Math.abs(X), Math.abs(Z)) < half;
  // the country around the fine square: every 150 m, and in the wide rectangle every 25 m
  function around(X, Z) {
    const e = inside(box, X, Z) / 600; if (e <= 0) return height(far, X, Z); const h = height(wide.height, X, Z); if (e >= 1) return h;
    const k = e * e * (3 - 2 * e); return h * k + height(far, X, Z) * (1 - k);
  }
  return {
    place, ox, oz, water: place.water,
    height(x, z) {
      const X = x + ox, Z = z + oz, m = Math.max(Math.abs(X), Math.abs(Z)) / half;
      if (m >= 0.98) return around(X, Z);
      const h = height(near, X, Z);
      if (m <= 0.85) return h;
      const t = (m - 0.85) / 0.13, k = t * t * (3 - 2 * t);
      return h * (1 - k) + around(X, Z) * k;
    },
    // is there a map of what grows and stands there; and what it says
    mapped(x, z) { return within(x + ox, z + oz) || inside(box, x + ox, z + oz) > 0; },
    // (the satellite's map, and what people have mapped in more detail; the river comes from the first, as the heights fit that)
    cover(x, z) { const X = x + ox, Z = z + oz, c = (within(X, Z) ? look(fine, X, Z) : wide && look(wide.cover, X, Z)) ?? COVER.field; return c === COVER.water || !place.land ? c : COVERED[kindOf(place.land.at(X, Z))] ?? c; },
    built(x, z) { const X = x + ox, Z = z + oz; return (within(X, Z) ? look(built, X, Z) : wide && look(wide.built, X, Z)) === 1; },
    // the frame of the ground may be hung up anew there (surface.js): well inside of what is measured, m from its edge
    holds(x, z, room = 1500) { return !!wide && (Math.max(Math.abs(x + ox), Math.abs(z + oz)) < half - room || inside(box, x + ox, z + oz) > room); },
  };
}
