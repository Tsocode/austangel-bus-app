import { resolveCancellationPayment } from '../functions/src/travelCancellation';

describe('travel cancellation payment reconciliation', () => {
  const intent = {
    id: 'pi_test',
    status: 'succeeded',
    metadata: { tripId: 'trip-1', passengerId: 'passenger-1' },
  };
  const stripe = {
    paymentIntents: {
      retrieve: jest.fn(),
      cancel: jest.fn(),
    },
    refunds: { create: jest.fn() },
  };

  beforeEach(() => {
    jest.resetAllMocks();
    stripe.paymentIntents.retrieve.mockResolvedValue(intent);
    stripe.refunds.create.mockResolvedValue({ id: 'refund-1', status: 'succeeded' });
  });

  it('refunds a successful Stripe payment even before the app marks it paid', async () => {
    await expect(resolveCancellationPayment(stripe, 'pi_test', 'trip-1', 'passenger-1'))
      .resolves.toEqual({ paymentStatus: 'refunded', refundId: 'refund-1' });
    expect(stripe.refunds.create).toHaveBeenCalledWith(
      { payment_intent: 'pi_test' },
      { idempotencyKey: 'travel-trip-refund-trip-1' }
    );
  });

  it('cancels an unconfirmed payment intent without issuing a refund', async () => {
    stripe.paymentIntents.retrieve.mockResolvedValue({ ...intent, status: 'requires_payment_method' });
    await expect(resolveCancellationPayment(stripe, 'pi_test', 'trip-1', 'passenger-1'))
      .resolves.toEqual({ paymentStatus: 'unpaid' });
    expect(stripe.paymentIntents.cancel).toHaveBeenCalledWith('pi_test');
    expect(stripe.refunds.create).not.toHaveBeenCalled();
  });

  it('does not cancel while Stripe is processing the payment', async () => {
    stripe.paymentIntents.retrieve.mockResolvedValue({ ...intent, status: 'processing' });
    await expect(resolveCancellationPayment(stripe, 'pi_test', 'trip-1', 'passenger-1'))
      .resolves.toEqual({ error: 'Payment is processing. Try cancelling again shortly.' });
    expect(stripe.paymentIntents.cancel).not.toHaveBeenCalled();
    expect(stripe.refunds.create).not.toHaveBeenCalled();
  });

  it('rejects a payment intent belonging to a different trip', async () => {
    stripe.paymentIntents.retrieve.mockResolvedValue({ ...intent, metadata: { ...intent.metadata, tripId: 'other' } });
    await expect(resolveCancellationPayment(stripe, 'pi_test', 'trip-1', 'passenger-1'))
      .resolves.toEqual({ error: 'Payment details do not match this trip.' });
    expect(stripe.refunds.create).not.toHaveBeenCalled();
  });

  it('does not report a failed refund as pending', async () => {
    stripe.refunds.create.mockResolvedValue({ id: 'refund-1', status: 'failed' });
    await expect(resolveCancellationPayment(stripe, 'pi_test', 'trip-1', 'passenger-1'))
      .resolves.toEqual({ error: 'The refund could not be completed; support must review this trip.' });
  });
});
