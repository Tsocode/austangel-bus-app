const React = require('react');
const { useAuthContext } = require('../providers/AuthProvider');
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
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

function textIn(element) {
  if (typeof element === 'string') return element;
  if (!element || typeof element !== 'object') return '';
  return React.Children.toArray(element.props?.children).map(textIn).join(' ');
}

test('tracking does not offer unimplemented SOS or personal sharing controls', () => {
  useAuthContext.mockReturnValue({ role: 'parent', profile: { id: 'parent' } });
  let stateIndex = 0;
  jest.spyOn(React, 'useState').mockImplementation((initial) => {
    const index = stateIndex++;
    return [index === 4 ? false : typeof initial === 'function' ? initial() : initial, jest.fn()];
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
