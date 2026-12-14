const React = require('react');
const Location = require('expo-location');
const { Alert } = require('react-native');
const { useAuthContext } = require('../providers/AuthProvider');
const { getBus, listBusesForSchoolStaff } = require('../services/firestore/buses');
const { finishSchoolTrip, recordSchoolCheckin, startSchoolTrip, subscribeToBusRoster, subscribeToBusTrips, subscribeToTripCheckins } = require('../services/firestore/school');
const { MULTIPLE_ACTIVE_SCHOOL_TRIPS } = require('../utils/schoolTrips');
const DriverScreen = require('../app/(tabs)/driver-tools').default;
const AttendantScreen = require('../app/(tabs)/attendant').default;

jest.mock('expo-location', () => ({
  Accuracy: { High: 1, BestForNavigation: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));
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

const bus = { id: 'bus-1', nickname: 'School bus', routeId: 'route-1' };
const trip = { id: 'trip-1', status: 'in_progress' };
const student = { id: 'child', parentId: 'parent', displayName: 'Student' };
const validPosition = () => ({ coords: { latitude: 6.5, longitude: 3.3 }, timestamp: Date.now() });
const roles = [
  { role: 'driver', screen: DriverScreen, loadedIndex: 7, errorIndex: 10, rosterIndex: 11, tripsIndex: 12, retryIndex: 13, conflictIndex: 17 },
  { role: 'attendant', screen: AttendantScreen, loadedIndex: 6, errorIndex: 8, rosterIndex: 9, tripsIndex: 10, retryIndex: 11, conflictIndex: 12 },
];

function setup(config, { rosterReady = true, tripsReady = true, checkinsReady = true, error = null, conflict = false, currentTrip = trip, assignedBus = bus, gpsNeedsRetry = false, previousLocation = null } = {}) {
  const setters = [];
  const effects = [];
  let index = 0;
  const staffId = 'staff-1';
  useAuthContext.mockReturnValue({
    role: config.role, status: 'authorized', profile: { id: staffId, assignedBusId: bus.id },
  });
  jest.spyOn(React, 'useState').mockImplementation((initial) => {
    const stateIndex = index++;
    let value = typeof initial === 'function' ? initial() : initial;
    if (stateIndex === 0) value = assignedBus;
    if (stateIndex === 1) value = [student];
    if (stateIndex === 2) value = currentTrip;
    if (stateIndex === 3) value = checkinsReady ? { tripId: trip.id, items: [] } : null;
    if (config.role === 'driver' && stateIndex === 4) value = previousLocation;
    if (stateIndex === config.loadedIndex) value = JSON.stringify([staffId, bus.id]);
    if (stateIndex === config.errorIndex) value = error;
    if (stateIndex === config.rosterIndex) value = rosterReady ? bus.id : null;
    if (stateIndex === config.tripsIndex) value = tripsReady ? bus.id : null;
    if (stateIndex === config.conflictIndex) value = conflict;
    if (config.role === 'driver' && stateIndex === 15) value = gpsNeedsRetry;
    const setter = jest.fn();
    setters[stateIndex] = setter;
    return [value, setter];
  });
  jest.spyOn(React, 'useRef').mockImplementation((value) => ({ current: value }));
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => effects.push(effect));
  getBus.mockResolvedValue(bus);
  subscribeToBusRoster.mockReturnValue(jest.fn());
  subscribeToBusTrips.mockReturnValue(jest.fn());
  subscribeToTripCheckins.mockReturnValue(jest.fn());
  return { screen: config.screen(), setters, effects };
}

function findByTitle(element, title) {
  if (!element || typeof element !== 'object') return undefined;
  if (element.props?.title === title) return element;
  for (const child of React.Children.toArray(element.props?.children)) {
    const match = findByTitle(child, title);
    if (match) return match;
  }
  return undefined;
}

function findAlert(element) {
  if (!element || typeof element !== 'object') return undefined;
  if (element.props?.accessibilityRole === 'alert') return element;
  for (const child of React.Children.toArray(element.props?.children)) {
    const match = findAlert(child);
    if (match) return match;
  }
  return undefined;
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test.each(roles)('$role times out assignment reads and ignores a late result', async (config) => {
  jest.useFakeTimers();
  let resolveBus;
  const { setters, effects } = setup(config);
  getBus.mockReturnValue(new Promise((resolve) => { resolveBus = resolve; }));
  const cleanup = effects[0]();
  await jest.advanceTimersByTimeAsync(10000);
  expect(setters[config.errorIndex]).toHaveBeenLastCalledWith('Loading the school bus timed out. Check your connection and retry.');
  expect(setters[config.loadedIndex]).toHaveBeenLastCalledWith(JSON.stringify(['staff-1', bus.id]));
  resolveBus(bus);
  await jest.advanceTimersByTimeAsync(0);
  expect(subscribeToBusRoster).not.toHaveBeenCalled();
  expect(subscribeToBusTrips).not.toHaveBeenCalled();
  cleanup();

  getBus.mockResolvedValue(bus);
  const cleanupRetry = effects[0]();
  await jest.advanceTimersByTimeAsync(0);
  expect(subscribeToBusRoster).toHaveBeenCalledTimes(1);
  expect(subscribeToBusTrips).toHaveBeenCalledTimes(1);
  cleanupRetry();
});

test.each(roles)('$role ignores an assignment timeout after screen cleanup', async (config) => {
  jest.useFakeTimers();
  const { setters, effects } = setup(config);
  getBus.mockReturnValue(new Promise(() => {}));
  const cleanup = effects[0]();
  cleanup();
  await jest.advanceTimersByTimeAsync(10000);
  expect(setters[config.errorIndex]).not.toHaveBeenCalled();
  expect(setters[config.loadedIndex]).not.toHaveBeenCalled();
  expect(subscribeToBusRoster).not.toHaveBeenCalled();
});

test.each(roles)('$role reports school feeds that never deliver a first snapshot', async (config) => {
  jest.useFakeTimers();
  const { setters, effects } = setup(config);
  const cleanup = effects[0]();
  await jest.advanceTimersByTimeAsync(0);
  const rosterCallbacks = subscribeToBusRoster.mock.calls[0];
  const tripCallbacks = subscribeToBusTrips.mock.calls[0];
  const stopRoster = subscribeToBusRoster.mock.results[0].value;
  const stopTrips = subscribeToBusTrips.mock.results[0].value;
  await jest.advanceTimersByTimeAsync(15000);
  expect(setters[config.errorIndex]).toHaveBeenCalledWith('Could not load this bus roster: Roster loading timed out. Check your connection and retry.');
  expect(setters[config.errorIndex]).toHaveBeenCalledWith('Could not load school trips: Trip status loading timed out. Check your connection and retry.');
  expect(stopRoster).toHaveBeenCalledTimes(1);
  expect(stopTrips).toHaveBeenCalledTimes(1);
  setters[1].mockClear();
  setters[2].mockClear();
  rosterCallbacks[1]([student]);
  tripCallbacks[1]([trip]);
  expect(setters[1]).not.toHaveBeenCalled();
  expect(setters[2]).not.toHaveBeenCalled();
  cleanup();
});

test.each(roles)('$role times out a check-in feed without a first snapshot', async (config) => {
  jest.useFakeTimers();
  const { setters, effects } = setup(config);
  const cleanup = effects[1]();
  const stop = subscribeToTripCheckins.mock.results[0].value;
  await jest.advanceTimersByTimeAsync(15000);
  expect(setters[config.errorIndex]).toHaveBeenCalledWith('Could not load trip check-ins: Check-in loading timed out. Check your connection and retry.');
  expect(setters[3]).toHaveBeenCalledWith(null);
  expect(stop).toHaveBeenCalledTimes(1);
  cleanup();
});

test.each(roles)('$role does not time out an established school feed', async (config) => {
  jest.useFakeTimers();
  const { setters, effects } = setup(config);
  const cleanup = effects[0]();
  await jest.advanceTimersByTimeAsync(0);
  subscribeToBusRoster.mock.calls[0][1]([student]);
  subscribeToBusTrips.mock.calls[0][1]([trip]);
  setters[config.errorIndex].mockClear();
  await jest.advanceTimersByTimeAsync(15000);
  expect(setters[config.errorIndex]).not.toHaveBeenCalled();
  cleanup();
});

test.each(roles)('$role cancels listener timeouts when the screen is cleaned up', async (config) => {
  jest.useFakeTimers();
  const { setters, effects } = setup(config);
  const cleanup = effects[0]();
  await jest.advanceTimersByTimeAsync(0);
  cleanup();
  setters[config.errorIndex].mockClear();
  await jest.advanceTimersByTimeAsync(15000);
  expect(setters[config.errorIndex]).not.toHaveBeenCalled();
});

test.each(roles)('$role cleans up the roster if setting up trips fails', async (config) => {
  const { setters, effects } = setup(config);
  subscribeToBusTrips.mockImplementation(() => { throw new Error('Trip setup failed'); });
  const cleanup = effects[0]();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(subscribeToBusRoster.mock.results[0].value).toHaveBeenCalledTimes(1);
  expect(setters[config.errorIndex]).toHaveBeenCalledWith('Trip setup failed');
  cleanup();
});

test.each(roles)('$role clears roster and trip state after listener errors', async (config) => {
  const { setters, effects } = setup(config);
  const cleanup = effects[0]();
  await new Promise((resolve) => setTimeout(resolve, 0));
  subscribeToBusRoster.mock.calls[0][2](new Error('roster denied'));
  expect(setters[1]).toHaveBeenLastCalledWith([]);
  expect(setters[config.rosterIndex]).toHaveBeenLastCalledWith(null);
  expect(setters[config.errorIndex]).toHaveBeenLastCalledWith('Could not load this bus roster: roster denied');
  subscribeToBusTrips.mock.calls[0][2](new Error('trips denied'));
  expect(setters[2]).toHaveBeenLastCalledWith(null);
  expect(setters[config.tripsIndex]).toHaveBeenLastCalledWith(null);
  expect(setters[config.errorIndex]).toHaveBeenLastCalledWith('Could not load school trips: trips denied');
  cleanup();
});

test.each(roles)('$role pauses on conflicting active trips and recovers when resolved', async (config) => {
  const { setters, effects } = setup(config);
  const cleanup = effects[0]();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const onTrips = subscribeToBusTrips.mock.calls[0][1];
  onTrips([trip, { ...trip, id: 'trip-2' }]);
  expect(setters[2]).toHaveBeenLastCalledWith(null);
  expect(setters[3]).toHaveBeenLastCalledWith(null);
  expect(setters[config.tripsIndex]).toHaveBeenLastCalledWith(null);
  expect(setters[config.conflictIndex]).toHaveBeenLastCalledWith(true);
  if (config.role === 'driver') {
    expect(setters[6]).toHaveBeenLastCalledWith('Waiting for trip status before sharing GPS.');
  }

  onTrips([trip]);
  expect(setters[2]).toHaveBeenLastCalledWith(trip);
  expect(setters[config.tripsIndex]).toHaveBeenLastCalledWith(bus.id);
  expect(setters[config.conflictIndex]).toHaveBeenLastCalledWith(false);
  cleanup();
});

test.each(roles)('$role displays both a trip conflict and another loading error', (config) => {
  const { screen } = setup(config, { tripsReady: false, conflict: true, error: 'Roster loading failed.' });
  expect(findAlert(screen).props.children).toBe(`Roster loading failed. ${MULTIPLE_ACTIVE_SCHOOL_TRIPS}`);
});

test.each(roles)('$role clears stale attendance when its listener fails', (config) => {
  const { setters, effects } = setup(config);
  const cleanup = effects[1]();
  subscribeToTripCheckins.mock.calls[0][2](new Error('check-ins denied'));
  expect(setters[3]).toHaveBeenLastCalledWith(null);
  expect(setters[config.errorIndex]).toHaveBeenLastCalledWith('Could not load trip check-ins: check-ins denied');
  cleanup();
});

test.each(roles)('$role ignores listener callbacks after cleanup and recovers on a new subscription', async (config) => {
  const first = setup(config);
  const cleanup = first.effects[0]();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const rosterCallbacks = subscribeToBusRoster.mock.calls[0];
  const tripCallbacks = subscribeToBusTrips.mock.calls[0];
  const stopRoster = subscribeToBusRoster.mock.results[0].value;
  const stopTrips = subscribeToBusTrips.mock.results[0].value;
  cleanup();
  expect(stopRoster).toHaveBeenCalled();
  expect(stopTrips).toHaveBeenCalled();
  first.setters[1].mockClear();
  first.setters[2].mockClear();
  first.setters[config.errorIndex].mockClear();
  rosterCallbacks[1]([student]);
  rosterCallbacks[2](new Error('late error'));
  tripCallbacks[1]([trip]);
  tripCallbacks[2](new Error('late error'));
  expect(first.setters[1]).not.toHaveBeenCalled();
  expect(first.setters[2]).not.toHaveBeenCalled();
  expect(first.setters[config.errorIndex]).not.toHaveBeenCalled();

  jest.restoreAllMocks();
  jest.clearAllMocks();
  const recovered = setup(config);
  const cleanupRecovered = recovered.effects[0]();
  await new Promise((resolve) => setTimeout(resolve, 0));
  subscribeToBusRoster.mock.calls[0][1]([student]);
  subscribeToBusTrips.mock.calls[0][1]([trip]);
  expect(recovered.setters[config.rosterIndex]).toHaveBeenLastCalledWith(bus.id);
  expect(recovered.setters[config.tripsIndex]).toHaveBeenLastCalledWith(bus.id);
  expect(recovered.setters[2]).toHaveBeenLastCalledWith(trip);
  cleanupRecovered();
});

test.each(roles)('$role ignores attendance callbacks after cleanup', (config) => {
  const { setters, effects } = setup(config);
  const cleanup = effects[1]();
  const callbacks = subscribeToTripCheckins.mock.calls[0];
  cleanup();
  setters[3].mockClear();
  setters[config.errorIndex].mockClear();
  callbacks[1]([]);
  callbacks[2](new Error('late error'));
  expect(setters[3]).not.toHaveBeenCalled();
  expect(setters[config.errorIndex]).not.toHaveBeenCalled();
});

test.each(roles)('$role waits for trip readiness before subscribing to check-ins', (config) => {
  const { effects } = setup(config, { tripsReady: false });
  effects[1]();
  expect(subscribeToTripCheckins).not.toHaveBeenCalled();
});

test.each(roles)('$role accepts a fresh attendance snapshot after recovery', (config) => {
  const { setters, effects } = setup(config);
  const cleanup = effects[1]();
  subscribeToTripCheckins.mock.calls[0][1]([]);
  expect(setters[3]).toHaveBeenLastCalledWith({ tripId: trip.id, items: [] });
  cleanup();
});

test.each(roles)('$role cannot record attendance until subscriptions are ready', (config) => {
  const { screen } = setup(config, { checkinsReady: false });
  expect(findByTitle(screen, 'On').props.disabled).toBe(true);
  expect(findByTitle(screen, 'Off').props.disabled).toBe(true);
});

test.each(roles)('$role cannot record attendance while trip status is unavailable', (config) => {
  const { screen } = setup(config, { tripsReady: false });
  expect(findByTitle(screen, 'On').props.disabled).toBe(true);
  expect(findByTitle(screen, 'Off').props.disabled).toBe(true);
});

test.each(roles)('$role can record attendance when all subscriptions are ready', (config) => {
  const { screen } = setup(config);
  expect(findByTitle(screen, 'On').props.disabled).toBe(false);
  expect(findByTitle(screen, 'Off').props.disabled).toBe(false);
});

test.each(roles)('$role can retry school data after an error', (config) => {
  const { screen, setters } = setup(config, { error: 'Could not load school data' });
  findByTitle(screen, 'Retry school data').props.onPress();
  expect(setters[config.errorIndex]).toHaveBeenCalledWith(null);
  expect(setters[config.loadedIndex]).toHaveBeenCalledWith(null);
  expect(setters[3]).toHaveBeenCalledWith(null);
  expect(setters[config.retryIndex].mock.calls[0][0](0)).toBe(1);
});

test('driver cannot start or end a trip while trip data is unavailable', () => {
  const { screen, effects } = setup(roles[0], { tripsReady: false });
  expect(findByTitle(screen, 'End Trip').props.disabled).toBe(true);
  expect(effects[2]()).toBeUndefined();
});

test.each(roles)('$role ignores rapid duplicate attendance actions and allows retry after a failed write', async (config) => {
  const { screen } = setup(config);
  let rejectWrite;
  recordSchoolCheckin.mockReturnValueOnce(new Promise((_, reject) => { rejectWrite = reject; })).mockResolvedValueOnce();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const onPress = findByTitle(screen, 'On').props.onPress;
  const first = onPress();
  await onPress();
  expect(recordSchoolCheckin).toHaveBeenCalledTimes(1);
  rejectWrite(new Error('offline'));
  await first;
  await onPress();
  expect(recordSchoolCheckin).toHaveBeenCalledTimes(2);
});

test('driver prevents duplicate trip starts while location or the write is pending', async () => {
  const { screen, setters } = setup(roles[0], { currentTrip: null });
  let resolveWrite;
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  Location.getCurrentPositionAsync.mockResolvedValue(validPosition());
  startSchoolTrip.mockReturnValue(new Promise((resolve) => { resolveWrite = resolve; }));
  const onPress = findByTitle(screen, 'Start Trip').props.onPress;
  const first = onPress();
  await onPress();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(startSchoolTrip).toHaveBeenCalledTimes(1);
  expect(setters[14]).toHaveBeenCalledWith(true);
  resolveWrite('trip-1');
  await first;
  expect(setters[14]).toHaveBeenLastCalledWith(false);
});

test('driver can end a trip without a currently assigned route and ignores repeated taps', async () => {
  const { screen } = setup(roles[0], { assignedBus: { id: bus.id } });
  let resolveWrite;
  finishSchoolTrip.mockReturnValue(new Promise((resolve) => { resolveWrite = resolve; }));
  const onPress = findByTitle(screen, 'End Trip').props.onPress;
  const first = onPress();
  await onPress();
  expect(finishSchoolTrip).toHaveBeenCalledTimes(1);
  expect(finishSchoolTrip).toHaveBeenCalledWith(trip.id);
  resolveWrite();
  await first;
});

test('driver can retry starting a trip after location permission is denied', async () => {
  const { screen, setters } = setup(roles[0], { currentTrip: null });
  Location.requestForegroundPermissionsAsync.mockResolvedValueOnce({ granted: false }).mockResolvedValueOnce({ granted: true });
  Location.getCurrentPositionAsync.mockResolvedValue(validPosition());
  startSchoolTrip.mockResolvedValue('trip-1');
  const onPress = findByTitle(screen, 'Start Trip').props.onPress;
  await onPress();
  expect(setters[14]).toHaveBeenLastCalledWith(false);
  expect(startSchoolTrip).not.toHaveBeenCalled();
  await onPress();
  expect(startSchoolTrip).toHaveBeenCalledTimes(1);
});

test.each([
  ['stale', () => ({ ...validPosition(), timestamp: Date.now() - 121000 })],
  ['invalid', () => ({ ...validPosition(), coords: { latitude: 91, longitude: 3 } })],
])('driver cannot start a trip with a %s GPS fix', async (_, makePosition) => {
  const { screen, setters } = setup(roles[0], { currentTrip: null });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  Location.getCurrentPositionAsync.mockResolvedValue(makePosition());
  await findByTitle(screen, 'Start Trip').props.onPress();
  expect(startSchoolTrip).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledWith('Could not start trip', expect.stringContaining('stale or invalid'));
  expect(setters[14]).toHaveBeenLastCalledWith(false);
});

test('a late GPS fix after trip-start timeout cannot create a trip', async () => {
  jest.useFakeTimers();
  const { screen, setters } = setup(roles[0], { currentTrip: null });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let resolvePosition;
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  Location.getCurrentPositionAsync.mockReturnValue(new Promise((resolve) => { resolvePosition = resolve; }));
  const start = findByTitle(screen, 'Start Trip').props.onPress();
  await jest.advanceTimersByTimeAsync(15000);
  await start;
  expect(alert).toHaveBeenCalledWith('Could not start trip', expect.stringContaining('timed out'));
  expect(setters[14]).toHaveBeenLastCalledWith(false);
  resolvePosition(validPosition());
  await jest.advanceTimersByTimeAsync(0);
  expect(startSchoolTrip).not.toHaveBeenCalled();
});

test('a late GPS permission after trip-start timeout cannot create a trip', async () => {
  jest.useFakeTimers();
  const { screen } = setup(roles[0], { currentTrip: null });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let resolvePermission;
  Location.requestForegroundPermissionsAsync.mockReturnValue(new Promise((resolve) => { resolvePermission = resolve; }));
  const start = findByTitle(screen, 'Start Trip').props.onPress();
  await jest.advanceTimersByTimeAsync(15000);
  await start;
  expect(alert).toHaveBeenCalledWith('Could not start trip', expect.stringContaining('timed out'));
  resolvePermission({ granted: true });
  await jest.advanceTimersByTimeAsync(0);
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect(startSchoolTrip).not.toHaveBeenCalled();
});

test('driver reports assignment read errors instead of silently choosing another bus', async () => {
  const { setters, effects } = setup(roles[0]);
  getBus.mockRejectedValue(new Error('Assignment access denied'));
  const cleanup = effects[0]();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(listBusesForSchoolStaff).not.toHaveBeenCalled();
  expect(setters[10]).toHaveBeenCalledWith('Assignment access denied');
  cleanup();
});

test('driver can restart GPS after a failure', () => {
  const { screen, setters } = setup(roles[0], { gpsNeedsRetry: true });
  findByTitle(screen, 'Retry GPS').props.onPress();
  expect(setters[15]).toHaveBeenCalledWith(false);
  expect(setters[6]).toHaveBeenCalledWith('Restarting bus GPS...');
  expect(setters[16].mock.calls[0][0](0)).toBe(1);
});

test('driver check-in does not reuse a location from a previous trip', async () => {
  const { screen } = setup(roles[0], {
    previousLocation: { tripId: 'old-trip', coords: { latitude: 6, longitude: 3 }, timestamp: Date.now() },
  });
  recordSchoolCheckin.mockResolvedValue();
  await findByTitle(screen, 'On').props.onPress();
  expect(recordSchoolCheckin).toHaveBeenCalledWith(trip.id, bus.id, student, 'boarded', 'staff-1', null, '');
});

test('driver check-in includes the current trip location when available', async () => {
  const coords = { latitude: 6, longitude: 3 };
  const { screen } = setup(roles[0], { previousLocation: { tripId: trip.id, coords, timestamp: Date.now() } });
  recordSchoolCheckin.mockResolvedValue();
  await findByTitle(screen, 'On').props.onPress();
  expect(recordSchoolCheckin).toHaveBeenCalledWith(trip.id, bus.id, student, 'boarded', 'staff-1', coords, '');
});

test('driver check-in does not reuse an old location from the current trip', async () => {
  const { screen } = setup(roles[0], {
    previousLocation: { tripId: trip.id, coords: { latitude: 6, longitude: 3 }, timestamp: Date.now() - 121000 },
  });
  recordSchoolCheckin.mockResolvedValue();
  await findByTitle(screen, 'On').props.onPress();
  expect(recordSchoolCheckin).toHaveBeenCalledWith(trip.id, bus.id, student, 'boarded', 'staff-1', null, '');
});
