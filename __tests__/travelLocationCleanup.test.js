const React = require('react');
const Location = require('expo-location');
const { useAuthContext } = require('../providers/AuthProvider');
const MonitorTripScreen = require('../app/(travel)/monitor-trip').default;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 1 },
  requestForegroundPermissionsAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));
jest.mock('../providers/AuthProvider', () => ({ useAuthContext: jest.fn() }));
jest.mock('../hooks/useColorScheme', () => ({ useColorScheme: () => 'light' }));
jest.mock('../providers/UnitProvider', () => ({ useDistanceUnit: () => ({ unit: 'km' }) }));
jest.mock('../components/maps/FreeMap', () => ({ default: () => null }));
jest.mock('../services/firebase-travel', () => ({
  acceptTrip: jest.fn(),
  cancelTrip: jest.fn(),
  completeTrip: jest.fn(),
  startTrip: jest.fn(),
  subscribeToAvailableTrips: jest.fn(),
  subscribeToDriverLocation: jest.fn(),
  subscribeToDriverTrips: jest.fn(),
  subscribeToUserTrips: jest.fn(),
  updateDriverLocation: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('removes a GPS subscription that finishes starting after the screen closes', async () => {
  const trip = { id: 'trip', driverId: 'driver', status: 'in_progress', requestedTime: 0 };
  useAuthContext.mockReturnValue({ profile: { id: 'driver', role: 'driver', primaryService: 'travel' } });
  const fallbackSetter = jest.fn();
  jest.spyOn(React, 'useState')
    .mockImplementation((initial) => [typeof initial === 'function' ? initial() : initial, fallbackSetter])
    .mockReturnValueOnce([{ key: JSON.stringify(['driver', true]), assigned: [trip], available: [] }, jest.fn()])
    .mockReturnValueOnce([{}, jest.fn()])
    .mockReturnValueOnce([null, jest.fn()])
    .mockReturnValueOnce([null, jest.fn()])
    .mockReturnValueOnce([{}, jest.fn()])
    .mockReturnValueOnce(['', jest.fn()])
    .mockReturnValueOnce([null, jest.fn()])
    .mockReturnValueOnce([true, jest.fn()]);
  jest.spyOn(React, 'useRef').mockReturnValue({ current: null });
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  const effects = [];
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => { effects.push(effect); });
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  let finishWatch;
  Location.watchPositionAsync.mockReturnValue(new Promise((resolve) => { finishWatch = resolve; }));

  MonitorTripScreen();
  const cleanup = effects[3]();
  await Promise.resolve();
  expect(Location.watchPositionAsync).toHaveBeenCalled();
  cleanup();
  const subscription = { remove: jest.fn() };
  finishWatch(subscription);
  await Promise.resolve();

  expect(subscription.remove).toHaveBeenCalledTimes(1);
});
