// The place one lands on, read off the planet's own map: the pattern that paints the globe (src/textures.js) is
// evaluated once more in a square around the landing site, and the ground takes its kind, colours and large shapes
// from it. So a landing on a polar cap is on ice, one in the green is in the green, a coast seen from above runs the
// same way on foot, and a gas giant's clouds have the colour of the band one came down in.
// The map only holds large shapes (on a planet the size of the Earth down to about 30 km). Everything smaller is
// made up to suit (src/surface/terrain.js).
import { TEX } from '../textures.js';

const N = 64;
const SAND = [0.75, 0.72, 0.55];                     // the map's own beach colour
const UNSEEN = new Set(['venus', 'titan', 'sun']);   // the map shows clouds or haze: it says nothing about the ground

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// how far the ground is drawn, m (beyond the horizon, so that mountains stand above it)
export const groundRange = (radiusM) => Math.min(40000, Math.max(500, Math.sqrt(2 * radiusM * 160) * 1.3));
// height of one unit of the map's relief, m (chosen, not measured: gentle enough to walk, steep enough to see)
const reliefM = (radiusM) => Math.min(20000, 0.012 * radiusM);

// Directions in the globe's own axes. turnBack: a function that takes a vector from the layer's axes to the globe's
// (undoing its spin, tilt and flattening); up, east: unit vectors in the layer's axes.
export function siteAxes(turnBack, up, east) {
  const c = unit(turnBack(up)), e0 = turnBack(east), k = dot(e0, c), e = unit(e0.map((x, i) => x - k * c[i]));
  return { c, e, n: cross(c, e) };
}
// latitude and longitude on the map, degrees (longitude 0..360 from the map's left edge)
export function siteLatLon(c) {
  return { lat: Math.asin(Math.max(-1, Math.min(1, c[1]))) * 180 / Math.PI, lon: ((Math.atan2(c[2], -c[0]) * 180) / Math.PI + 360) % 360 };
}

// bake: from createBaker; def: the body, as it was painted. Returns null where the map cannot tell.
// (the Earth's map is a real one, where the baker has it: see src/earth/data.js)
export function readSite(bake, def, at) {
  if (UNSEEN.has(def.tex) || def.tex === 'exo_city') return null;
  const painted = def.tex in TEX ? def : { ...def, tex: 'grayrock' };
  const R = Math.max(1000, def.radiusKm * 1000);
  return { ...siteLatLon(at.c), near: bake.patch(painted, at, (groundRange(R) * 1.05) / R, N), wide: bake.patch(painted, at, 0.12, 24) };
}

// average of k channels over the samples that pass; null if none does
function mean(a, k, ok = () => true) {
  const out = new Array(k).fill(0); let m = 0;
  for (let i = 0; i < a.length / k; i++) if (ok(i)) { m++; for (let j = 0; j < k; j++) out[j] += a[k * i + j]; }
  return m ? out.map((x) => x / m) : null;
}
const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];

// The surface description of landing.js, adapted to the site.
export function applySite(spec, site) {
  if (!site) return spec;
  const { near, wide } = site, n = near.n, R = Math.max(1000, spec.radiusKm * 1000);
  const centre = (i) => Math.abs((i % n) - (n - 1) / 2) < 3 && Math.abs(Math.floor(i / n) - (n - 1) / 2) < 3;
  const [sea, ice, dry, hot] = mean(near.ground, 4, centre);
  // the ground's colour here, and a second one for contrast: the darker or the lighter part of the region around,
  // whichever differs more. Seas and glowing lava are not ground.
  const isGround = (p) => (i) => p.ground[4 * i] < 0.5 && p.ground[4 * i + 3] < 0.15 && (ice > 0.5) === (p.ground[4 * i + 1] > 0.5);
  // (on a coast the map paints a broad beach: there the colour of all the land in sight, or everything would be sand)
  const beach = (i) => !near.real && near.ground[4 * i] < 0.5 && near.relief[i] < 0.02 && near.relief[i] > -0.001;
  const living = spec.kind === 'terran' || spec.kind === 'ocean';
  const here = mean(near.rgb, 3, (i) => centre(i) && isGround(near)(i) && !(living && beach(i)))
    ?? mean(near.rgb, 3, (i) => isGround(near)(i) && !(living && beach(i))) ?? mean(near.rgb, 3, isGround(near));
  const around = [];
  for (let i = 0; i < wide.n * wide.n; i++) if (isGround(wide)(i)) around.push([...wide.rgb.slice(3 * i, 3 * i + 3)]);
  around.sort((a, b) => lum(a) - lum(b));
  const part = (list) => mean(list.flat(), 3);
  const third = Math.max(1, Math.floor(around.length / 3));
  let second = null;
  if (here && around.length) {
    const lo = part(around.slice(0, third)), hi = part(around.slice(-third));
    second = lum(here) - lum(lo) > lum(hi) - lum(here) ? lo : hi;
  }

  const out = { ...spec, colors: { ...spec.colors }, life: { ...spec.life }, seed: Math.round(spec.bodySeed * 1000) + Math.round(site.lat * 20) * 7207 + Math.round(site.lon * 20) };
  const c = out.colors, info = { lat: site.lat, lon: site.lon, what: null, real: !!near.real };
  out.site = info;
  out.airKind = spec.kind;
  if (spec.kind === 'gas') {
    c.ground = here ?? c.ground; c.ground2 = second ?? c.ground2;
    if (c.haze) c.haze = c.haze.map((x, k) => (x + c.ground[k]) / 2);
    info.what = 'clouds'; return out;
  }
  const icy = mean(wide.ground, 4)[1];   // ice in the region around
  if (ice > 0.5) {
    // on the real Earth: ice sheets, the frozen Arctic Ocean, and land that is only covered with snow in the picture
    const lon = ((site.lon + 180) % 360) - 180, geo = lon < -180 ? lon + 360 : lon;
    out.kind = 'ice'; info.what = near.real && site.lat > -60 && !(site.lat > 60 && geo > -73 && geo < -11) && near.relief.some((x) => x > 0.0005) ? 'snow' : 'ice cap';
    out.tempK = spec.tempK > 265 ? 262 : Math.min(spec.tempK, 150);   // water ice, or on a cold world like Mars dry ice
  } else if (living && sea > 0.5) { out.kind = 'ocean'; info.what = icy > 0.03 ? 'cold sea' : 'sea'; }
  else if (living && dry > 0.5) { out.kind = 'desert'; info.what = 'desert'; }
  else if (living) { out.kind = 'terran'; info.what = 'land'; }
  else info.what = { rock: 'rock', desert: 'desert', ice: 'ice', lava: 'lava' }[spec.kind] ?? spec.kind;

  if (out.kind === 'ocean') {
    c.ground2 = spec.colors.ground; c.ground = SAND;
    if (info.what === 'cold sea') { c.ground2 = [0.42, 0.42, 0.36]; c.ground = [0.4, 0.38, 0.36]; out.life.plants = 0; out.tempK = Math.min(spec.tempK, 274); }  // bare shingle
  }
  else {
    // plants keep the soil's colour as their second one; everywhere else both come from the map
    if (out.kind !== 'terran') c.ground2 = second ?? c.ground2;
    c.ground = here ?? c.ground;
    // from space, through the air and with all the shadows between plants, green land is much darker than a meadow is
    if (near.real && out.kind === 'terran' && here) c.ground = here.map((x, i) => 0.5 * spec.colors.ground[i] + 0.5 * Math.min(0.7, x * 0.34 / Math.max(0.06, lum(here))));
    // (pale sand turns grey under a blue sky: its colour a little stronger)
    if (near.real && out.kind === 'desert') for (const q of ['ground', 'ground2']) { const l = lum(c[q]); c[q] = c[q].map((x) => Math.max(0.05, l + (x - l) * 1.6)); }
    // next to a forest the second colour would be green, and so would the stones
    if (living && out.kind === 'desert') c.ground2 = [0.66, 0.58, 0.52].map((x, i) => x * c.ground[i]);
  }

  // the relief as heights in metres (0: sea level, or the site itself where there is no sea in sight)
  const k = reliefM(R), height = Float32Array.from(near.relief, (x, i) => (living && near.ground[4 * i + 1] > 0.5 ? Math.max(6, x * k) : x * k)); // sea ice floats
  let hasSea = false;
  if (living) for (let i = 0; i < n * n; i++) hasSea ||= near.ground[4 * i] > 0.5;
  info.hasSea = hasSea;
  // how the colour changes from here to there, relative to the colour at the site
  const tint = new Float32Array(3 * n * n).fill(1);
  if (here && out.kind !== 'ocean') {
    for (let i = 0; i < n * n; i++) {
      if (near.ground[4 * i] > 0.5 || near.ground[4 * i + 3] > 0.15 || (living && beach(i))) continue;
      for (let j = 0; j < 3; j++) tint[3 * i + j] = Math.max(0.3, Math.min(3, (near.rgb[3 * i + j] + 0.02) / (here[j] + 0.02)));
    }
  }
  // where the map paints bare rock and snow, the land is mountainous (textures.js: elevation above 0.1 .. 0.28)
  // the real map has true heights: mountainous is where they change quickly
  const steep = (i) => { const x = i % n, y = Math.floor(i / n), g = (a, b) => near.relief[Math.min(n - 1, Math.max(0, b)) * n + Math.min(n - 1, Math.max(0, a))]; return Math.hypot(g(x + 4, y) - g(x - 4, y), g(x, y + 4) - g(x, y - 4)) * k / (8 * 2 * near.half * R / n); };
  const rugged = !living ? null : near.real ? Float32Array.from(near.relief, (_, i) => smooth(0.012, 0.07, steep(i))) : Float32Array.from(near.relief, (x) => smooth(0.1, 0.28, x / 1.6));
  const mountain = rugged ? mean(rugged, 1, centre)[0] : 0;
  if (out.kind === 'terran' && mountain > 0.4) info.what = 'mountains';
  if (out.kind === 'terran') out.life.plants = Math.max(0, 1 - 0.8 * mountain - 0.8 * dry);
  // where snow lies all year, roughly: 5.3 km up in the tropics, 2.9 km in the Alps, at sea level near the poles (measured from this map's zero)
  if (near.real) { const zero = hasSea ? 0 : height[(n >> 1) * n + (n >> 1)]; info.snowM = Math.max(60, 5300 * (1 - Math.min(1, Math.max(0, (Math.abs(site.lat) - 30) / 45))) ** 1.5) - zero;
    if (out.kind === 'terran' && info.snowM < 100) { out.kind = 'ice'; out.tempK = 262; out.life.plants = 0; info.what = 'snow'; c.ground = [0.93, 0.95, 0.98]; c.ground2 = [0.8, 0.86, 0.93]; tint.fill(1); }
  }
  info.map = { n, half: near.half * R, height, tint, rugged, heat: hot, cap: ice > 0.5 };
  return out;
}

// Smooth (Catmull-Rom) lookup of one of the map's grids at x (east), z (south) metres from the site
export function gridAt(map, a, x, z) {
  const n = map.n, lim = n - 1.001;
  const u = Math.min(lim, Math.max(0, ((x / map.half + 1) / 2) * n - 0.5)), v = Math.min(lim, Math.max(0, ((1 - z / map.half) / 2) * n - 0.5));
  const i = Math.floor(u), j = Math.floor(v), w = (t) => [((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, ((t - 1) * t * t) / 2];
  const wu = w(u - i), wv = w(v - j);
  let s = 0;
  for (let q = 0; q < 4; q++) {
    const row = n * Math.min(n - 1, Math.max(0, j + q - 1));
    for (let p = 0; p < 4; p++) s += wv[q] * wu[p] * a[row + Math.min(n - 1, Math.max(0, i + p - 1))];
  }
  return s;
}
