import {test} from 'node:test';
import assert from 'node:assert/strict';
import { simulateGenesis, genesisAt, genesisRecipe, GENESIS_DEFAULT, STAGES } from '../src/galaxy/genesis.js';

test('Genesis replay is deterministic, bounded and versioned', () => {
  const a=simulateGenesis(),b=simulateGenesis(JSON.parse(JSON.stringify(a.recipe)));
  assert.deepEqual(a,b);assert.equal(a.baseline.length,501);assert.equal(a.fork.length,501);
  assert.notDeepEqual(a,simulateGenesis({...a.recipe,seed:43}));
  for(const branch of [a.baseline,a.fork]) for(const [i,p] of branch.entries()) {
    assert.equal(p.myr,i*10); assert.ok(Number.isInteger(p.stage)&&p.stage>=0&&p.stage<STAGES.length);
    if(i>0) assert.equal(p.event,p.stage===branch[i-1].stage?null:p.stage>branch[i-1].stage?'advance':'setback');
  }
});
test('same treatment is a null control, intervention cannot influence earlier history', () => {
  const input={...GENESIS_DEFAULT};
  const nullRun=simulateGenesis({...input,after:input.habitability});
  assert.deepEqual(nullRun.baseline,nullRun.fork);
  const run=simulateGenesis(input);
  assert.deepEqual(run.baseline.slice(0,151),run.fork.slice(0,151));
  assert.notDeepEqual(run.baseline,run.fork);
  assert.deepEqual(run.baseline,simulateGenesis({...input,after:0,interventionMyr:0}).baseline);
  const end=simulateGenesis({...input,interventionMyr:5000});
  assert.deepEqual(end.baseline,end.fork);
});
test('sterile at zero habitability; history can regress and replay exposes no future milestones', () => {
  const z=simulateGenesis({...GENESIS_DEFAULT,habitability:0,after:0,hazard:100});
  assert.ok(z.fork.every(p=>p.stage===0));
  const run=simulateGenesis({...GENESIS_DEFAULT,seed:123,habitability:100,after:100,hazard:100});
  assert.ok(run.fork.some(p=>p.event==='setback'));
  const early=genesisAt(run,100);
  assert.ok(early.fork.events.every(e=>e.myr<=100));
  assert.equal(early.fork.stage,run.fork[10].stage);
  assert.equal(genesisAt(run,0).fork.firstSpaceMyr,null);
});
test('reject invalid or incompatible input instead of unbounded work', () => {
  for(const bad of [{version:2},{seed:-1},{seed:2**32},{hazard:Infinity},{after:'90'},{habitability:101},{interventionMyr:11},{interventionMyr:5010}]) assert.throws(()=>genesisRecipe({...GENESIS_DEFAULT,...bad}),RangeError);
  const run=simulateGenesis();for(const t of [-10,1,5010,NaN]) assert.throws(()=>genesisAt(run,t),RangeError);
});
