import test from 'node:test';
import assert from 'node:assert/strict';
import { forkResearch, perturbResearch, compareResearch, runResearchSweep, validateSweep } from '../src/solar/research.js';

test('fork and perturb preserve immutable recipes and constrain the budget', () => {
  const base = forkResearch(5), before = structuredClone(base);
  const next = perturbResearch(base,1.1);
  assert.deepEqual(base,before);
  assert.equal(next.commands[0].factor,1.1);
  assert.throws(() => forkResearch(91));
  assert.throws(() => perturbResearch(base,2));
  assert.throws(() => validateSweep({trials:13}));
  assert.throws(() => validateSweep({days:10,trials:3,x:true}));
  assert.throws(() => compareResearch({...base,commands:[{day:0,body:'Earth',op:'mass',factor:1}]}));
});

test('agent records a reproducible sweep, fine replay and independent null control', () => {
  const progress = [], options = {days:10,minFactor:.9,maxFactor:1.1,trials:3,thresholdKm:1};
  const r = runResearchSweep(options,(n,total) => progress.push([n,total]));
  assert.equal(r.recipes.length,3);
  assert.deepEqual(r.input,options);
  assert.deepEqual(progress,[[1,5],[2,5],[3,5],[4,5],[5,5]]);
  assert.equal(r.nullPass,true);
  assert.equal(r.falsification.fine.separationKm,0);
  assert.equal(r.verdict,'resolved-candidate');
  assert.ok(r.best.fine.separationKm > 10*r.best.sensitivityKm);
  assert.deepEqual(r.best,compareResearch(r.best.input));
  assert.deepEqual(r,runResearchSweep(options));
  assert.equal(runResearchSweep({...options,thresholdKm:1e6}).verdict,'hypothesis-not-supported');
  assert.equal(runResearchSweep({...options,minFactor:1,maxFactor:1,thresholdKm:0}).verdict,'hypothesis-not-supported');
});
