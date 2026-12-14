import type { Href } from 'expo-router';

import { SchoolRole, TravelRole, ServiceType } from '@/models/user';

/** Public disclosures are accessible regardless of sign-in or selected service. */
export function isPublicLegalRoute(segments: readonly string[]): boolean {
  const firstSegment = segments[0];
  return firstSegment === 'privacy' || firstSegment === 'terms' || firstSegment === 'delete-account';
}

/** Public web pages must remain reachable before a visitor selects a service or signs in. */
export function isPublicUnauthenticatedRoute(segments: readonly string[], platform: 'web' | 'native'): boolean {
  if (isPublicLegalRoute(segments)) return true;
  const firstSegment = segments[0];
  return platform === 'web' && (segments.length === 0 || (segments.length === 1 && firstSegment === 'index'));
}

// School Transport routes
const SCHOOL_ROLE_LANDING: Record<SchoolRole, Href> = {
  parent: '/(tabs)/track',
  driver: '/(tabs)/driver-tools',
  attendant: '/(tabs)/attendant',
  admin: '/(tabs)/admin',
};

// Vehicle & Travel routes
const TRAVEL_ROLE_LANDING: Record<TravelRole, Href> = {
  passenger: '/(travel)',
  driver: '/(travel)',
};

export function getLandingRouteForRole(
  role: SchoolRole | TravelRole | null | undefined,
  service?: ServiceType
): Href {
  if (!role) {
    return '/(tabs)/home';
  }

  if (service === 'travel') {
    return TRAVEL_ROLE_LANDING[role as TravelRole] ?? '/(travel)';
  }

  // A driver can use either service; without an explicit service, keep the
  // existing school transport default.
  const isSchoolRole = ['admin', 'driver', 'parent', 'attendant'].includes(role as string);

  if (isSchoolRole) {
    return SCHOOL_ROLE_LANDING[role as SchoolRole] ?? '/(tabs)/home';
  } else {
    return TRAVEL_ROLE_LANDING[role as TravelRole] ?? '/(travel)';
  }
}

export function getServiceFromRole(role: SchoolRole | TravelRole | null | undefined): ServiceType {
  if (!role) return 'school';
  
  const isSchoolRole = ['admin', 'driver', 'parent', 'attendant'].includes(role as string);
  return isSchoolRole ? 'school' : 'travel';
}
