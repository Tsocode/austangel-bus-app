export type DistanceUnit = 'km' | 'mi';

export function formatDistance(meters: number, unit: DistanceUnit): string {
  if (!Number.isFinite(meters) || meters < 0) return 'Unavailable';
  if (unit === 'mi') {
    return meters < 1609.344 ? `${Math.round(meters * 3.28084)} ft` : `${(meters / 1609.344).toFixed(1)} mi`;
  }
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function formatSpeed(kilometersPerHour: number, unit: DistanceUnit): string {
  if (!Number.isFinite(kilometersPerHour) || kilometersPerHour < 0) return 'Unavailable';
  return unit === 'mi'
    ? `${Math.round(kilometersPerHour / 1.609344)} mph`
    : `${Math.round(kilometersPerHour)} km/h`;
}
