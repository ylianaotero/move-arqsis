import type { Booking } from '../domain/Booking';

/** Distinct, non-null MOVE category ids assigned to the booking's goods. */
export function usedCategoryIds(booking: Booking): string[] {
    const distinctCategoryIds = new Set<string>();

    for (const good of booking.goods) {
        if (good.categoryId !== null) {
            distinctCategoryIds.add(good.categoryId);
        }
    }

    return [...distinctCategoryIds];
}
