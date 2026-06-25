import type { EventPublisher } from '@move/shared/application';
import { BOOKING_READY_FOR_TRANSFER, type BookingReadyForTransferPayload } from '@move/shared/domain';

import type { Booking } from '../domain/Booking';
import type { BookingCategorySnapshotProvider } from './ports/BookingCategorySnapshotProvider';

export async function toBookingReadyForTransferPayload(
    booking: Booking,
    categorySnapshotProvider: BookingCategorySnapshotProvider
): Promise<BookingReadyForTransferPayload> {
    const categoryIds = booking.goods
        .map((good) => good.categoryId)
        .filter((categoryId): categoryId is string => categoryId !== null);

    return {
        bookingId: booking.id,
        customerId: booking.customerId,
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

export async function publishBookingReadyForTransfer(
    eventPublisher: EventPublisher,
    booking: Booking,
    categorySnapshotProvider: BookingCategorySnapshotProvider
): Promise<void> {
    await eventPublisher.publish({
        topic: BOOKING_READY_FOR_TRANSFER,
        payload: await toBookingReadyForTransferPayload(booking, categorySnapshotProvider),
        occurredAt: new Date(),
    });
}
