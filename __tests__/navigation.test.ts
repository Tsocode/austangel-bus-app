import { getLandingRouteForRole, isPublicLegalRoute, isPublicUnauthenticatedRoute } from '@/utils/navigation';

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

  it('keeps disclosures public before service selection on web and native', () => {
    expect(isPublicUnauthenticatedRoute(['privacy'], 'web')).toBe(true);
    expect(isPublicUnauthenticatedRoute(['terms'], 'web')).toBe(true);
    expect(isPublicLegalRoute(['privacy'])).toBe(true);
    expect(isPublicLegalRoute(['terms'])).toBe(true);
    expect(isPublicLegalRoute(['delete-account'])).toBe(true);
    expect(isPublicUnauthenticatedRoute(['delete-account'], 'web')).toBe(true);
    expect(isPublicUnauthenticatedRoute(['delete-account'], 'native')).toBe(true);
    expect(isPublicLegalRoute(['(tabs)', 'settings'])).toBe(false);
  });

  it('keeps the web landing page public but not protected app routes', () => {
    expect(isPublicUnauthenticatedRoute([], 'web')).toBe(true);
    expect(isPublicUnauthenticatedRoute(['index'], 'web')).toBe(true);
    expect(isPublicUnauthenticatedRoute(['(tabs)', 'settings'], 'web')).toBe(false);
    expect(isPublicUnauthenticatedRoute(['(auth)', 'login'], 'web')).toBe(false);
    expect(isPublicUnauthenticatedRoute([], 'native')).toBe(false);
  });
});
