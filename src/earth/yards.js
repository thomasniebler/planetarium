// What the ground between the houses is: gardens and lawns, or paving in the old centres and round large halls. The satellite's
// picture cannot say (its pixels of 10 m mix roofs and streets into brown), so it is worked out from the houses themselves;
// invented, but plausible. It travels to the ground's shader in the alpha of the satellite's picture (terrain.js).
import * as THREE from 'three';
import { findCores, sortOf, HALL } from './facade.js';
import { kindOf, LAND } from './land.js';

// What is mapped (land.js) comes first: meadows, lawns and what grows between vines and fruit trees are green, too.
// 0: garden, GREEN: other green ground, NONE: neither, 255: paved with setts; halfway between NONE and that: asphalt
export const NONE = 128, ASPHALT = 200;
const GREEN = { [LAND.meadow]: 30, [LAND.lawn]: 24, [LAND.orchard]: 34, [LAND.vines]: 62, [LAND.plots]: 56 };
// map: { x0, z0, cell, nx } and a: a value for each square, rows from north to south. Lays the surroundings of the houses into it
export function layYards(map, houses) {
  const nz = map.a.length / map.nx; findCores(houses);
  for (const b of houses) {
    const core = b.core, hall = !core && sortOf(b) === HALL, kind = core ? 255 : hall ? ASPHALT : 0, r = Math.hypot(b.l, b.w) / 2 + (core ? 26 : hall ? 14 : 17);
    if (!core && !hall && b.l * b.w < 45) continue;      // (sheds in the fields have no garden)
    for (let j = Math.max(0, Math.floor((b.z - r - map.z0) / map.cell)); j < nz && map.z0 + (j + 0.5) * map.cell < b.z + r; j++) for (let i = Math.max(0, Math.floor((b.x - r - map.x0) / map.cell)); i < map.nx && map.x0 + (i + 0.5) * map.cell < b.x + r; i++) {
      if (Math.hypot(map.x0 + (i + 0.5) * map.cell - b.x, map.z0 + (j + 0.5) * map.cell - b.z) > r) continue; const k = j * map.nx + i; if (kind > map.a[k] || map.a[k] <= NONE) map.a[k] = kind;
    }
  }
}
function empty(g, land) {
  const a = new Uint8Array(g.a.length).fill(NONE); if (land) for (let k = 0; k < a.length; k++) a[k] = GREEN[kindOf(land.at(g.x0 + (k % g.nx + 0.5) * g.cell, g.z0 + (Math.floor(k / g.nx) + 0.5) * g.cell))] ?? NONE;
  return { x0: g.x0, z0: g.z0, cell: g.cell, nx: g.nx, a };
}
// at (x, z), metres from the place's middle: 'garden', 'paved' or null
export function yardAt(place, x, z) {
  const near = Math.max(Math.abs(x), Math.abs(z)) < place.near.half, m = near ? yardsOf(place).near : yardsOf(place).wide; if (!m) return null;
  const i = Math.floor((x - m.x0) / m.cell), j = Math.floor((z - m.z0) / m.cell), v = i < 0 || j < 0 || i >= m.nx ? undefined : m.a[j * m.nx + i]; return v === 0 ? 'garden' : v > NONE ? 'paved' : null;
}
export function yardsOf(place) {
  if (place.yards) return place.yards; const y = place.yards = { near: empty(place.built, place.land), wide: place.wide && empty(place.wide.built, place.land), pictures: [], seen: new Set() };
  layYards(y.near, place.houses); if (y.wide) for (const [k, l] of place.tiles) { y.seen.add(k); layYards(y.wide, l); } return y;
}
// the houses of more squares have arrived
export function moreYards(place) {
  const y = yardsOf(place); if (!y.wide || y.seen.size === place.tiles.size) return;
  for (const [k, l] of place.tiles) if (!y.seen.has(k)) { y.seen.add(k); layYards(y.wide, l); }
  for (const p of y.pictures) if (p.map === y.wide) { fillAlpha(p); p.tex.needsUpdate = true; }
}
// The satellite's picture (rows from south to north, as data.js loads it) as a texture, with the yards in its alpha. One for all materials
function fillAlpha({ map, tex }) {
  const { data, width: w, height: h } = tex.image, nz = map.a.length / map.nx;
  for (let j = 0, k = 3; j < h; j++) { const r = map.nx * (nz - 1 - Math.floor((j + 0.5) / h * nz)); for (let i = 0; i < w; i++, k += 4) data[k] = map.a[r + Math.floor((i + 0.5) / w * map.nx)]; }
}
export function yardPicture(place, img, wide = false) {
  const y = yardsOf(place), map = wide ? y.wide : y.near, was = y.pictures.find((p) => p.map === map); if (was) return was.tex;
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const tex = new THREE.DataTexture(new Uint8Array(g.getImageData(0, 0, img.width, img.height).data.buffer), img.width, img.height, THREE.RGBAFormat);
  Object.assign(tex, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true }); const p = { map, tex }; fillAlpha(p); y.pictures.push(p); return tex;
}

// The satellite's picture as numbers: (X, Z), metres from the place's middle → [r, g, b], evened out over about 2 pixels so that borders
// run smoothly; null where it is not (yet) there
export function pictureAt(place, X, Z) {
  const y = yardsOf(place), near = Math.max(Math.abs(X), Math.abs(Z)) < place.near.half - 20, map = near ? y.near : y.wide, p = map && y.pictures.find((q) => q.map === map); if (!p) return null;
  const { data, width: w, height: h } = p.tex.image, nz = map.a.length / map.nx, u = (X - map.x0) / (map.cell * map.nx) * w - 0.5, v = h - 0.5 - (Z - map.z0) / (map.cell * nz) * h, i = Math.floor(u), j = Math.floor(v); if (i < 1 || j < 1 || i >= w - 2 || j >= h - 2) return null;
  const out = [0, 0, 0]; let sum = 0;
  for (let a = i - 1; a <= i + 2; a++) for (let b = j - 1; b <= j + 2; b++) { const m = Math.max(0, 1.5 - Math.abs(a - u)) * Math.max(0, 1.5 - Math.abs(b - v)), k = 4 * (b * w + a); sum += m; for (let c = 0; c < 3; c++) out[c] += m * data[k + c]; }
  return out.map((c) => c / sum);
}
