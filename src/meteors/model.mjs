export const DEG = Math.PI / 180;
export const DAY = 864e5;
const EPOCH_JD = 2451545;
const toJD = ms => ms / DAY + 2440587.5;
export const wrap = (n, period) => ((n % period) + period) % period;

export function equatorial(ra, dec) {
  const a = ra * DEG, d = dec * DEG;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}
const scale = (v, s) => v.map(x => x * s);
const add = (a, b) => a.map((x, i) => x + b[i]);
const norm = v => Math.hypot(...v);
const unit = v => scale(v, 1 / norm(v));
const cross = (a, b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
export const earthAt = lambda => [Math.cos(lambda), Math.sin(lambda), 0];

// Nominal conic inferred at the encounter from a circular Earth orbit and the
// tabulated radiant/speed. Correct atmospheric speed for Earth's escape speed.
export function streamOrbit(shower) {
  const lambda = (shower.lon + 180) * DEG;
  const r = earthAt(lambda), earthVelocity = [-r[1], r[0], 0];
  const [x,y,z] = equatorial(shower.ra, shower.dec);
  const tilt = 23.43928 * DEG, c = Math.cos(tilt), s = Math.sin(tilt);
  const radiant = [x, c*y+s*z, -s*y+c*z];
  const velocity = add(earthVelocity, scale(radiant, -Math.sqrt(shower.speed**2-11.2**2)/29.7847));
  const h = cross(r, velocity), ecc = add(cross(velocity, h), scale(r,-1));
  const e = norm(ecc), p = norm(h)**2;
  const axis = e > 1e-8 ? unit(ecc) : r, other = unit(cross(h, axis));
  const maxAngle = Math.acos(Math.max(-1, Math.min(1, (p/32-1)/Math.max(e,1e-8))));
  return {r, e, p, maxAngle, at(angle) {
    const radius = p/(1+e*Math.cos(angle));
    return add(scale(axis,radius*Math.cos(angle)),scale(other,radius*Math.sin(angle)));
  }};
}

export function horizontal(ra, dec, latitude, longitude, ms) {
  const d = toJD(ms)-EPOCH_JD, t=d/36525;
  const sidereal = 280.46061837+360.98564736629*d+0.000387933*t*t-t*t*t/38710000+longitude;
  const hour = wrap(sidereal-ra,360)*DEG, lat=latitude*DEG, decl=dec*DEG;
  const sinAlt=Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(hour);
  const east=-Math.cos(decl)*Math.sin(hour);
  const north=Math.sin(decl)*Math.cos(lat)-Math.cos(decl)*Math.sin(lat)*Math.cos(hour);
  return {alt:Math.asin(Math.max(-1,Math.min(1,sinAlt)))/DEG, az:wrap(Math.atan2(east,north)/DEG,360)};
}
export const referenceUTC = (s, year = 2026) => Date.UTC(year, s.month-1, s.day, 0);

// --- helpers for the 3D solar-system layer ---------------------------------------------------------
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// "Dec 28–Jan 12" -> [[12,28],[1,12]]
export function activityWindow(shower) {
  return shower.activity.split('–').map(part => {
    const [mon, day] = part.trim().split(' ');
    return [MONTHS.indexOf(mon) + 1, Number(day)];
  });
}
// Is the calendar date of `ms` (UTC) inside the shower's activity window? Windows may wrap over New Year.
export function isActive(shower, ms) {
  const d = new Date(ms), now = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  const [[m0, d0], [m1, d1]] = activityWindow(shower), a = m0 * 100 + d0, b = m1 * 100 + d1;
  return a <= b ? now >= a && now <= b : now >= a || now <= b;
}
// Earth's distance from the Sun (AU) at heliocentric ecliptic longitude lonDeg (J2000 ellipse). The nominal
// conic assumes a circular 1 AU orbit; scaling it by this makes it pass through the real Earth.
export function earthDistance(lonDeg) {
  const a = 1.00000261, e = 0.01671123, perihelion = 102.93768193;
  return a * (1 - e * e) / (1 + e * Math.cos((lonDeg - perihelion) * DEG));
}
// Equatorial coordinates (degrees) of the Sun when its ecliptic longitude is lonDeg.
export function sunEquatorial(lonDeg) {
  const l = lonDeg * DEG, tilt = 23.43928 * DEG;
  return { ra: wrap(Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)) / DEG, 360), dec: Math.asin(Math.sin(tilt) * Math.sin(l)) / DEG };
}
// The next nominal peak (UTC ms) on or after `ms`.
export function nextPeak(shower, ms) {
  const year = new Date(ms).getUTCFullYear(), peak = referenceUTC(shower, year);
  return peak >= ms - DAY ? peak : referenceUTC(shower, year + 1);
}
