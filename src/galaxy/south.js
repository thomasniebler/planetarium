// The southern galaxies as numbers: reading and writing public/sky/south*.bin (made by tools/sky/build-south.mjs), and what can
// be asked of them. Measured entries of the 6dF Galaxy Survey only, nothing invented. No three.js in here.
//
// They are sorted by redshift: everything up to a cutoff is the front part of the list, exactly as in the catalogue. A galaxy is
// named as in the catalogue (6dFGS gJ014137.3-892004), never by its place in this file, so a new file does not rename any.
//   south.bin       n × Int16[3] place (comoving, equatorial J2000, units of unitMpc), n × Uint16 step in cz to the one before (km/s)
//   south-ids.bin   n × Uint32 right ascension (0.01 s of time), n × Int32 declination (0.1″), n × Uint32 target number,
//                   n × Uint16 error of cz, n × Uint16 source of cz, n × Uint16 bits: 0–2 quality, 3–5 class on the plates, 6–13 template, 14/15 rounding of the name
export const C = 299792.458;
export const OFF = 0.25;       // a cutoff here or beyond is none: the surveys as loaded end there

// comoving distance in Mpc, flat universe, the same sum as in tools/sky/build-cosmos.py
export function comoving({ H0, Om, Or }) {
  const zz = [0], d = [0], E = (z) => 1 / Math.sqrt(Om * (1 + z) ** 3 + Or * (1 + z) ** 4 + 1 - Om - Or);
  for (let i = 0; i < 6000; i++) { const z = 10 ** (-4 + (Math.log10(1200) + 4) * i / 5999), a = zz[i]; zz.push(z); d.push(d[i] + (z - a) * 0.5 * (E(a) + E(z)) * C / H0); }
  return (z) => { let lo = 0, hi = zz.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (zz[m] <= z) lo = m; else hi = m; } return d[lo] + (d[hi] - d[lo]) * (z - zz[lo]) / (zz[hi] - zz[lo]); };
}

const two = (n) => String(n).padStart(2, '0');
// The name from the integers of the file. The catalogue rounds its names now up, now down (and leaves a 60 standing), so which way is kept too
export function spell(t, d, up) {
  const m = Math.floor(t / 6000), s = Math.floor((t % 6000) / 10) + (up & 1), e = Math.abs(d), late = up >> 1 && e % 600 === 0, a = Math.floor(e / 600) - (late ? 1 : 0), b = late ? 60 : Math.floor((e % 600) / 10) + (up >> 1);
  return `6dFGS gJ${two(Math.floor(m / 60))}${two(m % 60)}${two(Math.floor(s / 10))}.${s % 10}${d < 0 ? '-' : '+'}${two(Math.floor(a / 60))}${two(a % 60)}${two(b)}`;
}

const REDSHIFT_BY = { 126: '6dFGS', 392: '2dFGRS, as listed by 6dFGS' }, IMAGE = { 1: 'extended', 2: 'star-like', 3: 'unclassifiable', 4: 'noise' };
const QUALITY = { 3: '3 of 4, probable (about 90 % sure)', 4: '4 of 4, reliable (about 99 % sure)' }, MLY = 3.2615638;
// the same for a card: [what, value]
export function factsOf(e) {
  const mly = e.comovingMpc * MLY;
  return [['Source', '6dF Galaxy Survey, final release'], ['Catalogue number', String(e.targetId)], ['Measured redshift', `${e.redshift.toFixed(5)} ± ${(e.errKmS / C).toFixed(5)}`], ['Quality', QUALITY[e.quality] ?? String(e.quality)],
    ...(e.redshiftBy === '6dFGS' ? [] : [['Redshift from', e.redshiftBy]]), ['Distance, worked out', `${mly >= 1000 ? `${(mly / 1000).toFixed(2)} billion` : `${mly.toFixed(0)} million`} light-years today`]];
}
const apart = (a, b, c, d) => { const R = Math.PI / 180, x = Math.sin((d - b) * R / 2), y = Math.sin((c - a) * R / 2); return 2 * Math.asin(Math.min(1, Math.sqrt(x * x + Math.cos(b * R) * Math.cos(d * R) * y * y))) / R; };

// raw: ArrayBuffer of south.bin; meta: south.json
export function readSouth(raw, meta) {
  const { n } = meta; if (raw.byteLength !== 8 * n) throw new Error('south.bin does not fit south.json');
  const place = new Int16Array(raw, 0, 3 * n), step = new Uint16Array(raw, 6 * n, n), cz = new Uint32Array(n); for (let i = 0, v = 0; i < n; i++) cz[i] = v += step[i];
  const far = comoving(meta.cosmology); let id = null, byName = null;
  const south = {
    n, place, cz, far, get named() { return !!id; },
    // how many there are up to that redshift: they are the first ones of the list
    upTo(z) { if (z >= OFF) return n; let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (cz[m] / C <= z) lo = m + 1; else hi = m; } return lo; },
    addNames(buf) {
      if (buf.byteLength !== 18 * n) throw new Error('south-ids.bin does not fit south.json');
      id = { t: new Uint32Array(buf, 0, n), d: new Int32Array(buf, 4 * n, n), id: new Uint32Array(buf, 8 * n, n), err: new Uint16Array(buf, 12 * n, n), ref: new Uint16Array(buf, 14 * n, n), bits: new Uint16Array(buf, 16 * n, n) };
    },
    name: (i) => (id && i >= 0 && i < n ? spell(id.t[i], id.d[i], id.bits[i] >> 14) : null),
    // its place in the list by its name in the catalogue ('6dFGS gJ…', the g may be missing) or by its number ('6dFGS 57653'); -1: none
    find(name) {
      const m = /^6dFGS\s*(?:g?J?(\d{6}\.\d[+-]\d{6})|(\d{1,6}))$/i.exec(String(name).trim().replace(/−/g, '-')); if (!m || !id) return -1;
      if (!byName) { byName = new Map(); for (let i = 0; i < n; i++) { byName.set(south.name(i).slice(8), i); byName.set(String(id.id[i]), i); } }
      return byName.get(m[1] ?? String(Number(m[2]))) ?? -1;
    },
    // everything the catalogue says about it, and the distance worked out from the redshift
    entry(i) {
      if (!id || !(i >= 0 && i < n)) return null; const b = id.bits[i], z = cz[i] / C;
      return { name: south.name(i), survey: '6dFGS', targetId: id.id[i], ra: id.t[i] / 24000, dec: id.d[i] / 36000, czKmS: cz[i], errKmS: id.err[i], redshift: z, quality: b & 7, redshiftBy: REDSHIFT_BY[id.ref[i]] ?? `source ${id.ref[i]}`,
        image: IMAGE[(b >> 3) & 7] ?? 'not classified', template: meta.templates[(b >> 6) & 255], frame: 'heliocentric', comovingMpc: far(z) };
    },
    // the galaxies of one line of sight: within `deg` of a place, up to a redshift, nearest first
    cone({ ra, dec, deg }, z = OFF) { const out = []; if (id) for (let i = 0, k = south.upTo(z); i < k; i++) if (apart(ra, dec, id.t[i] / 24000, id.d[i] / 36000) <= deg) out.push(i); return out; },
  };
  return south;
}

// How much brighter than the bare exposure the survey map (Sloan and south alike) is drawn, d kpc from the Sun. A choice for
// the eye, not a measurement: the web of galaxies is seen best from about 420 Mpc, and there it was nearly black. Close in
// the dots are bright enough, and from outside everything they lie so dense that more light would only burn them white.
export const lift = (d) => Math.max(1, Math.min(d / 6e4, 7 * Math.pow(4.2e5 / d, 0.8)));
