import { getLandingRouteForRole } from '@/utils/navigation';

describe('navigation helpers', () => {
  it('returns default landing for unknown role', () => {
    expect(getLandingRouteForRole(null)).toBe('/(tabs)/home');
  });

  it('returns landing for driver', () => {
    expect(getLandingRouteForRole('driver')).toBe('/(tabs)/driver-tools');
  });

  it('returns landing for parent', () => {
    expect(getLandingRouteForRole('parent')).toBe('/(tabs)/track');
  });

  it('returns landing for attendant', () => {
    expect(getLandingRouteForRole('attendant')).toBe('/(tabs)/attendant');
  });

  it('returns landing for admin', () => {
    expect(getLandingRouteForRole('admin')).toBe('/(tabs)/admin');
  });
});
