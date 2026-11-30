const React = require('react');
const AsyncStorage = require('@react-native-async-storage/async-storage').default;
const { UnitProvider } = require('../providers/UnitProvider');

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

function setup() {
  const setUnit = jest.fn();
  const setReady = jest.fn();
  jest.spyOn(React, 'useState')
    .mockReturnValueOnce(['km', setUnit])
    .mockReturnValueOnce([false, setReady]);
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => { effect(); });
  jest.spyOn(React, 'useMemo').mockImplementation((create) => create());
  const provider = UnitProvider({ children: null });
  return { setUnit, setReady, value: provider.props.value };
}

test('loads the saved distance unit', async () => {
  AsyncStorage.getItem.mockResolvedValue('mi');
  const { setUnit, setReady } = setup();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(setUnit).toHaveBeenCalledWith('mi');
  expect(setReady).toHaveBeenCalledWith(true);
});

test('changes units only after they are saved', async () => {
  AsyncStorage.getItem.mockResolvedValue(null);
  AsyncStorage.setItem.mockRejectedValueOnce(new Error('storage unavailable'));
  const { setUnit, value } = setup();
  await expect(value.setUnit('mi')).rejects.toThrow('storage unavailable');
  expect(setUnit).not.toHaveBeenCalled();
  AsyncStorage.setItem.mockResolvedValueOnce();
  await value.setUnit('mi');
  expect(AsyncStorage.setItem).toHaveBeenLastCalledWith('settings:distance-unit', 'mi');
  expect(setUnit).toHaveBeenCalledWith('mi');
});
