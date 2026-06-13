import type { BookingRepository } from '@move/bookings';
import type { RuleUsageChecker } from '@move/catalog';

/**
 * F8 integrity guard wired in the composition root: a MOVE category counts as "used" when any
 * booking references it. Since bookings and catalog share the same process (and DB), catalog asks
 * bookings directly instead of keeping a duplicated usage projection.
 */
export function createBookingRuleUsageChecker(repository: BookingRepository): RuleUsageChecker {
    return {
        isCategoryUsedInBookings(categoryId: string): Promise<boolean> {
            return repository.hasBookingUsingCategory(categoryId);
        },
    };
}
