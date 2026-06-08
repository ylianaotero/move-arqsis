import type { BookingRepository } from '@move/bookings';
import type { RuleUsageChecker } from '@move/catalog';

/**
 * Adapter that lets the catalog module (F8) check whether a category has already
 * been used in bookings, without catalog depending on bookings directly.
 *
 * The bookings repository is resolved lazily through {@link getRepository}: the
 * catalog module is wired before bookings during bootstrap, but the guard only
 * runs at runtime (when deleting a category or its rule), so by then the repository
 * is available.
 */
export function createRuleUsageChecker(
    getRepository: () => BookingRepository
): RuleUsageChecker {
    return {
        async isCategoryUsedInBookings(categoryId: string) {
            return getRepository().existsByCategoryId(categoryId);
        },
    };
}
