// A solar eclipse for someone on the ground: what stands where in the sky, how dark it is here, and how dark a few
// kilometres on, so that one sees the edge of the shadow coming. Where Sun, Moon and shadow are is worked out
// (src/solar/eclipse.js). How the eye copes with the dark, the shape of the corona and its colours are chosen to look
// like photographs. No three.js in here.
import { placeAt, seenFrom, shadowOf } from '../solar/eclipse.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const map = (v) => [v[0], v[2], -v[1]];                 // the Earth's axes -> those of its map (frame.js)
// what is left of daylight in the full shadow: the corona, and air in the sunlight beyond the horizon
export const DARK = 0.0016;
const FAR = 2500;                                       // km: no edge to be seen from further away

// sky: { sun, moon } in the Earth's axes, km. u: the place on the map. Directions in the map's axes, distances in km
export function viewFrom(sky, u) {
  const lat = Math.asin(Math.max(-1, Math.min(1, u[1]))) * 180 / Math.PI, lon = Math.atan2(-u[2], u[0]) * 180 / Math.PI;
  const p = placeAt(lat, lon), s = seenFrom(sky, p), { hit } = shadowOf(sky);
  const v = { lat, lon, sun: map(s.sun), moon: map(s.moon), rs: s.rs, rm: s.rm, d: s.d, share: s.share, inside: s.inside, total: s.share >= 1, light: Math.max(DARK, 1 - s.share), seen: 1, shadow: null };
  v.seen = v.light * eyeGain(v.light);
  if (hit) {
    const to = hit.p.map((x, k) => x - p[k]), km = Math.hypot(...to);
    if (km < FAR) v.shadow = { to: map(to), km, radius: Math.abs(hit.km), floor: hit.km > 0 ? DARK : Math.max(DARK, 1 - (s.rm / s.rs) ** 2), stretch: 1 / Math.max(0.1, Math.sin(hit.alt * Math.PI / 180)), fall: 4 / Math.PI / Math.max(500, hit.outer - Math.abs(hit.km)) };
  }
  return v;
}
// How much wider the eye opens for so much light. It copes with most of the loss: at nine tenths covered one has hardly
// noticed, and the last seconds are all the more sudden.
export const eyeGain = (light) => Math.min(60, light ** -0.68);
export const coronaShown = (v) => smooth(0.985, 1, v.share);

// Shared by everything that draws air (ATMO_GLSL): light at a point so many km east and south of the eye, against the light here
export const UMBRA_GLSL = /* glsl */`
uniform vec4 uUmb, uUmbAx; uniform float uUmbHere;   // uUmb: middle (km from the eye), radius, light per km outside; uUmbAx: long axis, its stretch, light inside
float umbra(vec2 km) {
  if (uUmbHere <= 0.0) return 1.0;
  vec2 q = km - uUmb.xy; q = vec2(dot(q, uUmbAx.xy) / uUmbAx.z, dot(q, vec2(-uUmbAx.y, uUmbAx.x)));
  float r = min(1.0, uUmbAx.w + uUmb.w * max(length(q) - uUmb.z, 0.0)) / uUmbHere;
  return r > 1.0 ? r / (1.0 + (r - 1.0) / 11.0) : max(r, 0.03);      // (as far as an eye can take it in at once)
}`;

// for the dome (sky.js): the corona, the red rim, the last bead of sunlight and the sunset all the way round
export const CORONA_GLSL = /* glsl */`
uniform vec4 uMoonAt, uCorona; uniform float uDisc;  // uMoonAt: direction, angular radius; uCorona: brightness, bead, ring of sunset, how dark
vec3 corona(vec3 d, vec3 sun, float rs) {
  vec3 ax = normalize(cross(sun, vec3(0.31, 0.9, 0.3))), ay = cross(sun, ax);
  vec2 p = vec2(dot(d, ax), dot(d, ay)) / rs; float r = length(p), rm = length(d - uMoonAt.xyz) / uMoonAt.w;
  if (r > 16.0 || dot(d, sun) < 0.0) return vec3(0.0);
  vec2 n = p / max(r, 1e-4); float R = max(r, 1.0);
  // helmet streamers along the Sun's equator, fine plumes at its poles
  float wide = sfbm(n * 1.7 + 4.0), fine = sfbm(n * 9.0 + vec2(0.0, 0.12 * R)), hair = sfbm(n * 30.0 + 0.2 * R);
  float eq = n.x * n.x, stream = smoothstep(0.42, 0.8, 0.62 * wide + 0.42 * eq);
  float k = 1.5 * pow(R, -5.0) + (0.25 + 0.95 * stream) * pow(R, -2.9 + 1.0 * stream) * (0.55 + 0.6 * fine + 0.35 * (hair - 0.5));
  k = (k + 0.1 * exp(-R * 0.28)) * smoothstep(16.0, 5.0, r);
  vec3 c = k * mix(vec3(1.0, 0.96, 0.9), vec3(0.62, 0.78, 1.0), smoothstep(1.2, 4.5, r));
  // hydrogen at the Sun's rim: a thin red line, and flames that stand on it
  float flame = pow(sfbm(n * 5.0 + 11.0), 5.0) * 1.6;
  c += vec3(1.0, 0.1, 0.24) * 1.5 * (smoothstep(1.022, 1.0, r) + smoothstep(1.02 + flame, 1.0, r) * smoothstep(0.02, 0.1, flame));
  return c * uCorona.x * smoothstep(0.985, 1.004, rm);
}
// where the last of the Sun looks past the Moon
vec3 bead(vec3 d, vec3 sun, float rs) {
  vec3 at = normalize(sun + normalize(sun - uMoonAt.xyz + 1e-9) * rs); vec3 v = d - at; float a = length(v) / rs;
  vec3 ax = normalize(cross(sun, vec3(0.0, 1.0, 0.01))); float w = atan(dot(v, cross(sun, ax)), dot(v, ax));
  float ray = pow(abs(cos(w * 3.0 + 0.5)), 40.0);
  return vec3(1.0, 0.95, 0.86) * uCorona.y * (2.2 * exp(-a * a * 9.0) + 0.9 * exp(-a * 1.3) + 0.22 * exp(-a * 0.22) + 0.55 * ray * exp(-a * 0.4));
}
// the sky in the shadow: indigo above, and round the whole horizon the light of the places that still have the Sun
vec3 dusk(vec3 col, vec3 d, float lift) {
  if (uUmbHere <= 0.0) return col;
  float up = max(lift, 0.0), seen = umbra(d.xz / max(length(d.xz), 1e-3) * min(9.0 * length(d.xz) / max(up, 0.03), 190.0));
  col *= seen; float low = exp(-up * 7.0), l = dot(col, vec3(0.3, 0.5, 0.2)), dark = uCorona.w;
  vec3 warm = mix(vec3(1.45, 0.42, 0.62), vec3(1.9, 0.8, 0.12), exp(-up * 9.0));
  vec3 tint = mix(vec3(0.42, 0.5, 1.5), warm, low);
  return mix(col, l * tint * (1.0 + 0.9 * low), dark * 0.9);
}`;
