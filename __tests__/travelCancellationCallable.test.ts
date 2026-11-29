import { cancelTravelTrip } from '../functions/src/index';

const mockGetTrip = jest.fn();
const mockUpdateTrip = jest.fn();
const mockRetrieveIntent = jest.fn();
const mockCancelIntent = jest.fn();
const mockCreateRefund = jest.fn();

jest.mock('firebase-admin/app', () => ({
  initializeApp: jest.fn(),
}), { virtual: true });
jest.mock('firebase-admin/auth', () => ({
  getAuth: jest.fn(),
}), { virtual: true });
jest.mock('firebase-admin/database', () => ({
  getDatabase: jest.fn(() => ({})),
}), { virtual: true });
jest.mock('firebase-admin/firestore', () => ({
  getFirestore: jest.fn(() => ({
    doc: jest.fn(() => ({ get: mockGetTrip, update: mockUpdateTrip })),
  })),
  FieldValue: { delete: jest.fn() },
}), { virtual: true });
jest.mock('firebase-functions', () => ({
  setGlobalOptions: jest.fn(),
}), { virtual: true });
jest.mock('firebase-functions/params', () => ({
  defineSecret: jest.fn(() => ({ value: () => 'sk_test_mock' })),
}), { virtual: true });
jest.mock('firebase-functions/v2/https', () => ({
  HttpsError: class HttpsError extends Error {},
  onCall: (...args: unknown[]) => Object.assign(args[args.length - 1] as object, { run: args[args.length - 1] }),
}), { virtual: true });
jest.mock('firebase-functions/v2/firestore', () => ({
  onDocumentWritten: jest.fn(),
}), { virtual: true });
jest.mock('stripe', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    paymentIntents: { retrieve: mockRetrieveIntent, cancel: mockCancelIntent },
    refunds: { create: mockCreateRefund },
  })),
}), { virtual: true });

describe('travel cancellation callable', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('refunds a successful intent when the trip has not yet been marked paid', async () => {
    mockGetTrip.mockResolvedValue({
      exists: true,
      data: () => ({
        passengerId: 'passenger-1',
        status: 'requested',
        paymentStatus: 'unpaid',
        paymentIntentId: 'pi_test',
      }),
    });
    mockRetrieveIntent.mockResolvedValue({
      id: 'pi_test',
      status: 'succeeded',
      metadata: { tripId: 'trip-1', passengerId: 'passenger-1' },
    });
    mockCreateRefund.mockResolvedValue({ id: 'refund-1', status: 'succeeded' });

    await expect(cancelTravelTrip.run({
      auth: { uid: 'passenger-1', token: {} },
      data: { tripId: 'trip-1' },
    })).resolves.toEqual({ success: true, paymentStatus: 'refunded' });

    expect(mockUpdateTrip).toHaveBeenCalledWith(expect.objectContaining({
      status: 'cancelled',
      paymentStatus: 'refunded',
      refundId: 'refund-1',
    }));
  });

  it('cancels an unpaid trip with no payment intent without contacting Stripe', async () => {
    mockGetTrip.mockResolvedValue({
      exists: true,
      data: () => ({ passengerId: 'passenger-1', status: 'requested', paymentStatus: 'unpaid' }),
    });

    await expect(cancelTravelTrip.run({
      auth: { uid: 'passenger-1', token: {} },
      data: { tripId: 'trip-1' },
    })).resolves.toEqual({ success: true, paymentStatus: 'unpaid' });

    expect(mockRetrieveIntent).not.toHaveBeenCalled();
    expect(mockCreateRefund).not.toHaveBeenCalled();
    expect(mockUpdateTrip).toHaveBeenCalledWith(expect.objectContaining({
      status: 'cancelled',
      paymentStatus: 'unpaid',
    }));
  });
});
