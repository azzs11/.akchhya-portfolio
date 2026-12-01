/*
  the rust token bucket's own unit tests and header doctests, ported, so the
  playground behaves exactly like ratelab. run: npm test
*/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TokenBucket, policyHeader, rateLimitHeader, retryAfterHeader } from './token-bucket.ts';

test('allows a full burst then denies', () => {
  const b = new TokenBucket(5, 1000, 0);
  for (let i = 0; i < 5; i++) {
    const d = b.check(0);
    assert.equal(d.allowed, true);
    assert.equal(d.remaining, 4 - i);
  }
  assert.equal(b.check(0).allowed, false);
});

test('refills over time', () => {
  const b = new TokenBucket(2, 1000, 0);
  assert.equal(b.check(0).allowed, true);
  assert.equal(b.check(0).allowed, true);
  assert.equal(b.check(0).allowed, false);
  assert.equal(b.check(1000).allowed, true);
  assert.equal(b.check(1000).allowed, true);
  assert.equal(b.check(1000).allowed, false);
});

test('partial refill is exact', () => {
  const b = new TokenBucket(10, 1000, 0);
  assert.equal(b.check(0, 10).allowed, true);
  assert.equal(b.check(99).allowed, false);
  assert.equal(b.check(100).allowed, true);
});

test('retry after reports the deficit', () => {
  const b = new TokenBucket(10, 1000, 0);
  assert.equal(b.check(0, 10).allowed, true);
  const d = b.check(0, 3);
  assert.equal(d.allowed, false);
  assert.equal(d.retryAfterMs, 300);
  assert.equal(d.resetAfterMs, 1000);
});

test('a cost above the limit can never succeed', () => {
  const b = new TokenBucket(5, 1000, 0);
  const d = b.check(0, 6);
  assert.equal(d.allowed, false);
  assert.equal(d.retryAfterMs, null);
  assert.equal(retryAfterHeader(d), null);
});

test('time never moves backwards', () => {
  const b = new TokenBucket(1, 1000, 0);
  assert.equal(b.check(1000).allowed, true);
  assert.equal(b.check(500).allowed, false); // an older time is "no time passed"
});

test('headers match the server, rounding up', () => {
  assert.equal(policyHeader('orders', 100, 60_000), '"orders";q=100;w=60');
  const allow = { allowed: true, remaining: 42, resetAfterMs: 16_200, retryAfterMs: null };
  assert.equal(rateLimitHeader('orders', allow), '"orders";r=42;t=17');
  const deny = { allowed: false, remaining: 0, resetAfterMs: 1000, retryAfterMs: 250 };
  assert.equal(retryAfterHeader(deny), 1);
});
