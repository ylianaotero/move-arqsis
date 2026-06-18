import type { EventSubscriber } from '@move/shared/application';
import { BOOKING_REJECTED, type BookingRejectedPayload } from '@move/shared/domain';
import type { CustomerNotifier } from '@move/bookings';

export function registerCustomerRejectionHandler(
    eventSubscriber: EventSubscriber,
    customerNotifier: CustomerNotifier
): void {
    eventSubscriber.subscribe<BookingRejectedPayload>(BOOKING_REJECTED, async (event) => {
        await customerNotifier.notifyBookingRejected(event.payload);
    });
}