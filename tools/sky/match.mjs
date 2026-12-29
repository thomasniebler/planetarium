// Which entry of one galaxy catalogue is which of another: by place on the sky AND by redshift. Pure, for build-south.mjs
// and its tests. Entries are { ra, dec } in degrees and cz in km/s.
//
// The limits are measured, not chosen: 6dFGS against the original SDSS DR7 positions in the area both surveys cover
// (tools/sky/calibrate-match.py). 99 % of the true pairs lie within 4 arcseconds, 99 % of their velocities within 400 km/s.
export const LIMITS = { arcsec: 4, kms: 400 };
const RAD = Math.PI / 180;

// the angle between two places, in arcseconds (exact for small angles too)
export function separation(a, b) {
  const d = Math.sin((b.dec - a.dec) * RAD / 2), r = Math.sin((b.ra - a.ra) * RAD / 2);
  return 2 * Math.asin(Math.min(1, Math.sqrt(d * d + Math.cos(a.dec * RAD) * Math.cos(b.dec * RAD) * r * r))) / RAD * 3600;
}

// → for every entry of `list`: { status, near }. near: the indices in `other` within the angle. status:
//   'none'        nobody there
//   'same'        exactly one there has the same redshift, and nobody else claims it
//   'discordant'  somebody is there, but with another redshift: two galaxies in one line of sight
//   'ambiguous'   several fit, or one that fits several of the list. Never decided here, only reported
// skipSelf: compare a list with itself
export function crossmatch(list, other, { arcsec = LIMITS.arcsec, kms = LIMITS.kms, skipSelf = false } = {}) {
  const byDec = other.map((_, i) => i).sort((a, b) => other[a].dec - other[b].dec), decs = byDec.map((i) => other[i].dec), step = arcsec / 3600 + 1e-9;
  const out = list.map((a, k) => {
    let lo = 0, hi = decs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (decs[m] < a.dec - step) lo = m + 1; else hi = m; }
    const near = [];
    for (; lo < decs.length && decs[lo] <= a.dec + step; lo++) { const i = byDec[lo]; if (!(skipSelf && i === k) && separation(a, other[i]) <= arcsec) near.push(i); }
    const fits = near.filter((i) => Math.abs(other[i].cz - a.cz) <= kms);
    return { near, fits, status: !near.length ? 'none' : !fits.length ? 'discordant' : fits.length > 1 ? 'ambiguous' : 'same' };
  });
  const claims = new Map(); for (const m of out) for (const i of m.fits) claims.set(i, (claims.get(i) ?? 0) + 1);
  for (const m of out) if (m.status === 'same' && claims.get(m.fits[0]) > 1) m.status = 'ambiguous';
  return out;
}
