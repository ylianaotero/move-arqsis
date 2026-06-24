import type { Booking, BookingStatus } from '../../domain/Booking';
import type { GeoLocation } from '@move/shared/domain';

/** Summary row for paginated booking lists (F7). Full goods load only on findById. */
export interface BookingListItem {
    readonly id: string;
    readonly customerId: string;
    readonly companyId: string | null;
    readonly origin: GeoLocation;
    readonly destination: GeoLocation;
    readonly date: Date;
    inferredCategoryId: string | null;
    status: BookingStatus;
    cost: number | null;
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
        cost: booking.cost,
        createdAt: booking.createdAt,
        goodsCount: booking.goods.length,
    };
}
