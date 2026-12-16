import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showers } from '../src/meteors/catalog.mjs';
import { DEG, earthAt, horizontal, streamOrbit } from '../src/meteors/model.mjs';

test('catalog has distinct numbered showers and includes the major streams', () => {
  assert.equal(showers.length,37);
  assert.equal(new Set(showers.map(s=>s.id)).size,showers.length);
  for(const id of [4,7,10,13,31]) assert.ok(showers.some(s=>s.id===id));
});

test('each illustrative conic actually intersects the Earth orbit at its nominal encounter',()=>{
  for(const s of showers) {
    const o=streamOrbit(s), r=earthAt((s.lon+180)*DEG);
    assert.ok(Math.hypot(...o.r.map((x,i)=>x-r[i]))<1e-12);
    // Area law constant p and radial geometry are finite over the drawn arc.
    let nearest=Infinity;
    for(let i=0;i<=20000;i++){
      const p=o.at((2*i/20000-1)*o.maxAngle);
      assert.ok(p.every(Number.isFinite));
      nearest=Math.min(nearest,Math.hypot(...p.map((x,j)=>x-r[j])));
    }
    assert.ok(nearest<0.015,s.code+': '+nearest);
  }
});

test('watch view radiant rises and sets for the same observer as time changes',()=>{
  const gem=showers.find(s=>s.id===4);
  const positions=Array.from({length:24},(_,h)=>horizontal(gem.ra,gem.dec,49.7878,9.9361,Date.UTC(2026,11,14,h)));
  assert.ok(positions.some(p=>p.alt<0));
  assert.ok(positions.some(p=>p.alt>45));
  assert.ok(positions.every(p=>p.az>=0&&p.az<360&&Math.abs(p.alt)<=90));
});

test('helpers for the 3D layer: activity windows, Earth distance, Sun position, next peak', async () => {
  const { activityWindow, isActive, earthDistance, sunEquatorial, nextPeak, referenceUTC } = await import('../src/meteors/model.mjs');
  const byCode = Object.fromEntries(showers.map(s => [s.code, s]));
  for (const s of showers) {
    const w = activityWindow(s);
    assert.ok(w.flat().every(Number.isInteger) && w.every(([m, d]) => m >= 1 && m <= 12 && d >= 1 && d <= 31), s.name);
    assert.ok(isActive(s, referenceUTC(s)), `${s.name} should be active at its own peak`);
  }
  // a window that wraps over New Year
  assert.ok(isActive(byCode.QUA, Date.UTC(2026, 11, 30)) && isActive(byCode.QUA, Date.UTC(2027, 0, 5)));
  assert.ok(!isActive(byCode.QUA, Date.UTC(2026, 5, 1)));
  // perihelion in early January (heliocentric longitude ~103 deg), aphelion half a year later
  assert.ok(Math.abs(earthDistance(102.94) - 0.9833) < 1e-3 && Math.abs(earthDistance(282.94) - 1.0167) < 1e-3);
  // equinox and solstice
  const eq = sunEquatorial(0), sol = sunEquatorial(90);
  assert.ok(Math.abs(eq.dec) < 1e-9 && Math.abs(sol.dec - 23.43928) < 1e-6 && Math.abs(sol.ra - 90) < 1e-6);
  // the Perseids of the same year before the peak, of the next year after it
  assert.equal(new Date(nextPeak(byCode.PER, Date.UTC(2026, 5, 1))).getUTCFullYear(), 2026);
  assert.equal(new Date(nextPeak(byCode.PER, Date.UTC(2026, 9, 1))).getUTCFullYear(), 2027);
});
