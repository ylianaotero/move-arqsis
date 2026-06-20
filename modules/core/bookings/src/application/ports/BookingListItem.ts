import type { Booking, BookingStatus } from '../../domain/Booking';

/** Summary row for paginated booking lists (F7). Full goods load only on findById. */
export interface BookingListItem {
    readonly id: string;
    readonly customerId: string;
    readonly companyId: string | null;
    readonly origin: string;
    readonly destination: string;
    readonly date: Date;
    inferredCategoryId: string | null;
    status: BookingStatus;
    readonly createdAt: Date;
    readonly goodsCount: number;
}

export function toBookingListItem(booking: Booking): BookingListItem {
    return {
        id: booking.id,
        customerId: booking.customerId,
        companyId: booking.companyId,
        origin: booking.origin,
        destination: booking.destination,
        date: booking.date,
        inferredCategoryId: booking.inferredCategoryId,
        status: booking.status,
        createdAt: booking.createdAt,
        goodsCount: booking.goods.length,
    };
}
