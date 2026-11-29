import { httpsCallable } from 'firebase/functions';

import { createTravelPaymentIntent, createTripRequest, quoteTravelFare, verifyTravelPayment } from '@/services/firebase-travel';
import { TravelBookingInput } from '@/models/travel-trip';

jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('@/services/firebase', () => ({ db: {}, functions: {} }));

describe('paused travel booking', () => {
  const input: TravelBookingInput = {
    pickupLocation: { latitude: 6.5, longitude: 3.3, address: 'Pickup' },
    dropoffLocation: { latitude: 6.6, longitude: 3.4, address: 'Dropoff' },
    passengers: 1,
    serviceClass: 'standard',
    scheduledTime: 1800000000000,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('blocks new bookings and payment intents without calling the backend', async () => {
    await expect(createTripRequest(input)).rejects.toThrow('temporarily unavailable');
    await expect(createTravelPaymentIntent('trip-1')).rejects.toThrow('temporarily unavailable');
    expect(httpsCallable).not.toHaveBeenCalled();
  });

  it('still allows fare quotes and verification of existing payments', async () => {
    const call = jest.fn().mockResolvedValue({ data: { paid: true } });
    jest.mocked(httpsCallable).mockReturnValue(call);

    await quoteTravelFare(input);
    await verifyTravelPayment('trip-1');

    expect(httpsCallable).toHaveBeenCalledWith(expect.anything(), 'quoteTravelFare');
    expect(httpsCallable).toHaveBeenCalledWith(expect.anything(), 'verifyTravelPayment');
    expect(call).toHaveBeenCalledWith(input);
    expect(call).toHaveBeenCalledWith({ tripId: 'trip-1' });
  });
});
