// Where the Moon and the Sun really stand at a date, and what the Moon's shadow does to the Earth. No three.js in here:
// it also runs in the tests.
//
// The Moon after Meeus, Astronomical Algorithms (2nd ed.), chapter 47: the largest terms of the lunar theory ELP-2000/82.
// The Sun after the largest terms of VSOP87 (the same book, appendix III). How well they do is checked in
// tests/eclipse.test.mjs against NASA's published eclipses.
//
// Axes. ecl: ecliptic and equinox of J2000, as in the physics (x to the equinox, z to the ecliptic's north).
// earth: fixed to the Earth (x: longitude 0, y: 90° east, z: north pole), kilometres from its centre.
const D = Math.PI / 180, TURN = 2 * Math.PI;
export const EARTH_KM = 6378.137, FLAT = 1 / 298.257223563, SUN_KM = 696000;
// The Moon's rim is mountainous. For the length of totality the mean radius of its valleys counts, as in NASA's tables
export const MOON_KM = 0.272281 * EARTH_KM;
const AU = 149597870.7, OBLIQUITY = 23.4392911 * D;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const wrap = (x) => x - TURN * Math.round(x / TURN);

// ---- time ---------------------------------------------------------------------------------------------------------------
// Terrestrial time minus universal time, s: the Earth turns a little unevenly. Measured up to 2026, then a guess that
// nobody can make much better (every second moves a shadow by 460 m at the equator).
const DELTA_T = [[1900, -3], [1920, 21], [1940, 24], [1950, 29], [1960, 33], [1970, 40], [1980, 50.5], [1990, 56.9], [2000, 63.8], [2005, 64.7], [2010, 66.1], [2015, 67.6], [2020, 69.4], [2026, 69.1], [2050, 85], [2100, 160]];
export function deltaT(ms) {
  const y = 2000 + (ms - Date.UTC(2000, 0, 1)) / 31556952000, n = DELTA_T.length;
  if (y <= DELTA_T[0][0] || y >= DELTA_T[n - 1][0]) return -20 + 32 * ((y - 1820) / 100) ** 2 - (y > 2000 ? 71 : -2);
  const k = DELTA_T.findIndex(([at]) => at > y), [a, s] = DELTA_T[k - 1], [b, t] = DELTA_T[k];
  return s + (t - s) * (y - a) / (b - a);
}
const centuries = (ms) => (ms / 86400000 + 2440587.5 - 2451545) / 36525;                  // universal time
const dynamic = (ms) => centuries(ms + 1000 * deltaT(ms));                                  // terrestrial time

// how far the equinox has moved along the ecliptic since J2000, radians
export const precession = (ms) => { const T = centuries(ms); return (5029.0966 * T + 1.1116 * T * T) / 3600 * D; };

// ---- the Moon and the Sun, seen from the Earth's centre: ecliptic of the date, radians and km --------------------------------
// D, M, M', F, longitude (1e-6 degrees, sine), distance (m, cosine)
const LR = [
  0,0,1,0,6288774,-20905355, 2,0,-1,0,1274027,-3699111, 2,0,0,0,658314,-2955968, 0,0,2,0,213618,-569925, 0,1,0,0,-185116,48888,
  0,0,0,2,-114332,-3149, 2,0,-2,0,58793,246158, 2,-1,-1,0,57066,-152138, 2,0,1,0,53322,-170733, 2,-1,0,0,45758,-204586,
  0,1,-1,0,-40923,-129620, 1,0,0,0,-34720,108743, 0,1,1,0,-30383,104755, 2,0,0,-2,15327,10321, 0,0,1,2,-12528,0,
  0,0,1,-2,10980,79661, 4,0,-1,0,10675,-34782, 0,0,3,0,10034,-23210, 4,0,-2,0,8548,-21636, 2,1,-1,0,-7888,24208,
  2,1,0,0,-6766,30824, 1,0,-1,0,-5163,-8379, 1,1,0,0,4987,-16675, 2,-1,1,0,4036,-12831, 2,0,2,0,3994,-10445,
  4,0,0,0,3861,-11650, 2,0,-3,0,3665,14403, 0,1,-2,0,-2689,-7003, 2,0,-1,2,-2602,0, 2,-1,-2,0,2390,10056,
  1,0,1,0,-2348,6322, 2,-2,0,0,2236,-9884, 0,1,2,0,-2120,5751, 0,2,0,0,-2069,0, 2,-2,-1,0,2048,-4950,
  2,0,1,-2,-1773,4130, 2,0,0,2,-1595,0, 4,-1,-1,0,1215,-3958, 0,0,2,2,-1110,0, 3,0,-1,0,-892,3258,
  2,1,1,0,-810,2616, 4,-1,-2,0,759,-1897, 0,2,-1,0,-713,-2117, 2,2,-1,0,-700,2354, 2,1,-2,0,691,0,
  2,-1,0,-2,596,0, 4,0,1,0,549,-1423, 0,0,4,0,537,-1117, 4,-1,0,0,520,-1571, 1,0,-2,0,-487,-1739,
  2,1,0,-2,-399,0, 0,0,2,-2,-381,-4421, 1,1,1,0,351,0, 3,0,-2,0,-340,0, 4,0,-3,0,330,0,
  2,-1,2,0,327,0, 0,2,1,0,-323,1165, 1,1,-1,0,299,0, 2,0,3,0,294,0, 2,0,-1,-2,0,8752];
// D, M, M', F, latitude (1e-6 degrees, sine)
const LAT = [
  0,0,0,1,5128122, 0,0,1,1,280602, 0,0,1,-1,277693, 2,0,0,-1,173237, 2,0,-1,1,55413, 2,0,-1,-1,46271, 2,0,0,1,32573, 0,0,2,1,17198,
  2,0,1,-1,9266, 0,0,2,-1,8822, 2,-1,0,-1,8216, 2,0,-2,-1,4324, 2,0,1,1,4200, 2,1,0,-1,-3359, 2,-1,-1,1,2463, 2,-1,0,1,2211,
  2,-1,-1,-1,2065, 0,1,-1,-1,-1870, 4,0,-1,-1,1828, 0,1,0,1,-1794, 0,0,0,3,-1749, 0,1,-1,1,-1565, 1,0,0,1,-1491, 0,1,1,1,-1475,
  0,1,1,-1,-1410, 0,1,0,-1,-1344, 1,0,0,-1,-1335, 0,0,3,1,1107, 4,0,0,-1,1021, 4,0,-1,1,833, 0,0,1,-3,777, 4,0,-2,1,671,
  2,0,0,-3,607, 2,0,2,-1,596, 2,-1,1,-1,491, 2,0,-2,1,-451, 0,0,3,-1,439, 2,0,2,1,422, 2,0,-3,-1,421, 2,1,-1,1,-366,
  2,1,0,1,-351, 4,0,0,1,331, 2,-1,1,1,315, 2,-2,0,-1,302, 0,0,1,3,-283, 2,1,1,-1,-229, 1,1,0,-1,223, 1,1,0,1,223,
  0,1,-2,-1,-220, 2,1,-1,-1,-220, 1,0,1,1,-185, 2,-1,-2,-1,181, 0,1,2,1,-177, 4,0,-2,-1,176, 4,-1,-1,-1,166, 1,0,1,-1,-164,
  4,0,1,-1,132, 1,0,-1,-1,-119, 4,-1,0,-1,115, 2,-2,0,1,107];
export function moonAt(ms) {
  const T = dynamic(ms), T2 = T * T, T3 = T2 * T;
  const L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841;
  const d = (297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868) * D, m = (357.5291092 + 35999.0502909 * T - 0.0001536 * T2) * D;
  const n = (134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699) * D, f = (93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000) * D;
  const a1 = (119.75 + 131.849 * T) * D, a2 = (53.09 + 479264.29 * T) * D, a3 = (313.45 + 481266.484 * T) * D, l = L * D;
  const e = 1 - 0.002516 * T - 0.0000074 * T2, E = [1, e, e * e];
  let lon = 3958 * Math.sin(a1) + 1962 * Math.sin(l - f) + 318 * Math.sin(a2), km = 385000560;
  let lat = -2235 * Math.sin(l) + 382 * Math.sin(a3) + 175 * (Math.sin(a1 - f) + Math.sin(a1 + f)) + 127 * Math.sin(l - n) - 115 * Math.sin(l + n);
  for (let k = 0; k < LR.length; k += 6) {
    const a = LR[k] * d + LR[k + 1] * m + LR[k + 2] * n + LR[k + 3] * f, w = E[Math.abs(LR[k + 1])];
    lon += LR[k + 4] * w * Math.sin(a); km += LR[k + 5] * w * Math.cos(a);
  }
  for (let k = 0; k < LAT.length; k += 5) lat += LAT[k + 4] * E[Math.abs(LAT[k + 1])] * Math.sin(LAT[k] * d + LAT[k + 1] * m + LAT[k + 2] * n + LAT[k + 3] * f);
  return { lon: wrap((L + lon * 1e-6) * D), lat: lat * 1e-6 * D, km: km / 1000 };
}

// amplitude (1e-8), phase, frequency (radians per thousand years)
const SUN_L = [[
  175347046,0,0, 3341656,4.6692568,6283.07585, 34894,4.6261,12566.1517, 3497,2.7441,5753.3849, 3418,2.8289,3.5231, 3136,3.6277,77713.7715,
  2676,4.4181,7860.4194, 2343,6.1352,3930.2097, 1324,0.7425,11506.7698, 1273,2.0371,529.691, 1199,1.1096,1577.3435, 990,5.233,5884.927,
  902,2.045,26.298, 857,3.508,398.149, 780,1.179,5223.694, 753,2.533,5507.553, 505,4.583,18849.228, 492,4.205,775.523, 357,2.92,0.067,
  317,5.849,11790.629, 284,1.899,796.298, 271,0.315,10977.079, 243,0.345,5486.778, 206,4.806,2544.314, 205,1.869,5573.143, 202,2.458,6069.777],
[628331966747,0,0, 206059,2.678235,6283.07585, 4303,2.6351,12566.1517, 425,1.59,3.523], [52919,0,0, 8720,1.0721,6283.0758]];
const SUN_R = [[
  100013989,0,0, 1670700,3.0984635,6283.07585, 13956,3.05525,12566.1517, 3084,5.1985,77713.7715, 1628,1.1739,5753.3849, 1576,2.8469,7860.4194,
  925,5.453,11506.77, 542,4.564,3930.21, 472,3.661,5884.927, 346,0.964,5507.553], [103019,1.10749,6283.07585, 1721,1.0644,12566.1517]];
const SUN_B = [[280,3.199,84334.662, 102,5.422,5507.553, 80,3.88,5223.69, 44,3.7,2352.87]];
const series = (rows, t) => rows.reduce((s, a, p) => { let x = 0; for (let k = 0; k < a.length; k += 3) x += a[k] * Math.cos(a[k + 1] + a[k + 2] * t); return s + x * t ** p; }, 0) * 1e-8;
// as one sees it: moved by the Earth's own speed (aberration), which is also where its light and so the shadow comes from
export function sunAt(ms) {
  const t = dynamic(ms) / 10, r = series(SUN_R, t);
  return { lon: wrap(series(SUN_L, t) + Math.PI - 20.4898 / 3600 * D / r - 0.09033 / 3600 * D), lat: -series(SUN_B, t), km: r * AU };
}

// ---- the Earth ------------------------------------------------------------------------------------------------------------
// rows of the turn from ecl to earth
export function earthAxes(ms) {
  const T = centuries(ms), days = 36525 * T;
  const spin = (280.46061837 + 360.98564736629 * days + 0.000387933 * T * T) * D, p = precession(ms), eps = OBLIQUITY - 46.815 / 3600 * D * Math.max(-50, Math.min(50, T));
  const cs = Math.cos(spin), ss = Math.sin(spin), ce = Math.cos(eps), se = Math.sin(eps), cp = Math.cos(p), sp = Math.sin(p);
  const turn = (v) => { const y = ce * v[1] + se * v[2], z = -se * v[1] + ce * v[2]; return [v[0] * cp + y * sp, -v[0] * sp + y * cp, z]; };   // equator of the date -> ecl
  return [turn([cs, ss, 0]), turn([-ss, cs, 0]), turn([0, 0, 1])];
}
// a place at sea level, degrees -> km
export function placeAt(lat, lon) {
  const s = Math.sin(lat * D), c = Math.cos(lat * D), e2 = FLAT * (2 - FLAT), N = EARTH_KM / Math.sqrt(1 - e2 * s * s);
  return [N * c * Math.cos(lon * D), N * c * Math.sin(lon * D), N * (1 - e2) * s];
}

// The Moon's place seen from the Earth's centre (ecl, km) for a page whose Sun stands in the direction `sun` (ecl): beside
// that Sun just as the real Moon stands beside the real one. The page's planets follow mean orbits that are good to about
// half a minute of arc, which would throw the shadow off by tens of kilometres.
export function moonBeside(ms, sun) {
  const m = moonAt(ms), s = sunAt(ms), lon = Math.atan2(sun[1], sun[0]) + m.lon - s.lon, lat = Math.asin(sun[2] / len(sun)) + m.lat - s.lat;
  return [m.km * Math.cos(lat) * Math.cos(lon), m.km * Math.cos(lat) * Math.sin(lon), m.km * Math.sin(lat)];
}

// ---- the shadow --------------------------------------------------------------------------------------------------------------
// the real Sun and Moon in the axes `earth`
export function skyOf(ms) {
  const A = earthAxes(ms), s = sunAt(ms), l = s.lon - precession(ms), sun = [s.km * Math.cos(s.lat) * Math.cos(l), s.km * Math.cos(s.lat) * Math.sin(l), s.km * Math.sin(s.lat)];
  const moon = moonBeside(ms, sun);
  return { sun: A.map((r) => dot(r, sun)), moon: A.map((r) => dot(r, moon)) };
}

// share of the Sun's disc that is covered. rs, rm: angular radii, d: between the middles
export function covered(rs, rm, d) {
  if (d >= rs + rm) return 0;
  if (d <= Math.abs(rm - rs)) return rm >= rs ? 1 : (rm / rs) ** 2;
  const a = Math.acos(Math.max(-1, Math.min(1, (d * d + rs * rs - rm * rm) / (2 * d * rs)))), b = Math.acos(Math.max(-1, Math.min(1, (d * d + rm * rm - rs * rs) / (2 * d * rm))));
  return (rs * rs * (a - Math.sin(2 * a) / 2) + rm * rm * (b - Math.sin(2 * b) / 2)) / (Math.PI * rs * rs);
}
// What someone at p (earth, km) sees: directions to Sun and Moon (length 1), their angular radii and distance from one
// another, the share of the Sun that is covered, and how deep inside (> 0) or outside the rim of totality one is, radians
export function seenFrom({ sun, moon }, p) {
  const s = sub(sun, p), m = sub(moon, p), ls = len(s), lm = len(m), a = s.map((x) => x / ls), b = m.map((x) => x / lm);
  const rs = Math.asin(SUN_KM / ls), rm = Math.asin(MOON_KM / lm), d = 2 * Math.asin(Math.min(1, len(sub(a, b)) / 2));
  return { sun: a, moon: b, rs, rm, d, share: covered(rs, rm, d), inside: rm - rs - d };
}
// The middle of the shadow: { lat, lon, km: radius of the full shadow across the light (negative: the Moon is too far and
// a ring stays), alt: how high the Sun stands there, degrees } or, where the axis misses the Earth, null. miss: by how many
// Earth radii the axis passes its centre.
export function shadowOf({ sun, moon }) {
  const L = sub(moon, sun), l = len(L), u = L.map((x) => x / l), k = 1 / (1 - FLAT);         // the way the light goes; the globe made round
  const o = [moon[0], moon[1], moon[2] * k], v = [u[0], u[1], u[2] * k], a = dot(v, v), b = dot(o, v), c = dot(o, o) - EARTH_KM ** 2, q = b * b - a * c;
  const foot = dot(moon, u), miss = len(sub(moon, u.map((x) => x * foot))) / EARTH_KM;
  if (q < 0) return { miss, hit: null };
  const t = (-b - Math.sqrt(q)) / a, p = moon.map((x, i) => x + t * u[i]);                    // (km behind the Moon)
  const lon = Math.atan2(p[1], p[0]) / D, lat = Math.atan2(p[2], (1 - FLAT) ** 2 * Math.hypot(p[0], p[1])) / D, n = [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)];
  return { miss, hit: { lat, lon, p, km: MOON_KM - t * (SUN_KM - MOON_KM) / l, outer: MOON_KM + t * (SUN_KM + MOON_KM) / l, alt: Math.asin(-dot(n, u)) / D } };
}

// ---- when and where ------------------------------------------------------------------------------------------------------------
const best = (f, a, b) => { const g = (Math.sqrt(5) - 1) / 2; while (b - a > 200) { const c = b - g * (b - a), d = a + g * (b - a); if (f(c) < f(d)) b = d; else a = c; } return (a + b) / 2; };
const missAt = (ms) => shadowOf(skyOf(ms)).miss;
// The next eclipse after ms whose full shadow or ring touches the ground: { ms: when its axis comes closest to the Earth's
// centre, total } (back: the one before)
export function nextEclipse(ms, back = false) {
  const way = back ? -1 : 1, month = 29.530588853 * 86400000;
  const behind = (t) => wrap(moonAt(t).lon - sunAt(t).lon);
  let t = ms - behind(ms) / TURN * month; if (way * (t - ms) < -2 * 86400000) t += way * month;
  for (let k = 0; k < 60; k++, t += way * month) {
    for (let i = 0; i < 3; i++) t -= behind(t) / TURN * month;
    if (Math.abs(moonAt(t).lat) > 1.7 * D) continue;
    const at = best(missAt, t - 7200000, t + 7200000);
    if (way * (at - ms) <= 60000) continue;
    const { hit } = shadowOf(skyOf(at)); if (hit) return { ms: at, total: hit.km > 0 };
  }
  return null;
}
// From when to when the Sun is fully covered (or a ring) at a place: { from, to, max, share } around the eclipse at ms, times
// in ms; from and to are null where it is only partial. alt: how high the Sun stands there in the middle of it, degrees
export function contacts(ms, lat, lon) {
  const p = placeAt(lat, lon), see = (t) => seenFrom(skyOf(t), p), max = best((t) => see(t).d, ms - 9000000, ms + 9000000), top = see(max);
  const full = (t) => { const s = see(t); return Math.abs(s.rm - s.rs) - s.d; };
  const alt = Math.asin(dot(top.sun, [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)])) / D;
  if (full(max) <= 0) return { from: null, to: null, max, share: top.share, alt };
  const edge = (way) => { let a = max, b = max + way * 900000; for (let k = 0; k < 24; k++) { const c = (a + b) / 2; if (full(c) > 0) a = c; else b = c; } return a; };
  return { from: edge(-1), to: edge(1), max, share: top.share, alt };
}
// when the middle of the shadow comes closest to a place, and the point of the central line there: { ms, lat, lon }
export function nearestOnPath(ms, lat, lon) {
  const p = placeAt(lat, lon), at = best((t) => { const h = shadowOf(skyOf(t)); return h.hit ? len(sub(h.hit.p, p)) : 1e5 * h.miss; }, ms - 9000000, ms + 9000000), { hit } = shadowOf(skyOf(at));
  return hit && { ms: at, lat: hit.lat, lon: hit.lon };
}
