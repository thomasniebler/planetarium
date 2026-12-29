// Builds the galaxies of the southern sky from the final release of the 6dF Galaxy Survey (Jones et al. 2009), for the part
// of the sky the Sloan survey never looked at (south of −25°). See src/galaxy/south.js for the format.
//   public/sky/south.bin       places and velocities, nearest first
//   public/sky/south-ids.bin   what a card shows: catalogue number, original coordinates, quality, source (loaded when asked for)
//   public/sky/south.json      counts, checksum of the input, every rejection by its reason
// Usage: node tools/sky/build-south.mjs [heasarc_sixdfgs.tdat.gz]      (without a file: downloaded into tools/sky/.cache)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { crossmatch, LIMITS } from './match.mjs';
import { C, comoving, spell } from '../../src/galaxy/south.js';

export const URL_ = 'https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_sixdfgs.tdat.gz';
export const SHA256 = 'd5414b4380ca00cb8e06c4c8c6bb4da55d94e2d80ad630bdc195a0634eb33b17';
export const CUTS = { zMin: 0.003, zMax: 0.25, south: -25 };
const EXPECTED = { rows: 124647, afterCuts: 113296, south: 64805 };      // counted independently in issue #225

export function parse(text) {
  const lines = text.split('\n'), start = lines.indexOf('<DATA>'), names = lines.find((l) => l.startsWith('line[1]')).split('=')[1].trim().split(/\s+/), at = (k) => { const i = names.indexOf(k); if (i < 0) throw new Error(`no column ${k}`); return i; };
  const col = Object.fromEntries(['name', 'ra', 'dec', 'radial_velocity', 'radial_velocity_error', 'radial_velocity_qualflag', 'ref_radial_velocity', 'supercosmos_class', 'target_id', 'template_code'].map((k) => [k, at(k)]));
  return lines.slice(start + 1).filter((l) => l.includes('|')).map((l) => {
    const f = l.split('|'), n = (k) => (f[col[k]].trim() === '' ? NaN : Number(f[col[k]]));
    return { name: f[col.name], ra: n('ra'), dec: n('dec'), cz: n('radial_velocity'), err: n('radial_velocity_error'), q: n('radial_velocity_qualflag'), ref: n('ref_radial_velocity'), image: n('supercosmos_class'), id: n('target_id'), template: f[col.template_code].trim() };
  });
}

// Is it a galaxy? The catalogue has two witnesses, and one of them has to say so:
//   the photographic plates: SuperCOSMOS class 1, an extended source
//   the spectrum: every measurement fitted best by one of the galaxy templates, 1 to 5 (HEASARC's description of the table)
// The meaning of the other template numbers is not documented there, so they are no witness, for or against.
// Checked where SDSS looked too (calibrate-match.py): of the entries that only the spectrum vouches for, SDSS calls nearly as many a
// galaxy as of those extended on the plates (0.59 against 0.66); of the ones with no witness, 1 of 12.
export const isGalaxy = (r) => r.image === 1 || /^[1-5](:[1-5])*$/.test(r.template);

// → the reason why an entry is left out, or null
export function rejection(r) {
  if (!(r.q === 3 || r.q === 4)) return r.q === 6 ? 'source in the Milky Way (quality 6)' : r.q === 9 ? 'older redshift without a quality (ZCAT, SDSS)' : 'redshift doubtful or unusable (quality 0 to 2)';
  if (!(r.cz / C >= CUTS.zMin)) return `redshift below ${CUTS.zMin}`;
  if (!(r.cz / C <= CUTS.zMax)) return `redshift above ${CUTS.zMax}`;
  if (!(r.dec < CUTS.south)) return `not south of ${CUTS.south}°`;
  if (!isGalaxy(r)) return { 2: 'star-like on the plates, and no galaxy template', 3: 'unclassifiable on the plates, and no galaxy template', 4: 'noise on the plates, and no galaxy template' }[r.image] ?? 'not classified on the plates, and no galaxy template';
  return null;
}

export function select(rows) {
  const why = {}, kept = [];
  for (const r of rows) { const no = rejection(r); if (no) why[no] = (why[no] ?? 0) + 1; else kept.push(r); }
  const cut = rows.filter((r) => (r.q === 3 || r.q === 4) && r.cz / C >= CUTS.zMin && r.cz / C <= CUTS.zMax);
  return { kept: kept.sort((a, b) => a.cz - b.cz || a.id - b.id), why, counts: { rows: rows.length, afterCuts: cut.length, south: cut.filter((r) => r.dec < CUTS.south).length } };
}
// → the two files, in the format of south.js
export function encode(list, unitMpc, cosmology) {
  const n = list.length, far = comoving(cosmology), places = Buffer.alloc(8 * n), ids = Buffer.alloc(18 * n), templates = [...new Set(list.map((r) => r.template))].sort();
  if (templates.length > 256) throw new Error('too many templates');
  let last = 0;
  list.forEach((r, i) => {
    const a = r.ra * Math.PI / 180, b = r.dec * Math.PI / 180, d = far(r.cz / C) / unitMpc;
    [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)].forEach((x, k) => places.writeInt16LE(Math.round(d * x), 6 * i + 2 * k));
    if (!Number.isInteger(r.cz) || r.cz < last) throw new Error('cz has to be whole and sorted');
    places.writeUInt16LE(r.cz - last, 6 * n + 2 * i); last = r.cz;
    const t = Math.round(r.ra * 24000), e = Math.round(r.dec * 36000), up = [0, 1, 2, 3].find((u) => spell(t, e, u) === r.name);
    if (Math.abs(t / 24000 - r.ra) > 1e-6 || Math.abs(e / 36000 - r.dec) > 1e-6 || up === undefined) throw new Error(`${r.name}: coordinates or name do not fit the format`);
    ids.writeUInt32LE(t, 4 * i); ids.writeInt32LE(e, 4 * n + 4 * i); ids.writeUInt32LE(r.id, 8 * n + 4 * i); ids.writeUInt16LE(r.err, 12 * n + 2 * i); ids.writeUInt16LE(r.ref, 14 * n + 2 * i);
    ids.writeUInt16LE(r.q | (r.image << 3) | (templates.indexOf(r.template) << 6) | (up << 14), 16 * n + 2 * i);
  });
  return { places, ids, templates };
}

const tally = (list) => list.reduce((o, m) => ({ ...o, [m.status]: (o[m.status] ?? 0) + 1 }), {});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = fileURLToPath(new URL('.', import.meta.url)), out = join(here, '../../public/sky'), cache = process.env.SKY_CACHE ?? join(here, '.cache');
  let file = process.argv[2];
  if (!file) { mkdirSync(cache, { recursive: true }); file = join(cache, 'heasarc_sixdfgs.tdat.gz'); if (!existsSync(file)) execFileSync('curl', ['-sfL', '--retry', '4', '-o', file, URL_]); }
  const raw = readFileSync(file), sum = createHash('sha256').update(raw).digest('hex');
  if (sum !== SHA256) throw new Error(`the catalogue has changed: SHA-256 ${sum}, expected ${SHA256}. Check it again before building.`);
  const { kept, why, counts } = select(parse(gunzipSync(raw).toString('latin1')));
  for (const k of Object.keys(EXPECTED)) if (counts[k] !== EXPECTED[k]) throw new Error(`${k}: ${counts[k]}, expected ${EXPECTED[k]}`);
  if (new Set(kept.map((r) => r.id)).size !== kept.length || new Set(kept.map((r) => r.name)).size !== kept.length) throw new Error('a catalogue number or name occurs twice');
  // against itself, and against the galaxies we have from SDSS (their places are rounded, but none is within degrees of the south)
  const meta = JSON.parse(readFileSync(join(out, 'cosmos.json'), 'utf8')), buf = readFileSync(join(out, 'cosmos.bin')), sdss = [];
  for (let i = 0; i < meta.galaxies.n; i++) { const [x, y, z] = [0, 2, 4].map((k) => buf.readInt16LE(6 * i + k)), dec = Math.asin(z / Math.hypot(x, y, z)) * 180 / Math.PI; if (dec < CUTS.south + 1) sdss.push({ ra: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, dec, cz: NaN }); }
  const matches = { sdss: { candidates: sdss.length, ...tally(crossmatch(kept, sdss)) }, itself: tally(crossmatch(kept, kept, { skipSelf: true })) };
  const files = encode(kept, meta.galaxies.unitMpc, meta.cosmology);
  const info = { source: '6dF Galaxy Survey, final redshift release (Jones et al. 2009), HEASARC table sixdfgs', url: URL_, sha256: SHA256, n: kept.length, unitMpc: meta.galaxies.unitMpc, cosmology: meta.cosmology, cuts: CUTS, frame: 'heliocentric, as measured', counts, rejected: why, limits: LIMITS, matches, templates: files.templates };
  writeFileSync(join(out, 'south.bin'), files.places); writeFileSync(join(out, 'south-ids.bin'), files.ids); writeFileSync(join(out, 'south.json'), `${JSON.stringify(info, null, 1)}\n`);
  console.log(info, files.places.length, files.ids.length, kept[0].name);
}
