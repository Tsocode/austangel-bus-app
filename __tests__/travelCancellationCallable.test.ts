import {
  cancelTravelTrip,
  createTravelBooking,
  createTravelPaymentIntent,
  quoteTravelFare,
  verifyTravelPayment,
} from '../functions/src/index';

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
  HttpsError: class HttpsError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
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

describe('backend travel booking pause', () => {
  const auth = { uid: 'passenger-1', token: {} };
  const booking = {
    pickupLocation: { latitude: 6.5, longitude: 3.3, address: 'Pickup' },
    dropoffLocation: { latitude: 6.6, longitude: 3.4, address: 'Dropoff' },
    passengers: 1,
    serviceClass: 'standard',
    scheduledTime: Date.now() + 60_000,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects new bookings and payment intents before accessing Firestore or Stripe', async () => {
    await expect(createTravelBooking.run({ auth, data: booking })).rejects.toMatchObject({
      code: 'failed-precondition',
      message: expect.stringContaining('temporarily unavailable'),
    });
    await expect(createTravelPaymentIntent.run({ auth, data: { tripId: 'trip-1' } })).rejects.toMatchObject({
      code: 'failed-precondition',
      message: expect.stringContaining('temporarily unavailable'),
    });
    expect(mockGetTrip).not.toHaveBeenCalled();
    expect(mockRetrieveIntent).not.toHaveBeenCalled();
    expect(mockCreateRefund).not.toHaveBeenCalled();
  });

  it('continues to require authentication', async () => {
    await expect(createTravelBooking.run({ data: booking })).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(createTravelPaymentIntent.run({ data: { tripId: 'trip-1' } })).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });

  it('still provides fare quotes and verifies existing payments', async () => {
    mockGetTrip.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        baseFareCents: 500,
        perKmCents: 100,
        minimumFareCents: 500,
        roadDistanceFactor: 1.2,
        classMultipliers: { standard: 1 },
        currency: 'ngn',
      }),
    }).mockResolvedValueOnce({
      exists: true,
      data: () => ({ passengerId: 'passenger-1', paymentStatus: 'paid' }),
    });

    await expect(quoteTravelFare.run({ auth, data: booking })).resolves.toMatchObject({ currency: 'ngn' });
    await expect(verifyTravelPayment.run({ auth, data: { tripId: 'trip-1' } })).resolves.toEqual({ paid: true });
  });

  it('still verifies an existing successful Stripe payment', async () => {
    mockGetTrip.mockResolvedValue({
      exists: true,
      data: () => ({
        passengerId: 'passenger-1',
        paymentStatus: 'unpaid',
        paymentIntentId: 'pi_test',
        estimatedCostCents: 500,
        currency: 'ngn',
      }),
    });
    mockRetrieveIntent.mockResolvedValue({
      status: 'succeeded',
      metadata: { tripId: 'trip-1', passengerId: 'passenger-1' },
      amount: 500,
      currency: 'ngn',
    });

    await expect(verifyTravelPayment.run({ auth, data: { tripId: 'trip-1' } })).resolves.toEqual({ paid: true });
    expect(mockUpdateTrip).toHaveBeenCalledWith(expect.objectContaining({ paymentStatus: 'paid' }));
  });
});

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
