import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,bins,reference} from '../src/galaxy/rotation-fit.js';
import {MWPotential} from '../src/galaxy/mwpotential.js';
test('recover halo scale and respect the physical boundary',()=>{
  const speed=(r,k)=>k===3?100:r*4;
  for(const a of [0,0.5,2]){
    const f=compare(speed,bins.map(([r])=>[r,Math.sqrt(10000+a*(4*r)**2)]));
    assert.ok(Math.abs(f.scale-a)<1e-10 && f.fitted.rms<1e-8);
  }
  assert.equal(compare(speed,[[5,90]]).scale,0);
});
test('the fit to the measurements does not depend on the dark matter of the simulation',()=>{
  const fits=[1,0,3].map(haloMult=>compare(reference(new MWPotential({haloMult}))));
  for(const f of fits) assert.deepEqual(f,fits[0]);
  assert.ok(fits[0].scale>0.5 && fits[0].fitted.rms<5 && fits[0].baseline.rms>50);
});
