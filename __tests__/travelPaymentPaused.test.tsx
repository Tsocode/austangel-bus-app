import PaymentScreen from '@/app/(travel)/payment';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ tripId: 'trip-1' }),
  useRouter: jest.fn(),
}));
jest.mock('@stripe/stripe-react-native', () => ({
  StripeProvider: jest.fn(),
  useStripe: jest.fn(),
}));
jest.mock('@/hooks/useColorScheme', () => ({
  useColorScheme: () => 'dark',
}));
jest.mock('@/services/firebase-travel', () => ({
  createTravelPaymentIntent: jest.fn(),
  getTrip: jest.fn(),
  verifyTravelPayment: jest.fn(),
}));

describe('paused travel payments screen', () => {
  it('shows that payments are unavailable instead of starting the payment flow', () => {
    const screen = PaymentScreen();

    expect(screen.props.children[1].props.children).toBe('Payments temporarily unavailable');
    expect(screen.props.children[3].props.children).toContain('contact support');
  });
});
