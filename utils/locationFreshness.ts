const MAX_CLOCK_SKEW_MS = 30_000;

export function isFreshLocationTimestamp(timestamp: unknown, now: number, maxAgeMs: number): boolean {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0 ||
      !Number.isFinite(now) || !Number.isFinite(maxAgeMs) || maxAgeMs < 0) {
    return false;
  }
  const age = now - timestamp;
  return age >= -MAX_CLOCK_SKEW_MS && age <= maxAgeMs;
}
