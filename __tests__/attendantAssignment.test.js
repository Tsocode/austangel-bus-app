const React = require('react');
const { getBus } = require('../services/firestore/buses');
const { useAuthContext } = require('../providers/AuthProvider');
const AttendantScreen = require('../app/(tabs)/attendant').default;

jest.mock('../providers/AuthProvider', () => ({ useAuthContext: jest.fn() }));
jest.mock('../hooks/useColorScheme', () => ({ useColorScheme: () => 'light' }));
jest.mock('../services/firestore/buses', () => ({ getBus: jest.fn(), listBusesForSchoolStaff: jest.fn() }));
jest.mock('../services/firestore/school', () => ({
  recordSchoolCheckin: jest.fn(),
  subscribeToBusRoster: jest.fn(),
  subscribeToBusTrips: jest.fn(),
  subscribeToTripCheckins: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('clears the previous bus and trip when an updated assignment cannot be read', async () => {
  useAuthContext.mockReturnValue({
    status: 'authorized',
    profile: { id: 'attendant', assignedBusId: 'new-bus' },
  });
  const setBus = jest.fn();
  const setRoster = jest.fn();
  const setActiveTrip = jest.fn();
  const setLoaded = jest.fn();
  const setError = jest.fn();
  jest.spyOn(React, 'useState')
    .mockImplementation((initial) => [typeof initial === 'function' ? initial() : initial, jest.fn()])
    .mockReturnValueOnce([{ id: 'old-bus' }, setBus])
    .mockReturnValueOnce([[{ id: 'student', parentId: 'parent', displayName: 'Student' }], setRoster])
    .mockReturnValueOnce([{ id: 'old-trip' }, setActiveTrip])
    .mockReturnValueOnce([null, jest.fn()])
    .mockReturnValueOnce(['', jest.fn()])
    .mockReturnValueOnce(['', jest.fn()])
    .mockReturnValueOnce([JSON.stringify(['attendant', 'old-bus']), setLoaded])
    .mockReturnValueOnce([null, jest.fn()])
    .mockReturnValueOnce([null, setError]);
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  jest.spyOn(React, 'useRef').mockImplementation((value) => ({ current: value }));
  const effects = [];
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => { effects.push(effect); });
  getBus.mockRejectedValue(new Error('Cannot read assignment'));

  AttendantScreen();
  effects[0]();
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(setBus).toHaveBeenCalledWith(null);
  expect(setRoster).toHaveBeenCalledWith([]);
  expect(setActiveTrip).toHaveBeenCalledWith(null);
  expect(setError).toHaveBeenCalledWith('Cannot read assignment');
  expect(setLoaded).toHaveBeenCalledWith(JSON.stringify(['attendant', 'new-bus']));
});
