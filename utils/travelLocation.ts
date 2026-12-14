import { isFreshLocationTimestamp } from '@/utils/locationFreshness';

export type TravelLiveLocation = {
  userId?: unknown;
  tripId?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  speed?: unknown;
  timestamp?: unknown;
};

export function getFreshTravelLocation(
  location: TravelLiveLocation | null | undefined,
  tripId: string,
  driverId: string,
  now: number
): (TravelLiveLocation & { latitude: number; longitude: number; timestamp: number }) | null {
  if (!location || location.tripId !== tripId || location.userId !== driverId ||
      typeof location.latitude !== 'number' || !Number.isFinite(location.latitude) ||
      location.latitude < -90 || location.latitude > 90 ||
      typeof location.longitude !== 'number' || !Number.isFinite(location.longitude) ||
      location.longitude < -180 || location.longitude > 180 ||
      typeof location.timestamp !== 'number' ||
      !isFreshLocationTimestamp(location.timestamp, now, 2 * 60_000)) {
    return null;
  }
  return {
    ...location,
    latitude: location.latitude,
    longitude: location.longitude,
    timestamp: location.timestamp,
  };
}
