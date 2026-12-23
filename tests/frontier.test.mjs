import test from 'node:test';
import assert from 'node:assert/strict';
import { sector, neighbourhood, field } from '../src/galaxy/frontier-sector.js';

test('frontier uses a separate versioned namespace and identical overlap from either side', () => {
  for (const x of [-999998,-1,0,500,999998]) {
    const a=neighbourhood(x), b=neighbourhood(x+1);
    assert.equal(a.length,27);
    assert.equal(new Set(a.map(s=>s.id)).size,27);
    assert.deepEqual(a.slice(9), b.slice(0,18));
    assert.deepEqual(a[13],sector(x));
    assert.match(a[13].id,/^fiction:frontier:v1:/);
  }
  for(const x of [1.1,NaN,Infinity,'0',-1000000,1000000]) assert.throws(()=>neighbourhood(x),RangeError);
});
test('revisit and detail levels preserve the generated field with fixed budgets', () => {
  const a=field(-19,true), b=field(-19,false);
  field(123,true);
  assert.deepEqual(a,field(-19,true));
  assert.equal(b.positions.length,84000);
  assert.equal(a.positions.length,27000);
  assert.deepEqual(b.positions.slice(0,27000),a.positions);
  assert.deepEqual(b.colors.slice(0,27000),a.colors);
  assert.ok(b.positions.every(Number.isFinite));
  assert.notDeepEqual(a.core,field(19,true).core);
});
