type Coordinate = { latitude: number; longitude: number; address: string; name?: string };
export type TravelFareErrorCode = 'invalid-argument' | 'failed-precondition';

/** Domain error kept independent of Firebase so fare validation remains unit-testable. */
export class TravelFareError extends Error {
  constructor(readonly code: TravelFareErrorCode, message: string) {
    super(message);
    this.name = 'TravelFareError';
  }
}

export type TravelBookingInput = {
  pickupLocation: Coordinate;
  dropoffLocation: Coordinate;
  passengers: number;
  serviceClass?: 'standard' | 'comfort' | 'premium';
  vehicleModel: 'no_preference' | 'toyota_land_cruiser_prado_2015' | 'toyota_land_cruiser_2019';
  scheduledTime: number;
};

function parseCoordinate(value: unknown, label: string): Coordinate {
  if (!value || typeof value !== 'object') {
    throw new TravelFareError('invalid-argument', `${label} location is required.`);
  }
  const location = value as Record<string, unknown>;
  if (typeof location.latitude !== 'number' || !Number.isFinite(location.latitude) ||
      location.latitude < -90 || location.latitude > 90 ||
      typeof location.longitude !== 'number' || !Number.isFinite(location.longitude) ||
      location.longitude < -180 || location.longitude > 180 ||
      typeof location.address !== 'string' || location.address.trim().length < 3 || location.address.length > 300) {
    throw new TravelFareError('invalid-argument', `${label} location is invalid.`);
  }
  return {
    latitude: location.latitude,
    longitude: location.longitude,
    address: location.address.trim(),
    ...(typeof location.name === 'string' ? { name: location.name.slice(0, 120) } : {}),
  };
}

export function parseBookingInput(value: unknown): TravelBookingInput {
  if (!value || typeof value !== 'object') {
    throw new TravelFareError('invalid-argument', 'Booking details are required.');
  }
  const input = value as Record<string, unknown>;
  const pickupLocation = parseCoordinate(input.pickupLocation, 'Pickup');
  const dropoffLocation = parseCoordinate(input.dropoffLocation, 'Dropoff');
  if (!Number.isInteger(input.passengers) || (input.passengers as number) < 1 || (input.passengers as number) > 8) {
    throw new TravelFareError('invalid-argument', 'Passenger count must be between 1 and 8.');
  }
  if (input.serviceClass !== undefined && (typeof input.serviceClass !== 'string' ||
      !['standard', 'comfort', 'premium'].includes(input.serviceClass))) {
    throw new TravelFareError('invalid-argument', 'The legacy fare class is invalid.');
  }
  const vehicleModel = input.vehicleModel ?? 'no_preference';
  if (typeof vehicleModel !== 'string' ||
      !['no_preference', 'toyota_land_cruiser_prado_2015', 'toyota_land_cruiser_2019'].includes(vehicleModel)) {
    throw new TravelFareError('invalid-argument', 'Select a valid car model preference.');
  }
  if (typeof input.scheduledTime !== 'number' || !Number.isFinite(input.scheduledTime) ||
      input.scheduledTime < Date.now() - 60_000) {
    throw new TravelFareError('invalid-argument', 'Select a valid pickup time.');
  }
  return {
    pickupLocation,
    dropoffLocation,
    passengers: input.passengers as number,
    ...(input.serviceClass ? { serviceClass: input.serviceClass as TravelBookingInput['serviceClass'] } : {}),
    vehicleModel: vehicleModel as TravelBookingInput['vehicleModel'],
    scheduledTime: input.scheduledTime,
  };
}

export function calculateTravelFare(input: TravelBookingInput, pricing: Record<string, unknown>) {
  const numeric = (field: string) => typeof pricing[field] === 'number' ? pricing[field] as number : NaN;
  const baseFareCents = numeric('baseFareCents');
  const perKmCents = numeric('perKmCents');
  const minimumFareCents = numeric('minimumFareCents');
  const roadDistanceFactor = numeric('roadDistanceFactor');
  const multipliers = pricing.classMultipliers as Record<string, unknown> | undefined;
  const multiplier = multipliers?.[input.serviceClass ?? 'standard'];
  const currency = typeof pricing.currency === 'string' ? pricing.currency.toLowerCase() : '';
  if (![baseFareCents, perKmCents, minimumFareCents, roadDistanceFactor].every(Number.isFinite) ||
      baseFareCents < 0 || perKmCents < 0 || minimumFareCents < 0 || roadDistanceFactor < 1 ||
      typeof multiplier !== 'number' || !Number.isFinite(multiplier) || multiplier <= 0 ||
      !/^[a-z]{3}$/.test(currency)) {
    throw new TravelFareError('failed-precondition', 'Travel pricing configuration is invalid.');
  }

  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = radians(input.dropoffLocation.latitude - input.pickupLocation.latitude);
  const longitudeDelta = radians(input.dropoffLocation.longitude - input.pickupLocation.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(input.pickupLocation.latitude)) * Math.cos(radians(input.dropoffLocation.latitude)) *
    Math.sin(longitudeDelta / 2) ** 2;
  const boundedA = Math.min(1, Math.max(0, a));
  const straightLineKm = 6371 * 2 * Math.atan2(Math.sqrt(boundedA), Math.sqrt(1 - boundedA));
  const estimatedRoadKm = straightLineKm * roadDistanceFactor;
  const baseAmount = Math.max(minimumFareCents, baseFareCents + perKmCents * estimatedRoadKm);
  const amountCents = Math.max(1, Math.round(baseAmount * multiplier));
  const roundedRoadKm = Math.round(estimatedRoadKm * 100) / 100;
  if (!Number.isFinite(roundedRoadKm) || !Number.isSafeInteger(amountCents)) {
    throw new TravelFareError('failed-precondition', 'Travel pricing configuration is invalid.');
  }
  return {
    amountCents,
    currency,
    straightLineKm: Math.round(straightLineKm * 100) / 100,
    estimatedRoadKm: roundedRoadKm,
  };
}
