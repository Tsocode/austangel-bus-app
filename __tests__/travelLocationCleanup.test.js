const React = require('react');
const Location = require('expo-location');
const { useAuthContext } = require('../providers/AuthProvider');
const { updateDriverLocation } = require('../services/firebase-travel');
const { FlatList } = require('react-native');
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

test('publishes the actual fix time and ignores invalid or older fixes', async () => {
  const now = Date.now();
  const trip = { id: 'trip', driverId: 'driver', status: 'in_progress', requestedTime: 0 };
  useAuthContext.mockReturnValue({ profile: { id: 'driver', role: 'driver', primaryService: 'travel' } });
  jest.spyOn(React, 'useState')
    .mockImplementation((initial) => [typeof initial === 'function' ? initial() : initial, jest.fn()])
    .mockReturnValueOnce([{ key: JSON.stringify(['driver', true]), assigned: [trip], available: [] }, jest.fn()]);
  jest.spyOn(React, 'useRef').mockReturnValue({ current: null });
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  const effects = [];
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => { effects.push(effect); });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  Location.watchPositionAsync.mockResolvedValue({ remove: jest.fn() });
  updateDriverLocation.mockResolvedValue();

  MonitorTripScreen();
  const cleanup = effects[3]();
  await Promise.resolve();
  const onPosition = Location.watchPositionAsync.mock.calls[0][1];
  const coords = { latitude: 6.5, longitude: 3.3, speed: -1, heading: NaN, accuracy: -1 };
  onPosition({ coords, timestamp: now - 1000 });
  onPosition({ coords, timestamp: now - 2000 });
  onPosition({ coords, timestamp: now - 121000 });
  onPosition({ coords: { ...coords, latitude: 91 }, timestamp: now });

  expect(updateDriverLocation).toHaveBeenCalledTimes(1);
  expect(updateDriverLocation).toHaveBeenCalledWith('driver', {
    latitude: 6.5, longitude: 3.3, timestamp: now - 1000, tripId: 'trip',
    speed: undefined, bearing: undefined, accuracy: undefined,
  });
  cleanup();
});

test.each([
  ['different trip', { tripId: 'old-trip' }],
  ['expired fix', { timestamp: Date.now() - 121000 }],
])('does not render a %s as the live driver location', (_, overrides) => {
  const trip = { id: 'trip', driverId: 'driver', status: 'in_progress', requestedTime: 0 };
  const location = {
    userId: 'driver', tripId: 'trip', latitude: 6.5, longitude: 3.3, timestamp: Date.now(),
    ...overrides,
  };
  useAuthContext.mockReturnValue({ profile: { id: 'passenger', travelRole: 'passenger' } });
  jest.spyOn(React, 'useState')
    .mockImplementation((initial) => [typeof initial === 'function' ? initial() : initial, jest.fn()])
    .mockReturnValueOnce([{ key: JSON.stringify(['passenger', false]), assigned: [trip] }, jest.fn()])
    .mockReturnValueOnce([{ trip: location }, jest.fn()]);
  jest.spyOn(React, 'useRef').mockReturnValue({ current: null });
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useEffect').mockImplementation(() => {});

  const tree = MonitorTripScreen();
  const descendants = (node) => {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(descendants);
    return [node, ...descendants(node.props?.children)];
  };
  const list = descendants(tree).find((node) => node.type === FlatList);
  const card = list.props.renderItem({ item: trip });
  const text = descendants(card).flatMap((node) => React.Children.toArray(node.props?.children))
    .filter((child) => typeof child === 'string').join(' ');
  expect(text).toContain('Driver location is unavailable or out of date.');
  expect(text).not.toContain('Driver at');
  const vehicleMap = descendants(tree).find((node) =>
    Array.isArray(node.props?.points) && node.props.points.some((point) => point.id === 'vehicle'));
  expect(vehicleMap).toBeUndefined();
});
