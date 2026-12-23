// Turns a stellar track of the MIST project (https://mist.science/, a *.track.eep file for one solar mass)
// into src/solar/sun-track.js: from the zero-age main sequence to the end of the thermal pulses on the asymptotic giant branch.
//
//   node tools/sun/build-track.mjs <file.track.eep> "<name of the grid, version, composition, rotation>"
//
// Nothing is smoothed or fitted. Rows are only left out where the ones around them say the same (linear in age, see TOL).
import fs from 'node:fs';

const [file, grid] = process.argv.slice(2);
if (!file || !grid) { console.error('usage: node tools/sun/build-track.mjs <file.track.eep> "<grid>"'); process.exit(1); }
const lines = fs.readFileSync(file, 'utf8').split('\n');
const names = lines.findLast((l) => l.startsWith('#') && /\bstar_age\b/.test(l)).slice(1).trim().split(/\s+/);
const col = (n) => { const i = names.indexOf(n); if (i < 0) throw new Error(`no column ${n}`); return i; };
const at = { age: col('star_age'), mass: col('star_mass'), logL: col('log_L'), logT: col('log_Teff'), logR: col('log_R'), phase: col('phase') };
// phase in MIST: -1 before the main sequence, 0 main sequence, 2 red giant branch (with the subgiants), 3 helium burning
// in the core, 4 early asymptotic giant branch, 5 thermal pulses, 6 after that
const rows = lines.filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.trim().split(/\s+/).map(Number))
  .map((r) => ({ age: r[at.age] / 1e9, mass: r[at.mass], logL: r[at.logL], logT: r[at.logT], logR: r[at.logR], phase: Math.round(r[at.phase]) }))
  .filter((r) => r.phase >= 0 && r.phase <= 5);
rows.forEach((r, i) => { if (Object.values(r).some((x) => !Number.isFinite(x))) throw new Error(`row ${i} is not a number`); if (i && !(r.age > rows[i - 1].age)) throw new Error(`age does not grow at row ${i}`); });

// leave out rows a straight line in age already gives to better than TOL (Douglas-Peucker on all columns at once)
const TOL = { mass: 2e-4, logL: 2e-3, logT: 4e-4, logR: 1e-3 }, keep = new Set([0, rows.length - 1]);
rows.forEach((r, i) => { if (i && r.phase !== rows[i - 1].phase) { keep.add(i - 1); keep.add(i); } });
const thin = (a, b) => {
  let worst = 1, m = -1;
  for (let i = a + 1; i < b; i++) {
    const f = (rows[i].age - rows[a].age) / (rows[b].age - rows[a].age);
    for (const k in TOL) { const e = Math.abs(rows[a][k] + f * (rows[b][k] - rows[a][k]) - rows[i][k]) / TOL[k]; if (e > worst) { worst = e; m = i; } }
  }
  if (m > 0) { keep.add(m); thin(a, m); thin(m, b); }
};
const fixed = [...keep].sort((a, b) => a - b); fixed.forEach((b, i) => { if (i) thin(fixed[i - 1], b); });
const out = [...keep].sort((a, b) => a - b).map((i) => rows[i]);
const list = (k, d) => `[${out.map((r) => String(+r[k].toFixed(d))).join(',')}]`;
fs.writeFileSync(new URL('../../src/solar/sun-track.js', import.meta.url), `// Made by tools/sun/build-track.mjs, do not edit. ${out.length} of ${rows.length} rows of the published table.
// age: billion years; mass: solar masses; logL, logR: log10 of solar units; logT: log10 of kelvin; phase: see the script
export const SOURCE = { grid: ${JSON.stringify(grid)}, papers: 'Dotter et al. 2026, Dotter 2016, Choi et al. 2016, computed with MESA', url: 'https://mist.science/' };
export const TRACK = {
  age: ${list('age', 10)},
  mass: ${list('mass', 5)},
  logL: ${list('logL', 4)},
  logT: ${list('logT', 5)},
  logR: ${list('logR', 4)},
  phase: ${list('phase', 0)},
};
`);
console.log(`${out.length} of ${rows.length} rows, ages ${out[0].age.toFixed(3)} to ${out.at(-1).age.toFixed(3)} billion years`);
