import type { EventPublisher } from '@move/shared/application';
import { BOOKING_CREATED, type BookingCreatedPayload } from '@move/shared/domain';

import type { Booking } from '../domain/Booking';
import type { BookingCategorySnapshotProvider } from './ports/BookingCategorySnapshotProvider';

export async function toBookingCreatedPayload(
    booking: Booking,
    categorySnapshotProvider: BookingCategorySnapshotProvider
): Promise<BookingCreatedPayload> {
    const categoryIds = booking.goods
        .map((good) => good.categoryId)
        .filter((categoryId): categoryId is string => categoryId !== null);

    return {
        bookingId: booking.id,
        customerId: booking.customerId,
        companyId: booking.companyId,
        categories: await categorySnapshotProvider.snapshotsForCategoryIds(categoryIds),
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
    categorySnapshotProvider: BookingCategorySnapshotProvider
): Promise<void> {
    await eventPublisher.publish({
        topic: BOOKING_CREATED,
        payload: await toBookingCreatedPayload(booking, categorySnapshotProvider),
        occurredAt: new Date(),
    });
}
