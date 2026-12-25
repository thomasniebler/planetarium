// Measured ground (src/earth/data.js) as a part of the planet's field (field.js): fine in the middle, and passing over
// into the made-up shapes around it between 26 and 40 km (where more of the country is measured, further out).
import { leveller, placeAt, roadFinder, ROAD } from '../earth/data.js';
import { noise, smooth } from './noise.js';

const RAD = Math.PI / 180;
// the place's middle and its east and south, in the axes of the planet's map
export function placeAxes(place) {
  const a = place.lat * RAD, o = (place.lon + 180) * RAD, c = [-Math.cos(o) * Math.cos(a), Math.sin(a), Math.sin(o) * Math.cos(a)], e = [Math.sin(o), 0, Math.cos(o)];
  return { c, e, s: [c[2] * e[1] - c[1] * e[2], c[0] * e[2] - c[2] * e[0], c[1] * e[0] - c[0] * e[1]] };
}
// metres east and south of the place's middle, as [x, z]; null on the far side of the planet
export function inPlace(axes, R, u) {
  const d = (v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return d(axes.c) > 0.5 ? [d(axes.e) * R, d(axes.s) * R] : null;
}
export function localGround(place, R) {
  const at = placeAt(place, 0, 0), ax = placeAxes(place), w = place.water, level = place.level && leveller(place.level), road = level ? null : roadFinder(place.roads ?? place.routes), [from, to] = place.wide ? [36500, 41500] : [26000, 40000];
  const bump = (x, z, s, oct) => { let h = 0, a = 0.5; for (let i = 0; i < oct; i++) { h += a * noise(x, z, s + i * 101); a *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; } return h; };
  return {
    place, water: w, axes: ax,
    weight(u) { const p = inPlace(ax, R, u); return p ? smooth(to, from, Math.hypot(p[0], p[1])) : 0; },
    height(u, cell) {
      const [x, z] = inPlace(ax, R, u), h = at.height(x, z), k = w === null ? 1 : smooth(1, 5, h - w);
      if (cell >= 20) return h; if (!(k > 0)) return level ? level(x, z, h) : h;
      let y = h + k * (0.8 * bump(x / 60, z / 60, 17, 3) + 0.15 * bump(x / 9, z / 9, 18, 2));        // only the last metre is made up, and dies down at the water
      if (w === null && cell < 12) {        // in the mountains, crags in the rock faces, too
        const steep = smooth(0.7, 1.5, Math.hypot(at.height(x + 14, z) - h, at.height(x, z + 14) - h) / 14); if (steep > 0) y += steep * (4 * bump(x / 37, z / 37, 19, 3) + 1.2 * bump(x / 8, z / 8, 20, 2));
      }
      if (level) return level(x, z, y); const r = road && road(x, z); return r ? r.h + (y - r.h) * smooth(r.half + 0.8, r.half + ROAD.bank - ROAD.half, r.d) : y;
    },
  };
}
// what of a place a worker needs to know it
export const plainPlace = (p) => ({ lat: p.lat, lon: p.lon, water: p.water, near: p.near, far: p.far, cover: p.cover, coverN: p.coverN, built: p.built, roads: p.roads, routes: p.level ? null : p.routes, level: p.level, wide: p.wide && { x0: p.wide.x0, x1: p.wide.x1, z0: p.wide.z0, z1: p.wide.z1, height: p.wide.height } });
