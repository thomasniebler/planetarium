// The planet's own map, read off as the grids that src/surface/field.js builds the ground from: once coarsely for the
// whole globe, and in fine tiles for wherever one is. bake: from createBaker (src/textures.js); def: the body.
import { TEX } from '../textures.js';
import { FACES } from '../surface/frame.js';
import { readSite, siteAxes } from './site.js';
import { gridSpan, reliefM } from '../surface/field.js';

const COARSE = 262, FINE = 262;
const UNSEEN = new Set(['venus', 'titan', 'sun', 'exo_city']);   // the map shows clouds, haze or streets: it says nothing about the ground
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const hasGroundMap = (def, kind) => kind !== 'gas' && !UNSEEN.has(def.tex);
export const painted = (def) => (def.tex in TEX ? def : { ...def, tex: 'grayrock' });

export function readGrid(bake, def, key, living, n = key.includes('/') ? FINE : COARSE) {
  const R = Math.max(1000, def.radiusKm * 1000), g = gridSpan(key, n), F = FACES[g.f], mx = g.x0 + g.w / 2, my = g.y0 + g.w / 2, k = reliefM(R);
  const a = bake.patch(painted(def), { c: F.c.map((v, i) => v + mx * F.e[i] + my * F.n[i]), e: F.e, n: F.n }, g.w / 2, n), N = n * n;
  const height = Float32Array.from(a.relief, (v) => v * k), ground = new Uint8Array(5 * N), cell = g.w / n * R;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < 4; j++) ground[5 * i + j] = Math.round(a.ground[4 * i + j] * 255);
    if (!living) continue;
    // where the map paints bare rock and snow, the land is mountainous (textures.js: elevation above 0.1 .. 0.28);
    // the real map has true heights: mountainous is where they change quickly
    let rough = smooth(0.1, 0.28, a.relief[i] / 1.6);
    if (a.measured) { const x = i % n, y = (i / n) | 0, at = (p, q) => height[Math.min(n - 1, Math.max(0, q)) * n + Math.min(n - 1, Math.max(0, p))]; rough = smooth(0.006, 0.04, Math.hypot(at(x + 1, y) - at(x - 1, y), at(x, y + 1) - at(x, y - 1)) / (2 * cell)); }
    ground[5 * i + 4] = Math.round(rough * 255);
  }
  return { ...g, height, ground };
}

// clouds or haze that hide the ground from space, m up (the map shows their tops); on a gas giant the deck below the
// height where the pressure is 1 bar
const COVER = { venus: 55000, titan: 60000 };

// A body as src/surface/descent.js wants it. b: the layer's body ({ def, group, mesh, clouds });
// spec(frame, landing, map): what it is like at a place (landing.js); start(u): see descent.js
export function planetOf({ bake, b, key, kind, spec, start = null }) {
  b.mesh.updateWorldMatrix(true, false);
  const def = b.def, m = b.mesh.matrixWorld.elements, k = def.radiusKm * 1000 / b.group.scale.x, gas = kind === 'gas', living = kind === 'terran' || kind === 'ocean', it = painted(def);
  return {
    key, kind, living, gas, real: !def.world, seed: Math.round((def.seed ?? 1) * 1000), R: Math.max(1000, def.radiusKm * 1000), globe: [0, 1, 2].map((r) => [m[r] * k, m[4 + r] * k, m[8 + r] * k]),
    ...(def.terra && { shape: 'desert', snowM: def.snowM }),       // (water and plants on Mars: the shape of the land stays what it was)
    map: hasGroundMap(def, kind), cover: gas ? -1500 : COVER[def.tex] ?? 0, cloudMap: !!b.clouds, cloudTurn: b.clouds ? b.clouds.rotation.y - b.mesh.rotation.y : 0,
    readGrid: (tile) => readGrid(bake, def, tile, living), view: (at, half, n, mode) => bake.view(it, at, half, n, mode),
    specAt: (frame, landing) => spec(frame, landing, readSite(bake, def, siteAxes((v) => v, frame.u0, frame.bx))), start,
  };
}
