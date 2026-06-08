/**
 * Cross-module port that lets the catalog check whether a category has already
 * been used in bookings (F8 integrity guard).
 *
 * Implemented on top of catalog's own category usage projection, which is fed by
 * booking events.
 */
export interface RuleUsageChecker {
    isCategoryUsedInBookings(categoryId: string): Promise<boolean>;
}
