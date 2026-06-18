import type { EventPublisher } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';

import type { Booking } from '../domain/Booking';

export function toBookingCreatedPayload(booking: Booking): BookingCreatedPayload {
    return {
        bookingId: booking.id,
        customerId: booking.customerId,
        companyId: booking.companyId,
        categoryIds: booking.goods
            .map((good) => good.categoryId)
            .filter((categoryId): categoryId is string => categoryId !== null),
    };
}

export async function publishBookingCreated(
    eventPublisher: EventPublisher,
    booking: Booking
): Promise<void> {
    await eventPublisher.publish({
        topic: BOOKING_CREATED,
        payload: toBookingCreatedPayload(booking),
        occurredAt: new Date(),
    });
}
