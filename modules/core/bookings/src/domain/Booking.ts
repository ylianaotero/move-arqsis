import type { GeoLocation } from '@move/shared/domain';

import type { Good } from './Good';

export enum BookingStatus {
    /** Just created. Its goods are still being classified. */
    PendingClassification = 'PENDING_CLASSIFICATION',
    /** At least one good could not be classified automatically: escalated to an Operator. */
    RequiresManualClassification = 'REQUIRES_MANUAL_CLASSIFICATION',
    /** All goods have a MOVE category. The booking is ready for payment. */
    ReadyForPayment = 'READY_FOR_PAYMENT',
    /** The Operator rejected the booking because MOVE cannot transport the goods. */
    Rejected = 'REJECTED',
}

export interface Booking {
    readonly id: string;
    readonly customerId: string;
    readonly companyId: string | null;
    readonly origin: GeoLocation;
    readonly destination: GeoLocation;
    readonly date: Date;
    /** Representative category for the whole booking, derived from its goods. */
    inferredCategoryId: string | null;
    readonly goods: Good[];
    status: BookingStatus;
    /** F5 quoted cost; null until READY_FOR_PAYMENT and quoted. */
    cost: number | null;
    readonly createdAt: Date;
}

export function allGoodsClassified(booking: Booking): boolean {
    return booking.goods.every((good) => good.categoryId !== null);
}

export function inferBookingCategoryFromGoods(goods: readonly Good[]): string | null {
    if (goods.length === 0 || goods.some((good) => good.categoryId === null)) {
        return null;
    }

    return goods[0]?.categoryId ?? null;
}
