import { calculateTravelFare, parseBookingInput } from '../functions/src/travelFare';

const request = {
  pickupLocation: { latitude: 6.5, longitude: 3.3, address: ' Pickup ' },
  dropoffLocation: { latitude: 6.6, longitude: 3.4, address: 'Dropoff' },
  passengers: 1,
  scheduledTime: 4102444800000,
};
const pricing = {
  baseFareCents: 500,
  perKmCents: 100,
  minimumFareCents: 600,
  roadDistanceFactor: 1.2,
  classMultipliers: { standard: 1, comfort: 1.5 },
  currency: 'USD',
};

test('returns a finite server-priced quote with the selected legacy class', () => {
  const input = parseBookingInput({ ...request, serviceClass: 'comfort' });
  const quote = calculateTravelFare(input, pricing);
  expect(input.pickupLocation.address).toBe('Pickup');
  expect(quote).toEqual({ amountCents: 3571, currency: 'usd', straightLineKm: 15.67, estimatedRoadKm: 18.81 });
});

test.each([NaN, Infinity, -Infinity])('rejects non-finite location and pickup times: %s', (value) => {
  expect(() => parseBookingInput({
    ...request, pickupLocation: { ...request.pickupLocation, latitude: value },
  })).toThrow('Pickup location is invalid.');
  expect(() => parseBookingInput({ ...request, scheduledTime: value }))
    .toThrow('Select a valid pickup time.');
});

test('rejects non-string class and vehicle values instead of coercing them', () => {
  expect(() => parseBookingInput({ ...request, serviceClass: ['standard'] }))
    .toThrow('The legacy fare class is invalid.');
  expect(() => parseBookingInput({ ...request, vehicleModel: ['no_preference'] }))
    .toThrow('Select a valid car model preference.');
});

test.each([NaN, Infinity, -Infinity])('rejects non-finite fare multipliers: %s', (multiplier) => {
  expect(() => calculateTravelFare(parseBookingInput(request), {
    ...pricing, classMultipliers: { standard: multiplier },
  })).toThrow('Travel pricing configuration is invalid.');
});

test('rejects pricing that would exceed safe charge or distance values', () => {
  const input = parseBookingInput(request);
  expect(() => calculateTravelFare(input, { ...pricing, baseFareCents: Number.MAX_VALUE }))
    .toThrow('Travel pricing configuration is invalid.');
  expect(() => calculateTravelFare(input, {
    ...pricing, roadDistanceFactor: Number.MAX_VALUE, perKmCents: 0,
  })).toThrow('Travel pricing configuration is invalid.');
});

test('produces a valid distance for antipodal coordinates', () => {
  const input = parseBookingInput({
    ...request,
    pickupLocation: { latitude: 48.8566, longitude: 2.3522, address: 'Paris' },
    dropoffLocation: { latitude: -48.8566, longitude: -177.6478, address: 'Antipode' },
  });
  expect(calculateTravelFare(input, pricing).straightLineKm).toBeCloseTo(20015.09, 2);
});
