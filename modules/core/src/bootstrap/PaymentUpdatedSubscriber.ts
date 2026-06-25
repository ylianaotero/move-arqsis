import type { EventSubscriber, EventPublisher } from '@move/shared/application';
import type { BookingRepository, BookingCategorySnapshotProvider } from '@move/bookings';
import { publishBookingReadyForTransfer, markAsPaid } from '@move/bookings';

export interface PaymentUpdatedPayload {
    paymentId: string;
    customId: string | null;
    status: string;
    operationMessage: string;
}

export function registerPaymentUpdatedHandler(
    eventSubscriber: EventSubscriber,
    repository: BookingRepository,
    eventPublisher: EventPublisher,
    categorySnapshotProvider: BookingCategorySnapshotProvider
): void {
    eventSubscriber.subscribe<PaymentUpdatedPayload>('payment.updated', async (event) => {
        if (event.payload.status !== 'APPROVED') {
            return;
        }

        const bookingId = event.payload.customId;
        if (!bookingId) return;

        const booking = await repository.findById(bookingId);
        if (!booking) return;

        if (booking.status === 'READY_FOR_PAYMENT') {
            markAsPaid(booking);
            await repository.save(booking);

            await publishBookingReadyForTransfer(
                eventPublisher,
                booking,
                categorySnapshotProvider
            );
        }
    });
}
