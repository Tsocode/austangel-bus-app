import { deleteField, doc, setDoc } from 'firebase/firestore';
import { updateDriverLocation } from '@/services/firebase-travel';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(() => 'location-ref'),
  setDoc: jest.fn().mockResolvedValue(undefined),
  deleteField: jest.fn(() => 'delete-field'),
}));
jest.mock('@/services/firebase', () => ({ db: {}, functions: {} }));

test('publishes the fix timestamp and clears previously stored optional sensor values', async () => {
  await updateDriverLocation('driver', {
    latitude: 6.5, longitude: 3.3, timestamp: 12345, tripId: 'trip', speed: 0,
  });
  expect(doc).toHaveBeenCalledWith(expect.anything(), 'liveLocations', 'driver');
  expect(setDoc).toHaveBeenCalledWith('location-ref', {
    userId: 'driver', latitude: 6.5, longitude: 3.3, timestamp: 12345, tripId: 'trip',
    speed: 0, bearing: 'delete-field', accuracy: 'delete-field', status: 'on_trip',
  }, { merge: true });
  expect(deleteField).toHaveBeenCalledTimes(2);
});
