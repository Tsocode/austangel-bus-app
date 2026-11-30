const React = require('react');
const { LocationAutocomplete } = require('../components/LocationAutocomplete');
const { searchOpenMapPlaces } = require('../services/maps/openMapGeocoding');

jest.mock('../constants/mapProvider', () => ({
  GOOGLE_PLACES_API_KEY: 'test-key',
  GOOGLE_MAPS_LEGACY_API_KEY: '',
  MAPBOX_TOKEN: '',
  USE_GOOGLE_MAPS: true,
}));
jest.mock('../services/maps/openMapGeocoding', () => ({
  searchOpenMapPlaces: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
});

function prepareSelection() {
  const setError = jest.fn();
  const select = jest.fn();
  jest.spyOn(React, 'useState')
    .mockReturnValueOnce([{ query: 'Place', items: [{ placeId: 'place', title: 'Place', address: 'Place', latitude: NaN, longitude: NaN }] }, jest.fn()])
    .mockReturnValueOnce([null, jest.fn()])
    .mockReturnValueOnce([false, jest.fn()])
    .mockReturnValueOnce([null, setError]);
  jest.spyOn(React, 'useEffect').mockImplementation(() => {});
  jest.spyOn(React, 'useRef')
    .mockReturnValueOnce({ current: 0 })
    .mockReturnValueOnce({ current: 0 })
    .mockReturnValueOnce({ current: '' })
    .mockReturnValueOnce({ current: 'session' });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: false,
    json: async () => ({ error: { message: 'Details unavailable' } }),
  });

  const view = LocationAutocomplete({ placeholder: 'Search', value: 'Place', onChangeText: jest.fn(), onSelect: select });
  const result = view.props.children[2].props.children[0];
  const input = view.props.children[1].props.children[1];
  return { setError, select, result, input };
}

test('does not select a place when details and fallback cannot resolve its coordinates', async () => {
  const { setError, select, result } = prepareSelection();
  searchOpenMapPlaces.mockResolvedValue([]);
  await result.props.onPress();

  expect(select).not.toHaveBeenCalled();
  expect(setError).toHaveBeenLastCalledWith(expect.stringContaining('Could not find coordinates'));
});

test('selects a valid fallback when place details fail', async () => {
  const { select, result } = prepareSelection();
  const fallback = { title: 'Place', address: 'Place', latitude: 6, longitude: 3 };
  searchOpenMapPlaces.mockResolvedValue([fallback]);
  await result.props.onPress();

  expect(select).toHaveBeenCalledWith(fallback);
});

test('does not select an old result after the user edits the search', async () => {
  const { select, result, input } = prepareSelection();
  let resolveDetails;
  global.fetch.mockReturnValueOnce(new Promise((resolve) => { resolveDetails = resolve; }));
  const selection = result.props.onPress();
  input.props.onChangeText('Another place');
  resolveDetails({ ok: true, json: async () => ({ location: { latitude: 6, longitude: 3 } }) });
  await selection;
  expect(select).not.toHaveBeenCalled();
});
