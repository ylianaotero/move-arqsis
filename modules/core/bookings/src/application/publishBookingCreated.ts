import type { EventPublisher } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';

import type { Booking } from '../domain/Booking';
import type { BookingAlertPolicy } from './ports/BookingAlertPolicy';

export function toBookingCreatedPayload(
    booking: Booking,
    generatesAlerts: boolean
): BookingCreatedPayload {
    return {
        bookingId: booking.id,
        customerId: booking.customerId,
        companyId: booking.companyId,
        categoryIds: booking.goods
            .map((good) => good.categoryId)
            .filter((categoryId): categoryId is string => categoryId !== null),
        generatesAlerts,
        date: booking.date.toISOString(),
        origin: booking.origin,
        destination: booking.destination,
        goods: booking.goods
            .filter((good): good is typeof good & { categoryId: string } => good.categoryId !== null)
            .map((good) => ({
                description: good.description,
                size: good.size,
                categoryId: good.categoryId,
            })),
    };
}

export async function publishBookingCreated(
    eventPublisher: EventPublisher,
    booking: Booking,
    alertPolicy: BookingAlertPolicy
): Promise<void> {
    const categoryIds = booking.goods
        .map((good) => good.categoryId)
        .filter((categoryId): categoryId is string => categoryId !== null);
    const generatesAlerts = await alertPolicy.bookingGeneratesAlerts(categoryIds);

    await eventPublisher.publish({
        topic: BOOKING_CREATED,
        payload: toBookingCreatedPayload(booking, generatesAlerts),
        occurredAt: new Date(),
    });
}
