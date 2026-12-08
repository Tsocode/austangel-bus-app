import { isFreshLocationTimestamp } from '@/utils/locationFreshness';

const now = 1_800_000_000_000;

test('accepts a recent update and the allowed clock skew', () => {
  expect(isFreshLocationTimestamp(now - 120_000, now, 120_000)).toBe(true);
  expect(isFreshLocationTimestamp(now + 30_000, now, 120_000)).toBe(true);
});

test.each([undefined, null, 0, NaN, Infinity, now - 120_001, now + 30_001])(
  'does not mark an invalid, old, or far-future timestamp as live: %s',
  (timestamp) => {
    expect(isFreshLocationTimestamp(timestamp, now, 120_000)).toBe(false);
  }
);

test('uses the shorter speed freshness window', () => {
  expect(isFreshLocationTimestamp(now - 30_001, now, 30_000)).toBe(false);
});
