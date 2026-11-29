interface PaymentIntent {
  id: string;
  status: string;
  metadata: Record<string, string>;
}

interface PaymentGateway {
  paymentIntents: {
    retrieve(id: string): Promise<PaymentIntent>;
    cancel(id: string): Promise<unknown>;
  };
  refunds: {
    create(
      params: { payment_intent: string },
      options: { idempotencyKey: string }
    ): Promise<{ id: string; status: string | null }>;
  };
}

type CancellationPaymentResult =
  | { paymentStatus: 'unpaid' | 'refunded' | 'refund_pending'; refundId?: string }
  | { error: string };

export async function resolveCancellationPayment(
  stripe: PaymentGateway,
  paymentIntentId: string,
  tripId: string,
  passengerId: string
): Promise<CancellationPaymentResult> {
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (intent.metadata.tripId !== tripId || intent.metadata.passengerId !== passengerId) {
    return { error: 'Payment details do not match this trip.' };
  }
  if (intent.status === 'succeeded') {
    const refund = await stripe.refunds.create(
      { payment_intent: intent.id },
      { idempotencyKey: `travel-trip-refund-${tripId}` }
    );
    if (refund.status === 'succeeded') return { paymentStatus: 'refunded', refundId: refund.id };
    if (refund.status === 'pending' || refund.status === 'requires_action') {
      return { paymentStatus: 'refund_pending', refundId: refund.id };
    }
    return { error: 'The refund could not be completed; support must review this trip.' };
  }
  if (['requires_payment_method', 'requires_confirmation', 'requires_action'].includes(intent.status)) {
    await stripe.paymentIntents.cancel(intent.id);
    return { paymentStatus: 'unpaid' };
  }
  if (intent.status === 'canceled') return { paymentStatus: 'unpaid' };
  return { error: 'Payment is processing. Try cancelling again shortly.' };
}
