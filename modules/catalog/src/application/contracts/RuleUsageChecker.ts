/**
 * F8 integrity guard: tells whether a category was already used in bookings.
 * Implemented over catalog's own CategoryUsage projection (fed by booking events).
 */
export interface RuleUsageChecker {
    isCategoryUsedInBookings(categoryId: string): Promise<boolean>;
}
