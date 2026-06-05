import type { Good } from './Good';

/**
 * Relevant states of an individual-customer booking during the F4.1 / F19 flow.
 */
export enum BookingStatus {
    /** Just created; its goods are still being classified. */
    PendingClassification = 'PENDING_CLASSIFICATION',
    /** At least one good could not be classified automatically: escalated to an Operator (F19). */
    RequiresManualClassification = 'REQUIRES_MANUAL_CLASSIFICATION',
    /** All goods have a MOVE category; the booking is ready to quote and pay. */
    ReadyForPayment = 'READY_FOR_PAYMENT',
}

export interface Booking {
    readonly id: string;
    readonly customerId: string;
    readonly companyId: string | null;
    readonly origin: string;
    readonly destination: string;
    readonly date: Date;
    /**
     * Representative category inferred for the whole booking, derived from its goods' categories.
     *
     * Per the spec, a booking is carried in a single transfer/vehicle (F12: an Operator assigns one
     * vehicle and driver per booking), even though its goods may belong to different MOVE categories
     * (e.g. one "furniture" item and one "electronics" item). So the booking is NOT split into
     * several transfers: this single category summarizes it for cost (F5), transfer-behavior rules
     * (F8) and the in-progress-transfers filter (F18), while per-good `categoryId` values are kept
     * for detail.
     *
     * Chosen criterion for F4.1: when all goods are classified, take the first inferred category
     * among them (allowed by the course forum; it has no architectural impact).
     */
    inferredCategoryId: string | null;
    readonly goods: Good[];
    status: BookingStatus;
    readonly createdAt: Date;
}

/**
 * True if every good in the booking has a MOVE category assigned.
 */
export function allGoodsClassified(booking: Booking): boolean {
    return booking.goods.every((good) => good.categoryId !== null);
}

/**
 * Derives the booking's inferred category from its goods.
 *
 * If some good is still unclassified, no booking category is defined yet because the Operator
 * must complete the manual classification (F19).
 */
export function inferBookingCategoryFromGoods(goods: readonly Good[]): string | null {
    if (goods.length === 0 || goods.some((good) => good.categoryId === null)) {
        return null;
    }

    return goods[0]?.categoryId ?? null;
}
