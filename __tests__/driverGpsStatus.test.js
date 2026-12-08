const React = require('react');
const Location = require('expo-location');
const { useAuthContext } = require('../providers/AuthProvider');
const { updateLiveLocation, updateLiveVehicleSpeed } = require('../services/realtime/locations');
const DriverToolsScreen = require('../app/(tabs)/driver-tools').default;

jest.mock('expo-location', () => ({
  Accuracy: { High: 1, BestForNavigation: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn() }));
jest.mock('../providers/AuthProvider', () => ({ useAuthContext: jest.fn() }));
jest.mock('../providers/UnitProvider', () => ({ useDistanceUnit: () => ({ unit: 'km' }) }));
jest.mock('../hooks/useColorScheme', () => ({ useColorScheme: () => 'light' }));
jest.mock('../services/firestore/buses', () => ({ getBus: jest.fn(), listBusesForSchoolStaff: jest.fn() }));
jest.mock('../services/firestore/school', () => ({
  finishSchoolTrip: jest.fn(), recordSchoolCheckin: jest.fn(), startSchoolTrip: jest.fn(),
  subscribeToBusRoster: jest.fn(), subscribeToBusTrips: jest.fn(), subscribeToTripCheckins: jest.fn(),
}));
jest.mock('../services/realtime/locations', () => ({
  clearEmbeddedLiveVehicleSpeed: jest.fn(), clearLiveVehicleSpeed: jest.fn(),
  updateLiveLocation: jest.fn(), updateLiveVehicleSpeed: jest.fn(),
}));

const position = { coords: { latitude: 6.5, longitude: 3.3, heading: 0, speed: 2 }, timestamp: Date.now() };

function setup() {
  const statusSetter = jest.fn();
  const retrySetter = jest.fn();
  const effects = [];
  let stateIndex = 0;
  const bus = { id: 'bus-1', routeId: 'route-1' };
  const trip = { id: 'trip-1', status: 'in_progress' };
  const assignmentKey = JSON.stringify(['driver-1', 'bus-1']);
  useAuthContext.mockReturnValue({
    role: 'driver', status: 'authorized', profile: { id: 'driver-1', assignedBusId: 'bus-1' },
  });
  jest.spyOn(React, 'useState').mockImplementation((initial) => {
    const index = stateIndex++;
    const value = index === 0 ? bus : index === 2 ? trip : index === 7 ? assignmentKey : index === 12 ? bus.id :
      typeof initial === 'function' ? initial() : initial;
    return [value, index === 6 ? statusSetter : index === 15 ? retrySetter : jest.fn()];
  });
  jest.spyOn(React, 'useRef').mockReturnValue({ current: null });
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => effects.push(effect));
  jest.spyOn(console, 'error').mockImplementation(() => {});
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  Location.getCurrentPositionAsync.mockResolvedValue(position);
  Location.watchPositionAsync.mockResolvedValue({ remove: jest.fn() });
  updateLiveVehicleSpeed.mockResolvedValue();
  DriverToolsScreen();
  return { statusSetter, retrySetter, startGps: effects[2] };
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('only reports GPS active after the location publish succeeds', async () => {
  let resolvePublish;
  updateLiveLocation.mockReturnValue(new Promise((resolve) => { resolvePublish = resolve; }));
  const { statusSetter, retrySetter, startGps } = setup();
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith('Sending bus GPS...');
  expect(updateLiveLocation).toHaveBeenCalledWith('bus-1', expect.objectContaining({ updatedAt: position.timestamp }));

  resolvePublish();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith(expect.stringMatching(/^GPS active/));
  expect(retrySetter).toHaveBeenLastCalledWith(false);
  cleanup();
});

test('reports publication failure', async () => {
  let rejectPublish;
  updateLiveLocation.mockReturnValue(new Promise((_, reject) => { rejectPublish = reject; }));
  const { statusSetter, retrySetter, startGps } = setup();
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  rejectPublish(new Error('offline'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith(
    'GPS is on, but the bus location or speed could not be sent. Check your connection.'
  );
  expect(retrySetter).toHaveBeenLastCalledWith(true);
  cleanup();
});

test('permission denial offers a GPS retry', async () => {
  const { statusSetter, retrySetter, startGps } = setup();
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false });
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith('Location permission is required to broadcast the bus GPS.');
  expect(retrySetter).toHaveBeenLastCalledWith(true);
  cleanup();
});

test('stale GPS data is not published as a fresh location', async () => {
  const { statusSetter, retrySetter, startGps } = setup();
  Location.getCurrentPositionAsync.mockResolvedValue({ ...position, timestamp: Date.now() - 121000 });
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(updateLiveLocation).not.toHaveBeenCalled();
  expect(statusSetter).toHaveBeenLastCalledWith('GPS location is stale or invalid. Check location services or retry GPS.');
  expect(retrySetter).toHaveBeenLastCalledWith(true);
  cleanup();
});

test('a stale GPS update cannot be overwritten by an older successful publish', async () => {
  let resolvePublish;
  updateLiveLocation.mockReturnValue(new Promise((resolve) => { resolvePublish = resolve; }));
  const { statusSetter, startGps } = setup();
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  Location.watchPositionAsync.mock.calls[0][1]({ ...position, timestamp: Date.now() - 121000 });
  resolvePublish();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith('GPS location is stale or invalid. Check location services or retry GPS.');
  cleanup();
});

test('a late successful publish cannot hide a failed GPS watch', async () => {
  let resolvePublish;
  updateLiveLocation.mockReturnValue(new Promise((resolve) => { resolvePublish = resolve; }));
  const { statusSetter, retrySetter, startGps } = setup();
  Location.watchPositionAsync.mockRejectedValue(new Error('watch failed'));
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith('Could not start GPS. Check that location services are enabled.');
  resolvePublish();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith('Could not start GPS. Check that location services are enabled.');
  expect(retrySetter).toHaveBeenLastCalledWith(true);
  cleanup();
});

test('GPS is not shown as active until the watch is ready', async () => {
  let resolveWatch;
  updateLiveLocation.mockResolvedValue();
  const { statusSetter, startGps } = setup();
  Location.watchPositionAsync.mockReturnValue(new Promise((resolve) => { resolveWatch = resolve; }));
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith('Starting GPS monitoring...');
  resolveWatch({ remove: jest.fn() });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith(expect.stringMatching(/^GPS active/));
  cleanup();
});

test('a GPS watch that starts after timeout is removed and cannot publish', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(position.timestamp);
  let resolveWatch;
  const remove = jest.fn();
  updateLiveLocation.mockResolvedValue();
  const { statusSetter, retrySetter, startGps } = setup();
  Location.watchPositionAsync.mockReturnValue(new Promise((resolve) => { resolveWatch = resolve; }));
  const cleanup = startGps();
  await jest.advanceTimersByTimeAsync(15000);
  expect(statusSetter).toHaveBeenLastCalledWith('Starting GPS monitoring timed out. Check location services or retry GPS.');
  expect(retrySetter).toHaveBeenLastCalledWith(true);
  resolveWatch({ remove });
  await jest.advanceTimersByTimeAsync(0);
  expect(remove).toHaveBeenCalledTimes(1);
  Location.watchPositionAsync.mock.calls[0][1]({ ...position, timestamp: Date.now() });
  expect(updateLiveLocation).toHaveBeenCalledTimes(1);
  cleanup();
});

test('GPS location timeout offers retry and ignores a late fix', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(position.timestamp);
  let resolvePosition;
  const { statusSetter, retrySetter, startGps } = setup();
  Location.getCurrentPositionAsync.mockReturnValue(new Promise((resolve) => { resolvePosition = resolve; }));
  const cleanup = startGps();
  await jest.advanceTimersByTimeAsync(15000);
  expect(statusSetter).toHaveBeenLastCalledWith('Getting the GPS location timed out. Check location services or retry GPS.');
  expect(retrySetter).toHaveBeenLastCalledWith(true);
  resolvePosition(position);
  await jest.advanceTimersByTimeAsync(0);
  expect(updateLiveLocation).not.toHaveBeenCalled();
  expect(Location.watchPositionAsync).not.toHaveBeenCalled();
  cleanup();
});

test('a GPS watch that resolves after cleanup is removed', async () => {
  let resolveWatch;
  const remove = jest.fn();
  updateLiveLocation.mockResolvedValue();
  const { startGps } = setup();
  Location.watchPositionAsync.mockReturnValue(new Promise((resolve) => { resolveWatch = resolve; }));
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  cleanup();
  resolveWatch({ remove });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(remove).toHaveBeenCalledTimes(1);
});

test('GPS permission timeout offers retry and ignores a late permission result', async () => {
  jest.useFakeTimers();
  let resolvePermission;
  const { statusSetter, retrySetter, startGps } = setup();
  Location.requestForegroundPermissionsAsync.mockReturnValue(new Promise((resolve) => { resolvePermission = resolve; }));
  const cleanup = startGps();
  await jest.advanceTimersByTimeAsync(15000);
  expect(statusSetter).toHaveBeenLastCalledWith('GPS permission request timed out. Check location services or retry GPS.');
  expect(retrySetter).toHaveBeenLastCalledWith(true);
  resolvePermission({ granted: true });
  await jest.advanceTimersByTimeAsync(0);
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  cleanup();
});

test('a silent GPS watch eventually reports a stale location, and fresh fixes recover', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(position.timestamp);
  updateLiveLocation.mockResolvedValue();
  const { statusSetter, retrySetter, startGps } = setup();
  const cleanup = startGps();
  await jest.advanceTimersByTimeAsync(0);
  expect(statusSetter).toHaveBeenLastCalledWith(expect.stringMatching(/^GPS active/));
  await jest.advanceTimersByTimeAsync(120001);
  expect(statusSetter).toHaveBeenLastCalledWith('GPS location is stale. Check location services or retry GPS.');
  expect(retrySetter).toHaveBeenLastCalledWith(true);
  Location.watchPositionAsync.mock.calls[0][1]({ ...position, timestamp: Date.now() });
  await jest.advanceTimersByTimeAsync(0);
  expect(statusSetter).toHaveBeenLastCalledWith(expect.stringMatching(/^GPS active/));
  expect(retrySetter).toHaveBeenLastCalledWith(false);
  cleanup();
});

test('a pending GPS publish cannot report active after the fix expires', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(position.timestamp);
  let resolvePublish;
  updateLiveLocation.mockReturnValue(new Promise((resolve) => { resolvePublish = resolve; }));
  const { statusSetter, startGps } = setup();
  const cleanup = startGps();
  await jest.advanceTimersByTimeAsync(120001);
  expect(statusSetter).toHaveBeenLastCalledWith('GPS location is stale. Check location services or retry GPS.');
  resolvePublish();
  await jest.advanceTimersByTimeAsync(0);
  expect(statusSetter).toHaveBeenLastCalledWith('GPS location is stale. Check location services or retry GPS.');
  cleanup();
});

test('a late GPS publish is not marked active after the clock advances past freshness', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(position.timestamp);
  let resolvePublish;
  updateLiveLocation.mockReturnValue(new Promise((resolve) => { resolvePublish = resolve; }));
  const { statusSetter, startGps } = setup();
  const cleanup = startGps();
  await jest.advanceTimersByTimeAsync(0);
  jest.setSystemTime(position.timestamp + 120001);
  resolvePublish();
  await jest.advanceTimersByTimeAsync(0);
  expect(statusSetter).toHaveBeenLastCalledWith('GPS location is stale. Check location services or retry GPS.');
  cleanup();
});

test('reports a speed publication failure rather than claiming GPS is active', async () => {
  updateLiveLocation.mockResolvedValue();
  const { statusSetter, startGps } = setup();
  updateLiveVehicleSpeed.mockRejectedValue(new Error('speed update failed'));
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith(
    'GPS is on, but the bus location or speed could not be sent. Check your connection.'
  );
  cleanup();
});

test('an older failure cannot overwrite the latest successful GPS status', async () => {
  let rejectFirst;
  updateLiveLocation
    .mockReturnValueOnce(new Promise((_, reject) => { rejectFirst = reject; }))
    .mockResolvedValueOnce();
  const { statusSetter, startGps } = setup();
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  Location.watchPositionAsync.mock.calls[0][1](position);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith(expect.stringMatching(/^GPS active/));
  rejectFirst(new Error('older write failed'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith(expect.stringMatching(/^GPS active/));
  cleanup();
});

test('ignores a successful publish that completes after the trip closes', async () => {
  let resolvePublish;
  updateLiveLocation.mockReturnValue(new Promise((resolve) => { resolvePublish = resolve; }));
  const { statusSetter, startGps } = setup();
  const cleanup = startGps();
  await new Promise((resolve) => setTimeout(resolve, 0));
  cleanup();
  resolvePublish();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(statusSetter).toHaveBeenLastCalledWith('Sending bus GPS...');
});
