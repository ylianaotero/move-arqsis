import type { EventPublisher } from '@move/shared/application';
import { Payment, PaymentStatus } from '../domain/Payment';

export async function publishPaymentUpdated(
    eventPublisher: EventPublisher | undefined,
    payment: Payment
): Promise<void> {
    if (!eventPublisher) {
        return;
    }

    if (
        payment.status !== PaymentStatus.APPROVED &&
        payment.status !== PaymentStatus.REJECTED &&
        payment.status !== PaymentStatus.PENDING
    ) {
        return;
    }

    await eventPublisher.publish({
        topic: 'payment.updated',
        payload: {
            paymentId: payment.id,
            customId: payment.customId,
            status: payment.status,
            externalId: payment.externalId,
            operationMessage: payment.operationMessage,
        },
        occurredAt: new Date(),
    });
}
