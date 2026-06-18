import type { EventSubscriber } from '@move/shared/application';
import {
    BOOKING_REQUIRES_CLASSIFICATION,
    type BookingRequiresClassificationPayload,
} from '@move/shared/domain';
import type { InMemoryOperatorInbox } from '@move/bookings';

export function registerOperatorInboxHandler(
    eventSubscriber: EventSubscriber,
    inbox: InMemoryOperatorInbox
): void {
    eventSubscriber.subscribe<BookingRequiresClassificationPayload>(
        BOOKING_REQUIRES_CLASSIFICATION,
        async (event) => {
            inbox.add(event.payload);
        }
    );
}