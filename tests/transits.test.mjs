import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTransitChallenge, fitTransit, scanPeriods, transitShape } from '../src/galaxy/transits.js';

test('seeded complete light curves identify the hidden period', () => {
  for (const seed of [0,42,123456,0xffffffff]) {
    const challenge = makeTransitChallenge(seed);
    assert.deepEqual(challenge, makeTransitChallenge(seed));
    const fits = scanPeriods(challenge);
    assert.equal(fits[0].period, challenge.truth.period);
    assert.ok(fits[1].chi2 - fits[0].chi2 > 6);
    assert.ok(Math.abs(fits[0].depth - challenge.truth.depth) < 0.002);
  }
  assert.equal(transitShape(1,4,1),1);
  assert.equal(transitShape(2,4,1),0);
});

test('missing observations admit aliases without rewarding a unique guess', () => {
  const challenge = makeTransitChallenge(42,true);
  const a = fitTransit(challenge,4,1), other = fitTransit(challenge,8,1);
  assert.equal(a.chi2,other.chi2);
  const fits = scanPeriods(challenge);
  assert.ok(fits.filter(f => f.chi2 - fits[0].chi2 <= 6).some(f => f.period === 8));
  assert.ok(fits.filter(f => f.chi2 - fits[0].chi2 <= 6).some(f => f.period === 4));
  assert.throws(() => makeTransitChallenge(-1));
  assert.throws(() => fitTransit(challenge,0,1));
});
