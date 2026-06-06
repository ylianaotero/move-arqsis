/**
 * Cross-module port that lets the catalog check whether a category has already
 * been used in bookings (F8 integrity guard).
 *
 * Implemented in the `api` module on top of the bookings repository so that the
 * catalog can refuse to delete a category or its rule once it is in use.
 */
export interface RuleUsageChecker {
    isCategoryUsedInBookings(categoryId: string): Promise<boolean>;
}
