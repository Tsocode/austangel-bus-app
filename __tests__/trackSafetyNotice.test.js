const React = require('react');
const { useAuthContext } = require('../providers/AuthProvider');
const { subscribeToLiveLocation } = require('../services/realtime/locations');
const TrackScreen = require('../app/(tabs)/track').default;

jest.mock('../providers/AuthProvider', () => ({ useAuthContext: jest.fn() }));
jest.mock('../hooks/useColorScheme', () => ({ useColorScheme: () => 'light' }));
jest.mock('../providers/UnitProvider', () => ({ useDistanceUnit: () => ({ unit: 'km' }) }));
jest.mock('../components/maps/FreeMap', () => ({ default: () => null }));
jest.mock('../services/firestore/buses', () => ({
  getBus: jest.fn(), listBuses: jest.fn(), listBusesForParent: jest.fn(),
  listBusesForSchoolStaff: jest.fn(), updateBusDriver: jest.fn(),
}));
jest.mock('../services/firestore/routes', () => ({ getRoute: jest.fn() }));
jest.mock('../services/realtime/locations', () => ({ subscribeToLiveLocation: jest.fn() }));

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

function textIn(element) {
  if (typeof element === 'string') return element;
  if (!element || typeof element !== 'object') return '';
  return React.Children.toArray(element.props?.children).map(textIn).join(' ');
}

function findByLabel(element, label) {
  if (!element || typeof element !== 'object') return undefined;
  if (element.props?.accessibilityLabel === label) return element;
  for (const child of React.Children.toArray(element.props?.children)) {
    const match = findByLabel(child, label);
    if (match) return match;
  }
  return undefined;
}

test('tracking does not offer unimplemented SOS or personal sharing controls', () => {
  useAuthContext.mockReturnValue({ role: 'parent', profile: { id: 'parent' } });
  let stateIndex = 0;
  jest.spyOn(React, 'useState').mockImplementation((initial) => {
    const index = stateIndex++;
    return [index === 5 ? false : typeof initial === 'function' ? initial() : initial, jest.fn()];
  });
  jest.spyOn(React, 'useRef').mockImplementation((value) => ({ current: value }));
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useCallback').mockImplementation((callback) => callback);
  jest.spyOn(React, 'useEffect').mockImplementation(() => {});

  const text = textIn(TrackScreen());
  expect(text).toContain('Emergency alerts and personal trip sharing are not available');
  expect(text).not.toContain('Share Live Trip');
  expect(text).not.toContain('Send SOS');
});

test('does not present a location with no update timestamp as live', () => {
  useAuthContext.mockReturnValue({ role: 'parent', profile: { id: 'parent' } });
  let stateIndex = 0;
  jest.spyOn(React, 'useState').mockImplementation((initial) => {
    const index = stateIndex++;
    const value = index === 3 ? { latitude: 6.5, longitude: 3.3 } :
      index === 5 ? false : typeof initial === 'function' ? initial() : initial;
    return [value, jest.fn()];
  });
  jest.spyOn(React, 'useRef').mockImplementation((value) => ({ current: value }));
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useCallback').mockImplementation((callback) => callback);
  jest.spyOn(React, 'useEffect').mockImplementation(() => {});

  const text = textIn(TrackScreen());
  expect(text).toContain('GPS signal lost');
  expect(text).toContain('Update time unavailable');
  expect(text).not.toContain('Bus live');
});

test('marks a failed location listener unavailable and ignores callbacks after cleanup', () => {
  jest.useFakeTimers();
  useAuthContext.mockReturnValue({ role: 'parent', profile: { id: 'parent' } });
  const setters = [];
  const effects = [];
  let stateIndex = 0;
  jest.spyOn(React, 'useState').mockImplementation((initial) => {
    const index = stateIndex++;
    const value = index === 1 ? 'bus-1' : index === 5 ? false :
      typeof initial === 'function' ? initial() : initial;
    const setter = jest.fn();
    setters[index] = setter;
    return [value, setter];
  });
  jest.spyOn(React, 'useRef').mockImplementation((value) => ({ current: value }));
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useCallback').mockImplementation((callback) => callback);
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => effects.push(effect));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const unsubscribe = jest.fn();
  subscribeToLiveLocation.mockReturnValue(unsubscribe);

  TrackScreen();
  const cleanup = effects[5]();
  const [, onLocation, onError] = subscribeToLiveLocation.mock.calls[0];
  onError(new Error('Permission denied'));
  expect(setters[3]).toHaveBeenCalledWith(null);
  expect(setters[32]).toHaveBeenCalledWith('bus-1');
  expect(setters[30]).toHaveBeenCalledWith(false);

  cleanup();
  onLocation({ latitude: 6.5, longitude: 3.3, updatedAt: Date.now() });
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  expect(setters[3]).toHaveBeenCalledTimes(1);
});

test('stops waiting and marks location unavailable when the listener never responds', () => {
  jest.useFakeTimers();
  useAuthContext.mockReturnValue({ role: 'parent', profile: { id: 'parent' } });
  const setters = [];
  const effects = [];
  let stateIndex = 0;
  jest.spyOn(React, 'useState').mockImplementation((initial) => {
    const index = stateIndex++;
    const value = index === 1 ? 'bus-1' : index === 5 ? false :
      typeof initial === 'function' ? initial() : initial;
    const setter = jest.fn();
    setters[index] = setter;
    return [value, setter];
  });
  jest.spyOn(React, 'useRef').mockImplementation((value) => ({ current: value }));
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useCallback').mockImplementation((callback) => callback);
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => effects.push(effect));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  subscribeToLiveLocation.mockReturnValue(jest.fn());

  TrackScreen();
  const cleanup = effects[5]();
  jest.advanceTimersByTime(15_000);
  expect(setters[32]).toHaveBeenCalledWith('bus-1');
  expect(setters[30]).toHaveBeenCalledWith(false);
  cleanup();
});

test('refresh clears old data and retries a failed listener', () => {
  useAuthContext.mockReturnValue({ role: 'parent', profile: { id: 'parent' } });
  const setters = [];
  let stateIndex = 0;
  jest.spyOn(React, 'useState').mockImplementation((initial) => {
    const index = stateIndex++;
    const value = index === 1 || index === 32 ? 'bus-1' : index === 5 ? false :
      typeof initial === 'function' ? initial() : initial;
    const setter = jest.fn();
    setters[index] = setter;
    return [value, setter];
  });
  jest.spyOn(React, 'useRef').mockImplementation((value) => ({ current: value }));
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useCallback').mockImplementation((callback) => callback);
  jest.spyOn(React, 'useEffect').mockImplementation(() => {});

  const screen = TrackScreen();
  expect(textIn(screen)).toContain('Bus location unavailable');
  const refresh = findByLabel(screen, 'Refresh bus location');
  expect(refresh).toBeDefined();
  refresh.props.onPress();
  expect(setters[30]).toHaveBeenCalledWith(true);
  expect(setters[3]).toHaveBeenCalledWith(null);
  expect(setters[4]).toHaveBeenCalledWith(null);
  expect(setters[33]).toHaveBeenCalledWith(expect.any(Function));
  expect(setters[33].mock.calls[0][0](0)).toBe(1);
});
