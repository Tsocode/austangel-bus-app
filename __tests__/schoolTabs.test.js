const { useWindowDimensions } = require('react-native');
const { useAuthContext } = require('../providers/AuthProvider');
const TabLayout = require('../app/(tabs)/_layout').default;

jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  const mockDimensions = jest.fn();
  return new Proxy(actual, {
    get(target, property) {
      return property === 'useWindowDimensions' ? mockDimensions : Reflect.get(target, property);
    },
  });
});
jest.mock('../providers/AuthProvider', () => ({ useAuthContext: jest.fn() }));
jest.mock('../hooks/useColorScheme', () => ({ useColorScheme: () => 'light' }));

test('a travel passenger can open the school tab layout without crashing', () => {
  useWindowDimensions.mockReturnValue({ width: 375, height: 812, scale: 1, fontScale: 1 });
  useAuthContext.mockReturnValue({ role: 'passenger' });

  const layout = TabLayout();
  const visibleTabs = layout.props.children[0].map((tab) => tab.props.name);
  expect(visibleTabs).toEqual(['track', 'home', 'explore', 'settings']);
});
