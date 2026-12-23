// What it is like to stand on each body of the Solar system, for the surface view (src/surface): the kind of ground,
// the temperature and air pressure where one would stand (the 1-bar level on the giant planets), and colours.
// Temperatures are typical day-side surface values; pressures from NASA fact sheets (Pluto and Triton: their
// thin nitrogen air as measured by New Horizons and Voyager 2).
// The sky above a landing site is worked out from the simulation: where the Sun and every other body are seen from
// that spot, how large, and how much of each is lit.
import { MSUN_KG } from '../bodies.js';
import { applySite } from './site.js';
import { kindIn } from './terraform.js';

const G = 6.674e-11;
// name: [kind, tempK, pressureBar, ground, ground2, sky, haze]
const W = {
  Mercury: ['rock', 440, 0, [0.45, 0.42, 0.4], [0.3, 0.28, 0.27]],
  Venus: ['desert', 737, 92, [0.55, 0.4, 0.25], [0.4, 0.28, 0.18], [0.85, 0.6, 0.3], [0.8, 0.55, 0.3]],
  Earth: ['terran', 288, 1, [0.25, 0.45, 0.18], [0.45, 0.4, 0.3], [0.35, 0.55, 0.9], [0.7, 0.8, 0.95]],
  Moon: ['rock', 250, 0, [0.5, 0.5, 0.5], [0.35, 0.35, 0.36]],
  Mars: ['desert', 210, 0.006, [0.7, 0.38, 0.2], [0.45, 0.25, 0.15], [0.8, 0.6, 0.45], [0.85, 0.65, 0.5]],
  Phobos: ['rock', 233, 0, [0.35, 0.32, 0.3], [0.25, 0.23, 0.22]],
  Deimos: ['rock', 233, 0, [0.38, 0.35, 0.32], [0.28, 0.26, 0.24]],
  Jupiter: ['gas', 165, 1, [0.85, 0.75, 0.6], [0.7, 0.5, 0.35], [0.55, 0.6, 0.75], [0.8, 0.72, 0.6]],
  Io: ['lava', 110, 0, [0.85, 0.75, 0.3], [0.6, 0.45, 0.15]],
  Europa: ['ice', 102, 0, [0.85, 0.8, 0.72], [0.6, 0.45, 0.35]],
  Ganymede: ['ice', 110, 0, [0.55, 0.5, 0.45], [0.75, 0.72, 0.68]],
  Callisto: ['rock', 134, 0, [0.35, 0.3, 0.27], [0.5, 0.47, 0.44]],
  Saturn: ['gas', 134, 1, [0.9, 0.82, 0.6], [0.75, 0.65, 0.45], [0.75, 0.7, 0.5], [0.85, 0.8, 0.6]],
  Enceladus: ['ice', 75, 0, [0.95, 0.97, 1.0], [0.8, 0.85, 0.9]],
  Rhea: ['ice', 76, 0, [0.75, 0.74, 0.72], [0.6, 0.59, 0.57]],
  Titan: ['ice', 94, 1.45, [0.45, 0.35, 0.2], [0.3, 0.22, 0.12], [0.8, 0.5, 0.15], [0.75, 0.5, 0.2]],
  Uranus: ['gas', 76, 1, [0.6, 0.9, 0.92], [0.5, 0.8, 0.85], [0.55, 0.85, 0.9], [0.6, 0.85, 0.9]],
  Titania: ['ice', 70, 0, [0.55, 0.52, 0.5], [0.42, 0.4, 0.38]],
  Oberon: ['ice', 75, 0, [0.5, 0.45, 0.43], [0.38, 0.34, 0.32]],
  Neptune: ['gas', 72, 1, [0.35, 0.5, 0.95], [0.25, 0.38, 0.85], [0.3, 0.45, 0.95], [0.4, 0.55, 0.95]],
  Triton: ['ice', 38, 1.4e-5, [0.85, 0.78, 0.75], [0.7, 0.55, 0.5], null, [0.5, 0.6, 0.9]],
  Ceres: ['rock', 168, 0, [0.32, 0.31, 0.3], [0.45, 0.44, 0.42]],
  Pluto: ['ice', 44, 1.1e-5, [0.9, 0.82, 0.72], [0.6, 0.4, 0.28], null, [0.4, 0.55, 0.9]],
  Charon: ['ice', 53, 0, [0.6, 0.58, 0.56], [0.45, 0.3, 0.25]],
  Haumea: ['ice', 32, 0, [0.95, 0.95, 0.95], [0.8, 0.8, 0.82]],
  Makemake: ['ice', 40, 0, [0.8, 0.6, 0.45], [0.9, 0.85, 0.8]],
  Eris: ['ice', 30, 0, [0.95, 0.95, 0.93], [0.85, 0.85, 0.84]],
};

export const kindOf = (def) => (def.terra ? kindIn(def.terra) : W[def.name]?.[0] ?? 'rock');
// Mars in a year of its terraforming (terraform.js, invented)
const changed = (t, w) => [kindIn(t), t.tempK, t.pressureBar, t.wet ? [0.2, 0.4, 0.13] : w[3], w[4], t.sky, t.haze];
const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const DEG = 180 / Math.PI, AU_LIGHT_S = 499.004784;

// the local frame at a point on a body: x = east, y = up, z = south (all in the layer's axes)
export function localFrame(pole, up) {
  let east = cross(pole, up);
  if (len(east) < 1e-6) east = cross([1, 0, 0], up); // standing on a pole: any direction will do
  east = unit(east);
  const north = cross(up, east);
  return { east, up, north, toLocal: (v) => [dot(v, east), dot(v, up), -dot(v, north)] };
}

// sim: the physics (the Solar system's, or a planetary system's stand-in with the same fields: see exolayer.js);
// i: the body; up: unit vector from its centre to the landing site (layer axes, see pilot.js).
// A body may bring its own description as def.world ({ kind, tempK, pressureBar, colors, life, real }).
// frame: the axes to describe it in (src/surface/frame.js), where they are not simply east, up and south at `up`.
// map: what the planet's map shows at the site (site.js), or nothing for generic ground of the body's kind.
// place: a place on the Earth with measured ground (placeAt in src/earth/data.js); it goes before the map.
export function solarSpec(sim, i, up, { missions = [], pickups = [], tally, host = 'Sun', sunColor = [1, 0.97, 0.9], sunName = 'Sun', map = null, place = null, view = null, frame: local = null } = {}) {
  const defs = sim.defs, def = defs[i], ww = def.world;
  const w = ww ? [ww.kind, ww.tempK, ww.pressureBar, ww.colors.ground, ww.colors.ground2, ww.colors.sky, ww.colors.haze]
    : def.terra ? changed(def.terra, W[def.name]) : W[def.name] ?? ['rock', 150, 0, hex(def.color), hex(def.color)];
  const pos = (j) => { const p = sim.pos; return [p[3 * j], p[3 * j + 2], -p[3 * j + 1]]; };
  const pole = (j) => { const q = sim.pole[j]; return [q[0], q[2], -q[1]]; };
  const R = sim.radius[i], centre = pos(i);
  const site = centre.map((x, k) => x + up[k] * R);
  const frame = local ? { toLocal: local.turnIn } : localFrame(pole(i), up);
  const massKg = sim.mass[i] * MSUN_KG, g = (G * massKg) / (def.radiusKm * 1e3) ** 2;
  const sunV = sub(pos(0), site), sunD = len(sunV);
  const bodies = [];
  for (let j = 1; j < sim.n; j++) {
    if (j === i || !sim.alive[j] || defs[j].guest) continue;
    const v = sub(pos(j), site), d = len(v), ang = 2 * Math.asin(Math.min(1, sim.radius[j] / d)) * DEG;
    // what is worth showing: everything that has a visible disc, the planets, and the body's own family
    const family = sim.parent[j] === i || sim.parent[i] === j || (sim.parent[j] === sim.parent[i] && sim.parent[i] > 0);
    if (ang < 0.004 && !family && sim.isMoon[j]) continue;
    if (ang < 0.0005 && sim.isMoon[j]) continue;
    // lit fraction of the disc: (1 + cos phase angle) / 2
    const toSun = unit(sub(pos(0), pos(j))), toUs = unit(sub(site, pos(j)));
    const b = { id: defs[j].name, name: defs[j].name, dir: frame.toLocal(unit(v)), angularDiameterDeg: ang, color: hex(defs[j].color), lit: (1 + dot(toSun, toUs)) / 2, ring: null };
    if (defs[j].ring) b.ring = { inner: defs[j].ring.inner, outer: defs[j].ring.outer, normal: frame.toLocal(pole(j)) };
    bodies.push(b);
  }
  const earth = ww ? -1 : defs.findIndex((d) => d.name === 'Earth');
  const spec = applySite({
    name: def.name, host, bodySeed: def.seed ?? i, seed: Math.round((def.seed ?? i) * 1000) + Math.round(up[0] * 97 + up[1] * 31),
    kind: w[0], radiusKm: def.radiusKm, g, tempK: w[1], pressureBar: w[2],
    colors: { ground: w[3], ground2: w[4], sky: w[5] ?? null, haze: w[6] ?? null },
    species: { seed: Math.round((def.seed ?? i) * 1000), colors: { ground: w[3], ground2: w[4] } },   // who lives here goes by the planet, not by the place
    sun: { dir: frame.toLocal(unit(sunV)), color: sunColor, angularDiameterDeg: 2 * Math.asin(Math.min(1, sim.radius[0] / sunD)) * DEG, name: sunName },
    sky: { bodies, starSeed: 7 },
    life: ww?.life ?? { aliens: 0, wise: 0, cityDensity: 0 },
    missions, pickups, real: !ww, tally, terra: def.terra ?? null, ...(def.terra && { snowM: def.snowM }),
    earthLightS: earth > 0 && earth !== i && sim.alive[earth] ? len(sub(pos(earth), site)) * AU_LIGHT_S : null,     // how long a message home takes
  }, place ? null : map);
  return place ? { ...spec, place, view, site: { what: 'place', name: place.place.name, lat: map?.lat ?? 0, lon: map?.lon ?? 0, real: true } } : spec;
}

// Würzburg on the Earth at a given time: the unit vector from the Earth's centre (layer axes). The Earth turns once
// per sidereal day; Greenwich sidereal time (IAU 1982, enough here) gives where it has turned to.
export function siteOnEarth(ms, latDeg = 49.79, lonDeg = 9.95) {
  const jd = ms / 86400000 + 2440587.5, gmst = 280.46061837 + 360.98564736629 * (jd - 2451545);
  const ra = (gmst + lonDeg) / DEG, lat = latDeg / DEG, eps = 23.4392911 / DEG;
  const e = [Math.cos(lat) * Math.cos(ra), Math.cos(lat) * Math.sin(ra), Math.sin(lat)];
  const ecl = [e[0], Math.cos(eps) * e[1] + Math.sin(eps) * e[2], -Math.sin(eps) * e[1] + Math.cos(eps) * e[2]];
  return [ecl[0], ecl[2], -ecl[1]]; // physics (x, y, z) -> layer (x, z, -y)
}

// The first moment from ms on at which the Sun stands higher than so many degrees over a place on the Earth, within a day;
// ms itself if it never does. sun: direction from the Earth to the Sun (same axes as siteOnEarth)
export function daylightAt(ms, lat, lon, sun, degrees = 25) {
  const l = Math.hypot(...sun), least = Math.sin(degrees * Math.PI / 180); let best = ms, high = -1;
  for (let k = 0; k < 96; k++) {
    const t = ms + k * 900000, u = siteOnEarth(t, lat, lon), h = (u[0] * sun[0] + u[1] * sun[1] + u[2] * sun[2]) / l;
    if (h > least) return t; if (h > high) { high = h; best = t; }
  }
  return high > 0 ? best : ms;                       // (a winter day in the north: at noon, then)
}
