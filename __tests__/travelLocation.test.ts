import { getFreshTravelLocation } from '@/utils/travelLocation';

const now = 1_800_000_000_000;
const location = {
  userId: 'driver', tripId: 'trip', latitude: 6.5, longitude: 3.3, timestamp: now,
};

test('accepts a recent location for the expected driver and trip', () => {
  expect(getFreshTravelLocation(location, 'trip', 'driver', now)).toEqual(location);
});

test.each([
  { ...location, tripId: 'other' },
  { ...location, userId: 'other' },
  { ...location, latitude: NaN },
  { ...location, longitude: 181 },
  { ...location, timestamp: now - 120_001 },
  { ...location, timestamp: now + 30_001 },
  { ...location, timestamp: undefined },
])('rejects mismatched, invalid or stale locations', (invalid) => {
  expect(getFreshTravelLocation(invalid, 'trip', 'driver', now)).toBeNull();
});
