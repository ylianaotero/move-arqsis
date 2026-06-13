import type { DomainEvent } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';

import type { Booking } from '../domain/Booking';

/**
 * Builds the {@link BOOKING_CREATED} event from a booking. `categoryIds` carries the distinct,
 * resolved (non-null) MOVE categories of the booking's goods.
 */
export function bookingCreatedEvent(
    booking: Booking,
    occurredAt: Date
): DomainEvent<BookingCreatedPayload> {
    const categoryIds = [
        ...new Set(
            booking.goods
                .map((good) => good.categoryId)
                .filter((id): id is string => id !== null)
        ),
    ];

    return {
        topic: BOOKING_CREATED,
        payload: {
            bookingId: booking.id,
            customerId: booking.customerId,
            companyId: booking.companyId,
            categoryIds,
        },
        occurredAt,
    };
}
