const WebPaymentScreen = require('../components/payments/TravelPaymentScreen.web').default;

jest.mock('../hooks/useColorScheme', () => ({ useColorScheme: () => 'light' }));

test('web payment stays unavailable while travel booking is paused', () => {
  const screen = WebPaymentScreen();
  expect(screen.props.children[1].props.children).toBe('Payments temporarily unavailable');
  expect(screen.props.children[2].props.children).toMatch(/temporarily|paused|unavailable/i);
});
