// The measured galaxies of the southern sky: which entries are let in, the matcher, and the shipped file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { crossmatch, separation, LIMITS } from '../tools/sky/match.mjs';
import { encode, isGalaxy, parse, rejection, select } from '../tools/sky/build-south.mjs';
import { C, comoving, factsOf, lift, readSouth, spell } from '../src/galaxy/south.js';

const sky = (f) => readFileSync(new URL(`../public/sky/${f}`, import.meta.url)), buffer = (f) => { const b = sky(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const meta = JSON.parse(sky('south.json')), south = readSouth(buffer('south.bin'), meta);
south.addNames(buffer('south-ids.bin'));
const place = { ra: 30, dec: -40, cz: 15000 }, off = (arcsec, kms = 0, east = 0) => ({ ra: 30 + east / 3600 / Math.cos(40 * Math.PI / 180), dec: -40 + arcsec / 3600, cz: 15000 + kms });
const status = (a, b, o) => crossmatch(a, b, o).map((m) => m.status);

test('matcher: the same galaxy, a neighbour in the line of sight, and what cannot be decided', () => {
  assert.deepEqual(status([place], [off(0.3, 40)]), ['same'], 'identical');
  assert.deepEqual(status([place], [off(1, 3000)]), ['discordant'], 'near on the sky, far apart in depth');
  assert.deepEqual(status([place], [off(1, 20), off(-2, -60)]), ['ambiguous'], 'two that fit');
  assert.deepEqual(status([place, off(2, 30)], [off(1, 10)]), ['ambiguous', 'ambiguous'], 'one that fits two');
  assert.deepEqual(status([place], [off(1, 20), off(-2, 9000)]), ['same'], 'the redshift tells them apart');
  assert.deepEqual(status([place], [off(LIMITS.arcsec + 0.1)]), ['none']);
  assert.deepEqual(status([place], [off(0, LIMITS.kms)]), ['same']); assert.deepEqual(status([place], [off(0, LIMITS.kms + 1)]), ['discordant']);
  assert.deepEqual(status([{ ra: 359.9999, dec: 0, cz: 9000 }], [{ ra: 0.0001, dec: 0, cz: 9000 }]), ['same'], 'across 0 h');
  assert.deepEqual(status([place, place], [place]).length, 2); assert.deepEqual(status([place], [place], { skipSelf: true }), ['none']);
  assert.ok(Math.abs(separation(place, off(0, 0, 3)) - 3) < 1e-6);
});

const row = (o = {}) => ({ name: 'x', ra: 10, dec: -30, cz: 9000, err: 45, q: 4, ref: 126, image: 1, id: 1, template: '1', ...o });
test('only galaxies with a good redshift south of the Sloan survey get in', () => {
  assert.equal(rejection(row()), null);
  for (const [o, why] of [[{ q: 2 }, /doubtful/], [{ q: 6 }, /Milky Way/], [{ q: 9 }, /older/], [{ cz: 800 }, /below/], [{ cz: 0.2501 * C }, /above/], [{ dec: -25 }, /not south/], [{ image: 2, template: '7' }, /star-like/], [{ image: 0, template: 'T' }, /not classified/], [{ image: 4, template: '1:9' }, /noise/], [{ cz: NaN }, /below/]]) assert.match(rejection(row(o)), why);
  assert.ok(isGalaxy(row({ image: 2, template: '3:4' })) && isGalaxy(row({ image: 1, template: '9' })) && !isGalaxy(row({ image: 2, template: '12' })));
});

test('reading the table, writing the file and reading it again changes nothing', () => {
  const text = 'line[1] = name ra dec radial_velocity radial_velocity_error radial_velocity_qualflag ref_radial_velocity supercosmos_class target_id template_code\n<DATA>\n'
    + '6dFGS gJ231308.7-891610|348.28629167|-89.26930556|18497|120|4|126|1|110063|1:2|\n6dFGS gJ203503.9-370460|308.76629167|-37.08333333|9000|45|3|392|1|7|T|\n6dFGS gJ000000.0-300000|0|-30|100|45|4|126|1|8|1|\n';
  const { kept, why, counts } = select(parse(text)); assert.deepEqual(counts, { rows: 3, afterCuts: 2, south: 2 }); assert.deepEqual(why, { 'redshift below 0.003': 1 });
  const f = encode(kept, 0.04, meta.cosmology), ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), s = readSouth(ab(f.places), { n: 2, unitMpc: 0.04, cosmology: meta.cosmology, templates: f.templates });
  assert.equal(s.name(0), null, 'no names before they are loaded'); assert.equal(s.entry(0), null); s.addNames(ab(f.ids));
  assert.deepEqual([s.name(0), s.name(1)], ['6dFGS gJ203503.9-370460', '6dFGS gJ231308.7-891610']);
  const e = s.entry(1); assert.deepEqual([e.targetId, e.czKmS, e.errKmS, e.quality, e.redshiftBy, e.image, e.template], [110063, 18497, 120, 4, '6dFGS', 'extended', '1:2']);
  assert.ok(Math.abs(e.ra - 348.28629167) < 1e-6 && Math.abs(e.dec + 89.26930556) < 1e-6); assert.match(s.entry(0).redshiftBy, /2dFGRS/);
  assert.equal(spell(0, -36000 * 30, 0), '6dFGS gJ000000.0-300000');
});

test('the shipped file: counts of the catalogue, every entry accounted for', () => {
  assert.deepEqual(meta.counts, { rows: 124647, afterCuts: 113296, south: 64805 });
  assert.equal(meta.n + Object.values(meta.rejected).reduce((a, b) => a + b), meta.counts.rows);
  const galaxyRule = Object.entries(meta.rejected).filter(([k]) => /no galaxy template/.test(k)).reduce((a, [, n]) => a + n, 0); assert.equal(meta.counts.south - galaxyRule, meta.n);
  assert.deepEqual(meta.matches, { sdss: { candidates: 0, none: meta.n }, itself: { none: meta.n } });
});

test('the shipped file: places follow from coordinates and redshift, sorted, each name leads to its galaxy', () => {
  const far = comoving(meta.cosmology), sdss = JSON.parse(sky('cosmos.json')), names = new Set(); let last = 0;
  assert.deepEqual(meta.cosmology, sdss.cosmology); assert.equal(meta.unitMpc, sdss.galaxies.unitMpc); assert.ok(Math.abs(far(1090) - sdss.cmbMpc) < 0.1, 'the same distances as for the Sloan galaxies');
  for (let i = 0; i < south.n; i++) {
    const e = south.entry(i); assert.ok(e.dec < -25 && e.redshift >= 0.003 && e.redshift <= 0.25 && (e.quality === 3 || e.quality === 4) && e.czKmS >= last); last = e.czKmS; names.add(e.name);
    if (i % 97) continue;
    const a = e.ra * Math.PI / 180, b = e.dec * Math.PI / 180, d = far(e.redshift) / meta.unitMpc; [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)].forEach((x, k) => assert.ok(Math.abs(d * x - south.place[3 * i + k]) <= 0.5001));
    assert.equal(south.find(e.name), i); assert.equal(south.find(`6dfgs ${e.targetId}`), i); assert.equal(south.find(e.name.replace('gJ', '').toUpperCase()), i);
  }
  assert.equal(names.size, south.n); assert.equal(south.find('6dFGS 999999'), -1); assert.equal(south.find('SDSS G5'), -1);
});

test('a line of sight at two cutoffs is the filtered catalogue, no more and no less', () => {
  const beam = { ra: 202, dec: -31, deg: 2 }, all = Array.from({ length: south.n }, (_, i) => south.entry(i));      // (towards the Shapley supercluster)
  const angle = (e) => separation(e, beam) / 3600, by = (z) => all.filter((e) => angle(e) <= beam.deg && e.redshift <= z).map((e) => e.name);
  const near = south.cone(beam, 0.04).map(south.name), deep = south.cone(beam, 0.06).map(south.name);
  assert.deepEqual(near, by(0.04)); assert.deepEqual(deep, by(0.06)); assert.ok(near.length > 5 && deep.length > 3 * near.length, `${near.length}, ${deep.length}`);
  assert.equal(south.upTo(0.25), south.n); assert.equal(south.upTo(0.002), 0); const k = south.upTo(0.05); assert.ok(south.cz[k - 1] / C <= 0.05 && south.cz[k] / C > 0.05);
});

test('a card names source, number, redshift, quality and the distance worked out from it', () => {
  const e = south.entry(south.find('6dFGS 57653')), facts = Object.fromEntries(factsOf(e));
  assert.deepEqual(facts, { Source: '6dF Galaxy Survey, final release', 'Catalogue number': '57653', 'Measured redshift': '0.03303 ± 0.00015', Quality: '4 of 4, reliable (about 99 % sure)', 'Distance, worked out': '473 million light-years today' });
  assert.equal(Object.fromEntries(factsOf({ ...e, redshiftBy: '2dFGRS, as listed by 6dFGS' }))['Redshift from'], '2dFGRS, as listed by 6dFGS');
});

test('the Sloan file, whose order is an address, has not been touched', () => {
  assert.equal(createHash('sha256').update(sky('cosmos.bin')).digest('hex'), 'b3af07e4b02101d041b9c3a4773a7b0740eeb978b4d3ae247e4117b114852c59');
});

test('the galaxy map is lit most where the web of galaxies is seen best, and no more than before close in and from outside', () => {
  for (const d of [0, 2500, 6e4, 5e6, 3.6e7]) assert.equal(lift(d), 1, `${d} kpc`);
  assert.ok(lift(4.2e5) === 7 && lift(4e5) > 6.5); assert.ok(lift(1.2e6) > 2.5 && lift(1.2e6) < 3.5);
  for (let d = 1e3; d < 5e7; d *= 1.05) assert.ok(Math.abs(Math.log(lift(d * 1.05) / lift(d))) < 0.05, `no jump on the way out, at ${d} kpc`);
});
